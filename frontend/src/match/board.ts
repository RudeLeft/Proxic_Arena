// The board as the server sends it: the shape of a snapshot and of everything
// on it (cards, players, the stack, combat, reports). Types only, and the key
// a target is kept under. The readers are in readBoard.ts and readCards.ts.

import type { StickerFacts, CardStates } from "../cards/cardStates";

/** A target, as the server names it: an object id, or a player's seat. */
export type TargetRef = { object: string } | { player: number };

/** Spec 0218 -- a sticker sheet: its name and its ten stickers. */
export interface StickerSheet {
  name: string;
  stickers: StickerFacts[];
}

/**
 * Spec 0182 (Decision 50 D3) -- one card that gives a permanent something,
 * as the game recorded it: its id, its name as the viewer may know it (none
 * for a face-down one), whether it is attached (an Aura or Equipment), the
 * keywords it gives (Forge's titles) and the power and toughness it adds.
 */
export interface GivenBy {
  id: string;
  name?: string | undefined;
  attached?: boolean | undefined;
  keywords?: string[] | undefined;
  power?: number | undefined;
  toughness?: number | undefined;
}

/**
 * Spec 0187 (Decision 50 D5) -- one change a resolved effect made (Giant
 * Growth's +3/+3, a protection), with who made it and how long it lasts only
 * when the game recorded that as it happened.
 */
export interface PtPump {
  power?: number | undefined;
  toughness?: number | undefined;
  keywords?: string[] | undefined;
  from?: string | undefined;
  until?: string | undefined;
}

/**
 * Spec 0187 -- the parts of a creature's power and toughness the game keeps
 * apart (the worker's Marks.pt): its counters', its own abilities', a value
 * an effect set, switched, and each resolved change. Boosts other cards give
 * are in `givenBy`.
 */
export interface PtParts {
  counters?: [number, number] | undefined;
  own?: [number, number] | undefined;
  set?:
    | { power?: number | undefined; toughness?: number | undefined; own?: boolean; from?: string }
    | undefined;
  switched?: boolean | undefined;
  pumps?: PtPump[] | undefined;
}

export interface MergedCard {
  id: string;
  name: string;
  art: string | null;
}

/** Phase 9 W-17 -- one die roll, public: who, with which card, the sides, the final results. */
export interface SnapshotRoll {
  n: number;
  seat: number;
  source: string | null;
  name: string | null;
  sides: number;
  results: number[];
}

/** Spec 0062 -- one mana of a payment step: its colour, the cost's symbol it paid, its source. */
export interface PaidMana {
  /** W U B R G, or C for colourless. */
  colour: string;
  /** The symbol paid ("1" generic, "B", "B/G"); absent where the cost is hidden from this viewer. */
  shard: string | null;
  /**
   * "card:12" (tapped, or convoked), "pool" (mana already made), "life"
   * (Phyrexian), or "unseen": a card now in a hand or a library this viewer
   * can't see, whose id the game no longer sends (2026-11-08).
   */
  from: string;
}

/**
 * Spec 0062 -- one step of a payment, as it was paid: public (the land
 * tapped is), but a spell still being cast keeps its cost (and so the
 * symbols paid) to its caster.
 */
export interface SnapshotPayment {
  /** Grows by one each step: a page plays each once. */
  n: number;
  /** Who paid. */
  seat: number;
  /** Which payment: the steps of one payment share it. */
  payment: number;
  /** The card paid for (the spell being cast, the ability's or trigger's card). */
  for: string | null;
  /** "cast" (a spell being cast), "spell" (one on the stack), "ability" or "trigger". */
  kind: string;
  /** The cost when the payment began, "{2}{B}{B}"; absent where hidden. */
  cost: string | null;
  /** Still due after this step; absent where hidden. */
  owing: string | null;
  mana: PaidMana[];
  /**
   * Spec 0183 -- this record takes step `back` (its `n`) back: a permanent
   * tapped for the payment was untapped and its mana taken out. No mana.
   */
  back?: number;
}

export interface SnapshotCounter {
  name: string;
  count: number;
}

/** Spec 0087 -- one player's use of a pile card. */
export interface PileUse {
  seat: number;
  how: "cast" | "ability" | "suspended";
}

/**
 * One card, as this viewer is allowed to see it — §6.42, §6.46.
 *
 * `known` false means the SERVER did not send an identity, not
 * that the page is hiding one. There is nothing here to reveal:
 * hidden information is removed before serialisation, so a
 * developer console shows the same "Face-down" this does.
 */
