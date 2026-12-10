// Spec 0045 (owner 2026-10-31, report 3) -- the cards a player was shown.
//
// Goblin Ringleader reveals the top four: today that was a line of text
// that faded ("Looking at your library: …"). Now the cards themselves,
// face up, in a tray along the bottom -- "Goblin Ringleader revealed:" --
// each marked where it went once the effect has finished ("→ hand",
// "→ bottom"). It stays until closed (since spec 0104 the worker no longer
// clears it at the next turn). Only what Forge revealed, to whom it revealed
// it: the worker fills this from the reveal Forge makes to each player.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { ReportMark, SnapshotCard, SnapshotReveal } from "../match";
import { COLUMN_W, FOLD_MS, layoutOf, reportsOf, saidWithoutWho } from "./reports";
import { lightOff, lightOn } from "./reportLight";
import type { Geometry } from "./layout";
import { BigCard } from "./QuestionWindows";
import { ManaText, symbolUrl } from "./ManaCost";
import { PeekFoot, usePeek } from "./GameWindow";
import { DungeonPicture } from "./playerMarks";
import { PICTURE_XS, type PictureSize } from "../pictureSizes";
import { COLOUR } from "./colours";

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
    // Spec 0075 -- bounced into a library that was then shuffled (Chaos Warp).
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
    // Spec 0124 -- an ante card taken out of the deck before the game.
    case "out":
      return "→ out of the game";
    default:
      return null;
  }
}

/**
 * Spec 0071, item 1 -- how far above the resting hand's top a report's
 * bottom edge stays: clear of the cards, so the hand (and the eye on a card
 * just seen) is never under it.
 */
export const REPORT_HAND_GAP = 10;

/**
 * Spec 0071, item 1 -- the report's distance from the board's bottom: its
 * bottom edge above the top of your resting hand (layout's handTop, the
 * highest point of the fan), at every board size.
 */
export function reportBottom(geometry: Geometry): number {
  return geometry.height - geometry.handTop + REPORT_HAND_GAP;
}

const COLOUR_WORDS = {
  white: ["W", "White"],
  blue: ["U", "Blue"],
  black: ["B", "Black"],
  red: ["R", "Red"],
  green: ["G", "Green"],
} as const;

/**
 * Spec 0075 -- a picture that is not a card, the size of the cards beside
 * it: the colour chosen (its mana symbol), a coin flipped (won: bright gold
 * with a tick; lost: dull bronze with a cross).
 */
