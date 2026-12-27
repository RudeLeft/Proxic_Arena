// A question the server asks this player: its options, what it is about and
// how its window is laid out. Types only; the reader is readDecision.ts.

import type { StickerFacts } from "../cards/cardStates";
import type { SnapshotCard } from "./board";

export interface DecisionOption {
  actionId: string;
  label: string | null;
  /**
   * PHASE_07 §7.61 B5 — what the option is about: "card:N", "stack:N"
   * or "player:SEAT", so the board can be clicked to answer. The page
   * never parses an actionId to find this out. Several options may
   * share an object (a card's abilities, §7.29).
   */
  objectId: string | null;
  /**
   * §7.61 B8 — false when Forge's own payment check says this cannot
   * be paid right now. Shown dimmed, still choosable (§7.54): Forge
   * has the last word. Absent from the frame means payable.
   */
  payable: boolean;
  /** What a spell costs right now, Forge's reckoning ("{R}"); null otherwise. */
  cost: string | null;
  /** Phase 9 W-12 -- a named card's type line ("Creature — Goblin Scout"). */
  types?: string | null;
  /**
   * Spec 0057, item 5 -- for a card that can be played or discarded for
   * something: what this option does with it, in the game's words.
   */
  use?: OptionUse | null;
  /**
   * Spec 0107 -- a "Change split" option (a blocked trampler's, at declare
   * blockers): the fight it changes. It is about no object; the board draws
   * it as its own small button under the attacker (`fight.attacker`).
   */
  fight?: DamageFight | null;
  /**
   * Spec 0172 (Phase 12 Standard 3, proposal 3d rule 2) -- a yes/no
   * question's yes or no, from the worker; absent for any other option. The
   * page never tells them apart by a label's first word.
   */
  role?: "yes" | "no" | null;
}

/**
 * Phase 9 W-16 -- something a card can't do now, and why. Spec 0061, item 1:
 * `use` "land" or "spell" for the PLAY of a card whose only choices throw it
 * away ("Play it as your land" -- "You've already played a land this turn").
 */
export interface NotNowRow {
  label: string;
  why: string;
  use?: "land" | "spell";
}

/** Spec 0057, item 5 -- an option of a play-or-discard card. */
export interface OptionUse {
  /**
   * "land" | "spell" (the play), "cycling" | "landcycling" | "channel" (discards
   * it), or "facedown" (cast face down, spec 0258 item 20).
   */
  kind: string;
  /** "Play it as your land", "Cast it", "Cycle it instead"… */
  title: string;
  /** What it means: "It comes in tapped.", "Discard Forgotten Cave and draw a card. …" */
  line: string | null;
  /** Its mana, when it has one ("{R}"). */
  cost: string | null;
}

