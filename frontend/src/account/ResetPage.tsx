// Choose a new password — spec 0026 (owner 2026-10-28).
//
// The page a password reset email opens (/reset#<code>). Like the join
// page it is open to a stranger and carries nothing of the signed-in
// pages. The code stays after the "#", so it never reaches the server's or
// Cloudflare's logs; the page hands it over itself. Every dead or wrong
// link reads the same, so a guesser learns nothing.

import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { useAuth } from "./AuthContext";
import { postJson, type AuthUser } from "./auth";
import { NewPassword, StillMissing, passwordMissing } from "./fieldChecks";
import { LinkNotChecked } from "./LinkNotChecked";
import { useLinkCheck } from "./linkCheck";
import { Notice } from "../ui/Notice";
import logo from "../assets/logo-840.webp";
import "../shell/base.css";

export function ResetPage() {
  const { signedIn } = useAuth();
  const navigate = useNavigate();
  // Spec 0154: the link's account, by its email, shown above the boxes so
  // they know whose password it is.
  const { token, stage, dead, recheck } = useLinkCheck<{ email?: string }>("/api/auth/reset/peek");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const missing = passwordMissing(password, again);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (missing.length > 0) return;
    setBusy(true);
    setProblem(null);
    const response = await postJson("/api/auth/reset", { token, password });
    setBusy(false);
    if (response?.ok) {
      const body = (await response.json()) as { user: AuthUser };
      signedIn(body.user);
      void navigate("/play", { replace: true });
      return;
    }
    if (response?.status === 410) {
      dead();
      return;
    }
    const answer = (await response?.json().catch(() => null)) as { detail?: string } | null;
    setProblem(answer?.detail ?? "Your password could not be saved. Try again.");
  };

  return (
    <main className="pa-signin pa-signin-steady">
      <div className="pa-signin-column">
        <h1 className="pa-signin-logo">
          <img src={logo} alt="" width={420} height={140} />
        </h1>

        {stage.kind === "checking" ? null : stage.kind === "unchecked" ? (
          <LinkNotChecked why={stage.why} onRetry={recheck} />
        ) : stage.kind === "dead" ? (
          <section className="pa-signin-form">
            <h2 className="pa-page-title pa-signin-title">This Reset Link No Longer Works</h2>
            <p className="pa-join-sub">
              It may have been used already or replaced by a newer one, or it may have expired
              (links last an hour). Ask the person who runs your Proxic Arena for a new one.
            </p>
            <Link className="pa-btn pa-btn-main pa-btn-wide" to="/login">
              Go to Sign In
            </Link>
          </section>
        ) : (
          <form
            className="pa-signin-form pa-signin-checked"
            onSubmit={(event) => void submit(event)}
          >
            <h2 className="pa-page-title pa-signin-title">Choose a New Password</h2>
            {stage.peek.email && (
              <p className="pa-join-sub pa-signin-under pa-reset-email">{stage.peek.email}</p>
            )}
            {problem && <Notice text={problem} />}
            <NewPassword
              id="reset"
              label="New Password"
              password={password}
              again={again}
              onPassword={setPassword}
              onAgain={setAgain}
            />

            <button
              type="submit"
              className="pa-btn pa-btn-main pa-btn-wide"
              disabled={busy || missing.length > 0}
            >
              {busy ? "Saving…" : "Save Password and Sign In"}
            </button>
            <StillMissing lead="To save your new password, add:" items={missing} />
            <p className="pa-join-hint">Every other device signed in as you is signed out.</p>
          </form>
        )}
      </div>
    </main>
  );
}
