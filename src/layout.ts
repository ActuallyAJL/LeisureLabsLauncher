// Home-screen layout model.
//
// The grid is a single list of slots in reading order (left → right, then top →
// bottom). Whatever the screen's column count, slot N is always the Nth cell, so a
// placement means the same thing on a phone (4 columns) and a desktop (8 columns).
// A slot is an app id or null (a blank space). The dock is a fixed row of slots.
//
// Rules (owner decisions, Dec 2026):
//  - An app removed from the registry quietly leaves a blank space.
//  - A new app goes into the first blank grid slot in reading order, else at the end.
//  - Moving an app onto a blank slot moves it (its old slot becomes blank);
//    moving it onto another app swaps the two.
//
// Keep this file free of imports: tests run it directly with Node.

export const DOCK_SIZE = 4;

export type Slot = string | null;
export type Layout = { grid: Slot[]; dock: Slot[] };
export type SlotRef = { area: "grid" | "dock"; index: number };

/** Drop trailing blanks — they carry no meaning (cells past the end are blank anyway). */
function trimEnd(slots: Slot[]): Slot[] {
  let n = slots.length;
  while (n > 0 && slots[n - 1] === null) n--;
  return slots.slice(0, n);
}

/** Loose shape check for layouts read from storage or the network. */
export function isLayout(value: unknown): value is Layout {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  const ok = (a: unknown) =>
    Array.isArray(a) && a.every((s) => s === null || typeof s === "string");
  return ok(v.grid) && ok(v.dock);
}

/**
 * Fit a saved layout (or none) to the current app registry.
 * Unknown/duplicate ids become blanks; unplaced apps fill the first blanks.
 */
export function reconcile(saved: Layout | null, appIds: string[]): Layout {
  const known = new Set(appIds);
  const seen = new Set<string>();
  const keep = (slot: unknown): Slot => {
    if (typeof slot !== "string" || !known.has(slot) || seen.has(slot)) return null;
    seen.add(slot);
    return slot;
  };

  const grid = (saved?.grid ?? []).map(keep);
  const dock = Array.from({ length: DOCK_SIZE }, (_, i) => keep(saved?.dock?.[i]));

  for (const id of appIds) {
    if (seen.has(id)) continue;
    const blank = grid.indexOf(null);
    if (blank >= 0) grid[blank] = id;
    else grid.push(id);
    seen.add(id);
  }

  return { grid: trimEnd(grid), dock };
}

/** Move the app at `from` to `to`: into a blank slot, or swapping with the app there. */
export function moveSlot(layout: Layout, from: SlotRef, to: SlotRef): Layout {
  if (from.area === to.area && from.index === to.index) return layout;
  if (to.index < 0 || (to.area === "dock" && to.index >= DOCK_SIZE)) return layout;

  const grid = [...layout.grid];
  const dock = [...layout.dock];
  const area = (a: SlotRef["area"]) => (a === "grid" ? grid : dock);

  const moving = area(from.area)[from.index] ?? null;
  if (moving === null) return layout;
  while (to.area === "grid" && grid.length <= to.index) grid.push(null);

  const target = area(to.area)[to.index] ?? null;
  area(to.area)[to.index] = moving;
  area(from.area)[from.index] = target;

  return { grid: trimEnd(grid), dock };
}

export function sameLayout(a: Layout, b: Layout): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
