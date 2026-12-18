// The Hall of Champions — spec 0018 (owner 2026-10-26/27), laid out again by
// spec 0134 (canvas 2, pins 1-5, owner 2026-12-03), with spec 0135's badge
// wall below the first screen (pin 6) and medallions in the leaderboard.
// Spec 0141 (the Hall round two): the wall in four tier sections, every
// holder's face, every badge on the leaderboard (3A), the side panel's tabs as
// cards. Spec 0149: the leaderboard the whole width (five rows showing, the
// rest scrolling inside it), the Records box below it, then the Badges.
//
// Its own page: a title row (the season, and your own place), the Champion's
// Belt as the gold hero beside the season's podium, then the leaderboard
// (this season or all time; players still playing their way in as full rows),
// then a tabbed box of record cards, rivalries, the latest results and past
// seasons, then the badge wall. A list longer than its box scrolls inside
// it; a phone stacks the parts and scrolls. The numbers
// are the server's (GET /api/hall, one read, kept for the tab); this page
// only draws them, and reads them again whenever a game ends (the lobby's
// STANDINGS message says so). Every face it draws is one the Hall's own
// `avatars` names (Phase 11: no new pictures).

import { arrowKeys } from "./arrowKeys";
import { NotLoaded } from "./LoadState";
import { gameDate } from "./dates";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { HALL_KEY, useKept } from "./kept";
import trophyBronze from "./assets/trophies/trophy-bronze.webp";
import trophyGold from "./assets/trophies/trophy-gold.webp";
import trophyLast from "./assets/trophies/trophy-last.webp";
import trophySilver from "./assets/trophies/trophy-silver.webp";
import belt from "./assets/trophies/belt.webp";
import { useAuth } from "./AuthContext";
import { Avatar } from "./avatars";
import { FitName } from "./FitName";
import { DeckIcon, iconOf } from "./deckIcons";
import { BadgeChips } from "./hallChips";
import { Glyph, HallSymbols } from "./hallSymbols";
import {
  earnedText,
  progressText,
  TIER_WORDS,
  wallEntries,
  wallSections,
  type WallEntry,
  type WallFilter,
} from "./hallBadges";
import {
  fetchHall,
  BELT_DAYS,
  defendShare,
  defendText,
  formWords,
  heldFor,
  lastGameText,
  latestCard,
  everyDays,
  moveWords,
  ratingText,
  recordDetail,
  recordValue,
  rivalryLast,
  seasonName,
  standingText,
  timeLeft,
  winPercent,
  winsTo,
  type Hall,
  type HallPlace,
  type HallQualifying,
  type HallLatest,
  type HallRecord,
  type HallRivalry,
  type HallRow,
  type HallSeason,
} from "./hall";
import type { LobbyState } from "./lobby";
import { ICON, SEAT_AVATAR, agoText, avatarOf, type Rank } from "./lobbyView";
import { countWords, timesWord } from "./words";
import type { CSSProperties, RefObject } from "react";
import { useLobbyConnection } from "./shell/LobbyConnection";
import { useMinute } from "./useMinute";

const PLACES: { place: number; label: string; short: string; trophy: string; rank: Rank }[] = [
  { place: 1, label: "First place", short: "First", trophy: trophyGold, rank: 1 },
  { place: 2, label: "Second place", short: "Second", trophy: trophySilver, rank: 2 },
  { place: 3, label: "Third place", short: "Third", trophy: trophyBronze, rank: 3 },
  { place: 4, label: "Last place", short: "Last", trophy: trophyLast, rank: "last" },
];

/** Spec 0134 — the podium's order: Second, First (centred, tallest), Third, then Last at the end. */
const PODIUM_ORDER = [2, 1, 3, 4] as const;

const TABS = ["Records", "Rivalries", "Latest", "Past Seasons"] as const;
type Tab = (typeof TABS)[number];

/** Spec 0048 — the Belt rule's days, as the server says. */
const beltDays = (hall: Hall) => hall.belt.idleDays || BELT_DAYS;