export interface SnapshotCard {
  /** Typed (`card:51`), and the SAME id a decision uses (§6.47). */
  id: string;
  /**
   * Whose card it is (`seat` is who controls it, on the table): public.
   * Spec 0102 -- a restart sweeps each card into its OWNER's library.
   */
  owner?: number | undefined;
  /**
   * §6.123 — a server-issued reference to this card's artwork, or
   * absent.
   *
   * Absent is ordinary and means one of three different things,
   * none of which the page has to tell apart: the card is hidden
   * from this viewer (§6.124, and then there is no name either),
   * the deck was imported without art for it, or it is a token
   * (§6.128 — a token is in nobody's deck package).
   *
   * It is a content hash, not a path. The page does not build it
   * and cannot guess another one.
   */
  art: string | null;
  /** Spec 0051 -- its art crop (Scryfall's cut of the art), for the art window; only beside `art`. */
  crop?: string | null;
  seat: number;
  name: string;
  /**
   * Spec 0218 (Decision 92, Q5 A) -- the name it was printed with, when a
   * name sticker changed `name` ("_____ Goblin" under "Minotaur Goblin").
   * Known cards only.
   */
  printedName?: string | undefined;
  /** Spec 0245 (Decision 107 S10) -- MTG Arena's rebalanced version; `name` is the real card's. */
  rebalanced?: true | undefined;
  tapped: boolean;
  faceDown: boolean;
  known: boolean;
  /**
   * How to draw it: "creature", "land", "other", or "unknown"
   * when the viewer may not identify it.
   *
   * Forge's type line decided this, not the name. The old
   * project's client worked out land-ness from basic-land names
   * and put every nonbasic land in the wrong row.
   */
  kind: string;
  types: string;
  /** Spec 0083 (15 A) -- a Room on the battlefield: the names of its doors still locked. */
  locked?: string[] | undefined;
  /** §6.79 -- a card of more than one face: every face's name (a Room: the whole card, then each door). */
  faces?: string[] | undefined;
  /** Creatures only; absent on everything else. */
  power: number | null;
  toughness: number | null;
  /** The printed mana cost of the face that is up ("{1}{R}"); null for a land or unknown. */
  manaCost: string | null;
  /**
   * Spec 0220 (Phase 12 Decision 95 S4 A) -- its rules text now (Forge's,
   * mana in braces). Spec 0230 (Decision 100): sent for every card this
   * viewer may identify, pictured or not, and drawn only where the picture
   * is missing or fails to load (`artFailures.ts`). Absent for a hidden or
   * face-down card.
   */
  rulesText?: string | undefined;
  /**
   * Spec 0230 (Decision 100) -- a flipped Kamigawa card (Tok-Tok): it wears
   * its own card's picture turned upside down, as in paper (CR 710.2). Public.
   */
  flipped?: boolean | undefined;
  damage: number;
  sick: boolean;
  attacking: boolean;
  blocking: boolean;
  counters: SnapshotCounter[];
  /**
   * Spec 0045 -- where its counters came from, oldest first, from what
   * was resolving when Forge put them on ("Ajani's Pridemate's trigger:
   * RudeLeft gained 1 life (Soul Warden)"). Absent when not known.
   */
  counterFrom?: CounterOrigin[] | undefined;
  /** Spec 0046 -- a land's mana, as symbols ("W", "U", "C"), from its abilities now. */
  makes?: string[] | undefined;
  /** Spec 0045 -- on a revealed card: where it went ("hand", "bottom"...), once settled. */
  to?: string | null;
  /**
   * §6.85 — the keywords it has NOW, as Forge reports them after every
   * continuous effect. Not the printed text: under Humility a Serra
   * Angel has none, and the page must not say it flies.
   */
  keywords: string[];
  /** The card this is attached to, for auras and equipment. */
  attachedTo: string | null;
  /** Spec 0100, item 6 -- the seat an Aura on a player (a Curse) enchants. */
  attachedToPlayer?: number | null;
  /** The Ring-bearer (the Ring's abilities are its alone). Public. */
  ringBearer: boolean;
  /**
   * Spec 0111 -- soulbond: the partner's id ("card:N"), from Forge's current
   * pair, while both are on the battlefield (each names the other). Public.
   */
  pairedWith?: string | undefined;
  /** Un-sets (public): a creature's sector (Alpha, Beta, Gamma), else null. */
  sector: string | null;
  /** Un-sets (public): the sprocket a Contraption is on (1-3), else null. */
  sprocket: number | null;
  /** §7.61 B11 — Forge's game timestamp: arrival order in a row. */
  enteredAt: number | null;
  /** §7.61 B12 — a token (they pile when identical). */
  token: boolean;
  /** Phase 9 W-19 -- a creature's power and toughness before counters and effects. */
  basePower?: number | undefined;
  baseToughness?: number | undefined;
  /**
   * Spec 0243 (Decision 106, S8 D) -- lethal damage is counted from its power,
   * which differs from its toughness (Zilortha): the damage it dies at, and
   * what is left to deal (absent: it can't be destroyed).
   */
  dies?: { at: number; left?: number } | undefined;
  /** Phase 9 W-18 -- in exile: the card that exiled it (public). */
  exiledBy?: string | undefined;
  /** Phase 9 W-18 -- in exile: this viewer may play it from there. */
  playable?: boolean | undefined;
  /**
   * Spec 0087 -- in a graveyard or an exile: who may still use it from
   * there, and how ("cast": a spell or a land, by flashback, escape, an
   * adventure, foretell, plot or any "you may play it"; "ability": only an
   * ability, such as Unearth; "suspended": counting down, not playable).
   * From the game's own list; a card hidden from this viewer is listed only
   * for a public reason, and always as "cast".
   */
  uses?: PileUse[] | undefined;
  /** Spec 0087 -- in exile: foretold (public; face down to the other player). */
  foretold?: boolean | undefined;
  /** Spec 0087 -- in exile: plotted (public). */
  plotted?: boolean | undefined;
  /**
   * Spec 0058, item 2 -- in your own hand: what casting it costs right now,
   * when that is not its printed cost (Goblin Warchief's {1} less), and why
   * ("Costs {1} less: Goblin Warchief"). Forge's own reckoning.
   */
  costNow?: string | undefined;
  costWhy?: string | undefined;
  /** Spec 0058, item 8 -- a mutated creature's cards, top first. */
  merged?: MergedCard[] | undefined;
  /**
   * Spec 0070, Amendment 1 -- a hand card another player has seen (the
   * eye): in your own hand, seen by them; in otherHands, revealed to you,
   * shown until it leaves their hand.
   */
  seen?: boolean | undefined;
  /**
   * Spec 0079 -- a copy (a Clone, a token copy): public, as its copiable
   * values are. `copyOf` is the card it copied ("card:N"), only while this
   * viewer may see that card.
   */
  copy?: boolean | undefined;
  copyOf?: string | undefined;
  /**
   * Spec 0082 -- a creature that is prepared: its prepared spell ("card:N",
   * waiting face up in exile), the game's own link. Public.
   */
  prepared?: string | undefined;
  /**
   * Spec 0080 -- on the battlefield (public): phased out (still in its place,
   * treated as though it doesn't exist), its regeneration shields waiting, and
   * indestructible now.
   */
  phasedOut?: boolean | undefined;
  shields?: number | undefined;
  indestructible?: boolean | undefined;
  /** Spec 0101, row 7 -- "prevent the next N damage" waiting on it (Forge's total). */
  preventNext?: number | undefined;
  /**
   * Spec 0085 -- on the battlefield (public): the keywords it has that its
   * face does not print (Forge's titles, as `keywords`), a "can't be
   * blocked" it was given, and, on a creature, that it has lost all its
   * abilities (Humility, Turn to Frog).
   */
  gained?: string[] | undefined;
  unblockable?: boolean | undefined;
  /** Spec 0178 -- haste matters now: it came under its controller's control this turn. */
  hasty?: boolean | undefined;
  /** Spec 0182 -- which other card gives it what (never guessed; absent: none named). */
  givenBy?: GivenBy[] | undefined;
  /** Spec 0187 -- its power and toughness in parts, for the close-up (absent: none beyond printed). */
  pt?: PtParts | undefined;
  /** Spec 0187 -- a two-faced card's other face's picture, for the close-up's Turn over. */
  backArt?: string | null | undefined;
  /** Spec 0186 -- its states, as state sigils (on the battlefield, public; States.java). */
  states?: CardStates | undefined;
  lostAbilities?: boolean | undefined;
  /**
   * Spec 0085 (4 A) -- the exiled cards this permanent holds ("card:N", each
   * in `exile`), as the game links them: Banishing Light's, Fiend Hunter's,
   * an imprint, a Hideaway card.
   */
  holds?: string[] | undefined;
  /** Spec 0079 -- in a report window: where a card the spell aimed at is now ("in Bob's hand"). */
  toSaid?: string | undefined;
  /**
   * Spec 0103, items 1-2 -- in a report window: that card on the table
   * ("card:N"), sent only while this viewer's board shows it.
   */
  table?: string | undefined;
}

