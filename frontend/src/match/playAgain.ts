// "Play Again" on the end screen: the same room, the same 2 decks (the owner's
// choice). It is the room's own ready and start, pressed from here: against the
// computer the game starts at once; a person has to press it too.

import { useEffect, useRef } from "react";
import type { LobbyState } from "../lobby/state";
import { setReady } from "../lobby/roomRequests";
import { useRoomRequests } from "../lobby/useRoomRequests";
import { updateReason } from "../lobby/words";

/** The button as the end screen draws it; `run` null: pressed, or not yet. */
export interface PlayAgain {
  word: string;
  /** What it waits for, or that the other player asks; null when nothing is to be said. */
  line: string | null;
  run: (() => void) | null;
}

export function usePlayAgain(
  lobby: LobbyState,
  setLobby: (next: (previous: LobbyState) => LobbyState) => void,
  me: string | null,
): PlayAgain | null {
  const room = lobby.room;
  const { run, startMatch, busy, starting } = useRoomRequests(room, setLobby, () => {});
  const pressed = useRef(false);
  /** A press on this page: a refusal from before it is not this button's. */
  const tried = useRef(false);
  const mine = room?.members.find((m) => m.userId === me);
  const other = room?.members.find((m) => m.userId !== me);
  const over = lobby.match?.status === "ENDED";
  const open = room?.status === "OPEN";
  const ready = over && open && room.everyoneReady;

  // Everyone said so, and this is the host's page: the game starts, once a press.
  useEffect(() => {
    if (!ready || !pressed.current || room.hostUserId !== me || busy || starting) return;
    pressed.current = false;
    void startMatch();
  }, [ready, room, me, busy, starting, startMatch]);

  if (!over || !room || !mine?.deckSelected || !other?.deckSelected) return null;
  if (updateReason(lobby, room)) return null;
  const word = "Play Again";
  if (starting || room.status === "READY_FOR_MATCH" || lobby.checking === room.roomId)
    return { word, line: "Starting the game", run: null };
  // The room opens again a moment after the game's end.
  if (!open || busy) return { word, line: null, run: null };
  if (other.computer || !mine.ready) {
    const refused = tried.current
      ? (lobby.setupProblem ?? (lobby.notice?.kind === "error" ? lobby.notice : null))
      : null;
    return {
      word,
      line:
        refused?.detail ??
        (!other.computer && other.ready ? `${other.displayName} wants to play again` : null),
      run: () => {
        pressed.current = !other.computer;
        tried.current = true;
        // Against the computer nobody has to say they are ready.
        if (other.computer) void startMatch();
        else void run(() => setReady(room.roomId, true, room.revision));
      },
    };
  }
  return { word, line: `Waiting for ${other.displayName}`, run: null };
}
