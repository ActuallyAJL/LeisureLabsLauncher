// Where layouts are kept: localStorage (instant, offline, per device) and the
// /api/layout endpoint (Table Storage — follows the user across devices).
import { isLayout, type Layout } from "./layout";

const key = (userId: string) => `ll.layout.v1.${userId}`;

export function loadLocal(userId: string): Layout | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key(userId)) ?? "null");
    return isLayout(value) ? value : null;
  } catch {
    return null;
  }
}

export function saveLocal(userId: string, layout: Layout) {
  try {
    localStorage.setItem(key(userId), JSON.stringify(layout));
  } catch {
    /* storage full or disabled — the server copy still works */
  }
}

/** Saved layout from the server; null = none saved yet; undefined = server unreachable. */
export async function fetchRemote(): Promise<Layout | null | undefined> {
  try {
    const res = await fetch("/api/layout", { cache: "no-store" });
    if (!res.ok) return undefined;
    const body = (await res.json()) as { layout: unknown };
    return isLayout(body.layout) ? body.layout : null;
  } catch {
    return undefined;
  }
}

export async function saveRemote(layout: Layout): Promise<boolean> {
  try {
    const res = await fetch("/api/layout", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ layout }),
      keepalive: true, // lets a save finish even if the page is being closed
    });
    return res.ok;
  } catch {
    return false;
  }
}
