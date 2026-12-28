// What is drawn now, and one step of a glide, a badge, many cards and a tile.

import { MOVE_MS } from "./motion";
import { type BadgeChange, badgeFrames, badgeSpells } from "../board/piles";
import { type TileChange, tileFrames, tileSpells } from "./graves";
import type { Figure } from "../card/SizeFigure";
import type { Hue, Look } from "../card/CardFace";

/**
 * Spec 0108, items 8/9 -- a slot's own card button: its child, or, for a
 * flyer, its bobbing wrapper's (`.bf-flight`).
 */
export const SLOT_CARD = ":scope > .bf-card, :scope > .bf-flight > .bf-card";

/** Enough of a card to draw it on its way out, after it has left. */
export interface Drawn {
  name: string;
  /** Spec 0218 (Q5 A) -- the words name stickers put in its name. */
  nameStickers?: readonly string[] | undefined;
  look: Look;
  type: string;
  pt: string;
  art: string | null;
  /** Spec 0051 -- the art crop's URL, drawn in the art window instead of zooming into `art`. */
  crop?: string | null;
  faceDown: boolean;
  known?: boolean;
  /** Its mana cost, drawn as symbols (hand and stack cards only). */
  cost?: string | null;
  /** Lower or higher than printed right now (Forge's reckoning). */
  costChange?: "down" | "up" | null;
  /** The cost before the name: a hand card's right side is under the next card. */
  costFirst?: boolean;
  /** Spec 0089 (Q6 A) -- a stack card's look: its name fits its bar (CardFace's `fit`). */
  fit?: boolean;
  /** Spec 0220 -- its rules text, for a card with no picture (CardFace's `text`). */
  text?: string | null | undefined;
  /** Spec 0266 item 9 -- a table card with no picture: its name on its colour (CardFace's `hue`). */
  hue?: Hue | undefined;
  /** Spec 0230 -- a flipped card: its picture upside down (CardFace's `flipped`). */
  flipped?: boolean | undefined;
  side: "viewer" | "opponent";
  /** A permanent on the table (not a hand card): it can be defeated or exiled. */
  table?: boolean;
  /** Spec 0078 -- its number, counting and tinted (a permanent on the table). */
  figure?: Figure | undefined;
  /**
   * Spec 0083 (15 A) -- a Room on the table: unlocking a door renames it, and
   * only that half's door opens (RoomDoors) -- never A-09's whole-card flip.
   */
  room?: boolean;
}

/** Neither gliding nor hovering: a slot's card is drawn in its own box. */
export const atRest = (slot: Element) =>
  !slot.classList.contains("bf-moving") && !slot.querySelector(":scope > .bf-flight.bf-fly");

/** Each card's latest Glide. */
export const gliding = new WeakMap<Element, Animation>();

/**
 * Phase 10 A-00 -- run one Glide on a card's element: linear over MOVE_MS
 * (the easing is in the frames), lifted (a deeper shadow) while it travels.
 */
export function glide(element: HTMLElement, frames: Keyframe[], delay = 0, duration = MOVE_MS) {
  // Held at its first frame while it waits (a stolen creature, while its
  // gold line draws): otherwise the CSS settle would slide it there first
  // and the Glide would start by jumping it back (seen in A-08's check).
  const animation = element.animate(frames, {
    duration,
    easing: "linear",
    delay,
    fill: delay > 0 ? "backwards" : "none",
  });
  element.classList.add("bf-moving");
  gliding.set(element, animation);
  // A Glide it set off again from may end later: the card is still in the air.
  const landed = () => {
    if (gliding.get(element) === animation) element.classList.remove("bf-moving");
  };
  animation.onfinish = landed;
  animation.oncancel = landed;
  return animation;
}

/**
 * Spec 0073 -- a pile's number changing as its cards land and lift off: the
 * badge React drew says the newest number; until the last change it is
 * hidden, and each number before it is held over it, from `start` cards, as
 * a copy shown only for its own stretch of time (popping as it begins). All
 * of it is one length of time, on the board's animation clock, so a click
 * hurries it with the cards. The copies are the page's own, gone with
 * their animation.
 */
