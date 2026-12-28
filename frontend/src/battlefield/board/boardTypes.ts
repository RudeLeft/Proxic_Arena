// What the table is given to draw.

import type { ReactNode } from "react";
import type { FanCard, FanZone } from "./pileFan";
import type { CompanionSides } from "./companion";
import type { PayPip } from "../casting/manaBalls";
import type { Side } from "./sizes";
import type { Box, Geometry, LayoutCard } from "./layoutTypes";
import type { AnchorId, MergeKind } from "../motion/motion";
import type { TargetRef } from "../motion/arcs";
import type { LifeChanges } from "../../match/board";
import type { Moments, Opening, RestartSweep, ShowFrom, Survive, TileMove } from "./boardData";
import type { PayMark } from "../casting/payPicks";
import type { SizeChanges } from "../motion/sizeTicks";

/** A permanent as the board needs it: layout's fields plus its picture. */
export interface BoardCard extends LayoutCard {
  /** An imported picture's reference, or null (tokens, hidden cards,
   * back faces without a picture). */
  art: string | null;
  /** Spec 0051 -- its art crop, for the art window; null to zoom into `art`. */
  crop?: string | null;
  /** Spec 0220 / 0230 -- its rules text: drawn in the picture's place when it has none or it fails to load. */
  rulesText?: string | undefined;
  /** Spec 0266 item 9 -- its printed mana cost: the colour of its face when it has no picture. */
  manaCost?: string | null;
  /** Spec 0230 (Decision 100) -- a flipped Kamigawa card: its picture upside down (CR 710.2). */
  flipped?: boolean;
  /** The Ring-bearer (public): marked on the card, in words too. */
  ringBearer?: boolean;
  /**
   * Spec 0111 -- soulbond: its partner's name as this viewer may know it
   * ("a face-down creature" for one it may not), for the link mark's words.
   */
  pairedName?: string | undefined;
  /** Un-sets (public): the creature's sector, marked like the Ring-bearer. */
  sector?: string;
  /** Un-sets (public): the sprocket a Contraption is on. */
  sprocket?: number;
  /** Spec 0046: the mana a land makes ("W", "U"), from its abilities now. */
  makes?: readonly string[] | undefined;
  /** Spec 0045: what put its counters on, from the game. */
  counterFrom?: readonly { counter: string; added: number; from: string }[] | undefined;
  /** Spec 0243 -- the damage it dies at by its power (Zilortha), and what is left to deal. */
  dies?: { at: number; left?: number } | undefined;
  /** Spec 0078 (Phase 9 W-19's): its power and toughness as printed. */
  basePower?: number | undefined;
  baseToughness?: number | undefined;
  /**
   * Spec 0079 -- a copy (a Clone, a token copy), public; `copyOf` the card it
   * copied, while this viewer may see it. The gold copy mark.
   */
  copy?: boolean | undefined;
  copyOf?: string | undefined;
  /**
   * Spec 0082 -- prepared: the spell waiting on it (the game's link), drawn
   * as a gold-rimmed square with the spell's picture.
   */
  prepared?: { id: string; name: string; art: string | null; crop: string | null } | undefined;
  /**
   * Spec 0080 -- phased out (see-through and grey in its place, its square
   * mark; can't be clicked), its regeneration shields (the shield mark), and
   * indestructible (the hexagon mark), as the game says.
   */
  phasedOut?: boolean | undefined;
  shields?: number | undefined;
  indestructible?: boolean | undefined;
  /** Spec 0101, row 7 -- "prevent the next N damage" waiting on it: the pale round shield square with N. */
  preventNext?: number | undefined;
  /** Spec 0101, row 7 -- used on this board: the count it had and has now (it ticks down; at 0 it goes). */
  preventUsed?: { from: number; to: number } | undefined;
  /** Spec 0101, item 3 -- in this combat (attacking, blocking, offered as a blocker): its printed combat squares show. */
  inCombat?: boolean | undefined;
  /**
   * Spec 0083 (15 A) -- a Room: its two doors (drawn as the card's top and
   * bottom halves), and the halves still locked -- each a closed door with
   * the gold keyhole square.
   */
  doors?: readonly [string, string] | undefined;
  lockedHalves?: readonly ("top" | "bottom")[] | undefined;
  /**
   * Spec 0085 (4 A) -- the exiled cards it holds (the game's link): each a
   * picture tab on its edge, its picture and name as this viewer may know
   * them -- a face-down one the other player may not see is a back with no
   * name.
   */
  holding?: readonly HeldCard[] | undefined;
}

