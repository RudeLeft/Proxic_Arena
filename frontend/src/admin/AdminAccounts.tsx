// The Admin page's Accounts section: the list, each account's row with its Manage menu and small forms.

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAuth } from "../account/AuthContext";
import { CheckRule, CheckedInput, MAX_DISPLAY_NAME, displayNameOk } from "../account/fieldChecks";
import { avatarOf, presenceOf, statusOf } from "../lobby/lobbyView";
import { useLobbyConnection } from "../shell/LobbyConnection";
import { Ask } from "../ui/Ask";
import { NotLoaded } from "../ui/LoadState";
import { Sign } from "../ui/Sign";
import { arrowKeys } from "../ui/arrowKeys";
import { Avatar } from "../ui/avatars";
import { ICON } from "../ui/pictureSizes";
import { Invitations } from "./AdminInvites";
import {
  lastSeenText,
  sendPasswordReset,
  setAccountEmail,
  setDisplayName,
  setRole,
  setStatus,
  signOutEverywhere,
  type AdminAccount,
} from "./accounts";
import type { AdminOutcome } from "./adminAction";
import type { Loading, Run } from "./adminPanel";

/** Spec 0139 — "Find a player": by display name or email address. */
function matchesFind(account: AdminAccount, find: string): boolean {
  const q = find.trim().toLowerCase();
  if (!q) return true;
  return [account.displayName, account.email].some((s) => s.toLowerCase().includes(q));
}

export function AccountsPanel({
  accounts,
  failed,
  refresh,
  me,
  now,
  run,
}: Loading & {
  accounts: AdminAccount[] | null;
  me: string;
  now: number;
  run: Run;
}) {
  const [creating, setCreating] = useState(false);
  const [find, setFind] = useState("");
  const all = accounts ?? [];
  const active = all.filter((a) => a.status === "ACTIVE");
  const disabled = all.filter((a) => a.status !== "ACTIVE");
  const activeShown = active.filter((a) => matchesFind(a, find));
  const disabledShown = disabled.filter((a) => matchesFind(a, find));
  return (
    <div className="pa-admin-stack">
      <section className="pa-admin-panel">
        <div className="pa-panel-head">
          <h2 id="accounts-heading" className="pa-panel-title">
            Accounts
          </h2>
          <div className="pa-panel-actions">
            <input
              className="pa-input pa-admin-find"
              type="search"
              autoComplete="off"
              placeholder="Find a player…"
              value={find}
              onChange={(event) => setFind(event.target.value)}
            />
            {/* Spec 0014 — accounts by invitation: the person chooses a display
              name and password; the invited email is what they sign in with. */}
            <button
              type="button"
              className="pa-btn pa-btn-sm pa-btn-main"
              onClick={() => setCreating(true)}
            >
              + Invite
            </button>
          </div>
        </div>
        <div className="pa-admin-table-head">
          <span>Player</span>
          <span>Role</span>
          <span>Status</span>
          <span>Last seen</span>
          <span>Sessions</span>
          <span>Actions</span>
        </div>
        {accounts === null && (
          <NotLoaded
            loading="Loading accounts…"
            failed={failed}
            failure="The accounts could not be loaded."
            onRetry={refresh}
          />
        )}
        <ul className="pa-admin-account-list">
          {activeShown.map((account) => (
            <AccountRow key={account.userId} account={account} me={me} now={now} run={run} />
          ))}
        </ul>
        {accounts !== null && find.trim() && activeShown.length + disabledShown.length === 0 && (
          <p className="pa-group-empty">Nobody here is called that.</p>
        )}
        {/* Spec 0139: disabled accounts are always listed, greyed, under their own label. */}
        {disabledShown.length > 0 && (
          <>
            <div className="pa-group pa-admin-disabled-label">{`Disabled · ${disabled.length}`}</div>
            <ul className="pa-admin-account-list pa-admin-account-list-off">
              {disabledShown.map((account) => (
                <AccountRow key={account.userId} account={account} me={me} now={now} run={run} />
              ))}
            </ul>
          </>
        )}
      </section>
      {/* Spec 0014 — its own panel under the accounts. */}
      <section className="pa-admin-panel">
        <Invitations
          now={now}
          open={creating}
          onClosed={() => setCreating(false)}
          onChanged={refresh}
        />
      </section>
    </div>
  );
}

