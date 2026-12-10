import { useEffect, useState } from "react";
import type { AppEntry } from "./apps";
import { displayName, signOut, type User } from "./auth";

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

function AccountButton({ user }: { user: User }) {
  const [open, setOpen] = useState(false);
  const name = displayName(user);

  return (
    <div className="account">
      <button
        className="account-button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Account"
        aria-expanded={open}
      >
        {name.charAt(0).toUpperCase()}
      </button>
      {open && (
        <div className="account-menu" role="menu">
          <div className="account-name">{name}</div>
          <button className="account-signout" role="menuitem" onClick={signOut}>
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export default function HomeScreen({ user, apps }: { user: User; apps: AppEntry[] }) {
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
      <header className="topbar">
        <AccountButton user={user} />
      </header>

      <section className="grid" aria-label="Apps">
        {apps.map((app) => (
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
