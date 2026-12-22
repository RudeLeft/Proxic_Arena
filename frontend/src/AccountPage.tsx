// The Account page — PHASE_07 §7.66, spec 0006 (the avatar), laid out again
// by spec 0138 (canvas 4 of the 2026-12-03 redesign, owner-approved).
//
// Two columns: you on the left (Profile, Discord once it is set up (spec
// 0156), Your season, Sounds), keeping your account safe on the right (Email,
// Password, Deck Builder computers, Sign out everywhere). Every section does
// exactly what it did before; only its place and look changed. At 1920x1080
// the page fits without scrolling (F-0138-B).
//
// Its own file since 2026-10-24: it was in LoginPage.tsx, and so in the
// code a stranger receives with the sign-in screen, avatar pictures and
// all. Now it loads only after signing in (routes.tsx, lazily).

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { AccountDiscord } from "./AccountDiscord";
import { Ask } from "./Ask";
import { AccountEmail } from "./AccountEmail";
import { useAuth } from "./AuthContext";
import { DeckBuilderLink } from "./DeckBuilderLink";
import { apiFetch } from "./auth";
import {
  CheckRule,
  CheckedInput,
  MAX_DISPLAY_NAME,
  StillMissing,
  againOk,
  displayNameOk,
  passwordMissing,
  passwordOk,
  passwordRule,
} from "./fieldChecks";
import { AVATARS, Avatar } from "./avatars";
import { fetchHall, ratingText, seasonFacts, type SeasonFacts } from "./hall";
import { BadgeChips } from "./hallChips";
import { HallSymbols } from "./hallSymbols";
import { LoadFailed } from "./LoadState";
import { HALL_KEY, useKept } from "./kept";
import { learnAvatars } from "./knownAvatars";
import { PICTURE_L, PICTURE_XL, avatarOf } from "./lobbyView";
import { useLobbyConnection } from "./shell/LobbyConnection";
import { playChime, setSoundsOn, soundsOn } from "./sounds";
import { countWords, ordinalNumber } from "./words";

/** Spec 0240 -- no reply at all: said in the words Email has always used. */
const NOT_REACHED = "The server could not be reached. Try again.";

