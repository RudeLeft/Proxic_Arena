// A turn
// starting, about forty times a game, so quick and never in the way:
//
//   - every turn, the new active player's plate lights up: a light runs
//     along its top edge (0.45 s), the shield glows (0.25-0.75 s), and the
//     turn number and the "whose turn" words roll over (0.3 s; the owner's
//     exception to rising numbers: a "+1" every turn would be noise);
//   - only when the turn becomes YOURS, a soft band of light also sweeps
//     across the table toward you (0.55 s);
//   - an extra turn (Time Warp) lights the same plate again; its report
//     window comes from the game (the worker's EXTRA_TURN report).
//
// Each is a Web Animation, so a click hurries it; with reduce motion
// nothing runs, rolls or sweeps -- the edge, the number and the words simply
// change.

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { Snapshot } from "../../match/board";
import type { Geometry } from "../board/layoutTypes";
import { useHurry } from "../plate/playerMarks";
import { reducedMotion } from "./reducedMotion";
import { paced } from "./motion";
import { COLOUR, tint } from "../look/colours";
import { DROP, EASE, SPACE, T } from "../look/lookValues";
import { Face, usePeople } from "../board/people";
import { PICTURE_M } from "../../ui/pictureSizes";

/** The light along the plate's top edge (the canvas: 0.45 s). */
export const PLATE_RUN_MS = paced(T[450]);
/** The shield's glow: from 0.25 s, for 0.5 s. */
export const SHIELD_GLOW_AT = paced(T[250]);
export const SHIELD_GLOW_MS = paced(T[500]);
/** The turn number and the words rolling over. */
export const ROLL_MS = paced(T[300]);
/** The band across the table, toward you. */
export const SWEEP_MS = paced(T[550]);

/** What says a turn began: the game, its turn and whose it is. */
type TurnOf = Pick<Snapshot, "gameEpoch" | "turn" | "activeSeat">;

/** A turn began for [seat] on [now] (not the first board seen, not another game's). */
export function turnBeganFor(was: TurnOf | null, now: TurnOf, seat: number): boolean {
  if (!was || was.gameEpoch !== now.gameEpoch || now.turn <= was.turn) return false;
  return now.activeSeat === seat;
}

/** What says the turn became yours. */
type YoursOf = Pick<Snapshot, "spectator" | "gameEpoch" | "turn" | "activeSeat" | "seat">;

/** The turn became YOURS: it was not your turn before (an extra turn of yours does not sweep again). */
export function turnBecameYours(was: YoursOf | null, now: YoursOf): boolean {
  if (now.spectator || !was || was.gameEpoch !== now.gameEpoch || now.turn <= was.turn)
    return false;
  return now.activeSeat === now.seat && was.activeSeat !== now.seat;
}

export function runFrames(width: number): Keyframe[] {
  return [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    offset: t,
    transform: `translateX(${(t * width).toFixed(1)}px) scaleX(${(1 + 0.85 * Math.sin(Math.PI * t)).toFixed(3)})`,
    opacity: t === 0 || t === 1 ? 0 : Math.min(1, Math.sin(Math.PI * t) * 1.6),
  }));
}

const SHIELD_FRAMES: Keyframe[] = [
  { offset: 0, filter: `drop-shadow(0 0 0 ${tint(COLOUR.gold81b, 0)})` },
  { offset: 0.5, filter: DROP.shieldGlow },
  { offset: 1, filter: `drop-shadow(0 0 0 ${tint(COLOUR.gold81b, 0)})` },
];