/** Spec 0085 -- a card a permanent holds in exile, as this viewer may know it. */
export interface HeldCard {
  id: string;
  name: string;
  known: boolean;
  art: string | null;
  crop: string | null;
  /** Whose exile pile it is in: the tab flies there when its holder goes. */
  seat: number;
}

export interface BoardHandCard {
  id: string;
  name: string;
  kind: string;
  types: string;
  power: number | null;
  toughness: number | null;
  art: string | null;
  /** Spec 0051 -- its art crop, for the art window. */
  crop?: string | null;
  /** The printed mana cost ("{1}{R}"); null for a land. */
  manaCost?: string | null;
  /** Spec 0220 -- its rules text, sent only when it has no picture. */
  rulesText?: string | undefined;
  /** Spec 0070, Amendment 1 -- the other player has seen it in its hand (the eye). */
  seen?: boolean;
}

/** Spec 0031 — a card in the opponent's hand: hidden (drawn as a back),
 * or one the server has shown this viewer. */
export interface OpponentHandCard {
  id: string;
  shown: BoardHandCard | null;
}

/** Who attacks what, and who blocks whom (§7.61 B4). */
export interface CombatView {
  attackers: readonly { id: string; target: TargetRef }[];
  blocks: readonly { blocker: string; attacker: string }[];
}

/** One object on the stack and what it targets (§7.61 B2, B3). */
export interface StackView {
  id: string;
  name: string;
  /** Its picture (the caster's deck's), when this viewer may see it. */
  art?: string | null;
  /** Spec 0051 -- its art crop, for the art window. */
  crop?: string | null;
  /** A spell's printed mana cost, when this viewer may know it. */
  manaCost?: string | null;
  /** Spec 0230 (Decision 100) -- a spell's words, drawn where its picture fails to load. */
  rulesText?: string | undefined;
  /** Spec 0230 -- from a flipped card: its picture upside down. */
  flipped?: boolean;
  /** "spell" | "ability" | "trigger" */
  kind?: string;
  /** Who cast or controls it, as the players read it (the Next label). */
  by?: string | null;
  /** The permanent it came from, if one is on the battlefield (an
   * activated ability); null for a spell, whose line starts at the stack. */
  source: string | null;
  /**
   * Spec 0084 -- an ability's or trigger's card that is no longer on the
   * battlefield (sacrificed to pay for it, Karn at 0 loyalty, a card cycled
   * from your hand): it lifts off where that card was drawn last.
   */
  leftFrom?: string | null;
  /**
   * Spec 0086, Amendment 1 -- a trigger from a picture in the rail: "monarch:1",
   * "initiative:2", or a dungeon's or emblem's card id; it rises from there.
   */
  riseFrom?: string | null;
  /**
   * Spec 0088 (Q1 A) -- a trigger whose card lies in a graveyard or exile
   * tile: the tile glows, the card rises and is shown (0074), and the trigger
   * lifts off it -- after the card has landed there, when it went there now.
   */
  showFrom?: ShowFrom;
  /** Spec 0088 (Q1 A) -- an ability of a card the other player cycled from their hidden hand: off the middle of their fan. */
  fromTheirHand?: number;
  targets: readonly TargetRef[];
  /** Spec 0028 — the seat that controls it: gold edge yours, red theirs. */
  seat?: number;
  /** Spec 0028 — its caster's picture, on the card's corner. */
  caster?: string | null;
  /** Spec 0028 — the card it is (a spell's own card), so a permanent spell
   * that resolves flies onto the table from its place in the stack. */
  card?: string | null;
  /** Spec 0043 — this many identical triggers, drawn as one ("×9"). */
  count?: number;
  /** Spec 0045 — what it does, in a player's words (the hover label). */
  does?: string;
  /** Spec 0079 -- a copy of a spell: the gold copy mark; `copyOf` the entry it copies. */
  copy?: boolean;
  copyOf?: string | null;
  /** Spec 0079 (Q3 B) -- the entries drawn as this one card "xN", the one that resolves next first. */
  members?: readonly string[];
  /**
   * Spec 0082 -- a card of copies made together: its lasting key (batch and
   * aim; never its first member's id), and what each member is (a spell
   * copy's own card), the same on its way and on the stack.
   */
  key?: string;
  things?: readonly string[];
  /** Spec 0082 -- copies on their way onto the stack: drawn beside the entry they copy. */
  waiting?: boolean;
  /** Spec 0082 -- one of them is being asked "new target?" now. */
  aiming?: boolean;
  /** Spec 0083 (18 B) -- split second: the gold stopwatch square; the stack locks while it is there. */
  splitSecond?: boolean;
  /** Spec 0083 (18 B) -- can't be countered: the gold seal square. */
  cantBeCountered?: boolean;
  /** Spec 0101, row 6 -- a ward trigger: the warded creature (it flares and rings as this rises). */
  ward?: string;
  /** Spec 0100, item 1 -- the X its caster paid: the gold X medallion. */
  x?: number;
  /**
   * Spec 0105 -- resting before it resolves, nobody able to answer it: the
   * game waits `ms` from the board that said so (`arriveMs` of it allowed
   * for the card to reach the stack). The ring on its corner empties over it.
   */
  rest?: { ms: number; arriveMs: number };
  /** Spec 0100, item 2 -- every mode as printed, the chosen ones lit, the rest struck through. */
  modes?: readonly { text: string; chosen: boolean }[];
  /** Spec 0100, item 3 -- the extra costs paid: "kicked" (a doubled beam), "overloaded" (the fan to `hits`), "evoked" (a grey beam to its caster's graveyard). */
  extra?: readonly string[];
  /** Spec 0100, item 3 -- multikicker's count. */
  kicks?: number;
  /** Spec 0100, item 3 -- an overloaded spell: what it would hit now. */
  hits?: readonly string[];
  /** Spec 0100, item 4 -- each target's share of divided damage, by target key ("card:N", "player:N"). */
  shares?: Readonly<Record<string, number>>;
}

