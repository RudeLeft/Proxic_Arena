// The cards of the Lobby's room lists: somebody else's room, an invitation to
// you, and a game being played.

import { Link } from "react-router";
import type { DirectorySeat, DirectoryRoom, LobbyState } from "./state";
import {
  closesSoon,
  updateClosesFirst,
  roomLine,
  roomAction,
  avatarOf,
  rankOf,
  holdsBelt,
} from "./lobbyView";
import { Avatar } from "../ui/avatars";
import { ICON } from "../ui/pictureSizes";
import { JoinVoice } from "./LobbyVoice";
import { tableVoiceUrl } from "./voice";
import { BeltMark } from "../hall/BeltMark";
import { capital, lowerFirst } from "../base/words";
import { COMMANDER_ROOM } from "./words";

/** On a room or game that plays Commander; Open Format, the usual game, is not said. */
function CommanderTag({ room }: { room: DirectoryRoom }) {
  return room.presetId === COMMANDER_ROOM ? <span className="pa-tag">Commander</span> : null;
}

/** The gold top of an invitation's card, and its Accept and Decline (3). */
function InvitationTop({
  roomId,
  roomName,
  line,
  onAccept,
  onDecline,
}: {
  roomId: string;
  roomName: string;
  line: string;
  onAccept: (roomId: string) => void;
  onDecline: () => void;
}) {
  return (
    <>
      <div className="pa-room-head">
        <span className="pa-tag pa-tag-gold pa-room-invite-tag">Invitation for You</span>
        <h3 className="pa-name pa-name-lg pa-room-name">{roomName}</h3>
        <span className="pa-room-sub pa-room-invite-line">{line}</span>
      </div>
      <span className="pa-room-action">
        <button type="button" className="pa-btn" onClick={onDecline}>
          Decline
        </button>
        <button type="button" className="pa-btn pa-btn-main" onClick={() => onAccept(roomId)}>
          Accept
        </button>
      </span>
    </>
  );
}

/** UI-004 -- an invitation whose room the list does not have yet: still answerable. */
export function InvitationCard({
  roomId,
  roomName,
  from,
  onAccept,
  onDecline,
}: {
  roomId: string;
  roomName: string;
  from: string;
  onAccept: (roomId: string) => void;
  onDecline: () => void;
}) {
  return (
    <article className="pa-room pa-room-card pa-room-invited">
      <InvitationTop
        roomId={roomId}
        roomName={roomName}
        line={`${from} invited you · your seat is held for you`}
        onAccept={onAccept}
        onDecline={onDecline}
      />
    </article>
  );
}

/** What a seat on somebody's room card is doing: "Host · choosing a deck". */
function seatLine(seat: DirectorySeat): string {
  const doing = seat.ready ? "deck chosen" : "choosing a deck";
  return seat.isHost ? `Host · ${doing}` : capital(doing);
}

/**
 * Somebody else's room R1-R3: its seats as anybody may see
 * them, where it stands, and what you can do about it. A
 * card with its name in the card-title face; the invitation for you on top,
 * in gold, with Accept and Decline.
 */
