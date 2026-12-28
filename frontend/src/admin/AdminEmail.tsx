// The Email account tab — spec 0014 amendment 1 (owner 2026-10-25).
//
// The account invitations are sent from, filled in here instead of in the
// server's settings file, so changing provider is a form. The password goes
// one way: typed here, saved sealed on the server, never shown again (the
// page knows only that one is saved). A test email says whether it works,
// and if not, why.

import { useId, useRef, useState, type FormEvent } from "react";
import { Ask } from "../ui/Ask";
import { arrowKeys } from "../ui/arrowKeys";
import { NotLoaded, useRead } from "../ui/LoadState";
import { Notice } from "../ui/Notice";
import {
  fetchMailSettings,
  removeMailSettings,
  saveMailSettings,
  testMail,
  type MailSettingsView,
} from "./mailSettings";

/** Where the settings in use come from, in words. */
function sourceText(view: MailSettingsView): string {
  switch (view.source) {
    case "ADMIN":
      return "Invitations are emailed with these settings.";
    case "SERVER":
      return "Invitations are emailed with the server's settings file. Saving here takes over from it.";
    default:
      return "Not set up: Invite gives you the link to send yourself until this is filled in.";
  }
}

export function EmailPanel() {
  const id = useId();
  const [view, setView] = useState<MailSettingsView | null>(null);
  const [host, setHost] = useState("");
  const [port, setPort] = useState("587");
  const [security, setSecurity] = useState<"starttls" | "ssl">("starttls");
  const [username, setUsername] = useState("");
  const [from, setFrom] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [testTo, setTestTo] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ sent: boolean; detail: string } | null>(null);

  const adopt = (next: MailSettingsView) => {
    setView(next);
    setHost(next.host);
    setPort(String(next.port || 587));
    setSecurity(next.security === "ssl" ? "ssl" : "starttls");
    setUsername(next.username);
    setFrom(next.from);
    setPassword("");
    // An earlier test was of the settings before these.
    setTestResult(null);
  };

  const { failed, again } = useRead(fetchMailSettings, adopt);

  /** Spec 0305 -- the saved password is only for the server and username it was typed for. */
  const passwordAgain =
    view?.source === "ADMIN" &&
    view.passwordSaved &&
    (host.trim().toLowerCase() !== view.host.toLowerCase() || username.trim() !== view.username);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const outcome = await saveMailSettings({
      host,
      port: Number(port),
      security,
      username,
      from,
      // Blank keeps the saved password (it is never shown to be edited).
      password: password === "" ? null : password,
    });
    setBusy(false);
    if (outcome.ok) {
      adopt(outcome.value);
      setNotice({ ok: true, text: "Saved. Send a test email to check it." });
    } else {
      setNotice({ ok: false, text: outcome.message });
    }
  };

  /** Spec 0244 -- asked first. */
  const [asking, setAsking] = useState(false);
  const removeButton = useRef<HTMLButtonElement | null>(null);

  const remove = async () => {
    const outcome = await removeMailSettings();
    if (outcome.ok) {
      adopt(outcome.value);
      setNotice({ ok: true, text: "Removed." });
    } else {
      setNotice({ ok: false, text: outcome.message });
    }
  };

  const test = async (event: FormEvent) => {
    event.preventDefault();
    setTesting(true);
    setTestResult(await testMail(testTo));
    setTesting(false);
  };

  const gmail = () => {
    setHost("smtp.gmail.com");
    setPort("587");
    setSecurity("starttls");
  };

  return (
    <section className="pa-admin-panel pa-admin-email">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title">Email Account</h2>
      </div>

      <div className="pa-admin-email-body">
        {/* Spec 0140 (1): where the settings come from was the panel's note;
            it is the one place that says so, so it moves into the body. */}
        {view && (
          <p className="pa-admin-email-hint pa-admin-email-source" data-testid="email-source">
            {sourceText(view)}
          </p>
        )}
        {/* Not before the saved settings have come: typing first and then
            having the load overwrite it lost what was typed. */}
        {!view && (
          <NotLoaded
            loading="Loading the email settings…"
            failed={failed}
            failure="The email settings could not be loaded."
            onRetry={again}
          />
        )}

        {notice && <Notice {...notice} />}

        {view && (
          <>
            <form className="pa-admin-email-form" onSubmit={(event) => void save(event)}>
              <div className="pa-admin-email-row">
                <label className="pa-label" htmlFor={`${id}-host`}>
                  Email Server
                </label>
                <div className="pa-admin-email-inline">
                  <input
                    id={`${id}-host`}
                    className="pa-input"
                    placeholder="smtp.gmail.com"
                    autoComplete="off"
                    value={host}
                    onChange={(event) => setHost(event.target.value)}
                    required
                  />
                  <button type="button" className="pa-btn pa-btn-sm" onClick={gmail}>
                    Use Gmail's
                  </button>
                </div>
              </div>

              <div className="pa-admin-email-pair">
                <div className="pa-admin-email-row">
                  <label className="pa-label" htmlFor={`${id}-port`}>
                    Port
                  </label>
                  <input
                    id={`${id}-port`}
                    className="pa-input"
                    inputMode="numeric"
                    value={port}
                    onChange={(event) => setPort(event.target.value.replace(/\D/g, ""))}
                    required
                  />
                </div>
                <div className="pa-admin-email-row">
                  <span className="pa-label">Security</span>
                  <div className="pa-admin-invite-role" onKeyDown={arrowKeys("both")}>
                    {(
                      [
                        ["starttls", "STARTTLS (587)"],
                        ["ssl", "SSL (465)"],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        className={`pa-choice${security === value ? " pa-choice-on" : ""}`}
                        onClick={() => {
                          setSecurity(value);
                          setPort(value === "ssl" ? "465" : "587");
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pa-admin-email-row">
                <label className="pa-label" htmlFor={`${id}-user`}>
                  Username
                </label>
                <input
                  id={`${id}-user`}
                  className="pa-input"
                  placeholder="proxicarena@gmail.com"
                  autoComplete="off"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                />
              </div>

              <div className="pa-admin-email-row">
                <label className="pa-label" htmlFor={`${id}-password`}>
                  Password
                </label>
                <input
                  id={`${id}-password`}
                  className="pa-input"
                  type="password"
                  autoComplete="new-password"
                  placeholder={
                    passwordAgain
                      ? "Type the password again: the server or username changed."
                      : view?.passwordSaved
                        ? "A password is saved. Type a new one to replace it."
                        : "The app password"
                  }
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required={passwordAgain}
                />
                <span className="pa-admin-email-hint">
                  Saved encrypted on the server and never shown again, here or anywhere.
                </span>
              </div>

              <div className="pa-admin-email-row">
                <label className="pa-label" htmlFor={`${id}-from`}>
                  From
                </label>
                <input
                  id={`${id}-from`}
                  className="pa-input"
                  placeholder="Proxic Arena <proxicarena@gmail.com>"
                  autoComplete="off"
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                  required
                />
                <span className="pa-admin-email-hint">
                  The name and address invitations come from. Usually the same address as the
                  username.
                </span>
              </div>

              <div className="pa-btn-row">
                <button type="submit" className="pa-btn pa-btn-main" disabled={busy}>
                  {busy ? "Saving…" : "Save"}
                </button>
                {view?.source === "ADMIN" && !asking && (
                  <button
                    ref={removeButton}
                    type="button"
                    className="pa-btn pa-btn-danger"
                    onClick={() => setAsking(true)}
                  >
                    Remove These Settings
                  </button>
                )}
              </div>
              {asking && (
                <Ask
                  ask="Remove These Email Settings?"
                  why="Arena can't send invitations or password resets until you set up email again."
                  no="Keep Settings"
                  yes="Remove Settings"
                  back={removeButton}
                  onNo={() => setAsking(false)}
                  onYes={() => {
                    setAsking(false);
                    void remove();
                  }}
                />
              )}
            </form>

            <form className="pa-admin-email-test" onSubmit={(event) => void test(event)}>
              <label className="pa-label" htmlFor={`${id}-test`}>
                Send a Test Email to
              </label>
              <div className="pa-admin-email-inline">
                <input
                  id={`${id}-test`}
                  className="pa-input"
                  type="email"
                  placeholder="you@example.com"
                  value={testTo}
                  onChange={(event) => setTestTo(event.target.value)}
                  required
                />
                <button
                  type="submit"
                  className="pa-btn"
                  disabled={testing || view?.source === "NONE"}
                >
                  {testing ? "Sending…" : "Send Test"}
                </button>
              </div>
              {testResult && (
                <p
                  className={`pa-admin-email-result ${testResult.sent ? "pa-admin-email-good" : "pa-admin-email-bad"}`}
                >
                  {testResult.sent ? "✓ " : ""}
                  {testResult.detail}
                </p>
              )}
            </form>
          </>
        )}
      </div>
    </section>
  );
}
