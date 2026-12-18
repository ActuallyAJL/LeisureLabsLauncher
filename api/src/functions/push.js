import { TableClient } from "@azure/data-tables";
import { app } from "@azure/functions";
import { sendNotification } from "web-push";
import { handleSubscription, handleTest } from "../push.js";

// Set in the Static Web App's app settings by scripts/deployAzure.ps1: LAYOUT_STORAGE (the
// storage account) and the VAPID key pair that identifies this site to the push services.
const { LAYOUT_STORAGE, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = process.env;

let table;
function getTable() {
  table ??= TableClient.fromConnectionString(LAYOUT_STORAGE, "pushsubscriptions");
  return table;
}

const send = (subscription, payload) =>
  sendNotification(subscription, payload, {
    vapidDetails: {
      subject: "https://leisurelabs.org",
      publicKey: VAPID_PUBLIC_KEY,
      privateKey: VAPID_PRIVATE_KEY,
    },
    TTL: 24 * 60 * 60, // Give up on devices that stay offline for a day.
    urgency: "high", // Deliver now, even to a phone that is saving battery.
  });

// The /api/* route only admits signed-in users (staticwebapp.config.json); the handlers
// double-check the SWA client principal.
function route(name, path, methods, handler) {
  app.http(name, {
    route: path,
    methods,
    authLevel: "anonymous",
    handler: async (request, context) => {
      if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
        return { status: 503, jsonBody: { error: "Notifications aren't set up on the server" } };
      }
      try {
        return await handler(request);
      } catch (err) {
        context.error(`${name} API failed`, err);
        return { status: 500, jsonBody: { error: "Server error" } };
      }
    },
  });
}

route("pushKey", "push/key", ["GET"], async () => ({ status: 200, jsonBody: { publicKey: VAPID_PUBLIC_KEY } }));
route("pushSubscription", "push/subscription", ["PUT", "DELETE"], (request) => handleSubscription(request, getTable()));
route("pushTest", "push/test", ["POST"], (request) => handleTest(request, getTable(), send));
