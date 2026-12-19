// The Admin page's "Update waiting" — spec 0056 (owner 2026-11-06); since
// spec 0139 (review #13) the switch reads "Hold new games"; since spec 0146
// ("Update coming", owner 2026-12-04) it also turns on by itself.
//
// The server asks GitHub for the newest release every few minutes; when it
// is newer than the server, the hold goes on by itself: games being played
// finish, nobody can open a room or start a game, and a room with no game
// closes after 10 minutes. The panel says "Update 1.83.0 is ready — safe to
// update now: no games, no rooms" once nothing is left (and the
// administrators get one email), or lists the games and rooms still open.
// The switch holds by hand, and switching it off cancels the automatic hold
// for that release. The server decides who may switch it (administrators,
// with the CSRF token).

import { useCallback, useEffect, useId, useState } from "react";
import { LoadFailed } from "./LoadState";
import {
  fetchUpdateWaiting,
  runningGameText,
  setUpdateWaiting,
  updateHeadline,
  waitingRoomText,
  type UpdateWaitingState,
} from "./admin";

/** How often the list re-reads itself while the switch is on (games end) and while it is off. */
const WAITING_MS = 5_000;
const IDLE_MS = 30_000;

export function UpdateWaitingPanel() {
  const [state, setState] = useState<UpdateWaitingState | null>(null);
  const [busy, setBusy] = useState(false);
  /** Spec 0240 — the latest read failed. */
  const [failed, setFailed] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // When the panel last read the server: the rooms' "closes in" counts from it.
  const [now, setNow] = useState(0);
  const id = useId();

  const read = useCallback(async () => {
    const fresh = await fetchUpdateWaiting();
    setFailed(fresh === null);
    if (fresh) {
      setState(fresh);
      setNow(Date.now());
    }
  }, []);

  const on = state?.on === true;
  // P11-E7 — not while the browser tab is hidden; at once on coming back.
  useEffect(() => {
    void read();
    const timer = window.setInterval(
      () => {
        if (!document.hidden) void read();
      },
      on ? WAITING_MS : IDLE_MS,
    );
    const shown = () => {
      if (!document.hidden) void read();
    };
    document.addEventListener("visibilitychange", shown);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", shown);
    };
  }, [read, on]);

  const toggle = async () => {
    setBusy(true);
    setProblem(null);
    const result = await setUpdateWaiting(!on);
    setBusy(false);
    if (result.ok) {
      setState(result.state);
      setNow(Date.now());
    } else setProblem(result.message);
  };

  const games = state?.games ?? [];
  const rooms = state?.rooms ?? [];
  const headline = state ? updateHeadline(state) : null;
  // Spec 0139 (review #13): "Hold new games", a switch with its explanation.
  // Spec 0146: the hold also comes on by itself for a new release, and waits
  // for rooms as well as games.
  return (
    <section className="pa-admin-panel" aria-labelledby="update-waiting-heading">
      <div className="pa-panel-head">
        <h2 id="update-waiting-heading" className="pa-panel-title">
          Before an Update
        </h2>
      </div>
      <div className="pa-admin-update-body">
        <div className="pa-admin-update-line">
          <div className="pa-admin-update-words">
            <span className="pa-admin-update-name" id={`${id}-name`}>
              Hold new games
            </span>
            <span className="pa-admin-update-help" id={`${id}-help`}>
              {state?.release
                ? "Comes on by itself when a new release is out. Running games finish; nobody can open a room or start a game; a room with no game closes after 10 minutes. Switching it off cancels the hold for this release."
                : "Running games finish; nobody can open a room or start a game; a room with no game closes after 10 minutes. Comes on by itself when a new release is out; switch it on to hold by hand."}
            </span>
          </div>
          <label className="pa-sound-switch">
            <input
              type="checkbox"
              role="switch"
              aria-labelledby={`${id}-name`}
              aria-describedby={`${id}-help`}
              checked={on}
              disabled={busy || state === null}
              onChange={() => void toggle()}
            />
            <span>{state === null ? "—" : on ? "On" : "Off"}</span>
          </label>
        </div>
        {problem && (
          <p className="pa-notice pa-notice-bad" role="alert">
            <span aria-hidden="true" className="pa-notice-mark" />
            <span className="pa-notice-text">{problem}</span>
          </p>
        )}
        {state === null &&
          (failed ? (
            <LoadFailed text="The games and rooms could not be loaded." onRetry={read} />
          ) : (
            <p className="pa-admin-update-state">Reading the games…</p>
          ))}
        {headline && (
          <p className="pa-admin-update-state" role="status">
            <span
              className={`pa-status-word ${headline.safe ? "pa-status-word-ok" : "pa-status-word-warn"}`}
            >
              {headline.text}
            </span>
          </p>
        )}
        {state?.stopping && (
          <p className="pa-admin-update-state">
            The server has been told to stop and is waiting for the games to end (up to 2 hours).
          </p>
        )}
        {games.length > 0 && (
          <ul className="pa-admin-games-running" aria-label="Games still running">
            {games.map((game) => (
              <li key={game.matchId}>{runningGameText(game)}</li>
            ))}
          </ul>
        )}
        {rooms.length > 0 && (
          <ul className="pa-admin-games-running" aria-label="Rooms still open">
            {rooms.map((room) => (
              <li key={room.roomId}>{waitingRoomText(room, now)}</li>
            ))}
          </ul>
        )}
        {state !== null && !state.releaseCheck && (
          <p className="pa-admin-update-state">
            This server doesn't check for new releases. That's switched off in its settings.
          </p>
        )}
      </div>
    </section>
  );
}