/** Damage just dealt, one wave (one combat damage step, or one spell):
 * what Forge actually dealt (§7.61 B13). A new `key` is a new wave. */
export interface DamageWave {
  key: string;
  hits: readonly {
    source: string;
    target: TargetRef;
    amount: number;
    deathtouch?: boolean;
    /** Spec 0077 -- an infect hit: poison counters, not life. */
    infect?: boolean;
    /** Spec 0080 -- stopped by a prevention: its would-be amount (`amount` 0). */
    prevented?: number;
    /** Spec 0101 -- what stopped it: a shield counter, "prevent the next N" (else a plain prevention). */
    by?: "shield" | "prevent-next";
  }[];
  /** Phase 10 A-13 -- a combat damage step's: which step, who fought whom, life gained. */
  combat?: "first-strike" | "regular";
  /** Spec 0084 -- a fight or bite spell's (Prey Upon, Ram Through): played as the combat fight. */
  fight?: boolean;
  fights?: readonly { attacker: string; defender: TargetRef; blockers: readonly string[] }[];
  gains?: readonly { player: number; amount: number; source?: string }[];
}

/**
 * Phase 10 A-10 -- cards that merged into a permanent this update: a meld
 * (its partner left the table for exile) or a mutate (from the stack), as
 * the game's move record says (`into`).
 */
export interface Merge {
  kind: MergeKind;
  partners: string[];
}

/**
 * Phase 10 A-14 -- a card that went back to a hand, or onto or into a
 * library, from the table or the stack, as the game's move record says:
 * whose hand or library (`side`), where in the library (`where`, when the
 * game says), and whether this viewer can see it there (`hidden`: a library,
 * or the other player's hand).
 */
export interface Return {
  zone: "hand" | "library";
  side: Side;
  where: "top" | "bottom" | "shuffled" | null;
  hidden: boolean;
}