/** Specs 0103 (item 5) and 0252 -- what a player did this turn (no mana spent: Decided 3). */
export interface ThisTurn {
  spells: number;
  /** How many cards; never which. */
  drawn: number;
  landPlayed: boolean;
  lifeGained: number;
  lifeLost: number;
  attacked: boolean;
  leftBattlefield: boolean;
  crime: boolean;
}

export interface SnapshotPlayer {
  seat: number;
  name: string;
  life: number;
  /** Spec 0101, row 7 -- "prevent the next N damage" waiting for this player (Forge's total). */
  preventNext?: number | undefined;
  /**
   * Spec 0102, item 2 -- another player controls this one now (Mindslaver):
   * that seat (Forge's Player#getControllingPlayer); absent otherwise.
   */
  controlledBy?: number | undefined;
  /** Spec 0102, item 2 -- the card that made it so ("card:N"), when this viewer may see it. */
  controlledFrom?: string | undefined;
  /**
   * Spec 0103, item 5 -- this turn so far, Forge's own counts: spells this
   * player cast, life it gained, whether a permanent it controlled left the
   * battlefield. Public. Absent from an older worker.
   */
  thisTurn?: ThisTurn | undefined;
  /** Counts, because a hand's SIZE is public and its contents are not. */
  handCount: number;
  libraryCount: number;
  graveyardCount: number;
  /** Phase 9 W-15 -- how many times this player has mulliganed (public). */
  mulligans?: number | undefined;
  /**
   * §6.96 — Forge's state on the player, carried generically: every
   * counter (poison, energy, experience...), every designation
   * (monarch, initiative, the city's blessing), and what is in the
   * command zone (a dungeon, an emblem, the Ring). Shown as sent.
   */
  counters: SnapshotCounter[];
  designations: string[];
  command: string[];
  /**
   * Phase 9 W-21 (Amendment 18) -- what each command-zone piece does, in
   * the game's own words, one per `command` entry and in its order: an
   * emblem's `says`; a dungeon's rooms. Empty from an older worker.
   */
  commandWords?: CommandWords[] | undefined;
  /** How many times the Ring has tempted this player; 0 for never. */
  ringTempted: number;
  /** Spec 0242 (Decision 105 S6 A) -- how cool this player is, in percent (Rainbow Dash); absent at 0. */
  coolness?: number | undefined;
  /** Dungeons this player has completed, one entry each time. */
  dungeonsCompleted: string[];
  /** §7.61 B6 — floating mana by colour ({"R": 1}); empty when there is none. Public. */
  manaPool: Record<string, number>;
  /**
   * Spec 0086, Amendment 1 -- the floating mana by colour and the card that
   * made it, in the pool's order (three black from Dark Ritual: one run of
   * 3); `from` absent when the game did not say or the card is now hidden.
   */
  manaFrom?: ManaRun[] | undefined;
  /** Spec 0086 -- each command-zone piece's id ("card:N"), one per `command` entry. */
  commandIds?: string[] | undefined;
  /**
   * Spec 0218 (Phase 12 Decision 92) -- the three sticker sheets the game
   * dealt this player, each sticker with whether it is used. Public (CR
   * 123.2c): its Stickers row opens them (spec 0250); absent when none.
   */
  stickerSheets?: StickerSheet[] | undefined;
  /**
   * Spec 0185 (Decision 50 D6) -- the plate's player states, each with the
   * card the game links to it and how long, when the game says; empty when
   * none (and from an older worker).
   */
  states?: PlayerState[] | undefined;
}

