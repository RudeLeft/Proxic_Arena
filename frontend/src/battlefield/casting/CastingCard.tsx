// The spell being cast, in the middle of the table — spec 0042 (owner
// 2026-10-30, look C · Embers).
//
// Clicked in hand, a card used to vanish until it was paid for: a player
// who forgot its cost had to cancel and look again. Now it floats out of
// the hand to the middle, large, swaying, sparks in its own colour
// drifting up around it, its cost under it lighting up as it is paid; the
// questions about it sit beside it. Paid, it flies to where it lands (the
// stack, or the battlefield); cancelled, back to the hand. Both players
// see it: casting is public from its first step (CR 601.2a), and the
// snapshot names only what this viewer may know.
//
// Spec 0044 (owner 2026-10-31) -- the opponent sees its back while it is
// paid for (spec 0097: no caption under it); committed, it flips to the face,
// holds, and flies to the stack.
//
// Spec 0068 (owner 2026-11-09, A · Stay centred, see-through) -- it never
// moves: the middle of the SCREEN, full size, for every spell and every
// question. It no longer slides aside (owner 2026-11-01, item 4), docks
// beside the stack (spec 0044) or keeps its last spot (spec 0057, item 1).
// Instead, when the pointer (or the keyboard's focus) is on something to
// click for the question that the card covers, the card fades almost
// away; clicks always went through it (pointer-events: none).
//
// Spec 0110 (owner 2026-11-20, A · at its stack place through targeting and
// paying) -- the place is no longer the middle: it is the stack's next slot
// at the same big size (stepAside.ts castingStackBox), for every question of
// the cast and for both seats ("Yes, same spot"), so the middle of the table
// is never covered. Paid, it settles into its slot (a short move); the other
// player's back rises there, flips there and is held there.
//
// Spec 0179 (Phase 12 Standard 5 step 2, Decisions 46 E2 B, 47 E1 A+ and 46
// E6 C) -- one card, one journey: once paid (or cancelled), THIS card calms
// (its sway eases straight, its sparks die down, its cost folds in) and
// glides at full strength onto its place ([leave]); no second drawing takes
// over. The other player's back turns face up on this same card, where it
// waits, then glides the same way. CastingFlight is left for a hidden card
// going home (a cancelled cast seen as a back).

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { SnapshotCard } from "../../match/board";
import { SharpCard, closeUpOf } from "../../cards/closeUp";
import { figure } from "../board/Board";
import { TWIN } from "../card/CardBadges";
import type { Box, Geometry } from "../board/layoutTypes";
import { manaSymbols, symbolUrl } from "../card/ManaCost";
import { assignBalls, litShadow, type PaidStep, type PayPip } from "./manaBalls";
import { paced, MOVE_EASING, MOVE_MS, glideFramesAs, lateFade } from "../motion/motion";
import { castingStackBox, runFrames, runMs, type AsideRun, type Offset } from "./stepAside";
import { COLOUR } from "../look/colours";
import { RulesWords } from "../card/RulesWords";
import { EASE, O, SPACE, T } from "../look/lookValues";
import { reducedMotion } from "../motion/reducedMotion";

/**
 * Spec 0072 -- the other player's card's Glide (A-00) into or out of its
 * place (spec 0110: the stack's next slot): from (or to) a place on the table, a table card turning about
 * `origin` there.
 */
export interface TheirGlide {
  box: Box;
  origin: { x: number; y: number };
}

/** Rises out of the hand, and flies away, in this long. */
export const FLY_MS = paced(T[560]);
/**
 * Owner 2026-11-01 (item 2) -- how long the cast card waits before it sets
 * off: long enough to hear that nobody answered and the permanent is
 * already on the battlefield (a few hundredths of a second in practice),
 * too short to notice.
 */
export const DECIDE_MS = T[150]; // not paced: a wait (spec 0106)
/** The short glide after landing when its place moved during the flight. */
const SETTLE_MS = paced(T[140]);
/** The opponent's card: turning over, then held face up, before it flies. */
export const FLIP_MS = paced(T[420]);
export const HOLD_MS = T[650]; // not paced: a wait (spec 0106)
/**
 * Spec 0174 (Gate 7a E0 0.1) -- how solid the flight is as it lands on its
 * stack card: whole, so the card drawn under it in that frame takes over
 * with no dip (it was 0.35, then nothing, then a fade-in from 0).
 */
export const FLIGHT_END_OPACITY = 1;
/**
 * Spec 0179 (Decision 47 E1 A+) -- as it sets off, the card calms in this
 * long: the sway eases to straight, the sparks die down and the cost folds
 * into the card, while it already moves (Gate 7a E1 A: "over 250 ms").
 */
export const CALM_MS = paced(T[200]);
/** Spec 0179 -- the glide onto its place: Phase 10's easing (A-00), not the old flight's. */
const JOURNEY_EASING = MOVE_EASING;

/**
 * Spec 0179 (Decision 47 E1 A+, Decision 46 E6 C) -- the casting card's
 * journey once it is cast or cancelled: where to ([to], read when it sets
 * off; null: its spell already gone -- spec 0216 (Decision 91 Q1 F5/F6): it
 * glides, solid, to [gone], its owner's graveyard or exile tile where the
 * card now is, and with no such tile it goes at once; it never fades), whether it
 * first turns face up there ([reveal]: the other player's back), whether
 * [to] is its battlefield place ([landing]), and where it was held aside
 * ([fromOffset]). [onDone] once it has arrived.
 */
