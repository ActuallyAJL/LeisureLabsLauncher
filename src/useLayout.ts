import { useCallback, useEffect, useRef, useState } from "react";
import { reconcile, sameLayout, type Layout } from "./layout";
import { fetchRemote, loadLocal, saveLocal, saveRemote } from "./layoutStore";

const SAVE_DELAY_MS = 600;

/**
 * The user's layout: shown instantly from this device's copy, then replaced by the
 * server copy (the source of truth). Every change is saved locally at once and to
 * the server shortly after.
 */
export function useLayout(userId: string, appIds: string[]) {
  const idsKey = appIds.join("|");
  const [layout, setLayout] = useState<Layout>(() => reconcile(loadLocal(userId), appIds));
  const editedBeforeSync = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = useRef<Layout | null>(null);

  const flush = useCallback(() => {
    clearTimeout(saveTimer.current);
    if (pending.current) {
      void saveRemote(pending.current);
      pending.current = null;
    }
  }, []);

  const scheduleSave = useCallback(
    (next: Layout) => {
      pending.current = next;
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    [flush],
  );

  // Pull the server copy once per sign-in / registry change.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const remote = await fetchRemote();
      if (cancelled || remote === undefined) return; // offline: keep the local copy
      if (remote === null || editedBeforeSync.current) {
        // Nothing on the server yet, or the user already moved things: push ours.
        setLayout((current) => {
          scheduleSave(current);
          return current;
        });
        return;
      }
      const next = reconcile(remote, idsKey ? idsKey.split("|") : []);
      saveLocal(userId, next);
      setLayout((current) => (sameLayout(current, next) ? current : next));
      // Registry changed since the server copy (blank/new apps) — save the fitted one.
      if (!sameLayout(remote, next)) scheduleSave(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, idsKey, scheduleSave]);

  // Don't lose a pending save when the app is backgrounded or closed.
  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      flush();
    };
  }, [flush]);

  const update = useCallback(
    (next: Layout) => {
      editedBeforeSync.current = true;
      setLayout(next);
      saveLocal(userId, next);
      scheduleSave(next);
    },
    [userId, scheduleSave],
  );

  return [layout, update] as const;
}
