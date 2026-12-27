// The room you are in, on the Lobby page: its seats, your three steps to a game,
// and closing or leaving it.

import { Sign } from "../ui/Sign";
import { useState, useRef } from "react";
import { Ask } from "../ui/Ask";
import { DropArrow } from "../ui/DropArrow";
import { Link } from "react-router";
import type { DeckLibrary } from "../depot/decks";
import type { KeptData } from "../early/kept";
import { updateReason, closesIn, updateClosesText } from "./words";
import type { RoomView, DirectoryRoom, LobbyState } from "./state";
import {
  roomStatus,
  updateClosesFirst,
  closesSoon,
  avatarOf,
  rankOf,
  presenceOf,
  holdsBelt,
} from "./lobbyView";
import { Avatar } from "../ui/avatars";
import { SEAT_AVATAR, ICON } from "../ui/pictureSizes";
import { DeckIcon, iconOf } from "../depot/deckIcons";
import { useOwnVoice, OwnRoomVoice } from "./LobbyVoice";
import { BeltMark } from "../hall/BeltMark";
import { LoadFailed } from "../ui/LoadState";
import { Hourglass } from "../ui/Hourglass";

/** The deck list as `useKept` reads it. */
export type DecksRead = Pick<KeptData<DeckLibrary>, "value" | "failed" | "refresh">;

/** Your own room in the list's shape, for the moment before the list catches up. */
export function asListed(room: RoomView): DirectoryRoom {
  return {
    roomId: room.roomId,
    name: room.name,
    hostUserId: room.hostUserId,
    status: room.status,
    desiredPlayerCount: room.desiredPlayerCount,
    seats: room.members.map((m) => ({
      seatNumber: m.seatNumber,
      userId: m.userId,
      displayName: m.displayName,
      ready: m.ready,
      isHost: m.isHost,
    })),
    clearsAt: null,
    held: null,
  };
}