/** Lights [plate]'s top edge and glows [shield] when a turn begins for [seat]. */
export function usePlateLight(
  board: TurnOf,
  seat: number,
  run: RefObject<HTMLElement | null>,
  shield: RefObject<HTMLElement | null>,
): void {
  const was = useRef<TurnOf | null>(null);
  const [lit, setLit] = useState(0);
  useLayoutEffect(() => {
    const before = was.current;
    was.current = board;
    if (!turnBeganFor(before, board, seat) || reducedMotion()) return;
    const el = run.current;
    if (!el || typeof el.animate !== "function") return;
    const width = el.parentElement?.offsetWidth || 216;
    el.animate(runFrames(width), { duration: PLATE_RUN_MS, easing: "linear" });
    shield.current?.animate?.(SHIELD_FRAMES, {
      duration: SHIELD_GLOW_MS,
      delay: SHIELD_GLOW_AT,
      easing: "ease-in-out",
    });
    setLit((n) => n + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per board
  }, [board]);
  useHurry(run, lit > 0);
}

/** Words or a number that roll over when they change: the old out the top, the new in from below. */
export function Rolling({ value, className }: { value: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [old, setOld] = useState<{ text: string; key: number } | null>(null);
  const last = useRef(value);
  useLayoutEffect(() => {
    const before = last.current;
    last.current = value;
    if (before === value || reducedMotion()) {
      setOld(null);
      return;
    }
    setOld({ text: before, key: performance.now() });
  }, [value]);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!old || !root) return;
    const out = root.querySelector<HTMLElement>(".gs-turnword-old");
    const now = root.querySelector<HTMLElement>(".gs-turnword-new");
    if (typeof now?.animate !== "function") return;
    out?.animate(
      [
        { transform: "translateY(0)", opacity: 1 },
        { transform: "translateY(-100%)", opacity: 0 },
      ],
      { duration: ROLL_MS, easing: EASE.cubicOut, fill: "forwards" },
    );
    const roll = now.animate(
      [
        { transform: "translateY(100%)", opacity: 0 },
        { transform: "translateY(0)", opacity: 1 },
      ],
      { duration: ROLL_MS, easing: EASE.cubicOut },
    );
    const done = () => setOld((o) => (o?.key === old.key ? null : o));
    roll.onfinish = done;
    roll.oncancel = done;
  }, [old]);
  useHurry(ref, old !== null);
  return (
    <span ref={ref} className="gs-turnword" data-rolling={old ? "true" : undefined}>
      {old && <span className="gs-turnword-old">{old.text}</span>}
      {/* Keyed: a word kept as it rolls can keep the last turn's inherited colour (Chromium). */}
      <span key={value} className={`gs-turnword-new${className ? ` ${className}` : ""}`}>
        {value}
      </span>
    </span>
  );
}

/**
 * The band of light across the table toward you, when the turn becomes
 * yours (owner C). Put in the board's overlay; nothing to click.
 */
export function TurnSweep({ board, geometry }: { board: YoursOf; geometry: Geometry }) {
  const ref = useRef<HTMLDivElement>(null);
  const was = useRef<YoursOf | null>(null);
  const [sweeping, setSweeping] = useState(0);
  useLayoutEffect(() => {
    const before = was.current;
    was.current = board;
    if (!turnBecameYours(before, board) || reducedMotion()) return;
    setSweeping((n) => n + 1);
  }, [board]);
  const play = geometry.play;
  useLayoutEffect(() => {
    const el = ref.current;
    if (sweeping === 0 || !el || typeof el.animate !== "function") return;
    const band = Math.max(80, play.h * 0.13);
    const from = play.y - band / 2;
    const to = play.y + play.h - band / 2;
    const sweep = el.animate(
      [0, 0.25, 0.5, 0.75, 1].map((t) => {
        const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        return {
          offset: t,
          transform: `translateY(${(from + (to - from) * e).toFixed(1)}px)`,
          opacity: t === 0 || t === 1 ? 0 : Math.min(1, Math.sin(Math.PI * t) * 1.4),
        };
      }),
      { duration: SWEEP_MS, easing: "linear", fill: "both" },
    );
    const done = () => setSweeping(0);
    sweep.onfinish = done;
    sweep.oncancel = done;
  }, [sweeping, play.y, play.h]);
  useHurry(ref, sweeping > 0);
  if (sweeping === 0) return null;
  return (
    <div
      ref={ref}
      className="gs-turn-sweep"
      data-sweep={sweeping}
      style={{ left: play.x, width: play.w, height: Math.max(80, play.h * 0.13) }}
    />
  );
}

/** How long the start's banner stands; a click hurries it. */
export const START_BANNER_MS = T[1800]; // not paced: read

