// Turning notifications on and off for this device. Every Leisure Labs app shares the home
// page's notifications, because an app in a frame isn't allowed to ask for its own.
// Receiving them is public/push-sw.js; sending them is api/src/push.js.

export type PushState =
  | "on"
  | "off"
  | "blocked" // The user said no; only the device's settings can undo that.
  | "needs-install" // iPhone/iPad in the browser: works only from the home screen.
  | "unsupported";

export async function getPushState(): Promise<PushState> {
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (!supported) return /iPhone|iPad/.test(navigator.userAgent) ? "needs-install" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return (await currentSubscription()) ? "on" : "off";
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker?.getRegistration();
  return (await registration?.pushManager?.getSubscription()) ?? null;
}

async function api(method: string, path: string, body?: unknown): Promise<Response> {
  const res = await fetch(`/api/push/${path}`, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} push/${path}: ${res.status}`);
  return res;
}

/** Must be called straight from a tap: iPhones refuse to ask for permission otherwise. */
export async function enablePush(): Promise<PushState> {
  if ((await Notification.requestPermission()) !== "granted") return getPushState();
  const { publicKey } = (await (await api("GET", "key")).json()) as { publicKey: string };
  const registration = await navigator.serviceWorker.ready;
  // A subscription made with an older server key can't be reused.
  await (await registration.pushManager.getSubscription())?.unsubscribe();
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: publicKey,
  });
  try {
    await api("PUT", "subscription", subscription);
  } catch (err) {
    await subscription.unsubscribe(); // Don't look "on" when the server doesn't know this device.
    throw err;
  }
  return "on";
}

export async function disablePush(): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) return;
  await subscription.unsubscribe();
  await api("DELETE", "subscription", { endpoint: subscription.endpoint });
}

/** Asks the server to notify all of this user's devices; it waits 5 seconds first. */
export async function sendTest(): Promise<number> {
  const { sent } = (await (await api("POST", "test")).json()) as { sent: number };
  return sent;
}

/** Removes the number from the app icon now, and whenever the app comes back on screen. */
export function clearBadgeOnView(): () => void {
  const clear = () => {
    if (document.visibilityState === "visible") void navigator.clearAppBadge?.().catch(() => {});
  };
  clear();
  document.addEventListener("visibilitychange", clear);
  return () => document.removeEventListener("visibilitychange", clear);
}
