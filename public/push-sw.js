// Push notification handling. Loaded into the generated service worker (vite.config.ts,
// workbox.importScripts), so it runs even when the app is closed.
// Messages come from api/src/push.js: { title, body, badge }.

const homeWindows = () => self.clients.matchAll({ type: "window", includeUncontrolled: true });

async function show({ title, body, badge }) {
  // Always show something: iPhones cancel the subscription of an app that receives pushes silently.
  await self.registration.showNotification(title, { body, icon: "/pwa-192x192.png" });
  // The number on the app icon. Skipped while the app is on screen; src/push.ts clears it on opening.
  const onScreen = (await homeWindows()).some((w) => w.visibilityState === "visible");
  if (badge && !onScreen) await navigator.setAppBadge?.(badge);
}

self.addEventListener("push", (event) => event.waitUntil(show(event.data.json())));

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    homeWindows().then(([open]) => (open ? open.focus() : self.clients.openWindow("/"))),
  );
});
