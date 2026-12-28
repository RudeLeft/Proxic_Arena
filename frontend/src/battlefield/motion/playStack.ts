// The stack's cards arriving, gathering and leaving.

import type { Dispatch, RefObject, SetStateAction } from "react";
import type { Box, Layout, Viewport } from "../board/layoutTypes";
import { type Drawn, SLOT_CARD, tickMany } from "./drawn";
import type { BoardCard, StackView } from "../board/boardTypes";
import type { Ghost, Tab } from "./ghosts";
import type { StackRoll } from "../board/stackRoll";
import { drawnWhole, stackPlaces } from "./stackPlaces";
import {
  glowFrames,
  MARK_GROW_MS,
  markFrames,
  ORIGINAL_GLOW_MS,
  PEEL_BEAT_MS,
  PEEL_IN_MS,
  PEEL_MARK_AT,
  peelInFrames,
  waitingBoxes,
} from "../board/copies";
import { reducedMotion } from "./reducedMotion";
import type { BadgeChange } from "../board/piles";
import { figure, lookOf, shortType, STACK_KIND } from "../card/CardFace";
import { LEVEL } from "../look/layers";
import { closeUpOf } from "../../cards/closeUp";
import {
  CASCADE_FROM,
  RESOLVE_MS,
  RISE_MS,
  SHOW_LIFT_AT,
  SPELL_WAIT_MS,
  STACK_IN_MS,
} from "./boardTimes";
import { EASE, SHADOW, T } from "../look/lookValues";
import { type AnchorId, anchors, AT_ZONE_SCALE, boxAt, fateMs, MOVE_MS, paced } from "./motion";
import {
  besideTile,
  DISCARD_MS,
  type Pose,
  SHOW_MS,
  SHOW_RISE_MS,
  SHOW_SCALE,
  showFrames,
} from "./graves";
import { COLOUR, tint } from "../look/colours";

