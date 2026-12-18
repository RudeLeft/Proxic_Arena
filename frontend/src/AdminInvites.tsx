// Invitations on the Admin page — spec 0014 (owner 2026-10-25).
//
// "Invite" replaces "New account": an email address and a role. The link is
// emailed when the server has an email account; either way it is shown here
// once, with Copy, so a link that did not arrive can be sent by hand. The
// list says who has not answered yet, with Send again and Cancel.
// Spec 0139 (owner 2026-12-03): an accepted invitation leaves the list (the
// person is in Accounts now); only Waiting and Expired are shown. The
// database keeps every invitation.

import { gameDay, gameTime } from "./dates";
import { useId, useRef, useState, type FormEvent, type RefObject } from "react";
import { arrowKeys } from "./arrowKeys";
import { NotLoaded } from "./LoadState";
import { usePageWindow } from "./pageWindow";
import {
  cancelInvite,
  fetchInvites,
  resendInvite,
  sendInvite,
  type Invite,
  type InviteOutcome,
  type InviteSent,
} from "./admin";
import { agoText } from "./lobbyView";
import { useAuth } from "./AuthContext";
import { useKept } from "./kept";

/** "in 46 h", "in 40 min". */
function untilText(at: string, now: number): string {
  const minutes = Math.max(0, Math.floor((Date.parse(at) - now) / 60_000));
  return minutes >= 60 ? `in ${Math.floor(minutes / 60)} h` : `in ${minutes} min`;
}

/** Spec 0139 — the invitations the list shows: waiting for an answer, or expired. */
export function shownInvites(invites: readonly Invite[]): Invite[] {
  return invites.filter((invite) => invite.state === "WAITING" || invite.state === "EXPIRED");
}

/** The Invite dialog (opened from the Accounts header) and the list of invitations. */
export function Invitations({
  now,
  open,
  onClosed,
}: {
  now: number;
  open: boolean;
  onClosed: () => void;
}) {
  // P11-E7 — kept for the tab, drawn at once on a revisit and read again.
  const { state } = useAuth();
  const user = state.status === "authenticated" ? state.user.userId : null;
  const { value, failed, refresh } = useKept(user, "admin/invites", fetchInvites);
  const list = value ?? null;
  /** The link just made (by Invite or Send again), shown once. */
  const [sent, setSent] = useState<InviteSent | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const answered = async (outcome: InviteOutcome) => {
    if (outcome.ok) {
      setSent(outcome.sent);
      setProblem(null);
    } else {
      setProblem(outcome.message);
    }
    await refresh();
    return outcome.ok;
  };

  const shown = shownInvites(list?.invites ?? []);

  return (
    <>
      {open && (
        <InviteDialog
          emailReady={list?.emailReady ?? null}
          onClose={onClosed}
          onSend={async (email, role) => answered(await sendInvite(email, role))}
        />
      )}
      {sent && <SentDialog sent={sent} onClose={() => setSent(null)} />}
      <InvitationList
        invites={list ? shown : null}
        failed={failed}
        refresh={refresh}
        now={now}
        problem={problem}
        onResend={async (invite) => {
          await answered(await resendInvite(invite.inviteId));
        }}
        onCancel={async (invite) => {
          const outcome = await cancelInvite(invite.inviteId);
          setProblem(outcome.ok ? null : outcome.message);
          await refresh();
        }}
      />
    </>
  );
}