/** Spec 0185 -- the kinds of player state the plate shows. */
export type PlayerStateKind =
  | "hexproof"
  | "shroud"
  | "protection"
  | "cantLose"
  | "lifeCantChange"
  // Spec 0213 (Decision 87): speed, extra land plays, no maximum hand size.
  | "speed"
  | "extraLand"
  | "noMaxHand"
  // Spec 0252 (Decision 117): more rules on a player.
  | "cantGainLife"
  | "cantCast"
  | "castLimit"
  | "drawLimit"
  | "cantPlayLands"
  | "skipTurn"
  | "skipStep"
  | "handLimit"
  | "extraTurn"
  | "preventAll";

/** Spec 0185 -- one player state, as the worker sends it. */
export interface PlayerState {
  kind: PlayerStateKind;
  /**
   * Protection's "from ..." ("everything"). Spec 0252: the kind of spell ("creature",
   * "noncreature", "instant,sorcery", or "some": see `says`), the step skipped ("draw"),
   * or the damage prevented ("combat", "noncombat"); none for all of them.
   */
  what?: string | undefined;
  /** The card the game links to it, when it is public; never guessed. */
  from?: string | undefined;
  /** How long, when the game says: while its permanent stays, end of turn, a player's next turn, the game. */
  how?: "while" | "eot" | "nextTurn" | "game" | undefined;
  /** For "nextTurn": whose next turn (a seat). */
  until?: number | undefined;
  /** Spec 0213: speed's number; the extra lands each turn (none with `what: "any"`). Spec 0252: how many. */
  n?: number | undefined;
  /** Spec 0252: its card's own words, when only they say which spells. */
  says?: string | undefined;
}

/** Spec 0086 -- [n] floating mana of [colour] made by [from]. */
export interface ManaRun {
  colour: string;
  from?: string | undefined;
  n: number;
}

/** Spec 0086 (8) -- an emblem, with the card that made it (its tile wears that card's picture). */
export interface SnapshotEmblem {
  /** The emblem's own id, as in its owner's `commandIds`. */
  id: string;
  seat: number;
  /** The card that made it ("card:N"), absent when hidden or not known. */
  from?: string | undefined;
  /** Its maker's name (Sorin, Lord of Innistrad). */
  name?: string | undefined;
  art?: string | null | undefined;
  crop?: string | null | undefined;
}

