// Push notification logic, kept free of the Functions runtime so it can be unit-tested.
// Each device a user turns notifications on for is one row in the "pushsubscriptions" table:
// PartitionKey = SWA user id, RowKey = hash of the device's push endpoint.
import { createHash } from "node:crypto";
import { getUserId } from "./lib.js";

const MAX_BODY = 4 * 1024;
const TEST_DELAY_MS = 5000;
const KEY = /^[A-Za-z0-9_-]{16,256}={0,2}$/;

// The server posts to whatever endpoint a browser hands it, so only accept the real push services.
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge on Android, Samsung Internet
  /\.push\.apple\.com$/, // Safari and iPhone/iPad
  /\.notify\.windows\.com$/, // Edge on Windows
  /\.push\.services\.mozilla\.com$/, // Firefox
];

const rowKey = (endpoint) => createHash("sha256").update(endpoint).digest("hex");

/** Returns a clean { endpoint, keys } or null when the input isn't a usable push subscription. */
export function validateSubscription(value) {
  const { endpoint, keys } = value ?? {};
  if (typeof endpoint !== "string" || !KEY.test(keys?.p256dh) || !KEY.test(keys?.auth)) return null;
  const url = URL.parse(endpoint);
  if (url?.protocol !== "https:" || url.port || !PUSH_HOSTS.some((h) => h.test(url.hostname))) return null;
  return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

async function readJson(request) {
  const text = await request.text();
  if (text.length > MAX_BODY) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const unauthorized = { status: 401, jsonBody: { error: "Not signed in" } };
const signedIn = (request) => getUserId(request.headers.get("x-ms-client-principal"));

/**
 * PUT    /api/push/subscription  { endpoint, keys } → 204  (turn on for this device)
 * DELETE /api/push/subscription  { endpoint }       → 204  (turn off for this device)
 */
export async function handleSubscription(request, table) {
  const userId = signedIn(request);
  if (!userId) return unauthorized;
  const body = await readJson(request);

  if (request.method === "PUT") {
    const subscription = validateSubscription(body);
    if (!subscription) return { status: 400, jsonBody: { error: "Invalid subscription" } };
    await table.upsertEntity(
      {
        partitionKey: userId,
        rowKey: rowKey(subscription.endpoint),
        subscription: JSON.stringify(subscription),
        updatedAt: new Date().toISOString(),
      },
      "Replace",
    );
    return { status: 204 };
  }

  if (request.method === "DELETE") {
    if (typeof body?.endpoint !== "string") return { status: 400, jsonBody: { error: "Invalid endpoint" } };
    await removeDevice(table, userId, rowKey(body.endpoint));
    return { status: 204 };
  }

  return { status: 405, jsonBody: { error: "Method not allowed" } };
}

async function removeDevice(table, userId, key) {
  try {
    await table.deleteEntity(userId, key);
  } catch (err) {
    if (err?.statusCode !== 404) throw err;
  }
}

/**
 * Sends `message` ({ title, body, badge }) to every device of a user and forgets devices
 * whose push service says they are gone. `send(subscription, payload)` does the delivery.
 */
export async function notifyUser(userId, message, table, send) {
  const devices = [];
  const filter = `PartitionKey eq '${userId.replaceAll("'", "''")}'`;
  for await (const row of table.listEntities({ queryOptions: { filter } })) devices.push(row);

  const payload = JSON.stringify(message);
  const results = await Promise.allSettled(devices.map((d) => send(JSON.parse(d.subscription), payload)));

  let sent = 0;
  const errors = [];
  for (const [i, result] of results.entries()) {
    if (result.status === "fulfilled") sent++;
    else if ([404, 410].includes(result.reason?.statusCode)) await removeDevice(table, userId, devices[i].rowKey);
    else errors.push(result.reason);
  }
  return { sent, errors };
}

/**
 * POST /api/push/test → { sent }. Waits a few seconds first, so there is time to lock the
 * phone or leave the app and see the notification and badge arrive.
 */
export async function handleTest(request, table, send, wait = (ms) => new Promise((r) => setTimeout(r, ms))) {
  const userId = signedIn(request);
  if (!userId) return unauthorized;
  await wait(TEST_DELAY_MS);
  const { sent, errors } = await notifyUser(
    userId,
    { title: "Leisure Labs", body: "Notifications are working.", badge: 1 },
    table,
    send,
  );
  if (!sent && errors.length) throw errors[0];
  return { status: 200, jsonBody: { sent } };
}
