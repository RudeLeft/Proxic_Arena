// The turn bar: whose turn it is, the steps, and the ones skipped.

import { PopOut } from "./PopOut";
import { memo, useEffect, useRef, useState } from "react";
import { DayMedallion } from "../card/DayMedallion";
import { useFit } from "../../ui/FitName";
import { noteAttrs } from "../sigils/ControlNote";
import { capitalNumber } from "../../base/words";
import type { Snapshot } from "../../match/board";
import { usePeople } from "../board/people";
import { sameProps } from "../board/sameProps";
import { paced } from "../motion/motion";
import { cardOf } from "../windows/windowParts";
import { PlateNote, usePointing } from "./PlateRows";
import { PLATE_LEFT } from "./plate";
import { Rolling } from "../motion/turnStart";
import { pictureUrl } from "../../cards/closeUp";
import { combatPart, STEPS } from "./stops";
import { T } from "../look/lookValues";

/** What the turn's sweep reads from the board (turnBecameYours). */
export function turnOf(board: Snapshot) {
  return {
    spectator: board.spectator === true,
    gameEpoch: board.gameEpoch,
    turn: board.turn,
    activeSeat: board.activeSeat,
    seat: board.seat,
  };
}

// --- the turn bar ------------------------------------------------------------------

/** How long the bar takes to fill to a new step, however far. */
const SWEEP_MS = paced(T[450]);
/** How long the bar dims at a new turn before it starts again. */
const HANDOFF_MS = paced(T[220]);

/** What the turn bar reads from the board. */
interface LadderBoard {
  phase: string;
  turn: number;
  gameEpoch: number;
  activeSeat: number;
  spectator: boolean;
  /** A spectator's names whose turn it is. */
  activeName: string | null;
  /** More than 2 play: "the opponent" would not say who. */
  many?: boolean;
  dayTime: Snapshot["dayTime"];
  /** The steps skipped this turn, by their label, with what the note shows. */
  skipped: readonly SkippedRow[];
  /** Combat phases still waiting this turn. */
  extraCombats: number;
}

/** The owner's choice: a step skipped this turn, on the turn bar. */
interface SkippedRow {
  label: string;
  /** The cards that did it, when the game named them, with their pictures. */
  cards: { name: string; art: string | null | undefined }[];
}

/**
 * The board's skipped steps as the bar's pieces: each step's
 * label (Forge's phase names fold into the eight, as STEPS says) and, when the
 * game named them, the cards that did it. Never a step the board did not send.
 */
export function skippedRows(board: Snapshot): SkippedRow[] {
  const rows: SkippedRow[] = [];
  for (const s of board.skipped ?? []) {
    const label = STEPS.find((step) => step.phases.includes(s.step))?.label;
    if (!label) continue;
    let row = rows.find((r) => r.label === label);
    if (!row) rows.push((row = { label, cards: [] }));
    if (s.from && !row.cards.some((c) => c.name === s.from))
      row.cards.push({ name: s.from, art: cardOf(board, s.card)?.art });
  }
  return rows;
}

export function ladderOf(board: Snapshot): LadderBoard {
  return {
    phase: board.phase,
    turn: board.turn,
    gameEpoch: board.gameEpoch,
    activeSeat: board.activeSeat,
    spectator: board.spectator === true,
    activeName: board.players.find((p) => p.seat === board.activeSeat)?.name ?? null,
    many: board.players.length > 2,
    dayTime: board.dayTime,
    skipped: skippedRows(board),
    extraCombats: board.extraCombats ?? 0,
  };
}

/**
 * The owner's choice: the turn, between the plates: whose it is, day or night
 * and the turn's number; a bar of eight pieces, one a step, filled as far as
 * the game is; the step in large words with combat's part, or the step that
 * comes next; and one line below for the combats still waiting this turn, "Game
 * 2" and who is watching.
 */
