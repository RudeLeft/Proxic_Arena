// Confirm your new email — spec 0154 decision 3 (owner 2026-12-05).
//
// The page the "Confirm your new email" message opens (/confirm-email#<code>).
// A player's new address takes effect only here, so a typo on the Account
// page cannot lock anybody out. Open to a stranger like the reset page: the
// mail may be read where nobody is signed in, and the code is what proves the
// address is theirs. It stays after the "#", so it never reaches the server's
// or Cloudflare's logs; the page hands it over itself, once.

import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "./AuthContext";
import { apiFetch } from "./auth";
import logo from "./assets/logo-840.webp";
import "./shell/base.css";

type Stage =
  | { kind: "checking" }
  | { kind: "dead"; detail?: string | undefined }
  | { kind: "done"; email: string };

export function ConfirmEmailPage() {
  const { state, setUser } = useAuth();
  const token = window.location.hash.replace(/^#/, "");
  const [stage, setStage] = useState<Stage>({ kind: "checking" });
  // The link works once: a second run of the effect (React's strict mode)
  // must not spend it again and read "no longer works".
  const sent = useRef(false);

  useEffect(() => {
    if (!token) {
      setStage({ kind: "dead" });
      return;
    }
    if (sent.current) return;
    sent.current = true;
    void apiFetch("/api/auth/email/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as {
          email?: string | null;
          detail?: string;
        } | null;
        if (response.ok && body?.email) {
          setStage({ kind: "done", email: body.email });
        } else {
          setStage({ kind: "dead", detail: response.status === 410 ? undefined : body?.detail });
        }
      })
      .catch(() =>
        setStage({ kind: "dead", detail: "The server could not be reached. Try again." }),
      );
  }, [token]);

  // Signed in here as the same player: the page's own copy of you changes too.
  const me = state.status === "authenticated" ? state.user : null;
  useEffect(() => {
    if (stage.kind === "done" && me && me.email !== stage.email)
      setUser({ ...me, email: stage.email });
  }, [stage, me, setUser]);

  return (
    <main className="pa-signin">
      <div className="pa-signin-column">
        <h1 className="pa-signin-logo">
          <img src={logo} alt="Proxic Arena" width={420} height={140} />
        </h1>

        {stage.kind === "checking" ? (
          <p className="pa-visually-hidden" role="status">
            Confirming your email…
          </p>
        ) : stage.kind === "dead" ? (
          <section className="pa-join-card" aria-labelledby="confirm-dead">
            <h2 id="confirm-dead" className="pa-join-title">
              This link no longer works
            </h2>
            <p className="pa-join-sub">
              {stage.detail ??
                "It may have been used already or replaced by a newer one, or it may have expired (links last an hour). Change your email again on the Account page to get a new one."}
            </p>
            <Link className="pa-btn pa-btn-main pa-btn-wide" to={me ? "/account" : "/login"}>
              {me ? "Go to your account" : "Go to sign in"}
            </Link>
          </section>
        ) : (
          <section className="pa-join-card" aria-labelledby="confirm-done">
            <h2 id="confirm-done" className="pa-join-title">
              Your email is changed
            </h2>
            <p className="pa-join-sub">Your Proxic Arena email is now {stage.email}.</p>
            <Link className="pa-btn pa-btn-main pa-btn-wide" to={me ? "/play" : "/login"}>
              {me ? "Go to the lobby" : "Go to sign in"}
            </Link>
          </section>
        )}
      </div>
    </main>
  );
}
