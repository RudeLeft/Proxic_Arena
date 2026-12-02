// The Hall of Champions — spec 0018 (owner 2026-10-26/27).
//
// Its own page: the season's four places and the Champion's Belt in a
// band across the top, the leaderboard (this season or all time) beside
// a tabbed panel of records, rivalries, the latest results and past
// seasons. One screen on a desktop, nothing scrolls (owner H6); a phone
// stacks the parts and scrolls. The numbers are the server's
// (GET /api/hall); this page only draws them, and fetches them again
// whenever a game ends (the lobby's STANDINGS message says so).

import { useEffect, useId, useRef, useState } from "react";
import { useKept } from "./kept";
import trophyBronze from "./assets/trophies/trophy-bronze.webp";
import trophyGold from "./assets/trophies/trophy-gold.webp";
import trophyLast from "./assets/trophies/trophy-last.webp";
import trophySilver from "./assets/trophies/trophy-silver.webp";
import belt from "./assets/trophies/belt.webp";
import { useAuth } from "./AuthContext";
import { Avatar } from "./avatars";
import { FitName } from "./FitName";
import { DeckIcon, iconOf } from "./deckIcons";
import {
  badgeName,
  badgeTip,
  fetchHall,
  BELT_DAYS,
  defendShare,
  defendText,
  everyDays,
  formWords,
  heldFor,
  latestText,
  moveWords,
  monthName,
  ratingText,
  timeLeft,
  winPercent,
  wonText,
  winsTo,
  type Hall,
  type HallPlace,
  type HallRow,
} from "./hall";
import type { LobbyState } from "./lobby";
import { ICON, SEAT_AVATAR, avatarOf, type Rank } from "./lobbyView";
import { numberWord, timesWord } from "./words";
import { useLobbyConnection } from "./shell/LobbyConnection";
import { useMinute } from "./useMinute";

const PLACES: { place: number; label: string; trophy: string; rank: Rank }[] = [
  { place: 1, label: "First place", trophy: trophyGold, rank: 1 },
  { place: 2, label: "Second place", trophy: trophySilver, rank: 2 },
  { place: 3, label: "Third place", trophy: trophyBronze, rank: 3 },
  { place: 4, label: "Last place", trophy: trophyLast, rank: "last" },
];

const TABS = ["Records", "Rivalries", "Latest", "Past seasons"] as const;
type Tab = (typeof TABS)[number];

/** A player's name from the lobby's list; "A player" for one who has gone. */
/** Spec 0048 — the Belt rule's days, as the server says. */
const beltDays = (hall: Hall) => hall.belt.idleDays || BELT_DAYS;

function nameIn(lobby: LobbyState, userId: string | null | undefined): string {
  return lobby.players.find((p) => p.userId === userId)?.displayName ?? "A player";
}

