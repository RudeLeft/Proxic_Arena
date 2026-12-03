// The Account page's "Email" panel — spec 0026; laid out by spec 0138.
//
// Where a password reset goes. The old address is told when it changes
// (no password asked since owner 2026-10-28).

import { useEffect, useState, type FormEvent } from "react";
import { apiFetch } from "./auth";

export function AccountEmail() {
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    void apiFetch("/api/auth/email")
      .then(async (response) =>
        response.ok ? ((await response.json()) as { email: string | null }) : null,
      )
      .catch(() => null)
      .then((body) => {
        setEmail(body?.email ?? null);
        setDraft(body?.email ?? "");
      });
  }, []);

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
      email?: string;
      detail?: string;
    } | null;
    if (response.ok && body?.email) {
      setEmail(body.email);
      setDraft(body.email);
      setMessage({ ok: true, text: "Email address saved." });
    } else {
      setMessage({ ok: false, text: body?.detail ?? "That email address could not be saved." });
    }
  };

  return (
    <section className="pa-panel" aria-labelledby="email-head">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title" id="email-head">
          Email
        </h2>
        <span className="pa-panel-note">for password resets</span>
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
            placeholder="you@example.com"
            aria-describedby="account-email-hint"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            required
          />
          {/* "Save" on screen (canvas 4); its name says what it saves, as there are two. */}
          <button
            type="submit"
            className="pa-btn"
            aria-label="Save email address"
            disabled={draft.trim() === (email ?? "")}
          >
            Save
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
