// The owner's choice: the cards a player was shown.
//
// Goblin Ringleader reveals the top four: the cards themselves,
// face up, in a tray -- "Goblin Ringleader revealed:" --
// each marked where it went once the effect has finished ("→ hand",
// "→ bottom"). It stays until closed (the worker does not
// clear it at the next turn). Only what Forge revealed, to whom it revealed
// it: the worker fills this from the reveal Forge makes to each player.

import { landBottom, landTop } from "../board/geometry";
import { screenZoom, UI_BASE_HEIGHT } from "../board/uiScale";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { ReportMark, SnapshotCard, SnapshotReveal } from "../../match/board";
import { COLUMN_W, FOLD_MS, layoutOf, reportsOf, saidWithoutWho } from "../board/reports";
import { lightOff, lightOn } from "./reportLight";
import type { Geometry } from "../board/layoutTypes";
import { BigCard } from "./windowParts";
import { ManaText, symbolUrl } from "../card/ManaCost";
import { PeekFoot, WindowButton, WindowShell } from "./GameWindow";
import { useTellsReportPlace } from "./reportPlace";
import { DungeonPicture } from "../plate/playerMarks";
import { PICTURE_XS, type PictureSize } from "../../ui/pictureSizes";
import { COLOUR } from "../look/colours";
import { noteAttrs } from "../sigils/ControlNote";
import { EASE, SPACE } from "../look/lookValues";
import { andList, capital, colourLetter, eachOnce } from "../../base/words";
import { reducedMotion } from "../motion/reducedMotion";
import { Titled } from "./Titled";

/** Where a revealed card went, as the tray says it. */
export function wentWords(to: string | null | undefined): string | null {
  switch (to) {
    case "hand":
      return "→ hand";
    case "bottom":
      return "→ bottom of library";
    case "top":
      return "→ top of library";
    case "library":
      return "→ library";
    // Bounced into a library that was then shuffled (Chaos Warp).
    case "shuffled":
      return "→ shuffled into library";
    case "graveyard":
      return "→ graveyard";
    case "battlefield":
      return "→ battlefield";
    case "exile":
      return "→ exile";
    case "stack":
      return "→ stack";
    // An ante card taken out of the deck before the game.
    case "out":
      return "→ out of the game";
    default:
      return null;
  }
}

/**
 * A picture that is not a card, the size of the cards beside
 * it: the colour chosen (its mana symbol), a coin flipped (won: bright gold
 * with a tick; lost: dull bronze with a cross).
 */
export function ReportMarkPicture({ mark }: { mark: ReportMark }) {
  // A dungeon completed: its map.
  if (mark.kind === "dungeon") {
    return (
      <span className="gs-reveal-mark gs-reveal-mark-dungeon">
        <DungeonPicture />
      </span>
    );
  }
  if (mark.kind === "color") {
    const symbol = colourLetter(mark.color) ?? "C";
    const url = symbolUrl(symbol);
    return (
      <span className={`gs-reveal-mark gs-reveal-mark-color gs-reveal-mark-${mark.color}`}>
        {url ? <img src={url} alt="" draggable={false} /> : <b>{symbol}</b>}
      </span>
    );
  }
  const won = mark.won;
  return (
    <span
      className={`gs-reveal-mark gs-reveal-mark-coin${won ? " gs-reveal-mark-won" : " gs-reveal-mark-lost"}`}
    >
      <svg viewBox="0 0 100 100">
        <defs>
          <radialGradient id={won ? "gs-coin-won" : "gs-coin-lost"} cx="38%" cy="32%" r="75%">
            <stop offset="0" stopColor={won ? COLOUR.gold94 : COLOUR.orange77} />
            <stop offset="0.55" stopColor={won ? COLOUR.gold75b : COLOUR.sand53} />
            <stop offset="1" stopColor={won ? COLOUR.gold49 : COLOUR.sand30} />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="46" fill={`url(#${won ? "gs-coin-won" : "gs-coin-lost"})`} />
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="none"
          stroke={won ? COLOUR.gold38 : COLOUR.sand21}
          strokeWidth="3"
        />
        <circle
          cx="50"
          cy="50"
          r="37"
          fill="none"
          stroke={won ? COLOUR.gold91 : COLOUR.sand69}
          strokeWidth="2"
          strokeDasharray="3 4"
          opacity="0.8"
        />
        {won ? (
          <path
            d="M31 52 L45 66 L71 37"
            fill="none"
            stroke={COLOUR.gold28}
            strokeWidth="9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <path
            d="M35 35 L65 65 M65 35 L35 65"
            fill="none"
            stroke={COLOUR.orange13}
            strokeWidth="9"
            strokeLinecap="round"
          />
        )}
      </svg>
    </span>
  );
}

