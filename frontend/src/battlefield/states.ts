// Spec 0186 (Phase 12 Standard 6 step e; Decisions 49-52) -- the state sigils
// the game now sends (the worker's `states`, States.java), each a sigil in the
// card's left column with its pointing note. Read only from what the game
// sent (ARCH-002, UI-005): never the card's name or its rules text, and a
// source or duration only when the game named it (Standard 6 item 11).
//
//   - can't attack / can't block (both: one "can't attack or block"), must
//     attack, must be blocked (lure), goaded (by whom), detained, doesn't
//     untap, exerted: group 3, violet.
//   - borrowed (D8c, "sigil only"): group 3, violet, its note naming the
//     owner and how long ("Owned by Pat. Yours until end of turn (Act of
//     Treason)."). The card already crosses to its controller's side and back
//     (spec 0109); the owner's row closes the gap as before (no ghost).
//   - monstrous, renowned, suspected, saddled, a Class level, a chosen colour,
//     type or card name (spec 0196), leaves at end of turn: group 5, bone.
//   - spec 0197 (Decision 69, Canvas 23): Case solved, harnessed, an exhaust
//     or power-up ability used (one sigil per card, its note naming which),
//     a battle's protector (a helm; the name in their colour): group 5, bone.
//   - spec 0213 (Decision 87, Canvas 36 Q4): must block (whom, and the card
//     that did it): group 3, violet; perpetual (each change, and its card):
//     group 5, bone.

import { SIGILS, type SigilId } from "./sigils";
import type { CardMark } from "./marks";
import type { CardStates, PerpetualChange, StatePeople, StickerFacts } from "../cardStates";
export { stateCards } from "./stateCards";

export type { CardStates, PerpetualChange, StatePeople };

const name = (people: StatePeople | undefined, seat: number): string =>
  people?.names[seat] ?? "the other player";

/** "you" for the viewer, else the seat's name. */
const who = (people: StatePeople | undefined, seat: number): string =>
  people && seat === people.viewer ? "you" : name(people, seat);

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const LURE: Record<string, string> = {
  all: "All creatures able to block it do so.",
  able: "It must be blocked if able.",
  one: "It must be blocked by exactly one creature if able.",
  two: "It must be blocked by two or more creatures if able.",
  by: "Certain creatures must block it if able.",
};

const LEAVES_TO: Record<string, string> = {
  exile: "it's exiled",
  hand: "it returns to its owner's hand",
  sacrifice: "it's sacrificed",
};

/**
 * How long a borrowed card stays, in words, from Forge's LoseControl words
 * ([until]) and the card that did it ([from]); "" when the game said nothing.
 */
