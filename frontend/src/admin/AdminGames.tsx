// The Admin page's Games section: the recent games, and their records to download.

import { useId, useState } from "react";
import { gameDateTime } from "../base/dates";
import { NotLoaded } from "../ui/LoadState";
import type { Loading } from "./adminPanel";
import { gameResult, lastedText, recordUrl, sizeText, type AdminMatches } from "./games";
import { toneClass } from "./tone";

/** The newest matches shown before "Show all". */
const RECORD_LINES = 10;

/** "Dec 17, 7:47 PM", the game's one style. */
const when = (at: string) => gameDateTime(at);

/**
 * Each recent match's game record, to download. It holds
 * both players' hidden cards, which is why only this page offers it.
 * (review #14) games that never started are hidden by default (the
 * list already read is filtered; nothing is read again), a Lasted column, and
 * a concession in the result.
 */
export function GamesPanel({
  matches,
  failed,
  refresh,
}: Loading & { matches: AdminMatches | null }) {
  const [all, setAll] = useState(false);
  const [hideUnstarted, setHideUnstarted] = useState(true);
  const switchId = useId();
  const every = matches?.matches ?? [];
  const kept = hideUnstarted ? every.filter((m) => m.status !== "FAILED_STARTUP") : every;
  const list = all ? kept : kept.slice(0, RECORD_LINES);
  return (
    <section className="pa-admin-panel">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title">Games</h2>
        <div className="pa-panel-actions">
          <label className="pa-sound-switch pa-admin-switch" htmlFor={switchId}>
            <span className="pa-admin-switch-words">Hide Games That Never Started</span>
            <input
              id={switchId}
              type="checkbox"
              checked={hideUnstarted}
              onChange={(event) => setHideUnstarted(event.target.checked)}
            />
          </label>
        </div>
      </div>
      {matches === null && (
        <NotLoaded
          loading="Loading the games…"
          failed={failed}
          failure="The games could not be loaded."
          onRetry={refresh}
        />
      )}
      {matches !== null && list.length === 0 && (
        <p className="pa-group-empty">
          {every.length === 0 ? "No games yet." : "No game here started."}
        </p>
      )}
      <ul className="pa-admin-records">
        {list.length > 0 && (
          // Named columns, as Accounts has.
          <li className="pa-admin-list-head pa-admin-record">
            <span>Players</span>
            <span>Result</span>
            <span>Lasted</span>
            <span>Ended</span>
            <span>Record</span>
          </li>
        )}
        {list.map((m) => {
          const outcome = gameResult(m);
          const lasted = lastedText(m);
          return (
            <li key={m.matchId} className="pa-admin-record">
              <span className="pa-admin-record-who">{m.players || "Nobody"}</span>
              <span
                className={`pa-admin-outcome ${toneClass(outcome.tone)}`}
                title={outcome.code ?? undefined}
              >
                {outcome.text}
                {m.failureDetail && (
                  // The owner's choice: what the worker recorded: the
                  // engine question, the card, turn, step and stack.
                  <span className="pa-admin-failure-detail">{m.failureDetail}</span>
                )}
              </span>
              <span className="pa-admin-account-meta">{lasted || "—"}</span>
              <span className="pa-admin-account-meta">
                {m.endedAt ? when(m.endedAt) : `started ${when(m.createdAt)}`}
              </span>
              {m.recordBytes !== null ? (
                <a className="pa-btn pa-btn-sm" href={recordUrl(m.matchId)} download>
                  Download Record · {sizeText(m.recordBytes)}
                </a>
              ) : (
                <span className="pa-admin-account-meta">
                  {["LAUNCHING", "RUNNING"].includes(m.status)
                    ? "Record opens when the game is over"
                    : "No record kept"}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {!all && kept.length > RECORD_LINES && (
        <p className="pa-admin-more">
          <button type="button" className="pa-btn pa-btn-sm" onClick={() => setAll(true)}>
            Show All {kept.length}
          </button>
        </p>
      )}
    </section>
  );
}