/** Phase 9 W-21 -- one command-zone piece, in the game's own words. */
export interface CommandWords {
  name: string;
  /** An emblem's abilities. */
  says?: string | undefined;
  /** A dungeon's rooms, in its order: what each does, where it leads, the marker. */
  rooms?: { name: string; says: string; next: string[]; here: boolean }[] | undefined;
}

/** Spec 0045 -- some counters, and what put them on. */
export interface CounterOrigin {
  counter: string;
  added: number;
  from: string;
}

/** Spec 0045 -- the cards Forge last showed this viewer, face up. */
export interface SnapshotReveal {
  /** Changes with each new reveal, so a closed tray stays closed. */
  key: string;
  /** "Goblin Ringleader revealed:" */
  title: string;
  cards: SnapshotCard[];
  /** Phase 9 Amendment 12 -- which of a reveal and a report came last. */
  stamp?: number;
  /** Amendment 12 -- a report: the seat that acted. */
  by?: number;
  /** Amendment 12 -- the card that did it ("Demonic Tutor"). */
  source?: string;
  /**
   * Spec 0124 -- the game's own report (no player did it: `by` 0): what it is
   * about, in the medallion's line ("Your deck"), under the game's shield.
   */
  byWords?: string;
  /** Amendment 12 -- the whole action in this reader's words. */
  said?: string;
  /** Spec 0057, item 7 -- why, for a reveal paid as a cost ("to cast … for {1}{G} instead of {4}{G}"). */
  why?: string;
  /** Spec 0075 -- the pictures that are not cards: a colour chosen, a coin flipped. */
  marks?: ReportMark[];
  /**
   * Spec 0088 (Q3 C) -- the older reports this reader has not closed,
   * gathered with this one, oldest first: one-line rows at the top of the
   * same window. Each is a whole report (its own key, stamp and cards).
   */
  gathered?: SnapshotReveal[];
  /**
   * Spec 0258 item 23 (Decision 125) -- the open reports older than the ones
   * sent, oldest first, each named by its card: the column's footer "Earlier:
   * Ponder and Opt, in the play log". The page adds the ones it does not
   * show itself. Was spec 0172's count, "N earlier".
   */
  earlierCards?: string[];
}

/** Spec 0075 -- one picture in a report window that is not a card. */
export type ReportMark =
  | { kind: "color"; color: "white" | "blue" | "black" | "red" | "green" }
  | { kind: "coin"; won: boolean }
  /** Spec 0086 (8) -- a dungeon completed: its map. */
  | { kind: "dungeon"; dungeon: string };

/** One object on the stack — §7.61 B2, B3. */
export interface StackEntry {
  /** "stack:N", the snapshot's own id, which a counterspell's option names. */
  id: string;
  description: string;
  /** The card it came from, "card:N"; null when unknown. */
  source: string | null;
  /** As this viewer may know it ("Face-down" for a face-down spell). */
  name: string;
  /** Spec 0245 -- it is MTG Arena's rebalanced version of that card. */
  rebalanced?: true | undefined;
  controller: number | null;
  /** "spell" | "ability" | "trigger" */
  kind: string;
  targets: TargetRef[];
  /** Its picture, from the caster's deck, when this viewer may see it. */
  art: string | null;
  /** Spec 0051 -- its art crop, beside `art`. */
  crop?: string | null;
  /** A spell's printed mana cost ("{1}{R}"), when this viewer may know it. */
  manaCost: string | null;
  /** Spec 0230 (Decision 100) -- a spell's words, shown only where its picture fails to load. */
  rulesText?: string | undefined;
  /** Spec 0230 -- its source is a flipped card: the picture upside down. */
  flipped?: boolean | undefined;
  /** Spec 0045 -- why a trigger triggered ("Ajani's Pridemate entered the battlefield"). */
  why?: string | null;
  /** Spec 0079 -- a copy of a spell (Fork's, storm's), and the entry it copies ("stack:N") while that is there. */
  copy?: boolean | undefined;
  copyOf?: string | undefined;
  /**
   * Spec 0082 -- the batch a copy put onto the stack was made in
   * ("copies:N": storm's four, a Resonator's one): stable while it lasts.
   */
  group?: string | undefined;
  /** Spec 0082 -- on the stack, the id this copy had on its way ("copying:N"): the same copy. */
  copyingId?: string | undefined;
  /** Spec 0082 -- a copy on its way (`copying`) whose new targets are being chosen now. */
  aiming?: boolean | undefined;
  /** Spec 0083 (18 B) -- a split-second spell (nobody may answer while it is on the stack). */
  splitSecond?: boolean | undefined;
  /**
   * Spec 0105 -- the top of the stack resting before it resolves, nobody
   * having been asked about it: the game waits `ms` from this board
   * (`arriveMs` of it allowed for the card to reach the stack on the
   * slowest screen). Presentation only (PROTO-007): absent, there is no ring.
   */
  rest?: StackRest | undefined;
  /** Spec 0083 (18 B) -- a spell that can't be countered (Abrupt Decay). */
  cantBeCountered?: boolean | undefined;
  /** Spec 0101, row 6 -- a ward trigger (Forge's keyword origin). */
  ward?: boolean | undefined;
  /** Spec 0086, Amendment 1 -- a trigger that is the monarch's or the initiative's own. */
  from?: "monarch" | "initiative" | undefined;
  /** Spec 0100, item 1 -- the X its caster paid. */
  x?: number | undefined;
  /** Spec 0100, item 2 -- every mode, as printed, the chosen ones marked. */
  modes?: SpellMode[] | undefined;
  /** Spec 0100, item 3 -- the extra costs paid ("kicked", "overloaded", "evoked", "entwined", "escalated"). */
  extra?: string[] | undefined;
  /** Spec 0100, item 3 -- multikicker: how many times. */
  kicks?: number | undefined;
  /** Spec 0100, item 3 -- an overloaded spell: the permanents it would affect now ("card:N"). */
  hits?: string[] | undefined;
  /**
   * Spec 0100, item 4 -- divided damage: each target's share, by its key
   * (the target's `object`, or "player:N"), when the caster chose the split.
   */
  shares?: Record<string, number> | undefined;
}