/** A player's name from the lobby's list; "A player" for one who has gone. */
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
  const kept = useKept(me, HALL_KEY, fetchHall);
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

  const standing = hall ? standingText(hall, me) : null;

  return (
    <main className="pa-main pa-frame pa-hall-page">
      <HallSymbols />
      <div className="pa-hp-screen">
        <header className="pa-page-head pa-hp-title">
          <div>
            <h1 className="pa-page-title">Hall of Champions</h1>
          </div>
          {standing && (
            <div className="pa-page-actions pa-hp-you" data-testid="hall-you">
              <span className="pa-hp-you-label">You</span>
              <span className="pa-name">{standing.main}</span>
              <span className="pa-hp-you-sub">{standing.sub}</span>
            </div>
          )}
        </header>
        {!hall ? (
          <NotLoaded
            loading="Loading…"
            failed={failed}
            failure="The Hall of Champions could not be loaded."
            onRetry={kept.refresh}
          />
        ) : (
          <>
            <div className="pa-hp-hero-row">
              <BeltPanel hall={hall} lobby={lobby} now={now} />
              <Podium hall={hall} lobby={lobby} now={now} />
            </div>
            <Board
              rows={scope === "season" ? hall.board : hall.allTime}
              scope={scope}
              onScope={setScope}
              qualifying={scope === "season" ? hall.qualifying : []}
              lobby={lobby}
              me={me}
              now={now}
            />
          </>
        )}
      </div>
      {/* Spec 0149 -- the Records box below the leaderboard, the whole width,
          then the Badges. */}
      {hall && <Side hall={hall} tab={tab} onTab={setTab} lobby={lobby} me={me} now={now} />}
      {hall && <BadgeWall hall={hall} lobby={lobby} me={me} />}
    </main>
  );
}

/** Spec 0134 pin 2 — the Belt as the gold hero: the picture, the holder, the days, the date in gold, the rule. */
function BeltPanel({ hall, lobby, now }: { hall: Hall; lobby: LobbyState; now: number }) {
  const days = beltDays(hall);
  const defend = hall.belt.defendBy ? defendText(hall.belt.defendBy, now) : null;
  // "Defend by Sat, Nov 8 · four days left": the date in gold.
  const parts = defend ? splitDefend(defend) : null;
  return (
    <section className="pa-panel pa-hp-belt" aria-label="The Champion's Belt">
      <img
        className="pa-hp-belt-art"
        fetchPriority="low"
        src={belt}
        alt="The Champion's Belt"
        width={270}
        height={108}
      />
      <div className="pa-hp-belt-text">
        <div className="pa-hp-belt-label">The Champion's Belt</div>
        {hall.belt.holder ? (
          <>
            <div className="pa-hp-holder">
              <Avatar avatar={avatarOf(lobby, hall.belt.holder)} size={SEAT_AVATAR} first eager />
              <FitName
                as="b"
                className="pa-hp-holder-name"
                name={nameIn(lobby, hall.belt.holder)}
              />
            </div>
            <div className="pa-hp-held">
              {heldFor(hall.belt.since, now)}
              {hall.belt.defences > 0 && (
                <>
                  {" "}
                  · defended <b>{timesWord(hall.belt.defences)}</b>
                </>
              )}
            </div>
            {/* Spec 0048 — the date, and a bar that empties toward it. */}
            {hall.belt.defendBy && (
              <>
                <div className="pa-hp-defend" data-testid="belt-defend">
                  {parts?.head}
                  <b>{parts?.date}</b>
                  {parts?.tail}
                </div>
                <span className="pa-hp-defend-bar" aria-hidden="true">
                  <i
                    style={{
                      width: `${defendShare(hall.belt.defendBy, now, days) * 100}%`,
                    }}
                  />
                </span>
              </>
            )}
          </>
        ) : (
          <b className="pa-hp-holder-none">Nobody holds it yet</b>
        )}
        {/* Spec 0048 — the rule, in one plain line (spec 0134: the canvas's words). */}
        <p className="pa-hp-rule">
          {hall.belt.holder
            ? `Beat the holder to take the Belt. Finish a game every ${everyDays(days)}, or the Belt passes to the top-rated active player.`
            : "Nobody holds the belt. The next game's winner takes it."}
        </p>
      </div>
    </section>
  );
}

/** "Defend by Sat, Nov 8 · four days left" -> "Defend by ", "Sat, Nov 8", " · four days left". */
function splitDefend(text: string): { head: string; date: string; tail: string } {
  const head = "Defend by ";
  const dot = text.indexOf(" · ");
  if (!text.startsWith(head) || dot < 0) return { head: "", date: "", tail: text };
  return { head, date: text.slice(head.length, dot), tail: text.slice(dot) };
}