function kept(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * The seat that won the roll: the one asked who starts. Kept for the tab, so a
 * page refreshed before the first turn still knows. Asked to keep a hand without
 * having been asked who starts: the other player won it. Null when this page
 * never saw it (a spectator's).
 */
export function useWonRoll(
  matchId: string,
  mine: number | null,
  other: number | null,
  asked: string | null,
): number | null {
  const key = `proxic:roll:${matchId}`;
  const known = kept(key);
  const seat =
    known !== null
      ? Number(known)
      : asked === "chooseStartingPlayer"
        ? mine
        : asked === "mulliganKeepHand"
          ? other
          : null;
  useEffect(() => {
    if (seat === null) return;
    try {
      sessionStorage.setItem(key, String(seat));
    } catch {
      // No storage (a private window): known until the page is refreshed.
    }
  }, [key, seat]);
  return seat;
}

/** What the start of a game says: who goes first, and who won the roll when this page knows it. */
export interface StartWords {
  first: string;
  roll: string | null;
}

/**
 * The first turn begins on [now]: its words, or null. A page opened later says
 * nothing. `wonRoll`: the seat asked who starts, null when this page never saw it.
 */
export function startWords(
  was: Pick<Snapshot, "gameEpoch" | "turn"> | null,
  now: Snapshot,
  wonRoll: number | null,
): StartWords | null {
  if (!was || was.gameEpoch !== now.gameEpoch || was.turn !== 0 || now.turn !== 1) return null;
  const who = (seat: number) =>
    !now.spectator && seat === now.seat
      ? "You"
      : (now.players.find((p) => p.seat === seat)?.name ?? null);
  const first = who(now.activeSeat);
  if (!first) return null;
  // A game a card started again (Karn) has no roll.
  const roll = wonRoll === null || now.gameEpoch !== 1 ? null : who(wonRoll);
  return {
    first: `${first} ${first === "You" ? "Go" : "Goes"} First`,
    roll: roll && `${roll} Won the Roll`,
  };
}

/**
 * The owner's choice: as the first turn begins, a band across the table says who
 * goes first. Nothing to click, and nothing waits for it.
 */
export function StartBanner({ board, wonRoll }: { board: Snapshot; wonRoll: number | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const was = useRef<Snapshot | null>(null);
  const [words, setWords] = useState<StartWords | null>(null);
  useLayoutEffect(() => {
    const said = startWords(was.current, board, wonRoll);
    was.current = board;
    if (said) setWords(said);
  }, [board, wonRoll]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!words || !el) return undefined;
    if (typeof el.animate !== "function") return undefined;
    const still = reducedMotion();
    const show = el.animate(
      [
        { opacity: 0, transform: still ? "none" : "scaleY(0.4)" },
        { offset: 0.12, opacity: 1, transform: "none" },
        { offset: 0.85, opacity: 1, transform: "none" },
        { opacity: 0, transform: "none" },
      ],
      { duration: START_BANNER_MS, easing: EASE.cubicOut, fill: "both" },
    );
    const done = () => setWords(null);
    show.onfinish = done;
    show.oncancel = done;
    return () => {
      show.onfinish = null;
      show.oncancel = null;
    };
  }, [words]);
  useHurry(ref, words !== null);
  if (!words) return null;
  return (
    <div ref={ref} className="gs-start">
      {words.roll && <span className="gs-start-roll">{words.roll}</span>}
      <span className="gs-start-first">{words.first}</span>
    </div>
  );
}

/** How long the banner of a turn stands; a click hurries it. */
export const TURN_BANNER_MS = T[1500]; // not paced: read

/**
 * In a game of 3 or 4 (the owner's choice): as each turn begins, whose it is crosses the
 * table with their face, in their colour. The first turn has the start's own banner.
 */
export function TurnBanner({ board }: { board: YoursOf }) {
  const people = usePeople();
  const ref = useRef<HTMLDivElement>(null);
  const was = useRef<YoursOf | null>(null);
  const [turn, setTurn] = useState<{ n: number; seat: number } | null>(null);
  useLayoutEffect(() => {
    const before = was.current;
    was.current = board;
    if (board.turn > 1 && turnBeganFor(before, board, board.activeSeat))
      setTurn({ n: board.turn, seat: board.activeSeat });
  }, [board]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!turn || !el || typeof el.animate !== "function") return undefined;
    const aside = reducedMotion() ? 0 : SPACE.n40;
    const show = el.animate(
      [
        { opacity: 0, transform: `translateX(${aside}px)` },
        { offset: 0.15, opacity: 1, transform: "none" },
        { offset: 0.8, opacity: 1, transform: "none" },
        { opacity: 0, transform: `translateX(${-aside}px)` },
      ],
      { duration: TURN_BANNER_MS, easing: EASE.cubicOut, fill: "both" },
    );
    show.onfinish = () => setTurn(null);
    return () => {
      show.onfinish = null;
      show.cancel();
    };
  }, [turn]);
  useHurry(ref, turn !== null);
  const who = people?.[turn?.seat ?? -1];
  if (!turn || !who) return null;
  const yours = !board.spectator && turn.seat === board.seat;
  return (
    <div ref={ref} key={turn.n} className={`gs-turn-banner ${who.look}`} data-turn-of={turn.seat}>
      <Face avatar={who.avatar} art={who.art} size={PICTURE_M} />
      <span>{yours ? "Your Turn" : `${who.name}'s Turn`}</span>
    </div>
  );
}