export function RoomCard({
  room,
  lobby,
  me,
  now,
  onAccept,
  onDecline,
  onAsk,
  onCancelAsk,
}: {
  room: DirectoryRoom;
  lobby: LobbyState;
  me: string;
  now: number;
  onAccept: (roomId: string) => void;
  onDecline: () => void;
  onAsk: (roomId: string) => void;
  onCancelAsk: () => void;
}) {
  // The update's closing time when it comes first, and none while the game starts.
  const closes =
    room.status === "READY_FOR_MATCH"
      ? null
      : closesSoon(updateClosesFirst(room) ? room.updateClosesAt : room.clearsAt, now);
  const line = roomLine(room);
  const action = roomAction(room, lobby, me);
  const host = room.seats.find((seat) => seat.isHost)?.displayName ?? "The host";
  const open = Array.from({ length: Math.max(0, room.desiredPlayerCount - room.seats.length) });

  return (
    <article
      className={`pa-room pa-room-card${action.kind === "invited" ? " pa-room-invited" : ""}`}
    >
      {action.kind === "invited" ? (
        <InvitationTop
          roomId={room.roomId}
          roomName={room.name}
          line={`${host} invited you · your seat is held for you${closes ? ` · ${lowerFirst(closes)}` : ""}`}
          onAccept={onAccept}
          onDecline={onDecline}
        />
      ) : (
        <>
          <div className="pa-room-head">
            <h3 className="pa-name pa-name-lg pa-room-name">{room.name}</h3>
            <span className="pa-room-sub">
              <span className={`pa-room-line pa-room-line-${line.tone}`}>
                <span className="pa-room-line-dot" />
                {line.text}
              </span>
              {closes && <span className="pa-room-closes">{closes}</span>}
            </span>
          </div>
          <span className="pa-room-action">
            {/* The table's own Discord voice channel. */}
            <JoinVoice url={tableVoiceUrl(lobby, room.roomId)} />
            {action.kind === "asked" && (
              <>
                <span className="pa-room-note">Asked to join</span>
                <button type="button" className="pa-btn" onClick={onCancelAsk}>
                  Cancel
                </button>
              </>
            )}
            {action.kind === "ask" && (
              <button
                type="button"
                className="pa-btn pa-btn-second"
                onClick={() => onAsk(room.roomId)}
              >
                Ask to Join
              </button>
            )}
          </span>
        </>
      )}
      <div className="pa-room-seats">
        <CommanderTag room={room} />
        {room.seats.map((seat) => (
          <span key={seat.userId} className="pa-room-seat">
            <Avatar
              avatar={avatarOf(lobby, seat.userId)}
              size={ICON}
              rank={rankOf(lobby, seat.userId)}
            />
            <span className="pa-room-seat-name">
              <span className="pa-name-line">
                {seat.displayName}
                {holdsBelt(lobby, seat.userId) && <BeltMark />}
                {seat.ready && <span className="pa-room-seat-ready"> ✓</span>}
              </span>
              <small>{seatLine(seat)}</small>
            </span>
          </span>
        ))}
        {open.map((_, index) => {
          const held = room.held[index];
          return held ? (
            <span key={held.userId} className="pa-room-seat pa-room-seat-held">
              <Avatar avatar={avatarOf(lobby, held.userId)} size={ICON} />
              <span className="pa-room-seat-name">
                {held.displayName}
                <small>
                  {held.asked
                    ? "Asked to join"
                    : held.userId === me
                      ? "Held for you"
                      : `Held for ${held.displayName}`}
                </small>
              </span>
            </span>
          ) : (
            <span key={`open-${index}`} className="pa-room-seat pa-room-seat-open">
              <span className="pa-room-seat-empty">+</span>
              <span className="pa-room-seat-name">Open seat</span>
            </span>
          );
        })}
      </div>
    </article>
  );
}

/**
 * A game being played, in its own panel: the room's name,
 * who is playing, Live and Spectate (a greyed
 * "Starting…" while they load and choose their hands, so the row does not shift).
 */
export function GameRow({
  room,
  lobby,
  me,
}: {
  room: DirectoryRoom;
  lobby: LobbyState;
  me: string;
}) {
  const players = room.seats.map((seat) => seat.displayName);
  const mine = room.seats.some((seat) => seat.userId === me);
  return (
    <article className="pa-game-row">
      <span className="pa-game-faces">
        {room.seats.map((seat) => (
          <Avatar
            key={seat.userId}
            avatar={avatarOf(lobby, seat.userId)}
            size={ICON}
            rank={rankOf(lobby, seat.userId)}
          />
        ))}
      </span>
      <span className="pa-game-text">
        <h3 className="pa-name pa-game-name">
          {room.name} <CommanderTag room={room} />
        </h3>
        <span className="pa-game-who">
          {players.map((name, index) => (
            <span key={`${name}-${index}`}>
              {index > 0 && <span className="pa-game-vs"> vs </span>}
              {name}
              {holdsBelt(lobby, room.seats[index]?.userId) && <BeltMark />}
            </span>
          ))}
        </span>
      </span>
      {/* The table's own Discord voice channel. */}
      <JoinVoice url={tableVoiceUrl(lobby, room.roomId)} className="pa-game-voice" />
      {!mine &&
        (room.spectatable ? (
          <>
            <span className="pa-live">
              <i />
              Live
            </span>
            <Link className="pa-btn pa-btn-sm pa-room-watch" to={`/watch/${room.roomId}`}>
              Spectate
            </Link>
          </>
        ) : (
          <button
            type="button"
            className="pa-btn pa-btn-sm pa-room-watch pa-room-starting"
            disabled
          >
            Starting…
          </button>
        ))}
    </article>
  );
}