/** Spec 0134 pin 3 — the season's podium: First in the middle and tallest, Last at the end. */
function Podium({ hall, lobby, now }: { hall: Hall; lobby: LobbyState; now: number }) {
  const headingId = useId();
  return (
    <section className="pa-panel pa-hp-podium-panel" aria-labelledby={headingId}>
      <div className="pa-panel-head">
        <h2 id={headingId} className="pa-panel-title">
          {/* Spec 0149 (6) -- the season by its number (spec 0142's numbering, the server's). */}
          Season {hall.season.number} Standings
        </h2>
      </div>
      <ol className="pa-hp-places">
        {PODIUM_ORDER.map((place) => (
          <PodiumPlace
            key={place}
            slot={PLACES[place - 1]!}
            holder={hall.season.places.find((p) => p.place === place)}
            lobby={lobby}
          />
        ))}
      </ol>
      {/* Spec 0140 (2) -- the season's countdown, a body line under the
          podium (it was the page's sub-line). The days in gold. */}
      <p className="pa-hp-left" data-testid="hall-countdown">
        Trophies are handed out in <b>{timeLeft(hall.season.endsAt, now)}</b>, then everyone starts
        again at 1,000.
      </p>
    </section>
  );
}

function PodiumPlace({
  slot,
  holder,
  lobby,
}: {
  slot: (typeof PLACES)[number];
  holder: HallPlace | undefined;
  lobby: LobbyState;
}) {
  return (
    <li
      className={`pa-hp-place pa-hp-p${slot.place}${holder ? "" : " pa-hp-place-empty"}`}
      aria-label={slot.label}
    >
      <img
        className="pa-hp-cup"
        src={slot.trophy}
        alt=""
        width={96}
        height={96}
        fetchPriority="low"
      />
      <span className="pa-hp-place-label">{slot.short}</span>
      {holder ? (
        <>
          <span className="pa-hp-who">
            <Avatar
              avatar={avatarOf(lobby, holder.userId)}
              size={ICON}
              rank={slot.rank}
              first
              eager
            />
            <FitName as="b" name={nameIn(lobby, holder.userId)} />
          </span>
          <span className="pa-hp-stat">{ratingText(holder.rating)}</span>
        </>
      ) : (
        <span className="pa-hp-stat">Nobody yet</span>
      )}
    </li>
  );
}

/**
 * Spec 0019 F3 — how the points work. Spec 0134: a quiet button, "How rating
 * works", opening the same words: shown on hover or focus, and toggled by a
 * click (a touch screen has no hover).
 *
 * Owner 2026-12-07: the words were cut off when the Leaderboard was short --
 * its box clips what sticks out of it. So the words are drawn on top of the
 * whole page (a portal into <body>, `position: fixed`), under the button's
 * right edge, or above the button when the window has no room below.
 */
const TIP_GAP = 8;
const TIP_MARGIN = 8;

export function placeTip(
  button: { top: number; bottom: number; right: number },
  tip: { width: number; height: number },
  view: { width: number; height: number },
): { top: number; left: number } {
  const below = button.bottom + TIP_GAP;
  const above = button.top - TIP_GAP - tip.height;
  const top = below + tip.height <= view.height - TIP_MARGIN || above < TIP_MARGIN ? below : above;
  const left = Math.max(
    TIP_MARGIN,
    Math.min(button.right - tip.width, view.width - TIP_MARGIN - tip.width),
  );
  return { top, left };
}