export interface Leave {
  key: number;
  to: Box | null;
  reveal: boolean;
  landing: boolean;
  fromOffset: Offset | null;
  x?: number | undefined;
  /**
   * Spec 0216 (Decision 91 Q1 F5/F6) -- where its card went when its spell
   * left before this screen saw it on the stack (resolved at once): its
   * owner's graveyard or exile tile, as the board says; null when the board
   * does not put it there.
   */
  gone?: Box | null | undefined;
  onDone: () => void;
}

// Spec 0110 -- where the card waits: the stack's next slot (stepAside.ts,
// so the board can tell what it covers, spec 0091).
export { castingStackBox };

/**
 * Something to click for the question being asked (Board marks it, a stack
 * card the question lets you choose included). Spec 0174 (Gate 7a E0 0.5,
 * Decision 48) -- only that: spec 0110 added every stack card, choosable or
 * not, so crossing the stack column under the card faded it for nothing.
 */
const CHOOSABLE = '[data-choosable="true"]';

/**
 * Spec 0179 (Decision 46 E2 B, Standard 5 item 4) -- pointing over the stack
 * fades nothing: a stack card, choosable or not, never makes the big card
 * see-through (the card waits beside the stack instead of over it).
 */
const NEVER_SEE_THROUGH = '[data-zone="stack"]';

/** What, under the pointer or the focus, makes the card see-through. */
function seeThroughOf(target: Element | null): Element | null {
  const hit = target?.closest(CHOOSABLE) ?? null;
  return hit && !hit.closest(NEVER_SEE_THROUGH) ? hit : null;
}

function inside(r: DOMRect, x: number, y: number): boolean {
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

function overlap(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/**
 * Spec 0068, item 2 -- whether the card is see-through now: the pointer is
 * inside it and on something to click for the question (the card itself
 * takes no pointer, so what is under the pointer is what it covers), or
 * the keyboard's focus is on such a thing under it. Read again for each
 * new question ([asking]), from where the pointer last was, so a question
 * that arrives with the pointer already on its Elf fades the card too.
 */
function useSeeThrough(
  ref: { current: HTMLElement | null },
  enabled: boolean,
  asking: number | null,
): boolean {
  const [pointed, setPointed] = useState(false);
  const [focused, setFocused] = useState(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (!enabled) {
      setPointed(false);
      setFocused(false);
      return undefined;
    }
    const covers = (target: Element | null, x: number, y: number) => {
      const el = ref.current;
      if (!el || !seeThroughOf(target) || el.contains(target)) return false;
      return inside(el.getBoundingClientRect(), x, y);
    };
    const move = (event: PointerEvent) => {
      last.current = { x: event.clientX, y: event.clientY };
      setPointed(covers(event.target as Element | null, event.clientX, event.clientY));
    };
    const leave = () => {
      last.current = null;
      setPointed(false);
    };
    const focusIn = (event: FocusEvent) => {
      const el = ref.current;
      const target = seeThroughOf(event.target as Element | null);
      setFocused(
        !!el &&
          !!target &&
          !el.contains(target) &&
          overlap(el.getBoundingClientRect(), target.getBoundingClientRect()),
      );
    };
    const focusOut = () => setFocused(false);
    document.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    document.addEventListener("focusin", focusIn);
    document.addEventListener("focusout", focusOut);
    return () => {
      document.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      document.removeEventListener("focusin", focusIn);
      document.removeEventListener("focusout", focusOut);
    };
  }, [enabled, ref]);
  // Each new question: what is clickable may have changed under a pointer
  // that has not moved.
  useEffect(() => {
    const at = last.current;
    if (!enabled || !at || typeof document.elementFromPoint !== "function") return;
    const el = ref.current;
    const target = document.elementFromPoint(at.x, at.y);
    const now =
      !!el &&
      !!seeThroughOf(target) &&
      !el.contains(target) &&
      inside(el.getBoundingClientRect(), at.x, at.y);
    setPointed(now);
  }, [enabled, ref, asking]);
  return enabled && (pointed || focused);
}

/** The sparks' colour: the card's one colour, gold for several or none. */
export function emberColour(manaCost: string | null): string {
  const colours: Record<string, string> = {
    W: COLOUR.gold91c,
    U: COLOUR.blue74,
    B: COLOUR.violet67,
    R: COLOUR.orange66,
    G: COLOUR.green80,
  };
  const found = new Set(
    manaSymbols(manaCost)
      .flatMap((s) => s.split(""))
      .filter((c) => c in colours),
  );
  return found.size === 1 ? colours[[...found][0]!]! : COLOUR.gold;
}

/**
 * The cost as it is being paid, one pip per mana, each lit once paid.
 *
 * Spec 0058, item 6: generic mana is one grey pip per point ({2} is two),
 * lit from the left as Forge's "still owing" counts it down -- it was one
 * number that turned from 2 into 1. Item 7: `cost` is the cost actually
 * being paid (the first payment question's "still owing": mutate's
 * {2}{B/G}{B/G}, ninjutsu, evoke, an X announced), not the printed one; a
 * symbol of each kind lights from the left too. `owing` is null when
 * nothing is being paid yet (a target is asked first).
 */
export function costPips(
  cost: string | readonly string[] | null,
  owing: readonly string[] | null,
): { symbol: string; paid: boolean; generic?: true }[] {
  const symbols = typeof cost === "string" || cost === null ? manaSymbols(cost) : [...cost];
  // Generic as single points: "2" -> two pips.
  const pips = symbols.flatMap((symbol): { symbol: string; generic: boolean }[] =>
    /^\d+$/.test(symbol)
      ? Array.from({ length: Number(symbol) }, () => ({ symbol: "1", generic: true }))
      : [{ symbol, generic: false }],
  );
  const shape = (symbol: string, generic: boolean, paid: boolean) =>
    generic ? { symbol, paid, generic: true as const } : { symbol, paid };
  if (owing === null) return pips.map((p) => shape(p.symbol, p.generic, false));
  // How many of each are still owed; the rest of that kind are paid.
  const owed = new Map<string, number>();
  for (const symbol of owing) {
    const key = /^\d+$/.test(symbol) ? "generic" : symbol;
    owed.set(key, (owed.get(key) ?? 0) + (/^\d+$/.test(symbol) ? Number(symbol) : 1));
  }
  const total = new Map<string, number>();
  for (const p of pips) {
    const key = p.generic ? "generic" : p.symbol;
    total.set(key, (total.get(key) ?? 0) + 1);
  }
  const seen = new Map<string, number>();
  return pips.map((p) => {
    const key = p.generic ? "generic" : p.symbol;
    const at = seen.get(key) ?? 0;
    seen.set(key, at + 1);
    const paidOfKind = Math.max(0, (total.get(key) ?? 0) - (owed.get(key) ?? 0));
    return shape(p.symbol, p.generic, at < paidOfKind);
  });
}

/** Spec 0058, items 6-7 -- a cast being paid: the cost being paid, and what is still owed. */
export interface Paying {
  id: string;
  cost: string[];
  owing: string[];
}

/**
 * Spec 0058, items 6-7 -- the next [Paying] for the card being cast
 * ([castingId]): the first payment question's "still owing" is the cost
 * being paid; each later one replaces what is owed; between questions
 * ([owingNow] null) the last is kept, so nothing flashes back to unpaid.
 * Another card, or none, starts again.
 */
export function keepPaying(
  previous: Paying | null,
  castingId: string | null,
  owingNow: readonly string[] | null,
): Paying | null {
  const same = castingId !== null && previous?.id === castingId ? previous : null;
  if (castingId === null || owingNow === null) return same;
  if (same && same.owing.join() === owingNow.join()) return same;
  return { id: castingId, cost: same?.cost ?? [...owingNow], owing: [...owingNow] };
}

/**
 * Phase 9 Amendment 13 -- what is still due on a payment question, as
 * symbols: the game's own field, else (an older server) "still owing" in the
 * buttons' words.
 */
export function owingSymbols(
  owing: string | null | undefined,
  labels: readonly (string | null)[],
): string[] | null {
  return owing ? manaSymbols(owing) : stillOwing(labels);
}

/** Forge's "still owing {2}{W}" on a payment question, as symbols. */
export function stillOwing(labels: readonly (string | null)[]): string[] | null {
  for (const label of labels) {
    const owing = /still owing ((?:\{[^}]+\})+)/.exec(label ?? "");
    if (owing) return manaSymbols(owing[1]);
  }
  return null;
}

