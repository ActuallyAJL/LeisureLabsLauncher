import { TableClient } from "@azure/data-tables";
import { app } from "@azure/functions";
import { handleLayout } from "../lib.js";

// LAYOUT_STORAGE is set in the Static Web App's app settings by scripts/deployAzure.ps1.
let table;
function getTable() {
  table ??= TableClient.fromConnectionString(process.env.LAYOUT_STORAGE, "layouts");
  return table;
}

// The /api/* route only admits signed-in users (staticwebapp.config.json);
// handleLayout double-checks the SWA client principal.
app.http("layout", {
  route: "layout",
  methods: ["GET", "PUT"],
  authLevel: "anonymous",
  handler: async (request, context) => {
    try {
      return await handleLayout(request, getTable());
    } catch (err) {
      context.error("layout API failed", err);
      return { status: 500, jsonBody: { error: "Server error" } };
    }
  },
});
