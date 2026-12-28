// A counter's name, where it came from, and its words.

import { someWords } from "../../base/words";

/** Spec 0045 -- a counter's name as players say it ("P1P1" is "+1/+1"). */
export function counterName(name: string): string {
  const pt = /^([PM])(\d+)([PM])(\d+)$/.exec(name);
  if (pt) return `${pt[1] === "P" ? "+" : "-"}${pt[2]}/${pt[3] === "P" ? "+" : "-"}${pt[4]}`;
  // Spec 0113 (W1-282): "FIRST_STRIKE" is "first strike", "CHARGE" "charge".
  return name.replaceAll("_", " ").toLowerCase();
}

/**
 * Spec 0187 (Standard 6 item 10, Gate 7 P-04) -- where a counter came from,
 * in a sentence: the worker's "Maker: why" ("Agitator Ant's trigger: It is
 * Pat's end step") read as "Agitator Ant's trigger, at Pat's end step";
 * "Ajani's Pridemate's trigger, when Pat gained 1 life (Soul Warden)". The
 * card's own spell (it entered with them: a planeswalker's loyalty) says
 * nothing; its own ability is "its own ability". Null: nothing to say.
 */
export function counterSource(from: string, cardName?: string): string | null {
  const cut = from.indexOf(": ");
  const maker = cut < 0 ? from : from.slice(0, cut);
  const why = cut < 0 ? "" : from.slice(cut + 2).trim();
  if (cardName && maker === cardName) return null;
  const who = cardName && maker === `${cardName}'s ability` ? "its own ability" : maker;
  if (!why) return who;
  const it = /^It is /.exec(why);
  return it ? `${who}, at ${why.slice(it[0].length)}` : `${who}, when ${why}`;
}

/**
 * Spec 0045 -- what pointing at a card's counters says: each kind, and
 * where the last ones came from (spec 0187's sentence, counterSource):
 * "two +1/+1 counters, the last from Ajani's Pridemate's trigger, when Pat
 * gained 1 life (Soul Warden)".
 */
export function counterWords(
  card: {
    name?: string | undefined;
    counters?: readonly { name: string; count: number }[];
    counterFrom?: readonly { counter: string; added: number; from: string }[] | undefined;
  },
  each = false,
): string[] {
  return (card.counters ?? []).map((c) => {
    const from = [...(card.counterFrom ?? [])].reverse().find((o) => o.counter === c.name);
    // Spec 0076: a pile's badges are per card ("on each").
    const what = `${someWords(c.count, `${counterName(c.name)} counter`)}${each ? " on each" : ""}`;
    const source = from ? counterSource(from.from, card.name) : null;
    return source ? `${what}, the last from ${source}` : what;
  });
}