export default function HallPage() {
  const { lobby } = useLobbyConnection();
  const { state: auth } = useAuth();
  const me = auth.status === "authenticated" ? auth.user.userId : null;
  // P11-E8 — the Hall is kept for the tab: a revisit draws it at once and
  // reads it again behind (the latest read wins; none lands after the page
  // has gone: kept.ts).
  const kept = useKept(me, "hall", fetchHall);
  const hall = kept.value ?? null;
  const failed = kept.failed;
  const [scope, setScope] = useState<"season" | "all">("season");
  const [tab, setTab] = useState<Tab>("Records");
  // Spec 0131 -- "Trophies are handed out in…" and the belt's countdown
  // move with the clock, not only when something else redraws the page.
  const now = useMinute();

  // Read on opening (useKept), and again whenever a finished game moves the
  // standings (the server sends STANDINGS to everybody then). Not again for
  // the socket's first STANDINGS after the page opened (P11-E16): that is
  // the list as it stands on joining, which the Hall just read.
  const standings = lobby.standings;
  const readWith = useRef<{ standings: typeof standings } | null>(null);
  const again = useRef(kept.refresh);
  again.current = kept.refresh;
  useEffect(() => {
    const before = readWith.current;
    readWith.current = { standings };
    if (before === null) return;
    if (before.standings === null && standings !== null) return;
    void again.current();
  }, [standings]);

  const name = (userId: string | null | undefined) => nameIn(lobby, userId);

  return (
    <main className="pa-main pa-hall-page">
      <h1 className="pa-visually-hidden">Hall of Champions</h1>
      {!hall ? (
        <p className="pa-group-empty">
          {failed ? "The Hall of Champions could not be loaded. Try again shortly." : "Loading…"}
        </p>
      ) : (
        <>
          <section className="pa-panel pa-hp-band" aria-label="This season">
            <div className="pa-hp-season">
              <div className="pa-hp-season-top">
                <h2>
                  Season {hall.season.number} · {monthName(hall.season.month)}
                </h2>
                <span className="pa-hp-left">
                  Trophies are handed out in <b>{timeLeft(hall.season.endsAt, now)}</b>; then
                  everyone starts again at 1000.
                </span>
              </div>
              <Places places={hall.season.places} lobby={lobby} />
            </div>
            <div className="pa-hp-belt" aria-label="The Champion's Belt">
              <img
                className="pa-hp-belt-art"
                src={belt}
                alt="The Champion's Belt"
                width={270}
                height={108}
              />
              {hall.belt.holder ? (
                <span className="pa-hp-holder">
                  <Avatar avatar={avatarOf(lobby, hall.belt.holder)} size={SEAT_AVATAR} />
                  <span>
                    <b>{name(hall.belt.holder)}</b>
                    <small>
                      {heldFor(hall.belt.since, now)}
                      {hall.belt.defences > 0 && ` · defended ${timesWord(hall.belt.defences)}`}
                    </small>
                    {/* Spec 0048 — the date, and a bar that empties toward it. */}
                    {hall.belt.defendBy && (
                      <>
                        <small className="pa-hp-defend" data-testid="belt-defend">
                          {defendText(hall.belt.defendBy, now)}
                        </small>
                        <span className="pa-hp-defend-bar" aria-hidden="true">
                          <i
                            style={{
                              width: `${defendShare(hall.belt.defendBy, now, beltDays(hall)) * 100}%`,
                            }}
                          />
                        </span>
                      </>
                    )}
                  </span>
                </span>
              ) : (
                <b className="pa-hp-holder-none">Nobody holds it yet</b>
              )}
              {/* Spec 0048 — the rule, in one plain line. */}
              <p>
                {hall.belt.holder
                  ? `Finish a game every ${everyDays(beltDays(hall))}, or the belt passes to the top-rated active player.`
                  : "Nobody holds the belt. The next game's winner takes it."}
              </p>
            </div>
          </section>

          <div className="pa-hp-lower">
            <Board
              rows={scope === "season" ? hall.board : hall.allTime}
              scope={scope}
              onScope={setScope}
              qualifying={scope === "season" ? hall.qualifying : []}
              lobby={lobby}
              me={me}
            />
            <Side hall={hall} tab={tab} onTab={setTab} lobby={lobby} me={me} />
          </div>
        </>
      )}
    </main>
  );
}

/**
 * Spec 0019 F3 — how the points work, behind an "i" by the Leaderboard
 * title: shown on hover or focus, and toggled by a click (a touch screen
 * has no hover). The page still fits one screen.
 */
function RatingHelp() {
  // Hover shows it while the pointer is there; a click pins it open (a touch
  // screen has no hover), and a second click or leaving the button closes it.
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const open = hover || pinned;
  const tipId = useId();
  return (
    <span
      className="pa-hp-help"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <button
        type="button"
        className="pa-hp-help-button"
        aria-label="How ratings work"
        aria-expanded={open}
        aria-describedby={open ? tipId : undefined}
        onClick={() => setPinned((now) => !now)}
        onBlur={() => setPinned(false)}
      >
        i
      </button>
      {open && (
        <span id={tipId} role="tooltip" className="pa-hp-help-tip">
          Everyone starts each season at 1000. A win adds points and a loss takes them away; beating
          a higher-rated player is worth more (up to 32), a lower-rated one less. A draw changes
          nothing. You need five games in a season to be ranked.
        </span>
      )}
    </span>
  );
}