/**
 * The game's own medallion, for a
 * report no player made (the ante cards taken out): the game's shield, gold
 * on the medallion's ground, the canvas's ("a4-a5", Option A).
 */
function GameMedallion({ size = 44 }: { size?: number }) {
  return (
    <span
      className="gs-reveal-face gs-reveal-game"
      data-medallion="game"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 24 24" width={size * 0.53} height={size * 0.53}>
        <path
          d="M12 3l7 3v6c0 4-3 7-7 9c-4-2-7-5-7-9V6z"
          fill="none"
          stroke={COLOUR.goldLine}
          strokeWidth="2"
        />
      </svg>
    </span>
  );
}

/** Who did it; [look] their colour, in a game of 3 or 4. */
interface ReportPlayer {
  name: string;
  face: ReactNode;
  look?: string | undefined;
}

/**
 * Who a report is by, as its line says it. The owner's choice: WHO · CARD
 * once, "RUDELEFT · SHOCK" (capitals by the
 * style), and the sentence under it does not say them again; the game's own:
 * "Your deck · Contract from Below", under its shield.
 */
function reportWho(
  report: SnapshotReveal,
  who: ReportPlayer | null,
  size = 44,
): { line: ReactNode; face: ReactNode } {
  if (report.byWords)
    return {
      line: `${report.byWords} · ${report.source ?? ""}`,
      face: <GameMedallion size={size} />,
    };
  const name = who?.name ?? "Your opponent";
  return {
    line: (
      <>
        {who?.look ? <span className={`gs-player-word ${who.look}`}>{name}</span> : name}
        {report.source && <ManaText text={` · ${report.source}`} />}
      </>
    ),
    face: who?.face,
  };
}

/** The words under a picture that is not a card. */
function markWords(mark: ReportMark): [string, string] {
  if (mark.kind === "color") return [capital(mark.color), "Chosen"];
  if (mark.kind === "dungeon") return [mark.dungeon, "Completed"];
  return ["Coin flip", mark.won ? "Won" : "Lost"];
}

/**
 * An older report folded into one line at the top of the
 * window: its player's medallion, "WHO, with CARD", the sentence. A click
 * opens it in full. The owner's choice: no small picture at its right,
 * and no × (CLOSE closes the column).
 */
function ReportRow({
  report,
  who,
  onOpen,
  n,
}: {
  report: SnapshotReveal;
  who: ReportPlayer | null;
  onOpen: () => void;
  /** Its place in the window, 1 the oldest (the stack's order badge). */
  n: number;
}) {
  const by = reportWho(report, who, 32);
  return (
    // Not a list item: the scripted games read a question's choices as
    // list items' buttons, and a row is no choice. A
    // row no longer lights the table; a click opens it.
    <div className="gs-report-row" data-report={report.key}>
      <button type="button" className="gs-report-row-open" onClick={onOpen}>
        <b className="gs-report-n">{n}</b>
        <span className="gs-report-row-face">{by.face}</span>
        <span className="gs-report-row-words">
          <span className="gs-reveal-by">{by.line}</span>
          <span className="gs-report-row-said">
            {/* "your {R} is back": mana in a report's words is drawn as symbols. */}
            <ManaText
              text={saidWithoutWho(report.said, report.byWords ? null : who?.name, report.source)}
            />
          </span>
        </span>
      </button>
    </div>
  );
}