/** Spec 0105 -- how long the top of the stack rests (`StackEntry.rest`). */
export interface StackRest {
  ms: number;
  arriveMs: number;
}

/** Spec 0100, item 2 -- one mode of a modal spell. */
interface SpellMode {
  text: string;
  chosen: boolean;
}

/** Spec 0100 -- the key a target's share is kept under. */
export function targetKey(t: TargetRef): string {
  return "object" in t ? t.object : `player:${t.player}`;
}

/** Combat, while there is one — §7.61 B4. Forge's record. */
export interface CombatState {
  attackers: { id: string; target: TargetRef }[];
  blocks: { blocker: string; attacker: string }[];
}

/** Phase 10 A-13 -- one fight of a combat damage step, as Forge's combat stood when it began. */
export interface CombatFight {
  attacker: string;
  defender: TargetRef;
  /** In Forge's damage-assignment order. */
  blockers: string[];
}

/** One wave of damage — §7.61 B13. A new key is a new wave. */
export interface DamageState {
  key: string;
  hits: {
    source: string;
    target: TargetRef;
    amount: number;
    deathtouch?: boolean;
    /** Spec 0077 -- an infect hit: poison counters, not life (CR 120.3b). */
    infect?: boolean;
    /**
     * Spec 0080 -- damage a prevention effect stopped (Holy Day, protection
     * from a colour): its would-be amount; `amount` is then 0.
     */
    prevented?: number;
    /** Spec 0101 -- what stopped it, when a survive kind of its own: a shield counter, "prevent the next N". */
    by?: "shield" | "prevent-next";
  }[];
  /** Phase 10 A-13 -- the damage a combat damage step dealt: which step. Absent for a spell's. */
  combat?: "first-strike" | "regular";
  /** Spec 0084 -- a fight or bite spell's damage (Prey Upon, Ram Through): `fights` says who fought whom. */
  fight?: boolean;
  /** Phase 10 A-13 -- who fought whom in that step (the dead included). */
  fights?: CombatFight[];
  /** Phase 10 A-13 -- life gained as it was dealt (lifelink), and from what when the game knows. */
  gains?: { player: number; amount: number; source?: string }[];
}

/** Spec 0077 -- one change to a player's life or poison, as the game made it. */
export interface LifeChange {
  player: number;
  /** "damage" and "loss" take life, "gain" adds it, "poison" gives poison counters. */
  kind: "damage" | "loss" | "gain" | "poison";
  /** Always above 0. */
  amount: number;
  /** The card it came from ("card:N"), when the game says and this reader may know. */
  source?: string;
  /** In a combat damage step's damage: played with the fights. */
  combat?: boolean;
}

/** Spec 0077 -- the round's life and poison changes, in order. A new key is a new round. */
export interface LifeChanges {
  key: string;
  changes: LifeChange[];
}

/** Spec 0245 -- something everybody saw happen to a hand ([what], and [then] what became of it). */
export interface SeenSince {
  what: string;
  count: number;
  /** What it is, when everybody has seen it. */
  name?: string;
  then?: string;
}

/** Spec 0245 -- another player's hand as this viewer saw it on [turn]. */
export interface SeenHand {
  seat: number;
  turn: number;
  /** How many cards the hand held then (more than [cards] when only some were shown). */
  of: number;
  cards: SnapshotCard[];
  since: SeenSince[];
}

