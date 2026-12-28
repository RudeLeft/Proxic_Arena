// How a card at rest moves: flyers hover, new creatures sleep, glows breathe.

import type { CSSProperties } from "react";
import { ZZ_GAP_MS } from "./breathMotion";
import type { BoardCard } from "../board/boardTypes";

/**
 * Owner 2026-11-01 (item 3) -- a creature that flies, untapped and face up:
 * it hovers over the table. A tapped one rests (the board's 5-degree tilt).
 */
export function flies(card: BoardCard): boolean {
  return (
    !card.tapped &&
    !card.faceDown &&
    (card.keywords ?? []).some((k) => k.toLowerCase() === "flying")
  );
}

/** Came in this turn and cannot attack yet: not with haste. */
/** Spec 0178 -- haste matters this turn (the worker's `hasty`): its sigil stands where the zZz would. */
export function hasty(card: BoardCard): boolean {
  return card.hasty === true && !card.faceDown && !sick(card);
}

export function sick(card: BoardCard): boolean {
  return (
    card.sick === true &&
    // Spec 0256 (item 4): one that is attacking already is.
    !card.attacking &&
    !card.faceDown &&
    !(card.keywords ?? []).some((k) => k.toLowerCase() === "haste")
  );
}

/** Each card out of step with the next, so a row does not move in unison. */
export function motionDelay(id: string): CSSProperties {
  return { animationDelay: `-${hoverOffset(id)}ms` };
}
function hoverOffset(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 5000;
  return h;
}
/**
 * Spec 0092 (3) -- the k-th z of a sick creature: its card's own point in
 * the loop (none when in step, above ZZ_SYNC_AT), and k thirds of the loop
 * on, so the three z's never meet.
 */
export function zzDelay(id: string, k: number, inStep: boolean): CSSProperties {
  return { animationDelay: `-${(inStep ? 0 : hoverOffset(id)) + k * ZZ_GAP_MS}ms` };
}
/**
 * Spec 0090 (2) -- a card's glow layer: a flyer's breathes as the flyer's
 * glow always did (offset by its own point in the bob, as the card's one
 * animation list had it). Spec 0108: it hovers inside the flyer's one
 * bobbing wrapper (`.bf-flight`), never on its own clock.
 */
export function breathStyle(id: string, flyer: boolean): CSSProperties | undefined {
  return flyer ? { ["--breath-delay" as string]: `-${hoverOffset(id)}ms` } : undefined;
}
