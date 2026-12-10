import { useEffect, useState } from "react";
import { APPS, type AppEntry } from "./apps";

function AppIcon({ app, onOpen }: { app: AppEntry; onOpen: (app: AppEntry) => void }) {
  return (
    <button className="app" onClick={() => onOpen(app)} aria-label={app.name}>
      <span className="app-icon" style={{ background: app.color }} aria-hidden>
        {app.glyph}
      </span>
      <span className="app-label">{app.name}</span>
    </button>
  );
}

export default function App() {
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(t);
  }, [toast]);

  const open = (app: AppEntry) => {
    if (app.url) window.open(app.url, "_blank", "noopener");
    else setToast(`${app.name} isn't connected yet`);
  };

  return (
    <main className="home">
      <section className="grid" aria-label="Apps">
        {APPS.map((app) => (
          <AppIcon key={app.id} app={app} onOpen={open} />
        ))}
      </section>

      <nav className="dock" aria-label="Dock" />

      <div className={`toast${toast ? " show" : ""}`} role="status">
        {toast}
      </div>
    </main>
  );
}
