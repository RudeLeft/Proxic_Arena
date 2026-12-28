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
  // A game that is over takes no early connection: let it go.
  if (!live) {
    endEarlyGame();
    return undefined;
  }
  setGame(EMPTY_MATCH);
  let gone = false;
  const socket = connectMatch(matchUrl(matchId), (apply) => setGame(apply), undefined, undefined, {
    // The connection the page opened beside "who am I", if any.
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
                  if (still === false && !gone) leaveRef.current();
                }),
            }),
      }),
  });
  socketRef.current = socket;
  return () => {
    gone = true;
    socketRef.current = null;
    socket.close();
  };
}
