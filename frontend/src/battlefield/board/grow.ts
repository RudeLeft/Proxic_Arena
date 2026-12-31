// How big the cards are this turn: up to 40% bigger while there is room.

import { kindOf } from "./membership";
import { layout } from "./layout";
import type { LayoutCard, LayoutInput, Viewport } from "./layoutTypes";
import { GROW_STEPS } from "./sizes";

/** Every other creature of [seat] attacks, and as many of the other side's block them. */
function inCombat(cards: readonly LayoutCard[], seat: number): LayoutCard[] {
  const creatures = cards.filter((c) => kindOf(c) === "creature" && c.attachedTo === null);
  const attackers = creatures.filter((c) => c.seat === seat).filter((_, i) => i % 2 === 0);
  const blockers = creatures.filter((c) => c.seat !== seat).slice(0, attackers.length);
  return cards.map((c) => {
    const nth = blockers.indexOf(c);
    if (attackers.includes(c)) return { ...c, attacking: true };
    return nth < 0 ? c : { ...c, blocking: true, blocks: attackers[nth]!.id };
  });
}

/**
 * The largest size above Normal at which both sides show every card whole, and
 * keep it through a fight, or undefined. One size for both, so a creature looks
 * as big as the one it fights.
 */
export function grownSize(input: LayoutInput, viewport: Viewport): number | undefined {
  // Asked as if no size came before, so a side can grow again.
  const fresh: LayoutInput = { ...input, previousLayout: undefined, previousScale: {} };
  const seats = [...new Set(input.battlefield.map((c) => c.seat))];
  return GROW_STEPS.find((grown) => {
    const holds = (more: Partial<LayoutInput>) => {
      const { scales } = layout({ ...fresh, ...more, grown }, viewport);
      return scales.viewer === grown && scales.opponent === grown;
    };
    return (
      holds({}) &&
      seats.every((seat) =>
        holds({
          battlefield: inCombat(input.battlefield, seat),
          previousScale: { viewer: grown, opponent: grown },
        }),
      )
    );
  });
}