/** Spec 0145 (10) — the Manage menu's small line icons (24-unit, drawn in the text's color). */
const MENU_ICONS = {
  pen: "M4 20h4L19 9l-4-4L4 16z",
  mail: "M3 5h18v14H3zM3 7l9 6 9-6",
  key: "M11 12l9-9M17 6l3 3M8 11a4 4 0 1 0 0 8a4 4 0 1 0 0-8",
  out: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
  crown: "M3 8l4 4 5-6 5 6 4-4-2 11H5z",
  stop: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M6 6l12 12",
  person: "M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8M4 21c0-4 4-6 8-6s8 2 8 6",
} as const;

function MenuIcon({ name }: { name: keyof typeof MENU_ICONS }) {
  return (
    <svg className="pa-admin-menu-icon" viewBox="0 0 24 24">
      <path d={MENU_ICONS[name]} />
    </svg>
  );
}

/** Spec 0145 (10) — a group's small title in the Manage menu. */
function MenuGroup({ title }: { title: string }) {
  return <div className="pa-admin-menu-group">{title}</div>;
}

function AccountRow({
  account,
  me,
  now,
  run,
}: {
  account: AdminAccount;
  me: string;
  now: number;
  run: Run;
}) {
  const { lobby } = useLobbyConnection();
  const [menuOpen, setMenuOpen] = useState(false);
  const [editingEmail, setEditingEmail] = useState(false);
  const [emailDraft, setEmailDraft] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [asking, setAsking] = useState<"out" | "admin" | "off" | null>(null);
  const email = account.email;
  const menuRef = useRef<HTMLDivElement | null>(null);
  const manageRef = useRef<HTMLButtonElement | null>(null);
  const name = account.displayName;
  const on = account.status === "ACTIVE";
  const admin = account.role === "ADMIN";
  const presence = statusOf(lobby, account.userId, now);
  const lastSeen = lastSeenText(account, presence, now);
  const avatar = avatarOf(lobby, account.userId);

  useEffect(() => {
    if (!menuOpen) return;
    const away = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [menuOpen]);

  // Spec 0240: an open menu has the keyboard (arrow keys, Escape), and
  // closing it gives the keyboard back to Manage.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const manage = manageRef.current;
    menuRef.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
    return () => {
      const at = document.activeElement;
      if (at === null || at === document.body) manage?.focus();
    };
  }, [menuOpen]);

  const act = (what: () => Promise<AdminOutcome>, done: (detail: string) => string) => {
    setMenuOpen(false);
    void run(what, done);
  };

  /** Spec 0244 (Decision 107 S1) -- the risky ones ask first, under the row. */
  const askFirst = (what: "out" | "admin" | "off") => {
    setMenuOpen(false);
    setAsking(what);
  };
  const question =
    asking === "out"
      ? {
          ask: `Sign ${name} out everywhere?`,
          why: "Every device of theirs is signed out.",
          no: "Keep Signed In",
          yes: "Sign Out Everywhere",
          run: () => signOutEverywhere(account.userId),
          done: `${name} is signed out everywhere.`,
        }
      : asking === "admin"
        ? {
            ask: `Make ${name} an administrator?`,
            why: "They can manage every account and change this server.",
            no: "Keep As Player",
            yes: "Make Admin",
            run: () => setRole(account.userId, "ADMIN"),
            done: `${name} is now an administrator.`,
          }
        : asking === "off"
          ? {
              ask: `Disable ${name}'s account?`,
              why: `${name} is signed out now and can't sign in until you enable it again.`,
              no: "Keep Active",
              yes: "Disable Account",
              run: () => setStatus(account.userId, "DISABLED"),
              done: `${name} is disabled and signed out everywhere.`,
            }
          : null;

  const submitEmail = async (event: FormEvent) => {
    event.preventDefault();
    const ok = await run(
      () => setAccountEmail(account.userId, emailDraft),
      () => `${name}'s email address is saved.`,
    );
    if (ok) setEditingEmail(false);
  };

  return (
    <li className={`pa-admin-account${on ? "" : " pa-admin-account-off"}`}>
      <div className="pa-admin-account-line">
        <span className="pa-admin-account-who">
          <Avatar avatar={avatar} size={ICON} {...presenceOf(lobby, account.userId, name, now)} />
          <span className="pa-admin-account-text">
            <span className={`pa-admin-account-name${on ? "" : " pa-player-offline"}`}>
              {name}
              {account.userId === me && <span className="pa-admin-username"> (you)</span>}
            </span>
            {/* Spec 0026: where a password reset goes; spec 0154: what they sign in with. */}
            <span className="pa-admin-account-email">{email}</span>
          </span>
        </span>
        {/* A table cell each on a wide screen; one wrapped line on a phone. */}
        <span className="pa-admin-account-facts">
          {/* Spec 0139 (review #12): the role a flat tag, the state a dot and a word. */}
          <span>
            <span className={`pa-tag${admin ? " pa-tag-gold" : ""}`}>
              {admin ? "Admin" : "Player"}
            </span>
          </span>
          <span>
            <span className={`pa-status-word ${on ? "pa-status-word-ok" : ""}`}>
              {on ? "Active" : "Disabled"}
            </span>
          </span>
          <span className="pa-admin-account-meta">{lastSeen}</span>
          <span className="pa-admin-account-meta">
            <span className="pa-number">{account.sessions}</span>
          </span>
        </span>
        <div
          className="pa-admin-manage"
          ref={menuRef}
          onKeyDown={(event) => {
            if (event.key === "Escape") setMenuOpen(false);
          }}
        >
          <button
            ref={manageRef}
            type="button"
            className="pa-btn pa-btn-sm"
            onClick={() => setMenuOpen((open) => !open)}
          >
            Manage <Sign of="down" />
          </button>
          {menuOpen && (
            <div className="pa-admin-menu" onKeyDown={arrowKeys("down", false)}>
              {/* Spec 0145 (10): grouped, each item with a small icon and no
                  "…"; the actions and their confirmations are unchanged. */}
              <div className="pa-admin-menu-set">
                <MenuGroup title="Profile" />
                {/* Spec 0041 Amendment 3 (owner 2026-11-04) — the display name;
                    the email they sign in with is the next item. */}
                <button
                  type="button"
                  className="pa-admin-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    setEditingEmail(false);
                    setRenaming(true);
                  }}
                >
                  <MenuIcon name="pen" />
                  <span className="pa-admin-menu-text">Change Display Name</span>
                </button>
                <button
                  type="button"
                  className="pa-admin-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    setRenaming(false);
                    setEmailDraft(email);
                    setEditingEmail(true);
                  }}
                >
                  <MenuIcon name="mail" />
                  <span className="pa-admin-menu-text">Change Email Address</span>
                </button>
              </div>
              <div className="pa-admin-menu-sep" />
              <div className="pa-admin-menu-set">
                <MenuGroup title="Sign-in" />
                {/* Spec 0026: Arena emails the player a link and they choose
                    their own password; nobody here sees it. The server says
                    why when it can't send (no address, no email account). */}
                <button
                  type="button"
                  className="pa-admin-menu-item"
                  onClick={() =>
                    act(
                      () => sendPasswordReset(account.userId),
                      () =>
                        `A reset link was sent to ${name}. ${name} chooses a new password from the link.`,
                    )
                  }
                >
                  <MenuIcon name="key" />
                  <span className="pa-admin-menu-text">Send Password Reset</span>
                  <span className="pa-admin-menu-hint">Email</span>
                </button>
                <button
                  type="button"
                  className="pa-admin-menu-item"
                  disabled={account.sessions === 0}
                  onClick={() => askFirst("out")}
                >
                  <MenuIcon name="out" />
                  <span className="pa-admin-menu-text">Sign Out Everywhere</span>
                </button>
              </div>
              <div className="pa-admin-menu-sep" />
              <div className="pa-admin-menu-set">
                <MenuGroup title="Role" />
                {/* §7.67, owner decision 16: the last active administrator
                    is not offered Make player or Disable; the server refuses
                    either way. */}
                {admin && account.lastAdmin ? (
                  <button type="button" className="pa-admin-menu-item" disabled>
                    <MenuIcon name="stop" />
                    <span className="pa-admin-menu-text">
                      The last administrator can't be made a player or switched off
                    </span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="pa-admin-menu-item"
                      onClick={() =>
                        admin
                          ? act(
                              () => setRole(account.userId, "PLAYER"),
                              () => `${name} is now a player.`,
                            )
                          : askFirst("admin")
                      }
                    >
                      <MenuIcon name={admin ? "person" : "crown"} />
                      <span className="pa-admin-menu-text">
                        {admin ? "Make Player" : "Make Admin"}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`pa-admin-menu-item${on ? " pa-admin-menu-warn" : ""}`}
                      onClick={() =>
                        on
                          ? askFirst("off")
                          : act(
                              () => setStatus(account.userId, "ACTIVE"),
                              () => `${name} can sign in again.`,
                            )
                      }
                    >
                      <MenuIcon name={on ? "stop" : "person"} />
                      <span className="pa-admin-menu-text">
                        {on ? "Disable Account" : "Enable"}
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      {question && (
        <Ask
          key={asking}
          ask={question.ask}
          why={question.why}
          no={question.no}
          yes={question.yes}
          back={manageRef}
          onNo={() => setAsking(null)}
          onYes={() => {
            setAsking(null);
            void run(question.run, () => question.done);
          }}
        />
      )}
      {renaming && (
        <RenameForm account={account} me={me} run={run} onDone={() => setRenaming(false)} />
      )}
      {editingEmail && (
        <form
          className="pa-form pa-form-inline pa-admin-password"
          onSubmit={(e) => void submitEmail(e)}
        >
          <input
            className="pa-input"
            type="email"
            autoComplete="off"
            placeholder={`Email address for ${name}`}
            value={emailDraft}
            onChange={(event) => setEmailDraft(event.target.value)}
            required
          />
          <button type="button" className="pa-btn" onClick={() => setEditingEmail(false)}>
            Cancel
          </button>
          <button type="submit" className="pa-btn pa-btn-main">
            Save
          </button>
          <p className="pa-help">
            Password resets for {name} go here.{email ? " The old address is told it changed." : ""}
          </p>
        </form>
      )}
    </li>
  );
}

