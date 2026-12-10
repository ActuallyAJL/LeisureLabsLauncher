// Sign-in is handled entirely by Azure Static Web Apps' built-in auth, using a
// custom Entra ID provider locked to the Leisure Labs tenant. The app only reads
// who is signed in and links to the login/logout endpoints.

export type User = {
  userId: string;
  /** UPN / email of the signed-in account. */
  userDetails: string;
  userRoles: string[];
  /** Token claims, when SWA includes them (Entra sends e.g. "name"). */
  claims?: { typ: string; val: string }[];
};

export async function getUser(): Promise<User | null> {
  try {
    const res = await fetch("/.auth/me", { cache: "no-store" });
    if (!res.ok) return null;
    const body = (await res.json()) as { clientPrincipal: User | null };
    return body.clientPrincipal;
  } catch {
    return null; // offline or auth endpoint unavailable → stay locked
  }
}

export function signIn() {
  window.location.assign("/.auth/login/aad?post_login_redirect_uri=/");
}

export function signOut() {
  window.location.assign("/.auth/logout?post_logout_redirect_uri=/");
}

/** Friendly label for an account like "first_last.com#EXT#@tenant…" or "a@b.com". */
export function displayName(user: User): string {
  const name = user.claims?.find((c) => c.typ === "name")?.val;
  if (name) return name;
  const d = user.userDetails ?? "";
  const ext = d.indexOf("#EXT#");
  return (ext > 0 ? d.slice(0, ext).replace(/_([^_]*)$/, "@$1") : d) || "Signed in";
}
