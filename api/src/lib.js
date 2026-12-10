// Layout API logic, kept free of the Functions runtime so it can be unit-tested.

const MAX_GRID = 200;
const MAX_DOCK = 4;
const MAX_BODY = 16 * 1024;
const ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * SWA puts the signed-in user in the x-ms-client-principal header (base64 JSON).
 * Returns the user id, or null when the request isn't from a signed-in user.
 */
export function getUserId(header) {
  if (!header) return null;
  try {
    const p = JSON.parse(Buffer.from(header, "base64").toString("utf8"));
    if (!p?.userId || !Array.isArray(p.userRoles) || !p.userRoles.includes("authenticated")) {
      return null;
    }
    return String(p.userId);
  } catch {
    return null;
  }
}

/** Returns a clean { grid, dock } or null when the input isn't a valid layout. */
export function validateLayout(value) {
  if (!value || typeof value !== "object") return null;
  const { grid, dock } = value;
  const ok = (arr, max) =>
    Array.isArray(arr) && arr.length <= max && arr.every((s) => s === null || (typeof s === "string" && ID.test(s)));
  if (!ok(grid, MAX_GRID) || !ok(dock, MAX_DOCK)) return null;
  return { grid: [...grid], dock: [...dock] };
}

/**
 * GET  /api/layout → { layout } (null if the user has never saved one)
 * PUT  /api/layout   { layout } → 204
 * `table` is an @azure/data-tables TableClient (or a fake with the same methods).
 */
export async function handleLayout(request, table) {
  const userId = getUserId(request.headers.get("x-ms-client-principal"));
  if (!userId) return { status: 401, jsonBody: { error: "Not signed in" } };

  if (request.method === "GET") {
    try {
      const entity = await table.getEntity(userId, "layout");
      return { status: 200, jsonBody: { layout: JSON.parse(entity.layout), updatedAt: entity.updatedAt } };
    } catch (err) {
      if (err?.statusCode === 404) return { status: 200, jsonBody: { layout: null } };
      throw err;
    }
  }

  if (request.method === "PUT") {
    const text = await request.text();
    if (text.length > MAX_BODY) return { status: 413, jsonBody: { error: "Too large" } };
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      return { status: 400, jsonBody: { error: "Invalid JSON" } };
    }
    const layout = validateLayout(body?.layout);
    if (!layout) return { status: 400, jsonBody: { error: "Invalid layout" } };

    await table.upsertEntity(
      {
        partitionKey: userId,
        rowKey: "layout",
        layout: JSON.stringify(layout),
        updatedAt: new Date().toISOString(),
      },
      "Replace",
    );
    return { status: 204 };
  }

  return { status: 405, jsonBody: { error: "Method not allowed" } };
}