/**
 * Spec 0041 Amendment 3 — rename a player, in the same small form as an
 * email address (owner 2026-11-04, canvas choice A): the sign-up rule,
 * checked as you type. The player is told once, by the server.
 */
function RenameForm({
  account,
  me,
  run,
  onDone,
}: {
  account: AdminAccount;
  me: string;
  run: Run;
  onDone: () => void;
}) {
  const { state, setUser } = useAuth();
  const [draft, setDraft] = useState(account.displayName);
  const ok = displayNameOk(draft);
  const name = account.displayName;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const to = draft.trim();
    const done = await run(
      () => setDisplayName(account.userId, to),
      () => `${name} is now ${to}.`,
    );
    if (!done) return;
    // Your own row: the header follows at once (nobody else is told).
    if (account.userId === me && state.status === "authenticated") {
      setUser({ ...state.user, displayName: to });
    }
    onDone();
  };

  return (
    <form
      className="pa-form pa-form-inline pa-admin-password"
      onSubmit={(event) => void submit(event)}
    >
      <CheckedInput
        ok={ok}
        autoComplete="off"
        maxLength={MAX_DISPLAY_NAME}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        required
      />
      <button type="button" className="pa-btn" onClick={onDone}>
        Cancel
      </button>
      <button type="submit" className="pa-btn pa-btn-main" disabled={!ok}>
        Save
      </button>
      <CheckRule ok={ok}>Required, up to {MAX_DISPLAY_NAME} characters</CheckRule>
      <p className="pa-help">
        Shown to everyone in the lobby, games and the Hall. No one else may have it.
      </p>
    </form>
  );
}