export interface Decision {
  decisionId: number;
  /**
   * The seat the decision is ABOUT.
   *
   * Usually your own. Under a control effect it is somebody
   * else's, and you need to be told, because "choose an attacker"
   * means something different when the creatures are not yours.
   *
   * There is no `authorisedSeat` here on purpose: that is the
   * server's conclusion, and this frame only ever reaches the
   * player it authorised (§6.38).
   */
  actedForSeat: number;
  kind: string;
  stateVersion: number;
  options: DecisionOption[];
  /**
   * Some decisions have no "no".
   *
   * Discarding to hand size is the plain case: the rules say
   * discard, so only WHICH is open. The page must not offer a
   * Pass the server will refuse -- a button that always fails is
   * worse than no button.
   */
  mandatory: boolean;
  /**
   * Forge's own wording for the question, when it has any.
   *
   * A generic chooser is unanswerable without it — a list of
   * creature names with no question attached could be "choose
   * one to sacrifice" or "choose one to save".
   */
  prompt: string | null;
  /**
   * P6-AG — answered by SEARCHING, not by choosing from a list.
   *
   * Naming any card allows ~30,000 names. The question arrives
   * with `optionCount` and no options; the page sends what the
   * player types and is sent what matched (`results`). Only a name
   * the server has sent can be the answer.
   */
  searchable: boolean;
  optionCount: number;
  results: SearchResults | null;
  /**
   * PHASE_07 B7 (owner 2026-10-21) — why each of your cards that is not
   * offered cannot act now, by object id ("card:N"): "Came in this turn
   * — it can't attack yet." Shown when such a card is clicked.
   */
  unavailable: Record<string, string>;
  /** Phase 9 W-16 -- each permanent's abilities not offered now, and why, by object id. */
  notNow?: Record<string, NotNowRow[]> | undefined;
  /** Phase 9 Amendment 13 -- on a payment question, the mana still due ("{1}{R}"). */
  owing?: string | null;
  /**
   * Spec 0097 -- why the game refused the answer just given, on the question
   * asked again: an attack or a block a rule forbids (said on the combat
   * button), a name the card won't take (said in red in the naming window).
   */
  refused?: string | null;
  /**
   * Owner 2026-10-22 — what a question you can back out of is about (the
   * spell being cast, the ability being paid for), so Cancel says what it
   * undoes. Null when the server says nothing.
   */
  about: DecisionAbout | null;
  /**
   * Spec 0173 (Decision 35) -- the stack entry ("stack:N") this question
   * belongs to while it resolves: its window points at that card. Absent
   * otherwise.
   */
  resolving?: string | null;
  /**
   * Spec 0001 D3 (owner 2026-10-22) — the cards this question shows you
   * alone (a scry's or a surveil's top cards), as pictures, described as
   * a snapshot describes a card. Empty for every other question.
   */
  looking: SnapshotCard[];
  /**
   * Phase 9 W-07..W-10 (owner 2026-11-01) — how the tray lays the question
   * out, from the game's own facts: where the cards go, which end the
   * first pick lands at, a shuffle that may follow, the hidden zone the
   * cards are in, a Fact or Fiction split or its two piles. Absent for
   * every other question.
   */
  arrange?: DecisionArrange | null;
  /**
   * Spec 0005 — a response window: your OWN spell or trigger is on top of
   * the stack. The page counts down and passes for you if you let it run
   * out (Phase 8 Amendment 4); anything that shows you are acting pauses it.
   */
  window: boolean;
  /**
   * Spec 0070 -- a cost paid by picking cards one at a time: what it does to
   * the cards picked so far, and which they are. Each is marked on the
   * table at once (a Ribbon; a tap leans), and clicking one again takes it
   * back with its `actionId` -- an answer the question accepts beside its
   * options. Only the paying player is sent it. Null for every other question.
   */
  picking?: DecisionPicking | null;
  /**
   * Spec 0112 -- an "each player" sacrifice (Barter in Blood): what each
   * player asked before you sacrificed, in the game's order, the cards now in
   * a graveyard. The window's first line. Empty for every other question,
   * and when they sacrificed nothing.
   */
  earlier?: DecisionEarlier[];
}

/** Spec 0112 -- one earlier player's sacrifice (see Decision.earlier). */
export interface DecisionEarlier {
  seat: number;
  /** The board's ids and names, in the order they chose. */
  cards: { id: string; name: string }[];
}

/** Spec 0070 -- the cards picked so far for a cost (see Decision.picking). */
export interface DecisionPicking {
  /** The Ribbon's word, the game's: "TAP", "SACRIFICE", "TO HAND"... */
  word: string;
  /** Its colour, by what the cost does: tap, untap, sacrifice, exile, hand, library, reveal, discard, other. */
  tone: string;
  /** Picked to tap: the card leans as a tapped card does (never sideways before it is paid). */
  lean: boolean;
  /** In the order picked. */
  picked: { objectId: string; actionId: string; label: string }[];
  /**
   * Spec 0175 (Decision 36) -- how many the question needs, when the game
   * says: at least `least`, at most `most` ("1 of 2" in the window).
   */
  least?: number;
  most?: number;
}

/** Item 5 -- one attacker's combat damage, to split among its blockers. */
export interface DamageFight {
  damage: number;
  attacker: string | null;
  blockers: { card: string; lethal: number }[];
  /** The defending player may take damage once every blocker has lethal (trample). */
  trample: boolean;
  /** The defending player may take any of it (it divides as it chooses). */
  divides: boolean;
  /**
   * Spec 0107 -- on a "Change split" option: the split the game makes for
   * the player when they don't change it (lethal to each blocker in order,
   * the rest to the player); absent on a damage question.
   */
  usual?: { blockers: number[]; player: number } | null;
}

