// Admin → Server and Checks, the Discord box — spec 0155 Amendment 1 (owner,
// by prompt, 2026-12-06: "Build the Admin box"; canvas
// local/canvases/discord-admin-settings.html).
//
// The bot's key, the server ID and the invite link (and, since spec 0156, the
// app's Client Secret), pasted here instead of into the server's settings
// file: Save switches Discord on (or over) within a few seconds, with no
// terminal and no restart. The key and the secret go one way, as the email
// password does: the page only ever learns that one is saved ("Saved ✓
// (hidden)"); a blank one on Save keeps it. The badge is the
// Discord line (Connected / Not set up / Problem with Discord's reason),
// which this box carries instead of a row of its own in the checks above.

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { NotLoaded, useRead } from "./LoadState";
import {
  discordLine,
  fetchDiscordSettings,
  saveDiscordSettings,
  turnDiscordOff,
  type DiscordSettingsView,
} from "./admin";

/** How often the box re-reads the Discord line: quickly while it connects, else now and then. */
const CONNECTING_MS = 1_500;
const IDLE_MS = 30_000;

const toneClass = (tone: "ok" | "warn" | "bad" | "plain") =>
  tone === "plain" ? "pa-status-word" : `pa-status-word pa-status-word-${tone}`;

export function DiscordPanel() {
  const id = useId();
  const [view, setView] = useState<DiscordSettingsView | null>(null);
  const [key, setKey] = useState("");
  const [serverId, setServerId] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  // Spec 0156 -- the app's Client Secret, for players' Link Discord; never shown back.
  const [secret, setSecret] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const offButton = useRef<HTMLButtonElement | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const adopt = (next: DiscordSettingsView) => {
    setView(next);
    setKey("");
    setSecret("");
    setServerId(next.serverId);
    setInviteUrl(next.inviteUrl);
  };

  // The Discord line only: what is typed in the box stays as typed.
  const reread = useCallback(async () => {
    const next = await fetchDiscordSettings();
    if (next) setView((was) => (was ? { ...was, status: next.status } : next));
  }, []);

  const { failed, again } = useRead(fetchDiscordSettings, adopt);

  const connecting = view?.status.state === "CONNECTING";
  const loaded = view !== null;
  useEffect(() => {
    if (!loaded) return;
    const timer = window.setInterval(
      () => {
        if (!document.hidden) void reread();
      },
      connecting ? CONNECTING_MS : IDLE_MS,
    );
    return () => window.clearInterval(timer);
  }, [reread, connecting, loaded]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setConfirming(false);
    const outcome = await saveDiscordSettings({
      // Blank keeps the saved key (it is never shown to be edited).
      key: key.trim() === "" ? null : key.trim(),
      serverId: serverId.trim(),
      inviteUrl: inviteUrl.trim(),
      clientSecret: secret.trim() === "" ? null : secret.trim(),
    });
    setBusy(false);
    if (outcome.ok) {
      adopt(outcome.view);
      setNotice({ ok: true, text: "Saved. Discord connects within a few seconds." });
    } else {
      setNotice({ ok: false, text: outcome.message });
    }
  };

  const off = async () => {
    setConfirming(false);
    setBusy(true);
    const outcome = await turnDiscordOff();
    setBusy(false);
    if (outcome.ok) {
      adopt(outcome.view);
      setNotice({ ok: true, text: "Discord is off. Voice is hidden everywhere." });
    } else {
      setNotice({ ok: false, text: outcome.message });
    }
  };

  const line = view ? discordLine(view.status) : null;
  const set = view !== null && (view.keySaved || view.serverId !== "");

  return (
    <section className="pa-admin-panel pa-admin-discord" aria-labelledby={`${id}-heading`}>
      <div className="pa-panel-head">
        <h2 id={`${id}-heading`} className="pa-panel-title">
          Discord
        </h2>
        {line && (
          <span className={toneClass(line.state[1])} data-testid="discord-state">
            {line.state[0]}
          </span>
        )}
      </div>

      <div className="pa-admin-email-body">
        {!view && (
          <NotLoaded
            loading="Loading the Discord settings…"
            failed={failed}
            failure="The Discord settings could not be loaded."
            onRetry={again}
          />
        )}
        {line && (
          <p className="pa-admin-email-hint pa-admin-email-source" data-testid="discord-line">
            {line.value}
          </p>
        )}
        {view?.source === "SERVER" && (
          <p className="pa-admin-email-hint pa-admin-email-source" data-testid="discord-source">
            These settings come from the server's settings file. Saving here takes over from it.
          </p>
        )}

        {notice && (
          <div
            className={`pa-notice ${notice.ok ? "pa-notice-ok" : "pa-notice-bad"}`}
            role={notice.ok ? "status" : "alert"}
          >
            <span aria-hidden="true" className="pa-notice-mark" />
            <span className="pa-notice-text">{notice.text}</span>
          </div>
        )}

        {view && (
          <form className="pa-admin-email-form" onSubmit={(event) => void save(event)}>
            <div className="pa-admin-email-row">
              <label className="pa-label" htmlFor={`${id}-key`}>
                Bot key
              </label>
              <input
                id={`${id}-key`}
                className={`pa-input${view.keySaved ? " pa-admin-discord-saved" : ""}`}
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder={view.keySaved ? "Saved ✓ (hidden)" : "Paste the bot's key"}
                value={key}
                onChange={(event) => setKey(event.target.value)}
              />
              <span className="pa-admin-email-hint">
                {view.keySaved
                  ? "The key is never shown again, here or anywhere. Paste a new one to replace it."
                  : "From the Discord Developer Portal → your app → Bot → Reset Token → Copy."}
              </span>
            </div>

            <div className="pa-admin-email-row">
              <label className="pa-label" htmlFor={`${id}-server`}>
                Server ID
              </label>
              <input
                id={`${id}-server`}
                className="pa-input"
                inputMode="numeric"
                autoComplete="off"
                placeholder="A long number, like 1234567890123456789"
                value={serverId}
                onChange={(event) => setServerId(event.target.value)}
              />
              <span className="pa-admin-email-hint">
                Right-click your server's icon in Discord → Copy Server ID.
              </span>
            </div>

            <div className="pa-admin-email-row">
              <label className="pa-label" htmlFor={`${id}-invite`}>
                Invite link (optional)
              </label>
              <input
                id={`${id}-invite`}
                className="pa-input"
                autoComplete="off"
                placeholder="https://discord.gg/…"
                value={inviteUrl}
                onChange={(event) => setInviteUrl(event.target.value)}
              />
              <span className="pa-admin-email-hint">
                Shown to players under the Join Lobby Voice Chat button: "First time? Join the
                Proxic Discord server first."
              </span>
            </div>

            {/* Spec 0156 -- Link Discord: the Client Secret, and the address Discord sends players back to. */}
            <div className="pa-admin-email-row">
              <label className="pa-label" htmlFor={`${id}-secret`}>
                Client Secret
              </label>
              <input
                id={`${id}-secret`}
                className={`pa-input${view.secretSaved ? " pa-admin-discord-saved" : ""}`}
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder={
                  view.secretSaved ? "Saved ✓ (hidden)" : "Paste the app's Client Secret"
                }
                value={secret}
                onChange={(event) => setSecret(event.target.value)}
              />
              <span className="pa-admin-email-hint">
                {view.secretSaved
                  ? "Players can link their Discord. The secret is never shown again; paste a new one to replace it."
                  : "For players' Link Discord button. Discord Developer Portal → your app → OAuth2 → Client Secret → Reset Secret → Copy."}
              </span>
            </div>

            {view.redirectUrl && (
              <div className="pa-admin-email-row">
                <span className="pa-label" id={`${id}-redirect`}>
                  Redirect address
                </span>
                <div className="pa-admin-discord-redirect">
                  <code aria-labelledby={`${id}-redirect`} data-testid="discord-redirect">
                    {view.redirectUrl}
                  </code>
                  <button
                    type="button"
                    className="pa-btn pa-btn-sm"
                    onClick={() => {
                      void navigator.clipboard
                        ?.writeText(view.redirectUrl ?? "")
                        .then(() => setCopied(true))
                        .catch(() => setCopied(false));
                    }}
                  >
                    {copied ? "Copied ✓" : "Copy"}
                  </button>
                </div>
                <span className="pa-admin-email-hint">
                  Paste it in the Discord Developer Portal → your app → OAuth2 → Redirects → Add
                  Redirect, then Save Changes there.
                </span>
              </div>
            )}

            <div className="pa-btn-row">
              <button type="submit" className="pa-btn pa-btn-main" disabled={busy}>
                {busy ? "Saving…" : "Save"}
              </button>
              {set && !confirming && (
                <button
                  ref={offButton}
                  type="button"
                  className="pa-btn pa-btn-danger"
                  disabled={busy}
                  onClick={() => setConfirming(true)}
                >
                  Turn Discord off
                </button>
              )}
            </div>
            {confirming && (
              <div className="pa-admin-confirm" role="alert">
                <span>
                  Turn Discord off? Voice hides for everyone. Channels already made stay in Discord.
                </span>
                <button
                  type="button"
                  className="pa-btn pa-btn-sm pa-btn-danger"
                  onClick={() => void off()}
                >
                  Turn off
                </button>
                {/* Spec 0240: the question takes the keyboard, on its "no". */}
                <button
                  type="button"
                  className="pa-btn pa-btn-sm"
                  autoFocus
                  onClick={() => {
                    setConfirming(false);
                    requestAnimationFrame(() => offButton.current?.focus());
                  }}
                >
                  Keep it on
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    </section>
  );
}
