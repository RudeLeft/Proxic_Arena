// Sign in — PHASE_03 §3.65–§3.71; PHASE_07 §7.63 and the canvas's Login
// artboard. The only page a stranger is sent (owner 2026-10-24): it
// carries the basics' styles and nothing of the signed-in pages.

import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { useAuth } from "./AuthContext";
import type { LoginFailure } from "./auth";
import logo from "./assets/logo-840.webp";
import "./shell/base.css";

/**
 * The notice, in its own slot inside the form, above Sign in (spec 0132,
 * review #18): the slot keeps its space when empty, so a wrong password
 * moves nothing.
 */
function SignInNotice({ expired, failure }: { expired: boolean; failure: LoginFailure | null }) {
  if (failure?.errorCode === "TOO_MANY_ATTEMPTS") {
    return (
      <div role="alert" className="pa-notice pa-notice-warn">
        <span aria-hidden="true" className="pa-notice-mark" />
        <span className="pa-notice-text">
          {failure.detail}
          <span className="pa-notice-sub">
            This is only a short wait, not a lock. Nothing has been switched off, and no one can
            lock you out by guessing.
          </span>
        </span>
      </div>
    );
  }
  if (failure) {
    return (
      <div role="alert" className="pa-notice pa-notice-bad">
        <span aria-hidden="true" className="pa-notice-mark" />
        {/* The server's own sentence: the page never says "no such user"
            (§3.44). */}
        <span className="pa-notice-text">{failure.detail}</span>
      </div>
    );
  }
  if (expired) {
    // §3.74 — not an error treatment: nothing broke.
    return (
      <div role="status" className="pa-notice">
        <span aria-hidden="true" className="pa-notice-mark" />
        <span className="pa-notice-text">Your session ended. Please sign in again.</span>
      </div>
    );
  }
  return null;
}

/**
 * Spec 0259 item 5: where a player signed out on a page goes after signing in
 * again (RequireAuth keeps it); the Lobby otherwise. A path of this site only.
 */
function backTo(state: unknown): string {
  const back = (state as { back?: unknown } | null)?.back;
  return typeof back === "string" && back.startsWith("/") && !back.startsWith("//")
    ? back
    : "/play";
}

export function LoginPage() {
  const { state, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [failure, setFailure] = useState<LoginFailure | null>(null);
  const [busy, setBusy] = useState(false);

  // §3.66 — an already-authenticated visitor goes to the app, not a
  // login form they do not need: the lobby (owner 2026-10-24), or the page
  // a player was signed out on (spec 0259 item 5), never an address a link
  // carries. A sign-in lands here too, before submit's own navigate.
  if (state.status === "authenticated") return <Navigate to={backTo(location.state)} replace />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setFailure(null);
    const refused = await signIn(email, password);
    setBusy(false);
    if (refused) {
      setFailure(refused);
      // The password field is cleared and the email kept: a
      // mistyped password is the common case, and making someone
      // retype their email as well is a small punishment for it.
      setPassword("");
      return;
    }
    void navigate(backTo(location.state), { replace: true });
  };

  return (
    <main className="pa-signin pa-signin-steady">
      <div className="pa-signin-column">
        <h1 className="pa-signin-logo">
          <img src={logo} alt="Proxic Arena" width={420} height={140} />
        </h1>

        <form className="pa-signin-form" onSubmit={(event) => void submit(event)}>
          <h2 className="pa-page-title pa-signin-title">Sign In</h2>
          {/* Spec 0154: the email is what you sign in with, labelled just
              "Email" (owner's wording). Text with the email keyboard and
              autofill; the server answers a typo, in one sentence for
              every reason. */}
          <label className="pa-label" htmlFor="email">
            Email
          </label>
          <input
            className="pa-input"
            id="email"
            name="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />

          <label className="pa-label" htmlFor="password">
            Password
          </label>
          <input
            className="pa-input"
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />

          <div className="pa-signin-slot">
            <SignInNotice
              expired={state.status === "anonymous" && state.reason === "expired"}
              failure={failure}
            />
          </div>

          <button type="submit" className="pa-btn pa-btn-main pa-btn-wide" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
          <p className="pa-signin-forgot">
            Forgot your password? Ask the person who runs this Arena to send you a reset link.
          </p>
        </form>
      </div>
    </main>
  );
}
