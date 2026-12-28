// The piles' fans opening and closing.

import { UI_BASE_HEIGHT } from "../board/uiScale";
import { COLOUR } from "../look/colours";
import { EASE, SHADOW, T } from "../look/lookValues";
import {
  closeFrames,
  FAN_CLOSE_MS,
  FAN_FLOAT_MS,
  FAN_GLOW_MS,
  FAN_MORE_MS,
  FAN_RISE_MS,
  FAN_SINK_MS,
  FAN_TICK_MS,
  FAN_WAIT,
  morePopFrames,
  riseFrames,
  sinkFrames,
  TILE_PULSE_MS,
} from "../board/FanCards";
import type { FanCard, FanMore } from "../board/pileFan";
import type { Side } from "../board/sizes";
import type { Box, Geometry } from "../board/layoutTypes";
import { type AnchorId, AT_ZONE_SCALE, MOVE_MS, type Point } from "./motion";
import { RESOLVE_MS } from "./boardTimes";

/**
 * Spec 0087 -- the fans as the board before drew them: the cards, where each
 * stood, its look (a copy of its element), the pile cards then, and where
 * each card that left a fan and no pile last stood (a card cast for free a
 * board later -- a suspended one at 0 -- still rises from there).
 */
export interface FanBefore {
  fans: readonly FanCard[];
  boxes: Map<string, Box>;
  clones: Map<string, HTMLElement>;
  piles: ReadonlySet<string>;
  gone: Map<string, { box: Box; at: number }>;
  /** Spec 0106 -- the sides whose fan had a "+N". */
  more: ReadonlySet<Side>;
}
/** How long a card gone from a fan is still risen from there. */
export const FAN_GONE_MS = 10_000; // not paced: a limit (spec 0106)
/** A card new to its pile waits for this after what the board brings there has landed. */
const FAN_AFTER_LAND_MS = T[150]; // not paced: a wait (spec 0106)

/**
 * Spec 0087 (the canvas's movements) -- once per board, on the board's clock
 * (a click hurries every part, A-00):
 *   - a card that may now be used rises out of its tile into its place in
 *     the fan (0.45 s), once what the board brings to that tile has landed
 *     (Stomp's card on its adventure, Think Twice into the graveyard), its
 *     glow swelling as it lands and the tile pulsing as it leaves;
 *   - one that no longer may, and is still in its pile, sinks back into its
 *     tile (its look as it was, shrinking and fading there);
 *   - the others glide to their new places: the fan closes the gap;
 *   - a suspended card's time badge pops to its new number as its upkeep
 *     trigger resolves, a rising -N above it.
 * Under reduced motion none of this runs (the effect's caller skips it).
 */
