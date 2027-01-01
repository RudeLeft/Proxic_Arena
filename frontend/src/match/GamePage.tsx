// The game's own page.
//
// The board used to be drawn over the lobby page, so a refresh drew the
// lobby first and covered it once the server said "you are in a game".
// At /game the game is all there is: until it is known, the game's own
// loading ring; with no game, back to the lobby. The lobby connection the
// app already holds (presence, invitations, the game chat) carries on
// underneath, as it does on every page.

import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { useAuth } from "../account/AuthContext";
import { GameScreen } from "../battlefield/GameScreen";
import { LoadingRing } from "../battlefield/windows/LoadingRing";
import { currentMatchAnswer, leaveGame } from "../lobby/gameRequests";
import type { LobbyState } from "../lobby/state";
import { useLobbyConnection } from "../shell/LobbyConnection";
import { everyWhileShown } from "../base/shownTimer";
import { useSettled } from "../ui/useSettled";
import { usePlayAgain } from "./playAgain";
import { endEarlyGame } from "../early/gameSocket";

/** How often the page asks for your game again while the server does not answer. */
const LOOK_MS = 3_000;

/** The lobby once its game was left to the others: that room is not this player's any more. */
const outOf = ({ room, left }: LobbyState) => ({
  match: null,
  room: null,
  gameChat: [],
  left: room ? { roomId: room.roomId, revision: room.revision } : left,
});

export default function GamePage() {
  const { lobby, setLobby } = useLobbyConnection();
  const { state } = useAuth();
  const navigate = useNavigate();
  const [none, setNone] = useState(false);
  const match = lobby.match;
  const again = usePlayAgain(
    lobby,
    setLobby,
    state.status === "authenticated" ? state.user.userId : null,
  );

  useEffect(() => {
    if (match) return undefined;
    let cancelled = false;
    const look = () =>
      void currentMatchAnswer().then((answer) => {
        // No answer is not "no game": asked again.
        if (cancelled || !answer.ok) return;
        const current = answer.match;
        if (current)
          setLobby((previous) => (previous.match ? previous : { ...previous, match: current }));
        else setNone(true);
      });
    look();
    const stop = everyWhileShown(look, LOOK_MS);
    return () => {
      cancelled = true;
      stop();
    };
  }, [match, setLobby]);

  // The early game connection goes with the page: no game, or the
  // page left before its table took it (the game screen takes it first).
  useEffect(() => {
    if (none) endEarlyGame();
  }, [none]);
  useEffect(() => () => endEarlyGame(), []);

  // Shown only if finding the game takes a moment: usually it does not.
  const ringDue = useSettled(!match, 400);

  if (none && !match) return <Navigate to="/play" replace />;
  if (!match || state.status !== "authenticated") {
    return (
      // The game screen's own ground, so nothing changes when it arrives.
      <section className="gs-screen">
        {ringDue && <LoadingRing words="Starting the game." />}
      </section>
    );
  }
  return (
    <GameScreen
      // Play Again: another game is another screen.
      key={match.matchId}
      match={match}
      me={state.user.userId}
      again={again}
      onLeaveGame={async () => {
        const refused = await leaveGame(match.matchId);
        if (refused !== null) return refused;
        // Another room may be joined at once.
        setLobby((previous) => ({ ...previous, ...outOf(previous) }));
        void navigate("/play");
        return null;
      }}
      onLeave={() => {
        // G2 — the game's chat goes with the game.
        setLobby((previous) => ({ ...previous, match: null, gameChat: [] }));
        void navigate("/play");
      }}
    />
  );
}
