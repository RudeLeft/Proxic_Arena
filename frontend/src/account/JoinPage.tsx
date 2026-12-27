// Create your account — spec 0014 (owner 2026-10-25).
//
// The page an invitation link opens (/join#<code>). Like Sign in it is
// open to a stranger and carries nothing of the signed-in pages. The code
// stays after the "#", so it never reaches the server's or Cloudflare's
// logs; the page hands it over itself. Every dead or wrong link reads the
// same, so a guesser learns nothing.

import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { useAuth } from "./AuthContext";
import { postJson, type AuthUser } from "./auth";
import {
  CheckRule,
  CheckedInput,
  MAX_DISPLAY_NAME,
  NewPassword,
  StillMissing,
  displayNameMissing,
  displayNameOk,
  passwordMissing,
} from "./fieldChecks";
import { LinkNotChecked } from "./LinkNotChecked";
import { useLinkCheck } from "./linkCheck";
import { Notice } from "../ui/Notice";
import logo from "../assets/logo-840.webp";
import "../shell/base.css";

interface Peek {
  email: string;
  invitedBy: string;
}

export function JoinPage() {
  const { state, signedIn } = useAuth();
  const navigate = useNavigate();
  const { token, stage, dead, recheck } = useLinkCheck<Peek>("/api/auth/join/peek");
  const [displayName, setDisplayName] = useState("");
  /** Spec 0154 decision 1 — the name the server said someone already has. */
  const [takenName, setTakenName] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Spec 0041: every box says whether it's right, and the button what's missing.
  const nameTaken = takenName !== null && takenName === displayName.trim().toLowerCase();
  const missing = [
    ...displayNameMissing(displayName),
    ...(nameTaken ? ["a display name nobody else uses"] : []),
    ...passwordMissing(password, again),
  ];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (missing.length > 0) return;
    setBusy(true);
    setProblem(null);
    const response = await postJson("/api/auth/join", { token, displayName, password });
    setBusy(false);
    if (response?.status === 201) {
      const body = (await response.json()) as { user: AuthUser };
      signedIn(body.user);
      void navigate("/play", { replace: true });
      return;
    }
    if (response?.status === 410) {
      dead();
      return;
    }
    const answer = (await response?.json().catch(() => null)) as {
      errorCode?: string;
      detail?: string;
    } | null;
    if (answer?.errorCode === "DISPLAY_NAME_TAKEN") {
      // Said under the box itself (the approved page), not at the top.
      setTakenName(displayName.trim().toLowerCase());
      return;
    }
    setProblem(answer?.detail ?? "Your account could not be created. Try again.");
  };

  return (
    <main className="pa-signin pa-signin-steady">
      <div className="pa-signin-column">
        <h1 className="pa-signin-logo">
          <img src={logo} alt="" width={420} height={140} />
        </h1>

        {state.status === "authenticated" ? (
          <div className="pa-notice">
            <span className="pa-notice-mark" />
            <span className="pa-notice-text">
              You are signed in as {state.user.displayName}. To use this invitation, open it in a
              private window or sign out first.
              <span className="pa-notice-sub">
                <Link to="/play">Go to the Lobby</Link>
              </span>
            </span>
          </div>
        ) : stage.kind === "checking" ? null : stage.kind === "unchecked" ? (
          <LinkNotChecked why={stage.why} onRetry={recheck} />
        ) : stage.kind === "dead" ? (
          <section className="pa-signin-form">
            <h2 className="pa-page-title pa-signin-title">This Invitation Is No Longer Valid</h2>
            <p className="pa-join-sub">
              It may have been used already or canceled, or it may have expired. Ask whoever invited
              you for a new one.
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
            <h2 className="pa-page-title pa-signin-title">Create Your Account</h2>
            <p className="pa-join-sub pa-signin-under">Invited by {stage.peek.invitedBy}</p>
            {problem && <Notice text={problem} />}
            {/* Spec 0154: the invited address, what they sign in with. Filled
                in, not editable here; no Username box any more. */}
            <label className="pa-label" htmlFor="join-email">
              Email
            </label>
            <input
              className="pa-input pa-input-readonly"
              id="join-email"
              type="email"
              autoComplete="username"
              value={stage.peek.email}
              readOnly
            />

            <label className="pa-label" htmlFor="join-name">
              Display Name
            </label>
            <CheckedInput
              ok={displayNameOk(displayName) && !nameTaken}
              id="join-name"
              autoComplete="nickname"
              value={displayName}
              maxLength={MAX_DISPLAY_NAME}
              placeholder="What other players see"
              onChange={(event) => setDisplayName(event.target.value)}
              required
            />
            <CheckRule ok={displayNameOk(displayName) && !nameTaken} wrong={nameTaken}>
              {nameTaken
                ? "Someone already uses that name. Try another."
                : `What other players see, up to ${MAX_DISPLAY_NAME} characters. You can change it later.`}
            </CheckRule>

            <NewPassword
              id="join"
              label="Password"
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
              {busy ? "Creating…" : "Create Account"}
            </button>
            <StillMissing lead="To create your account, add:" items={missing} />
          </form>
        )}
      </div>
    </main>
  );
}
