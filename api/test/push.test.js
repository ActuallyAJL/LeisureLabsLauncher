import assert from "node:assert/strict";
import { test } from "node:test";
import { handleSubscription, handleTest, validateSubscription } from "../src/push.js";

const USER = Buffer.from(JSON.stringify({ userId: "u1", userRoles: ["authenticated"] })).toString("base64");
const keys = { p256dh: "B".repeat(87), auth: "a".repeat(22) };
const phone = { endpoint: "https://web.push.apple.com/phone", keys };
const laptop = { endpoint: "https://fcm.googleapis.com/fcm/send/laptop", keys };

function fakeTable() {
  const rows = new Map();
  return {
    rows,
    async upsertEntity(e) {
      rows.set(`${e.partitionKey}/${e.rowKey}`, e);
    },
    async deleteEntity(pk, rk) {
      if (!rows.delete(`${pk}/${rk}`)) throw Object.assign(new Error("not found"), { statusCode: 404 });
    },
    async *listEntities({ queryOptions }) {
      for (const e of rows.values()) if (queryOptions.filter === `PartitionKey eq '${e.partitionKey}'`) yield e;
    },
  };
}

function req(method, body, user = USER) {
  return {
    method,
    headers: { get: (k) => (k === "x-ms-client-principal" ? user : null) },
    text: async () => (body === undefined ? "" : JSON.stringify(body)),
  };
}

const noWait = async () => {};

test("only real push services are accepted as endpoints", () => {
  assert.deepEqual(validateSubscription({ ...phone, extra: 1 }), phone);
  assert.ok(validateSubscription(laptop));
  for (const endpoint of [
    "https://example.com/x",
    "http://fcm.googleapis.com/x",
    "https://fcm.googleapis.com.evil.com/x",
    "https://fcm.googleapis.com:8443/x",
    "https://169.254.169.254/",
    "not a url",
    undefined,
  ]) {
    assert.equal(validateSubscription({ endpoint, keys }), null, String(endpoint));
  }
  assert.equal(validateSubscription({ endpoint: phone.endpoint, keys: {} }), null);
  assert.equal(validateSubscription(null), null);
});

test("everything needs a signed-in user", async () => {
  assert.equal((await handleSubscription(req("PUT", phone, null), fakeTable())).status, 401);
  assert.equal((await handleTest(req("POST", undefined, null), fakeTable(), noWait, noWait)).status, 401);
});

test("turning on twice keeps one row; turning off removes it, and is safe to repeat", async () => {
  const table = fakeTable();
  await handleSubscription(req("PUT", phone), table);
  await handleSubscription(req("PUT", phone), table);
  assert.equal(table.rows.size, 1);
  assert.equal((await handleSubscription(req("DELETE", { endpoint: phone.endpoint }), table)).status, 204);
  assert.equal((await handleSubscription(req("DELETE", { endpoint: phone.endpoint }), table)).status, 204);
  assert.equal(table.rows.size, 0);
  assert.equal((await handleSubscription(req("PUT", { endpoint: "https://example.com" }), table)).status, 400);
});

test("test notification goes to all of the user's own devices and forgets dead ones", async () => {
  const table = fakeTable();
  const other = Buffer.from(JSON.stringify({ userId: "u2", userRoles: ["authenticated"] })).toString("base64");
  await handleSubscription(req("PUT", phone), table);
  await handleSubscription(req("PUT", laptop), table);
  await handleSubscription(req("PUT", { ...phone, endpoint: "https://web.push.apple.com/other" }, other), table);

  const sentTo = [];
  const send = async (sub, payload) => {
    if (sub.endpoint === laptop.endpoint) throw Object.assign(new Error("gone"), { statusCode: 410 });
    sentTo.push([sub.endpoint, JSON.parse(payload).badge]);
  };
  const res = await handleTest(req("POST"), table, send, noWait);
  assert.deepEqual(res.jsonBody, { sent: 1 });
  assert.deepEqual(sentTo, [[phone.endpoint, 1]]);
  assert.equal(table.rows.size, 2); // u1's phone and u2's device
});

test("a failed send is an error, and keeps the device", async () => {
  const table = fakeTable();
  await handleSubscription(req("PUT", phone), table);
  const send = async () => {
    throw Object.assign(new Error("bad key"), { statusCode: 403 });
  };
  await assert.rejects(handleTest(req("POST"), table, send, noWait), /bad key/);
  assert.equal(table.rows.size, 1);
});
