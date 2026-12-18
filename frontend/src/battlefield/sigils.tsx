// Spec 0178 (Phase 12 Standard 6 step 1; Decisions 49-52, owner 2026-12-11)
// -- the sigils: one original outline picture family for everything a card on
// the battlefield can do or is (the approved sheet,
// local/notes/phase-12/canvases/sigil-catalog.html, style a).
//
//   - Names (Decision 51): ability sigils (flying, deathtouch), state sigils
//     (attacking, tapped, goaded). Counters stay counters; the gold gem and
//     the red corners are aim marks, never sigils.
//   - Rims by group (Decision 50 D2), never gold (gold means "you can
//     choose"): ice for protection and survival, orange for combat and
//     evasion, violet for can't / must and things you'll lose, bone for the
//     rest. Blue only for blocking; the tapped sigil's rim is grey.
//   - A fixed order in six groups, from the bottom of the card's left column
//     up: (1) counters, (2) can't be harmed or targeted, (3) can't / must,
//     (4) combat, evasion first, (5) what it is, (6) more abilities; then
//     "+N" (CardBadges).
//   - Spec 0193 (Decision 65, Canvas 20 v2): every picture is a raised
//     ivory emblem with no ring (sigilEmblems.tsx), standing in a cut-corner
//     tile with a silver frame whose rim light is the group's colour
//     (SigilTile.tsx).
//
// Which sigils a card wears is read from what the game sent (ARCH-002,
// UI-005): its keywords now (printed or given alike), and the worker's state
// fields -- never its printed text or its name. The kinds the game does not
// send yet (can't attack, goaded, detained, exerted, borrowed and the like)
// have their pictures here already; spec 0178's later steps send them.

import type { ReactNode } from "react";
import { COLOUR } from "./colours";
import { symbolUrl } from "./manaPictures";
import { EMBLEMS, HEX_FRAME, holdsPicture, PRO_ANY, type Holds } from "./sigilEmblems";

export type { Holds };

/** A sigil's rim (its group's colour), or the middle strip's own. */
export type SigilRim = "ice" | "orange" | "violet" | "bone" | "block" | "tapped";

/** The column's groups, bottom up (group 1 is the counters, which are not sigils). */
export type SigilGroup = 2 | 3 | 4 | 5 | 6;

export interface SigilKind {
  /** The group it stands in (the middle strip's three have none). */
  group: SigilGroup | null;
  rim: SigilRim;
  /** Its name, as the pointing note's title. */
  name: string;
  /** The one line pointing at it says. */
  meaning: string;
  /** "ability" (printed or given) or "state" (what is happening to it). */
  is: "ability" | "state";
}

// The catalog's shield, which several pictures share.
export const SHIELD = "M12 2.5l7.5 3v5.5c0 5.2-3.3 8.8-7.5 10.5-4.2-1.7-7.5-5.3-7.5-10.5V5.5z";

/**
 * Every card sigil, in the fixed order (the approved sheet's): the order of
 * this list is the order up the column within each group.
 */