export function borrowedFor(
  until: readonly string[] | undefined,
  from: string | undefined,
  controller: string,
): string {
  const by = from ?? "the card that took it";
  const parts: string[] = [];
  for (const u of until ?? []) {
    if (u === "EOT") parts.push("until end of turn");
    else if (u === "EndOfCombat") parts.push("until end of combat");
    else if (u === "UntilTheEndOfYourNextTurn")
      parts.push(`until the end of ${controller === "you" ? "your" : `${controller}'s`} next turn`);
    else if (u === "LeavesPlay") parts.push(`while ${by} is on the battlefield`);
    else if (u === "LoseControl")
      parts.push(`while ${controller} control${controller === "you" ? "" : "s"} ${by}`);
    else if (u === "Untap") parts.push(`while ${by} stays tapped`);
    else if (u === "UntilSourceUnattached") parts.push(`while ${by} stays attached`);
    else if (u === "Static") parts.push(`while ${by} gives it`);
  }
  return parts.join(" and ");
}

/**
 * Spec 0213 -- "Must block Grizzly Bears this turn if able. From Hunt Down.";
 * "It blocks each combat if able." The attacker as this viewer sees it
 * ([people].cards); the card only when the game named it.
 */
export function mustBlockWords(
  must: NonNullable<CardStates["mustBlock"]>,
  people: StatePeople | undefined,
): string {
  const parts: string[] = [];
  const whom = (must.attackers ?? []).map((id) => people?.cards?.[id] ?? "an attacker");
  if (whom.length > 0) {
    const list = whom.length > 1 ? `${whom.slice(0, -1).join(", ")} and ${whom.at(-1)}` : whom[0]!;
    parts.push(`Must block ${list} this turn if able.`);
    if (must.from) parts.push(`From ${must.from}.`);
  }
  if (must.each) parts.push("It blocks each combat if able.");
  return parts.join(" ");
}

const signed = (n: number) => (n >= 0 ? `+${n}` : `-${Math.abs(n)}`);
const lowerList = (words: readonly string[]) => {
  const w = words.map((k) => k.toLowerCase());
  return w.length > 1 ? `${w.slice(0, -1).join(", ")} and ${w.at(-1)}` : (w[0] ?? "");
};

/** Spec 0213 -- one perpetual change in words: "Perpetually -1/-2". */
export function perpetualChange(p: PerpetualChange): string {
  switch (p.kind) {
    case "pt":
      return `Perpetually ${signed(p.power ?? 0)}/${signed(p.toughness ?? 0)}`;
    case "basePt":
      return `Perpetually has base power and toughness ${p.power ?? "?"}/${p.toughness ?? "?"}`;
    case "keywords": {
      const out: string[] = [];
      if (p.removeAll) out.push("loses all abilities");
      if (p.remove?.length) out.push(`loses ${lowerList(p.remove)}`);
      if (p.add?.length) out.push(`gains ${lowerList(p.add)}`);
      return out.length > 0
        ? `Perpetually ${out.join(" and ")}`
        : "Perpetually changes its abilities";
    }
    case "colors":
      return p.colors?.length
        ? `Perpetually ${p.also ? "is also" : "is"} ${lowerList(p.colors)}`
        : "Perpetually changes color";
    case "types": {
      const out: string[] = [];
      if (p.add?.length) out.push(`is also ${p.add.join(" ")}`);
      if (p.remove?.length) out.push(`is no longer ${p.remove.join(" ")}`);
      return out.length > 0 ? `Perpetually ${out.join(" and ")}` : "Perpetually changes its types";
    }
    case "cost":
      return p.cost ? `Perpetually costs ${p.cost}` : "Its cost perpetually changed";
    case "incorporate":
      return p.cost ? `Its cost perpetually includes ${p.cost}` : "Its cost perpetually changed";
    case "abilities":
      return "Perpetually gains an ability";
    default:
      return "Perpetually changed";
  }
}

/**
 * Spec 0213 -- the perpetual sigil's line: each change and, when the game
 * named it, the card that made it; then that it stays with the card.
 */
export function perpetualWords(changes: readonly PerpetualChange[]): string {
  const parts = changes.map((p) => `${perpetualChange(p)}.${p.from ? ` From ${p.from}.` : ""}`);
  return [...parts, "It stays with the card wherever it goes."].join(" ");
}

/**
 * Spec 0218 (Decision 92, Q5 A) -- one sticker in words, as the game sent
 * it: "Minotaur (name)", "5/4 (size)", "Flying (ability)", "an art sticker".
 */
export function stickerWords(st: StickerFacts): string {
  switch (st.kind) {
    case "name":
      return `${st.word ?? "a word"} (name)`;
    case "pt":
      return `${st.power ?? "?"}/${st.toughness ?? "?"} (size)`;
    case "ability":
      return `${(st.text ?? "an ability").replace(/[.\s]+$/, "")} (ability)`;
    case "art":
      return "an art sticker";
  }
}

/** Spec 0218 -- the sticker sigil's line: each sticker, then the sheets they came from. */
export function stickerList(stickers: readonly StickerFacts[]): string {
  const each = stickers.map(stickerWords);
  const list = each.length > 1 ? `${each.slice(0, -1).join(", ")} and ${each.at(-1)}` : each[0]!;
  return `${capital(list)}.`;
}

/** Every state sigil [states] gives, keyed so each keeps its key from board to board. */
export function stateMarks(states: CardStates | undefined, people?: StatePeople): CardMark[] {
  if (!states) return [];
  const out: CardMark[] = [];
  const add = (sigil: SigilId, words: string, meaning: string, extra: Partial<CardMark> = {}) =>
    out.push({ key: `state:${sigil}`, sigil, words, meaning, ...extra });
  const plain = (sigil: SigilId) => add(sigil, SIGILS[sigil].name, SIGILS[sigil].meaning);
  if (states.cantAttack && states.cantBlock) plain("noboth");
  else if (states.cantAttack) plain("noattack");
  else if (states.cantBlock) plain("noblock");
  if (states.mustAttack) plain("mustattack");
  if (states.lure) add("lure", SIGILS.lure.name, LURE[states.lure] ?? LURE["by"]!);
  // Spec 0213 (Decision 87): must block -- whom, and the card that did it, when the game says.
  if (states.mustBlock)
    add("mustblock", SIGILS.mustblock.name, mustBlockWords(states.mustBlock, people));
  if (states.goadedBy?.length) {
    const by = states.goadedBy.map((s) => who(people, s));
    const list = by.length > 1 ? `${by.slice(0, -1).join(", ")} and ${by.at(-1)}` : by[0]!;
    add(
      "goaded",
      `Goaded by ${list}`,
      `It attacks each combat if able, and attacks a player other than ${list} if able.`,
    );
  }
  if (states.detained) plain("detained");
  if (states.noUntap)
    add(
      "nountap",
      SIGILS.nountap.name,
      states.noUntap === "next"
        ? "It doesn't untap during its controller's next untap step."
        : SIGILS.nountap.meaning,
    );
  if (states.exerted) plain("exerted");
  if (states.borrowed && people && people.owner !== people.controller) {
    const owner = who(people, people.owner);
    const controller = who(people, people.controller);
    const how = borrowedFor(states.borrowed.until, states.borrowed.from, controller);
    const from =
      states.borrowed.from && !how.includes(states.borrowed.from)
        ? ` (${states.borrowed.from})`
        : "";
    const line =
      controller === "you"
        ? how
          ? `Yours ${how}${from}.`
          : `You control it${from}.`
        : `${capital(controller)} controls it${how ? ` ${how}` : ""}${from}.`;
    add("borrowed", `Owned by ${owner}`, line);
  }
  if (states.monstrous) plain("monstrous");
  if (states.renowned) plain("renowned");
  if (states.suspected) plain("suspected");
  if (states.saddled) plain("saddled");
  if (states.leaves) {
    const at =
      states.leaves.at === "combat"
        ? "At end of combat"
        : states.leaves.at === "upkeep"
          ? "At the next upkeep"
          : "At the beginning of the next end step";
    add(
      "leaves",
      SIGILS.leaves.name,
      `${at}, ${LEAVES_TO[states.leaves.to] ?? "it leaves the battlefield"}.`,
    );
  }
  if (states.classLevel)
    add(
      "classlevel",
      `Class level ${states.classLevel}`,
      `The Class is at level ${states.classLevel}.`,
      {
        n: states.classLevel,
      },
    );
  const chosen = [
    ...(states.chosenColors ?? []).map((c) => c.toLowerCase()),
    ...(states.chosenType ? [states.chosenType] : []),
    // Spec 0196: a named card on the same sigil (the sheet's "Chosen colour,
    // type or name"), as the game spelled it.
    ...(states.chosenNames ?? []),
  ];
  if (chosen.length > 0)
    add("chosen", `Chosen: ${chosen.join(" and ")}`, "The choice made for it.");
  // Spec 0197 (Decision 69, Canvas 23): Case solved, harnessed, the once-only
  // abilities spent (one sigil per card, naming which), a battle's protector.
  if (states.solved) plain("casesolved");
  if (states.harnessed) plain("harnessed");
  const used = (states.onceOnly ?? []).filter((o) => o.used);
  if (used.length > 0) {
    const kinds = new Set(used.map((o) => o.kind));
    const title =
      kinds.size > 1
        ? "Exhaust and power-up used"
        : kinds.has("exhaust")
          ? "Exhaust used"
          : "Power-up used";
    const sentence = (t: string) => `${t.replace(/[.\s]+$/, "")}.`;
    const left = (states.onceOnly ?? [])
      .filter((o) => !o.used)
      .map((o) => {
        const cost = o.text.includes(": ") ? o.text.slice(0, o.text.indexOf(": ")) : "";
        return cost ? `The ${cost} one is not used yet.` : "Another is not used yet.";
      });
    add(
      "used",
      title,
      [
        ...used.map((o) => sentence(o.text)),
        used.length > 1 ? "They can't be used again." : "It can't be used again.",
        ...left,
      ].join(" "),
      used.length > 1 ? { n: used.length } : {},
    );
  }
  // Spec 0218 (Decision 92, Q5 A): one sticker sigil with the count, naming each sticker.
  if (states.stickers?.length)
    add(
      "sticker",
      states.stickers.length === 1 ? "1 sticker" : `${states.stickers.length} stickers`,
      stickerList(states.stickers),
      states.stickers.length > 1 ? { n: states.stickers.length } : {},
    );
  // Spec 0213 (Decision 87): perpetual -- what changed and from where, one sigil per card.
  if (states.perpetual?.length)
    add("perpetual", SIGILS.perpetual.name, perpetualWords(states.perpetual));
  if (states.protector !== undefined) {
    const by = who(people, states.protector);
    add(
      "protector",
      `Protected by ${by}`,
      by === "you" ? "You defend it." : `${by} defends it.`,
      by === "you" ? {} : { theirs: by },
    );
  }
  return out;
}