function RatingHelp() {
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const open = hover || pinned;
  const tipId = useId();
  useLayoutEffect(() => {
    if (!open) {
      setPlace(null);
      return;
    }
    const measure = () => {
      const button = buttonRef.current;
      const tip = tipRef.current;
      if (!button || !tip) return;
      setPlace(
        placeTip(button.getBoundingClientRect(), tip.getBoundingClientRect(), {
          width: window.innerWidth,
          height: window.innerHeight,
        }),
      );
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open]);
  return (
    <span
      className="pa-hp-help"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <button
        ref={buttonRef}
        type="button"
        className="pa-btn pa-btn-sm pa-btn-quiet pa-hp-help-button"
        aria-expanded={open}
        aria-describedby={open ? tipId : undefined}
        onClick={() => setPinned((now) => !now)}
        onBlur={() => setPinned(false)}
      >
        <span className="pa-hp-help-i" aria-hidden="true">
          i
        </span>
        How rating works
      </button>
      {open &&
        createPortal(
          <span
            ref={tipRef}
            id={tipId}
            role="tooltip"
            className="pa-hp-help-tip"
            style={
              place
                ? { top: place.top, left: place.left }
                : { top: 0, left: 0, visibility: "hidden" }
            }
          >
            A season is 2 months, and everyone starts it at 1,000. A win adds points and a loss
            takes them away; beating a higher-rated player is worth more (up to 32), a lower-rated
            one less. A draw changes nothing. You need 5 games in a season to be ranked.
          </span>,
          document.body,
        )}
    </span>
  );
}

function Form({ form }: { form: string }) {
  return (
    <span className="pa-hp-form" aria-label={`Last 5: ${formWords(form)}`}>
      {form.split("").map((mark, index) => (
        <span key={index} className={`pa-hp-form-${mark}`}>
          {mark}
        </span>
      ))}
    </span>
  );
}

function Board({
  rows,
  scope,
  onScope,
  qualifying,
  lobby,
  me,
  now,
}: {
  rows: HallRow[];
  scope: "season" | "all";
  onScope: (scope: "season" | "all") => void;
  qualifying: HallQualifying[];
  lobby: LobbyState;
  me: string | null;
  now: number;
}) {
  const headingId = useId();
  const wrap = useRef<HTMLDivElement>(null);
  useFiveRows(wrap, rows.length + qualifying.length);
  return (
    <section className="pa-panel pa-hp-board" aria-labelledby={headingId}>
      <div className="pa-panel-head">
        <h2 id={headingId} className="pa-panel-title">
          Leaderboard
        </h2>
        <span className="pa-panel-actions">
          <span className="pa-hp-seg" role="group" aria-label="Which games">
            <button
              type="button"
              className={`pa-btn pa-btn-sm ${scope === "season" ? "pa-btn-second" : "pa-btn-quiet"}`}
              aria-pressed={scope === "season"}
              onClick={() => onScope("season")}
            >
              This season
            </button>
            <button
              type="button"
              className={`pa-btn pa-btn-sm ${scope === "all" ? "pa-btn-second" : "pa-btn-quiet"}`}
              aria-pressed={scope === "all"}
              onClick={() => onScope("all")}
            >
              All time
            </button>
          </span>
          <RatingHelp />
        </span>
      </div>
      {rows.length === 0 && qualifying.length === 0 ? (
        <p className="pa-group-empty pa-hp-empty">
          Nobody is ranked yet: 5 finished games put a player on the board.
        </p>
      ) : (
        <div className="pa-hp-table-wrap" ref={wrap} data-testid="hall-board-rows">
          {/* Spec 0149 (5) -- no fixed widths: each column sizes to its content. */}
          <table className="pa-hp-table">
            <thead>
              <tr>
                <th scope="col" aria-label="Rank">
                  #
                </th>
                <th scope="col">Player</th>
                <th scope="col">Rating</th>
                <th scope="col" className="pa-hp-th-rec">
                  Won · Lost · Drawn
                </th>
                <th scope="col">Win %</th>
                <th scope="col">Last 5</th>
                <th scope="col">Badges</th>
                <th scope="col">Favorite deck</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr className="pa-hp-none">
                  <td colSpan={8} className="pa-hp-empty">
                    Nobody is ranked yet: 5 finished games put a player on the board.
                  </td>
                </tr>
              )}
              {rows.map((row) => (
                <RankedRow key={row.userId} row={row} lobby={lobby} me={me} />
              ))}
              {qualifying.length > 0 && (
                <tr className="pa-hp-qual-head">
                  <td colSpan={8}>
                    <h3 className="pa-group">
                      Playing Their Way In <span className="pa-group-n">5 games to be ranked</span>
                    </h3>
                  </td>
                </tr>
              )}
              {qualifying.map((q) => (
                <QualifyingRow key={q.userId} q={q} lobby={lobby} me={me} now={now} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** Spec 0149 (4) -- the leaderboard shows this many rows; the rest scroll inside it. */
export const BOARD_ROWS = 5;

/**
 * Spec 0149 (4) -- the leaderboard's list is as tall as its header and first
 * five rows, whatever their height (a row of badges may wrap); the rest
 * scroll inside it under the header, which stays put. Measured again when the
 * table changes size (the face loading, the other scope, a wider window).
 */
function useFiveRows(wrap: RefObject<HTMLDivElement | null>, rowCount: number) {
  useLayoutEffect(() => {
    const box = wrap.current;
    const table = box?.querySelector("table");
    if (!box || !table) return;
    const fit = () => {
      const rows = table.tBodies[0]?.rows;
      const last = rows && rows.length > BOARD_ROWS ? rows[BOARD_ROWS - 1] : null;
      if (!last) {
        if (box.style.maxHeight) box.style.maxHeight = "";
        return;
      }
      // From the box's top edge (its top padding included) to the fifth
      // row's foot, wherever the list is scrolled to.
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
  }, [wrap, rowCount]);
}

function PlayerCell({ lobby, userId }: { lobby: LobbyState; userId: string }) {
  return (
    <span className="pa-hp-player">
      <Avatar avatar={avatarOf(lobby, userId)} size={ICON} first />
      <b>{nameIn(lobby, userId)}</b>
    </span>
  );
}

function RankedRow({ row, lobby, me }: { row: HallRow; lobby: LobbyState; me: string | null }) {
  return (
    <tr className={`pa-hp-r${Math.min(row.rank, 4)}${row.userId === me ? " pa-hp-me" : ""}`}>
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
        <PlayerCell lobby={lobby} userId={row.userId} />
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
        <Form form={row.form} />
      </td>
      <td className="pa-hp-badge-cell">
        <BadgeChips badges={row.badges} />
      </td>
      <td>
        {row.deck && (
          <span className="pa-hp-deck">
            {/* The same size as the player's picture (owner 2026-10-28). */}
            <DeckIcon name={iconOf(row.deck)} size={ICON} />
            <span className="pa-name">{row.deck.name}</span>
          </span>
        )}
      </td>
    </tr>
  );
}

/** Spec 0134 — a player still playing their way in: progress, record, last five and last result. */
function QualifyingRow({
  q,
  lobby,
  me,
  now,
}: {
  q: HallQualifying;
  lobby: LobbyState;
  me: string | null;
  now: number;
}) {
  const name = (userId: string) => nameIn(lobby, userId);
  return (
    <tr className={`pa-hp-q${q.userId === me ? " pa-hp-me" : ""}`}>
      <td className="pa-hp-rank" />
      <td>
        <PlayerCell lobby={lobby} userId={q.userId} />
      </td>
      {/* As canvas 2 draws it: the progress across Rating and the record's
          column, the record under Win %. */}
      <td colSpan={2} className="pa-hp-progress">
        <span className="pa-hp-bar" aria-hidden="true">
          <i style={{ width: `${Math.min(1, q.games / 5) * 100}%` }} />
        </span>
        {q.games} of 5
      </td>
      <td className="pa-hp-rec">
        <b>{q.wins}</b> · <i>{q.losses ?? 0}</i> · {q.draws ?? 0}
      </td>
      <td>{q.form && <Form form={q.form} />}</td>
      <td colSpan={2} className="pa-hp-last">
        {q.last && lastGameText(q.last, name, (at) => agoText(at, now))}
      </td>
    </tr>
  );
}

/** Spec 0134/0135 — each record's mark, drawn from the page's symbols (no picture file). */
const RECORD_MARKS: Record<string, string> = {
  "fastest-win": "bolt",
  "win-streak": "flame",
  "longest-game": "glass",
  "deck-count": "cards",
  "most-games": "scroll",
  "season-wins": "star",
  "peak-rating": "crown",
  "biggest-upset": "target",
  "belt-reign": "shield",
  "belt-defences": "fist",
  "longest-time": "clock",
  // Spec 0136's records.
  "damage-game": "fist",
  "damage-turn": "burst",
  "highest-life": "heart",
  "closest-call": "brink",
  "life-gained": "fountain",
  "spells-turn": "sparkle",
  "biggest-army": "swarm",
};

function RecordCard({ record, lobby }: { record: HallRecord; lobby: LobbyState }) {
  const name = (userId: string) => nameIn(lobby, userId);
  const detail = recordDetail(record, name);
  const mark = RECORD_MARKS[record.key];
  return (
    <li className="pa-hp-rec-card">
      {mark && <Glyph name={mark} className="pa-hp-rec-mark" />}
      <span className="pa-hp-rec-label">{record.label}</span>
      <span className="pa-hp-rec-value">{recordValue(record)}</span>
      <span className="pa-hp-rec-holder">
        <Avatar avatar={avatarOf(lobby, record.userId)} size={ICON} first />
        <span className="pa-name">{name(record.userId)}</span>
      </span>
      {/* One line; a long deck name ends in "…", whole in the tooltip. */}
      {detail && (
        <small className="pa-hp-rec-detail" title={detail}>
          {detail}
        </small>
      )}
    </li>
  );
}

/** Spec 0141 — every record as a card (no "Show all"): the panel scrolls inside itself. */
function Records({ records, lobby }: { records: HallRecord[]; lobby: LobbyState }) {
  if (records.length === 0) {
    return (
      <ul className="pa-hp-list">
        <li className="pa-group-empty">No records yet.</li>
      </ul>
    );
  }
  return (
    <ul className="pa-hp-rec-cards">
      {records.map((record) => (
        <RecordCard key={record.key} record={record} lobby={lobby} />
      ))}
    </ul>
  );
}

/** Spec 0141 — a rivalry as a card: both faces and names, the score, the games, the last result. */
function RivalryCard({
  rivalry,
  lobby,
  name,
}: {
  rivalry: HallRivalry;
  lobby: LobbyState;
  name: (userId: string) => string;
}) {
  const games = rivalry.aWins + rivalry.bWins + rivalry.draws;
  const last = rivalryLast(rivalry, name);
  return (
    <li className="pa-hp-card pa-hp-rv">
      <span className="pa-hp-rv-side">
        <Avatar avatar={avatarOf(lobby, rivalry.a)} size={ICON} />
        <span className="pa-name">{name(rivalry.a)}</span>
      </span>
      <span className="pa-hp-rv-mid">
        <span className="pa-hp-rv-score" aria-label={winsTo(rivalry.aWins, rivalry.bWins)}>
          {rivalry.aWins}
          <span className="pa-hp-rv-dash"> to </span>
          {rivalry.bWins}
        </span>
        <span className="pa-hp-rv-games">{countWords(games, "game")}</span>
      </span>
      <span className="pa-hp-rv-side">
        <Avatar avatar={avatarOf(lobby, rivalry.b)} size={ICON} />
        <span className="pa-name">{name(rivalry.b)}</span>
      </span>
      {last && <span className="pa-hp-rv-last">{last}</span>}
    </li>
  );
}

/** Spec 0141 — a Latest result as a card: W or D, the winner's face, the line, turn, when, the Belt, the rating change. */
function LatestCard({
  item,
  lobby,
  name,
  idleDays,
  now,
}: {
  item: HallLatest;
  lobby: LobbyState;
  name: (userId: string) => string;
  idleDays: number;
  now: number;
}) {
  const { head, line } = latestCard(item, name, idleDays);
  const face = item.players[0];
  const mark = item.kind === "win" ? "W" : item.kind === "draw" ? "D" : null;
  return (
    <li className={`pa-hp-card pa-hp-lt pa-hp-lt-${item.kind}`}>
      <span
        className="pa-hp-lt-mark"
        aria-label={mark === "W" ? "Win" : mark === "D" ? "Draw" : "The Belt"}
      >
        {mark ?? <Glyph name="crown" />}
      </span>
      {face && <Avatar avatar={avatarOf(lobby, face)} size={ICON} />}
      <span className="pa-hp-lt-what">
        <b>{head}</b>
        <small>{[...line, agoText(item.at, now)].join(" · ")}</small>
      </span>
      {item.kind !== "belt" && (
        <span className={`pa-hp-lt-change${item.kind === "win" ? " pa-hp-up" : ""}`}>
          {item.kind === "win" && item.change ? `+${item.change}` : "±0"}
        </span>
      )}
    </li>
  );
}

/** Spec 0141 — a finished season as a card: its month (two since spec 0142), its games, and its three trophy holders. */
function PastCard({
  season,
  lobby,
  name,
}: {
  season: HallSeason;
  lobby: LobbyState;
  name: (userId: string) => string;
}) {
  const podium = season.places.filter((p) => p.place <= 3).sort((a, b) => a.place - b.place);
  return (
    <li className="pa-hp-card pa-hp-ps">
      <span className="pa-hp-ps-head">
        <span className="pa-name pa-hp-ps-month">{seasonName(season)}</span>
        {season.games !== undefined && (
          <span className="pa-hp-ps-games">{countWords(season.games, "game")}</span>
        )}
      </span>
      {podium.length === 0 ? (
        <span className="pa-hp-ps-none">Nobody was ranked</span>
      ) : (
        <span className="pa-hp-ps-places">
          {podium.map((p) => (
            <span
              key={p.place}
              className="pa-hp-ps-place"
              aria-label={`${PLACES[p.place - 1]!.label}: ${name(p.userId)}`}
            >
              <img
                className="pa-hp-ps-cup"
                src={PLACES[p.place - 1]!.trophy}
                alt=""
                width={30}
                height={30}
                loading="lazy"
                fetchPriority="low"
              />
              <Avatar avatar={avatarOf(lobby, p.userId)} size={ICON} />
              <span className="pa-name">{name(p.userId)}</span>
            </span>
          ))}
        </span>
      )}
    </li>
  );
}

function Side({
  hall,
  tab,
  onTab,
  lobby,
  me,
  now,
}: {
  hall: Hall;
  tab: Tab;
  onTab: (tab: Tab) => void;
  lobby: LobbyState;
  me: string | null;
  now: number;
}) {
  const name = (userId: string | null | undefined) => nameIn(lobby, userId);
  return (
    <section className="pa-panel pa-hp-side" aria-label="Records and rivalries">
      <div
        className="pa-hp-tabs"
        role="tablist"
        aria-label="Records and rivalries"
        onKeyDown={arrowKeys("across")}
      >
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
      <div className="pa-hp-tab-body" role="tabpanel" aria-label={tab} data-testid="hall-tab-body">
        {tab === "Records" && <Records records={hall.records} lobby={lobby} />}
        {tab === "Rivalries" &&
          (hall.rivalries.length === 0 ? (
            <ul className="pa-hp-list">
              <li className="pa-group-empty">No games yet.</li>
            </ul>
          ) : (
            <ul className="pa-hp-cards">
              {hall.rivalries.map((r) => (
                <RivalryCard key={`${r.a}-${r.b}`} rivalry={r} lobby={lobby} name={name} />
              ))}
            </ul>
          ))}
        {tab === "Latest" &&
          (hall.latest.length === 0 ? (
            <ul className="pa-hp-list">
              <li className="pa-group-empty">No games yet.</li>
            </ul>
          ) : (
            <ul className="pa-hp-cards">
              {hall.latest.map((item) => (
                <LatestCard
                  key={`${item.at}-${item.kind}`}
                  item={item}
                  lobby={lobby}
                  name={name}
                  idleDays={beltDays(hall)}
                  now={now}
                />
              ))}
            </ul>
          ))}
        {tab === "Past Seasons" &&
          (hall.past.length === 0 ? (
            <ul className="pa-hp-list">
              <li className="pa-group-empty">This is the first season.</li>
            </ul>
          ) : (
            <ul className="pa-hp-cards">
              {[...hall.past].reverse().map((season) => (
                <PastCard key={season.month} season={season} lobby={lobby} name={name} />
              ))}
            </ul>
          ))}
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

const FILTERS: { value: WallFilter; label: string }[] = [
  { value: "everyone", label: "Everyone's" },
  { value: "mine", label: "Mine" },
  { value: "todo", label: "Still to earn" },
];

/**
 * Spec 0135 pin 6, spec 0141 — the badge wall, below the first screen, in
 * four tier sections (Legendary, Epic, Rare, Common: a title and the count,
 * its line gone since spec 0145, then two rows of six): every badge as a medallion (bronze,
 * silver, violet, glowing gold, the tier also in words), every holder as a
 * face (hover one: when they earned it), and for one the viewer hasn't, how
 * close they are. The filters work within each section. A holder the Hall
 * names nowhere else (no picture in its `avatars`) is drawn with the default
 * face: never a picture the page would not otherwise fetch.
 */
function BadgeWall({ hall, lobby, me }: { hall: Hall; lobby: LobbyState; me: string | null }) {
  const headingId = useId();
  const [filter, setFilter] = useState<WallFilter>("everyone");
  const sections = wallSections(wallEntries(hall, me), filter);
  // Spec 0142 -- the day after the season's last month (a two-month season's second).
  const [year, month] = (hall.season.lastMonth ?? hall.season.month).split("-").map(Number);
  const seasonEnds = gameDate(Date.UTC(year!, month, 1), { utc: true });
  return (
    <section className="pa-panel pa-hp-wall" aria-labelledby={headingId}>
      <div className="pa-panel-head">
        <h2 id={headingId} className="pa-panel-title">
          Badges
        </h2>
        <span className="pa-panel-actions pa-hp-seg" role="group" aria-label="Which badges">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              className={`pa-btn pa-btn-sm ${filter === f.value ? "pa-btn-second" : "pa-btn-quiet"}`}
              aria-pressed={filter === f.value}
              onClick={() => setFilter(f.value)}
            >
              {f.label}
            </button>
          ))}
        </span>
      </div>
      {sections.length === 0 ? (
        <p className="pa-group-empty pa-hp-empty">
          {filter === "mine"
            ? "No badges yet: win a game for your first."
            : "You have every badge."}
        </p>
      ) : (
        <div className="pa-hp-tiers">
          {sections.map((section) => (
            <section
              key={section.tier}
              className={`pa-hp-tier-sec pa-tier-${section.tier}`}
              aria-labelledby={`${headingId}-${section.tier}`}
              data-tier={section.tier}
            >
              <div className="pa-hp-tier-head">
                <span className="pa-hp-tier-dot" aria-hidden="true" />
                <h3 id={`${headingId}-${section.tier}`} className="pa-hp-tier-name">
                  {TIER_WORDS[section.tier]}
                </h3>
                <span className="pa-hp-tier-count">{countWords(section.count, "badge")}</span>
              </div>
              <ul className="pa-hp-wall-grid">
                {section.entries.map((entry) => (
                  <WallBadge
                    key={entry.info.key}
                    entry={entry}
                    hall={hall}
                    lobby={lobby}
                    seasonLine={`This season ends ${seasonEnds}`}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}

const SEASON_BADGES = new Set(["season-champion", "podium", "wooden-spoon"]);

function WallBadge({
  entry,
  hall,
  lobby,
  seasonLine,
}: {
  entry: WallEntry;
  hall: Hall;
  lobby: LobbyState;
  seasonLine: string;
}) {
  const known = hall.avatars ?? {};
  const locked = !entry.mine;
  const progress = locked || entry.progress?.next ? entry.progress : null;
  const faces = entry.holders.length;
  return (
    <li
      className={`pa-hp-medal-card pa-tier-${entry.tier}${locked ? " pa-hp-locked" : ""}`}
      data-badge={entry.info.key}
    >
      <span className="pa-hp-medal">
        <Glyph name={entry.info.symbol} />
      </span>
      <span className="pa-name pa-hp-medal-name">{entry.name}</span>
      <span className="pa-hp-medal-how">{entry.info.how}</span>
      <span className="pa-hp-tier">{TIER_WORDS[entry.tier]}</span>
      {locked && <span className="pa-visually-hidden">Not earned yet.</span>}
      {/* Every holder, overlapped more as they grow so they always fit (--n). */}
      <span className="pa-hp-medal-by" style={{ "--n": Math.max(1, faces) } as CSSProperties}>
        {faces === 0 && <span className="pa-hp-medal-none">Nobody yet</span>}
        {entry.holders.map((holder) => {
          const words = earnedText(holder, nameIn(lobby, holder.userId));
          // Only a player the Hall names has their own picture here.
          const avatar = holder.userId in known ? avatarOf(lobby, holder.userId) : null;
          return (
            <span key={holder.userId} className="pa-hp-face" tabIndex={0} aria-label={words}>
              <Avatar avatar={avatar} size={ICON} />
              <span className="pa-hp-face-tip" role="tooltip">
                {words}
              </span>
            </span>
          );
        })}
      </span>
      {progress && progress.need > 0 && progress.have > 0 && (
        <span className="pa-hp-medal-prog">
          <span className="pa-hp-bar" aria-hidden="true">
            <i style={{ width: `${Math.min(1, progress.have / progress.need) * 100}%` }} />
          </span>
          {progressText(progress)}
        </span>
      )}
      {locked && !progress && SEASON_BADGES.has(entry.info.key) && (
        <span className="pa-hp-medal-prog">{seasonLine}</span>
      )}
    </li>
  );
}