function InvitationList({
  invites,
  failed,
  refresh,
  now,
  problem,
  onResend,
  onCancel,
}: {
  /** Null until they are read. */
  invites: Invite[] | null;
  failed: boolean;
  refresh: () => Promise<void>;
  now: number;
  problem: string | null;
  onResend: (invite: Invite) => Promise<void>;
  onCancel: (invite: Invite) => Promise<void>;
}) {
  return (
    <section className="pa-admin-invites" aria-labelledby="invites-heading">
      <div className="pa-panel-head">
        <h2 id="invites-heading" className="pa-panel-title">
          Invitations
        </h2>
      </div>
      {problem && (
        <p className="pa-field-problem" role="alert">
          {problem}
        </p>
      )}
      {invites === null ? (
        <NotLoaded
          loading="Loading the invitations…"
          failed={failed}
          failure="The invitations could not be loaded."
          onRetry={refresh}
        />
      ) : invites.length === 0 ? (
        <p className="pa-group-empty">
          No invitations waiting. Invite someone to give them an account.
        </p>
      ) : (
        <ul className="pa-admin-invite-list">
          {/* Spec 0019 (12) — named columns, as Accounts has. */}
          <li className="pa-admin-list-head pa-admin-invite" aria-hidden="true">
            <span>Email</span>
            <span>Role</span>
            <span>Status</span>
            <span>Expires</span>
            <span>Actions</span>
          </li>
          {invites.map((invite) => (
            <li
              key={invite.inviteId}
              className={`pa-admin-invite${invite.state === "EXPIRED" ? " pa-admin-invite-off" : ""}`}
            >
              <span className="pa-admin-invite-email">{invite.email}</span>
              <span>
                <span className={`pa-tag${invite.role === "ADMIN" ? " pa-tag-gold" : ""}`}>
                  {invite.role === "ADMIN" ? "Admin" : "Player"}
                </span>
              </span>
              <span className="pa-admin-invite-status">
                {/* Spec 0139 (review #12): a dot and a word. */}
                <span
                  className={`pa-status-word${invite.state === "WAITING" ? " pa-status-word-warn" : ""}`}
                >
                  {invite.state === "WAITING" ? "Waiting" : "Expired"}
                </span>
                <small>sent {agoText(invite.createdAt, now)}</small>
              </span>
              <span className="pa-admin-account-meta">
                {invite.state === "WAITING" ? untilText(invite.expiresAt, now) : "—"}
              </span>
              <span className="pa-admin-invite-actions">
                <button
                  type="button"
                  className="pa-btn pa-btn-sm"
                  aria-label={`Send ${invite.email} a new link`}
                  onClick={() => void onResend(invite)}
                >
                  Send again
                </button>
                {invite.state === "WAITING" && (
                  <button
                    type="button"
                    className="pa-btn pa-btn-sm pa-btn-danger"
                    aria-label={`Cancel the invitation to ${invite.email}`}
                    onClick={() => void onCancel(invite)}
                  >
                    Cancel
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Dialog({
  label,
  onClose,
  first,
  children,
}: {
  label: string;
  onClose: () => void;
  /** What takes the focus. */
  first: RefObject<HTMLElement | null>;
  children: React.ReactNode;
}) {
  const id = useId();
  const box = useRef<HTMLElement | null>(null);
  usePageWindow(box, onClose, first);
  return (
    <div
      className="pa-dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={box}
        className="pa-dialog pa-admin-new"
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
      >
        <section aria-labelledby={id}>
          <h2 id={id} className="pa-admin-new-title">
            {label}
          </h2>
          {children}
        </section>
      </section>
    </div>
  );
}

function InviteDialog({
  emailReady,
  onClose,
  onSend,
}: {
  /** Spec 0240 — null while the server has not said. */
  emailReady: boolean | null;
  onClose: () => void;
  onSend: (email: string, role: "ADMIN" | "PLAYER") => Promise<boolean>;
}) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"PLAYER" | "ADMIN">("PLAYER");
  const [busy, setBusy] = useState(false);
  const id = useId();
  const first = useRef<HTMLInputElement | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const ok = await onSend(email.trim(), role);
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Dialog label="Invite someone" onClose={onClose} first={first}>
      <form className="pa-form" onSubmit={(event) => void submit(event)}>
        <label className="pa-label" htmlFor={`${id}-email`}>
          Their email address
        </label>
        <input
          id={`${id}-email`}
          ref={first}
          className="pa-input"
          type="email"
          autoComplete="off"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <span className="pa-label" id={`${id}-role`}>
          They will be
        </span>
        <div
          className="pa-admin-invite-role"
          role="radiogroup"
          aria-labelledby={`${id}-role`}
          onKeyDown={arrowKeys("both")}
        >
          {(["PLAYER", "ADMIN"] as const).map((choice) => (
            <button
              key={choice}
              type="button"
              role="radio"
              aria-checked={role === choice}
              className="pa-admin-invite-role-option"
              onClick={() => setRole(choice)}
            >
              {choice === "PLAYER" ? "A player" : "An administrator"}
            </button>
          ))}
        </div>
        <p className="pa-admin-invite-note">
          {emailReady === null
            ? "The link works once, for 48 hours. They choose a display name and password."
            : emailReady
              ? "They get an email with a link that works once, for 48 hours. They choose a display name and password."
              : "Email isn't set up on this server yet, so you'll get the link to send yourself. It works once, for 48 hours."}
        </p>
        <div className="pa-btn-row">
          <button type="submit" className="pa-btn pa-btn-main" disabled={busy}>
            {busy
              ? "Sending…"
              : emailReady === null
                ? "Invite"
                : emailReady
                  ? "Send invitation"
                  : "Make the link"}
          </button>
          <button type="button" className="pa-btn" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function SentDialog({ sent, onClose }: { sent: InviteSent; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const field = useRef<HTMLInputElement | null>(null);
  const copyButton = useRef<HTMLButtonElement | null>(null);
  const copy = () => {
    navigator.clipboard.writeText(sent.link).then(
      () => setCopied(true),
      () => field.current?.select(),
    );
  };
  return (
    <Dialog
      label={sent.emailed ? "Invitation sent" : "Invitation link"}
      onClose={onClose}
      first={copyButton}
    >
      <p className="pa-admin-invite-note" role="status">
        {sent.emailed
          ? `Emailed to ${sent.email}. If it doesn't arrive, send them this link yourself.`
          : sent.emailProblem
            ? `The email didn't go: ${sent.emailProblem} Send this link to ${sent.email} yourself.`
            : `Send this link to ${sent.email} yourself (a text, a message or an email).`}{" "}
        It works once, until {`${gameDay(sent.expiresAt)} at ${gameTime(sent.expiresAt)}`}, and is
        shown only now.
      </p>
      <div className="pa-admin-invite-link">
        <input
          ref={field}
          className="pa-input"
          readOnly
          value={sent.link}
          aria-label="The link to send"
          onFocus={(event) => event.target.select()}
        />
        <button ref={copyButton} type="button" className="pa-btn" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <div className="pa-btn-row">
        <button type="button" className="pa-btn pa-btn-main" onClick={onClose}>
          Done
        </button>
      </div>
    </Dialog>
  );
}
