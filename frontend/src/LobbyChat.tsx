// The lobby's chat panel — spec 0007 (owner 2026-10-24), on the 0006 layout.
// Spec 0013 — the game's chat is the same panel with its own lines, title
// and a Close beside Send.
//
// The time beside the name, your own lines marked, a run of lines under one
// name, reactions, an emoji panel by Send, and a "New" divider for what came in while you were away.
// Spec 0158 (owner 2026-12-06, canvas chat-history-edit-compact.html): the
// server keeps the chat (the lobby's last 100, a game's while it exists), so
// a refresh brings it back; you can edit and delete your own lines (an
// administrator may delete anybody's); and look A, compact rows: no bubbles,
// 28 px pictures, name, belt and time on one line with the words under it,
// your own lines with a thin gold edge.

import { gameTime } from "./dates";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { MAX_CHAT_LENGTH, type ChatLine, type LobbyState } from "./lobby";
import {
  CHAT_FACE,
  avatarOf,
  chatItems,
  holdsBelt,
  presenceOf,
  rankOf,
  unreadAfter,
} from "./lobbyView";
import { BeltMark } from "./BeltMark";
import { useMinute } from "./useMinute";
import { PICKER, REACTIONS } from "./chatEmoji";
import { Avatar } from "./avatars";
import { setTitleCount } from "./tabTitle";
import { andList, capitalNumber } from "./words";
import { ChatBubbleIcon } from "./LobbyVoice";

/** Within this many pixels of the bottom counts as reading the latest line. */
const BOTTOM_SLACK = 24;
/** Room the reaction row needs above a line, in pixels. */
const ROW_ROOM = 52;

/**
 * Spec 0234 (Decision 101 S2 A) -- what a pointed-at piece says: on a page the
 * browser's `title` (the pages keep it), in the game's chat the game's own note
 * (ControlNote.tsx) with a title and a line.
 */
function hint(
  look: "page" | "game",
  page: string,
  title: string,
  line?: string,
): { title: string } | { "data-hover-note": string; "data-hover-note-line"?: string } {
  if (look === "page") return { title: page };
  return line
    ? { "data-hover-note": title, "data-hover-note-line": line }
    : { "data-hover-note": title };
}

