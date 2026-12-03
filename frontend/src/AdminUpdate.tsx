// The Admin page's "Update waiting" — spec 0056 (owner 2026-11-06); since
// spec 0139 (review #13) the switch reads "Hold new games".
//
// Before pressing Update on Unraid, the owner switches this on: games being
// played finish as usual, no new one starts, and the players are told. The
// panel lists the games still running (who, which turn) and, when none is,
// says it is safe to update. No deadline and no countdown: it waits until
// the games end. Switching it off lets new games start again at once. The
// server decides who may switch it (administrators, with the CSRF token).

import { useCallback, useEffect, useId, useState } from "react";
import {
  SAFE_TO_UPDATE,
  fetchUpdateWaiting,
  runningGameText,
  setUpdateWaiting,
  type UpdateWaitingState,
} from "./admin";

/** How often the list re-reads itself while the switch is on (games end) and while it is off. */
const WAITING_MS = 5_000;
const IDLE_MS = 30_000;

export function UpdateWaitingPanel() {
  const [state, setState] = useState<UpdateWaitingState | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const id = useId();

  const read = useCallback(async () => {
    const now = await fetchUpdateWaiting();
    if (now) setState(now);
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
    if (result.ok) setState(result.state);
    else setProblem(result.message);
  };

  const games = state?.games ?? [];
  // Spec 0139 (review #13): "Hold new games", a switch with its explanation,
  // and "Safe to update" when no game is running; it replaces "Update
  // waiting · Switch on before updating…", which read as if an update waited.
  return (
    <section className="pa-admin-panel" aria-labelledby="update-waiting-heading">
      <div className="pa-panel-head">
        <h2 id="update-waiting-heading" className="pa-panel-title">
          Before an update
        </h2>
      </div>
      <div className="pa-admin-update-body">
        <div className="pa-admin-update-line">
          <div className="pa-admin-update-words">
            <span className="pa-admin-update-name" id={`${id}-name`}>
              Hold new games
            </span>
            <span className="pa-admin-update-help" id={`${id}-help`}>
              Running games finish; nobody can start a new one. Switch this on, wait for &ldquo;Safe
              to update&rdquo;, then update the server.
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
            <span>{on ? "On" : "Off"}</span>
          </label>
        </div>
        {problem && (
          <p className="pa-notice pa-notice-bad" role="alert">
            <span aria-hidden="true" className="pa-notice-mark" />
            <span className="pa-notice-text">{problem}</span>
          </p>
        )}
        {state === null && <p className="pa-admin-update-state">Reading the games…</p>}
        {state !== null && games.length === 0 && (
          <p className="pa-admin-update-state" role="status">
            <span className="pa-status-word pa-status-word-ok">{SAFE_TO_UPDATE}</span>
          </p>
        )}
        {games.length > 0 && (
          <>
            <p className="pa-admin-update-state" role="status">
              <span className="pa-status-word pa-status-word-warn">
                {games.length === 1
                  ? "1 game still running"
                  : `${games.length} games still running`}
              </span>
            </p>
            <ul className="pa-admin-games-running">
              {games.map((game) => (
                <li key={game.matchId}>{runningGameText(game)}</li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