export interface BoardProps {
  battlefield: readonly BoardCard[];
  hand: readonly BoardHandCard[];
  /** Spec 0031 — the opponent's hand, fanned down from the top edge. */
  opponentHand?: readonly OpponentHandCard[];
  /** Whose that hand is, for its words. */
  opponentName?: string | undefined;
  /**
   * Spec 0067 -- a spectator's board: the name of the player drawn at the
   * bottom, said where a player's board says "you"/"your"/"yours". Null
   * (a player's own board) keeps "you".
   */
  viewerName?: string | null | undefined;
  /** Clicking the opponent's hand: opens the cards shown to the viewer;
   * absent when none are. */
  onOpponentHand?: (() => void) | undefined;
  /**
   * Spec 0106 -- clicking a fan's "+N": opens the pile viewer on that side's
   * pile (graveyard or exile) of the newest card the "+N" stands for.
   */
  onFanMore?: ((side: Side, zone: FanZone) => void) | undefined;
  /**
   * Spec 0107 -- "Change split": on your move at declare blockers, each
   * blocked trampler that can trample over gets a small button under it
   * (the canvas's look); a click answers with its option, and the damage
   * window follows. Only the attacker's own page is ever sent one.
   */
  splits?: readonly { attacker: string; actionId: string }[] | undefined;
  onSplit?: ((actionId: string) => void) | undefined;
  viewerSeat: number;
  /** Turns a picture reference into a URL (a match-scoped asset route in a
   * match, the reference itself for a synthetic board). */
  artUrl: (art: string) => string;
  /** Where a card that was not on the board came from (default: the
   * stack, which is where most permanents come from). */
  arrivals?: ReadonlyMap<string, AnchorId>;
  /**
   * Owner 2026-11-01 (item 2) -- a card the cast card is flying onto: not
   * drawn until the flight has landed, and it does not slide in itself.
   */
  flyingOnto?: string | null;
  /**
   * Spec 0174 (Gate 7a E0 0.4) -- the card in your hand floating as the
   * casting card before the game has cast it (a modal spell's modes, an
   * optional cost): not drawn in the hand meanwhile (its place kept).
   */
  castFromHand?: string | null;
  /** Spec 0249 -- the card being cast: gone from the hand, it has not left for a pile. */
  castingId?: string | null;
  /**
   * Spec 0072, item 1 -- the other player is casting a card from their
   * hidden hand: the back at this place in their fan (as it was) left for
   * the middle, and the backs after it close the gap. Applied only on the
   * board where their hidden backs went down by one; all backs look alike.
   */
  handLeft?: number | null;
  /** Where a card that left the board went (default: its controller's
   * graveyard). A card that moved to the hand needs nothing: it is still
   * drawn, and simply moves. */
  departures?: ReadonlyMap<string, AnchorId>;
  /** Phase 10 A-10 -- each permanent that cards merged into this update (the game says which). */
  merges?: ReadonlyMap<string, Merge>;
  /** Phase 10 A-14 -- each card that went back to a hand or a library this update (the game says). */
  returns?: ReadonlyMap<string, Return>;
  /**
   * Spec 0074 -- the cards discarded, milled, or moved out of a graveyard or
   * exile this update, as the game moved them (fromSnapshot's tileMoves).
   */
  tileMoves?: readonly TileMove[];
  /** Spec 0074 -- the spells countered this update (each spell's own card). */
  countered?: ReadonlySet<string>;
  /** Spec 0101, item 2 -- each stack entry that left without resolving, and the card whose effect did it. */
  leftBy?: ReadonlyMap<string, string>;
  /** Spec 0079 -- the spells that fizzled this update (each spell's own card): their targets were gone. */
  fizzled?: ReadonlySet<string>;
  /** Spec 0080 -- this update's flickers, survivors and phase changes, as the game says. */
  survive?: Survive | null;
  /** Spec 0089 (Q2 A) -- before the first turn: each hand's deal, mulligan and put-back. */
  opening?: Opening | null;
  /** Spec 0089 (Q2 A) -- your hand is in the opening-hand window: the table's is not drawn. */
  veilHand?: boolean;
  /** Spec 0089 (Q2 A) -- the opening's movements wait this long (the loading screen still up). */
  openingDelay?: number;
  /**
   * Spec 0102, item 1 -- the game restarted: every card drawn on the last
   * board sweeps into its owner's library, the piles empty into theirs, and
   * both libraries riffle. `onRestartSwept` is told when it is over (the
   * deal may begin).
   */
  restart?: RestartSweep | null;
  onRestartSwept?: (key: string) => void;
  /** Spec 0084 -- this update's spent cards, library shuffles and crews, as the game says. */
  moments?: Moments | null;
  /**
   * Spec 0091 -- the casting card is up: a spent card under it waits
   * ASIDE_MS, while it steps aside, before it folds and goes. Spec 0110: it
   * is up at the stack's next slot; this is how many stack cards it waits
   * over (GameScreen.tsx stackUnder), or null when nothing is being cast.
   */
  castCover?: number | null;
  /** Spec 0174 (E0 0.3) -- the stack size the casting card is placed for (castingStackBox's `seen`). */
  castCoverSeen?: number;
  /** Spec 0248 -- the digits of the biggest "×N" among them (castingStackBox's `many`). */
  castCoverMany?: number;
  /**
   * Spec 0091 Amendment 1 -- the card just cast, held aside, flies to this
   * stack entry's spot as its spell leaves the stack: the stack card waits,
   * unseen, this long (until it has landed) before it plays its leaving.
   */
  landingOnStack?: { id: string; ms: number } | null;
  /** Combat, while there is one (fire and shield lines, AMENDMENT 7). */
  combat?: CombatView | null;
  /** The stack, the object that resolves next FIRST. */
  stack?: readonly StackView[];
  /** Spec 0082 -- copies on their way onto the stack, each card beside the entry it copies. */
  copying?: readonly StackView[];
  /** A stack object the player is pointing at: its lines show too. */
  pointedStack?: string | null;
  /** What each hand card's cast costs right now, by card id (Forge's reckoning). */
  handCosts?: ReadonlyMap<string, string>;
  /**
   * Amendment 13 (item 2) -- the stack object of the spell whose cast card is
   * in the air: drawn invisible (its spot still there for the flight); and
   * the ones that were, which do not slide in again once shown.
   */
  hiddenStack?: string | null;
  /**
   * Spec 0174 (Gate 7a E0 0.2) -- told whether the stack's front card is
   * still on its way here (under its flight, rising, sliding in, just
   * landed): the response countdown starts only once it is not.
   */
  onFrontArriving?: ((arriving: boolean) => void) | undefined;
  /**
   * Spec 0120 (D10) -- the game is paused ([held]: a resting ring stops,
   * grey, "Paused"); [epoch] counts the times it went on: the ring then runs
   * a whole rest again (REST_AGAIN_MS), as the worker's rest does.
   */
  restPause?: { held: boolean; epoch: number };
  quietStack?: ReadonlySet<string>;
  /**
   * Spec 0062 -- the cost of the ability or trigger being paid, every
   * symbol kept and each lit as it is paid (in the colour of the mana that
   * paid it; its ball finds it by `data-ball`). Shown under the front stack
   * card (a trigger's), or -- an ability, not on the stack until it is paid --
   * under its own card at the stack's next spot (spec 0254).
   */
  stackPay?: readonly PayPip[] | null;
  /**
   * Spec 0066, item 5 -- the payment question is still being asked. Only
   * then are the pips drawn alone in an empty stack slot; held for its
   * last ball after the question, they go with their card.
   */
  stackPayLive?: boolean;
  /**
   * Spec 0184 (Decision 47 E7 b) -- the activated ability being paid for, by
   * its source card ("card:N"), with its name and what it does, as the payer
   * is told (the other player: its name, spec 0254): drawn as its own card at
   * the stack's next spot, also over a stack that is not empty, paid like a
   * spell. Null for anything else (a trigger's pips sit under its stack card).
   */
  stackPayCard?: {
    id: string;
    name: string;
    theirs?: boolean;
    /** Spec 0258 item 19 -- a special action's name on its card ("Foretell"). */
    keyword?: string;
  } | null;
  /**
   * Spec 0203 (Decision 72) -- an attack or block tax: the card being paid
   * for ("card:N"). Its pips sit at its foot (spec 0066: the
   * coins go with their card), not at the stack's next spot.
   */
  stackPayAt?: string | null;
  /**
   * Spec 0203 (Decision 72) -- the permanents a payment comes from (a tax's
   * Propaganda), lit as a pointed stack card's source is (Decision 61): gold
   * when yours, the other player's colour when theirs.
   */
  sourceLight?: readonly string[] | null;
  /** The newest damage dealt: played once per `key`. */
  damage?: DamageWave | null;
  /** Spec 0077 -- the round's life and poison changes: played once per `key`. */
  life?: LifeChanges | null;
  /** Spec 0078 -- the round's changes to sizes and counters: played once per `key`. */
  sizeChanges?: SizeChanges | null;
  /** Spec 0083 (14 C) -- day or night (null before a daybound card made it one): a change washes the table. */
  dayTime?: string | null;
  /** Spec 0083 (17) -- permanents whose identical replacement effects just applied: pulsed gold once per `key`. */
  pulse?: { key: string; cards: readonly string[] } | null;
  // --- PHASE_07 §7.24-§7.33: the board answers questions -------------
  /** A primary click on an object (a card, a pile, a tag, a hand card). */
  onPick?: (objectId: string, members?: readonly string[]) => void;
  /** Right-click (or the context-menu key): inspect, never act (§7.30). */
  onInspect?: (objectId: string) => void;
  /** Objects the question on screen can be answered with (§7.27): shown
   * as choosable, by an outline AND a word, never colour alone (§7.40). */
  choosable?: ReadonlySet<string>;
  /** Objects whose only answers Forge says cannot be paid now (§7.54):
   * dimmed, still clickable. */
  unpayable?: ReadonlySet<string>;
  /** The object the player picked (§7.25: selected, not acted on). */
  selected?: string | null;
  /** Phase 9 W-14 -- creatures selected to attack or block, not yet
   * pointed: a check mark, and on a pile how many of it ("✓ 2"). */
  marked?: readonly string[];
  /** Spec 0061, item 3 -- hand cards picked to discard, not yet confirmed: a red outline, lifted. */
  picked?: ReadonlySet<string>;
  /**
   * Spec 0173 (Decision 35) -- the hand card a question's window is about
   * (Abrade's "Choose one" before it is cast): it rises as a card pointed at
   * does, and the window sits above it.
   */
  liftHand?: string | null;
  /** Phase 9 Amendment 17 -- the targets already chosen for the spell
   * being cast: a TARGET tag, so the player sees what is picked. */
  chosenTargets?: ReadonlySet<string>;
  /**
   * Spec 0175 (Decision 36) -- every chosen card's gold gem number, in the
   * order chosen (choosing.ts `pickGems`: targets, picks, discards). Drawn
   * from the question alone, so only the asking player ever sees one.
   */
  gems?: ReadonlyMap<string, number>;
  /**
   * Spec 0176 (Decision 40) -- the card a wrong click shakes; `n` counts the
   * clicks, so each one shakes it again.
   */
  shake?: { objectId: string; n: number } | null;
  /** Spec 0070 -- the cards picked so far to pay a cost: a Ribbon each (a
   * tap leans); a click on one takes it back. */
  payPicks?: ReadonlyMap<string, PayMark>;
  /**
   * Spec 0093 -- whose turn it is and the step: a side's land row re-packs
   * once (the tidy-up) when that side's turn has begun -- past its untap
   * step -- and keeps its places otherwise. Absent: the row never tidies.
   */
  turnNow?: { turn: number; activeSeat: number; phase: string } | null | undefined;
  /** Phase 9 W-17 -- the cards in the sector or on the sprocket the
   * player is pointing at in the question: lit, and said ("pointed at"). */
  lit?: ReadonlySet<string>;
  /** Forge is asking for a CHOICE (a target, an attacker...), not just
   * what to do with priority: choosable objects then say "choose". */
  asking?: boolean;
  /**
   * Spec 0087 -- the cards some player may still use from a graveyard or an
   * exile (pileFan.ts): each stands in the fan beside its pile's plate.
   */
  fans?: readonly FanCard[];
  /**
   * Spec 0215 (Decision 90, S2 B) -- the sides with a companion waiting
   * beside their plate (and whether that plate has Curse tabs, which push it
   * out): the table keeps each one's box clear (companion.ts).
   */
  companions?: CompanionSides;
  /** Spec 0250 -- your plate shows a Sideboard pile (its row holds four). */
  sideboard?: boolean;
  /** Spec 0087 -- every card now in a graveyard or an exile (one leaving a fan but staying there sinks into its tile). */
  pileCards?: ReadonlySet<string>;
  /**
   * Spec 0100, item 5 -- each card in a graveyard or an exile this viewer
   * may see, where it lies: a spell aiming at one draws its beam to the
   * tile, and the card peeks out of it.
   */
  piled?: ReadonlyMap<string, PiledCard>;
  /** Spec 0100, item 9 / 0190 -- the stack entry whose targets wear the pointer now (pointed at, else the front). */
  onStackFocus?: (id: string | null) => void;
  /** The right-hand column's contents, drawn inside the rail. */
  rail?: ReactNode;
  /** The notices over the play area (turn flash, pause dim, table notices): LAYER.notices. */
  top?: ReactNode;
  /**
   * Spec 0170 (Standard 1, move 3) -- the game-state windows over the play
   * area (the result banner, the pause window), placed as `top` is but at
   * LAYER.state with the away window: over the decision and report windows,
   * under the gear, the chat and the close-ups. Replaces spec 0169's raised top layer.
   */
  state?: ReactNode;
  /** Things drawn beside an object (the action pop-up), given where each
   * object is now. */
  overlay?: (at: (objectId: string) => Box | null, geometry: Geometry) => ReactNode;
}

/** Spec 0100, item 5 -- a card lying in a pile, for its peek out of the tile. */
export interface PiledCard {
  id: string;
  seat: number;
  zone: "graveyard" | "exile";
  name: string;
  art: string | null;
  crop?: string | null;
  faceDown: boolean;
  look: string;
  /** Spec 0258 item 6 -- whose pile, in words: "Your graveyard", "Bob's graveyard". */
  pile?: string;
}
