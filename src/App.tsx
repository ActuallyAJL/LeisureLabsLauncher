import { useEffect, useState } from "react";
import { loadApps, type AppEntry } from "./apps";
import { getUser, type User } from "./auth";
import HomeScreen from "./HomeScreen";
import LockScreen from "./LockScreen";

type State =
  | { kind: "loading" }
  | { kind: "locked" }
  | { kind: "home"; user: User; apps: AppEntry[] };

export default function App() {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    (async () => {
      const user = await getUser();
      if (!user) return setState({ kind: "locked" });
      const apps = await loadApps().catch(() => null);
      // Signed in per /.auth/me but the protected data refused us → treat as locked.
      setState(apps ? { kind: "home", user, apps } : { kind: "locked" });
    })();
  }, []);

  // Plain black while checking, so the lock doesn't flash for signed-in users.
  if (state.kind === "loading") return <main className="lock" aria-busy />;
  if (state.kind === "locked") return <LockScreen />;
  return <HomeScreen user={state.user} apps={state.apps} />;
}
