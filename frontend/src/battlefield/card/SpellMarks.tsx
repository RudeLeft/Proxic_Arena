// Spec 0100 (owner 2026-11-17, deep dive 3, canvas "deep3-round2-1117") --
// what a spell's caster chose, drawn on the spell itself.
//
// Round 2 Q1 B: the X paid is a gold round medallion, "X=6", on the card's
// top-right corner -- popped on the casting card, flown with it to the stack
// (CastingFlight), and kept on the stack card at 0.8 size until the spell
// leaves. Spec 0265 item 1 (Decision 132 Q1 B) replaced round 2 Q2 B's mode
// lines on the card: no words over its picture; the Next label and its note
// name the chosen modes, and the close-up lists every mode.

import { NOTCH_GAP } from "../casting/pointing";
import { UI_BASE_HEIGHT } from "../board/uiScale";
import { timesWord } from "../../base/words";

/** Round 2 Q1 B -- the X medallion on the stack card (0.8 the size it had on the casting card). */
export function XMedallion({ x, right }: { x: number; right: number }) {
  return (
    <span className="bf-xmed" data-x={x} style={{ right }}>
      X={x}
    </span>
  );
}

/** How far the medallion reaches past the card's right edge, in card heights (battlefield.css `.bf-xmed`). */
const XMED_OVER = 0.06;

/**
 * Spec 0266 item 5 (Decision 134 Q5) -- the medallion's `right` on a stack
 * card (in the card's own pixels): over its top-right corner, but its edge
 * 8 px (at 1080 high) short of the side column; nothing hangs over it.
 */
export function xmedRight(
  g: { cardW: number; cardH: number; height: number; rail: { x: number } },
  box: { x: number; scale: number },
): number {
  const clear = g.rail.x - (NOTCH_GAP * g.height) / UI_BASE_HEIGHT;
  return g.cardW - Math.min(g.cardW + XMED_OVER * g.cardH, (clear - box.x) / box.scale);
}

/** A spell's chosen modes, in the card's own words. */
export const chosenModes = (modes: readonly { text: string; chosen: boolean }[] | undefined) =>
  (modes ?? []).filter((m) => m.chosen).map((m) => m.text);

/**
 * Spec 0265 item 1 (Decision 132 Q1 B) -- a modal spell's chosen modes, one
 * line each with the mode gem, for its note; null for a spell without modes.
 */
export function modeLines(modes: readonly { text: string; chosen: boolean }[] | undefined) {
  const chosen = chosenModes(modes);
  return chosen.length > 0 ? chosen.map((m) => `◆ ${m}`).join("\n") : null;
}

/** The close-up's words for the extra costs (spec 0100, item 3): "Kicked", "Overloaded"... */
export function extraWords(extra: readonly string[] | undefined, kicks?: number): string[] {
  const words: Record<string, string> = {
    // Spec 0113 (W1-104, W1-107): "Kicked twice", "Kicked 3 times".
    kicked: kicks && kicks > 1 ? `Kicked ${timesWord(kicks)}` : "Kicked",
    overloaded: "Overloaded",
    evoked: "Evoked",
    entwined: "Entwined",
    escalated: "Escalated",
  };
  return (extra ?? []).map((e) => words[e] ?? e);
}
