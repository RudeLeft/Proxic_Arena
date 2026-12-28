// The Account page's "Email" panel — spec 0026; laid out by spec 0138.
//
// Where a password reset goes, and since spec 0154 what you sign in with.
// Decision 3: a new address gets a link first, and nothing changes until
// it is clicked (one use, one hour), so a typo cannot lock anyone out. The
// old address is told when it changes. It asks for the current password
// (spec 0305, owner 2026-12-27), so an open laptop is not enough to move an account.

import { Sign } from "../ui/Sign";
import { useEffect, useLayoutEffect, useState, type FormEvent } from "react";
import { LoadFailed, useRead } from "../ui/LoadState";
import { Notice } from "../ui/Notice";
import { NETWORK_FAILURE, apiFetch, postJson } from "./auth";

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
  const [password, setPassword] = useState("");
  /** With `sentTo`: a link was just sent there, and this says so in place of the waiting line. */
  const [message, setMessage] = useState<{ ok: boolean; text: string; sentTo?: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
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
    // Opened, run out or replaced: "We sent a link" is said no more.
    setMessage((said) => (said?.sentTo && said.sentTo !== body.waiting?.email ? null : said));
    // Not over what was typed; an address not touched follows a change confirmed elsewhere.
    setDraft((typed) => (!typed || typed === email ? (body.email ?? "") : typed));
  });

  // The link may have been opened in another tab: look again on coming back.
  // A layout effect, so it listens from the moment the words are on the page.
  const linkOut = waiting !== null || message?.sentTo !== undefined;
  useLayoutEffect(() => {
    if (!linkOut) return undefined;
    const look = () => void again();
    window.addEventListener("focus", look);
    return () => window.removeEventListener("focus", look);
  }, [linkOut, again]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const response = await postJson("/api/auth/email", { email: draft, currentPassword: password });
    setBusy(false);
    if (!response) {
      setMessage({ ok: false, text: `${NETWORK_FAILURE.detail} Try again.` });
      return;
    }
    // Kept after any other refusal, so another address can be tried.
    if (response.ok || response.status === 401) setPassword("");
    const body = (await response.json().catch(() => null)) as {
      email?: string | null;
      sentTo?: string | null;
      detail?: string;
    } | null;
    if (response.status === 202 && body?.sentTo) {
      // Nothing changed yet: the box goes back to the address in use.
      setWaiting(null);
      setDraft(email ?? "");
      setMessage({
        ok: true,
        text: `We sent a link to ${body.sentTo}. Your email changes when you click it.`,
        sentTo: body.sentTo,
      });
    } else if (response.ok && body?.email) {
      setEmail(body.email);
      setDraft(body.email);
      setMessage({ ok: true, text: "That is already your email." });
    } else {
      setMessage({ ok: false, text: body?.detail ?? "That email address could not be saved." });
      // An earlier link may have ended with this try: say only what still waits.
      if (linkOut) void again();
    }
  };

  return (
    <section className="pa-panel">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title">Email</h2>
      </div>
      <form className="pa-account-body" onSubmit={(event) => void save(event)}>
        <div className="pa-account-pair">
          <div>
            <label className="pa-label" htmlFor="account-email">
              Email Address
            </label>
            <input
              className="pa-input"
              id="account-email"
              type="email"
              autoComplete="email"
              // Spec 0259 item 8: no sample address while the real one is read.
              placeholder={email === undefined && !failed ? "Loading…" : "you@example.com"}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              required
            />
          </div>
          <div>
            <label className="pa-label" htmlFor="account-email-password">
              Current Password
            </label>
            <div className="pa-account-inline">
              <input
                className="pa-input"
                id="account-email-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              {/* "Change" (spec 0154 decision 3: it sends a link first); its name
                  says what it changes, as there are two buttons on the page. */}
              <button
                type="submit"
                className="pa-btn"
                disabled={
                  busy || password.length === 0 || draft.trim().toLowerCase() === (email ?? "")
                }
              >
                Change
              </button>
            </div>
          </div>
        </div>
        {/* Its line kept while the address is read, so nothing moves when it lands. */}
        <p className="pa-account-hint" id="account-email-hint">
          {email === undefined
            ? " "
            : email
              ? "Password resets are sent here."
              : "You have no email address yet. Add one so a forgotten password can be reset."}
        </p>
        {waiting && !message?.sentTo && (
          <p className="pa-email-waiting">
            <Sign of="mail" /> Waiting for you to open the link we sent to{" "}
            <strong>{waiting.email}</strong>. Until then, you sign in with your old email.
          </p>
        )}
        {email === undefined && failed && (
          <LoadFailed text="Your email address could not be loaded." onRetry={again} />
        )}
        {message && <Notice ok={message.ok} text={message.text} className="pa-account-message" />}
      </form>
    </section>
  );
}
