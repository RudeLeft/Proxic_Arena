// The Account page's "Email" panel — spec 0026; laid out by spec 0138.
//
// Where a password reset goes, and since spec 0154 what you sign in with.
// Decision 3: a new address gets a link first, and nothing changes until
// it is clicked (one use, one hour), so a typo cannot lock anyone out. The
// old address is told when it changes (no password asked since owner
// 2026-10-28).

import { useEffect, useState, type FormEvent } from "react";
import { LoadFailed, useRead } from "./LoadState";
import { apiFetch } from "./auth";

/** Spec 0244 (Decision 107 S5) — a change that waits for its link to be opened. */
interface Waiting {
  email: string;
  expiresAt: string;
}

interface EmailAnswer {
  email: string | null;
  waiting?: Waiting | null;
}

/** The address in use, or null when it could not be read (spec 0240: never told as "no address"). */
async function readEmail(): Promise<EmailAnswer | null> {
  try {
    const response = await apiFetch("/api/auth/email");
    return response.ok ? ((await response.json()) as EmailAnswer) : null;
  } catch {
    return null;
  }
}

export function AccountEmail() {
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [waiting, setWaiting] = useState<Waiting | null>(null);

  // The line goes when the link runs out.
  useEffect(() => {
    if (!waiting) return undefined;
    const left = Date.parse(waiting.expiresAt) - Date.now();
    const timer = setTimeout(() => setWaiting(null), Math.max(0, left));
    return () => clearTimeout(timer);
  }, [waiting]);

  const { failed, again } = useRead(readEmail, (body) => {
    setEmail(body.email ?? null);
    setWaiting(body.waiting ?? null);
    // Not over what was typed; an address not touched follows a change confirmed elsewhere.
    setDraft((typed) => (!typed || typed === email ? (body.email ?? "") : typed));
  });

  // The link may have been opened in another tab: look again on coming back.
  useEffect(() => {
    if (!waiting) return undefined;
    const look = () => void again();
    window.addEventListener("focus", look);
    return () => window.removeEventListener("focus", look);
  }, [waiting, again]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    let response: Response;
    try {
      response = await apiFetch("/api/auth/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: draft }),
      });
    } catch {
      setMessage({ ok: false, text: "The server could not be reached. Try again." });
      return;
    }
    const body = (await response.json().catch(() => null)) as {
      email?: string | null;
      sentTo?: string | null;
      detail?: string;
    } | null;
    if (response.status === 202 && body?.sentTo) {
      // Nothing changed yet: the box goes back to the address in use. The
      // message says it now; the waiting line says it after a reload.
      setWaiting(null);
      setDraft(email ?? "");
      setMessage({
        ok: true,
        text: `We sent a link to ${body.sentTo}. Your email changes when you click it.`,
      });
    } else if (response.ok && body?.email) {
      setEmail(body.email);
      setDraft(body.email);
      setMessage({ ok: true, text: "That is already your email." });
    } else {
      setMessage({ ok: false, text: body?.detail ?? "That email address could not be saved." });
      // An earlier link may have ended with this try: say only what still waits.
      if (waiting) void again();
    }
  };

  return (
    <section className="pa-panel" aria-labelledby="email-head">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title" id="email-head">
          Email
        </h2>
      </div>
      <form className="pa-account-body" onSubmit={(event) => void save(event)}>
        <label className="pa-label" htmlFor="account-email">
          Email address
        </label>
        <div className="pa-account-inline">
          <input
            className="pa-input"
            id="account-email"
            type="email"
            autoComplete="email"
            // Spec 0259 item 8: no sample address while the real one is read.
            placeholder={email === undefined && !failed ? "Loading…" : "you@example.com"}
            aria-describedby="account-email-hint"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            required
          />
          {/* "Change" (spec 0154 decision 3: it sends a link first); its name
              says what it changes, as there are two buttons on the page. */}
          <button
            type="submit"
            className="pa-btn"
            aria-label="Change email"
            disabled={draft.trim().toLowerCase() === (email ?? "")}
          >
            Change
          </button>
        </div>
        {/* Its line kept while the address is read, so nothing moves when it lands. */}
        <p className="pa-account-hint" id="account-email-hint">
          {email === undefined
            ? " "
            : email
              ? "Password resets are sent here."
              : "You have no email address yet. Add one so a forgotten password can be reset."}
        </p>
        {waiting && (
          <p className="pa-email-waiting">
            ✉ Waiting for you to open the link we sent to <strong>{waiting.email}</strong>. Until
            then, you sign in with your old email.
          </p>
        )}
        {email === undefined && failed && (
          <LoadFailed text="Your email address could not be loaded." onRetry={again} />
        )}
        {message && (
          <div
            role={message.ok ? "status" : "alert"}
            className={`pa-notice ${message.ok ? "pa-notice-ok" : "pa-notice-bad"} pa-account-message`}
          >
            <span aria-hidden="true" className="pa-notice-mark" />
            <span className="pa-notice-text">{message.text}</span>
          </div>
        )}
      </form>
    </section>
  );
}
