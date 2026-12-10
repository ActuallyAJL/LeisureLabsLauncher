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
};

// Placeholder registry for Phase 0. Phase 3 moves this to apps.json and
// points the dummy entries at real Azure Web Apps.
export const APPS: AppEntry[] = [
  {
    id: "hello",
    name: "Hello",
    glyph: "👋",
    color: "linear-gradient(135deg, #f59e0b, #ef4444)",
  },
  {
    id: "sandbox",
    name: "Sandbox",
    glyph: "🧪",
    color: "linear-gradient(135deg, #22d3ee, #6366f1)",
  },
];