/** Phase 9 W-07..W-10 — how a tray question is laid out (see Decision.arrange). */
export interface DecisionArrange {
  /**
   * Spec 0239 (G3) -- an attack: what the creatures still offered can attack
   * ("player:2", "card:9": players, planeswalkers and battles), the game's
   * own answer. Null on any other question.
   */
  attack?: string[] | null;
  /** Spec 0239 (G12) -- two piles: the card's own words for what happens to them. */
  says?: string | null;
  /** Where the cards go: "top", "bottom" (of the library), "graveyard", … */
  to: string | null;
  /** Which end the FIRST pick lands at: "top", "bottom", or "first" in. */
  first: string | null;
  /** Ponder: "you may shuffle" is asked after the order. */
  shuffle: boolean;
  /**
   * The hidden zone the cards are in: "library", another player's "hand",
   * (spec 0215) the chooser's own "sideboard", or "other": several places,
   * or none yet (a spellbook's cards).
   */
  zone: string | null;
  /**
   * Spec 0215 (Phase 12 Decision 90, S2) -- the engine's companion choice
   * before the opening hands: the page asks "Use Lurrus of the Dream-Den as
   * your companion?" (spec 0227; Use Lurrus / Not this game). Sent to the
   * chooser only.
   */
  companion?: boolean;
  /** Spec 0104 -- another player's hand: whose (their seat). */
  owner?: number | null;
  /**
   * Spec 0104 -- per card shown with the question but not offered (its id
   * in `looking`), the game's reason in plain words: "mana value 1", "a
   * land". Sent to the chooser only, with the question.
   */
  why?: Record<string, string> | null;
  /** Fact or Fiction: the cards are being split into two piles. */
  split: boolean;
  /** Fact or Fiction: the two piles to choose from -- the cards you may see, and how many. */
  piles: { cards: string[]; count: number }[] | null;
  /**
   * Owner 2026-11-01 (item 5) -- combat damage to assign: how much, each
   * blocker in the game's order with what it still needs to die, and
   * whether the player can take some (trample, or a creature that divides
   * its damage as it chooses).
   */
  damage?: DamageFight | null;
  /** Phase 9 W-11 (Amendment 14) -- a number question, for the dial. */
  number?: NumberLayout | null;
  /** Phase 9 W-11 (Amendment 14) -- one share of a split, with the whole split. */
  divide?: DivideLayout | null;
  /** Phase 9 W-12 (Amendment 16) -- naming a card. */
  name?: NameLayout | null;
  /** Phase 9 Amendment 17 -- a target question: what is chosen so far. */
  targets?: TargetsLayout | null;
  /** Phase 9 W-17 (Amendment 19) -- a roll question's dice. */
  dice?: DiceLayout | null;
  /** Phase 9 W-17 -- a two-way choice's kind (Forge's BinaryChoiceType: "HeadsOrTails", "IncreaseOrDecrease"...). */
  binary?: string | null;
  /** Phase 9 W-17 -- the sprocket the crank marker moves to next turn. */
  crankNext?: number | null;
  /** Phase 9 Amendment 21 -- a mode question's count (see ModesWindow). */
  modes?: {
    num: number;
    min: number;
    repeat: boolean;
    budget: number | null;
    spent: number | null;
    chosen: string[];
    paws: number[];
    escalate: string | null;
    /**
     * Spec 0258 item 2 -- the printed modes the rules leave out now, each
     * with why ("No spell to counter"); `at` is how many offered modes come
     * before it.
     */
    cant?: { at: number; text: string; why: string }[];
  } | null;
  /** Phase 9 Amendment 20 -- the dungeons offered, each with its rooms (the game's words). */
  dungeons?: { name: string; rooms: { name: string; says: string; next: string[] }[] }[] | null;
  /**
   * Spec 0058, item 8 -- "which resolves first?" for a mutated creature:
   * by option id, the card among its cards that printed that trigger, on
   * top or underneath, and the ability's words.
   */
  sources?: Record<string, TriggerSource> | null;
  /** Spec 0061, item 3 -- discarding to hand size: how many cards are still to go. */
  discard?: number | null;
  /**
   * Spec 0204 -- on willPutCardOnTop: the game's clash (both players' top
   * cards were revealed to both), not a scry of one card.
   */
  clash?: boolean;
  /** Spec 0218 (Q1 A) -- the sticker window's sheets. */
  stickers?: StickerLayout | null;
  /** Spec 0218 (Q2 A) -- a name sticker's word and the card it goes on. */
  stickerName?: { word: string; target: string | null } | null;
}

