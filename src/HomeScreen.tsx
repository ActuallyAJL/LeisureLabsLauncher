import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import AppView from "./AppView";
import type { AppEntry } from "./apps";
import { displayName, signOut, type User } from "./auth";
import { initialAppId, isInstalled } from "./launch";
import { DOCK_SIZE, moveSlot, type SlotRef } from "./layout";
import { clearBadgeOnView, disablePush, enablePush, getPushState, sendTest, type PushState } from "./push";
import { useLayout } from "./useLayout";

const LONG_PRESS_MS = 450;
const MOVE_TOLERANCE_PX = 10;

/** A finger/mouse held down, waiting to see if it becomes a long press. */
type Press = { pointerId: number; x: number; y: number; from: SlotRef | null; appId: string | null; timer: number };
/** An icon being dragged. */
type Drag = { pointerId: number; from: SlotRef; appId: string; x: number; y: number; over: SlotRef | null };

/** Column count, read from the CSS (--cols changes with screen width). */
function useColumns(): number {
  const read = () => Number(getComputedStyle(document.documentElement).getPropertyValue("--cols")) || 4;
  const [cols, setCols] = useState(read);
  useEffect(() => {
    const onResize = () => setCols(read());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return cols;
}

/** The slot under a screen point (the drag ghost ignores pointer events). */
function slotAt(x: number, y: number): SlotRef | null {
  for (const el of document.elementsFromPoint(x, y)) {
    const slot = (el as HTMLElement).closest?.<HTMLElement>("[data-area]");
    if (slot) return { area: slot.dataset.area as SlotRef["area"], index: Number(slot.dataset.index) };
  }
  return null;
}

const sameRef = (a: SlotRef | null, b: SlotRef | null) => !!a && !!b && a.area === b.area && a.index === b.index;

/** The notification entries of the account menu. */
function NotificationItems({ notify }: { notify: (message: string) => void }) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getPushState().then(setState);
  }, []);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      console.error(err);
      notify("That didn't work. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  const enable = async () => {
    const next = await enablePush();
    setState(next);
    if (next === "on") notify("Notifications are on");
  };
  const disable = async () => {
    await disablePush();
    setState("off");
    notify("Notifications are off");
  };
  const test = async () => {
    notify("Sending in 5 seconds. Leave the app to see it arrive.");
    if (!(await sendTest())) notify("No devices to notify. Turn notifications off and on again.");
  };

  if (state === null || state === "unsupported") return null;
  if (state === "blocked" || state === "needs-install") {
    return (
      <p className="account-note">
        {state === "blocked"
          ? "Notifications are blocked. Allow them for Leisure Labs in your device or browser settings."
          : "To get notifications, add Leisure Labs to your Home Screen and open it from there."}
      </p>
    );
  }
  return (
    <>
      <button className="account-item" role="menuitem" disabled={busy} onClick={() => run(state === "on" ? disable : enable)}>
        Turn {state === "on" ? "off" : "on"} notifications
      </button>
      {state === "on" && (
        <button className="account-item" role="menuitem" disabled={busy} onClick={() => run(test)}>
          Send me a test
        </button>
      )}
    </>
  );
}