export const SIGILS = Object.freeze({
  // 2 -- can't be harmed or targeted (ice): these fold last.
  hexproof: k(
    2,
    "ice",
    "Hexproof",
    "Can't be the target of spells or abilities your opponents control.",
  ),
  shroud: k(2, "ice", "Shroud", "Can't be the target of any spell or ability."),
  protection: k(
    2,
    "ice",
    "Protection",
    "Can't be blocked, targeted, damaged, enchanted or equipped by what it names.",
  ),
  ward: k(
    2,
    "ice",
    "Ward",
    "When an opponent targets it, their spell or ability is countered unless they pay the ward cost.",
  ),
  indestructible: k(2, "ice", "Indestructible", 'Damage and "destroy" effects don\'t destroy it.'),
  umbra: k(
    2,
    "ice",
    "Umbra armor",
    "If it would be destroyed, its Aura is destroyed instead and its damage is removed.",
  ),
  absorb: k(
    2,
    "ice",
    "Absorb",
    "Prevents that much of the damage each time something deals damage to it.",
  ),
  regen: k(
    2,
    "ice",
    "Regeneration shield",
    "The next time it would be destroyed this turn, it taps, leaves combat and loses its damage instead.",
    "state",
  ),
  prevent: k(
    2,
    "ice",
    "Prevent damage",
    "The next damage that would be dealt to it this turn is prevented.",
    "state",
  ),
  phased: k(
    2,
    "ice",
    "Phased out",
    "Treated as though it doesn't exist until its controller's next untap step.",
    "state",
  ),
  // 3 -- can't / must (violet)
  noattack: k(3, "violet", "Can't attack", "It can't attack.", "state"),
  noblock: k(3, "violet", "Can't block", "It can't block.", "state"),
  noboth: k(3, "violet", "Can't attack or block", "It can't attack or block.", "state"),
  mustattack: k(3, "violet", "Must attack", "It attacks each combat if able.", "state"),
  lure: k(3, "violet", "Must be blocked", "All creatures able to block it do so.", "state"),
  // Spec 0213 (Decision 87, Canvas 36 Q4 1 A): the can't / must group, like "must attack".
  mustblock: k(3, "violet", "Must block", "It blocks this turn if able.", "state"),
  decayed: k(
    3,
    "violet",
    "Decayed",
    "It can't block. When it attacks, it's sacrificed at end of combat.",
  ),
  goaded: k(3, "violet", "Goaded", "It attacks each combat if able.", "state"),
  detained: k(
    3,
    "violet",
    "Detained",
    "It can't attack or block, and its abilities can't be activated.",
    "state",
  ),
  nountap: k(
    3,
    "violet",
    "Doesn't untap",
    "It doesn't untap during its controller's untap step.",
    "state",
  ),
  exerted: k(
    3,
    "violet",
    "Exerted",
    "It won't untap during its controller's next untap step.",
    "state",
  ),
  lost: k(3, "violet", "Lost all abilities", "It has no abilities while this lasts.", "state"),
  borrowed: k(3, "violet", "Borrowed", "It goes back to its owner when this ends.", "state"),
  // 4 -- combat: evasion first (orange), combat damage (orange), the rest (bone)
  flying: k(4, "orange", "Flying", "Only creatures with flying or reach can block it."),
  menace: k(4, "orange", "Menace", "It can't be blocked except by two or more creatures."),
  fear: k(4, "orange", "Fear", "Only black or artifact creatures can block it."),
  intimidate: k(
    4,
    "orange",
    "Intimidate",
    "Only artifact creatures and creatures that share a color with it can block it.",
  ),
  shadow: k(
    4,
    "orange",
    "Shadow",
    "Only creatures with shadow can block it, and it can block only creatures with shadow.",
  ),
  horsemanship: k(4, "orange", "Horsemanship", "Only creatures with horsemanship can block it."),
  skulk: k(4, "orange", "Skulk", "Creatures with greater power can't block it."),
  mountainwalk: k(
    4,
    "orange",
    "Mountainwalk",
    "Can't be blocked while the defending player controls a Mountain.",
  ),
  forestwalk: k(
    4,
    "orange",
    "Forestwalk",
    "Can't be blocked while the defending player controls a Forest.",
  ),
  islandwalk: k(
    4,
    "orange",
    "Islandwalk",
    "Can't be blocked while the defending player controls an Island.",
  ),
  swampwalk: k(
    4,
    "orange",
    "Swampwalk",
    "Can't be blocked while the defending player controls a Swamp.",
  ),
  plainswalk: k(
    4,
    "orange",
    "Plainswalk",
    "Can't be blocked while the defending player controls a Plains.",
  ),
  unblockable: k(4, "orange", "Can't be blocked", "It can't be blocked."),
  firststrike: k(
    4,
    "orange",
    "First strike",
    "Deals combat damage before creatures without first strike.",
  ),
  doublestrike: k(
    4,
    "orange",
    "Double strike",
    "Deals both first-strike and regular combat damage.",
  ),
  deathtouch: k(4, "orange", "Deathtouch", "Any damage it deals to a creature destroys it."),
  trample: k(
    4,
    "orange",
    "Trample",
    "Combat damage beyond what kills its blockers goes on to the player or planeswalker it attacks.",
  ),
  lifelink: k(4, "orange", "Lifelink", "Damage it deals also gains its controller that much life."),
  infect: k(
    4,
    "orange",
    "Infect",
    "Deals damage to creatures as -1/-1 counters and to players as poison counters.",
  ),
  wither: k(4, "orange", "Wither", "Deals damage to creatures as -1/-1 counters."),
  toxic: k(
    4,
    "orange",
    "Toxic",
    "When it deals combat damage to a player, that player also gets that many poison counters.",
  ),
  haste: k(4, "bone", "Haste", "It can attack and tap this turn even though it just arrived."),
  vigilance: k(4, "bone", "Vigilance", "Attacking doesn't tap it."),
  reach: k(4, "bone", "Reach", "It can block creatures with flying."),
  defender: k(4, "bone", "Defender", "It can't attack."),
  banding: k(
    4,
    "bone",
    "Banding",
    "It can attack in a band with other creatures; you divide the damage dealt to its band.",
  ),
  bandswith: k(
    4,
    "bone",
    "Bands with other",
    "It can form a band only with the named kind of creature.",
  ),
  flanking: k(
    4,
    "bone",
    "Flanking",
    "A creature without flanking that blocks it gets -1/-1 until end of turn.",
  ),
  // 5 -- what it is (bone)
  paired: k(
    5,
    "bone",
    "Paired",
    "Paired with another creature; each gets the pair's bonus.",
    "state",
  ),
  copy: k(5, "bone", "Copy", "It's a copy of another card.", "state"),
  ring: k(
    5,
    "bone",
    "Ring-bearer",
    "Your Ring-bearer: legendary, and creatures with greater power can't block it (more as the Ring grows).",
    "state",
  ),
  prepared: k(5, "bone", "Prepared", "A spell waits on it.", "state"),
  leaves: k(
    5,
    "bone",
    "Leaves at end of turn",
    "It will be sacrificed or exiled at end of turn.",
    "state",
  ),
  classlevel: k(5, "bone", "Class level", "The Class is at the named level.", "state"),
  chosen: k(5, "bone", "Chosen", "The choice made for it.", "state"),
  monstrous: k(
    5,
    "bone",
    "Monstrous",
    "It has become monstrous; it can't become monstrous again.",
    "state",
  ),
  renowned: k(
    5,
    "bone",
    "Renowned",
    "It has become renowned; it can't become renowned again.",
    "state",
  ),
  suspected: k(5, "bone", "Suspected", "While suspected it has menace and can't block.", "state"),
  saddled: k(
    5,
    "bone",
    "Saddled",
    'Saddled this turn: its "while saddled" abilities work until end of turn.',
    "state",
  ),
  // Spec 0197 (Decision 69, Canvas 23): bone, what it is.
  casesolved: k(
    5,
    "bone",
    "Case solved",
    'Its "Solved" ability works for the rest of the game.',
    "state",
  ),
  harnessed: k(5, "bone", "Harnessed", "Its ∞ ability works for the rest of the game.", "state"),
  used: k(
    5,
    "bone",
    "Used",
    "Its exhaust or power-up ability is spent: it can't be used again.",
    "state",
  ),
  protector: k(5, "bone", "Protector", "The player who defends this battle.", "state"),
  // Spec 0213 (Decision 87, Canvas 36 Q4 2 A): bone, what it is -- a card in a circling arrow.
  perpetual: k(
    5,
    "bone",
    "Perpetual",
    "Changed for good: the change stays with the card wherever it goes.",
    "state",
  ),
  // Spec 0218 (Decision 92, Canvas 39 Q5 A): bone, what it is -- one sticker
  // sigil with the count; the close-up lists each sticker.
  sticker: k(
    5,
    "bone",
    "Stickers",
    "Stickers are on it: they change it while it stays on the battlefield.",
    "state",
  ),
  sector: k(5, "bone", "Sector", "The sector it's in.", "state"),
  sprocket: k(5, "bone", "Sprocket", "The sprocket the Contraption is on.", "state"),
  // 6 -- more abilities (bone)
  more: k(6, "bone", "More abilities", "Abilities that matter at one moment."),
  // the middle strip: what it's doing now
  attacking: k(null, "orange", "Attacking", "It's attacking this combat.", "state"),
  blocking: k(
    null,
    "block",
    "Blocking",
    "It's blocking the attacker it stands in line with.",
    "state",
  ),
  tapped: k(null, "tapped", "Tapped", "It's tapped.", "state"),
  // Spec 0216 (Phase 12 Decision 91 Q4 A, Canvas 38) -- a hand card the other
  // player has seen: the eye on the mark tile, a bone rim, no ring (was the
  // round pay sign ringed in white, spec 0070 Amendment 1). Hand and reading
  // cards only (SigilParts `SeenMark`), never the left column.
  seen: k(null, "bone", "Seen", "The other player has seen this card.", "state"),
  // Spec 0227 (Phase 12 Decision 98 S4 A, Canvas 41) -- a pile-fan card's
  // marks, on the mark tile with the bone rim at the seen eye's size (were
  // spec 0087's gold-rimmed squares: gold means "you can choose"). The pile
  // fan only (SigilParts `FanMark`), never the left column.
  foretold: k(
    null,
    "bone",
    "Foretold",
    "It was foretold: face down in exile until it is cast.",
    "state",
  ),
  plotted: k(null, "bone", "Plotted", "It was plotted: it can be cast on a later turn.", "state"),
  usable: k(
    null,
    "bone",
    "Usable from there",
    "One of its abilities can be used from where it is.",
    "state",
  ),
} satisfies Record<string, SigilKind>);

