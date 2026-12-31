// The Lobby's middle column: your room, the open rooms, the games being played
// and Around the Arena.

import type { ReactNode } from "react";
import type { DeckLibrary } from "../depot/decks";
import type { LobbyState } from "./state";
import { sortRooms, holdsBelt } from "./lobbyView";
import { BeltMark } from "../hall/BeltMark";
import { gameDay } from "../base/dates";
import { remindHolder } from "../hall/beltWords";
import { useMinute } from "../ui/useMinute";
import { AroundTheArena } from "./AroundTheArena";
import { InvitationCard, RoomCard, GameRow } from "./RoomCards";
import { asListed, YourRoom, type DecksRead } from "./YourRoom";

export function RoomsColumn({
  lobby,
  me,
  library,
  decksRead,
  busy,
  starting,
  openRoomForm,
  onAccept,
  onDecline,
  onAsk,
  onCancelAsk,
  onAnswerAsk,
  onFormat,
  onPlayers,
  onSelectDeck,
  onReady,
  onStart,
  onCancelStart,
  onComputer,
  onRemove,
  onClose,
  onLeave,
  onKeepOpen,
}: {
  lobby: LobbyState;
  me: string;
  library: DeckLibrary;
  /** How the deck list's own read went: none is said only of a list that came. */
  decksRead: DecksRead;
  busy: boolean;
  starting: boolean;
  /** The room-name box and OPEN A ROOM, for the Open Rooms title row; null in a room. */
  openRoomForm: ReactNode;
  onAccept: (roomId: string) => void;
  onDecline: () => void;
  onAsk: (roomId: string) => void;
  onCancelAsk: () => void;
  onAnswerAsk: (userId: string, yes: boolean) => void;
  onFormat: (presetId: string) => void;
  onPlayers: (count: number) => void;
  onSelectDeck: (deckId: string | null) => void;
  onReady: (ready: boolean) => void;
  onStart: () => void;
  onCancelStart: () => void;
  onComputer: Parameters<typeof YourRoom>[0]["onComputer"];
  onRemove: (userId: string) => void;
  onClose: () => void;
  onLeave: () => void;
  /** Keep it open, from the warning. */
  onKeepOpen: () => void;
}) {
  // Re-read the clock each minute so "Closes in" stays honest.
  const now = useMinute();

  const mine = lobby.room;
  const others = sortRooms(
    lobby.rooms.filter((room) => room.roomId !== mine?.roomId),
    lobby,
  );
  // Games being played have their own panel.
  const open = others.filter((room) => room.status !== "IN_MATCH");
  const games = others.filter((room) => room.status === "IN_MATCH");
  // UI-004 -- the invitation is always answerable on the Lobby, where the
  // pop-up no longer shows: if its room is not on the list yet, its card is
  // drawn from the invitation itself.
  const invitation = lobby.invitation;
  const unlisted = invitation && !open.some((room) => room.roomId === invitation.roomId);
  // Your own room is drawn from the room the server sent YOU, which is
  // always at least as fresh as the list; the list only adds when it closes.
  const listedMine = mine
    ? (lobby.rooms.find((r) => r.roomId === mine.roomId) ?? asListed(mine))
    : null;

  // The holder, one day or less before the Belt is due.
  const defendBy = lobby.standings?.beltDefendBy ?? null;
  const remind = holdsBelt(lobby, me) && remindHolder(defendBy, now);

  return (
    <div className="pa-lobby-main">
      {remind && defendBy && (
        <p className="pa-belt-remind" data-testid="belt-remind">
          <BeltMark />
          Defend your belt by {gameDay(defendBy)}: finish a game, or it passes on.
        </p>
      )}
      {mine && listedMine && (
        <YourRoom
          room={mine}
          listed={listedMine}
          lobby={lobby}
          me={me}
          now={now}
          library={library}
          decksRead={decksRead}
          busy={busy}
          starting={starting}
          onFormat={onFormat}
          onPlayers={onPlayers}
          onSelectDeck={onSelectDeck}
          onReady={onReady}
          onStart={onStart}
          onCancelStart={onCancelStart}
          onAnswerAsk={onAnswerAsk}
          onComputer={onComputer}
          onRemove={onRemove}
          onClose={onClose}
          onLeave={onLeave}
          onKeepOpen={onKeepOpen}
        />
      )}

      <section className="pa-panel pa-other-rooms">
        <div className="pa-panel-head">
          <h2 className="pa-panel-title">Open Rooms</h2>
          {openRoomForm}
        </div>
        {open.length === 0 && !unlisted ? (
          // Not before the lists have come (the account list always holds
          // you): "no rooms" was a lie for the moment a refresh takes.
          lobby.players.length > 0 && (
            <p className="pa-group-empty">
              {mine ? "No other rooms are open." : "No rooms are open yet."}
            </p>
          )
        ) : (
          <div className="pa-room-list">
            {unlisted && invitation && (
              <InvitationCard
                roomId={invitation.roomId}
                roomName={invitation.roomName}
                from={invitation.from.displayName}
                onAccept={onAccept}
                onDecline={onDecline}
              />
            )}
            {open.map((room) => (
              <RoomCard
                key={room.roomId}
                room={room}
                lobby={lobby}
                me={me}
                now={now}
                onAccept={onAccept}
                onDecline={onDecline}
                onAsk={onAsk}
                onCancelAsk={onCancelAsk}
              />
            ))}
          </div>
        )}
      </section>

      <section className="pa-panel pa-games">
        <div className="pa-panel-head">
          <h2 className="pa-panel-title">Games Being Played</h2>
        </div>
        {games.length === 0 ? (
          lobby.players.length > 0 && <p className="pa-group-empty">Nobody is playing right now.</p>
        ) : (
          <div className="pa-game-list">
            {games.map((room) => (
              <GameRow key={room.roomId} room={room} lobby={lobby} me={me} />
            ))}
          </div>
        )}
      </section>

      <AroundTheArena lobby={lobby} />
    </div>
  );
}
