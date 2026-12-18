import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../public/push-sw.js", import.meta.url), "utf8");

/** Runs push-sw.js in a fake service worker whose home-page windows are `windows`. */
function load(windows: { visibilityState: string; focus?: () => void }[]) {
  const handlers: Record<string, (e: unknown) => void> = {};
  const log: unknown[] = [];
  const self = {
    addEventListener: (type: string, fn: (e: unknown) => void) => (handlers[type] = fn),
    registration: { showNotification: async (title: string, o: { body: string }) => log.push(["show", title, o.body]) },
    clients: { matchAll: async () => windows, openWindow: async (url: string) => log.push(["open", url]) },
  };
  runInNewContext(source, { self, navigator: { setAppBadge: async (n: number) => log.push(["badge", n]) } });
  const fire = async (type: string, event: object) => {
    let work: Promise<unknown> | undefined;
    handlers[type]({ ...event, waitUntil: (p: Promise<unknown>) => (work = p) });
    await work;
    return log;
  };
  return { log, fire };
}

const push = (message: object) => ({ data: { json: () => message } });

test("a push shows the notification and sets the icon badge", async () => {
  const log = await load([{ visibilityState: "hidden" }]).fire("push", push({ title: "T", body: "B", badge: 3 }));
  assert.deepEqual(log, [["show", "T", "B"], ["badge", 3]]);
});

test("no badge while the app is on screen, or when the message has none", async () => {
  const visible = await load([{ visibilityState: "visible" }]).fire("push", push({ title: "T", body: "B", badge: 3 }));
  assert.deepEqual(visible, [["show", "T", "B"]]);
  assert.deepEqual(await load([]).fire("push", push({ title: "T", body: "B" })), [["show", "T", "B"]]);
});

test("tapping a notification focuses the open app, or opens it", async () => {
  let focused = 0;
  const notification = { close() {} };
  const open = load([{ visibilityState: "hidden", focus: () => focused++ }]);
  assert.deepEqual(await open.fire("notificationclick", { notification }), []);
  assert.equal(focused, 1);
  assert.deepEqual(await load([]).fire("notificationclick", { notification }), [["open", "/"]]);
});