export type SigilId = keyof typeof SIGILS;

function k(
  group: SigilGroup | null,
  rim: SigilRim,
  name: string,
  meaning: string,
  is: "ability" | "state" = "ability",
): SigilKind {
  return { group, rim, name, meaning, is };
}

/** The column's order: group, then the sheet's order inside the group. */
export const SIGIL_ORDER: readonly SigilId[] = Object.freeze(
  (Object.keys(SIGILS) as SigilId[]).filter((id) => SIGILS[id].group !== null),
);

/** Where [id] stands among the column's sigils (lower is lower on the card). */
export function sigilRank(id: SigilId): number {
  const group = SIGILS[id].group ?? 9;
  return group * 1000 + SIGIL_ORDER.indexOf(id);
}

/** The rims' colours (the named list, UI-010): never gold. */
export const RIM_COLOUR: Record<SigilRim, string> = {
  ice: COLOUR.ice,
  orange: COLOUR.attack,
  violet: COLOUR.lose,
  bone: COLOUR.bone,
  block: COLOUR.block,
  tapped: COLOUR.grey62,
};

/**
 * The 37 "summary" keyword kinds of the Gate 7 count (proposal B4): abilities
 * that matter at one moment, which share the one "more abilities" sigil with
 * their number (Decision 49). Forge's keyword names, lower case.
 */