export function ReportMarkPicture({ mark }: { mark: ReportMark }) {
  // Spec 0086 (8) -- a dungeon completed: its map.
  if (mark.kind === "dungeon") {
    return (
      <span
        className="gs-reveal-mark gs-reveal-mark-dungeon"
        role="img"
        aria-label={`${mark.dungeon}, completed`}
      >
        <DungeonPicture />
      </span>
    );
  }
  if (mark.kind === "color") {
    const [symbol, word] = COLOUR_WORDS[mark.color];
    const url = symbolUrl(symbol);
    return (
      <span
        className={`gs-reveal-mark gs-reveal-mark-color gs-reveal-mark-${mark.color}`}
        role="img"
        aria-label={`${word}, the color chosen`}
      >
        {url ? <img src={url} alt="" draggable={false} /> : <b>{symbol}</b>}
      </span>
    );
  }
  const won = mark.won;
  return (
    <span
      className={`gs-reveal-mark gs-reveal-mark-coin${won ? " gs-reveal-mark-won" : " gs-reveal-mark-lost"}`}
      role="img"
      aria-label={won ? "A coin flip, won" : "A coin flip, lost"}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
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
 * Spec 0124 (owner Q3 "Report window") -- the game's own medallion, for a
 * report no player made (the ante cards taken out): the game's shield, gold
 * on the medallion's ground, the canvas's ("a4-a5", Option A).
 */
export function GameMedallion({ size = 44 }: { size?: number }) {
  return (
    <span
      className="gs-reveal-face gs-reveal-game"
      data-medallion="game"
      aria-hidden="true"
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

/**
 * Who a report is by, as its line says it. Spec 0172 (Phase 12 Standard 3,
 * Decision 30): WHO · CARD once, "RUDELEFT · SHOCK" (capitals by the
 * style), and the sentence under it does not say them again; the game's own
 * (spec 0124): "Your deck · Contract from Below", under its shield.
 */
export function reportWho(
  report: SnapshotReveal,
  who: { name: string; face: ReactNode } | null,
  size = 44,
): { line: string; face: ReactNode } {
  if (report.byWords)
    return {
      line: `${report.byWords} · ${report.source ?? ""}`,
      face: <GameMedallion size={size} />,
    };
  const name = who?.name ?? "Your opponent";
  return { line: report.source ? `${name} · ${report.source}` : name, face: who?.face };
}

/** Spec 0075 -- the words under a picture that is not a card. */
function markWords(mark: ReportMark): [string, string] {
  if (mark.kind === "color") return [COLOUR_WORDS[mark.color][1], "Chosen"];
  if (mark.kind === "dungeon") return [mark.dungeon, "Completed"];
  return ["Coin flip", mark.won ? "Won" : "Lost"];
}

/**
 * Spec 0088 (Q3 C) -- an older report folded into one line at the top of the
 * window: its player's medallion, "WHO, with CARD", the sentence, a small picture
 * of its first card. A click opens it in full.
 */
function ReportRow({
  report,
  who,
  artUrl,
  onOpen,
  onCloseOne,
  n,
}: {
  report: SnapshotReveal;
  who: { name: string; face: ReactNode } | null;
  artUrl: (art: string) => string;
  onOpen: () => void;
  /** Spec 0172 (Decision 30) -- its ×: this report alone closes. */
  onCloseOne: () => void;
  /** Spec 0103, item 2 -- its place in the window, 1 the oldest (the stack's order badge). */
  n: number;
}) {
  const first = report.cards[0];
  const pic = first && !(first.faceDown && !first.known) ? (first.crop ?? first.art) : null;
  const by = reportWho(report, who, 32);
  return (
    // Not a list item: the scripted games read a question's choices as
    // list items' buttons, and a row is no choice. Spec 0109, item 13: a
    // row no longer lights the table; a click opens it.
    <div className="gs-report-row" data-report={report.key}>
      <button
        type="button"
        className="gs-report-row-open"
        onClick={onOpen}
        aria-label={`Open: ${by.line}. ${report.said ?? ""}`}
      >
        <b className="gs-report-n" aria-hidden="true">
          {n}
        </b>
        <span className="gs-report-row-face" aria-hidden="true">
          {by.face}
        </span>
        <span className="gs-report-row-words">
          <span className="gs-reveal-by">{by.line}</span>
          <span className="gs-report-row-said">
            {saidWithoutWho(report.said, report.byWords ? null : who?.name, report.source)}
          </span>
        </span>
        {first && (
          <span
            className={`gs-report-row-pic${pic ? "" : " gs-report-row-back"}`}
            aria-hidden="true"
            style={pic ? { backgroundImage: `url(${artUrl(pic)})` } : undefined}
          />
        )}
      </button>
      <CloseOne label={by.line} onClose={onCloseOne} />
    </div>
  );
}

/** Spec 0172 (Decision 30) -- a report's own ×: that report alone closes (CLOSE closes them all). */
function CloseOne({ label, onClose }: { label: string; onClose: () => void }) {
  return (
    <button
      type="button"
      className="gs-report-x"
      aria-label={`Close this report: ${label}`}
      title="Close this report"
      onClick={onClose}
    >
      ×
    </button>
  );
}

/**
 * Spec 0103, item 3 (Q3 A) -- a report's replay: which report it is for, and
 * whether it is offered now (only while the table is unchanged since it,
 * Decided 5) or playing.
 */
export interface ReportReplay {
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
  onCloseOne = null,
  onEarlier = null,
  who,
  whoOf,
  drainMs = null,
  replay = null,
  viewerSeat = 0,
}: {
  /** Spec 0103, items 1-2 -- whose side "viewer" is (which pile tile a card went to). */
  viewerSeat?: number;
  /** Spec 0103, item 3 -- the newest report's replay, or null. */
  replay?: ReportReplay | null;
  /**
   * Spec 0102, item 1 (round 2 Q6 B) -- the window holds the table (Karn's
   * restart) this long at most: a thin bar along its foot drains over it.
   */
  drainMs?: number | null;
  /** Phase 9 Amendment 12 -- a report's acting player: their picture and name. */
  who?: { name: string; face: ReactNode } | null;
  /** Spec 0088 (Q3 C) -- any report's acting player, by seat (the rows' smaller medallions). */
  whoOf?: (seat: number | null, size?: PictureSize) => { name: string; face: ReactNode } | null;
  reveal: SnapshotReveal;
  geometry: Geometry;
  /** Spec 0172 -- no longer moves the column (it is docked at the top left); kept for callers. */
  atTop?: boolean;
  artUrl: (art: string) => string;
  /** CLOSE: every report in the column closes. */
  onClose: () => void;
  /** Spec 0172 (Decision 30) -- a report's ×: that one alone; null when the column has one report. */
  onCloseOne?: ((report: SnapshotReveal) => void) | null;
  /** Spec 0172 -- the "N earlier · in the play log" link: opens the play log. */
  onEarlier?: (() => void) | null;
}) {
  // Amendment 18 -- Space or Peek fades this window too.
  const peek = usePeek(true);
  // Spec 0088 (Q3 C) -- the older reports gathered with this one fold into
  // rows; the newest shows in full, unless a row was opened. A newer report
  // coming in shows in full again.
  const [opened, setOpened] = useState<{ at: string; key: string | null }>({ at: "", key: null });
  const { full } = layoutOf(reveal, opened.at === reveal.key ? opened.key : null);
  // Spec 0103, items 1-2, as spec 0109 item 13 (owner 2026-11-20, canvas
  // "13" option A) left it -- the window points at the table only on a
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
  // Spec 0172 (canvas 9 v3, Q1) -- the newest at the top of the column, the older folded under it.
  const column = [...all].reverse();
  const order = new Map(all.map((r, i) => [r.key, i + 1]));
  /** The picture clicked: its report and its card, while the table is dimmed to it. */
  const [lit, setLit] = useState<{ report: string; card: string } | null>(null);
  // Spec 0172 (Decision 30) -- the picture pointed at, big beside the column (the reading card).
  const [reading, setReading] = useState<SnapshotCard | null>(null);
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
  const readCard = reading ? (full.cards.find((c) => c.id === reading.id) ?? null) : null;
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
          { opacity: 0, transform: "translateY(-12px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: FOLD_MS, easing: "cubic-bezier(0, 0, 0.2, 1)" },
      );
    const row = rowsRef.current?.querySelector<HTMLElement>(`[data-report="${was}"]`);
    if (row && typeof row.animate === "function")
      row.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: FOLD_MS,
        easing: "cubic-bezier(0, 0, 0.2, 1)",
      });
  }, [full.key]);
  const scale = geometry.height / 1080;
  const earlier = reveal.earlier ?? 0;
  const closeOne = all.length > 1 && onCloseOne ? onCloseOne : null;
  return (
    <div
      ref={trayRef}
      className={`gs-reveal gs-report-column${peek ? " gs-win-peek" : ""}`}
      role="region"
      aria-label={full.said ?? full.title.replace(/:$/, "")}
      data-by={full.by || undefined}
      data-gathered={all.length - 1 || undefined}
      style={{
        // Spec 0172 (Decision 30) -- docked at the top left of the
        // battlefield, beside the GAME CHAT tab (the chat opens over it).
        left: COLUMN_LEFT,
        top: geometry.play.y + COLUMN_TOP * scale,
        width: Math.min(COLUMN_W * Math.max(scale, 0.75), geometry.play.w * 0.4),
      }}
    >
      <div ref={rowsRef} className="gs-report-rows" role="group" aria-label="Reports">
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
              onRead={setReading}
              onCloseOne={closeOne ? () => closeOne(r) : null}
            />
          ) : (
            <ReportRow
              key={r.key}
              report={r}
              who={whoOf?.(r.by ?? null, PICTURE_XS) ?? null}
              artUrl={artUrl}
              onOpen={() => setOpened({ at: reveal.key, key: r === reveal ? null : r.key })}
              onCloseOne={() => (closeOne ? closeOne(r) : onClose())}
              n={order.get(r.key) ?? 0}
            />
          ),
        )}
      </div>
      {earlier > 0 && (
        // Spec 0172 (Decision 30) -- the older ones are in the play log.
        <button
          type="button"
          className="gs-report-earlier"
          onClick={() => onEarlier?.()}
          disabled={!onEarlier}
        >
          {earlier} earlier · in the play log
        </button>
      )}
      {/* Spec 0057, item 2 -- Peek on the left, Close (all) on the right. */}
      <PeekFoot
        className="gs-reveal-foot"
        after={
          replay?.offered ? (
            // Spec 0103, item 3 -- the foot names the key.
            <span className="gs-reveal-replay-key">
              {". Press "}
              <kbd className="gs-key">R</kbd> to replay
            </span>
          ) : null
        }
      >
        <button type="button" className="gs-win-btn gs-reveal-close" onClick={onClose}>
          Close
        </button>
      </PeekFoot>
      {drainMs !== null && (
        <span
          className="gs-reveal-drain"
          aria-hidden="true"
          style={{ animationDuration: `${drainMs}ms` }}
        />
      )}
      {readCard && (
        // Spec 0172 (Decision 30) -- the card pointed at, big beside the
        // column, as the hand's reading card; a face-down card stays
        // face-down (BigCard draws its back). Gone when the pointer leaves.
        <div className="gs-report-read" aria-hidden="true" data-reading={readCard.id}>
          <BigCard card={readCard} artUrl={artUrl} />
        </div>
      )}
    </div>
  );
}

