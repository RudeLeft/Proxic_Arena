// Spec 0047 (owner 2026-10-31) -- watching a game, from the lobby's Watch
// button: /watch/<room>. The public table only -- both players'
// battlefields, graveyards, exile, the stack, life and counts -- never a
// hand's contents or a library; never asked anything.
//
// Spec 0067 (owner 2026-11-09) -- "Spectate", made whole: one loading
// screen (this page's swirl carries straight on into the table's); the end
// of the game comes on the game's own socket, with who won (GameScreen's
// slim card), never from a poll; a network hiccup is ridden out, not taken
// for the end; and when the players start their next game in the room, the
// spectator follows them into it. "Spectate another game" offers a game
// running in another room.

import { useEffect, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router";
import { useAuth } from "../account/AuthContext";
import { GameScreen } from "../battlefield/GameScreen";
import { SPECTATE_LOADING_WORDS } from "../battlefield/windows/Spectating";
import { LoadingRing } from "../battlefield/windows/LoadingRing";
import { watchRoomAnswer } from "../lobby/gameRequests";
import type { MatchView } from "../lobby/state";
import { useLobbyConnection } from "../shell/LobbyConnection";
import { everyWhileShown } from "../base/shownTimer";
import { endEarlyGame } from "../early/gameSocket";

/**
 * How often the page asks which game the room is playing: to follow the
 * players into their next game (a rematch), and to keep looking while the
 * first answer will not come. The end of a game is not read from this.
 */
const ROOM_LOOK_MS = 3_000;

export default function WatchPage() {
  const { roomId = "" } = useParams();
  const { state } = useAuth();
  const { lobby } = useLobbyConnection();
  const navigate = useNavigate();
  const [match, setMatch] = useState<MatchView | null>(null);
  // The room has no game to spectate, and we had none on screen.
  const [none, setNone] = useState(false);
  // Spec 0259 item 6: the address names no room at all.
  const [notFound, setNotFound] = useState(false);
  // Another room (Spectate another game): start afresh, while the new room
  // is drawn (spec 0131: an effect did it a render later, so the last
  // room's game was drawn once more under the new address).
  const [shownRoom, setShownRoom] = useState(roomId);
  if (shownRoom !== roomId) {
    setShownRoom(roomId);
    setMatch(null);
    setNone(false);
    setNotFound(false);
  }

  useEffect(() => {
    let cancelled = false;
    const look = () =>
      void watchRoomAnswer(roomId).then((answer) => {
        if (cancelled) return;
        if (answer.kind === "match") {
          // The same game, or the players' next one in this room: follow it.
          setMatch((was) => (was?.matchId === answer.match.matchId ? was : answer.match));
        } else if (answer.kind === "none") {
          setNone(true);
        } else if (answer.kind === "notFound") {
          setNotFound(true);
        }
        // "unknown": no answer (a hiccup) -- ask again next time.
      });
    look();
    // P11-E15: not while the tab is hidden; at once when it is shown.
    const stop = everyWhileShown(look, ROOM_LOOK_MS);
    return () => {
      cancelled = true;
      stop();
    };
  }, [roomId]);

  // Spec 0122 -- the early game connection goes with the page: no game to
  // watch, or the page left before its table took it.
  useEffect(() => {
    if (none || notFound) endEarlyGame();
  }, [none, notFound]);
  useEffect(() => () => endEarlyGame(), []);

  const me = state.status === "authenticated" ? state.user.userId : null;
  const another = lobby.rooms.find(
    (room) =>
      room.roomId !== roomId &&
      room.status === "IN_MATCH" &&
      room.spectatable === true &&
      !room.seats.some((seat) => seat.userId === me),
  );

  if (none && !match) return <Navigate to="/play" replace />;
  if (notFound && !match) {
    return (
      // In the game screen's place, as its loading ring was (the header stays covered).
      <section className="gs-screen pa-watch-gone">
        <div className="pa-panel pa-watch-gone-card">
          <h1 className="pa-panel-title">That Game Wasn&apos;t Found</h1>
          <button
            type="button"
            className="pa-btn pa-btn-main"
            onClick={() => void navigate("/play")}
          >
            Back to Lobby
          </button>
        </div>
      </section>
    );
  }
  if (!match || !me) {
    return (
      <section className="gs-screen">
        <LoadingRing words={SPECTATE_LOADING_WORDS} />
      </section>
    );
  }
  return (
    <GameScreen
      key={match.matchId}
      match={match}
      me={me}
      watching
      onLeave={() => void navigate("/play")}
      onSpectateAnother={another ? () => void navigate(`/watch/${another.roomId}`) : null}
    />
  );
}