export const SUMMARY_KEYWORDS: readonly string[] = Object.freeze([
  "afflict",
  "afterlife",
  "annihilator",
  "battle cry",
  "bushido",
  "cumulative upkeep",
  "dethrone",
  "double team",
  "echo",
  "enlist",
  "evolve",
  "exalted",
  "extort",
  "fading",
  "firebending",
  "frenzy",
  "graft",
  "haunt",
  "increment",
  "ingest",
  "melee",
  "mentor",
  "mobilize",
  "modular",
  "myriad",
  "persist",
  "phasing",
  "poisonous",
  "provoke",
  "prowess",
  "rampage",
  "renown",
  "soulshift",
  "training",
  "undying",
  "unleash",
  "vanishing",
]);

/** A keyword title of the summary kinds ("Bushido 2", "Echo {2}{R}"), else false. */
export function isSummaryKeyword(title: string): boolean {
  const t = title.toLowerCase().trim();
  return SUMMARY_KEYWORDS.some((name) => t === name || t.startsWith(`${name} `));
}

/** The Greek letter of a sector (Forge's "Alpha", "Beta", "Gamma"). */
export function sectorLetter(sector: string): string {
  const s = sector.toLowerCase();
  if (s.startsWith("alpha")) return "α";
  if (s.startsWith("beta")) return "β";
  if (s.startsWith("gamma")) return "γ";
  return sector.slice(0, 1).toUpperCase();
}

/**
 * Spec 0193 (Decision 65) -- a sigil's emblem on its 24-unit box: the ink
 * classes' shapes (sigilEmblems.tsx), no wrapper, for a tile (SigilTile) or a
 * bare picture (SigilPicture). [colours]: protection's mana symbols (none:
 * protection from a name or everything). [letter]: a sector's Greek letter in
 * place of a picture.
 *
 * Spec 0220 (Decision 95 S1 A) -- a protection or hexproof sigil holds what it
 * names: a colour's mana symbol (hexproof from black holds the black symbol,
 * as protection from red holds red), or [holds] -- a claw for creatures, a
 * gear for artifacts, a star for everything. Anything else, the plain picture.
 */