/** A change sent to the server; null when it did not answer. */
async function change(path: string, body: unknown): Promise<Response | null> {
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

/** The role in words (PHASE_07 §7.66), never the server's enum. */
const roleWords = (role: string) => (role === "ADMIN" ? "Administrator" : "Player");

/** Spec 0138 — the display name's hint (review #10), replacing "Needed, up to 12 characters". */
export const DISPLAY_NAME_HINT = `Up to ${MAX_DISPLAY_NAME} characters. Shown in the lobby, at the table and in chat.`;

export function AccountPage() {
  const { state } = useAuth();
  if (state.status !== "authenticated") return null;

  return (
    <main className="pa-main pa-frame pa-account">
      <header className="pa-page-head">
        <div>
          <h1 className="pa-page-title">Account</h1>
        </div>
      </header>
      <div className="pa-account-columns">
        <div className="pa-account-column">
          <ProfilePanel />
          {/* Spec 0156 -- Link Discord, when Discord is set up. */}
          <AccountDiscord />
          <SeasonPanel />
          <SoundsSection />
        </div>
        <div className="pa-account-column">
          {/* Spec 0026 — where a password reset goes. */}
          <AccountEmail />
          <PasswordPanel />
          <DeckBuilderLink />
          <SignOutEverywhere />
        </div>
      </div>
    </main>
  );
}

/**
 * Spec 0138 (pin 2) — Profile: today's Identity, Display name and Avatar in
 * one gold panel, so you see yourself as the others do.
 *
 * Spec 0006 (owner 2026-10-24) — your avatar, from the owner's set (132
 * since 2026-10-28). Saved with your account; everybody's Players list is
 * told at once, so the lobby shows it without a reload. Your current one
 * comes from that same list. The set opens on request (owner 2026-10-28):
 * 132 pictures would otherwise fill the page.
 */
function ProfilePanel() {
  const { state, setUser } = useAuth();
  const { lobby } = useLobbyConnection();
  const user = state.status === "authenticated" ? state.user : null;
  const me = user?.userId ?? null;
  // P11-E2: known from /api/auth/me before the lobby's list arrives.
  const saved = me ? avatarOf(lobby, me) : null;
  const [chosen, setChosen] = useState<string | null>(null);
  const [avatarMessage, setAvatarMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [open, setOpen] = useState(false);
  // P11-E2 — the 132 pictures are fetched once the set is first opened, not
  // with the page (WebKit fetched all of them, folded, on every visit).
  const [opened, setOpened] = useState(false);
  const current = chosen ?? saved;

  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [nameMessage, setNameMessage] = useState<{ ok: boolean; text: string } | null>(null);

  if (!user) return null;

  const choose = async (avatar: string) => {
    const before = chosen;
    setChosen(avatar);
    setAvatarMessage(null);
    const response = await change("/api/auth/avatar", { avatar });
    if (response?.ok) {
      if (me) learnAvatars([[me, avatar]]);
      setOpen(false);
      setAvatarMessage({ ok: true, text: "Avatar saved." });
    } else {
      setChosen(before);
      setAvatarMessage({
        ok: false,
        text: response ? "That avatar could not be saved. Try again." : NOT_REACHED,
      });
    }
  };

  const saveDisplayName = async (event: FormEvent) => {
    event.preventDefault();
    const response = await change("/api/auth/display-name", { displayName });
    if (!response) {
      setNameMessage({ ok: false, text: NOT_REACHED });
      return;
    }
    if (response.ok) {
      const body = (await response.json()) as { user: typeof user };
      setUser(body.user);
      setNameMessage({ ok: true, text: "Display name updated." });
    } else {
      const body = (await response.json().catch(() => null)) as { detail?: string } | null;
      setNameMessage({ ok: false, text: body?.detail ?? "That display name could not be saved." });
    }
  };

  return (
    <section className="pa-panel pa-account-hero" aria-labelledby="profile-head">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title" id="profile-head">
          Profile
        </h2>
      </div>
      <div className="pa-account-body">
        <div className="pa-account-me">
          <span className="pa-account-face">
            {/* The one avatar fetched on arrival, as before (P11-E2); asked for at once. */}
            <Avatar avatar={current} size={PICTURE_XL} label="Your avatar" eager first />
          </span>
          <div className="pa-account-me-text">
            <div className="pa-name pa-account-name">{user.displayName}</div>
            <div className="pa-account-who">
              {/* Shown for information. The server never trusts it coming
                  back -- authorisation is decided from the session (§3.19). */}
              <span className="pa-tag">{roleWords(user.role)}</span>
              {/* Spec 0154: the email you sign in with, where the username was;
                  it is changed in the Email panel. */}
              {user.email && (
                <span className="pa-account-username">
                  Email: <span>{user.email}</span>
                </span>
              )}
            </div>
            <button
              type="button"
              className="pa-btn pa-btn-second pa-avatar-toggle"
              aria-expanded={open}
              aria-controls="avatar-choices"
              onClick={() => {
                setOpened(true);
                setOpen((was) => !was);
              }}
            >
              {open ? "Close" : "Change avatar"}
              <span aria-hidden="true" className="pa-avatar-toggle-mark">
                {open ? "▴" : "▾"}
              </span>
            </button>
          </div>
        </div>
        <div
          id="avatar-choices"
          className="pa-avatar-grid"
          role="group"
          aria-label="Choose your avatar"
          hidden={!open}
        >
          {opened &&
            AVATARS.map((avatar, index) => (
              <button
                key={avatar}
                type="button"
                className={`pa-avatar-choice${avatar === current ? " pa-avatar-chosen" : ""}`}
                aria-pressed={avatar === current}
                aria-label={`Avatar ${index + 1}`}
                onClick={() => void choose(avatar)}
              >
                <Avatar avatar={avatar} size={PICTURE_L} />
              </button>
            ))}
        </div>
        {avatarMessage && <Message {...avatarMessage} />}

        <form className="pa-account-field" onSubmit={(event) => void saveDisplayName(event)}>
          <label className="pa-label" htmlFor="display-name">
            Display name
          </label>
          <div className="pa-account-inline">
            <CheckedInput
              ok={displayNameOk(displayName)}
              id="display-name"
              aria-describedby="display-rule"
              value={displayName}
              maxLength={MAX_DISPLAY_NAME}
              required
              onChange={(event) => setDisplayName(event.target.value)}
            />
            <button type="submit" className="pa-btn" disabled={!displayNameOk(displayName)}>
              Save
            </button>
          </div>
          {/* Spec 0041: required, at most 12, so every place shows it whole. */}
          <p className="pa-account-hint" id="display-rule">
            {DISPLAY_NAME_HINT}
          </p>
          {nameMessage && <Message {...nameMessage} />}
        </form>
      </div>
    </section>
  );
}

/**
 * Spec 0138 (pin 3) — Your season: place, rating and badges, from the Hall.
 *
 * Read through the Hall's own kept entry (`HALL_KEY`), and only when nothing
 * is kept: a player who has been to the Hall this tab reads nothing new. Not
 * one of Account's early reads (earlyPages.ts), so it never delays the page
 * being usable; drawn when it lands, in a space kept for it (the tiles keep
 * their height empty), so nothing below moves.
 */
function SeasonPanel() {
  const { state } = useAuth();
  const me = state.status === "authenticated" ? state.user.userId : null;
  const {
    value: hall,
    failed,
    refresh,
  } = useKept(me, HALL_KEY, fetchHall, { onlyIfMissing: true });
  const facts = hall ? seasonFacts(hall, me) : null;
  return (
    <section className="pa-panel" aria-labelledby="season-head">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title" id="season-head">
          Your Season
        </h2>
        {/* Spec 0140 (3) -- a link styled as a second button, no arrow;
            spec 0157 -- named as the top menu names the Hall, on one line. */}
        <div className="pa-panel-actions">
          <Link className="pa-btn pa-btn-sm pa-btn-second pa-btn-hall" to="/hall">
            Open Hall of Champions
          </Link>
        </div>
      </div>
      <div
        className="pa-account-body pa-season-tiles pa-season-tiles-ranked"
        aria-busy={!facts && !failed}
      >
        <SeasonStanding facts={facts} loading={!facts && !failed} />
      </div>
      {/* Spec 0140 (1): the panel note is gone; a failed read still says so,
          as a body line. */}
      {failed && !facts && (
        <LoadFailed text="The Hall could not be read just now." onRetry={refresh} />
      )}
    </section>
  );
}

/**
 * Spec 0145 (7, Option A) — a ranked player's season: the place in a ring
 * (gold 1st, silver 2nd, bronze 3rd, plain after), "3rd of 6" and the points
 * to the place above, the rating, and the badges as the Hall's mini
 * medallions under both. Drawn empty, at the same size, until the Hall lands.
 * Before the fifth game the same two rows (the ring shows "2/5"), so the
 * panel is one height whatever the Hall says and nothing below it moves
 * (F-0138-C).
 */
function SeasonStanding({ facts, loading }: { facts: SeasonFacts | null; loading: boolean }) {
  const ranked = facts?.kind === "ranked" ? facts : null;
  const qualifying = facts?.kind === "qualifying" ? facts : null;
  const ring = ranked && ranked.place <= 3 ? String(ranked.place) : "n";
  return (
    <>
      <div className="pa-season-tile pa-season-place">
        <div className={`pa-season-ring pa-season-ring-${ring}`} aria-hidden="true">
          {ranked && <span className="pa-number">{ordinalNumber(ranked.place)}</span>}
          {qualifying && <span className="pa-number">{qualifying.games}/5</span>}
        </div>
        <div className="pa-season-place-text">
          <div className="pa-season-label">Your place</div>
          <div className="pa-season-value pa-season-of">
            {ranked && (
              <span className="pa-number">
                {ordinalNumber(ranked.place)} of {ranked.of}
              </span>
            )}
            {qualifying && <span className="pa-number">{qualifying.games} of 5 games</span>}
            {/* Spec 0259 item 8: said while the Hall is read, not empty boxes. */}
            {loading && "Loading…"}
          </div>
          <div className="pa-season-sub">
            {ranked &&
              (ranked.behind
                ? `${countWords(ranked.behind.points, "point")} behind ${ordinalNumber(ranked.behind.place)}`
                : "Top of the leaderboard")}
            {/* Spec 0145 (7): "your", and nothing cut (the tails of y and g). */}
            {qualifying && "Playing your way in"}
          </div>
        </div>
      </div>
      <div className="pa-season-tile">
        <div className="pa-season-label">Rating</div>
        <div className="pa-season-value pa-season-rating">
          {ranked && <span className="pa-number">{ratingText(ranked.rating)}</span>}
          {qualifying && <span className="pa-number">—</span>}
        </div>
        <div className="pa-season-sub">
          {ranked && "Everyone starts at 1,000"}
          {qualifying && "Shown after 5 games"}
        </div>
      </div>
      <div className="pa-season-tile pa-season-tile-full">
        <div className="pa-season-label">{facts ? `Badges · ${facts.badges}` : "Badges"}</div>
        <div className="pa-season-badges">
          {facts && facts.held.length > 0 && (
            <>
              <HallSymbols />
              <BadgeChips badges={facts.held} />
            </>
          )}
          {facts && facts.held.length === 0 && (
            <span className="pa-season-sub">No badges yet: win a game for your first.</span>
          )}
        </div>
      </div>
    </>
  );
}

/** Spec 0050 — the chime for an invitation or a request to join; kept in this browser. */
function SoundsSection() {
  const [on, setOn] = useState(soundsOn);
  return (
    <section className="pa-panel" aria-labelledby="sounds-head">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title" id="sounds-head">
          Sounds
        </h2>
      </div>
      {/* The switch on the title's line, the words under both at the panel's
          whole width: beside the switch they took two lines with CI's Linux
          fonts and the page scrolled. */}
      <div className="pa-account-body pa-sound-line">
        <div className="pa-account-strong">Chime for invitations</div>
        <label className="pa-sound-switch">
          <input
            type="checkbox"
            role="switch"
            checked={on}
            onChange={(event) => {
              setOn(event.target.checked);
              setSoundsOn(event.target.checked);
              if (event.target.checked) playChime();
            }}
          />
          <span>{on ? "On" : "Off"}</span>
        </label>
        <div className="pa-account-sub pa-sound-line-words">
          A soft chime when someone invites you or asks to join your room. Saved in this browser.
        </div>
      </div>
    </section>
  );
}

/** How long a "Signing you out" message shows before the sign-out. */
const SIGN_OUT_AFTER_MS = 1200;

/** Sign out once the message has shown; not once the page is left (spec 0260, D6). */
function useSignOutSoon(): () => void {
  const { signOut } = useAuth();
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return () => {
    timer.current = window.setTimeout(() => void signOut(), SIGN_OUT_AFTER_MS);
  };
}

function PasswordPanel() {
  const signOutSoon = useSignOutSoon();
  const [passwordMessage, setPasswordMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newAgain, setNewAgain] = useState("");

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    const response = await change("/api/auth/password", { currentPassword, newPassword });
    if (!response) {
      // What was typed stays: nothing was changed, and Change password tries again.
      setPasswordMessage({ ok: false, text: NOT_REACHED });
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setNewAgain("");
    if (response.ok) {
      // §3.36 — the change revoked every session INCLUDING this
      // one. Being signed out here is the rule working, and saying
      // so is better than letting the next click look broken.
      setPasswordMessage({ ok: true, text: "Password changed. Signing you out of every device…" });
      signOutSoon();
    } else {
      const body = (await response.json().catch(() => null)) as { detail?: string } | null;
      setPasswordMessage({
        ok: false,
        text: body?.detail ?? "That password could not be changed.",
      });
    }
  };

  return (
    <section className="pa-panel" aria-labelledby="password-head">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title" id="password-head">
          Password
        </h2>
      </div>
      <form className="pa-account-body" onSubmit={(event) => void changePassword(event)}>
        <label className="pa-label" htmlFor="current">
          Current password
        </label>
        <input
          className="pa-input"
          id="current"
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          required
        />
        {/* Spec 0138: the two new-password boxes side by side. */}
        <div className="pa-account-pair">
          <div>
            <label className="pa-label" htmlFor="new">
              New password
            </label>
            <CheckedInput
              ok={passwordOk(newPassword)}
              id="new"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              aria-describedby="new-check"
              required
            />
            <CheckRule id="new-check" ok={passwordOk(newPassword)}>
              {passwordRule(newPassword)}
            </CheckRule>
          </div>
          {/* Spec 0041: typed twice, so a slip can't lock you out. */}
          <div>
            <label className="pa-label" htmlFor="new-again">
              Confirm password
            </label>
            <CheckedInput
              ok={againOk(newPassword, newAgain)}
              id="new-again"
              type="password"
              autoComplete="new-password"
              value={newAgain}
              onChange={(event) => setNewAgain(event.target.value)}
              aria-describedby="new-again-check"
              required
            />
            <CheckRule
              id="new-again-check"
              ok={againOk(newPassword, newAgain)}
              wrong={newAgain.length > 0}
            >
              {newAgain.length === 0
                ? "The same password again"
                : againOk(newPassword, newAgain)
                  ? "Matches"
                  : "Doesn't match yet"}
            </CheckRule>
          </div>
        </div>
        {/* The consequence stated before the button, not after it. */}
        <div className="pa-notice pa-notice-warn pa-account-warning">
          <span aria-hidden="true" className="pa-notice-mark" />
          <span className="pa-notice-text">
            Changing your password signs you out everywhere, this computer included, and unlinks
            your Deck Builder computers.
          </span>
        </div>
        <button
          type="submit"
          className="pa-btn"
          disabled={
            currentPassword.length === 0 || passwordMissing(newPassword, newAgain).length > 0
          }
        >
          Change password
        </button>
        {/* Said once the change is started, not on every visit. */}
        {(currentPassword || newPassword || newAgain) && (
          <StillMissing
            lead="To change your password, add:"
            items={[
              ...(currentPassword.length === 0 ? ["your current password"] : []),
              ...passwordMissing(newPassword, newAgain),
            ]}
          />
        )}
        {passwordMessage && <Message {...passwordMessage} />}
      </form>
    </section>
  );
}

/** §3.34 — signing out of THIS device is in the header on every page; this is the act you cannot do from there. */
function SignOutEverywhere() {
  const { signOutEverywhere } = useAuth();
  const signOutSoon = useSignOutSoon();
  const [sessionMessage, setSessionMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const button = useRef<HTMLButtonElement | null>(null);

  const everywhere = async () => {
    const revoked = await signOutEverywhere();
    if (revoked === null) {
      // Saying "signed out everywhere" when the call failed would be
      // a lie about security, and the sessions elsewhere really are
      // still live.
      setSessionMessage({ ok: false, text: "Those sessions could not be ended. Try again." });
      return;
    }
    setSessionMessage({
      ok: true,
      text: `Signed out of ${countWords(revoked, "session")}. You'll be taken to sign in.`,
    });
    signOutSoon();
  };

  return (
    <section className="pa-panel" aria-labelledby="sessions-head">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title" id="sessions-head">
          Sign Out Everywhere
        </h2>
      </div>
      <div className="pa-account-body">
        <div className="pa-account-line">
          <div className="pa-account-sub pa-account-line-text">
            Ends every session on every device, this one included, and unlinks your Deck Builder
            computers. Use it after a shared computer, or if someone else may know your password.
          </div>
          {!asking && (
            <button
              ref={button}
              type="button"
              className="pa-btn pa-btn-danger"
              onClick={() => setAsking(true)}
            >
              Sign out everywhere
            </button>
          )}
        </div>
        {asking && (
          <Ask
            ask="Sign out everywhere?"
            why="Every device is signed out, this one too, and your Deck Builder computers are unlinked."
            no="Stay signed in"
            yes="Sign out everywhere"
            back={button}
            onNo={() => setAsking(false)}
            onYes={() => {
              setAsking(false);
              void everywhere();
            }}
          />
        )}
        {sessionMessage && <Message {...sessionMessage} />}
      </div>
    </section>
  );
}

function Message({ ok, text }: { ok: boolean; text: string }) {
  return (
    <div
      role={ok ? "status" : "alert"}
      className={`pa-notice ${ok ? "pa-notice-ok" : "pa-notice-bad"} pa-account-message`}
    >
      <span aria-hidden="true" className="pa-notice-mark" />
      <span className="pa-notice-text">{text}</span>
    </div>
  );
}