/** §6.40 — the board as one seat may see it. */
export interface Snapshot {
  stateRevision: number;
  /**
   * §6.70 — which Forge game of the match this board is from.
   *
   * 1 for an ordinary match. Karn Liberated restarts the game inside
   * the same match, and the board after it is a different game, not
   * a rearranged one: the turn starts again from 1.
   */
  gameEpoch: number;
  /** §6.96 — "day" or "night" once a daybound card has made it one; null before. */
  dayTime: string | null;
  turn: number;
  phase: string;
  /**
   * Spec 0213 (Decision 87) -- the steps a replacement skipped this turn
   * (Eon Hub): Forge's phase name, the card when it can be said and its own
   * words. Absent when none.
   */
  skipped?: SkippedStep[] | undefined;
  /** Spec 0252 -- combat phases still waiting this turn, past the one under way. */
  extraCombats?: number | undefined;
  activeSeat: number;
  /** §7.61 B1 — who holds priority now; not always the active seat. Null if not sent. */
  prioritySeat: number | null;
  seat: number;
  players: SnapshotPlayer[];
  /**
   * What Forge TOLD this viewer, oldest first — P6-AM. Spec 0124: always
   * empty now (the grey "GAME" notices are gone; their last line, the ante
   * cards, is a report window), still sent by the worker; no history list
   * since 2026-12-07 (spec 0124's trigger). Nothing on the page reads it.
   */
  notices: string[];
  /**
   * Spec 0097, item 2 -- this viewer's own turn is being passed for them
   * (nothing they can play): the turn, and why ("2 lands, no land in hand").
   * The act button says it during that turn only. Absent otherwise.
   */
  passing?: SnapshotPassing | null;
  battlefield: SnapshotCard[];
  /** Phase 9 W-17 -- the dice rolled lately (public); absent from an older worker. */
  rolls?: SnapshotRoll[] | undefined;
  /** Spec 0062 -- the latest payment steps (each mana paid); absent from an older worker. */
  payments?: SnapshotPayment[] | undefined;
  /**
   * Phase 10 A-00 -- the cards moved since the last board, as the game
   * moved them: where from, where to, why. Empty from an older worker (the
   * board then compares boards, as before). A move this viewer can't see
   * at either end carries no card.
   */
  moves?: SnapshotMove[] | undefined;
  hand: SnapshotCard[];
  /**
   * §6.37, §6.38 — other players' hand cards that FORGE says this
   * viewer may see: under Mindslaver, the controlled player's hand;
   * with Telepathy, an opponent's. Never a hidden card, not even as
   * a blank: the page has nothing to hide.
   */
  otherHands: SnapshotCard[];
  /**
   * Spec 0245 (Decision 107 S9) -- hands this viewer has looked at and can't
   * be sure of any more: each as it was seen, and what everybody at the table
   * saw happen to it since. Absent when there is none.
   */
  seenHands?: SeenHand[] | undefined;
  /** Spec 0042 -- the spell being cast: on the stack zone, not yet on the stack. */
  casting: SnapshotCard[];
  graveyard: SnapshotCard[];
  /**
   * Every player's exile, as this viewer may know it (public; a
   * face-down exiled card stays "Face-down"). Owner 2026-10-21: counted
   * beside each graveyard, and opened the same way.
   */
  exile: SnapshotCard[];
  /** The stack, as Forge orders it (the top, which resolves next, first). */
  stack: StackEntry[];
  /**
   * Spec 0082 -- copies on their way onto the stack (storm's, Fork's, a
   * Strionic Resonator's), top first: each while it is asked "new target?"
   * (`aiming`) and while the game holds it until its maker has resolved.
   * Never cast, so never in `casting`. Ids "copying:N"; empty when none.
   */
  copying?: StackEntry[];
  /** §7.61 B4 — null outside combat. */
  combat: CombatState | null;
  /** §7.61 B13 — the newest damage wave, or null. */
  damage: DamageState | null;
  /** Spec 0077 -- this round's life and poison changes, or null. */
  life?: LifeChanges | null;
  /** Spec 0080 -- this round's phase changes (out: phased out; else phased in). */
  phased?: { card: string; out: boolean }[];
  /**
   * Spec 0080 -- this round's survivors: a regeneration shield used, or a
   * destroy an indestructible permanent shrugged off. Spec 0089 (Q4 B) --
   * "umbra": an Aura's umbra armor (`by`) was destroyed instead.
   */
  survived?: { card: string; how: SurviveHow; by?: string }[];
  /**
   * Spec 0101, item 2 -- stack entries that left without resolving this
   * round: countered (a counterspell, Stifle, ward) or ended (Time Stop),
   * by the card whose effect did it.
   */
  left?: { stack: string; why: "countered" | "ended"; by?: string }[];
  /** Spec 0101, item 3 -- the creatures the game offers as blockers, from the attack until the blocks. */
  blockerCandidates?: string[];
  /**
   * Spec 0125, item 1 -- a lone block the game refused this round because the
   * attacker has menace: the attacker and the creatures that tried to block
   * it (still in `combat.blocks`). Told once, to every board.
   */
  blockRefused?: { attacker: string; blockers: string[]; why: "menace" }[];
  /** Spec 0084 -- the seats whose library was shuffled this round (a fetch land, a tutor). */
  shuffles?: number[];
  /** Spec 0084 -- the vehicles crewed this round, and the creatures that crewed each. */
  crewed?: { card: string; by: string[] }[];
  /** Spec 0045 -- the cards Forge last showed this viewer, or null. */
  reveal?: SnapshotReveal | null;
  /** Phase 9 Amendment 12 -- who did what, in this reader's words. */
  action?: SnapshotReveal | null;
  /**
   * Spec 0083 (17) -- permanents whose identical replacement effects just
   * applied without a question (two Leylines of the Void exiling a card):
   * the page pulses them gold, once per key.
   */
  pulse?: { key: string; cards: string[] } | null;
  /** Spec 0086 (8) -- every emblem, with the card that made it; empty when none. */
  emblems?: SnapshotEmblem[];
  /**
   * Spec 0088 (Q4 C) -- the top card of each library this viewer may see
   * (public, or theirs to look at), each with its `owner`, `public` and
   * `uses`. Absent when there is none to show.
   */
  libraryTop?: SnapshotCard[];
  /**
   * Spec 0103, item 4 -- the cards THIS viewer put on top of its own library
   * in an order it chose, top first (Brainstorm's put back, a scry kept on
   * top); sent to the owner alone, each under a stand-in id ("known:S:I").
   * Absent when nothing is known.
   */
  knownTop?: SnapshotCard[];
  /**
   * Spec 0215 (Phase 12 Decision 90, S3 A) -- THIS viewer's own sideboard,
   * sent to its owner alone (the other player's is never on the wire, not
   * even its count). Absent when the viewer has none.
   */
  sideboard?: SnapshotCard[];
  /**
   * Spec 0215 (S2 B) -- each chosen companion waiting in its owner's command
   * zone (public; `owner` says whose), drawn as a small face-up card beside
   * that player's plate. Its {3} ability is an ordinary action on its id.
   */
  companions?: SnapshotCard[];
  /**
   * Spec 0047 -- the PUBLIC view, sent to spectators: no hand, nothing
   * face down. `seat` is then the side it is drawn from, not the viewer's.
   */
  spectator?: boolean;
}