function AccountButton({ user, onEdit, notify }: { user: User; onEdit: () => void; notify: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  const name = displayName(user);

  return (
    <div className="account">
      <button className="account-button" onClick={() => setOpen((o) => !o)} aria-label="Account" aria-expanded={open}>
        {name.charAt(0).toUpperCase()}
      </button>
      {open && (
        <div className="account-menu" role="menu">
          <div className="account-name">{name}</div>
          <button
            className="account-item"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onEdit();
            }}
          >
            Edit home screen
          </button>
          <NotificationItems notify={notify} />
          <button
            className="account-item account-signout"
            role="menuitem"
            onClick={async () => {
              // So this device doesn't keep getting the previous person's notifications.
              await disablePush().catch(() => {});
              signOut();
            }}
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export default function HomeScreen({ user, apps }: { user: User; apps: AppEntry[] }) {
  const byId = useMemo(() => new Map(apps.map((a) => [a.id, a])), [apps]);
  const ids = useMemo(() => apps.map((a) => a.id), [apps]);
  const [layout, setLayout] = useLayout(user.userId, ids);
  const [editing, setEditing] = useState(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [openId, setOpenId] = useState(initialAppId);
  const openedApp = openId ? byId.get(openId) : undefined;
  const cols = useColumns();

  // Refs read by window-level listeners (which must see the latest values).
  const layoutRef = useRef(layout);
  const dragRef = useRef<Drag | null>(null);
  const press = useRef<Press | null>(null);
  const suppressClickUntil = useRef(0);
  const focusAfterMove = useRef<string | null>(null);

  useEffect(() => {
    layoutRef.current = layout;
    if (focusAfterMove.current) {
      document.querySelector<HTMLElement>(`[data-app="${CSS.escape(focusAfterMove.current)}"]`)?.focus();
      focusAfterMove.current = null;
    }
  }, [layout]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const startDrag = (pointerId: number, x: number, y: number, from: SlotRef, appId: string) => {
    const d: Drag = { pointerId, x, y, from, appId, over: from };
    dragRef.current = d;
    setDrag(d);
  };

  // Track the pointer anywhere on screen while pressing or dragging.
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const p = press.current;
      if (p && e.pointerId === p.pointerId && Math.hypot(e.clientX - p.x, e.clientY - p.y) > MOVE_TOLERANCE_PX) {
        clearTimeout(p.timer);
        press.current = null;
      }
      const d = dragRef.current;
      if (d && e.pointerId === d.pointerId) {
        e.preventDefault();
        const next = { ...d, x: e.clientX, y: e.clientY, over: slotAt(e.clientX, e.clientY) };
        dragRef.current = next;
        setDrag(next);
      }
    };
    const onEnd = (e: PointerEvent) => {
      const p = press.current;
      if (p && e.pointerId === p.pointerId) {
        clearTimeout(p.timer);
        press.current = null;
      }
      const d = dragRef.current;
      if (d && e.pointerId === d.pointerId) {
        if (e.type === "pointerup" && d.over) setLayout(moveSlot(layoutRef.current, d.from, d.over));
        dragRef.current = null;
        setDrag(null);
        suppressClickUntil.current = Date.now() + 350;
      }
    };
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      clearTimeout(press.current?.timer);
    };
  }, [setLayout]);

  useEffect(clearBadgeOnView, []);

  // The phone's back gesture/button closes the open app (and forward reopens it).
  useEffect(() => {
    const onPop = (e: PopStateEvent) => setOpenId((e.state as { app?: string } | null)?.app ?? null);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const closeApp = useCallback(() => {
    // Not history.back(): that could step back inside the app instead.
    window.history.replaceState(null, "");
    setOpenId(null);
  }, []);

  // Escape leaves edit mode.
  useEffect(() => {
    if (!editing) return;
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && setEditing(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editing]);

  const onPointerDown = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest(".topbar")) return;
    const slotEl = target.closest<HTMLElement>("[data-area]");
    const from = slotEl ? { area: slotEl.dataset.area as SlotRef["area"], index: Number(slotEl.dataset.index) } : null;
    const appId = target.closest<HTMLElement>("[data-app]")?.dataset.app ?? null;

    if (editing) {
      if (appId && from) startDrag(e.pointerId, e.clientX, e.clientY, from, appId);
      return;
    }

    // Long press (on an app or on empty wallpaper) enters edit mode; on an app it
    // also picks that app up so you can drag straight away.
    const timer = window.setTimeout(() => {
      const p = press.current;
      if (!p) return;
      press.current = null;
      setEditing(true);
      suppressClickUntil.current = Date.now() + 600;
      navigator.vibrate?.(10);
      if (p.appId && p.from) startDrag(p.pointerId, p.x, p.y, p.from, p.appId);
    }, LONG_PRESS_MS);
    press.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, from, appId, timer };
  };

  const onBackgroundClick = (e: React.MouseEvent) => {
    if (!editing || Date.now() < suppressClickUntil.current) return;
    const target = e.target as HTMLElement;
    if (!target.closest("[data-app]") && !target.closest(".topbar")) setEditing(false);
  };

  const openApp = (app: AppEntry) => {
    if (editing || Date.now() < suppressClickUntil.current) return;
    if (!app.url) return setToast(`${app.name} isn't connected yet`);
    if (!isInstalled()) return window.location.assign(app.url);
    if (app.framed === false) return void window.open(app.url, "_blank", "noopener");
    window.history.pushState({ app: app.id }, "");
    setOpenId(app.id);
  };

  // Keyboard moving in edit mode: arrow keys move the focused app one slot.
  const onAppKeyDown = (e: KeyboardEvent, from: SlotRef, appId: string) => {
    if (!editing) return;
    const steps: Record<string, number> =
      from.area === "grid"
        ? { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }
        : { ArrowLeft: -1, ArrowRight: 1 };
    const step = steps[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const to = { area: from.area, index: from.index + step };
    if (to.index < 0) return;
    focusAfterMove.current = appId;
    setLayout(moveSlot(layout, from, to));
  };

  // In edit mode show the saved slots plus at least one spare row to drop into.
  const gridCount = editing
    ? (Math.ceil(Math.max(layout.grid.length, 1) / cols) + 1) * cols
    : layout.grid.length;

  const renderSlot = (area: SlotRef["area"], index: number, appId: string | null) => {
    const app = appId ? byId.get(appId) : undefined;
    const ref = { area, index };
    const lifted = !!drag && sameRef(drag.from, ref);
    const over = !!drag && sameRef(drag.over, ref) && !lifted;
    return (
      <div key={`${area}-${index}`} className={`slot${app ? "" : " blank"}${over ? " over" : ""}`} data-area={area} data-index={index}>
        {app && (
          <button
            className={`app${lifted ? " lifted" : ""}`}
            data-app={app.id}
            onClick={() => openApp(app)}
            onKeyDown={(e) => onAppKeyDown(e, ref, app.id)}
            aria-label={editing ? `${app.name}, use arrow keys to move` : app.name}
          >
            <span className="app-icon" style={{ background: app.color, animationDelay: `${(index % 5) * -0.07}s` }} aria-hidden>
              {app.glyph}
            </span>
            <span className="app-label">{app.name}</span>
          </button>
        )}
      </div>
    );
  };

  const ghostApp = drag ? byId.get(drag.appId) : undefined;

  return (
    <>
    <main
      className={`home${editing ? " editing" : ""}`}
      inert={!!openedApp}
      onPointerDown={onPointerDown}
      onClick={onBackgroundClick}
      onContextMenu={(e) => e.preventDefault()}
    >
      <header className="topbar">
        {editing ? (
          <button className="done-button" onClick={() => setEditing(false)}>
            Done
          </button>
        ) : (
          <AccountButton user={user} onEdit={() => setEditing(true)} notify={setToast} />
        )}
      </header>

      <section className="grid" aria-label="Apps">
        {Array.from({ length: gridCount }, (_, i) => renderSlot("grid", i, layout.grid[i] ?? null))}
      </section>

      <nav className="dock" aria-label="Dock">
        {Array.from({ length: DOCK_SIZE }, (_, i) => renderSlot("dock", i, layout.dock[i] ?? null))}
      </nav>

      {drag && ghostApp && (
        <div className="drag-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden>
          <span className="app-icon" style={{ background: ghostApp.color }}>
            {ghostApp.glyph}
          </span>
        </div>
      )}

      <div className={`toast${toast ? " show" : ""}`} role="status">
        {toast}
      </div>
    </main>
    {openedApp?.url && <AppView key={openedApp.id} app={openedApp} onClose={closeApp} />}
    </>
  );
}