/** Spec 0218 -- one sticker in the sticker window: an answer, used, or not offered and why. */
export interface WindowSticker extends StickerFacts {
  /** The answer's option id ("chooseSticker:N"), when the game offers it. */
  option?: string;
  /** The game's reason it is not offered ("Needs 5 tickets. You have 3."). */
  why?: string;
}

/**
 * Spec 0218 (Phase 12 Decision 92, Q1 A) -- the sticker window's facts:
 * the card it goes on, the chooser's tickets, the card's own limits, and the
 * three sheets with each sticker an answer, used, or dimmed with a reason.
 * Sent to the chooser only, with the question.
 */
export interface StickerLayout {
  target: string | null;
  targetName: string | null;
  tickets: number;
  free: boolean;
  only: StickerFacts["kind"] | null;
  sheets: { name: string; stickers: WindowSticker[] }[];
}

/** Spec 0058, item 8 -- the card of a mutated creature a trigger came from. */
export interface TriggerSource {
  /** "card:N", one of the creature's `merged` cards. */
  card: string;
  name: string;
  place: "top" | "underneath";
  says: string | null;
}

/**
 * Phase 9 W-17 (Amendment 19) -- what a roll question's window draws: how
 * the roll may change ("reroll", "nudge", "swap", "swapValue", "ignore"),
 * the die's sides, the rolls offered, the cards letting the player change
 * it (snapshot ids) and its price ("{1}"); for "swapValue" the creature's
 * power and toughness.
 */
export interface DiceLayout {
  how: string;
  sides: number;
  rolls: number[];
  by: { id: string; name: string }[];
  price: string | null;
  power: number | null;
  toughness: number | null;
}

/**
 * Phase 9 Amendment 17 -- a target question's state, from the game:
 * the targets chosen so far (snapshot ids, in order), whether that is
 * enough (a pass then goes on with them: Done), how many more may be
 * chosen, and the answer that backs out (the act button and Esc).
 */
export interface TargetsLayout {
  chosen: string[];
  enough: boolean;
  more: number;
  cancel: string | null;
  /** Spec 0266 item 3 -- the game's least and most targets (Forge's min and max). */
  least?: number;
  most?: number;
  /**
   * Spec 0267 item 5 (Decision 138 Q4 B) -- what each target after the first
   * adds to the cost, as a mana cost ("{1}", "{W}{U}"), when the spell's own
   * card raises its cost per extra target (Fireball, strive). From the game.
   */
  perTarget?: string;
  /**
   * Spec 0109, item 5 -- the target is for one mode of a modal spell (a
   * charm, escalate): the short window beside the big card keeps that
   * mode's line. From the game, never from the words.
   */
  mode?: boolean;
  /**
   * Spec 0172 (Decision 31) -- this part's own damage when it is a fixed
   * number (Arc Trail: 2, then 1), and whether it must be another target
   * than the parts before it ("any other target"). From the game.
   */
  damage?: number;
  other?: boolean;
  /**
   * Spec 0175 (Decision 37) -- a trigger the player may decline (Forge's
   * "may", OptionalDecider): its window's one "no" is the decline. From the
   * game; a trigger that must happen has no `cancel` and no `may`.
   */
  may?: boolean;
  /**
   * Spec 0176 (Decision 36) -- each chosen target's take-back answer, in the
   * order of `chosen`: a second click on it sends this. From the game.
   */
  back?: string[];
}

/**
 * Phase 9 W-12 -- naming a card: the window's title ("Name a nonland
 * card"), the card's own sentence about the name, and the cards this
 * player can see whose names it may name (they glow; a click names one).
 */
export interface NameLayout {
  title: string;
  says: string | null;
  objects: string[];
}