export function tickBadge(slot: HTMLElement, start: number, changes: readonly BadgeChange[]) {
  const card = slot.querySelector<HTMLElement>(SLOT_CARD);
  if (!card || typeof card.animate !== "function") return;
  for (const old of card.querySelectorAll(":scope > .bf-pile-was")) old.remove();
  const total = Math.max(...changes.map((c) => c.at));
  const spells = badgeSpells(start, changes);
  const badge = card.querySelector<HTMLElement>(":scope > .bf-pile:not(.bf-pile-was)");
  spells.forEach((spell, i) => {
    if (spell.n < 2) return;
    const frames = badgeFrames(spell, total, i === 0);
    if (i === spells.length - 1) {
      badge?.animate(frames, { duration: total, easing: "linear" });
      return;
    }
    const held = document.createElement("span");
    held.className = "bf-pile bf-pile-was";
    held.textContent = `×${spell.n}`;
    held.dataset["pileWas"] = String(spell.n);
    held.style.opacity = "0";
    card.appendChild(held);
    const run = held.animate(frames, { duration: total, easing: "linear" });
    const gone = () => held.remove();
    run.onfinish = gone;
    run.oncancel = gone;
  });
}

/**
 * Spec 0079 (Q3 B) -- a stack card's "xN" (a storm's copies) changing as
 * copies peel onto it and resolve off it: spec 0073's ticking badge, on the
 * stack card's own number. On the board's animation clock.
 */
export function tickMany(slot: HTMLElement, start: number, changes: readonly BadgeChange[]) {
  const tag = slot.querySelector<HTMLElement>(":scope > .bf-stack-tag");
  if (!tag || typeof tag.animate !== "function") return;
  for (const old of tag.querySelectorAll(":scope > .bf-stack-many-was")) old.remove();
  const total = Math.max(...changes.map((c) => c.at));
  if (total <= 0) return;
  const spells = badgeSpells(start, changes);
  const badge = tag.querySelector<HTMLElement>(":scope > .bf-stack-many:not(.bf-stack-many-was)");
  spells.forEach((spell, i) => {
    const frames = badgeFrames(spell, total, i === 0);
    if (i === spells.length - 1) {
      badge?.animate(frames, { duration: total, easing: "linear" });
      return;
    }
    if (spell.n < 2) return;
    const held = document.createElement("span");
    held.className = "bf-stack-many bf-stack-many-was";
    held.textContent = `×${spell.n}`;
    held.dataset["manyWas"] = String(spell.n);
    held.style.opacity = "0";
    tag.appendChild(held);
    const run = held.animate(frames, { duration: total, easing: "linear" });
    const gone = () => held.remove();
    run.onfinish = gone;
    run.oncancel = gone;
  });
}

/**
 * Spec 0074 -- a plate tile's number (the library's, a graveyard's, exile's)
 * changing as its cards leave and land, as a pile's badge does (spec 0073):
 * the number drawn is the newest, hidden until the last change; each number
 * before it is held over it as the page's own copy, shown for its stretch,
 * popping as it starts. One length of time, on the board's animation clock.
 */
export function tickTile(n: HTMLElement, changes: readonly TileChange[]): Animation | undefined {
  if (typeof n.animate !== "function") return undefined;
  const tile = n.parentElement;
  if (!tile) return undefined;
  for (const old of tile.querySelectorAll(":scope > .gs-zone-was")) old.remove();
  const now = Number(n.textContent);
  if (!Number.isFinite(now)) return undefined;
  const start = now - changes.reduce((sum, c) => sum + c.by, 0);
  const total = Math.max(...changes.map((c) => c.at));
  const spells = tileSpells(start, changes);
  /** The newest number's run: the tile's run (spec 0099 Amendment 1 carries it over). */
  let own: Animation | undefined;
  spells.forEach((spell, i) => {
    const frames = tileFrames(spell, total, i === 0);
    if (i === spells.length - 1) {
      own = n.animate(frames, { duration: total, easing: "linear" });
      return;
    }
    const held = document.createElement("span");
    held.className = "gs-zone-n gs-zone-was";
    held.textContent = String(spell.n);
    held.dataset["zoneWas"] = String(spell.n);
    held.style.opacity = "0";
    n.after(held);
    const run = held.animate(frames, { duration: total, easing: "linear" });
    const gone = () => held.remove();
    run.onfinish = gone;
    run.oncancel = gone;
  });
  return own;
}