/** Spec 0172 -- the column's left edge: clear of the GAME CHAT tab (32 wide) at the screen's left. */
export const COLUMN_LEFT = 44;
/** Spec 0172 -- the column's top, below the battlefield's top edge, at 1080. */
export const COLUMN_TOP = 12;

/** One report in full: who, the sentence, the cards as pictures, then Peek and Close. */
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
  onCloseOne,
}: {
  /** Spec 0172 (Decision 30) -- a picture pointed at (its reading card), or null when the pointer left. */
  onRead: (card: SnapshotCard | null) => void;
  /** Spec 0172 -- this report's ×, or null when it is the only one (CLOSE does it). */
  onCloseOne: (() => void) | null;
  /** Spec 0103, item 2 -- its order number in a gathered window; null alone. */
  n: number | null;
  /** Spec 0109, item 13 -- the picture the table is dimmed to now, or null. */
  litCard: string | null;
  /** Spec 0109, item 13 -- a picture clicked (or Enter / Space on it). */
  onPick: (card: SnapshotCard) => void;
  replay: ReportReplay | null;
  report: SnapshotReveal;
  who: { name: string; face: ReactNode } | null;
  artUrl: (art: string) => string;
  bodyRef: { current: HTMLDivElement | null };
}) {
  return (
    <div className="gs-report-full" ref={bodyRef} data-report={reveal.key}>
      {/* Spec 0109, item 13 -- the top part points at nothing. */}
      <div className="gs-reveal-head">
        {n !== null && (
          <b className="gs-report-n gs-report-n-big" aria-hidden="true">
            {n}
          </b>
        )}
        {reveal.said ? (
          // Amendment 12 -- who did it, with which card, and the whole action.
          <div className="gs-reveal-who">
            {replay && (replay.offered || replay.playing) ? (
              // Spec 0103, item 3 (Q3 A) -- the medallion replays the move: a
              // replay sign on pointing; its ring fills as it plays.
              <button
                type="button"
                className={`gs-reveal-replay${replay.playing ? " gs-reveal-replaying" : ""}`}
                aria-label="Replay"
                title="Replay"
                data-replay-offered={replay.offered ? "true" : undefined}
                onClick={() => {
                  if (replay.offered) replay.onReplay();
                }}
              >
                {who?.face}
                <svg className="gs-reveal-ring" viewBox="0 0 56 56" aria-hidden="true">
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
                <span className="gs-reveal-replay-sign" aria-hidden="true">
                  <svg viewBox="0 0 20 20" width="13" height="13">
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
              {onCloseOne && <CloseOne label={reportWho(reveal, who).line} onClose={onCloseOne} />}
              <h2 className="gs-reveal-title gs-reveal-said">
                {saidWithoutWho(reveal.said, reveal.byWords ? null : who?.name, reveal.source)}
              </h2>
              {/* Spec 0057, item 7 -- why: a reveal paid as a cost. */}
              {reveal.why && (
                <p className="gs-reveal-why">
                  <ManaText text={reveal.why} />
                </p>
              )}
            </div>
          </div>
        ) : (
          <h2 className="gs-reveal-title">{reveal.title}</h2>
        )}
      </div>
      <ul className="gs-reveal-cards">
        {reveal.cards.map((card) => (
          <li
            key={card.id}
            className="gs-reveal-card"
            data-revealed-id={card.id}
            data-to={card.to ?? undefined}
            // Spec 0109, item 13 -- a click (Enter or Space) dims the table
            // to this card; again, the table comes back. Not a button: the
            // scripted games read list items' buttons as a question's choices.
            data-lit={litCard === card.id ? "true" : undefined}
            tabIndex={0}
            aria-pressed={litCard === card.id}
            aria-label={`Show ${card.faceDown && !card.known ? "the face-down card" : card.name} on the battlefield`}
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
            <BigCard card={card} artUrl={artUrl} small />
            <span className="gs-reveal-name">
              {card.faceDown && !card.known ? "Face-down card" : card.name}
            </span>
            {/* Spec 0079 -- a fizzle's card that left: where it is now ("in Bob's hand"). */}
            {(card.toSaid ?? wentWords(card.to)) && (
              <span className="gs-reveal-to">{card.toSaid ?? wentWords(card.to)}</span>
            )}
          </li>
        ))}
        {/* Spec 0075 -- the colour chosen, the coin flipped: pictures too. */}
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

/** Spec 0109, item 13 -- a click inside one of these is not a click on the table. */
const WINDOWS = ".gs-reveal, .gs-win, [role='dialog'], [role='menu']";

function reducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : true;
}
