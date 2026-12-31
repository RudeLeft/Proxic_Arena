// The room you are in, on the Lobby page: its seats, your three steps to a game,
// and closing or leaving it.

import { Sign } from "../ui/Sign";
import { useState, useRef } from "react";
import { allWord, andList, counted } from "../base/words";
import { Ask } from "../ui/Ask";
import { DropArrow } from "../ui/DropArrow";
import { Link } from "react-router";
import type { DeckLibrary } from "../depot/decks";
import type { KeptData } from "../early/kept";
import { updateReason, closesIn, updateClosesText, COMMANDER_ROOM, ROOM_FORMATS } from "./words";
import type { ComputerLevel, DirectoryRoom, LobbyState, RoomMemberView, RoomView } from "./state";
import { ComputerSeat } from "./ComputerSeat";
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
    presetId: room.presetId,
    seats: room.members.map((m) => ({
      seatNumber: m.seatNumber,
      userId: m.userId,
      displayName: m.displayName,
      ready: m.ready,
      isHost: m.isHost,
    })),
    clearsAt: null,
    held: [],
  };
}

const isComputer = (
  seat: RoomMemberView | null,
): seat is RoomMemberView & { computer: ComputerLevel } => !!seat?.computer;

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
  onFormat,
  onPlayers,
  onSelectDeck,
  onReady,
  onStart,
  onCancelStart,
  onAnswerAsk,
  onComputer,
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
  /** How the deck list's own read went: none is said only of a list that came. */
  decksRead: DecksRead;
  busy: boolean;
  starting: boolean;
  /** The host changes what the room plays. */
  onFormat: (presetId: string) => void;
  /** The host chooses how many play. */
  onPlayers: (count: number) => void;
  onSelectDeck: (deckId: string | null) => void;
  onReady: (ready: boolean) => void;
  onStart: () => void;
  onCancelStart: () => void;
  onAnswerAsk: (userId: string, yes: boolean) => void;
  /** The host seats a computer (null: as last time), or changes how one plays. */
  onComputer: (
    setup: { userId: string; level: ComputerLevel; deckId: string | null } | null,
  ) => void;
  onRemove: (userId: string) => void;
  onClose: () => void;
  onLeave: () => void;
  /** Keep it open, from the warning. */
  onKeepOpen: () => void;
}) {
  // Close room asks about the guests who would be sent away; one of
  // them leaving puts the question away.
  const [closing, setClosing] = useState<string | null>(null);
  const closeButton = useRef<HTMLButtonElement | null>(null);
  // The owner's choice: removing a player asks first -- a misclick otherwise throws a
  // friend out of the room. Asked in place, as Close room is.
  const [removing, setRemoving] = useState<string | null>(null);
  const removeButton = useRef<HTMLButtonElement | null>(null);
  // Your own table's voice: the bot moves you in after your click, when it can.
  const voice = useOwnVoice(lobby, room.roomId, room.name);
  const myMember = room.members.find((m) => m.userId === me) ?? null;
  const iHost = room.hostUserId === me;
  const preparing = room.status === "READY_FOR_MATCH";
  const playing = room.status === "IN_MATCH";
  const guests = room.members.filter((m) => !m.isHost);
  // Somebody to ask about before the room closes; a computer goes without a word.
  const people = guests.filter((m) => !m.computer);
  const sentAway = people.map((m) => m.userId).join();
  const leaver = guests.find((m) => m.userId === removing) ?? null;
  // Not while an update waits: the room says why. A room left
  // prepared but not started (a tab that died between the two steps) offers
  // Cancel, which opens it again.
  const updating = updateReason(lobby, room);
  const canStart = iHost && room.everyoneReady && !busy && !starting && !updating;
  const commander = room.presetId === COMMANDER_ROOM;
  const decks = [
    ...library.mine.map((deck) => ({ deck, shared: false })),
    ...library.sharedWithMe.map((deck) => ({ deck, shared: true })),
    // Only decks for what the room plays.
  ].filter(({ deck }) => !!deck.commanders?.length === commander);
  const otherDecks = library.mine.length + library.sharedWithMe.length > decks.length;
  const noDeck =
    decksRead.value && decks.length === 0
      ? commander
        ? "No Commander Decks Yet"
        : otherDecks
          ? "No Open Format Decks Yet"
          : "No Decks Yet"
      : "Choose a Deck";
  const optionsFor = (seat: RoomMemberView | null) =>
    decks.map(({ deck, shared }) => (
      <option key={deck.deckId} value={deck.deckId}>
        {/* The room's word for the chosen deck wins: it is the server's
            current name, and the list here was read when the page
            opened (it may be renamed while chosen). */}
        {deck.deckId === seat?.selectedDeckId && seat.selectedDeckName
          ? seat.selectedDeckName
          : deck.displayName}{" "}
        ({deck.totalCards} cards)
        {shared ? ` · shared by ${deck.ownerDisplayName}` : ""}
      </option>
    ));
  const chosen = decks.find(({ deck }) => deck.deckId === myMember?.selectedDeckId)?.deck ?? null;
  // Who the open seats are held for, in the order they take them.
  const holds = [
    ...lobby.outgoing
      .filter((sent) => sent.roomId === room.roomId)
      .map(({ to }) => ({ ...to, asked: false })),
    ...lobby.askedBy
      .filter((asked) => iHost && asked.roomId === room.roomId)
      .map(({ from }) => ({ ...from, asked: true })),
  ];
  // Minutes left once the warning time has come; null before.
  const warning =
    !playing && listed.warnsAt && listed.clearsAt && now >= Date.parse(listed.warnsAt)
      ? closesIn(listed.clearsAt, now)
      : null;
  const openSeats = Math.max(0, room.desiredPlayerCount - room.members.length);
  // Against the computer nobody waits for you to say you are ready.
  const alone = openSeats === 0 && room.members.every((m) => m === myMember || m.computer);
  const deckDone = !!myMember?.selectedDeckId;
  const readyDone = !!myMember?.ready;
  // Players before computers: a computer's deck is the host's own to choose.
  const unready = room.members
    .filter((m) => m.userId !== me && !m.ready)
    .sort((a, b) => Number(!!a.computer) - Number(!!b.computer));
  // The room's status from the room the server sent YOU (always the
  // freshest), in the list's shape.
  const status = roomStatus({ ...asListed(room), clearsAt: listed.clearsAt });

  // The Start button says what it is waiting for.
  // What you can do yourself comes first.
  const waitingFor = updating
    ? "Waiting for the update"
    : openSeats > 0
      ? room.desiredPlayerCount === 2
        ? "Waiting for a second player"
        : `Waiting for ${counted(openSeats, "more player", "more players")}`
      : !readyDone
        ? alone
          ? "Waiting for your deck"
          : "Waiting for you to be ready"
        : unready.length > 1 && unready.every((m) => !m.computer)
          ? `Waiting for ${unready.length} players to be ready`
          : unready[0]
            ? unready[0].computer
              ? "Waiting for the computer's deck"
              : `Waiting for ${unready[0].displayName} to be ready`
            : "Waiting for the host";
  // The other player sees the check too, from the moment Start is pressed.
  const checking = preparing || starting || lobby.checking === room.roomId;
  // One closing time, the first to come: the update's, said with its
  // reason, or the room's own. None while the game is starting.
  const updateFirst = !!updating && updateClosesFirst(listed);
  const updateCloses =
    updateFirst && !checking ? updateClosesText(listed.updateClosesAt, now) : null;
  const closes = updateFirst || checking ? null : closesSoon(listed.clearsAt, now);

  return (
    <article className="pa-panel pa-room pa-room-mine">
      {/* The gold hero panel at the top of the middle column;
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
        {/* Your table's own Discord voice channel; moved in on the click. */}
        <OwnRoomVoice voice={voice} className="pa-room-voice" />
      </div>
      {/* Where you are in voice, to you alone, once your Discord is linked. */}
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
        // 5 minutes before an idle room closes, everybody in
        // it is told, and one click starts its clock again.
        <div className="pa-room-warning">
          <span>This room closes {warning} because nothing has happened.</span>
          <button type="button" className="pa-btn pa-btn-main" disabled={busy} onClick={onKeepOpen}>
            Keep It Open
          </button>
        </div>
      )}

      {updating && (
        // Rooms stay open and chat works; a new game waits.
        // And a room with no game closes 10 minutes into the hold.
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
              {...(member.computer
                ? {}
                : presenceOf(lobby, member.userId, member.displayName, now))}
            />
            <span className="pa-seat-text">
              <span className="pa-seat-name">
                {member.displayName}
                {holdsBelt(lobby, member.userId) && <BeltMark />}
                {/* No "· you" -- you know who you are. */}
                {member.userId !== me && member.isHost && (
                  <span className="pa-seat-tag"> · host</span>
                )}
              </span>
              {/* Your own deck only; the other player's is never shown. */}
              <span className="pa-seat-deck">
                {member.userId === me || (member.computer && iHost)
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
        {Array.from({ length: openSeats }, (_, index) => {
          const held = holds[index];
          return (
            <div key={held?.userId ?? `open-${index}`} className="pa-seat pa-seat-open">
              <Avatar avatar={held ? avatarOf(lobby, held.userId) : null} size={SEAT_AVATAR} />
              <span className="pa-seat-text">
                <span className="pa-seat-name">{held?.displayName ?? "Open seat"}</span>
                <span className="pa-seat-deck">
                  {!held
                    ? "Invite someone from Players"
                    : held.asked
                      ? "Asked to join"
                      : "Invited, waiting for an answer"}
                </span>
              </span>
              {iHost && !held && room.status === "OPEN" && (
                <span className="pa-seat-answer">
                  <button
                    type="button"
                    className="pa-btn pa-btn-second"
                    disabled={busy}
                    onClick={() => onComputer(null)}
                  >
                    Play the Computer
                  </button>
                </span>
              )}
              {held?.asked && (
                // Answered right on the seat as well as in the pop-up.
                <span className="pa-seat-answer">
                  <button
                    type="button"
                    className="pa-btn"
                    onClick={() => onAnswerAsk(held.userId, false)}
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    className="pa-btn pa-btn-main"
                    onClick={() => onAnswerAsk(held.userId, true)}
                  >
                    Accept
                  </button>
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div className="pa-room-format">
        <span className="pa-step-key">This room plays</span>
        {iHost && room.status === "OPEN" && !starting ? (
          ROOM_FORMATS.map(({ presetId, name }) => (
            <button
              key={presetId}
              type="button"
              className={`pa-choice${presetId === room.presetId ? " pa-choice-on" : ""}`}
              disabled={busy}
              onClick={() => presetId !== room.presetId && onFormat(presetId)}
            >
              {name}
            </button>
          ))
        ) : (
          <strong>
            {commander ? "Commander" : "Open Format"}
            {room.desiredPlayerCount > 2 && ` for ${room.desiredPlayerCount} players`}
          </strong>
        )}
        {commander && iHost && room.status === "OPEN" && !starting && (
          <>
            <span className="pa-step-key">Players</span>
            {[2, 3, 4].map((count) => (
              <button
                key={count}
                type="button"
                className={`pa-choice${count === room.desiredPlayerCount ? " pa-choice-on" : ""}`}
                // Nobody's seat is taken from under them.
                disabled={busy || count < room.members.length}
                onClick={() => count !== room.desiredPlayerCount && onPlayers(count)}
              >
                {count}
              </button>
            ))}
          </>
        )}
      </div>

      {iHost &&
        !playing &&
        guests
          .filter(isComputer)
          .map((seat) => (
            <ComputerSeat
              key={seat.userId}
              seat={seat}
              options={optionsFor(seat)}
              none={noDeck}
              disabled={busy || preparing || starting}
              onSet={(level, deckId) => onComputer({ userId: seat.userId, level, deckId })}
            />
          ))}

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
                {/* The chosen deck's icon, inside the dropdown, shown only to you. */}
                {chosen && <DeckIcon name={iconOf(chosen)} size={ICON} />}
                <select
                  className="pa-select"
                  value={myMember?.selectedDeckId ?? ""}
                  disabled={busy || preparing || starting}
                  onChange={(event) => onSelectDeck(event.target.value || null)}
                >
                  {/* Shown until a deck is chosen, never offered in the
                      open list: the only choices are decks. */}
                  <option value="" disabled hidden>
                    {noDeck}
                  </option>
                  {optionsFor(myMember)}
                </select>
                <DropArrow />
              </span>
              {/* No line under the dropdown, but the way to a deck stays. */}
              {!decksRead.value && decksRead.failed && (
                <LoadFailed text="Your decks could not be loaded." onRetry={decksRead.refresh} />
              )}
              {decksRead.value && decks.length === 0 && (
                <span className="pa-step-note">
                  {commander ? (
                    <Link to="/deck-builder">Make a Commander deck in the Deck Builder</Link>
                  ) : (
                    <Link to="/decks">
                      Go to the Deck Depot to add {otherDecks ? "an Open Format deck" : "a deck"}
                    </Link>
                  )}
                </span>
              )}
            </li>
            {!alone && (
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
            )}
            <li className={`pa-step${checking ? " pa-step-done" : ""}`}>
              <span className="pa-step-key">{alone ? 2 : 3} · Start</span>
              {checking ? (
                // Both players see the game is on its way.
                <span className="pa-start-row">
                  <span className="pa-start-box pa-start-loading">
                    <span className="pa-start-spin" />
                    Checking {allWord(room.desiredPlayerCount)} decks…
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
                // Shaped like a button, plainly not one: dashed,
                // dimmed, an hourglass, no pointer. It says
                // what it is waiting for. Hourglass B, "glass only".
                <span className="pa-start-box pa-start-wait">
                  <Hourglass size={16} />
                  {iHost && room.everyoneReady && !updating ? "Start Game" : waitingFor}
                </span>
              )}
            </li>
          </ol>

          {leaver ? (
            <Ask
              ask={`Remove ${leaver.displayName} from the Room?`}
              why="They go back to the lobby and their seat opens. You can invite them again."
              no="Keep Them"
              yes="Remove"
              busy={busy}
              back={removeButton}
              onNo={() => setRemoving(null)}
              onYes={() => {
                setRemoving(null);
                onRemove(leaver.userId);
              }}
            />
          ) : closing !== null && closing === sentAway ? (
            <Ask
              ask={`Close ${room.name}?`}
              why={`${andList(people.map((m) => m.displayName))} ${people.length === 1 ? "is" : "are"} sent back to the lobby.`}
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
                  {/* With the other host actions (the owner's choice): it had sat at the
                    end of the help sentence, where it read as part of the note. */}
                  {!preparing &&
                    !starting &&
                    guests.map((guest) => (
                      <button
                        key={guest.userId}
                        type="button"
                        className="pa-btn"
                        disabled={busy}
                        onClick={(event) => {
                          removeButton.current = event.currentTarget;
                          if (guest.computer) onRemove(guest.userId);
                          else setRemoving(guest.userId);
                        }}
                      >
                        Remove {guest.displayName}
                      </button>
                    ))}
                  <button
                    type="button"
                    ref={closeButton}
                    className="pa-btn pa-btn-danger"
                    disabled={busy}
                    // Asked first only when somebody else would be sent away.
                    onClick={() => (people.length > 0 ? setClosing(sentAway) : onClose())}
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