/**
 * Phase 9 W-11 -- what the dial needs besides the options: each option's
 * number in the options' order (a number is never read from a label),
 * how much mana can be made (null when no mana is asked), the keyword
 * paid each time and what each time costs, and the card's own sentence.
 */
export interface NumberLayout {
  values: number[];
  canMake: number | null;
  keyword: string | null;
  each: string | null;
  says: string | null;
  /**
   * Spec 0201 -- what the number counts, when it is not an X: "bid" (Pain's
   * Reward's starting bid, asked while the spell resolves); spec 0204:
   * "extra" (an optional extra cost paid that many times, Taste of
   * Paradise). Absent: an X.
   */
  counts?: string | null;
}

/**
 * Phase 9 W-11 -- a split ("divided as you choose"): the total, every
 * target in the order chosen with what a creature still needs to die,
 * which target this question is about, and each option's amount.
 */
export interface DivideLayout {
  total: number;
  /** "damage", "counters" or "amount". */
  what: string;
  targets: { object: string | null; lethal: number | null }[];
  at: number;
  values: number[];
}

/** The spell or ability a question is about. */
export interface DecisionAbout {
  name: string;
  /** "spell" | "ability" | "trigger" | "card" */
  kind: string;
  /** For a spell: the zone it is cast from ("hand", "graveyard", …). */
  from: string | null;
  /**
   * Phase 9 W-06 — this trigger is copy `copy` of `copies` copies of one
   * trigger going on the stack together (seven Boggart Shenanigans
   * triggers), so one answer can serve them all. Null otherwise.
   */
  copy: number | null;
  copies: number | null;
  /** Spec 0057, item 6 -- the card itself ("card:N"), on the battlefield or in your hand. */
  card?: string | null;
  /** Spec 0057, item 3 -- a cost you chose to pay: its action ("Sacrifice"). */
  act?: string | null;
  /**
   * Spec 0243 (Decision 106, S3 C) -- one choice of a cost with several parts:
   * the question naming them all ("Pay 1 life and sacrifice which creature?")
   * and the line under it ("Click the creature. That pays both.").
   */
  title?: string | null;
  line?: string | null;
  /**
   * Spec 0243 (Decision 106, S7 A) -- a vote: the seat whose vote it is. Not
   * always the one choosing (Illusion of Choice).
   */
  vote?: number;
  /** Spec 0057, item 3 -- what the ability does. */
  effect?: string | null;
  /**
   * Spec 0061, item 5 -- paying for an ability: what for, after "Pay {R}"
   * ("to cycle Forgotten Cave"), and the line under it.
   */
  pay?: string | null;
  then?: string | null;
  /** Spec 0172 (Decision 31) -- an equip or fortify ability, by its keyword ("Equip"). */
  keyword?: string | null;
  /**
   * Spec 0176 (Standard 4 item 3) -- what backing out gives back, from the
   * mana paid so far: `untap` some cards untap; `kept` the cards whose mana
   * can't be undone (it stays in the pool, they stay as they are); `cancel`
   * "stop" when backing out only stops choosing new targets (the spell keeps
   * its own). From the game, on the asker's own question only. Spec 0180:
   * "cast" when backing out cancels the spell at its first "Choose one".
   */
  untap?: boolean;
  kept?: string[];
  cancel?: "stop" | "cast" | "decline";
  /**
   * Spec 0203 (Decision 72) -- an attack or block tax (`kind` "tax"):
   * "attack" or "block", the creature paid for (its name; `card` is its id),
   * the first source's card ("card:N", the window's picture) and every
   * source on the battlefield (lit in its controller's colour). `name` is the
   * source(s), the from-line: "Propaganda and Ghostly Prison".
   */
  tax?: "attack" | "block";
  creature?: string;
  source?: string;
  sources?: string[];
  /**
   * Spec 0203 (Decision 73) -- paying for an "unless" (`cancel` "decline"):
   * what the payment keeps from happening to ("Giant Growth", for the title
   * "Pay {2} for Giant Growth?"; absent when it is no one card), and what
   * passing does ("Giant Growth is countered.").
   */
  unless?: string;
  decline?: string;
}

/** What one search matched: the best few, and how many there were. */
export interface SearchResults {
  query: string;
  options: DecisionOption[];
  total: number;
}
