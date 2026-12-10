import assert from "node:assert/strict";
import { test } from "node:test";
import { DOCK_SIZE, isLayout, moveSlot, reconcile } from "../src/layout.ts";

const emptyDock = Array(DOCK_SIZE).fill(null);

test("no saved layout: apps in registry order", () => {
  assert.deepEqual(reconcile(null, ["a", "b", "c"]), { grid: ["a", "b", "c"], dock: emptyDock });
});

test("removed app leaves a blank space", () => {
  const saved = { grid: ["a", "b", "c"], dock: emptyDock };
  assert.deepEqual(reconcile(saved, ["a", "c"]).grid, ["a", null, "c"]);
});

test("removed app at the end leaves nothing visible behind", () => {
  const saved = { grid: ["a", "b", "c"], dock: emptyDock };
  assert.deepEqual(reconcile(saved, ["a", "b"]).grid, ["a", "b"]);
});

test("new app fills the first blank in reading order", () => {
  const saved = { grid: ["a", null, "c", null, "e"], dock: emptyDock };
  assert.deepEqual(reconcile(saved, ["a", "c", "e", "x"]).grid, ["a", "x", "c", null, "e"]);
});

test("new apps append when there are no blanks", () => {
  const saved = { grid: ["a", "b"], dock: emptyDock };
  assert.deepEqual(reconcile(saved, ["a", "b", "x", "y"]).grid, ["a", "b", "x", "y"]);
});

test("apps in the dock are not re-added to the grid; removed dock apps go blank", () => {
  const saved = { grid: ["a"], dock: ["b", "gone", null, null] };
  assert.deepEqual(reconcile(saved, ["a", "b"]), { grid: ["a"], dock: ["b", null, null, null] });
});

test("duplicates are dropped", () => {
  const saved = { grid: ["a", "a", "b"], dock: ["b", null, null, null] };
  assert.deepEqual(reconcile(saved, ["a", "b"]), { grid: ["a", null, "b"], dock: emptyDock });
});

test("move onto a blank moves; the old slot becomes blank", () => {
  const l = { grid: ["a", "b", "c"], dock: emptyDock };
  assert.deepEqual(moveSlot(l, { area: "grid", index: 0 }, { area: "grid", index: 5 }).grid, [
    null, "b", "c", null, null, "a",
  ]);
});

test("move onto an app swaps", () => {
  const l = { grid: ["a", "b", "c"], dock: emptyDock };
  assert.deepEqual(moveSlot(l, { area: "grid", index: 0 }, { area: "grid", index: 2 }).grid, ["c", "b", "a"]);
});

test("move between grid and dock", () => {
  const l = { grid: ["a", "b"], dock: ["d", null, null, null] };
  const r = moveSlot(l, { area: "grid", index: 1 }, { area: "dock", index: 0 });
  assert.deepEqual(r, { grid: ["a", "d"], dock: ["b", null, null, null] });
});

test("moving a blank or out of range is a no-op", () => {
  const l = { grid: ["a", null], dock: emptyDock };
  assert.equal(moveSlot(l, { area: "grid", index: 1 }, { area: "grid", index: 0 }), l);
  assert.equal(moveSlot(l, { area: "grid", index: 0 }, { area: "dock", index: DOCK_SIZE }), l);
});

test("isLayout rejects junk", () => {
  assert.equal(isLayout(null), false);
  assert.equal(isLayout({ grid: [1], dock: [] }), false);
  assert.equal(isLayout({ grid: ["a", null], dock: [] }), true);
});