function TurnBarView({
  board,
  mySeat,
  watching = 0,
  watchers = [],
}: {
  board: LadderBoard;
  mySeat: number;
  /** How many people are watching this game. */
  watching?: number;
  /** Who, by name: pointing at the count lists them. */
  watchers?: readonly string[];
}) {
  const turnOf = usePeople()?.[board.activeSeat];
  const target = STEPS.findIndex((step) => step.phases.includes(board.phase));
  // The watching list is a pop-out (PopOut.tsx) placed from the
  // turn's rectangle, opened by pointing at (or focusing) the pill.
  const [watchingOpen, setWatchingOpen] = useState(false);
  const pill = useRef<HTMLSpanElement | null>(null);
  // Steps nobody stops at went by in one jump, and the
  // game felt fast-forwarded. The bar fills over every step passed, one
  // piece after another. It only shows; the game is never held
  // for it. `from`: where this sweep started; `still`: placed, not swept.
  const [shown, setShown] = useState({ index: target, from: target, still: true, dim: false });
  const was = useRef({ turn: board.turn, index: target, epoch: board.gameEpoch });
  // A hand-off under way: the step it sweeps to when it is done. A new
  // turn comes as several boards in quick succession (Untap, then Main 1),
  // and the later ones only move where the hand-off ends.
  const handoff = useRef<{ target: number; timers: number[] } | null>(null);
  useEffect(() => () => handoff.current?.timers.forEach((t) => window.clearTimeout(t)), []);
  useEffect(() => {
    const before = was.current;
    was.current = { turn: board.turn, index: target, epoch: board.gameEpoch };
    if (target < 0) return;
    if (handoff.current && board.turn >= before.turn) {
      handoff.current.target = target;
      return;
    }
    if (board.turn === before.turn && target >= before.index) {
      setShown((s) => ({ index: target, from: s.index, still: false, dim: false }));
      return;
    }
    if (board.turn > before.turn) {
      setShown((s) => ({ ...s, dim: true }));
      const run = { target, timers: [] as number[] };
      handoff.current = run;
      run.timers.push(
        window.setTimeout(
          () => setShown({ index: 0, from: 0, still: true, dim: false }),
          HANDOFF_MS,
        ),
        window.setTimeout(
          () => {
            handoff.current = null;
            setShown({ index: run.target, from: 0, still: false, dim: false });
          },
          HANDOFF_MS + paced(T[40]),
        ),
      );
      return;
    }
    // Back up the same turn: an extra combat after the
    // second main phase (Relentless Assault). The bar empties back to Combat.
    if (board.turn === before.turn && board.gameEpoch === before.epoch && target < before.index) {
      setShown((s) => ({ index: target, from: s.index, still: false, dim: false }));
      return;
    }
    // An earlier turn (a restart): placed.
    handoff.current?.timers.forEach((t) => window.clearTimeout(t));
    handoff.current = null;
    setShown({ index: target, from: target, still: true, dim: false });
  }, [board.turn, board.gameEpoch, target]);
  // Before turn 1 no step is on, also when a card restarted the game (Karn) mid-turn.
  const now = board.turn === 0 ? -1 : shown.index;
  const mine = board.activeSeat === mySeat;
  // "Your turn" and "Opponent's turn", not a name --
  // except to a spectator, whose turn it is nobody's, and in a game of 3 or 4.
  // "Your opponent's turn" did not fit
  // the head's line at 1920x1080 and was cut to "YOUR OPPONENT'S T" with no
  // sign; the approved words are back (the owner's choice).
  const whose =
    board.spectator || (!mine && board.many)
      ? board.activeName
        ? `${board.activeName}'s turn`
        : "Their turn"
      : mine
        ? "Your turn"
        : "Opponent's turn";
  const whoseRef = useRef<HTMLSpanElement>(null);
  // A spectator's "Longest Name's turn" is read whole beside the medal and the number.
  useFit(whoseRef, whose);
  const part = combatPart(board.phase);
  const { pointed, on } = usePointing();
  const skipped = pointed && board.skipped.find((r) => r.label === pointed.key);
  // The step that comes next: never one a card skips this turn.
  const next = STEPS.slice(now + 1).find(
    (step) => now >= 0 && !board.skipped.some((r) => r.label === step.label),
  );
  // The passed pieces fill in order.
  const delayOf = (i: number) =>
    !shown.still && i > shown.from && i <= now && now > shown.from
      ? `${Math.round(((i - shown.from) / (now - shown.from)) * SWEEP_MS * 0.8)}ms`
      : undefined;
  return (
    <div className={`gs-ladder${shown.dim ? " gs-ladder-dim" : ""}`}>
      <div className="gs-ladder-head">
        {board.turn > 0 && (
          <span
            ref={whoseRef}
            className={`gs-whose${mine ? " gs-whose-mine" : ""}${!mine && turnOf ? ` gs-player-word ${turnOf.look}` : ""}`}
          >
            {/* The words roll over with the number. */}
            <Rolling value={whose} />
          </span>
        )}
        {/* The sun or moon: turns over as day becomes night
            (or back), and stays as the mark of which it is. */}
        {board.dayTime && board.turn > 0 && <DayMedallion night={board.dayTime === "night"} />}
        {/* Before the first turn there is no turn 0, and it
            is nobody's turn yet. */}
        {board.turn === 0 ? (
          <span className="gs-whose">Before the game</span>
        ) : (
          <span className="gs-turn" data-turn={board.turn}>
            Turn <Rolling className="gs-turn-value" value={String(board.turn)} />
          </span>
        )}
      </div>
      {/* data-step: the step the game is IN; the bar may still be filling towards it. */}
      <ol
        className={`gs-steps${shown.still ? " gs-steps-still" : ""}`}
        data-step={STEPS[target]?.label}
      >
        {STEPS.map((step, i) => {
          const skip = board.skipped.find((r) => r.label === step.label);
          return (
            <li
              key={step.label}
              className={`gs-step${i === now ? " gs-step-now" : i < now ? " gs-step-past" : ""}${skip ? " gs-step-skipped" : ""}`}
              style={{ transitionDelay: delayOf(i) }}
              // The owner's choice: a step a card skipped this turn: which card, on pointing.
              {...on(step.label)}
            />
          );
        })}
      </ol>
      {pointed && skipped && (
        <PlateNote
          anchor={pointed.el}
          of="skipped"
          name={`${skipped.label} skipped`}
          lines={
            skipped.cards.length > 1
              ? ["These cards skipped it:"]
              : skipped.cards.length > 0
                ? ["This card skipped it:"]
                : []
          }
          tile={skipped.cards.map(
            ({ name, art }) =>
              art && <img key={name} className="gs-note-card" src={pictureUrl(art)} alt="" />,
          )}
        >
          {skipped.cards.map(({ name }) => (
            <b key={name} className="gs-note-name">
              {name}
            </b>
          ))}
        </PlateNote>
      )}
      <p className="gs-step-line">
        {board.turn === 0 ? (
          <span className="gs-step-next gs-step-before">Choosing opening hands</span>
        ) : (
          <b className="gs-step-word">{STEPS[now]?.label}</b>
        )}
        {part && now === target ? (
          <span className="gs-step-part">{part}</span>
        ) : (
          next && <span className="gs-step-next">then {next.label}</span>
        )}
      </p>
      <p className="gs-ladder-foot">
        {board.extraCombats > 0 && (
          <b className="gs-more-combats">
            {board.extraCombats === 1
              ? "Extra combat next"
              : `${board.extraCombats} extra combats next`}
          </b>
        )}
        {/* After a restart, say which game this is, or "turn 1"
            reads as the game having gone backwards. */}
        {board.gameEpoch > 1 && (
          <span
            className="gs-game"
            {...noteAttrs(
              `Game ${board.gameEpoch}`,
              "The game was restarted. Turn 1 is this game's first turn.",
            )}
            data-game={board.gameEpoch}
          >
            Game {board.gameEpoch}
          </span>
        )}
        {/* Players see how many are watching (a spectator does not see "You are
            watching"; the chip says it); pointing at it lists who. */}
        {!board.spectator && watching > 0 && (
          <span
            ref={pill}
            className="gs-watching"
            tabIndex={0}
            onMouseEnter={() => setWatchingOpen(true)}
            onMouseLeave={() => setWatchingOpen(false)}
            onFocus={() => setWatchingOpen(true)}
            onBlur={() => setWatchingOpen(false)}
          >
            {`${capitalNumber(watching)} watching`}
          </span>
        )}
      </p>
      {/* Who, beside the column over the table's edge. */}
      {!board.spectator && watching > 0 && watchers.length > 0 && watchingOpen && (
        <PopOut
          anchor={(pill.current?.offsetParent as HTMLElement | null) ?? pill.current}
          corner="top-right"
          dx={-(PLATE_LEFT + 14)}
          dy={0}
        >
          <div className="gs-watching-list" data-testid="watching-list">
            <span className="gs-status-pointer gs-watching-pointer" />
            <p className="gs-watching-head">Watching</p>
            <ul>
              {watchers.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </div>
        </PopOut>
      )}
    </div>
  );
}

/** The turn bar, drawn again only on a step, a turn or a watcher. */
export const TurnBar = memo(TurnBarView, sameProps);