export function Embers({ colour }: { colour: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return undefined;
    if (reducedMotion()) return undefined;
    const { width, height } = canvas;
    const spawn = (anywhere: boolean) => ({
      x: width * (0.12 + Math.random() * 0.76),
      y: anywhere ? Math.random() * height : height * (0.9 + Math.random() * 0.1),
      speed: 0.35 + Math.random() * 0.9,
      size: 0.8 + Math.random() * 2.2,
      phase: Math.random() * Math.PI * 2,
    });
    const sparks = Array.from({ length: 60 }, () => spawn(true));
    let frame = 0;
    const tick = () => {
      context.clearRect(0, 0, width, height);
      context.shadowColor = colour;
      context.shadowBlur = 8;
      context.fillStyle = colour;
      for (const spark of sparks) {
        spark.y -= spark.speed;
        spark.phase += 0.04;
        spark.x += Math.sin(spark.phase) * 0.35;
        if (spark.y < 0) Object.assign(spark, spawn(false));
        context.globalAlpha = Math.max(0, spark.y / height) * 0.9;
        context.beginPath();
        context.arc(spark.x, spark.y, spark.size, 0, Math.PI * 2);
        context.fill();
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [colour]);
  return <canvas ref={ref} className="gs-cast-embers" width={360} height={460} />;
}

/**
 * Spec 0082 -- a copy that is cast (a prepared spell) wears the gold copy
 * mark the whole way: at its place while paid, and settling into the stack.
 */
function CastCopyMark({ card, onPicture = false }: { card: SnapshotCard; onPicture?: boolean }) {
  return card.copy ? (
    <span
      className={`bf-mark bf-mark-copy gs-cast-copy-mark${onPicture ? " gs-cast-copy-on-picture" : ""}`}
      data-copy-mark="true"
    >
      {TWIN}
    </span>
  ) : null;
}

function Face({ card, artUrl }: { card: SnapshotCard; artUrl: (art: string) => string }) {
  if (card.art && !card.faceDown) {
    return (
      <>
        <SharpCard
          className="gs-cast-picture"
          low={artUrl(card.art)}
          high={closeUpOf(artUrl(card.art))}
        />
        <CastCopyMark card={card} onPicture />
      </>
    );
  }
  // No picture (a token, or a server without card pictures): the card's
  // words, large enough to read.
  return (
    <div className="gs-cast-plain gs-cast-words">
      <b>{card.faceDown && !card.known ? "Face-down spell" : card.name}</b>
      <i>{card.types}</i>
      {figure(card) && <span className="gs-cast-figure">{figure(card)}</span>}
      {/* Spec 0230 (Decision 100) -- its words where its picture is missing or failed to load. */}
      {!card.faceDown && card.rulesText && <RulesWords text={card.rulesText} />}
      <CastCopyMark card={card} />
    </div>
  );
}

/**
 * The rising back. Spec 0097, item 8 (owner): no "Bob is casting a spell…"
 * caption under it -- the rising back already says it.
 */
function Back() {
  return <span className="gs-cast-back" />;
}

/** Spec 0266 item 6 -- a cast card's edge: the viewer's own gold, the other player's red. */
export type Edge = "mine" | "theirs";

export function CastingCard({
  card,
  geometry,
  box,
  from,
  owing,
  cost = null,
  paid = null,
  artUrl,
  hiddenBy = null,
  asking = null,
  theirs = null,
  onRisen,
  aside = null,
  onAsideDone,
  going = false,
  leave = null,
  edge = "mine",
}: {
  /**
   * Spec 0266 item 6 (Decision 134 Q6 A) -- whose stack edge it wears from its
   * first frame: yours gold, theirs red, the edge it keeps on the stack.
   */
  edge?: Edge;
  /**
   * Spec 0179 -- cast or cancelled, its journey not begun yet (the frame
   * before it is told where to go): drawn exactly as it last was.
   */
  going?: boolean;
  /** Spec 0179 -- its journey: this card, calming, glides to its place. */
  leave?: Leave | null;
  /**
   * Spec 0091 -- a step aside while a card under it is spent or tapped to
   * pay (stepAside.ts): played once per run, on the page's clock.
   */
  aside?: AsideRun | null;
  /** Spec 0091 -- the step's animation is over (back at its place), or was hurried there. */
  onAsideDone?: ((key: string) => void) | undefined;
  /**
   * Spec 0081 -- told when the rise has landed at its place (spec 0110: the
   * stack's next slot), or at once when there is none: a free spell is cast
   * then, and (spec 0249) a question about the card is shown.
   */
  onRisen?: (() => void) | undefined;
  card: SnapshotCard;
  geometry: Geometry;
  /** Spec 0110 -- where it waits: castingStackBox (the stack's next slot, big). */
  box: Box;
  /** Where it rose from (the card clicked in hand), when known. */
  from: Box | null;
  /**
   * Spec 0072 -- the other player's spell (a spectator's: either player's):
   * where it rose from -- the middle back of their fan, a card of theirs you
   * were shown, or a pile -- making the A-00 Glide to its place (spec 0110: the stack's next slot).
   */
  theirs?: TheirGlide | null;
  /** Forge's "still owing", while it is being paid for (spec 0058: the last one, kept). */
  owing: string[] | null;
  /** Spec 0058, item 7 -- the cost being paid, as symbols; the printed cost when not known yet. */
  cost?: readonly string[] | null;
  /**
   * Spec 0062 -- each mana the game says paid this cost, in order: its pip
   * lights in its colour, and its ball (manaBalls) flies to it. Replaces
   * spec 0058's one spark from the land just tapped.
   */
  paid?: readonly PaidStep[] | null;
  artUrl: (art: string) => string;
  /** Spec 0044: the opponent's spell, still being paid for -- its back, and their name. */
  hiddenBy?: string | null;
  /** Spec 0068 -- the question being asked (its id): see-through is read again for each. */
  asking?: number | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Spec 0179 -- on its way (going, or its journey begun), it is drawn as it
  // last was while cast: its back or face, its cost pips as last lit. The
  // board no longer has it being cast, so what it says now is not used.
  const held = going || leave !== null;
  const lastHiddenBy = useRef(hiddenBy);
  if (!held) lastHiddenBy.current = hiddenBy;
  const hiddenName = held ? lastHiddenBy.current : hiddenBy;
  const hidden = hiddenName !== null;
  // Spec 0068, item 2 -- your own card fades off what you point at under
  // it; the other player's never needs to (nothing of yours waits on it).
  const see = useSeeThrough(ref, !hidden && !theirs && !held, asking);
  const [gliding] = useState(() => !!theirs && !reducedMotion());
  const colour = emberColour(hidden ? null : card.manaCost);
  // Rise out of the hand once, when it first appears.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof el.animate !== "function") {
      onRisen?.();
      return;
    }
    // Landed, or hurried there (not when it was cancelled on the way).
    const tell = (rise: Animation) => {
      const landed = () => !leaveRef.current && onRisen?.();
      const done = rise.finished as Promise<Animation> | undefined;
      if (done !== undefined) void done.then(landed, landed);
      else rise.onfinish = landed;
    };
    if (theirs) {
      // Spec 0072, item 1 -- the Glide, 450 ms on its arc, no fade (adds
      // no time; a click hurries it, as every Glide on the board). The
      // words come once it is nearly there (the canvas).
      if (!gliding) {
        onRisen?.();
        return;
      }
      tell(
        el.animate(
          glideFramesAs(box, theirs.box, box, geometry.cardW, geometry.cardH, theirs.origin),
          { duration: MOVE_MS, easing: "linear" },
        ),
      );
      return;
    }
    // Spec 0238 -- reduced motion: it is simply there, in its place.
    if (!from || reducedMotion()) {
      onRisen?.();
      return;
    }
    const dx = from.x + from.w / 2 - (box.x + box.w / 2);
    const dy = from.y + from.h / 2 - (box.y + box.h / 2);
    // Spec 0216 (Decision 91 Q1 F3, F4) -- out of the hand, or out of its
    // graveyard or exile tile (ownPileRise), solid the whole way (it started
    // at 0.6 and went solid on the way).
    tell(
      el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(${from.h / box.h})`, opacity: 1 },
          { transform: "translate(0, 0) scale(1)", opacity: 1 },
        ],
        { duration: FLY_MS, easing: EASE.cast },
      ),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it arrives
  }, [card.id]);
  // Spec 0091 -- the step aside: the card and the line under it slide
  // aside together, are held while what it uncovered plays, and glide back
  // (added to its rise, never replacing it). Reduce motion: no slide, the
  // card goes see-through for that moment instead. A Web Animation inside
  // the board, so a click hurries it (A-00).
  const doneRef = useRef(onAsideDone);
  doneRef.current = onAsideDone;
  const stepRef = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!aside || aside.done || !el || held) return undefined;
    const key = aside.key;
    if (typeof el.animate !== "function") {
      doneRef.current?.(key);
      return undefined;
    }
    const step = el.animate(runFrames(aside), {
      duration: runMs(aside),
      easing: "linear",
      ...(aside.still ? {} : { composite: "add" as CompositeOperation }),
    });
    stepRef.current = step;
    const elapsed = performance.now() - aside.start;
    if (elapsed > 0) step.currentTime = elapsed;
    el.dataset["stepAside"] = aside.still ? "see-through" : "aside";
    let over = false;
    const finish = () => {
      if (over) return;
      over = true;
      delete el.dataset["stepAside"];
      doneRef.current?.(key);
    };
    const finished = step.finished as Promise<Animation> | undefined;
    if (finished !== undefined) void finished.then(finish, () => undefined);
    else step.onfinish = finish;
    return () => {
      over = true;
      delete el.dataset["stepAside"];
      step.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per run
  }, [aside?.key]);
  // Spec 0062 -- the opponent's spell is a back: no pips (its cost is not
  // even sent); the balls fly to the back itself (data-ball-for).
  const pipsNow: PayPip[] =
    hidden || theirs ? [] : assignBalls(costPips(cost ?? card.manaCost, owing), paid ?? []);
  const lastPips = useRef(pipsNow);
  if (!held) lastPips.current = pipsNow;
  const pips = held ? lastPips.current : pipsNow;
  // Spec 0179 -- the journey, once per [leave] (one card, one journey).
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  const swayRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const faceRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const now = leaveRef.current;
    if (!now) return undefined;
    const done = () => (leaveRef.current ?? now).onDone();
    if (!el || typeof el.animate !== "function" || (!now.to && !now.reveal && !now.gone)) {
      done();
      return undefined;
    }
    // A step aside still under way is over: the journey starts where it is
    // (fromOffset), never back at its place first.
    stepRef.current?.cancel();
    // Spec 0238 -- reduced motion: no journey, the card is simply in its new
    // place; the other player's is face up at once, for as long as it is held.
    if (reducedMotion()) {
      if (!now.reveal || !faceRef.current || !backRef.current) {
        done();
        return undefined;
      }
      faceRef.current.style.transform = "none";
      backRef.current.style.visibility = "hidden";
      const held = window.setTimeout(done, HOLD_MS);
      return () => window.clearTimeout(held);
    }
    const moves: Animation[] = [];
    // It calms as it sets off (E1 A): the sway eases to straight from where
    // it is, the sparks die down, the cost folds into the card.
    const sway = swayRef.current;
    if (sway) {
      const from = getComputedStyle(sway).transform;
      sway.style.animation = "none";
      moves.push(
        sway.animate(
          [{ transform: from && from !== "none" ? from : "none" }, { transform: "none" }],
          {
            duration: CALM_MS,
            easing: "ease-out",
            fill: "forwards",
          },
        ),
      );
    }
    const embers = el.querySelector<HTMLElement>(".gs-cast-embers");
    if (embers)
      moves.push(
        embers.animate([{ opacity: 1 }, { opacity: 0 }], { duration: CALM_MS, fill: "forwards" }),
      );
    const costLine = el.querySelector<HTMLElement>(".gs-cast-cost");
    if (costLine)
      moves.push(
        costLine.animate(
          [
            { transform: "translateX(-50%)", opacity: 1 },
            { transform: `translateX(-50%) translateY(${SPACE.n40}px) scale(0.5)`, opacity: 0 },
          ],
          { duration: CALM_MS, easing: "ease-in", fill: "forwards" },
        ),
      );
    // Decision 46 E6 C -- the other player's back turns face up right here, on
    // this card, and is held a moment before it glides.
    if (now.reveal && backRef.current && faceRef.current && flashRef.current) {
      const half = FLIP_MS / 2;
      moves.push(
        backRef.current.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], {
          duration: half,
          easing: "ease-in",
          fill: "forwards",
        }),
        faceRef.current.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], {
          duration: half,
          delay: half,
          easing: "ease-out",
          fill: "both",
        }),
        flashRef.current.animate([{ opacity: 0 }, { opacity: O[85] }, { opacity: 0 }], {
          duration: FLIP_MS,
          delay: half - T[60],
          easing: "ease-out",
          fill: "both",
        }),
      );
    }
    const ox = now.fromOffset?.dx ?? 0;
    const oy = now.fromOffset?.dy ?? 0;
    let glide: Animation | null = null;
    const toward = (there: Box) => ({
      transform: `translate(${there.x + there.w / 2 - (box.x + box.w / 2)}px, ${there.y + there.h / 2 - (box.y + box.h / 2)}px) scale(${there.h / box.h}) rotate(${there.rotation}deg)`,
      // Gate 7a E0 0.1, E1 A -- at full strength the whole way.
      opacity: FLIGHT_END_OPACITY,
    });
    // Its place, or -- its spell already gone before this viewer saw it on
    // the stack (and not on the battlefield) -- the tile its card went to.
    const placeNow = () => {
      const latest = leaveRef.current ?? now;
      return latest.to ?? latest.gone ?? null;
    };
    const go = () => {
      const there = placeNow();
      // Spec 0216 (Decision 91 Q1 F5/F6) -- shown face up all the same, then
      // it glides, solid, onto its owner's graveyard (or exile) tile, as every
      // finished spell does; with no tile to go to it is gone at once. It used
      // to fade where it stood.
      if (!there) {
        done();
        return;
      }
      const latest = leaveRef.current ?? now;
      const landing = latest.to ? latest.landing : false;
      const start = { transform: `translate(${ox}px, ${oy}px) scale(1) rotate(0deg)`, opacity: 1 };
      const end = toward(there);
      const dx = there.x + there.w / 2 - (box.x + box.w / 2);
      const dy = there.y + there.h / 2 - (box.y + box.h / 2);
      glide = el.animate(
        landing
          ? [
              start,
              {
                transform: `translate(${(ox + dx) * 0.5}px, ${(oy + dy) * 0.5 - 60}px) scale(0.75) rotate(5deg)`,
                opacity: 1,
                offset: 0.5,
              },
              end,
            ]
          : [start, end],
        { duration: FLY_MS, easing: JOURNEY_EASING, fill: "forwards" },
      );
      // Its place moved while it travelled (the stack grew, a row shifted):
      // a short glide on to where it is now, then it has arrived.
      glide.onfinish = () => {
        const later = placeNow();
        if (
          !later ||
          !glide ||
          (Math.abs(later.x - there.x) < 3 && Math.abs(later.y - there.y) < 3)
        ) {
          done();
          return;
        }
        glide.commitStyles();
        glide.cancel();
        glide = el.animate(
          [
            { transform: el.style.transform, opacity: Number(el.style.opacity || 1) },
            toward(later),
          ],
          { duration: SETTLE_MS, easing: "ease-out", fill: "forwards" },
        );
        glide.onfinish = done;
      };
    };
    // Your own sets off at once (Decision 47: no wait); the other player's
    // turns over and is held first (spec 0044, kept).
    const wait = now.reveal ? FLIP_MS + HOLD_MS : 0;
    const timer = wait > 0 ? window.setTimeout(go, wait) : null;
    if (timer === null) go();
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      glide?.cancel();
      moves.forEach((m) => m.cancel());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per journey
  }, [leave?.key]);
  const turning = hidden && !!leave?.reveal;
  // Spec 0216 fix -- a card that rises from a place (the hand, or its
  // graveyard, exile or library tile) is moved by its Web Animation alone:
  // the CSS `gs-cast-in` animates transform too, and a CSS animation made in
  // the same frame overrides a script one, so it would hold the card at its
  // resting place for its first frames (CI: Panglacial Wurm first drawn 826
  // px from the Library tile). It stays for a card with nothing to rise from.
  // Decided once, as it arrives: `from` goes null later (the target picked,
  // paying), and taking the class off then would start gs-cast-in again --
  // the card dipped and shrank while being paid (CI, Victim of Night).
  const [rising] = useState(() => !theirs && !!from && !leave);
  return (
    <div
      ref={ref}
      className={`gs-cast gs-cast-${edge}${see ? " gs-cast-see" : ""}${gliding ? " gs-cast-glide" : ""}${rising ? " gs-cast-rise" : ""}${leave ? " gs-cast-leaving" : ""}`}
      data-from={theirs ? "theirs" : undefined}
      data-see-through={see ? "true" : undefined}
      data-object-id={card.id}
      data-ball-for={card.id}
      data-card={leave ? card.id : undefined}
      data-landing={leave?.landing ? "true" : undefined}
      data-from-aside={leave?.fromOffset ? "true" : undefined}
      data-journey={leave ? "leaving" : going ? "going" : undefined}
      style={{
        left: box.x,
        top: box.y,
        width: box.w,
        height: box.h,
        ...(leave?.fromOffset
          ? { transform: `translate(${leave.fromOffset.dx}px, ${leave.fromOffset.dy}px)` }
          : {}),
        ["--gs-cast-colour" as string]: colour,
      }}
    >
      <Embers colour={colour} />
      <div ref={swayRef} className="gs-cast-sway">
        {hidden ? (
          // Spec 0179 (E6 C) -- the back on a turning leaf, so the same back
          // turns over in place; the face behind it only once it is revealed.
          <>
            {turning && (
              <div ref={faceRef} className="gs-cast-turn" style={{ transform: "scaleX(0)" }}>
                <Face card={card} artUrl={artUrl} />
              </div>
            )}
            <div ref={backRef} className="gs-cast-turn">
              <Back />
            </div>
            {turning && <span ref={flashRef} className="gs-cast-flash" />}
          </>
        ) : (
          <Face card={card} artUrl={artUrl} />
        )}
      </div>
      {pips.length > 0 && (
        <div className="gs-cast-cost">
          {pips.map((pip, i) => {
            // Spec 0062 -- lit in the colour of the mana that paid it; its
            // ball finds it by `data-ball`.
            const lit = pip.paid && pip.colour ? { boxShadow: litShadow(pip.colour) } : undefined;
            const data = {
              "data-ball": pip.ball,
              "data-paid-by": pip.paid ? (pip.colour ?? "") : undefined,
            };
            // Spec 0058, item 6 -- a point of generic mana: a plain grey pip;
            // spec 0258 item 9 (Decision 125) -- once paid, the paying mana's
            // symbol, as an ability's (Board PayPips).
            const paidBy =
              pip.generic && pip.paid && pip.colour ? symbolUrl(pip.colour) : undefined;
            if (paidBy)
              return (
                <img
                  key={i}
                  className="gs-cast-pip gs-cast-pip-paid"
                  src={paidBy}
                  alt=""
                  style={lit}
                  {...data}
                />
              );
            if (pip.generic) {
              return (
                <span
                  key={i}
                  className={`gs-cast-pip gs-cast-pip-generic${pip.paid ? " gs-cast-pip-paid" : ""}`}
                  style={lit}
                  {...data}
                />
              );
            }
            const url = symbolUrl(pip.symbol);
            return url ? (
              <img
                key={i}
                className={`gs-cast-pip${pip.paid ? " gs-cast-pip-paid" : ""}`}
                src={url}
                alt=""
                style={lit}
                {...data}
              />
            ) : (
              <span
                key={i}
                className={`gs-cast-pip gs-cast-pip-text${pip.paid ? " gs-cast-pip-paid" : ""}`}
                style={lit}
                {...data}
              >
                {pip.symbol}
              </span>
            );
          })}
        </div>
      )}
      {/* Spec 0100, item 1 -- the X it was paid with rides it onto the stack card's corner. */}
      {leave && leave.x !== undefined && (
        <span className="gs-cast-xmed" data-x={leave.x}>
          X={leave.x}
        </span>
      )}
    </div>
  );
}

/**
 * The card leaving its place (spec 0110: the stack's next slot, big): to
 * where it landed (paid: a short settle into its stack slot) or back to the
 * hand (cancelled). Drawn once, then gone; the real card is already in
 * its place underneath.
 *
 * Spec 0044: the opponent's card was face down. Committed (`reveal`), it
 * turns over with a flash and is held a moment before it flies; cancelled
 * (`hidden`), it goes back still face down.
 *
 * Owner 2026-11-01 (item 2): when nobody can answer it (the opponent is
 * tapped out), the game resolves the spell a few hundredths of a second
 * after it is cast. The card waits DECIDE_MS before it sets off, long
 * enough for that news to arrive: a permanent already on the battlefield
 * (`landing`) is flown straight onto its place there, landing at full size
 * and opacity (the board shows the real card only once it has); otherwise
 * it goes to the stack as before. One flight, to the right place, instead
 * of a flight to an empty stack while the creature slides out of it.
 */
export function CastingFlight({
  card,
  geometry,
  box,
  to,
  artUrl,
  onDone,
  reveal = false,
  hidden = false,
  landing = false,
  back = null,
  fromOffset = null,
  x,
  gone = null,
  edge = "mine",
}: {
  /** Spec 0266 item 6 -- whose stack edge it wears (CastingCard's `edge`). */
  edge?: Edge;
  /**
   * Spec 0216 (Decision 91 Q1 F6) -- where its card went when its spell left
   * before this screen saw it on the stack: its owner's graveyard or exile
   * tile (Leave's `gone`). It glides there, solid; it never fades.
   */
  gone?: Box | null;
  /**
   * Spec 0100, item 1 (round 2 Q1 B) -- the X its caster paid: a gold X
   * medallion pops on the card's top-right corner and flies with it onto
   * the stack card's corner (where the stack card keeps it).
   */
  x?: number | undefined;
  /**
   * Spec 0091 Amendment 1 -- it was held aside (its step) when its spell
   * left the stack: it sets off at once from where it is, not its place.
   */
  fromOffset?: Offset | null;
  card: SnapshotCard;
  geometry: Geometry;
  /** Spec 0110 -- where it sets off from: the CastingCard's own castingStackBox. */
  box: Box;
  to: Box | null;
  /**
   * Spec 0072, item 3 -- the other player's spell, cancelled: at once, the
   * A-00 Glide back where it came from (their hand's new back, which makes
   * the same Glide fading in as this fades out; a card of theirs you were
   * shown; a pile), ending at `opacity`. Face up if it rose face up.
   */
  back?: (TheirGlide & { opacity: number; turn?: boolean }) | null;
  artUrl: (art: string) => string;
  onDone: () => void;
  reveal?: boolean;
  hidden?: boolean;
  /** `to` is the card's place on the battlefield: land there, solid. */
  landing?: boolean;
}) {
  // Spec 0110 -- it sets off from the stack's next slot, where it always is
  // (the other player's turns over and is held there first).
  // Where it goes is read when it sets off, not when it is drawn.
  const toRef = useRef(to);
  toRef.current = to;
  const goneRef = useRef(gone);
  goneRef.current = gone;
  const landingRef = useRef(landing);
  landingRef.current = landing;
  const ref = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const faceRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (back) {
      // Reduce motion: no glide, it is simply back (spec 0072, item 4).
      if (!el || typeof el.animate !== "function" || reducedMotion()) {
        onDone();
        return undefined;
      }
      const going = el.animate(
        lateFade(
          glideFramesAs(box, box, back.box, geometry.cardW, geometry.cardH, back.origin),
          1,
          back.opacity,
        ),
        { duration: MOVE_MS, easing: "linear", fill: "forwards" },
      );
      // Into their fan: the back turns round as it goes, losing its glow,
      // so it lands looking exactly like the fan's backs (drawn upside down:
      // they face him), and that back takes over in one frame.
      const face = back.turn ? el.querySelector<HTMLElement>(".gs-cast-back") : null;
      const turning = face?.animate(
        [
          { transform: "rotate(0deg)" },
          { transform: "rotate(180deg)", boxShadow: "0 0 0 0 transparent" },
        ],
        { duration: MOVE_MS, easing: MOVE_EASING, fill: "forwards" },
      );
      going.onfinish = onDone;
      return () => {
        going.cancel();
        turning?.cancel();
      };
    }
    // Spec 0238 -- reduced motion: it is simply back (the one card left to
    // this drawing is the other player's back going home).
    if (!el || (!to && !reveal && !gone) || typeof el.animate !== "function" || reducedMotion()) {
      onDone();
      return;
    }
    let animation: Animation | null = null;
    const turns: Animation[] = [];
    if (reveal && backRef.current && faceRef.current && flashRef.current) {
      const half = FLIP_MS / 2;
      turns.push(
        backRef.current.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], {
          duration: half,
          easing: "ease-in",
          fill: "forwards",
        }),
        faceRef.current.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], {
          duration: half,
          delay: half,
          easing: "ease-out",
          fill: "both",
        }),
        flashRef.current.animate([{ opacity: 0 }, { opacity: O[85] }, { opacity: 0 }], {
          duration: FLIP_MS,
          delay: half - T[60],
          easing: "ease-out",
          fill: "both",
        }),
      );
    }
    const wait = reveal ? FLIP_MS + HOLD_MS : fromOffset ? 0 : DECIDE_MS;
    const ox = fromOffset?.dx ?? 0;
    const oy = fromOffset?.dy ?? 0;
    const timer = window.setTimeout(() => {
      // Already resolved before this viewer saw it on the stack (and not on
      // the battlefield): spec 0216 (Decision 91 Q1 F6) -- shown face up all
      // the same, then it glides, solid, onto its owner's graveyard (or
      // exile) tile; with none to go to, it is gone at once (it used to fade
      // where it stood).
      const there = toRef.current ?? goneRef.current;
      if (!there) {
        onDone();
        return;
      }
      const dx = there.x + there.w / 2 - (box.x + box.w / 2);
      const dy = there.y + there.h / 2 - (box.y + box.h / 2);
      const start = { transform: `translate(${ox}px, ${oy}px) scale(1) rotate(0deg)`, opacity: 1 };
      const end = {
        transform: `translate(${dx}px, ${dy}px) scale(${there.h / box.h}) rotate(${there.rotation}deg)`,
        // Spec 0174 (Gate 7a E0 0.1, Decision 47 E1) -- it lands at full
        // strength, wherever it lands: the stack card is drawn solid under
        // it before it goes (GameScreen `landed`), so nothing is blank
        // between. It used to dim to 0.35 and the stack card faded in from 0
        // after it had gone: 1-3 empty frames in every hand-off filmed.
        opacity: FLIGHT_END_OPACITY,
      };
      animation = el.animate(
        landingRef.current && toRef.current
          ? [
              start,
              {
                transform: `translate(${(ox + dx) * 0.5}px, ${(oy + dy) * 0.5 - 60}px) scale(0.75) rotate(5deg)`,
                opacity: 1,
                offset: 0.5,
              },
              end,
            ]
          : // Spec 0110 -- into its stack slot it is already beside: a short
            // settle, straight in as it shrinks (no arc over the table).
            [start, end],
        { duration: FLY_MS, easing: EASE.castBack, fill: "forwards" },
      );
      // The row can shift while it flies (a tapped card splits from its
      // pile): a short glide to where its place is now, then done.
      animation.onfinish = () => {
        const now = toRef.current ?? goneRef.current;
        if (
          !now ||
          !animation ||
          (Math.abs(now.x - there.x) < 3 && Math.abs(now.y - there.y) < 3)
        ) {
          onDone();
          return;
        }
        animation.commitStyles();
        animation.cancel();
        const nx = now.x + now.w / 2 - (box.x + box.w / 2);
        const ny = now.y + now.h / 2 - (box.y + box.h / 2);
        animation = el.animate(
          [
            { transform: el.style.transform, opacity: Number(el.style.opacity || 1) },
            {
              transform: `translate(${nx}px, ${ny}px) scale(${now.h / box.h}) rotate(${now.rotation}deg)`,
              opacity: FLIGHT_END_OPACITY,
            },
          ],
          { duration: SETTLE_MS, easing: "ease-out", fill: "forwards" },
        );
        animation.onfinish = onDone;
      };
    }, wait);
    return () => {
      window.clearTimeout(timer);
      animation?.cancel();
      turns.forEach((turn) => turn.cancel());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once
  }, []);
  return (
    <div
      ref={ref}
      className={`gs-cast gs-cast-${edge} gs-cast-leaving`}
      data-card={card.id}
      data-landing={landing ? "true" : undefined}
      data-going={back ? "back" : undefined}
      data-from-aside={fromOffset ? "true" : undefined}
      style={{
        left: box.x,
        top: box.y,
        width: box.w,
        height: box.h,
        ...(fromOffset ? { transform: `translate(${fromOffset.dx}px, ${fromOffset.dy}px)` } : {}),
        ["--gs-cast-colour" as string]: emberColour(card.manaCost),
      }}
    >
      {reveal ? (
        <>
          <div ref={faceRef} className="gs-cast-turn" style={{ transform: "scaleX(0)" }}>
            <Face card={card} artUrl={artUrl} />
          </div>
          <div ref={backRef} className="gs-cast-turn">
            <Back />
          </div>
          <span ref={flashRef} className="gs-cast-flash" />
        </>
      ) : hidden ? (
        <Back />
      ) : (
        <Face card={card} artUrl={artUrl} />
      )}
      {x !== undefined && !back && !hidden && (
        <span className="gs-cast-xmed" data-x={x}>
          X={x}
        </span>
      )}
    </div>
  );
}