/**
 * A report's replay: which report it is for, and
 * whether it is offered now (only while the table is unchanged since it)
 * or playing.
 */
interface ReportReplay {
  key: string;
  offered: boolean;
  playing: boolean;
  onReplay: () => void;
}

/** The medallion's ring (the canvas's: r 26 in a 56 box). */
export const REPLAY_RING_C = 2 * Math.PI * 26;

export function RevealTray({
  reveal,
  geometry,
  artUrl,
  onClose,
  onEarlier = null,
  who,
  whoOf,
  drainMs = null,
  replay = null,
  viewerSeat = 0,
}: {
  /** Whose side "viewer" is (which pile tile a card went to). */
  viewerSeat?: number;
  /** The newest report's replay, or null. */
  replay?: ReportReplay | null;
  /**
   * The window holds the table (Karn's
   * restart) this long at most: a thin bar along its foot drains over it.
   */
  drainMs?: number | null;
  /** A report's acting player: their picture and name. */
  who?: ReportPlayer | null;
  /** Any report's acting player, by seat (the rows' smaller medallions). */
  whoOf?: (seat: number | null, size?: PictureSize) => ReportPlayer | null;
  reveal: SnapshotReveal;
  geometry: Geometry;
  artUrl: (art: string) => string;
  /** CLOSE: every report in the column closes (the only way; no × per report). */
  onClose: () => void;
  /** The footer's "… in the play log" link ("Earlier: Ponder and Opt"): opens the play log. */
  onEarlier?: (() => void) | null;
}) {
  // The older reports gathered with this one fold into
  // rows; the newest shows in full, unless a row was opened. A newer report
  // coming in shows in full again.
  const [opened, setOpened] = useState<{ at: string; key: string | null }>({ at: "", key: null });
  const { full } = layoutOf(reveal, opened.at === reveal.key ? opened.key : null);
  // The owner's choice: the window points at the table only on a
  // click: a click on a picture dims the table to that card (where it lies
  // now); a second click on it, a click on the table outside any window, or
  // closing the window brings the table back; a click on another picture
  // moves the dim.
  const trayRef = useRef<HTMLDivElement>(null);
  // The game screen, kept: a window going is unmounted after its ref is gone.
  const screenEl = useRef<HTMLElement | null>(null);
  const screenOf = () => {
    screenEl.current = trayRef.current?.closest<HTMLElement>(".gs-screen") ?? screenEl.current;
    return screenEl.current;
  };
  const all = reportsOf(reveal);
  // The newest at the top of the column, the older folded under it.
  const column = [...all].reverse();
  const order = new Map(all.map((r, i) => [r.key, i + 1]));
  /** The picture clicked: its report and its card, while the table is dimmed to it. */
  const [lit, setLit] = useState<{ report: string; card: string } | null>(null);
  // The owner's choice: the picture pointed at, big beside the column (the reading card).
  // Kept with its column: a newer report moves every picture from under the pointer.
  const [reading, setReading] = useState<{ column: string; id: string } | null>(null);
  const point = (key: string, card: SnapshotCard | null) => {
    // Dimmed only when something could be kept bright (lightOn's count).
    if (card && lightOn(screenOf(), [card], viewerSeat) > 0) {
      setLit({ report: key, card: card.id });
    } else {
      lightOff(screenOf());
      setLit(null);
    }
  };
  const pick = (key: string, card: SnapshotCard) =>
    point(key, lit?.report === key && lit.card === card.id ? null : card);
  // The clicked card, while this window still shows it (a newer report can
  // replace the one it was in).
  const litCard = lit
    ? (all.find((r) => r.key === lit.report)?.cards.find((c) => c.id === lit.card) ?? null)
    : null;
  // The card pointed at, while this window still shows it.
  const readCard =
    reading?.column === reveal.key ? (full.cards.find((c) => c.id === reading.id) ?? null) : null;
  // Kept across redraws: a board redrawn under the dim (a new snapshot) may
  // rewrite a card's classes, so the dim is laid again after each render;
  // when the card is no longer anywhere to light, the table comes back.
  useLayoutEffect(() => {
    screenOf();
    if (!lit) return;
    if (!litCard || lightOn(screenOf(), [litCard], viewerSeat) === 0) lightOff(screenOf());
  });
  // A click on the table, outside any window, while dimmed: the table back.
  useEffect(() => {
    if (!lit) return undefined;
    const screen = screenOf();
    if (!screen) return undefined;
    const away = (event: MouseEvent) => {
      const at = event.target;
      if (at instanceof Element && at.closest(WINDOWS)) return;
      lightOff(screen);
      setLit(null);
    };
    screen.addEventListener("click", away);
    return () => screen.removeEventListener("click", away);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one listener while dimmed
  }, [lit !== null]);
  // The table back as it was when the window goes.
  useEffect(() => () => lightOff(screenOf()), []);
  const fullWho = full === reveal ? (who ?? null) : (whoOf?.(full.by ?? null) ?? null);
  // A report folding into its row, and the newest coming in above it
  // (the canvas's 0.3 s): once per new report, never on a redraw.
  const rowsRef = useRef<HTMLDivElement>(null);
  const fullRef = useRef<HTMLDivElement>(null);
  const shownFull = useRef<string | null>(null);
  useLayoutEffect(() => {
    const was = shownFull.current;
    shownFull.current = full.key;
    if (was === null || was === full.key || reducedMotion()) return;
    const body = fullRef.current;
    if (body && typeof body.animate === "function")
      body.animate(
        [
          { opacity: 0, transform: `translateY(${SPACE.n12}px)` },
          { opacity: 1, transform: "none" },
        ],
        { duration: FOLD_MS, easing: EASE.decelerate },
      );
    const row = rowsRef.current?.querySelector<HTMLElement>(`[data-report="${was}"]`);
    if (row && typeof row.animate === "function")
      row.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: FOLD_MS,
        easing: EASE.decelerate,
      });
  }, [full.key]);
  // Too much for the column: it ends under a whole row, never through one; the rest scrolls.
  useLayoutEffect(() => {
    const rows = rowsRef.current;
    if (!rows) return;
    rows.style.maxHeight = "";
    const end = wholeRows(rows);
    if (end !== null) rows.style.maxHeight = `${end}px`;
  });
  useTellsReportPlace(trayRef);
  const scale = geometry.height / UI_BASE_HEIGHT;
  const earlier = reveal.earlierCards ?? [];
  return (
    // Space or Peek fades this window too. Not a dialog: the
    // column waits beside the game while you play on, so Tab stays the table's.
    <WindowShell
      frame="reports"
      region
      holds="none"
      data={{ "data-by": full.by || undefined, "data-gathered": all.length - 1 || undefined }}
      rootRef={trayRef}
      style={{
        // The owner's choice: at the left edge, between the two land rows
        // (the chat opens over it): it covers neither player's lands.
        left: COLUMN_LEFT,
        top: landBottom(geometry) + COLUMN_GAP * scale,
        maxHeight: landTop(geometry) - landBottom(geometry) - 2 * COLUMN_GAP * scale,
        width: Math.min(COLUMN_W * Math.max(scale, 0.75), geometry.play.w * 0.4),
      }}
    >
      {/* The owner's choice: 3 pulses for each new report; drawn anew by its key. */}
      <i key={reveal.key} className="gs-report-pulse" />
      <div ref={rowsRef} className="gs-report-rows">
        {column.map((r) =>
          r === full ? (
            <ReportBody
              key={r.key}
              report={r}
              who={fullWho}
              artUrl={artUrl}
              bodyRef={fullRef}
              replay={replay && replay.key === r.key ? replay : null}
              n={all.length > 1 ? (order.get(r.key) ?? null) : null}
              litCard={litCard && lit?.report === r.key ? lit.card : null}
              onPick={(card) => pick(r.key, card)}
              onRead={(card) => setReading(card && { column: reveal.key, id: card.id })}
            />
          ) : (
            <ReportRow
              key={r.key}
              report={r}
              who={whoOf?.(r.by ?? null, PICTURE_XS) ?? null}
              onOpen={() => setOpened({ at: reveal.key, key: r === reveal ? null : r.key })}
              n={order.get(r.key) ?? 0}
            />
          ),
        )}
      </div>
      {earlier.length > 0 && (
        // The owner's choice: the older ones named; they are in the play log.
        <button
          type="button"
          className="gs-report-earlier"
          onClick={() => onEarlier?.()}
          disabled={!onEarlier}
        >
          Earlier: {andList(eachOnce(earlier))}, in the play log
        </button>
      )}
      {/* Peek on the left, Close (all) on the right. */}
      <PeekFoot
        className="gs-reveal-foot"
        after={
          replay?.offered ? (
            // The foot names the key.
            <span className="gs-reveal-replay-key">
              {". Press "}
              <kbd className="gs-key">R</kbd> to replay
            </span>
          ) : null
        }
      >
        <WindowButton className="gs-reveal-close" onClick={onClose}>
          Close
        </WindowButton>
      </PeekFoot>
      {drainMs !== null && (
        <span className="gs-reveal-drain" style={{ animationDuration: `${drainMs}ms` }} />
      )}
      {readCard && (
        // The owner's choice: the card pointed at, big beside the
        // column, as the hand's reading card; a face-down card stays
        // face-down (BigCard draws its back). Gone when the pointer leaves.
        <div className="gs-report-read" data-reading={readCard.id}>
          <BigCard card={readCard} artUrl={artUrl} named />
        </div>
      )}
    </WindowShell>
  );
}

