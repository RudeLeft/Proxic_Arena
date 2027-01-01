// What is drawn now, and one step of a glide, a badge, many cards and a tile.

import type { Place } from "../board/sizes";
import { MOVE_MS } from "./motion";
import { type BadgeChange, badgeFrames, badgeSpells } from "../board/piles";
import { type TileChange, tileFrames, tileSpells } from "./graves";
import type { Figure } from "../card/SizeFigure";
import type { Hue, Look } from "../card/CardFace";

/**
 * A slot's own card button: its child, or, for a
 * flyer, its bobbing wrapper's (`.bf-flight`).
 */
export const SLOT_CARD = ":scope > .bf-card, :scope > .bf-flight > .bf-card";

/** Enough of a card to draw it on its way out, after it has left. */
export interface Drawn {
  name: string;
  /** The words name stickers put in its name. */
  nameStickers?: readonly string[] | undefined;
  look: Look;
  type: string;
  pt: string;
  art: string | null;
  /** The art crop's URL, drawn in the art window instead of zooming into `art`. */
  crop?: string | null;
  faceDown: boolean;
  known?: boolean;
  /** Its mana cost, drawn as symbols (hand and stack cards only). */
  cost?: string | null;
  /** Lower or higher than printed right now (Forge's reckoning). */
  costChange?: "down" | "up" | null;
  /** The cost before the name: a hand card's right side is under the next card. */
  costFirst?: boolean;
  /** A stack card's look: its name fits its bar (CardFace's `fit`). */
  fit?: boolean;
  /** Its rules text, for a card with no picture (CardFace's `text`). */
  text?: string | null | undefined;
  /** A trigger or ability with no picture: drawn as the stack's plaque, `text` its words. */
  plaque?: boolean;
  /** A table card with no picture: its name on its colour (CardFace's `hue`). */
  hue?: Hue | undefined;
  /** A token: an engraved plate in place of its name on its colour (CardFace's `engraved`). */
  engraved?: boolean | undefined;
  /** A flipped card: its picture upside down (CardFace's `flipped`). */
  flipped?: boolean | undefined;
  side: Place;
  /** A permanent on the table (not a hand card): it can be defeated or exiled. */
  table?: boolean;
  /** The next card covers its right side (CardFace's `covered`). */
  covered?: boolean | undefined;
  /** Its number, counting and tinted (a permanent on the table). */
  figure?: Figure | undefined;
  /**
   * A Room on the table: unlocking a door renames it, and
   * only that half's door opens (RoomDoors) -- never the whole card's flip.
   */
  room?: boolean;
}

/** Neither gliding nor hovering: a slot's card is drawn in its own box. */
export const atRest = (slot: Element) =>
  !slot.classList.contains("bf-moving") && !slot.querySelector(":scope > .bf-flight.bf-fly");

/** Each card's latest Glide. */
export const gliding = new WeakMap<Element, Animation>();

/**
 * Run one Glide on a card's element: linear over MOVE_MS
 * (the easing is in the frames), lifted (a deeper shadow) while it travels.
 */
export function glide(element: HTMLElement, frames: Keyframe[], delay = 0, duration = MOVE_MS) {
  // Held at its first frame while it waits (a stolen creature, while its
  // gold line draws): otherwise the CSS settle would slide it there first
  // and the Glide would start by jumping it back.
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

/** Each number's tick still playing: what it is owed, and on which movement. */
const ticking = new WeakMap<Element, { run: Animation; changes: readonly BadgeChange[] }>();

/**
 * A number changing as its cards land and lift off: the one React drew says
 * the newest; until the last change it is hidden, and each number before it
 * is held over it, from `start` cards, as a copy shown only for its own
 * stretch of time (popping as it begins). All of it is one length of time,
 * on the board's animation clock, so a click hurries it with the cards. The
 * copies are the page's own, gone with their animation. A tick cut short by
 * a newer one hands over what it still owed.
 */
function tickNumber(
  host: HTMLElement,
  name: string,
  mark: string,
  start: number,
  changes: readonly BadgeChange[],
) {
  const badge = host.querySelector<HTMLElement>(`:scope > .${name}:not(.${name}-was)`);
  const old = badge ? ticking.get(badge) : undefined;
  const played = Number(old?.run.currentTime ?? Infinity);
  const owed = (old?.changes ?? []).flatMap((c) =>
    c.at > played ? [{ ...c, at: c.at - played }] : [],
  );
  old?.run.cancel();
  for (const was of host.querySelectorAll(`:scope > .${name}-was`)) was.remove();
  const all = [...owed, ...changes];
  const total = Math.max(...all.map((c) => c.at));
  if (total <= 0) return;
  const spells = badgeSpells(start - owed.reduce((n, c) => n + c.by, 0), all);
  spells.forEach((spell, i) => {
    if (spell.n < 2) return;
    const frames = badgeFrames(spell, total, i === 0);
    if (i === spells.length - 1) {
      if (!badge) return;
      const run = badge.animate(frames, { duration: total, easing: "linear" });
      ticking.set(badge, { run, changes: all });
      const over = () => {
        if (ticking.get(badge)?.run === run) ticking.delete(badge);
      };
      run.onfinish = over;
      run.oncancel = over;
      return;
    }
    const held = document.createElement("span");
    held.className = `${name} ${name}-was`;
    held.textContent = `×${spell.n}`;
    held.dataset[mark] = String(spell.n);
    held.style.opacity = "0";
    host.appendChild(held);
    const run = held.animate(frames, { duration: total, easing: "linear" });
    const gone = () => held.remove();
    run.onfinish = gone;
    run.oncancel = gone;
  });
}

/** A pile's "×N". */
export function tickBadge(slot: HTMLElement, start: number, changes: readonly BadgeChange[]) {
  const card = slot.querySelector<HTMLElement>(SLOT_CARD);
  if (card && typeof card.animate === "function")
    tickNumber(card, "bf-pile", "pileWas", start, changes);
}

/** A stack card's "×N" (a storm's copies), as copies peel onto it and resolve off it. */
export function tickMany(slot: HTMLElement, start: number, changes: readonly BadgeChange[]) {
  const tag = slot.querySelector<HTMLElement>(":scope > .bf-stack-tag");
  if (tag && typeof tag.animate === "function")
    tickNumber(tag, "bf-stack-many", "manyWas", start, changes);
}

/**
 * A plate tile's number (the library's, a graveyard's, exile's)
 * changing as its cards leave and land, as a pile's badge does:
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
  /** The newest number's run: the tile's run (a board that comes while it ticks carries it over). */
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
