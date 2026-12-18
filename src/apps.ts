/** One launchable app on the home screen. */
export type AppEntry = {
  id: string;
  name: string;
  /** Short glyph drawn on the icon (emoji or 1–2 letters). */
  glyph: string;
  /** Icon background, any CSS background value. */
  color: string;
  /** Where the app lives. Empty until the app is deployed (Phase 3). */
  url?: string;
  /** False if the app can't run inside a frame; the installed app then opens it in a browser view. */
  framed?: boolean;
};

/**
 * The app list is served from /data/apps.json, which the Static Web App only
 * returns to signed-in users (see public/staticwebapp.config.json).
 * Returns null when the user isn't signed in.
 */
export async function loadApps(): Promise<AppEntry[] | null> {
  const res = await fetch("/data/apps.json", { cache: "no-store" });
  if (res.status === 401 || res.status === 403) return null;
  if (!res.ok) throw new Error(`apps.json: ${res.status}`);
  return (await res.json()) as AppEntry[];
}