/** What this board changes on the stack. */
export function playStack({
  previous,
  copyCards,
  result,
  stack,
  stackScale,
  rolled,
  stackHigh,
  copying,
  keyOf,
  stackEls,
  positions,
  elements,
  viewerSeat,
  arriving,
  setArrived,
  timers,
  peeling,
  artUrl,
  setGhosts,
  holdLeft,
  hiddenStack,
  quietStack,
  rose,
  railBox,
  paidFrom,
  payRise,
  sourceBox,
  afterLanding,
}: {
  previous: RefObject<{
    viewport: Viewport;
    at: Map<string, { box: Box; origin: { x: number; y: number } }>;
    drawn: Map<string, Drawn>;
    mounted: Set<string>;
    stack: { s: StackView; box: Box }[];
    pointed: string | null;
    tabs: Map<string, Tab>;
    itemOf: Map<string, string>;
    piles: Map<string, string[]>;
    cards: Map<string, BoardCard>;
    roles: Map<string, "attack" | "block">;
  } | null>;
  copyCards: RefObject<Map<string, { n: number; box: Box; things: readonly string[] }>>;
  result: Layout | null;
  stack: readonly StackView[] | undefined;
  stackScale: number;
  rolled: StackRoll;
  stackHigh: boolean;
  copying: readonly StackView[];
  keyOf: (s: StackView) => string;
  stackEls: RefObject<Map<string, HTMLDivElement>>;
  positions: Map<string, { box: Box; origin: { x: number; y: number }; item: string }>;
  elements: RefObject<Map<string, HTMLDivElement>>;
  viewerSeat: number;
  arriving: RefObject<Map<string, number>>;
  setArrived: Dispatch<SetStateAction<number>>;
  timers: RefObject<number[]>;
  peeling: RefObject<Set<string>>;
  artUrl: (art: string) => string;
  setGhosts: Dispatch<SetStateAction<Ghost[]>>;
  holdLeft: () => number;
  hiddenStack: string | null;
  quietStack: ReadonlySet<string> | undefined;
  rose: RefObject<Set<string>>;
  railBox: (s: StackView) => Box | undefined;
  paidFrom: (s: StackView) => Box | undefined;
  payRise: RefObject<{ source: string; box: Box; at: number } | null>;
  sourceBox: (id: string) => Box | undefined;
  afterLanding: RefObject<Map<string, (() => void)[]>>;
}) {
  const before = previous.current;
  const then = copyCards.current;
  const g = result?.geometry;
  const spotsNow = g
    ? stackPlaces(g, (stack ?? []).length, stackScale, rolled.roll, stackHigh).boxes
    : [];
  const waitAt = waitingBoxes(copying, stack ?? [], spotsNow);
  // What each card of copies is drawn as now, for the next update.
  const remember = () => {
    const next = new Map<string, { n: number; box: Box; things: readonly string[] }>();
    (stack ?? []).slice(0, spotsNow.length).forEach((s, i) => {
      if (s.key) next.set(keyOf(s), { n: s.count ?? 1, box: spotsNow[i]!, things: s.things ?? [] });
    });
    for (const w of copying) {
      const box = waitAt.get(w.id);
      if (w.key && box) next.set(keyOf(w), { n: w.count ?? 1, box, things: w.things ?? [] });
    }
    copyCards.current = next;
  };
  if (!result || !before || !g) {
    remember();
    return;
  }
  const still0 = reducedMotion();
  // Spec 0082 (owner C) -- copies put straight onto the stack: each card
  // of them peels off the entry it copies (0079's peel, gold mark) and
  // waits beside it while targets are picked, its "xN" counting up as each
  // copy peels on; landing, it glides to its place on the stack (the same
  // element: its box changes); it ticks down as each resolves. A copy that
  // picked another target peels off the card it was on to a card of its
  // own. The maker (the storm trigger, Fork, the Resonator's ability, and
  // the permanent it came from) pulses gold as each copy is made.
  const keyed = [
    ...(stack ?? []).slice(0, spotsNow.length).map((s, i) => ({ s, box: spotsNow[i]! })),
    ...copying.flatMap((s) => {
      const box = waitAt.get(s.id);
      return box ? [{ s, box }] : [];
    }),
  ].filter(({ s }) => s.copy && s.key);
  const handledKeys = new Set<string>();
  const peelGhosts: Ghost[] = [];
  const maker = (stack ?? [])[0];
  const pulseMaker = (delay: number, copyOf: string | null | undefined) => {
    if (!maker || maker.copy || maker.id === copyOf || maker.members?.includes(copyOf ?? ""))
      return;
    stackEls.current
      .get(keyOf(maker))
      ?.querySelector<HTMLElement>(":scope > .bf-stack-card")
      ?.animate(glowFrames(), { duration: ORIGINAL_GLOW_MS, delay, easing: "linear" });
    const item = maker.source ? positions.get(maker.source)?.item : undefined;
    if (item)
      elements.current
        .get(item)
        ?.querySelector<HTMLElement>(SLOT_CARD)
        ?.animate(glowFrames(), { duration: ORIGINAL_GLOW_MS, delay, easing: "linear" });
  };
  for (const { s, box: to } of keyed) {
    const k = keyOf(s);
    handledKeys.add(s.id);
    const el0 = stackEls.current.get(k);
    const was = then.get(k);
    const had = was?.n ?? 0;
    const n = s.count ?? 1;
    const things = s.things ?? [];
    if (n > had && !still0 && el0) {
      const j = s.copyOf
        ? (stack ?? [])
            .slice(0, spotsNow.length)
            .findIndex((e) => e.id === s.copyOf || e.members?.includes(s.copyOf!))
        : -1;
      const original = j >= 0 ? spotsNow[j]! : null;
      // A copy drawn on another card just before (it picked another target).
      const moved = [...then].find(
        ([other, v]) => other !== k && things.some((t) => v.things.includes(t)),
      );
      const from = had === 0 && moved ? moved[1].box : original;
      if (!from) continue;
      const side = s.seat === undefined || s.seat === viewerSeat ? "viewer" : "opponent";
      const whole = drawnWhole(s, to.scale);
      const fresh = had === 0;
      if (fresh && typeof el0.animate === "function") {
        arriving.current.set(s.id, Infinity);
        const run = el0.animate(peelInFrames(from, to, g.cardW, g.cardH), {
          duration: PEEL_IN_MS,
          easing: "linear",
          fill: "backwards",
        });
        const landed = () => {
          arriving.current.set(s.id, 0);
          setArrived((m) => m + 1);
        };
        const done = run.finished as Promise<Animation> | undefined;
        if (done !== undefined) void done.then(landed, landed);
        timers.current.push(window.setTimeout(landed, PEEL_IN_MS * 20));
        const mark = el0.querySelector<HTMLElement>(".bf-mark-copy");
        if (mark && typeof mark.animate === "function")
          mark.animate(markFrames(), {
            duration: MARK_GROW_MS,
            delay: PEEL_MARK_AT,
            easing: "linear",
            fill: "backwards",
          });
        if (!moved) pulseMaker(0, s.copyOf);
      }
      // Each other new copy: its own see-through card peeling onto it.
      const fresher = things.filter((t) => !(was?.things ?? []).includes(t));
      const peelers = fresh ? fresher.slice(1) : fresher;
      const changes: BadgeChange[] = [];
      peelers.forEach((t, c) => {
        const delay = (c + (fresh ? 1 : 0)) * PEEL_BEAT_MS;
        const elsewhere = [...then].find(([other, v]) => other !== k && v.things.includes(t));
        const fromHere = elsewhere?.[1].box ?? original ?? from;
        peeling.current.add(t);
        timers.current.push(
          window.setTimeout(() => {
            peeling.current.delete(t);
            setArrived((m) => m + 1);
          }, delay + PEEL_IN_MS),
        );
        peelGhosts.push({
          name: s.name,
          look: "artifact",
          type: STACK_KIND[s.kind ?? "spell"] ?? "Spell",
          fit: true,
          pt: "",
          art: s.art ? artUrl(s.art) : null,
          crop: s.crop ? artUrl(s.crop) : null,
          faceDown: false,
          known: false,
          cost: s.manaCost ?? null,
          side,
          // The copy itself, peeling on: the jump check follows it here.
          id: t,
          box: fromHere,
          origin: { x: 0, y: 0 },
          to,
          toOrigin: { x: 0, y: 0 },
          fade: false,
          delay,
          own: { frames: peelInFrames(fromHere, to, g.cardW, g.cardH), duration: PEEL_IN_MS },
          waits: true,
          mark: true,
          zIndex: LEVEL.stackPeel,
          stack: whole
            ? {
                low: artUrl(s.art),
                high: closeUpOf(artUrl(s.art)),
                whose: side === "viewer" ? " bf-stack-mine" : " bf-stack-theirs",
              }
            : undefined,
        });
        changes.push({ at: delay + PEEL_IN_MS, by: 1 });
        if (!elsewhere) pulseMaker(delay, s.copyOf);
      });
      if (changes.length > 0) tickMany(el0, fresh ? 1 : had, changes);
      continue;
    }
    // One resolved, or went to a card of its own: the number drops as it
    // breaks off (after the resolve glow, for one that resolved).
    if (had > n && !still0 && el0) {
      const resolvedOff = (was?.things ?? []).some(
        (t) => !things.includes(t) && !keyed.some(({ s: o }) => o.things?.includes(t)),
      );
      tickMany(el0, had, [{ at: resolvedOff ? RESOLVE_MS : 0, by: n - had }]);
    }
  }
  if (peelGhosts.length > 0) setGhosts((list) => [...list, ...peelGhosts]);
  remember();
  const seen = new Set(before.stack.flatMap((was) => [was.s.id, ...(was.s.members ?? [])]));
  // Spec 0079 (Q3 B) -- an "xN" copy card's number: up as more copies peel
  // onto it, down as each resolves (the one resolving breaks off it).
  const wasCount = new Map<string, number>();
  for (const was of before.stack) {
    const n = was.s.count ?? 1;
    for (const id of [was.s.id, ...(was.s.members ?? [])]) wasCount.set(id, n);
  }
  const peels: Ghost[] = [];
  const spots = spotsNow;
  const still = reducedMotion();
  /** Out of its card, up off the table in a short arc, growing to the stack card's size (520 ms). */
  const riseOff = (
    el: HTMLElement,
    from: Box,
    to: Box,
    delay: number,
    arrived: () => void,
    paid = false,
  ) => {
    const k0 = from.h / g.cardH;
    // Spec 0184 (E7 b) -- from the ability's own paying card: solid all the
    // way, a short glide with a slight grow (no rise out of nothing).
    const lift = g.cardH * (paid ? 0.08 : 0.4);
    const at = (f: number) =>
      `translate3d(${from.x + (to.x - from.x) * f}px, ${
        from.y + (to.y - from.y) * f - Math.sin(Math.PI * f) * lift
      }px, 0) scale(${k0 + (to.scale - k0) * f})`;
    const rise = el.animate(
      [0, 0.15, 0.35, 0.5, 0.65, 0.85, 1].map((f) => ({
        offset: f,
        transform: at(f),
        opacity: f === 0 && !paid ? 0 : 1,
      })),
      {
        duration: RISE_MS,
        delay,
        easing: EASE.spark,
        fill: "backwards",
      },
    );
    // (A test's stand-in animation may have no promise.)
    const done = rise.finished as Promise<Animation> | undefined;
    if (done !== undefined) void done.then(arrived, arrived);
  };
  /**
   * Spec 0088 (Q1 A) -- where the middle back of the other player's fan
   * was drawn (the card they cycled left from there: spec 0072's rule, by
   * place only, never an id).
   */
  const middleBack = (seat: number): Box | undefined => {
    const backs = [...before.at.keys()].filter((k) => k.startsWith(`hidden-hand:${seat}:`));
    if (backs.length === 0) return undefined;
    return before.at.get(`hidden-hand:${seat}:${Math.floor((backs.length - 1) / 2)}`)?.box;
  };
  const resolvedNow = before.stack.some((e) => !(stack ?? []).some((x) => x.id === e.s.id));
  /**
   * Spec 0088 (Q1 A) -- a trigger whose card is in a graveyard or exile
   * tile: once the card has landed there (its fate off the table, or its
   * drop out of a hand, when it went there now), the tile glows and the
   * card rises out of it and is shown (0074's rise and show); the trigger
   * lifts off it while it is shown; the card sinks back. The shown card is
   * a ghost of the board (a click hurries it). Returns the shown card's
   * box, and when the trigger lifts (after the board's own hold).
   */
  // Two triggers of one card (both of a creature's "dies" triggers): one
  // card shown, both lift off it.
  const shownNow = new Map<string, { box: Box; lift: number }>();
  const showTrigger = (s: StackView, ghosts: Ghost[]): { box: Box; lift: number } | undefined => {
    const sf = s.showFrom;
    if (!sf) return undefined;
    const already = shownNow.get(sf.card);
    if (already) return already;
    const anchor = anchors(g)[`${sf.side}:${sf.zone}` as AnchorId];
    const lead = resolvedNow ? RESOLVE_MS : 0;
    const land =
      sf.came === null
        ? 0
        : sf.came === "hand"
          ? lead + DISCARD_MS
          : lead + fateMs(sf.came) + MOVE_MS;
    const wait = holdLeft() + land;
    const centred = { x: 0.5, y: 0.5 };
    const tile: Pose = { x: anchor.x, y: anchor.y, r: 0, s: AT_ZONE_SCALE, o: 1 };
    const spot = besideTile(g.rail.x, g.height, anchor.y);
    const at = boxAt(anchor, g);
    ghosts.push({
      name: sf.face.name,
      look: lookOf(sf.face.kind, sf.face.types),
      type: shortType(sf.face.types),
      pt: figure(sf.face),
      art: sf.face.art ? artUrl(sf.face.art) : null,
      crop: sf.face.crop ? artUrl(sf.face.crop) : null,
      faceDown: sf.face.faceDown,
      known: sf.face.known,
      side: sf.side,
      id: `show:${sf.card}`,
      box: at,
      origin: centred,
      to: at,
      toOrigin: centred,
      fade: false,
      delay: wait,
      own: {
        frames: showFrames(tile, spot, tile, g.cardW, g.cardH, centred, sf.zone, null),
        duration: SHOW_MS,
      },
      waits: true,
      zIndex: LEVEL.pileFlight,
    });
    // The tile glows while its card is shown: up 0.2 s, held, then down from
    // paced(T[120]) before the show ends to paced(T[300]) after it -- 0.42 s of
    // canvas time, about 0.53 s at the table's pace (PACE 1.25). The canvas
    // said 0.3 s down; the longer fade is kept (owner 2026-12-07, noted in
    // spec 0088).
    const tileEl =
      typeof document === "undefined"
        ? null
        : document.querySelector<HTMLElement>(`[data-rise-from="${s.riseFrom}"]`);
    if (tileEl && typeof tileEl.animate === "function") {
      const lit = SHADOW.riseTileLit;
      const dark = `0 0 0 0 ${tint(COLOUR.gold, 0)}, 0 0 0 ${tint(COLOUR.gold, 0)}, inset 0 0 0 ${tint(COLOUR.gold81b, 0)}`;
      const total = SHOW_MS + paced(T[300]);
      tileEl.animate(
        [
          { offset: 0, boxShadow: dark },
          { offset: T[200] / total, boxShadow: lit },
          { offset: (SHOW_MS - paced(T[120])) / total, boxShadow: lit },
          { offset: 1, boxShadow: dark },
        ],
        { duration: total, delay: wait, easing: "linear" },
      );
    }
    const w = g.cardW * SHOW_SCALE;
    const h = g.cardH * SHOW_SCALE;
    const shown = {
      box: { x: spot.x - w / 2, y: spot.y - h / 2, w, h, scale: 1, rotation: 0, z: 0 },
      lift: land + SHOW_RISE_MS + SHOW_LIFT_AT,
    };
    shownNow.set(sf.card, shown);
    return shown;
  };
  (stack ?? []).slice(0, spots.length).forEach((s, i) => {
    if (handledKeys.has(s.id)) return;
    const el0 = stackEls.current.get(s.id);
    // Spec 0079 (Q2 A, Q3 B) -- a copied spell peels off the original
    // stack card, see-through, and settles in front of it, solid, its
    // gold mark growing in; more copies of a storm peel onto the same
    // card one after another, its "xN" counting up as each lands.
    const copyOf = s.copy && s.copyOf ? s.copyOf : null;
    const j = copyOf
      ? (stack ?? []).findIndex((e) => e.id === copyOf || e.members?.includes(copyOf))
      : -1;
    const before0 = [s.id, ...(s.members ?? [])].map((id) => wasCount.get(id) ?? 0);
    const had =
      seen.has(s.id) || (s.members ?? []).some((id) => seen.has(id)) ? Math.max(...before0) : 0;
    const n = s.count ?? 1;
    if (copyOf && j >= 0 && j < spots.length && n > had && !still && el0) {
      const from = spots[j]!;
      const to = spots[i]!;
      const fresh = had === 0;
      const side = s.seat === undefined || s.seat === viewerSeat ? "viewer" : "opponent";
      const whole = drawnWhole(s, to.scale);
      if (fresh && typeof el0.animate === "function") {
        arriving.current.set(s.id, Infinity);
        const run = el0.animate(peelInFrames(from, to, g.cardW, g.cardH), {
          duration: PEEL_IN_MS,
          easing: "linear",
          fill: "backwards",
        });
        const landed = () => {
          arriving.current.set(s.id, 0);
          setArrived((k) => k + 1);
        };
        const done = run.finished as Promise<Animation> | undefined;
        if (done !== undefined) void done.then(landed, landed);
        timers.current.push(window.setTimeout(landed, PEEL_IN_MS * 20));
        const mark = el0.querySelector<HTMLElement>(".bf-mark-copy");
        if (mark && typeof mark.animate === "function")
          mark.animate(markFrames(), {
            duration: MARK_GROW_MS,
            delay: PEEL_MARK_AT,
            easing: "linear",
            fill: "backwards",
          });
      }
      // The rest, each its own see-through card peeling onto it.
      const first = fresh ? 1 : had;
      const changes: BadgeChange[] = [];
      for (let c = first; c < n; c++) {
        const delay = (c - first + (fresh ? 1 : 0)) * PEEL_BEAT_MS;
        peels.push({
          name: s.name,
          look: "artifact",
          type: STACK_KIND[s.kind ?? "spell"] ?? "Spell",
          fit: true,
          pt: "",
          art: s.art ? artUrl(s.art) : null,
          crop: s.crop ? artUrl(s.crop) : null,
          faceDown: false,
          known: false,
          cost: s.manaCost ?? null,
          side,
          id: `peel:${s.id}:${c}`,
          box: from,
          origin: { x: 0, y: 0 },
          to,
          toOrigin: { x: 0, y: 0 },
          fade: false,
          delay,
          own: { frames: peelInFrames(from, to, g.cardW, g.cardH), duration: PEEL_IN_MS },
          waits: true,
          mark: true,
          zIndex: LEVEL.stackWaiting,
          stack: whole
            ? {
                low: artUrl(s.art),
                high: closeUpOf(artUrl(s.art)),
                whose: side === "viewer" ? " bf-stack-mine" : " bf-stack-theirs",
              }
            : undefined,
        });
        changes.push({ at: delay + PEEL_IN_MS, by: 1 });
      }
      if (changes.length > 0) tickMany(el0, fresh ? 1 : had, changes);
      return;
    }
    // Spec 0079 (Q3 B) -- one of an "xN" copy card resolved: the number
    // drops as it breaks off (the resolve glow, then its motes).
    if (s.copy && had > n && !still && el0) {
      tickMany(el0, had, [{ at: RESOLVE_MS, by: n - had }]);
      return;
    }
    if (seen.has(s.id) || s.id === hiddenStack || quietStack?.has(s.id)) return;
    const el = stackEls.current.get(s.id);
    // Spec 0086, Amendment 1 -- its picture in the rail came with this
    // very board (the initiative taken and its venture at once, the
    // dungeon entered with its first room): it is there now, so the
    // trigger rises from it instead of sliding in.
    if (
      !still &&
      !rose.current.has(s.id) &&
      !s.copy &&
      (s.kind === "trigger" || s.kind === "ability") &&
      !!s.riseFrom &&
      !reducedMotion() &&
      el &&
      railBox(s) !== undefined
    ) {
      rose.current.add(s.id);
      el.style.animation = "none";
      if (typeof el.getAnimations === "function")
        for (const a of el.getAnimations())
          if (typeof CSSAnimation !== "undefined" && a instanceof CSSAnimation) a.cancel();
    }
    const rises = rose.current.has(s.id);
    const ms = still ? 0 : rises ? RISE_MS : STACK_IN_MS;
    // Spec 0088 (owner Q1 A) -- a trigger of a card in a graveyard or exile
    // tile lifts off it once it has risen and been shown; an ability of a
    // card the other player cycled lifts off the middle of their fan.
    const shown = rises && !still && s.showFrom ? showTrigger(s, peels) : undefined;
    const theirBack =
      rises && s.fromTheirHand !== undefined ? middleBack(s.fromTheirHand) : undefined;
    const paid = paidFrom(s);
    if (paid) payRise.current = null;
    const from =
      paid ??
      shown?.box ??
      theirBack ??
      (s.source ? sourceBox(s.source) : s.leftFrom ? sourceBox(s.leftFrom) : undefined) ??
      railBox(s);
    const to = spots[i]!;
    // Arrived when its own animation ends (a click's hurry, or the jump
    // tool's slow motion, move that end too); a timer in case none runs.
    const arrived = () => {
      if (!arriving.current.has(s.id)) return;
      arriving.current.set(s.id, 0);
      setArrived((n) => n + 1);
    };
    const sliding =
      !still && !rises && el && typeof el.getAnimations === "function"
        ? el.getAnimations().find((a) => a instanceof CSSAnimation)
        : undefined;
    // Spec 0086 -- fights still to play (this update's own, started just
    // above, or an older wave's): a card that arrives with them waits until
    // their blows have landed. A trigger the hit caused (the monarch's, a
    // "deals combat damage" trigger) never rises before the hit.
    const hold = (still ? 0 : holdLeft()) + (shown?.lift ?? 0);
    if (sliding && hold > 0) sliding.effect?.updateTiming({ delay: hold, fill: "backwards" });
    arriving.current.set(s.id, still ? 0 : Infinity);
    timers.current.push(
      window.setTimeout(arrived, hold + (sliding || (rises && el?.animate) ? ms * 20 : ms + 16)),
    );
    if (sliding) void sliding.finished.then(arrived, arrived);
    if (!rises || !from || !el || typeof el.animate !== "function") return;
    // Spec 0088 (Q1 A) -- a trigger of the spell being cast (cascade) lifts
    // off that spell: when the spell is still flying onto the stack (it
    // arrived with this very board), the trigger waits, unseen, until the
    // spell has landed, then lifts off it there.
    const spellOf = s.riseFrom?.startsWith("spell:")
      ? (stack ?? []).find((e) => e.kind === "spell" && e.card === s.riseFrom!.slice(6))
      : undefined;
    // Out of the spell's own card: from its middle, small (the canvas: a
    // box 0.42 of a table card at the spell's centre), growing to its place.
    const outOf = (spell: Box): Box => {
      const w = g.cardW * CASCADE_FROM;
      const h = g.cardH * CASCADE_FROM;
      return {
        x: spell.x + spell.w / 2 - w / 2,
        y: spell.y + spell.h / 2 - h / 2,
        w,
        h,
        scale: 1,
        rotation: 0,
        z: 0,
      };
    };
    if (spellOf && spellOf.id === hiddenStack) {
      const unseen = el.animate([{ opacity: 0 }, { opacity: 0, offset: 0.9 }, { opacity: 1 }], {
        duration: SPELL_WAIT_MS,
        id: "await-spell",
      });
      const lift = () => {
        if (unseen.playState !== "running") return;
        unseen.cancel();
        const off = railBox(s);
        if (off) riseOff(el, outOf(off), to, 0, arrived);
        else arrived();
      };
      const others = afterLanding.current.get(spellOf.id) ?? [];
      afterLanding.current.set(spellOf.id, [...others, lift]);
      return;
    }
    riseOff(el, spellOf ? outOf(from) : from, to, hold, arrived, paid !== undefined);
  });
  if (peels.length > 0) setGhosts((list) => [...list, ...peels]);
}