/** The room you are in: who is seated, the three steps, and what your role may do. */
export function YourRoom({
  room,
  listed,
  lobby,
  me,
  now,
  library,
  decksRead,
  busy,
  starting,
  onSelectDeck,
  onReady,
  onStart,
  onCancelStart,
  onAnswerAsk,
  onRemove,
  onClose,
  onLeave,
  onKeepOpen,
}: {
  room: RoomView;
  listed: DirectoryRoom;
  lobby: LobbyState;
  me: string;
  now: number;
  library: DeckLibrary;
  /** Spec 0240 — how the deck list's own read went: none is said only of a list that came. */
  decksRead: DecksRead;
  busy: boolean;
  starting: boolean;
  onSelectDeck: (deckId: string | null) => void;
  onReady: (ready: boolean) => void;
  onStart: () => void;
  onCancelStart: () => void;
  onAnswerAsk: (yes: boolean) => void;
  onRemove: (userId: string) => void;
  onClose: () => void;
  onLeave: () => void;
  /** Spec 0054 — Keep it open, from the warning. */
  onKeepOpen: () => void;
}) {
  // Spec 0244: Close room asks about the guest who would be sent away; the
  // guest leaving puts the question away.
  const [closing, setClosing] = useState<string | null>(null);
  const closeButton = useRef<HTMLButtonElement | null>(null);
  // Owner 2026-10-22: removing a player asks first -- a misclick otherwise throws a
  // friend out of the room. Spec 0267 item 7 (B-10): asked in place, as Close room is.
  const [removing, setRemoving] = useState<string | null>(null);
  const removeButton = useRef<HTMLButtonElement | null>(null);
  // Spec 0156 -- your own table's voice: the bot moves you in after your click, when it can.
  const voice = useOwnVoice(lobby, room.roomId, room.name);
  const myMember = room.members.find((m) => m.userId === me) ?? null;
  const iHost = room.hostUserId === me;
  const preparing = room.status === "READY_FOR_MATCH";
  const playing = room.status === "IN_MATCH";
  const guest = room.members.find((m) => !m.isHost) ?? null;
  const other = room.members.find((m) => m.userId !== me) ?? null;
  // Spec 0056 — not while an update waits: the room says why. A room left
  // prepared but not started (a tab that died between the two steps) offers
  // Cancel, which opens it again.
  const updating = updateReason(lobby, room);
  const canStart = iHost && room.everyoneReady && !busy && !starting && !updating;
  const decks = [
    ...library.mine.map((deck) => ({ deck, shared: false })),
    ...library.sharedWithMe.map((deck) => ({ deck, shared: true })),
  ];
  const chosen = decks.find(({ deck }) => deck.deckId === myMember?.selectedDeckId)?.deck ?? null;
  const invited = lobby.outgoing?.roomId === room.roomId ? lobby.outgoing.to : null;
  const askedBy = iHost && lobby.askedBy?.roomId === room.roomId ? lobby.askedBy.from : null;
  // Spec 0054 — minutes left once the warning time has come; null before.
  const warning =
    !playing && listed.warnsAt && listed.clearsAt && now >= Date.parse(listed.warnsAt)
      ? closesIn(listed.clearsAt, now)
      : null;
  const full = room.members.length >= room.desiredPlayerCount;
  const deckDone = !!myMember?.selectedDeckId;
  const readyDone = !!myMember?.ready;
  // The room's status from the room the server sent YOU (always the
  // freshest), in the list's shape.
  const status = roomStatus({ ...asListed(room), clearsAt: listed.clearsAt });

  // Spec 0016 (4) — the Start button says what it is waiting for.
  // What you can do yourself comes first.
  const waitingFor = updating
    ? "Waiting for the update"
    : !full
      ? "Waiting for a second player"
      : !readyDone
        ? "Waiting for you to be ready"
        : other && !other.ready
          ? `Waiting for ${other.displayName} to be ready`
          : "Waiting for the host";
  // Spec 0019 — the other player sees the check too, from the moment Start is pressed.
  const checking = preparing || starting || lobby.checking === room.roomId;
  // Spec 0240 — one closing time, the first to come: the update's, said with its
  // reason, or the room's own. None while the game is starting.
  const updateFirst = !!updating && updateClosesFirst(listed);
  const updateCloses =
    updateFirst && !checking ? updateClosesText(listed.updateClosesAt, now) : null;
  const closes = updateFirst || checking ? null : closesSoon(listed.clearsAt, now);

  return (
    <article className="pa-panel pa-room pa-room-mine">
      {/* Spec 0133 (6) -- the gold hero panel at the top of the middle column;
          how it works is unchanged. */}
      <div className="pa-panel-head pa-room-top">
        <span className="pa-tag pa-tag-gold pa-room-yours">Your Room</span>
        <h2 className="pa-panel-title pa-room-title">{room.name}</h2>
        <span
          className={`pa-status-word ${playing || checking ? "pa-status-word-warn" : "pa-status-word-ok"}`}
        >
          {status}
        </span>
        {closes && <span className="pa-room-closes">{closes}</span>}
        {/* Spec 0155 -- your table's own Discord voice channel; spec 0156 -- moved in on the click. */}
        <OwnRoomVoice voice={voice} className="pa-room-voice" />
      </div>
      {/* Spec 0156 -- where you are in voice, to you alone, once your Discord is linked. */}
      {(voice.line || voice.failed) && (
        <p className={`pa-room-voice-line${voice.inVoice ? " pa-room-voice-line-in" : ""}`}>
          <span>
            <Sign of="speaker" />
          </span>{" "}
          {voice.failed
            ? "Couldn't move you into voice. Click Join Room Voice Chat again to open Discord."
            : voice.line}
        </p>
      )}
      {warning !== null && !updateFirst && (
        // Spec 0054 — 5 minutes before an idle room closes, everybody in
        // it is told, and one click starts its clock again.
        <div className="pa-room-warning">
          <span>This room closes {warning} because nothing has happened.</span>
          <button type="button" className="pa-btn pa-btn-main" disabled={busy} onClick={onKeepOpen}>
            Keep It Open
          </button>
        </div>
      )}

      {updating && (
        // Spec 0056 — rooms stay open and chat works; a new game waits.
        // Spec 0146 — and a room with no game closes 10 minutes into the hold.
        <div className="pa-room-warning">
          <span>{updating}</span>
          {updateCloses && <span> {updateCloses}</span>}
        </div>
      )}

      <div className="pa-seats">
        {room.members.map((member) => (
          <div
            key={member.userId}
            className={`pa-seat${member.userId === me ? " pa-seat-you" : ""}`}
          >
            <Avatar
              avatar={avatarOf(lobby, member.userId)}
              size={SEAT_AVATAR}
              rank={rankOf(lobby, member.userId)}
              {...presenceOf(lobby, member.userId, member.displayName, now)}
            />
            <span className="pa-seat-text">
              <span className="pa-seat-name">
                {member.displayName}
                {holdsBelt(lobby, member.userId) && <BeltMark />}
                {/* Spec 0016 (7): no "· you" -- you know who you are. */}
                {member.userId !== me && member.isHost && (
                  <span className="pa-seat-tag"> · host</span>
                )}
              </span>
              {/* §5.47: your own deck only; the other player's is never shown. */}
              <span className="pa-seat-deck">
                {member.userId === me
                  ? (member.selectedDeckName ?? "No deck chosen yet")
                  : playing
                    ? "Playing"
                    : member.ready
                      ? "Deck chosen"
                      : "Choosing a deck…"}
              </span>
            </span>
            <span className={`pa-seat-ready${member.ready || playing ? " pa-seat-ready-on" : ""}`}>
              {playing ? "Playing" : member.ready ? "✓ Ready" : "Not ready"}
            </span>
          </div>
        ))}
        {!full && (
          <div className="pa-seat pa-seat-open">
            <Avatar
              avatar={
                invited
                  ? avatarOf(lobby, invited.userId)
                  : askedBy
                    ? avatarOf(lobby, askedBy.userId)
                    : null
              }
              size={SEAT_AVATAR}
            />
            <span className="pa-seat-text">
              <span className="pa-seat-name">
                {invited ? invited.displayName : askedBy ? askedBy.displayName : "Open seat"}
              </span>
              <span className="pa-seat-deck">
                {invited
                  ? "Invited, waiting for an answer"
                  : askedBy
                    ? "Asked to join"
                    : "Invite someone from Players"}
              </span>
            </span>
            {askedBy && (
              // Spec 0016 R3 — answered right on the seat as well as in the pop-up.
              <span className="pa-seat-answer">
                <button type="button" className="pa-btn" onClick={() => onAnswerAsk(false)}>
                  Decline
                </button>
                <button
                  type="button"
                  className="pa-btn pa-btn-main"
                  onClick={() => onAnswerAsk(true)}
                >
                  Accept
                </button>
              </span>
            )}
          </div>
        )}
      </div>

      {playing ? (
        <p className="pa-your-room-note">
          The game is being played. Nothing here can change it. Closing a browser or leaving the
          room does not concede.
        </p>
      ) : (
        <>
          <ol className="pa-steps">
            <li className={`pa-step${deckDone ? " pa-step-done" : ""}`}>
              <span className="pa-step-key">1 · Your deck{deckDone ? " ✓" : ""}</span>
              <span className={`pa-select-wrap pa-deck-select${chosen ? " pa-deck-pick" : ""}`}>
                {/* Spec 0012 — the chosen deck's icon, inside the dropdown, shown only to you. */}
                {chosen && <DeckIcon name={iconOf(chosen)} size={ICON} />}
                <select
                  className="pa-select"
                  value={myMember?.selectedDeckId ?? ""}
                  disabled={busy || preparing || starting}
                  onChange={(event) => onSelectDeck(event.target.value || null)}
                >
                  {/* Spec 0019 — shown until a deck is chosen, never offered in the
                      open list: the only choices are decks. */}
                  <option value="" disabled hidden>
                    {decksRead.value && decks.length === 0 ? "No Decks Yet" : "Choose a Deck"}
                  </option>
                  {decks.map(({ deck, shared }) => (
                    <option key={deck.deckId} value={deck.deckId}>
                      {/* The room's word for the chosen deck wins: it is the server's
                        current name, and the list here was read when the page
                        opened (P7-AA: renamed while chosen). */}
                      {deck.deckId === myMember?.selectedDeckId && myMember.selectedDeckName
                        ? myMember.selectedDeckName
                        : deck.displayName}{" "}
                      ({deck.totalCards} cards)
                      {shared ? ` · shared by ${deck.ownerDisplayName}` : ""}
                    </option>
                  ))}
                </select>
                <DropArrow />
              </span>
              {/* Spec 0016 (1): no line under the dropdown, but the way to a deck stays. */}
              {!decksRead.value && decksRead.failed && (
                <LoadFailed text="Your decks could not be loaded." onRetry={decksRead.refresh} />
              )}
              {decksRead.value && decks.length === 0 && (
                <span className="pa-step-note">
                  <Link to="/decks">Go to the Deck Depot to add a deck</Link>
                </span>
              )}
            </li>
            <li className={`pa-step${readyDone ? " pa-step-done" : ""}`}>
              <span className="pa-step-key">2 · Ready{readyDone ? " ✓" : ""}</span>
              {myMember && (
                <button
                  type="button"
                  className={`pa-btn pa-ready${myMember.ready ? " pa-ready-on" : ""}`}
                  disabled={
                    busy || preparing || starting || (!myMember.ready && !myMember.selectedDeckId)
                  }
                  onClick={() => onReady(!myMember.ready)}
                >
                  {myMember.ready ? "Ready ✓" : "I'm Ready"}
                </button>
              )}
            </li>
            <li className={`pa-step${checking ? " pa-step-done" : ""}`}>
              <span className="pa-step-key">3 · Start</span>
              {checking ? (
                // Spec 0016 (5) — both players see the game is on its way.
                <span className="pa-start-row">
                  <span className="pa-start-box pa-start-loading">
                    <span className="pa-start-spin" />
                    Checking both decks…
                  </span>
                  {iHost && preparing && !starting && (
                    <button type="button" className="pa-btn" onClick={onCancelStart}>
                      Cancel
                    </button>
                  )}
                </span>
              ) : iHost && canStart ? (
                <button type="button" className="pa-btn pa-btn-main pa-start" onClick={onStart}>
                  Start Game
                </button>
              ) : (
                // Spec 0013 — shaped like a button, plainly not one: dashed,
                // dimmed, an hourglass, no pointer. Spec 0016 (4): it says
                // what it is waiting for. Spec 0157: hourglass B, "glass only".
                <span className="pa-start-box pa-start-wait">
                  <Hourglass size={16} />
                  {iHost && room.everyoneReady && !updating ? "Start Game" : waitingFor}
                </span>
              )}
            </li>
          </ol>

          {guest && removing === guest.userId ? (
            <Ask
              ask={`Remove ${guest.displayName} from the Room?`}
              why="They go back to the lobby and their seat opens. You can invite them again."
              no="Keep Them"
              yes="Remove"
              busy={busy}
              back={removeButton}
              onNo={() => setRemoving(null)}
              onYes={() => {
                setRemoving(null);
                onRemove(guest.userId);
              }}
            />
          ) : guest && closing === guest.userId ? (
            <Ask
              ask={`Close ${room.name}?`}
              why={`${guest.displayName} is sent back to the lobby.`}
              no="Keep It Open"
              yes="Close Room"
              busy={busy}
              back={closeButton}
              onNo={() => setClosing(null)}
              onYes={() => {
                setClosing(null);
                onClose();
              }}
            />
          ) : (
            <div className="pa-room-actions">
              {iHost ? (
                <>
                  {/* With the other host actions (owner, 2026-10-22): it had sat at the
                    end of the help sentence, where it read as part of the note. */}
                  {guest && !preparing && !starting && (
                    <button
                      type="button"
                      ref={removeButton}
                      className="pa-btn"
                      disabled={busy}
                      onClick={() => setRemoving(guest.userId)}
                    >
                      Remove {guest.displayName}
                    </button>
                  )}
                  <button
                    type="button"
                    ref={closeButton}
                    className="pa-btn pa-btn-danger"
                    disabled={busy}
                    // Spec 0244: asked first only when somebody else would be sent away.
                    onClick={() => (guest ? setClosing(guest.userId) : onClose())}
                  >
                    Close Room
                  </button>
                </>
              ) : (
                <button type="button" className="pa-btn" disabled={busy} onClick={onLeave}>
                  Leave Seat
                </button>
              )}
            </div>
          )}
        </>
      )}
    </article>
  );
}
