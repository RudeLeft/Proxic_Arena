// A library riffles when it is shuffled.

import { AT_ZONE_SCALE, RIFFLE_BEAT_MS, RIFFLE_CARDS, RIFFLE_MS, riffleFrames } from "./motion";
import { SHUFFLE_AFTER_MS } from "./boardTimes";
import { RIFFLE_AT as OPENING_RIFFLE_AT } from "../windows/opening";
import type { TableUpdate } from "./tableUpdate";

/** Each shuffle of this board. */
export function playShuffles(update: TableUpdate, { hold }: { hold: number }) {
  const {
    moments,
    shuffledKey,
    tagged,
    battlefield,
    before,
    arrivals,
    where,
    g,
    opening,
    openingDelay,
    returning,
  } = update;

  // Spec 0084 (5 A) -- a library shuffled on its own (a fetch land, a
  // tutor, Rampant Growth): the same riffle on that player's library
  // pile, for both seats; once the card that came out of it has landed.
  // On the pile at the top of the screen the backs fan downward, so they
  // stay on screen. A card shuffled in already riffles it (A-14, above).
  if (moments && moments.shuffles.length > 0 && shuffledKey.current !== moments.key) {
    shuffledKey.current = moments.key;
    for (const side of moments.shuffles) {
      const key = `library:${side}:shuffled`;
      if (tagged.has(key)) continue;
      tagged.add(key);
      const fetched = battlefield.some(
        (c) => !before.cards.has(c.id) && arrivals?.get(c.id) === `${side}:library`,
      );
      const pile = where[`${side}:library`];
      const w = g.cardW * AT_ZONE_SCALE;
      const h = g.cardH * AT_ZONE_SCALE;
      // Spec 0089 (Q2 A) -- a mulligan's riffle waits for its seven to be in.
      const start =
        hold +
        (fetched ? SHUFFLE_AFTER_MS : 0) +
        (opening?.sides.get(side)?.where === "shuffled" ? openingDelay + OPENING_RIFFLE_AT : 0);
      for (let i = 0; i < RIFFLE_CARDS; i++) {
        returning.push({
          key: `riffle:shuffle:${moments.key}:${side}:${i}`,
          kind: "riffle",
          style: { left: pile.x, top: pile.y, width: w, height: h },
          frames: riffleFrames(i, h / 56, side === "opponent"),
          duration: RIFFLE_MS,
          delay: start + i * RIFFLE_BEAT_MS,
          of: `library:${side}`,
        });
      }
    }
  }
}