/** Where the last row wholly in view of [rows] ends; null when all of them are. */
function wholeRows(rows: HTMLElement): number | null {
  if (rows.scrollHeight <= rows.clientHeight + 1) return null;
  const top = rows.getBoundingClientRect().top - rows.scrollTop * screenZoom(rows);
  const ends = [...rows.querySelectorAll(".gs-reveal-card, .gs-report-row")]
    .map((el) => (el.getBoundingClientRect().bottom - top) / screenZoom(rows))
    .filter((end) => end <= rows.clientHeight + 1);
  return ends.length > 0 ? Math.ceil(Math.max(...ends)) : null;
}

/** The column's left edge, at 1080. */
export const COLUMN_LEFT = 44;
/** The column's top, below the battlefield's top edge, at 1080. */
const COLUMN_GAP = 12;

/** One report in full: who, the sentence, the cards as pictures. */
function ReportBody({
  report: reveal,
  who,
  artUrl,
  bodyRef,
  replay,
  n,
  litCard,
  onPick,
  onRead,
}: {
  /** The owner's choice: a picture pointed at (its reading card), or null when the pointer left. */
  onRead: (card: SnapshotCard | null) => void;
  /** Its order number in a gathered window; null alone. */
  n: number | null;
  /** The picture the table is dimmed to now, or null. */
  litCard: string | null;
  /** A picture clicked (or Enter / Space on it). */
  onPick: (card: SnapshotCard) => void;
  replay: ReportReplay | null;
  report: SnapshotReveal;
  who: ReportPlayer | null;
  artUrl: (art: string) => string;
  bodyRef: { current: HTMLDivElement | null };
}) {
  return (
    <div className="gs-report-full" ref={bodyRef} data-report={reveal.key}>
      {/* The top part points at nothing. */}
      <div className="gs-reveal-head">
        {n !== null && <b className="gs-report-n gs-report-n-big">{n}</b>}
        {reveal.said ? (
          // Who did it, with which card, and the whole action.
          <div className="gs-reveal-who">
            {replay && (replay.offered || replay.playing) ? (
              // The medallion replays the move: a
              // replay sign on pointing; its ring fills as it plays.
              <button
                type="button"
                className={`gs-reveal-replay${replay.playing ? " gs-reveal-replaying" : ""}`}
                {...noteAttrs("Replay", "Play this move again on the battlefield.")}
                data-replay-offered={replay.offered ? "true" : undefined}
                onClick={() => {
                  if (replay.offered) replay.onReplay();
                }}
              >
                {who?.face}
                <svg className="gs-reveal-ring" viewBox="0 0 56 56">
                  <circle cx="28" cy="28" r="26" stroke={COLOUR.moss3} strokeWidth="5" />
                  <circle
                    className="gs-reveal-ring-pg"
                    cx="28"
                    cy="28"
                    r="26"
                    stroke={COLOUR.gold88c}
                    strokeWidth="3"
                    transform="rotate(-90 28 28)"
                    style={{
                      strokeDasharray: REPLAY_RING_C,
                      strokeDashoffset: REPLAY_RING_C,
                    }}
                  />
                </svg>
                <span className="gs-reveal-replay-sign">
                  <svg viewBox="0 0 20 20" width="16" height="16">
                    <path
                      d="M15.5 10a5.5 5.5 0 1 1-1.8-4.1"
                      fill="none"
                      stroke={COLOUR.gold86}
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M14.6 2.6 L14.2 6.4 L10.5 5.9"
                      fill="none"
                      stroke={COLOUR.gold86}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
              </button>
            ) : (
              reportWho(reveal, who).face
            )}
            <div>
              <span className="gs-reveal-by">{reportWho(reveal, who).line}</span>
              <h2 className="gs-reveal-title gs-reveal-said">
                <ManaText
                  text={saidWithoutWho(
                    reveal.said,
                    reveal.byWords ? null : who?.name,
                    reveal.source,
                  )}
                />
              </h2>
              {/* Why: a reveal paid as a cost. */}
              {reveal.why && (
                <p className="gs-reveal-why">
                  <ManaText text={reveal.why} />
                </p>
              )}
            </div>
          </div>
        ) : (
          <h2 className="gs-reveal-title">
            <Titled>{reveal.title}</Titled>
          </h2>
        )}
      </div>
      <ul className="gs-reveal-cards">
        {reveal.cards.map((card) => (
          <li
            key={card.id}
            className="gs-reveal-card"
            data-revealed-id={card.id}
            data-to={card.to ?? undefined}
            // A click (Enter or Space) dims the table
            // to this card; again, the table comes back. Not a button: the
            // scripted games read list items' buttons as a question's choices.
            data-lit={litCard === card.id ? "true" : undefined}
            tabIndex={0}
            onClick={() => onPick(card)}
            onPointerEnter={() => onRead(card)}
            onPointerLeave={() => onRead(null)}
            onFocus={() => onRead(card)}
            onBlur={() => onRead(null)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              // Space here is the picture's, not Peek's (usePeek skips a handled key).
              event.preventDefault();
              onPick(card);
            }}
          >
            <BigCard card={card} artUrl={artUrl} small named />
            <span className="gs-reveal-name">
              {card.faceDown && !card.known ? "Face-down card" : card.name}
            </span>
            {/* A fizzle's card that left: where it is now ("in Bob's hand"). */}
            {(card.toSaid ?? wentWords(card.to)) && (
              <span className="gs-reveal-to">{card.toSaid ?? wentWords(card.to)}</span>
            )}
          </li>
        ))}
        {/* The colour chosen, the coin flipped: pictures too. */}
        {(reveal.marks ?? []).map((mark, i) => (
          <li key={`mark:${i}`} className="gs-reveal-card" data-mark={mark.kind}>
            <ReportMarkPicture mark={mark} />
            <span className="gs-reveal-name">{markWords(mark)[0]}</span>
            <span className="gs-reveal-to">{markWords(mark)[1]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A click inside one of these is not a click on the table. */
const WINDOWS = ".gs-reveal, .gs-win, [data-window]";
