// The leaderboard: this season's or all time's, then the players still playing their way in.

import { memo, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Avatar } from "../ui/avatars";
import { DeckIcon, iconOf } from "../depot/deckIcons";
import { RANKED_GAMES, type Hall, type HallQualifying, type HallRow } from "./hall";
import { BadgeChips } from "./hallChips";
import { ICON } from "../ui/pictureSizes";
import type { People } from "../base/people";
import { signed } from "../base/words";
import { Ago } from "./clock";
import { RatingHelp } from "./RatingHelp";
import { lastGameText, ratingText, winPercent } from "./recordWords";

function Form({ form }: { form: string }) {
  return (
    <span className="pa-hp-form">
      {form.split("").map((mark, index) => (
        <span key={index} className={`pa-hp-form-${mark}`}>
          {mark}
        </span>
      ))}
    </span>
  );
}

const NOBODY_RANKED = `Nobody is ranked yet: ${RANKED_GAMES} finished games put a player on the board.`;

export const Leaderboard = memo(function Leaderboard({
  hall,
  people,
  me,
}: {
  hall: Hall;
  people: People;
  me: string | null;
}) {
  const [allTime, setAllTime] = useState(false);
  const rows = allTime ? hall.allTime : hall.board;
  const qualifying = allTime ? [] : hall.qualifying;
  const wrap = useRef<HTMLDivElement>(null);
  useFivePlayers(wrap, rows.length + qualifying.length);
  return (
    <section className="pa-panel pa-hp-board">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title">Leaderboard</h2>
        <span className="pa-panel-actions">
          <span className="pa-hp-seg">
            <button
              type="button"
              className={`pa-choice${allTime ? "" : " pa-choice-on"}`}
              onClick={() => setAllTime(false)}
            >
              This Season
            </button>
            <button
              type="button"
              className={`pa-choice${allTime ? " pa-choice-on" : ""}`}
              onClick={() => setAllTime(true)}
            >
              All Time
            </button>
          </span>
          <RatingHelp />
        </span>
      </div>
      {rows.length === 0 && qualifying.length === 0 ? (
        <p className="pa-group-empty pa-hp-empty">{NOBODY_RANKED}</p>
      ) : (
        <div className="pa-hp-table-wrap" ref={wrap} data-testid="hall-board-rows">
          <table className="pa-hp-table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Player</th>
                <th scope="col">Rating</th>
                <th scope="col" className="pa-hp-th-rec">
                  Won · Lost · Drawn
                </th>
                <th scope="col">Win %</th>
                <th scope="col">Last 5</th>
                <th scope="col">Badges</th>
                <th scope="col">Favorite Deck</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="pa-hp-empty">
                    {NOBODY_RANKED}
                  </td>
                </tr>
              )}
              {rows.map((row) => (
                <RankedRow key={row.userId} row={row} people={people} me={me} />
              ))}
              {qualifying.length > 0 && (
                <tr className="pa-hp-qual-head">
                  <td colSpan={8}>
                    <h3 className="pa-group">
                      Playing Their Way In{" "}
                      <span className="pa-group-n">{RANKED_GAMES} Games to Be Ranked</span>
                    </h3>
                  </td>
                </tr>
              )}
              {qualifying.map((q) => (
                <QualifyingRow key={q.userId} q={q} people={people} me={me} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
});

/** The leaderboard shows this many players; the rest scroll inside it. */
export const BOARD_PLAYERS = 5;

/**
 * Makes the list as tall as its header down to the fifth player's row, whatever
 * is above it (a heading, an empty line) and however tall a row is; the rest
 * scroll under the header. Measured again when the table changes size.
 */
function useFivePlayers(wrap: RefObject<HTMLDivElement | null>, count: number) {
  useLayoutEffect(() => {
    const box = wrap.current;
    const table = box?.querySelector("table");
    if (!box || !table) return;
    const fit = () => {
      const last =
        count > BOARD_PLAYERS
          ? table.querySelectorAll(".pa-hp-player")[BOARD_PLAYERS - 1]?.closest("tr")
          : null;
      if (!last) {
        if (box.style.maxHeight) box.style.maxHeight = "";
        return;
      }
      // From the box's top edge (its top padding included) to that row's
      // foot, wherever the list is scrolled to.
      const style = getComputedStyle(box);
      const bottom =
        last.getBoundingClientRect().bottom - box.getBoundingClientRect().top + box.scrollTop;
      const tall =
        style.boxSizing === "border-box"
          ? bottom + (parseFloat(style.paddingBottom) || 0)
          : bottom - (parseFloat(style.paddingTop) || 0);
      const height = `${Math.ceil(tall)}px`;
      if (box.style.maxHeight !== height) box.style.maxHeight = height;
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(fit);
    watch.observe(table);
    return () => watch.disconnect();
  }, [wrap, count]);
}

function PlayerCell({ people, userId }: { people: People; userId: string }) {
  return (
    <span className="pa-hp-player">
      <Avatar avatar={people.avatar(userId)} size={ICON} first />
      <b>{people.start(userId)}</b>
    </span>
  );
}

function RankedRow({ row, people, me }: { row: HallRow; people: People; me: string | null }) {
  return (
    <tr className={`${row.rank === 1 ? "pa-hp-r1" : ""}${row.userId === me ? " pa-hp-me" : ""}`}>
      <td className="pa-hp-rank">
        {row.rank}
        {row.move !== null && row.move !== 0 && (
          <span className={row.move > 0 ? "pa-hp-up" : "pa-hp-down"}>
            {row.move > 0 ? `▲${row.move}` : `▼${-row.move}`}
          </span>
        )}
      </td>
      <td>
        <PlayerCell people={people} userId={row.userId} />
      </td>
      <td className="pa-hp-rating">
        {ratingText(row.rating)}
        {row.change !== 0 && (
          <small className={row.change > 0 ? "pa-hp-up" : "pa-hp-down"}>{signed(row.change)}</small>
        )}
      </td>
      <td className="pa-hp-rec">
        <b>{row.wins}</b> · <i>{row.losses}</i> · {row.draws}
      </td>
      <td>{winPercent(row)}%</td>
      <td>
        <Form form={row.form} />
      </td>
      <td className="pa-hp-badge-cell">
        <BadgeChips badges={row.badges} />
      </td>
      <td>
        {row.deck && (
          <span className="pa-hp-deck">
            <DeckIcon name={iconOf(row.deck)} size={ICON} />
            <span className="pa-name">{row.deck.name}</span>
          </span>
        )}
      </td>
    </tr>
  );
}

/** A player still playing their way in: progress, record, last five and last result. */
function QualifyingRow({
  q,
  people,
  me,
}: {
  q: HallQualifying;
  people: People;
  me: string | null;
}) {
  return (
    <tr className={`pa-hp-q${q.userId === me ? " pa-hp-me" : ""}`}>
      <td className="pa-hp-rank" />
      <td>
        <PlayerCell people={people} userId={q.userId} />
      </td>
      {/* The progress across Rating and the record's column, the record under Win %. */}
      <td colSpan={2} className="pa-hp-progress">
        <span className="pa-hp-bar">
          <i style={{ width: `${Math.min(1, q.games / RANKED_GAMES) * 100}%` }} />
        </span>
        {q.games} of {RANKED_GAMES}
      </td>
      <td className="pa-hp-rec">
        <b>{q.wins}</b> · <i>{q.losses}</i> · {q.draws}
      </td>
      <td>
        <Form form={q.form} />
      </td>
      <td colSpan={2} className="pa-hp-last">
        {q.last && people.ready && (
          <>
            {lastGameText(q.last, people)} · <Ago at={q.last.at} />
          </>
        )}
      </td>
    </tr>
  );
}