function Places({ places, lobby }: { places: HallPlace[]; lobby: LobbyState }) {
  return (
    <ol className="pa-hp-places">
      {PLACES.map((slot) => {
        const holder = places.find((p) => p.place === slot.place);
        return (
          <li
            key={slot.place}
            className={`pa-hp-place pa-hp-p${slot.place}${holder ? "" : " pa-hp-place-empty"}`}
          >
            <img className="pa-hp-cup" src={slot.trophy} alt="" width={96} height={96} />
            <span className="pa-hp-place-text">
              <span className="pa-hp-place-label">{slot.label}</span>
              {holder ? (
                <>
                  <span className="pa-hp-who">
                    <Avatar
                      avatar={avatarOf(lobby, holder.userId)}
                      size={SEAT_AVATAR}
                      rank={slot.rank}
                    />
                    <FitName as="b" name={nameIn(lobby, holder.userId)} />
                  </span>
                  <span className="pa-hp-stat">
                    {ratingText(holder.rating)} · {wonText(holder.wins, holder.games)}
                  </span>
                </>
              ) : (
                <span className="pa-hp-stat">Nobody yet</span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Board({
  rows,
  scope,
  onScope,
  qualifying,
  lobby,
  me,
}: {
  rows: HallRow[];
  scope: "season" | "all";
  onScope: (scope: "season" | "all") => void;
  qualifying: { userId: string; games: number; wins: number }[];
  lobby: LobbyState;
  me: string | null;
}) {
  const headingId = useId();
  return (
    <section className="pa-panel pa-hp-board" aria-labelledby={headingId}>
      <div className="pa-hp-head">
        <h2 id={headingId}>Leaderboard</h2>
        <RatingHelp />
        <span className="pa-hp-seg" role="group" aria-label="Which games">
          <button type="button" aria-pressed={scope === "season"} onClick={() => onScope("season")}>
            This season
          </button>
          <button type="button" aria-pressed={scope === "all"} onClick={() => onScope("all")}>
            All time
          </button>
        </span>
      </div>
      {rows.length === 0 ? (
        <p className="pa-group-empty pa-hp-empty">
          Nobody is ranked yet: five finished games put a player on the board.
        </p>
      ) : (
        <div className="pa-hp-table-wrap">
          <table className="pa-hp-table">
            <colgroup>
              <col className="pa-hp-c-rank" />
              <col />
              <col className="pa-hp-c-rating" />
              <col className="pa-hp-c-rec" />
              <col className="pa-hp-c-pct" />
              <col className="pa-hp-c-form" />
              <col className="pa-hp-c-deck" />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">Rank</th>
                <th scope="col">Player</th>
                <th scope="col">Rating</th>
                <th scope="col" className="pa-hp-th-rec">
                  Won · Lost · Drawn
                </th>
                <th scope="col">Win %</th>
                <th scope="col">Last five</th>
                <th scope="col">Favorite deck</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.userId}
                  className={`pa-hp-r${Math.min(row.rank, 4)}${row.userId === me ? " pa-hp-me" : ""}`}
                >
                  <td className="pa-hp-rank">
                    {row.rank}
                    {row.move !== null && row.move !== 0 && (
                      <span
                        className={row.move > 0 ? "pa-hp-up" : "pa-hp-down"}
                        aria-label={moveWords(row.move)}
                      >
                        {row.move > 0 ? `▲${row.move}` : `▼${-row.move}`}
                      </span>
                    )}
                  </td>
                  <td>
                    <span className="pa-hp-player">
                      <Avatar avatar={avatarOf(lobby, row.userId)} size={ICON} />
                      <span className="pa-hp-player-text">
                        <b>{nameIn(lobby, row.userId)}</b>
                        {row.badges.length > 0 && (
                          <span className="pa-hp-badges">
                            {/* Spec 0019 — each badge says how it was earned. */}
                            {row.badges.map((badge) => (
                              <span
                                key={badge.key}
                                className={`pa-hp-badge pa-hp-badge-${badge.key}`}
                                title={badgeTip(badge)}
                              >
                                {badgeName(badge)}
                              </span>
                            ))}
                            {row.badges.length > 1 && (
                              // Where a row shows one badge only (laptop widths), the rest.
                              <span
                                className="pa-hp-badge pa-hp-badge-more"
                                title={row.badges
                                  .slice(1)
                                  .map((b) => `${badgeName(b)}: ${badgeTip(b)}`)
                                  .join("\n")}
                              >
                                +{row.badges.length - 1}
                              </span>
                            )}
                          </span>
                        )}
                      </span>
                    </span>
                  </td>
                  <td className="pa-hp-rating">
                    {ratingText(row.rating)}
                    {row.change !== 0 && (
                      <small className={row.change > 0 ? "pa-hp-up" : "pa-hp-down"}>
                        {row.change > 0 ? `+${row.change}` : row.change}
                      </small>
                    )}
                  </td>
                  <td className="pa-hp-rec">
                    <b>{row.wins}</b> · <i>{row.losses}</i> · {row.draws}
                  </td>
                  <td>{winPercent(row)}%</td>
                  <td>
                    <span className="pa-hp-form" aria-label={`Last five: ${formWords(row.form)}`}>
                      {row.form.split("").map((mark, index) => (
                        <span key={index} className={`pa-hp-form-${mark}`}>
                          {mark}
                        </span>
                      ))}
                    </span>
                  </td>
                  <td>
                    {row.deck && (
                      <span className="pa-hp-deck">
                        {/* The same size as the player's picture (owner 2026-10-28). */}
                        <DeckIcon name={iconOf(row.deck)} size={ICON} />
                        <span>{row.deck.name}</span>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {qualifying.length > 0 && (
        <div className="pa-hp-foot">
          <span className="pa-hp-foot-label">Playing their way in · five games to be ranked</span>
          {qualifying.map((q) => (
            <span key={q.userId} className="pa-hp-q">
              <Avatar avatar={avatarOf(lobby, q.userId)} size={ICON} />
              {nameIn(lobby, q.userId)}
              <span className="pa-hp-bar" aria-hidden="true">
                <i style={{ width: `${(q.games / 5) * 100}%` }} />
              </span>
              {numberWord(q.games)} of five
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

function Side({
  hall,
  tab,
  onTab,
  lobby,
  me,
}: {
  hall: Hall;
  tab: Tab;
  onTab: (tab: Tab) => void;
  lobby: LobbyState;
  me: string | null;
}) {
  const name = (userId: string | null | undefined) => nameIn(lobby, userId);
  return (
    <section className="pa-panel pa-hp-side" aria-label="Records and rivalries">
      <div className="pa-hp-tabs" role="tablist" aria-label="Records and rivalries">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => onTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="pa-hp-tab-body" role="tabpanel" aria-label={tab}>
        {tab === "Records" && (
          <ul className="pa-hp-list">
            {hall.records.length === 0 && <li className="pa-group-empty">No records yet.</li>}
            {hall.records.map((record) => (
              <li key={record.key}>
                <Avatar avatar={avatarOf(lobby, record.userId)} size={ICON} />
                <span className="pa-hp-what">
                  {record.label}
                  {/* One line; a long deck name ends in "…", whole in the tooltip. */}
                  <small
                    title={
                      record.key === "fastest-win" && record.detail
                        ? `${name(record.userId)}, ${record.detail}`
                        : undefined
                    }
                  >
                    {name(record.userId)}
                    {record.key === "fastest-win" && record.detail && `, ${record.detail}`}
                    {record.key === "longest-game" && ` beat ${name(record.detail)}`}
                  </small>
                </span>
                <span className="pa-hp-val">
                  {record.key === "fastest-win" || record.key === "longest-game"
                    ? `Turn ${record.value}`
                    : record.value}
                </span>
              </li>
            ))}
          </ul>
        )}
        {tab === "Rivalries" && (
          <ul className="pa-hp-list">
            {hall.rivalries.length === 0 && <li className="pa-group-empty">No games yet.</li>}
            {hall.rivalries.map((r) => (
              <li key={`${r.a}-${r.b}`} className="pa-hp-h2h">
                <span className="pa-hp-h2h-side">
                  <Avatar avatar={avatarOf(lobby, r.a)} size={ICON} />
                  {name(r.a)}
                </span>
                <span className="pa-hp-val" aria-label={winsTo(r.aWins, r.bWins)}>
                  {r.aWins} to {r.bWins}
                </span>
                <span className="pa-hp-h2h-side pa-hp-h2h-b">
                  {name(r.b)}
                  <Avatar avatar={avatarOf(lobby, r.b)} size={ICON} />
                </span>
              </li>
            ))}
          </ul>
        )}
        {tab === "Latest" && (
          <ul className="pa-hp-list pa-hp-feed">
            {hall.latest.length === 0 && <li className="pa-group-empty">No games yet.</li>}
            {hall.latest.map((item) => (
              <li key={`${item.at}-${item.kind}`}>
                <span className="pa-hp-what">
                  {latestText(item, name, beltDays(hall))}
                  <small>
                    {new Date(item.at).toLocaleString("en", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        )}
        {tab === "Past seasons" && (
          <ul className="pa-hp-list">
            {hall.past.length === 0 && (
              <li className="pa-group-empty">This is the first season.</li>
            )}
            {[...hall.past].reverse().map((season) => (
              <li key={season.month} className="pa-hp-past">
                <span className="pa-hp-what">
                  Season {season.number} · {monthName(season.month)}
                  <small>
                    {season.places.length === 0
                      ? "Nobody was ranked"
                      : season.places
                          .map((p) => `${PLACES[p.place - 1]!.label}: ${name(p.userId)}`)
                          .join(" · ")}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {hall.rival && me && (
        <div className="pa-hp-rival">
          <span className="pa-hp-rival-label">Your rival</span>
          <span className="pa-hp-h2h">
            <span className="pa-hp-h2h-side">
              <Avatar avatar={avatarOf(lobby, me)} size={ICON} />
              You
            </span>
            <span className="pa-hp-val" aria-label={winsTo(hall.rival.aWins, hall.rival.bWins)}>
              {hall.rival.aWins} to {hall.rival.bWins}
            </span>
            <span className="pa-hp-h2h-side pa-hp-h2h-b">
              {name(hall.rival.b)}
              <Avatar avatar={avatarOf(lobby, hall.rival.b)} size={ICON} />
            </span>
          </span>
        </div>
      )}
    </section>
  );
}