export function ChatPanel({
  lobby,
  me,
  onSay,
  onReact,
  onEdit,
  onDelete,
  lines = lobby.chat,
  title = "Chat",
  inputLabel = "Message the lobby",
  onClose,
  className = "",
  look = "page",
}: {
  lobby: LobbyState;
  me: string | null;
  onSay: (text: string) => void;
  onReact: (lineId: string, emoji: string, on: boolean) => void;
  /** Spec 0158 — new words for one of your own lines. */
  onEdit?: (lineId: string, text: string) => void;
  /** Spec 0158 — delete one of your own lines (an administrator: anybody's). */
  onDelete?: (lineId: string) => void;
  /** Spec 0013 — whose lines: the lobby's (the default) or the game's. */
  lines?: ChatLine[];
  title?: string;
  inputLabel?: string;
  /** Spec 0013 — with this, a Close beside Send. */
  onClose?: () => void;
  className?: string;
  /** Spec 0132 -- the page's button family; the game's chat keeps the game screen's buttons. */
  look?: "page" | "game";
}) {
  const headingId = useId();
  // Spec 0131 -- "away N minutes" on each face moves with the clock.
  const now = useMinute();
  const [draft, setDraft] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  /** The line whose reaction row is up: from its toolbar's react button. */
  const [rowFor, setRowFor] = useState<string | null>(null);
  /** Spec 0158 -- the line whose toolbar a tap brought up (a mouse needs none: it points). */
  const [toolsFor, setToolsFor] = useState<string | null>(null);
  /** Spec 0158 -- the line being edited, and its words so far. */
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  /** Spec 0158 -- the line whose "Delete this message?" is up. */
  const [confirmFor, setConfirmFor] = useState<string | null>(null);
  const inputId = useId();
  const logRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pickerRef = useRef<HTMLDivElement | null>(null);

  const lastId = lines[lines.length - 1]?.id ?? null;

  // --- unread (C7) --------------------------------------------------------
  const [hidden, setHidden] = useState(() => document.hidden);
  const [atBottom, setAtBottom] = useState(true);
  const [seenId, setSeenId] = useState(lastId);
  const [newBefore, setNewBefore] = useState<string | null>(null);
  const wasAway = useRef(false);
  const reading = !hidden && atBottom;

  useEffect(() => {
    const changed = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", changed);
    return () => document.removeEventListener("visibilitychange", changed);
  }, []);

  useEffect(() => {
    if (!reading) {
      wasAway.current = true;
      return;
    }
    // Back: the first line that came in meanwhile gets the divider.
    const missed = unreadAfter(lines, seenId, me);
    if (wasAway.current && missed[0]) setNewBefore(missed[0].id);
    wasAway.current = false;
    if (seenId !== lastId) setSeenId(lastId);
  }, [reading, lastId, lines, seenId, me]);

  const unread = reading ? 0 : unreadAfter(lines, seenId, me).length;
  useEffect(() => {
    setTitleCount("chat", unread);
    return () => setTitleCount("chat", 0);
  }, [unread]);

  // The log scrolls itself, not the page, and only when you were at the
  // bottom already: scrolled up to read, a new line must not yank you.
  useLayoutEffect(() => {
    const log = logRef.current;
    if (log && atBottom) log.scrollTop = log.scrollHeight;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- on new content only
  }, [lines.length]);

  const scrolled = () => {
    const log = logRef.current;
    if (!log) return;
    setAtBottom(log.scrollHeight - log.scrollTop - log.clientHeight <= BOTTOM_SLACK);
  };

  // --- the emoji panel (C3) ---------------------------------------------
  useEffect(() => {
    if (!pickerOpen) return;
    const away = (event: MouseEvent) => {
      const target = event.target as Node;
      if (pickerRef.current?.contains(target)) return;
      if ((target as Element).closest?.(".pa-emoji-toggle")) return;
      setPickerOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [pickerOpen]);

  const insert = (emoji: string) => {
    const input = inputRef.current;
    const start = input?.selectionStart ?? draft.length;
    const end = input?.selectionEnd ?? draft.length;
    const next = (draft.slice(0, start) + emoji + draft.slice(end)).slice(0, MAX_CHAT_LENGTH);
    setDraft(next);
    requestAnimationFrame(() => {
      input?.focus();
      const at = Math.min(start + emoji.length, next.length);
      input?.setSelectionRange(at, at);
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onSay(text);
    setDraft("");
    setPickerOpen(false);
    setNewBefore(null);
    setAtBottom(true);
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  };

  const items = useMemo(() => chatItems(lines, newBefore), [lines, newBefore]);
  const nameOf = (userId: string) =>
    lobby.players.find((p) => p.userId === userId)?.displayName ??
    lobby.presence.find((p) => p.userId === userId)?.displayName ??
    "Somebody";

  return (
    <section className={`pa-panel pa-chat ${className}`} aria-labelledby={headingId}>
      <div className="pa-panel-head">
        {/* Spec 0133 (7) -- on a page, the panel title in the card-title face;
            the game's chat keeps its own look. */}
        <h2 id={headingId} className={look === "page" ? "pa-panel-title pa-chat-title" : undefined}>
          {/* Spec 0157 -- on a page, the gold chat bubble in a round badge, the
              Voice Chat headset's size; the game's chat is unchanged. */}
          {look === "page" && (
            <span className="pa-title-badge pa-title-badge-chat" aria-hidden="true">
              <ChatBubbleIcon />
            </span>
          )}
          {title}
        </h2>
        {/* Spec 0140 (1): the unread count is a notice and stays; the
            "everyone in the lobby" note is gone. */}
        {unread > 0 && (
          <span className="pa-panel-note pa-chat-unread">{capitalNumber(unread)} new</span>
        )}
      </div>
      <div className="pa-chat-log" role="log" ref={logRef} onScroll={scrolled}>
        {items.length === 0 && look === "page" && (
          <p className="pa-chat-empty">No messages posted.</p>
        )}
        {items.map((item) => {
          if (item.kind === "new") {
            return (
              <div key={item.id} className="pa-chat-new" role="separator" aria-label="New messages">
                <span>New</span>
              </div>
            );
          }
          const mine = item.fromUserId === me;
          // Look A: one row per line; the run's first row carries the picture,
          // the name, the belt and the time, the rest line up under the words.
          const face = (
            <span className="pa-chat-face">
              <Avatar
                avatar={avatarOf(lobby, item.fromUserId)}
                size={CHAT_FACE}
                rank={rankOf(lobby, item.fromUserId)}
                {...presenceOf(lobby, item.fromUserId, item.displayName, now)}
              />
            </span>
          );
          const meta = (
            <div className="pa-chat-meta">
              <span className="pa-chat-who">
                {item.displayName}
                {holdsBelt(lobby, item.fromUserId) && <BeltMark />}
              </span>
              <span className="pa-chat-at">{timeOf(item.sentAt)}</span>
            </div>
          );
          return (
            <div key={item.id} className={`pa-chat-line${mine ? " pa-chat-mine" : ""}`}>
              {item.lines.map((line, at) => (
                <ChatMessage
                  key={line.id}
                  line={line}
                  me={me}
                  face={at === 0 ? face : null}
                  meta={at === 0 ? meta : null}
                  rowOpen={rowFor === line.id}
                  onRow={(open) => setRowFor(open ? line.id : null)}
                  toolsOpen={toolsFor === line.id}
                  onTools={(open) => setToolsFor(open ? line.id : null)}
                  onReact={(emoji, on) => {
                    onReact(line.id, emoji, on);
                    setRowFor(null);
                  }}
                  canEdit={mine && !!onEdit}
                  canDelete={(mine || lobby.chatModerator) && !!onDelete}
                  editing={editing?.id === line.id ? editing.text : null}
                  onEditing={(text) => {
                    setEditing(text === null ? null : { id: line.id, text });
                    setConfirmFor(null);
                    setRowFor(null);
                  }}
                  onSave={(text) => {
                    setEditing(null);
                    if (text !== line.text) onEdit?.(line.id, text);
                  }}
                  confirming={confirmFor === line.id}
                  onConfirming={(open) => {
                    setConfirmFor(open ? line.id : null);
                    if (open) setEditing(null);
                    setRowFor(null);
                  }}
                  onDelete={() => {
                    setConfirmFor(null);
                    onDelete?.(line.id);
                  }}
                  look={look}
                  nameOf={nameOf}
                />
              ))}
            </div>
          );
        })}
      </div>

      {pickerOpen && (
        <div
          className="pa-emoji-panel"
          role="dialog"
          aria-label="Emoji"
          ref={pickerRef}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setPickerOpen(false);
              inputRef.current?.focus();
            }
          }}
        >
          {PICKER.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className="pa-emoji"
              aria-label={emoji}
              onClick={() => insert(emoji)}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      <form
        className="pa-chat-form"
        onSubmit={submit}
        // Escape closes the emoji, from the box or from their own button (spec 0240).
        onKeyDown={(event) => {
          if (event.key === "Escape" && pickerOpen) setPickerOpen(false);
        }}
      >
        <label className="pa-visually-hidden" htmlFor={inputId}>
          {inputLabel}
        </label>
        <input
          id={inputId}
          ref={inputRef}
          className="pa-input"
          value={draft}
          maxLength={MAX_CHAT_LENGTH}
          placeholder="Type a message…"
          autoComplete="off"
          onChange={(event) => setDraft(event.target.value)}
        />
        <button
          type="button"
          className={`${look === "game" ? "gs-win-btn" : "pa-btn"} pa-emoji-toggle${pickerOpen ? " pa-emoji-toggle-on" : ""}`}
          aria-label="Emoji"
          aria-expanded={pickerOpen}
          onClick={() => setPickerOpen((open) => !open)}
        >
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20">
            <circle cx="10" cy="10" r="7.5" />
            <path d="M6.8 11.6c.8 1.3 1.9 2 3.2 2s2.4-.7 3.2-2" />
            <circle cx="7.4" cy="8" r="0.7" className="pa-emoji-eye" />
            <circle cx="12.6" cy="8" r="0.7" className="pa-emoji-eye" />
          </svg>
        </button>
        {/* Not before the socket is open: a send while connecting is
            lost without a word. CI caught a fast click doing it. */}
        <button
          type="submit"
          className={look === "game" ? "gs-win-btn gs-win-btn-main" : "pa-btn"}
          disabled={draft.trim().length === 0 || lobby.connection !== "open"}
        >
          Send
        </button>
        {onClose && (
          <button
            type="button"
            className={look === "game" ? "gs-win-btn pa-chat-close" : "pa-btn pa-chat-close"}
            onClick={onClose}
          >
            Close
          </button>
        )}
      </form>
    </section>
  );
}

/**
 * One line (a row of look A), its reactions under it, and (spec 0158) its
 * toolbar at the top right: 😊 react, ✎ edit and 🗑 delete, the last two on
 * your own lines only (delete on anybody's for an administrator). Up while
 * the pointer is on the line, after a tap on a phone, or while a keyboard is
 * in it. 😊 brings up the row of six (C4). Editing is in place (Enter saves,
 * Esc cancels); a delete asks once, in place.
 */
function ChatMessage({
  line,
  me,
  face,
  meta,
  rowOpen,
  onRow,
  toolsOpen,
  onTools,
  onReact,
  canEdit,
  canDelete,
  editing,
  onEditing,
  onSave,
  confirming,
  onConfirming,
  onDelete,
  look,
  nameOf,
}: {
  line: ChatLine;
  me: string | null;
  /** The run's first row: the picture, and the name, belt and time; null for the rest. */
  face: ReactNode;
  meta: ReactNode;
  rowOpen: boolean;
  onRow: (open: boolean) => void;
  toolsOpen: boolean;
  onTools: (open: boolean) => void;
  onReact: (emoji: string, on: boolean) => void;
  canEdit: boolean;
  canDelete: boolean;
  /** The words being edited, or null when this line is not. */
  editing: string | null;
  onEditing: (text: string | null) => void;
  onSave: (text: string) => void;
  confirming: boolean;
  onConfirming: (open: boolean) => void;
  onDelete: () => void;
  look: "page" | "game";
  nameOf: (userId: string) => string;
}) {
  const reactions = line.deleted
    ? []
    : REACTIONS.filter((emoji) => (line.reactions?.[emoji]?.length ?? 0) > 0);
  const mineOn = (emoji: string) => (me !== null && line.reactions?.[emoji]?.includes(me)) || false;
  // The row goes above the line, unless that is off the top of the log
  // (the first line): the log cannot scroll up to it there.
  const ref = useRef<HTMLDivElement | null>(null);
  const [below, setBelow] = useState(false);
  useLayoutEffect(() => {
    const msg = ref.current;
    const log = msg?.closest(".pa-chat-log");
    if (!rowOpen || !msg || !log) return;
    setBelow(msg.getBoundingClientRect().top - log.getBoundingClientRect().top < ROW_ROOM);
  }, [rowOpen]);
  // Spec 0158: the editor and "Delete this message?" make the line taller; on
  // the last line they went under the log's bottom edge (seen on stack C), so
  // the log brings the whole line into view. The log alone: scrollIntoView
  // would also move any box around it (the game screen's).
  const asking = editing !== null || confirming;
  useLayoutEffect(() => {
    const msg = ref.current;
    const log = msg?.closest(".pa-chat-log");
    if (!asking || !msg || !log) return;
    const under = msg.getBoundingClientRect().bottom - log.getBoundingClientRect().bottom;
    if (under > 0) log.scrollTop += under + 4;
  }, [asking]);
  const save = () => {
    const text = (editing ?? "").trim();
    // Nothing left is not a way to delete: Delete is (and asks first).
    if (!text) onEditing(null);
    else onSave(text.slice(0, MAX_CHAT_LENGTH));
  };
  const tools = !line.deleted && editing === null;
  return (
    <div
      ref={ref}
      className={`pa-chat-msg${meta ? " pa-chat-msg-first" : ""}${toolsOpen || rowOpen ? " pa-chat-msg-open" : ""}`}
      onPointerLeave={(event) => {
        // A mouse only: a tap also fires pointer events.
        if (event.pointerType === "mouse" && rowOpen) onRow(false);
      }}
      onClick={(event) => {
        // A tap on the line brings up its toolbar (a phone has no pointing);
        // not a tap on a button or in the editor.
        if ((event.target as Element).closest("button, input")) return;
        if (window.getSelection()?.toString()) return;
        onTools(!toolsOpen);
      }}
    >
      {face ?? <span className="pa-chat-face" aria-hidden="true" />}
      <div className="pa-chat-body">
        {meta}
        {line.deleted ? (
          <span className="pa-chat-gone">Message deleted</span>
        ) : editing !== null ? (
          <>
            <input
              className="pa-input pa-chat-edit"
              aria-label="Edit your message"
              value={editing}
              maxLength={MAX_CHAT_LENGTH}
              autoComplete="off"
              autoFocus
              onChange={(event) => onEditing(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  save();
                } else if (event.key === "Escape") {
                  // Esc cancels the edit, and nothing else (the game chat's window stays).
                  event.preventDefault();
                  event.stopPropagation();
                  onEditing(null);
                }
              }}
            />
            <span className="pa-chat-edit-help">
              <b>Enter</b> to save · <b>Esc</b> to cancel
            </span>
          </>
        ) : (
          // React escapes this (AMENDMENT 3's "escaped"), and the CSP forbids
          // inline script behind it.
          <span className="pa-chat-text">
            {line.text}
            {line.editedAt && (
              <span
                className="pa-chat-edited"
                {...hint(
                  look,
                  `Edited at ${timeOf(line.editedAt)}`,
                  "Edited",
                  `Edited at ${timeOf(line.editedAt)}.`,
                )}
              >
                {" "}
                (edited)
              </span>
            )}
          </span>
        )}
        {confirming && !line.deleted && (
          <div className="pa-chat-confirm" role="group" aria-label="Delete this message?">
            <span>Delete this message?</span>
            {/* Spec 0244: "no" first, as every question. */}
            <button
              type="button"
              className={look === "game" ? "gs-win-btn" : "pa-btn pa-btn-sm"}
              onClick={() => onConfirming(false)}
            >
              Keep it
            </button>
            <button
              type="button"
              className={
                look === "game" ? "gs-win-btn pa-chat-delete" : "pa-btn pa-btn-sm pa-btn-danger"
              }
              onClick={onDelete}
            >
              Delete
            </button>
          </div>
        )}
        {reactions.length > 0 && (
          <div className="pa-reactions">
            {reactions.map((emoji) => {
              const who = line.reactions?.[emoji] ?? [];
              return (
                <button
                  key={emoji}
                  type="button"
                  className={`pa-reaction${mineOn(emoji) ? " pa-reaction-mine" : ""}`}
                  {...hint(
                    look,
                    who.map(nameOf).join(", "),
                    `${emoji} from ${andList(who.map(nameOf))}`,
                  )}
                  aria-label={`${emoji} from ${andList(who.map(nameOf))}`}
                  aria-pressed={mineOn(emoji)}
                  onClick={() => onReact(emoji, !mineOn(emoji))}
                >
                  {emoji} <span className="pa-reaction-count">{who.length}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      {tools && (
        <div className="pa-chat-tools" role="group" aria-label="Message tools">
          <button
            type="button"
            className="pa-chat-tool"
            aria-label="React to this line"
            aria-expanded={rowOpen}
            {...hint(look, "React", "React", "Answer this line with an emoji.")}
            onClick={() => onRow(!rowOpen)}
          >
            <span aria-hidden="true">😊</span>
          </button>
          {canEdit && (
            <button
              type="button"
              className="pa-chat-tool"
              aria-label="Edit your message"
              {...hint(look, "Edit", "Edit", "Change your message.")}
              onClick={() => onEditing(line.text)}
            >
              <span aria-hidden="true">✎</span>
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              className="pa-chat-tool pa-chat-tool-delete"
              aria-label="Delete this message"
              {...hint(look, "Delete", "Delete", "Remove this message for everyone.")}
              onClick={() => onConfirming(true)}
            >
              <span aria-hidden="true">🗑</span>
            </button>
          )}
        </div>
      )}
      {rowOpen && tools && (
        <div
          className={`pa-react-row${below ? " pa-react-row-below" : ""}`}
          role="group"
          aria-label="React"
        >
          {REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className={`pa-react-pick${mineOn(emoji) ? " pa-react-pick-on" : ""}`}
              aria-label={`React with ${emoji}`}
              aria-pressed={mineOn(emoji)}
              onClick={() => onReact(emoji, !mineOn(emoji))}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Spec 0232 -- "4:07 PM", the game's one clock (lobby and game chat). */
function timeOf(sentAt: string): string {
  return gameTime(sentAt);
}