export function playFans({
  fans,
  more = [],
  was,
  boxes,
  piles,
  cards,
  rail,
  where,
  g,
  hold,
  resolved,
  landed,
}: {
  fans: readonly FanCard[];
  /** Spec 0106 -- each side's "+N" now. */
  more?: readonly FanMore[];
  was: FanBefore;
  boxes: ReadonlyMap<string, Box>;
  piles: ReadonlySet<string> | undefined;
  cards: HTMLElement | null;
  rail: HTMLElement | null;
  where: Record<AnchorId, Point>;
  g: Geometry;
  hold: number;
  resolved: boolean;
  landed: (tile: string) => number;
}) {
  if (!cards) return;
  const k = g.height / UI_BASE_HEIGHT;
  const wasCards = new Map(was.fans.map((c) => [c.id, c]));
  const tileScale = (box: Box) => (g.cardH * AT_ZONE_SCALE) / Math.max(1, box.h);
  const settle = hold + (resolved ? RESOLVE_MS : 0);
  // Spec 0087 -- when each tile's first card rises out of it (its glow waits for that).
  const firstRise = new Map<string, number>();
  // Spec 0106 -- when each side's last new card has risen (a new "+N" pops in then).
  const risen = new Map<Side, number>();
  for (const card of fans) {
    const el = cards.querySelector<HTMLElement>(`:scope > [data-fan-card="${card.id}"]`);
    const box = boxes.get(card.id);
    if (!el || !box || typeof el.animate !== "function") continue;
    const tile = `${card.side}:${card.zone}` as AnchorId;
    const old = was.boxes.get(card.id);
    const prior = wasCards.get(card.id);
    if (!old) {
      // New to its pile this board: once it has landed there.
      const fresh = !was.piles.has(card.id);
      const delay = Math.max(
        hold,
        landed(tile) + (landed(tile) > 0 ? FAN_AFTER_LAND_MS : 0),
        fresh ? settle + MOVE_MS + FAN_AFTER_LAND_MS : 0,
      );
      if (card.how !== "suspended")
        firstRise.set(tile, Math.min(firstRise.get(tile) ?? Infinity, delay));
      risen.set(card.side, Math.max(risen.get(card.side) ?? 0, delay + FAN_RISE_MS));
      el.animate(riseFrames(where[tile], box, tileScale(box)), {
        duration: FAN_RISE_MS,
        delay,
        easing: "ease-in-out",
        fill: "backwards",
      });
      // Spec 0099 (Q2b) -- not drawn until it rises (after the rise, so it wins).
      if (delay > 0) el.animate(FAN_WAIT, { duration: delay, easing: "linear" });
      const face = el.querySelector<HTMLElement>(":scope > .bf-fan-face");
      if (face && card.how !== "suspended" && typeof face.animate === "function")
        face.animate(FAN_SWELL, {
          duration: FAN_GLOW_MS,
          delay: delay + FAN_RISE_MS * 0.6,
          easing: "ease-in-out",
        });
      const plate = rail?.querySelector<HTMLElement>(`[data-zone-tile="${tile}"]`);
      if (plate && card.how !== "suspended" && typeof plate.animate === "function")
        plate.animate(TILE_PULSE, { duration: TILE_PULSE_MS, delay, easing: "ease-in-out" });
    } else if (Math.abs(old.x - box.x) > 0.5 || Math.abs(old.y - box.y) > 0.5) {
      el.animate(closeFrames(old, box), {
        duration: FAN_CLOSE_MS,
        delay: hold,
        easing: "ease-in-out",
        fill: "backwards",
      });
    }
    // Spec 0087 (3) -- the time badge ticks as its upkeep trigger resolves.
    if (prior && prior.time !== null && card.time !== null && card.time !== prior.time) {
      const badge = el.querySelector<HTMLElement>(":scope > .bf-fan-time");
      const n = badge?.querySelector<HTMLElement>(":scope > .bf-fan-time-n");
      if (badge && n && typeof badge.animate === "function") {
        const held = document.createElement("span");
        held.className = "bf-fan-time-n bf-fan-time-was";
        held.textContent = String(prior.time);
        held.dataset["timeWas"] = String(prior.time);
        badge.appendChild(held);
        const keep = held.animate([{ opacity: 1 }, { opacity: 1 }], {
          duration: Math.max(1, settle),
        });
        const drop = () => held.remove();
        keep.onfinish = drop;
        keep.oncancel = drop;
        n.animate([{ opacity: 0 }, { opacity: 0 }], { duration: Math.max(1, settle) });
        badge.animate(TIME_POP, { duration: FAN_TICK_MS, delay: settle, easing: "ease-out" });
        const by = card.time - prior.time;
        const float = document.createElement("span");
        float.className = `bf-fan-float ${by < 0 ? "bf-fan-float-down" : "bf-fan-float-up"}`;
        float.textContent = by < 0 ? `\u2212${-by}` : `+${by}`;
        float.dataset["fanFloat"] = card.id;
        const b = badge.getBoundingClientRect();
        const root = cards.getBoundingClientRect();
        const scale = cards.offsetWidth > 0 ? root.width / cards.offsetWidth || 1 : 1;
        float.style.left = `${(b.left + b.width / 2 - root.left) / scale}px`;
        float.style.top = `${(b.top - root.top) / scale}px`;
        float.style.fontSize = `${Math.round(30 * k)}px`;
        float.style.opacity = "0";
        cards.appendChild(float);
        const run = float.animate(floatFrames(34 * k), {
          duration: FAN_FLOAT_MS,
          delay: settle,
          easing: "ease-out",
        });
        const gone = () => float.remove();
        run.onfinish = gone;
        run.oncancel = gone;
      }
    }
  }
  // The tiles' glow follows the cards: a tile that starts glowing stays dark
  // until its first card rises out of it (not while the spell that did it
  // is still on the stack); one that stops stays lit until its last card has
  // sunk back in.
  const lit = (list: readonly FanCard[]) =>
    new Set(list.filter((c) => c.how !== "suspended").map((c) => `${c.side}:${c.zone}`));
  const litNow = lit(fans);
  const litWas = lit(was.fans);
  for (const tile of new Set([...litNow, ...litWas])) {
    if (litNow.has(tile) === litWas.has(tile)) continue;
    const plate = rail?.querySelector<HTMLElement>(`[data-zone-tile="${tile}"]`);
    if (!plate || typeof plate.animate !== "function") continue;
    const until = litNow.has(tile) ? (firstRise.get(tile) ?? hold) : hold + FAN_SINK_MS;
    if (until <= 0) continue;
    const look = litNow.has(tile) ? TILE_DARK : TILE_LIT;
    plate.animate([look, look], { duration: until });
  }
  // Back into its tile: no longer usable, still in its pile.
  const nowIds = new Set(fans.map((c) => c.id));
  for (const prior of was.fans) {
    if (nowIds.has(prior.id) || !piles?.has(prior.id)) continue;
    const box = was.boxes.get(prior.id);
    const clone = was.clones.get(prior.id);
    if (!box || !clone) continue;
    const ghost = clone.cloneNode(true) as HTMLElement;
    ghost.classList.add("bf-fan-leaving");
    ghost.removeAttribute("data-fan-card");
    ghost.removeAttribute("data-rise-from");
    ghost.dataset["fanLeaving"] = prior.id;
    for (const b of ghost.querySelectorAll<HTMLElement>("[data-object-id]")) {
      b.dataset["ghostOf"] = b.dataset["objectId"] ?? "";
      b.removeAttribute("data-object-id");
      b.setAttribute("tabindex", "-1");
    }
    cards.appendChild(ghost);
    if (typeof ghost.animate !== "function") {
      ghost.remove();
      continue;
    }
    const run = ghost.animate(
      sinkFrames(box, where[`${prior.side}:${prior.zone}` as AnchorId], tileScale(box)),
      { duration: FAN_SINK_MS, delay: hold, easing: "ease-in", fill: "both" },
    );
    const gone = () => ghost.remove();
    run.onfinish = gone;
    run.oncancel = gone;
  }
  // Spec 0106 -- a fan that has just gone past its places: its "+N" pops in
  // once the side's new cards have risen (the canvas: a 0.35 s pop after
  // the fan), never ahead of them; a "+N" that was there stays as it is.
  for (const m of more) {
    if (was.more.has(m.side)) continue;
    const el = cards.querySelector<HTMLElement>(`:scope > [data-fan-more="${m.side}"]`);
    if (!el || typeof el.animate !== "function") continue;
    const delay = Math.max(hold, risen.get(m.side) ?? 0);
    el.animate(morePopFrames(m.box), {
      duration: FAN_MORE_MS,
      delay,
      easing: EASE.backOut,
      fill: "backwards",
    });
  }
}

