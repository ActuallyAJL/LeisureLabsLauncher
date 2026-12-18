// How apps open. In a browser tab they simply replace the home page. In the installed app
// that would bring up browser controls (every app is another origin, outside this PWA's
// scope), so there they run in a full-screen frame instead: see AppView.

/** Fired on the home window when an app links back here from inside its frame (main.tsx). */
export const HOME_EVENT = "leisurelabs:home";

/** True when running from the phone's home screen (or installed on a computer). */
export function isInstalled(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true // iOS
  );
}

/**
 * The app to show on page load, installed app only: the one that was open before a reload,
 * or the one named by /?app=<id>, which apps use to return from a sign-in that can't be framed.
 */
export function initialAppId(): string | null {
  if (!isInstalled()) return null;
  const fromUrl = new URLSearchParams(window.location.search).get("app");
  if (fromUrl) window.history.replaceState({ app: fromUrl }, "", "/");
  return (window.history.state as { app?: string } | null)?.app ?? null;
}
