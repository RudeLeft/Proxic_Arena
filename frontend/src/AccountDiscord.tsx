// Spec 0156 (owner, by prompt, 2026-12-06, Q1 "A: a Link Discord button";
// canvas local/canvases/discord-auto-join.html) — the Account page's Discord
// panel, after Profile.
//
// Not linked: a line saying what linking does and a blue LINK DISCORD
// button, which goes to Discord's own "authorize" page (name and picture
// only, never the email). Discord sends the player back here with
// ?discord=linked (or cancelled, expired, taken, failed), said once and then
// taken off the address. Linked: the Discord name and picture, shown only to
// this player, and UNLINK. The whole panel shows only when Discord is set up
// with its Client Secret (or when the player is linked, so they can unlink).

import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { Avatar } from "./avatars";
import { apiFetch } from "./auth";
import { ICON } from "./lobbyView";

export interface DiscordLinkView {
  available: boolean;
  linked: boolean;
  name: string | null;
  face: string | null;
}

/** What Discord's return says, in words (`?discord=`). */
export const LINK_WORDS: Record<string, { ok: boolean; text: string }> = {
  linked: { ok: true, text: "Discord linked." },
  cancelled: { ok: false, text: "Linking was cancelled. Nothing changed." },
  expired: {
    ok: false,
    text: "That took too long, or the link was already used. Press Link Discord again.",
  },
  taken: { ok: false, text: "That Discord account is already linked to another player." },
  failed: { ok: false, text: "Discord could not be reached. Try again in a minute." },
};

export function asLinkView(raw: unknown): DiscordLinkView | null {
  if (!raw || typeof raw !== "object") return null;
  const body = raw as Record<string, unknown>;
  const face = typeof body["face"] === "string" ? body["face"] : null;
  return {
    available: body["available"] === true,
    linked: body["linked"] === true,
    name: typeof body["name"] === "string" ? body["name"] : null,
    // Only this server's copy of the picture (the page's pictures are all its own).
    face: face?.startsWith("/api/voice/link/face") ? face : null,
  };
}

export function AccountDiscord({ fetchFn = fetch }: { fetchFn?: typeof fetch }) {
  const [view, setView] = useState<DiscordLinkView | null>(null);
  const [busy, setBusy] = useState(false);
  const [params, setParams] = useSearchParams();
  const said = params.get("discord");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    said ? (LINK_WORDS[said] ?? null) : null,
  );

  useEffect(() => {
    // Said once: the address loses ?discord= so a reload does not say it again.
    if (said) setParams({}, { replace: true });
  }, [said, setParams]);

  useEffect(() => {
    void apiFetch("/api/voice/link", {}, fetchFn)
      .then((response) => (response.ok ? response.json() : null))
      .then((body: unknown) => setView(asLinkView(body)))
      .catch(() => setView(null));
  }, [fetchFn]);

  if (!view || (!view.available && !view.linked)) return null;

  const link = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const response = await apiFetch("/api/voice/link", { method: "POST" }, fetchFn);
      const body = (await response.json().catch(() => null)) as {
        url?: string;
        detail?: string;
      } | null;
      if (response.ok && body?.url) {
        // Discord's own page, in this tab; it sends the player back here.
        window.location.assign(body.url);
        return;
      }
      setMessage({ ok: false, text: body?.detail ?? "Discord could not be reached. Try again." });
    } catch {
      setMessage({ ok: false, text: "The server could not be reached." });
    }
    setBusy(false);
  };

  const unlink = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const response = await apiFetch("/api/voice/link", { method: "DELETE" }, fetchFn);
      const next = asLinkView(await response.json().catch(() => null));
      if (response.ok && next) {
        setView(next);
        setMessage({ ok: true, text: "Discord unlinked." });
      } else {
        setMessage({ ok: false, text: "That did not work. Try again." });
      }
    } catch {
      setMessage({ ok: false, text: "The server could not be reached." });
    }
    setBusy(false);
  };

  return (
    <section className="pa-panel pa-account-discord" aria-labelledby="discord-head">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title" id="discord-head">
          Discord
        </h2>
        <span
          className={`pa-status-word ${view.linked ? "pa-status-word-ok" : ""}`}
          data-testid="discord-link-state"
        >
          {view.linked ? "Linked" : "Not linked"}
        </span>
        {/* Not linked: Link Discord in the panel top, as Link a computer and
            Open Hall of Champions are, so the words below use the panel's
            whole width (two lines with any font; beside the button they took
            three with CI's Linux fonts and the page scrolled). */}
        {!view.linked && (
          <div className="pa-panel-actions">
            <button
              type="button"
              className="pa-btn pa-btn-sm pa-btn-discord"
              disabled={busy || !view.available}
              onClick={() => void link()}
            >
              Link Discord
            </button>
          </div>
        )}
      </div>
      <div className="pa-account-body">
        {view.linked ? (
          <div className="pa-account-line">
            <div className="pa-account-discord-who">
              {view.face && <Avatar avatar={null} src={view.face} size={ICON} />}
              <div className="pa-account-line-text">
                <div className="pa-account-strong">{view.name}</div>
                <div className="pa-account-sub">
                  Join voice at your table moves you into its voice, and leaving puts you back in
                  Lobby.
                </div>
              </div>
            </div>
            <button type="button" className="pa-btn" disabled={busy} onClick={() => void unlink()}>
              Unlink
            </button>
          </div>
        ) : (
          <div className="pa-account-sub">
            Link your Discord and Join voice at your table moves you into its voice, and back to
            Lobby when you leave. Only you see which Discord account is linked.
          </div>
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
      </div>
    </section>
  );
}