/** The glow swelling as a card lands in the fan (the canvas: 0.42, up to 0.92, back). */
const FAN_SWELL: Keyframe[] = [
  { boxShadow: SHADOW.fanSwell },
  { boxShadow: SHADOW.fanSwellPeak },
  { boxShadow: SHADOW.fanSwell },
];
/** A tile's look while its glow waits for its card to rise (game.css .gs-zone), and while it waits for one to sink. */
const TILE_DARK: Keyframe = { boxShadow: "none", borderColor: COLOUR.slate18 };
const TILE_LIT: Keyframe = {
  boxShadow: SHADOW.zoneZonePlayable,
  borderColor: COLOUR.gold81,
};
/** A tile pulsing as a card rises out of it. */
const TILE_PULSE: Keyframe[] = [
  { boxShadow: SHADOW.tilePulse },
  { boxShadow: SHADOW.tilePulsePeak },
  { boxShadow: SHADOW.tilePulse },
];
/** The time badge's pop (the canvas: up to 1.45, 0.3 s). */
const TIME_POP: Keyframe[] = [
  { transform: "scale(1)" },
  { transform: "scale(1.45)", offset: 0.4 },
  { transform: "scale(1)" },
];
/** A rising -N: in, up, out. */
function floatFrames(rise: number): Keyframe[] {
  return [
    { opacity: 0, transform: "translate(-50%, -50%) translateY(0)" },
    { opacity: 1, transform: `translate(-50%, -50%) translateY(${-rise * 0.35}px)`, offset: 0.2 },
    { opacity: 1, transform: `translate(-50%, -50%) translateY(${-rise * 0.8}px)`, offset: 0.7 },
    { opacity: 0, transform: `translate(-50%, -50%) translateY(${-rise}px)` },
  ];
}
