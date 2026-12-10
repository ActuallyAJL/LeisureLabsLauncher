import assert from "node:assert/strict";
import { test } from "node:test";
import { getUserId, handleLayout, validateLayout } from "../src/lib.js";

const principal = (p) => Buffer.from(JSON.stringify(p)).toString("base64");
const USER = principal({ userId: "u1", identityProvider: "aad", userRoles: ["anonymous", "authenticated"] });

function fakeTable() {
  const rows = new Map();
  return {
    rows,
    async getEntity(pk, rk) {
      const e = rows.get(`${pk}/${rk}`);
      if (!e) throw Object.assign(new Error("not found"), { statusCode: 404 });
      return e;
    },
    async upsertEntity(e) {
      rows.set(`${e.partitionKey}/${e.rowKey}`, e);
    },
  };
}

function req(method, { user = USER, body } = {}) {
  const headers = new Map(user ? [["x-ms-client-principal", user]] : []);
  return { method, headers: { get: (k) => headers.get(k) ?? null }, text: async () => body ?? "" };
}

test("getUserId requires an authenticated principal", () => {
  assert.equal(getUserId(USER), "u1");
  assert.equal(getUserId(null), null);
  assert.equal(getUserId("not base64 json"), null);
  assert.equal(getUserId(principal({ userId: "u1", userRoles: ["anonymous"] })), null);
});

test("validateLayout", () => {
  assert.deepEqual(validateLayout({ grid: ["a", null], dock: [] }), { grid: ["a", null], dock: [] });
  assert.equal(validateLayout({ grid: ["bad id!"], dock: [] }), null);
  assert.equal(validateLayout({ grid: [], dock: [null, null, null, null, null] }), null);
  assert.equal(validateLayout({ grid: Array(201).fill(null), dock: [] }), null);
  assert.equal(validateLayout(null), null);
});

test("signed-out requests get 401", async () => {
  const r = await handleLayout(req("GET", { user: null }), fakeTable());
  assert.equal(r.status, 401);
});

test("GET with nothing saved returns null layout", async () => {
  const r = await handleLayout(req("GET"), fakeTable());
  assert.deepEqual(r, { status: 200, jsonBody: { layout: null } });
});

test("PUT then GET round-trips, per user", async () => {
  const t = fakeTable();
  const layout = { grid: ["nicktv", null, "anansi"], dock: ["remotewatch", null, null, null] };
  const put = await handleLayout(req("PUT", { body: JSON.stringify({ layout }) }), t);
  assert.equal(put.status, 204);
  assert.ok(t.rows.has("u1/layout"));

  const get = await handleLayout(req("GET"), t);
  assert.deepEqual(get.jsonBody.layout, layout);

  const other = principal({ userId: "u2", userRoles: ["authenticated"] });
  const getOther = await handleLayout(req("GET", { user: other }), t);
  assert.equal(getOther.jsonBody.layout, null);
});

test("PUT rejects bad input", async () => {
  const t = fakeTable();
  assert.equal((await handleLayout(req("PUT", { body: "{" }), t)).status, 400);
  assert.equal((await handleLayout(req("PUT", { body: '{"layout":{"grid":1}}' }), t)).status, 400);
  assert.equal((await handleLayout(req("PUT", { body: "x".repeat(20000) }), t)).status, 413);
  assert.equal(t.rows.size, 0);
});