/** Spec 0213 -- a step skipped this turn: Forge's phase name ("UPKEEP"), and the card that did it when said. */
export interface SkippedStep {
  step: string;
  from?: string | undefined;
  /** Spec 0250 -- that card's id, for its picture. */
  card?: string | undefined;
}

/** Spec 0080, 0089, 0101 -- how a card survived: Forge's own way. */
export type SurviveHow = "regenerated" | "indestructible" | "umbra" | "shield";

export type Survivor = { card: string; how: SurviveHow; by?: string };

/**
 * Phase 10 A-00 -- one card's move, as the game made it. §6.49 — a
 * presentation hint, never authority: the snapshot it came with is.
 */
export interface SnapshotMove {
  /**
   * "card:N"; absent when this viewer can't see where the card is now (the
   * other player's hand, any library): the game never sends an id for a card
   * in a zone hidden from the viewer (2026-11-08). The page pairs such a move
   * with the card gone from the board it drew before (fromSnapshot).
   */
  card: string | null;
  from: { zone: string; seat: number | null };
  to: { zone: string; seat: number | null };
  /**
   * Why it left the battlefield, when the game says. Spec 0061, item 4: and
   * why it went to a graveyard -- "cycled", "discarded", "countered", "died".
   */
  why:
    | "destroyed"
    | "sacrificed"
    | "cycled"
    | "discarded"
    | "countered"
    | "died"
    /** Spec 0079 -- a spell that did nothing: its targets were gone. */
    | "fizzled"
    /** Spec 0080 -- exiled and returned in one go (Ephemerate): battlefield to battlefield, `via` its exile. */
    | "flickered"
    | null;
  /** Spec 0080 -- a flicker's exile, on its way back: whose. */
  via?: { zone: string; seat: number | null } | null;
  /**
   * Phase 10 A-10 -- the permanent this card merged into ("card:N"): a meld
   * partner going to exile, a mutating card going to the merged zone. Only
   * with a named card.
   */
  into?: string | null;
  /**
   * Phase 10 A-14 -- where in the library a card went: "top", "bottom", or
   * "shuffled" in (its place then unknown to anyone). Only on a move into a
   * library, and only when the game knows (null: somewhere else, or an
   * older worker).
   */
  where?: "top" | "bottom" | "shuffled" | null;
  /**
   * Spec 0078, item 4 -- a creature leaving the battlefield: its power and
   * toughness as it last stood there (Grasp of Darkness on a 4/4: 0/0).
   * Only with a named card.
   */
  last?: { power: number; toughness: number } | null;
  /**
   * Spec 0084 -- sacrificed as a cost, by its own ability or a Saga's end
   * (a Treasure, a fetch land, a Clue): used up, not killed. Only with a
   * named card.
   */
  spent?: boolean;
}

/** Spec 0097, item 2 -- see Snapshot.passing. */
export interface SnapshotPassing {
  turn: number;
  why: string;
}
