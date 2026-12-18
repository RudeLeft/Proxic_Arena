// Create your account — spec 0014 (owner 2026-10-25).
//
// The page an invitation link opens (/join#<code>). Like Sign in it is
// open to a stranger and carries nothing of the signed-in pages. The code
// stays after the "#", so it never reaches the server's or Cloudflare's
// logs; the page hands it over itself. Every dead or wrong link reads the
// same, so a guesser learns nothing.

import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { useAuth } from "./AuthContext";
import { apiFetch, type AuthUser } from "./auth";
import {
  CheckRule,
  CheckedInput,
  MAX_DISPLAY_NAME,
  StillMissing,
  againOk,
  displayNameMissing,
  displayNameOk,
  passwordMissing,
  passwordOk,
  passwordRule,
} from "./fieldChecks";
import { LinkNotChecked, notChecked, type NotChecked } from "./LinkNotChecked";
import logo from "./assets/logo-840.webp";
import "./shell/base.css";

interface Peek {
  email: string;
  invitedBy: string;
}

type Stage =
  | { kind: "checking" }
  | { kind: "dead" }
  | { kind: "unchecked"; why: NotChecked }
  | { kind: "ready"; peek: Peek };

async function post(path: string, body: unknown): Promise<Response | null> {
  try {
    return await apiFetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return null;
  }
}

export function JoinPage() {
  const { state, setUser } = useAuth();
  const navigate = useNavigate();
  const token = window.location.hash.replace(/^#/, "");
  const [stage, setStage] = useState<Stage>({ kind: "checking" });
  const [displayName, setDisplayName] = useState("");
  /** Spec 0154 decision 1 — the name the server said someone already has. */
  const [takenName, setTakenName] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Try again, after a check the server did not answer. */
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!token) {
      setStage({ kind: "dead" });
      return;
    }
    void post("/api/auth/join/peek", { token }).then(async (response) => {
      if (!response?.ok) {
        // Spec 0240: no answer is not a dead link.
        const why = await notChecked(response);
        setStage(why ? { kind: "unchecked", why } : { kind: "dead" });
        return;
      }
      const peek = (await response.json()) as Peek;
      setStage({ kind: "ready", peek });
    });
  }, [token, tries]);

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
    const response = await post("/api/auth/join", { token, displayName, password });
    setBusy(false);
    if (response?.status === 201) {
      const body = (await response.json()) as { user: AuthUser };
      setUser(body.user);
      void navigate("/play", { replace: true });
      return;
    }
    if (response?.status === 410) {
      setStage({ kind: "dead" });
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
    <main className="pa-signin">
      <div className="pa-signin-column">
        <h1 className="pa-signin-logo">
          <img src={logo} alt="Proxic Arena" width={420} height={140} />
        </h1>

        {state.status === "authenticated" ? (
          <div role="status" className="pa-notice">
            <span aria-hidden="true" className="pa-notice-mark" />
            <span className="pa-notice-text">
              You are signed in as {state.user.displayName}. To use this invitation, open it in a
              private window or sign out first.
              <span className="pa-notice-sub">
                <Link to="/play">Go to the lobby</Link>
              </span>
            </span>
          </div>
        ) : stage.kind === "checking" ? (
          <p className="pa-visually-hidden" role="status">
            Checking your invitation…
          </p>
        ) : stage.kind === "unchecked" ? (
          <LinkNotChecked
            why={stage.why}
            onRetry={() => {
              setStage({ kind: "checking" });
              setTries((n) => n + 1);
            }}
          />
        ) : stage.kind === "dead" ? (
          <section className="pa-join-card" aria-labelledby="join-dead">
            <h2 id="join-dead" className="pa-join-title">
              This invitation is no longer valid
            </h2>
            <p className="pa-join-sub">
              It may have been used already or canceled, or it may have expired. Ask whoever invited
              you for a new one.
            </p>
            <Link className="pa-btn pa-btn-main pa-btn-wide" to="/login">
              Go to sign in
            </Link>
          </section>
        ) : (
          <section className="pa-join-card" aria-labelledby="join-title">
            <h2 id="join-title" className="pa-join-title">
              Create your account
            </h2>
            <p className="pa-join-sub">Invited by {stage.peek.invitedBy}</p>
            {problem && (
              <div role="alert" className="pa-notice pa-notice-bad">
                <span aria-hidden="true" className="pa-notice-mark" />
                <span className="pa-notice-text">{problem}</span>
              </div>
            )}
            <form className="pa-signin-form" onSubmit={(event) => void submit(event)}>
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
                Display name
              </label>
              <CheckedInput
                ok={displayNameOk(displayName) && !nameTaken}
                id="join-name"
                autoComplete="nickname"
                value={displayName}
                maxLength={MAX_DISPLAY_NAME}
                placeholder="What other players see"
                onChange={(event) => setDisplayName(event.target.value)}
                aria-describedby="join-name-hint"
                required
              />
              <CheckRule
                id="join-name-hint"
                ok={displayNameOk(displayName) && !nameTaken}
                wrong={nameTaken}
              >
                {nameTaken
                  ? "Someone already uses that name. Try another."
                  : `What other players see, up to ${MAX_DISPLAY_NAME} characters. You can change it later.`}
              </CheckRule>

              <label className="pa-label" htmlFor="join-password">
                Password
              </label>
              <CheckedInput
                ok={passwordOk(password)}
                id="join-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-describedby="join-password-check"
                required
              />
              <CheckRule id="join-password-check" ok={passwordOk(password)}>
                {passwordRule(password)}
              </CheckRule>

              <label className="pa-label" htmlFor="join-again">
                Confirm password
              </label>
              <CheckedInput
                ok={againOk(password, again)}
                id="join-again"
                type="password"
                autoComplete="new-password"
                value={again}
                onChange={(event) => setAgain(event.target.value)}
                aria-describedby="join-again-check"
                required
              />
              <CheckRule
                id="join-again-check"
                ok={againOk(password, again)}
                wrong={again.length > 0}
              >
                {again.length === 0
                  ? "The same password again"
                  : againOk(password, again)
                    ? "Matches"
                    : "Doesn't match yet"}
              </CheckRule>

              <button
                type="submit"
                className="pa-btn pa-btn-main pa-btn-wide"
                disabled={busy || missing.length > 0}
              >
                {busy ? "Creating…" : "Create account"}
              </button>
              <StillMissing lead="To create your account, add:" items={missing} />
            </form>
          </section>
        )}
      </div>
    </main>
  );
}