export function sigilBody(
  id: SigilId,
  colours?: readonly string[],
  letter?: string,
  /** Protection or hexproof: the frame alone (the full tile draws the mana over it). */
  shieldOnly?: boolean,
  holds?: Holds,
): ReactNode {
  if (letter !== undefined)
    return (
      <text
        className="d"
        x="12"
        y="17.5"
        textAnchor="middle"
        style={{ fontFamily: "var(--pa-card)", fontWeight: "var(--weight-700)", fontSize: 16 }}
      >
        {letter}
      </text>
    );
  if (id === "protection") {
    if (shieldOnly) return <path className="f" d={SHIELD} />;
    if ((colours?.length ?? 0) === 0 && holds)
      return (
        <>
          <path className="f" d={SHIELD} />
          {holdsPicture(holds, PRO_Y)}
        </>
      );
    return protectionPicture(colours ?? []);
  }
  if (id === "hexproof") {
    if (shieldOnly) return HEX_FRAME;
    if ((colours?.length ?? 0) > 0)
      return (
        <>
          {HEX_FRAME}
          {protectionMana(colours ?? [], HEX_Y)}
        </>
      );
    if (holds)
      return (
        <>
          {HEX_FRAME}
          {holdsPicture(holds, HEX_Y)}
        </>
      );
  }
  return EMBLEMS[id] ?? null;
}

/**
 * A sigil's emblem alone, on its 24-unit box, in the ivory inks (the riser
 * that rises off a card draws it so). In a tile, SigilTile draws the same body.
 */
export function SigilPicture({
  id,
  colours,
  letter,
  holds,
}: {
  id: SigilId;
  colours?: readonly string[] | undefined;
  letter?: string | undefined;
  holds?: Holds | undefined;
}) {
  return (
    <svg className="bf-gl" viewBox="0 0 24 24" aria-hidden="true" strokeWidth="2">
      {sigilBody(id, colours, letter, false, holds)}
    </svg>
  );
}

/** Protection's mana colours, where no mana picture is found (a flat round). */
const MANA: Record<string, string> = {
  W: COLOUR.gold88d,
  U: COLOUR.blue50,
  B: COLOUR.mauve28,
  R: COLOUR.red49b,
  G: COLOUR.green51,
};

/** The mana symbol's round: its middle and size on the shield (the canvas's). */
const PRO_X = 12;
const PRO_Y = 11.5;
const PRO_R = 5;
/** Spec 0220 -- the hexagon's middle, where hexproof's mana symbol stands. */
const HEX_Y = 12;

/** One colour's mana symbol, the game's own picture (manaPictures), clipped to [clip]. */
function manaRound(c: string, clip?: string, cy: number = PRO_Y): ReactNode {
  const url = symbolUrl(c);
  const at = { clipPath: clip ? `url(#${clip})` : undefined };
  return url ? (
    <image
      key={c}
      className="bf-pro-mana"
      data-mana={c}
      href={url}
      x={PRO_X - PRO_R}
      y={cy - PRO_R}
      width={PRO_R * 2}
      height={PRO_R * 2}
      {...at}
    />
  ) : (
    <circle
      key={c}
      className="bf-pro-mana"
      data-mana={c}
      cx={PRO_X}
      cy={cy}
      r={PRO_R}
      fill={MANA[c] ?? COLOUR.white}
      stroke="none"
      {...at}
    />
  );
}

/**
 * Spec 0193 (Decision 65) -- protection from a colour: the ivory shield
 * holding that colour's mana symbol, in its colour (the game's own mana
 * pictures); two or more: the symbols side by side in upright bands, as one
 * round. None named: the shield with a dark ring.
 */
function protectionPicture(colours: readonly string[]): ReactNode {
  if (colours.length === 0) return PRO_ANY;
  return (
    <>
      <path className="f" d={SHIELD} />
      {protectionMana(colours)}
    </>
  );
}

/**
 * Protection's mana symbols alone (none named: nothing), on the emblem's box:
 * the full tile draws them over its embossed shield, outside the emboss, so
 * the symbol keeps its own colour (spec 0193). Spec 0220: hexproof's too,
 * round the hexagon's middle ([cy] 12).
 */
export function protectionMana(colours: readonly string[], cy: number = PRO_Y): ReactNode {
  if (colours.length === 0) return null;
  if (colours.length === 1) return manaRound(colours[0]!, undefined, cy);
  const id = (i: number) => `bf-sigil-pro-${colours.join("")}-${cy}-${i}`;
  const w = (PRO_R * 2) / colours.length;
  return (
    <>
      <defs>
        {colours.map((c, i) => (
          <clipPath key={c} id={id(i)}>
            <rect x={PRO_X - PRO_R + i * w} y={cy - PRO_R} width={w} height={PRO_R * 2} />
          </clipPath>
        ))}
      </defs>
      {colours.map((c, i) => manaRound(c, id(i), cy))}
      <circle className="k" cx={PRO_X} cy={cy} r={PRO_R} strokeWidth=".7" />
    </>
  );
}
