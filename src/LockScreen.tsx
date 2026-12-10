import { signIn } from "./auth";

/** Black screen with a grey padlock; tapping it starts the Entra sign-in. */
export default function LockScreen() {
  return (
    <main className="lock">
      <button className="lock-button" onClick={signIn} aria-label="Sign in">
        <svg viewBox="0 0 24 24" aria-hidden>
          <path
            d="M7 10V7a5 5 0 0 1 10 0v3"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <rect x="4" y="10" width="16" height="11" rx="2.5" fill="currentColor" />
          <circle cx="12" cy="15.5" r="1.6" fill="#000" />
        </svg>
      </button>
    </main>
  );
}
