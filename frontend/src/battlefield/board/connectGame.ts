// The game screen's line to the server.

import type { Dispatch, RefObject, SetStateAction } from "react";
import { EMPTY_MATCH, type MatchState } from "../../match/state";
import { connectMatch, type MatchSocket, matchUrl } from "../../match/connection";
import { endEarlyGame, takeEarlyGame } from "../../early/gameSocket";
import { stillInGame } from "../../lobby/gameRequests";

/** Opens the line, and closes it with the screen. */
export function connectGame({
  live,
  setGame,
  matchId,
  watching,
  leaveRef,
  socketRef,
}: {
  live: boolean;
  setGame: Dispatch<SetStateAction<MatchState>>;
  matchId: string;
  watching: boolean;
  leaveRef: RefObject<() => void>;
  socketRef: RefObject<MatchSocket | null>;
}) {
  // Spec 0122 -- a game that is over takes no early connection: let it go.
  if (!live) {
    endEarlyGame();
    return undefined;
  }
  setGame(EMPTY_MATCH);
  const socket = connectMatch(matchUrl(matchId), (apply) => setGame(apply), undefined, undefined, {
    // Spec 0122 (P11-E12) -- the connection the page opened beside "who am I", if any.
    first: (_url, own) =>
      takeEarlyGame({
        matchId,
        watching: !!watching,
        own,
        // 4003 "no game": the game ended while the page loaded. A player asks
        // again and, in no game now, goes to the lobby (a spectator is told
        // the end on its own connection, as before).
        ...(watching
          ? {}
          : {
              noGame: () =>
                void stillInGame(matchId).then((still) => {
                  if (still === false) leaveRef.current();
                }),
            }),
      }),
  });
  socketRef.current = socket;
  return () => {
    socketRef.current = null;
    socket.close();
  };
}
