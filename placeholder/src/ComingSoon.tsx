const HOME_URL = "https://leisurelabs.org";

/** "notes.leisurelabs.org" → "Notes"; null on the apex domain, localhost, etc. */
function appNameFromHost(host: string): string | null {
  const parts = host.split(".");
  if (parts.length < 3 || parts[0] === "www") return null;
  return parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
}

export default function ComingSoon() {
  const app = appNameFromHost(window.location.hostname);
  if (app) document.title = `${app} · Coming soon`;

  return (
    <main className="soon">
      <h1>Coming soon</h1>
      {app && <p className="soon-app">{app} isn't ready yet.</p>}
      <a className="soon-home" href={HOME_URL}>
        Back to Leisure Labs
      </a>
    </main>
  );
}
