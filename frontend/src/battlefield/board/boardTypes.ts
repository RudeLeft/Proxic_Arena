// What the table is given to draw.

import type { ReactNode } from "react";
import type { FanCard, FanZone } from "./pileFan";
import type { CompanionSides } from "./companion";
import type { PayPip } from "../casting/manaBalls";
import type { Place, Side } from "./sizes";
import type { Around } from "./around";
import type { Box, Geometry, Layout, LayoutCard } from "./layoutTypes";
import type { AnchorId, MergeKind } from "../motion/motion";
import type { TargetRef } from "../motion/arcs";
import type { LifeChanges } from "../../match/board";
import type { Moments, Opening, RestartSweep, ShowFrom, Survive, TileMove } from "./boardData";
import type { PayMark } from "../casting/payPicks";
import type { SizeChanges } from "../motion/sizeTicks";

/** A permanent as the board needs it: layout's fields plus its picture. */
export interface BoardCard extends LayoutCard {
  /** A token's colors, as letters: with no picture it is an engraved plate of its color. */
  tokenColors?: string;
  /** An imported picture's reference, or null (tokens, hidden cards,
   * back faces without a picture). */
  art: string | null;
  /** Its art crop, for the art window; null to zoom into `art`. */
  crop?: string | null;
  /** Its rules text: drawn in the picture's place when it has none or it fails to load. */
  rulesText?: string | undefined;
  /** Its printed mana cost: the colour of its face when it has no picture. */
  manaCost?: string | null;
  /** The owner's choice: a flipped Kamigawa card: its picture upside down (CR 710.2). */
  flipped?: boolean;
  /** The Ring-bearer (public): marked on the card, in words too. */
  ringBearer?: boolean;
  /** It leads a Commander deck (public). */
  commander?: boolean;
  /**
   * Soulbond: its partner's name as this viewer may know it
   * ("a face-down creature" for one it may not), for the link mark's words.
   */
  pairedName?: string | undefined;
  /** Un-sets (public): the creature's sector, marked like the Ring-bearer. */
  sector?: string;
  /** Un-sets (public): the sprocket a Contraption is on. */
  sprocket?: number;
  /** The mana a land makes ("W", "U"), from its abilities now. */
  makes?: readonly string[] | undefined;
  /** What put its counters on, from the game. */
  counterFrom?: readonly { counter: string; added: number; from: string }[] | undefined;
  /** The damage it dies at by its power (Zilortha), and what is left to deal. */
  dies?: { at: number; left?: number } | undefined;
  /** Its power and toughness as printed. */
  basePower?: number | undefined;
  baseToughness?: number | undefined;
  /** An uncrewed Vehicle's size. */
  idle?: string | undefined;
  /**
   * A copy (a Clone, a token copy), public; `copyOf` the card it
   * copied, while this viewer may see it. The gold copy mark.
   */
  copy?: boolean | undefined;
  copyOf?: string | undefined;
  /**
   * Prepared: the spell waiting on it (the game's link), drawn
   * as a gold-rimmed square with the spell's picture.
   */
  prepared?: { id: string; name: string; art: string | null; crop: string | null } | undefined;
  /**
   * Phased out (see-through and grey in its place, its square
   * mark; can't be clicked), its regeneration shields (the shield mark), and
   * indestructible (the hexagon mark), as the game says.
   */
  phasedOut?: boolean | undefined;
  shields?: number | undefined;
  indestructible?: boolean | undefined;
  /** "prevent the next N damage" waiting on it: the pale round shield square with N. */
  preventNext?: number | undefined;
  /** Used on this board: the count it had and has now (it ticks down; at 0 it goes). */
  preventUsed?: { from: number; to: number } | undefined;
  /** In this combat (attacking, blocking, offered as a blocker): its printed combat squares show. */
  inCombat?: boolean | undefined;
  /**
   * A Room: its two doors (drawn as the card's top and
   * bottom halves), and the halves still locked -- each a closed door with
   * the gold keyhole square.
   */
  doors?: readonly [string, string] | undefined;
  lockedHalves?: readonly ("top" | "bottom")[] | undefined;
  /**
   * The exiled cards it holds (the game's link): each a
   * picture tab on its edge, its picture and name as this viewer may know
   * them -- a face-down one the other player may not see is a back with no
   * name.
   */
  holding?: readonly HeldCard[] | undefined;
}

/** A card a permanent holds in exile, as this viewer may know it. */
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
  /** Its art crop, for the art window. */
  crop?: string | null;
  /** The printed mana cost ("{1}{R}"); null for a land. */
  manaCost?: string | null;
  /** Its rules text, sent only when it has no picture. */
  rulesText?: string | undefined;
  /** The other player has seen it in its hand (the eye). */
  seen?: boolean;
}

/** A card in the opponent's hand: hidden (drawn as a back),
 * or one the server has shown this viewer. */
export interface OpponentHandCard {
  id: string;
  shown: BoardHandCard | null;
}

/** Who attacks what, and who blocks whom. */
export interface CombatView {
  attackers: readonly { id: string; target: TargetRef }[];
  blocks: readonly { blocker: string; attacker: string }[];
}

/** One object on the stack and what it targets. */
export interface StackView {
  id: string;
  name: string;
  /** Its picture (the caster's deck's), when this viewer may see it. */
  art?: string | null;
  /** Its art crop, for the art window. */
  crop?: string | null;
  /** A spell's printed mana cost, when this viewer may know it. */
  manaCost?: string | null;
  /** The owner's choice: a spell's words, drawn where its picture fails to load. */
  rulesText?: string | undefined;
  /** From a flipped card: its picture upside down. */
  flipped?: boolean;
  /** Its card is printed lying down: turned to be read at the front of the stack. */
  lying?: boolean;
  /** "spell" | "ability" | "trigger" */
  kind?: string;
  /** Who cast or controls it, as the players read it (the Next label). */
  by?: string | null;
  /** The permanent it came from, if one is on the battlefield (an
   * activated ability); null for a spell, whose line starts at the stack. */
  source: string | null;
  /**
   * An ability's or trigger's card that is no longer on the
   * battlefield (sacrificed to pay for it, Karn at 0 loyalty, a card cycled
   * from your hand): it lifts off where that card was drawn last.
   */
  leftFrom?: string | null;
  /**
   * A trigger from a picture in the rail: "monarch:1",
   * "initiative:2", or a dungeon's or emblem's card id; it rises from there.
   */
  riseFrom?: string | null;
  /**
   * A trigger whose card lies in a graveyard or exile
   * tile: the tile glows, the card rises and is shown, and the trigger
   * lifts off it -- after the card has landed there, when it went there now.
   */
  showFrom?: ShowFrom;
  /** An ability of a card the other player cycled from their hidden hand: off the middle of their fan. */
  fromTheirHand?: number;
  targets: readonly TargetRef[];
  /** The seat that controls it: gold edge yours, red theirs. */
  seat?: number;
  /** Its caster's picture, on the card's corner. */
  caster?: string | null;
  /** The card it is (a spell's own card), so a permanent spell
   * that resolves flies onto the table from its place in the stack. */
  card?: string | null;
  /** This many identical triggers, drawn as one ("×9"). */
  count?: number;
  /** What it does, in a player's words (the hover label). */
  does?: string;
  /** A copy of a spell: the gold copy mark; `copyOf` the entry it copies. */
  copy?: boolean;
  copyOf?: string | null;
  /** The entries drawn as this one card "xN", the one that resolves next first. */
  members?: readonly string[];
  /**
   * A card of copies made together: its lasting key (batch and
   * aim; never its first member's id), and what each member is (a spell
   * copy's own card), the same on its way and on the stack.
   */
  key?: string;
  things?: readonly string[];
  /** Copies on their way onto the stack: drawn beside the entry they copy. */
  waiting?: boolean;
  /** One of them is being asked "new target?" now. */
  aiming?: boolean;
  /** Split second: the gold stopwatch square; the stack locks while it is there. */
  splitSecond?: boolean;
  /** It counters a spell or an ability. */
  counters?: boolean;
  /** Can't be countered: the gold seal square. */
  cantBeCountered?: boolean;
  /** A ward trigger: the warded creature (it flares and rings as this rises). */
  ward?: string;
  /** The X its caster paid: the gold X medallion. */
  x?: number;
  /**
   * Resting before it resolves, nobody able to answer it: the
   * game waits `ms` from the board that said so (`arriveMs` of it allowed
   * for the card to reach the stack). The ring on its corner empties over it.
   */
  rest?: { ms: number; arriveMs: number };
  /** Every mode as printed, the chosen ones lit, the rest struck through. */
  modes?: readonly { text: string; chosen: boolean }[];
  /** An overloaded spell: what it would hit now. */
  hits?: readonly string[];
  /** Each target's share of divided damage, by target key ("card:N", "player:N"). */
  shares?: Readonly<Record<string, number>>;
}

/** Damage just dealt, one wave (one combat damage step, or one spell):
 * what Forge actually dealt. A new `key` is a new wave. */
export interface DamageWave {
  key: string;
  hits: readonly {
    source: string;
    target: TargetRef;
    amount: number;
    deathtouch?: boolean;
    /** An infect hit: poison counters, not life. */
    infect?: boolean;
    /** Stopped by a prevention: its would-be amount (`amount` 0). */
    prevented?: number;
    /** What stopped it: a shield counter, "prevent the next N" (else a plain prevention). */
    by?: "shield" | "prevent-next";
  }[];
  /** A combat damage step's: which step, who fought whom, life gained. */
  combat?: "first-strike" | "regular";
  /** A fight or bite spell's (Prey Upon, Ram Through): played as the combat fight. */
  fight?: boolean;
  fights?: readonly { attacker: string; defender: TargetRef; blockers: readonly string[] }[];
  gains?: readonly { player: number; amount: number; source?: string }[];
}

/**
 * Cards that merged into a permanent this update: a meld
 * (its partner left the table for exile) or a mutate (from the stack), as
 * the game's move record says (`into`).
 */
export interface Merge {
  kind: MergeKind;
  partners: string[];
}

/**
 * A card that went back to a hand, or onto or into a
 * library, from the table or the stack, as the game's move record says:
 * whose hand or library (`side`), where in the library (`where`, when the
 * game says), and whether this viewer can see it there (`hidden`: a library,
 * or the other player's hand).
 */
export interface Return {
  zone: "hand" | "library";
  side: Place;
  where: "top" | "bottom" | "shuffled" | null;
  hidden: boolean;
}

export interface BoardProps {
  battlefield: readonly BoardCard[];
  hand: readonly BoardHandCard[];
  /** The opponent's hand, fanned down from the top edge. */
  opponentHand?: readonly OpponentHandCard[];
  /** Whose that hand is, for its words. */
  opponentName?: string | undefined;
  /** Every player's name by seat, in a game of 3 or 4. */
  names?: Readonly<Record<number, string>> | undefined;
  /** Who sits where, in a game of 3 or 4 (around.ts). */
  around?: Around | undefined;
  /** Each commander's card and whose it is (layout's `leads`). */
  leads?: Readonly<Record<string, number>> | undefined;
  /** What stands on the table round its players, in a game of 3 or 4 (WingViews). */
  seats?: ((result: Layout) => ReactNode) | undefined;
  /**
   * A spectator's board: the name of the player drawn at the
   * bottom, said where a player's board says "you"/"your"/"yours". Null
   * (a player's own board) keeps "you".
   */
  viewerName?: string | null | undefined;
  /** Clicking the opponent's hand: opens the cards shown to the viewer;
   * absent when none are. */
  onOpponentHand?: (() => void) | undefined;
  /**
   * Clicking a fan's "+N": opens the pile viewer on that side's
   * pile (graveyard or exile) of the newest card the "+N" stands for.
   */
  onFanMore?: ((side: Side, zone: FanZone) => void) | undefined;
  /**
   * "Change split": on your move at declare blockers, each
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
   * A card the cast card is flying onto: not
   * drawn until the flight has landed, and it does not slide in itself.
   */
  flyingOnto?: string | null;
  /**
   * The card in your hand floating as the
   * casting card before the game has cast it (a modal spell's modes, an
   * optional cost): not drawn in the hand meanwhile (its place kept).
   */
  castFromHand?: string | null;
  /** The card being cast: gone from the hand, it has not left for a pile. */
  castingId?: string | null;
  /**
   * The other player is casting a card from their
   * hidden hand: the back at this place in their fan (as it was) left for
   * the middle, and the backs after it close the gap. Applied only on the
   * board where their hidden backs went down by one; all backs look alike.
   */
  handLeft?: number | null;
  /** Where a card that left the board went (default: its controller's
   * graveyard). A card that moved to the hand needs nothing: it is still
   * drawn, and simply moves. */
  departures?: ReadonlyMap<string, AnchorId>;
  /** Each permanent that cards merged into this update (the game says which). */
  merges?: ReadonlyMap<string, Merge>;
  /** Each card that went back to a hand or a library this update (the game says). */
  returns?: ReadonlyMap<string, Return>;
  /**
   * The cards discarded, milled, or moved out of a graveyard or
   * exile this update, as the game moved them (fromSnapshot's tileMoves).
   */
  tileMoves?: readonly TileMove[];
  /** The spells countered this update (each spell's own card). */
  countered?: ReadonlySet<string>;
  /** Each stack entry that left without resolving, and the card whose effect did it. */
  leftBy?: ReadonlyMap<string, string>;
  /** The spells that fizzled this update (each spell's own card): their targets were gone. */
  fizzled?: ReadonlySet<string>;
  /** This update's flickers, survivors and phase changes, as the game says. */
  survive?: Survive | null;
  /** Before the first turn: each hand's deal, mulligan and put-back. */
  opening?: Opening | null;
  /** Your hand is in the opening-hand window: the table's is not drawn. */
  veilHand?: boolean;
  /** The opening's movements wait this long (the loading screen still up). */
  openingDelay?: number;
  /**
   * The game restarted: every card drawn on the last
   * board sweeps into its owner's library, the piles empty into theirs, and
   * both libraries riffle. `onRestartSwept` is told when it is over (the
   * deal may begin).
   */
  restart?: RestartSweep | null;
  onRestartSwept?: (key: string) => void;
  /** This update's spent cards, library shuffles and crews, as the game says. */
  moments?: Moments | null;
  /**
   * The casting card is up: a spent card under it waits
   * ASIDE_MS, while it steps aside, before it folds and goes. Its
   * outline on this table, or null when nothing is being cast.
   */
  castCover?: ((g: Geometry) => Box) | null;
  /**
   * The card just cast, held aside, flies to this
   * stack entry's spot as its spell leaves the stack: the stack card waits,
   * unseen, this long (until it has landed) before it plays its leaving.
   */
  landingOnStack?: { id: string; ms: number } | null;
  /** Combat, while there is one (fire and shield lines). */
  combat?: CombatView | null;
  /** The stack, the object that resolves next FIRST. */
  stack?: readonly StackView[];
  /** Copies on their way onto the stack, each card beside the entry it copies. */
  copying?: readonly StackView[];
  /** A stack object the player is pointing at: its lines show too. */
  pointedStack?: string | null;
  /** What each hand card's cast costs right now, by card id (Forge's reckoning). */
  handCosts?: ReadonlyMap<string, string>;
  /**
   * The stack object of the spell whose cast card is
   * in the air: drawn invisible (its spot still there for the flight); and
   * the ones that were, which do not slide in again once shown.
   */
  hiddenStack?: string | null;
  /**
   * Told whether the stack's front card is
   * still on its way here (under its flight, rising, sliding in, just
   * landed): the response countdown starts only once it is not.
   */
  onFrontArriving?: ((arriving: boolean) => void) | undefined;
  /** The attacks of this damage wave have been shown to their end (the game waits for it); none: it does not wait for this viewer. */
  onFightsSeen?: ((wave: string) => void) | undefined;
  /**
   * The game is paused ([held]: a resting ring stops,
   * grey, "Paused"); [epoch] counts the times it went on: the ring then runs
   * a whole rest again (REST_AGAIN_MS), as the worker's rest does.
   */
  restPause?: { held: boolean; epoch: number };
  quietStack?: ReadonlySet<string>;
  /**
   * The cost of the ability or trigger being paid, every
   * symbol kept and each lit as it is paid (in the colour of the mana that
   * paid it; its ball finds it by `data-ball`). Shown under the front stack
   * card (a trigger's), or -- an ability, not on the stack until it is paid --
   * under its own card at the stack's next spot.
   */
  stackPay?: readonly PayPip[] | null;
  /**
   * The payment question is still being asked. Only
   * then are the pips drawn alone in an empty stack slot; held for its
   * last ball after the question, they go with their card.
   */
  stackPayLive?: boolean;
  /**
   * The owner's choice: the activated ability being paid for, by
   * its source card ("card:N"), with its name and what it does, as the payer
   * is told (the other player: its name): drawn as its own card at
   * the stack's next spot, also over a stack that is not empty, paid like a
   * spell. Null for anything else (a trigger's pips sit under its stack card).
   */
  stackPayCard?: {
    id: string;
    name: string;
    theirs?: boolean;
    /** A special action's name on its card ("Foretell"). */
    keyword?: string;
  } | null;
  /**
   * The owner's choice: an attack or block tax: the card being paid
   * for ("card:N"). Its pips sit at its foot (the
   * coins go with their card), not at the stack's next spot.
   */
  stackPayAt?: string | null;
  /**
   * The owner's choice: the permanents a payment comes from (a tax's
   * Propaganda), lit as a pointed stack card's source is (the owner's choice): gold
   * when yours, the other player's colour when theirs.
   */
  sourceLight?: readonly string[] | null;
  /** The newest damage dealt: played once per `key`. */
  damage?: DamageWave | null;
  /** The round's life and poison changes: played once per `key`. */
  life?: LifeChanges | null;
  /** The round's changes to sizes and counters: played once per `key`. */
  sizeChanges?: SizeChanges | null;
  /** Day or night (null before a daybound card made it one): a change washes the table. */
  dayTime?: string | null;
  /** Permanents whose identical replacement effects just applied: pulsed gold once per `key`. */
  pulse?: { key: string; cards: readonly string[] } | null;
  // --- The board answers questions -------------
  /** A primary click on an object (a card, a pile, a tag, a hand card). */
  onPick?: (objectId: string, members?: readonly string[]) => void;
  /** Right-click (or the context-menu key): inspect, never act. */
  onInspect?: (objectId: string) => void;
  /** Objects the question on screen can be answered with: shown
   * as choosable, by an outline AND a word, never colour alone. */
  choosable?: ReadonlySet<string>;
  /** Objects whose only answers Forge says cannot be paid now:
   * dimmed, still clickable. */
  unpayable?: ReadonlySet<string>;
  /** The object the player picked (selected, not acted on). */
  selected?: string | null;
  /** Creatures selected to attack or block, not yet
   * pointed: a check mark, and on a pile how many of it ("✓ 2"). */
  marked?: readonly string[];
  /** Hand cards picked to discard, not yet confirmed: a red outline, lifted. */
  picked?: ReadonlySet<string>;
  /**
   * The owner's choice: the hand card a question's window is about
   * (Abrade's "Choose one" before it is cast): it rises as a card pointed at
   * does, and the window sits above it.
   */
  liftHand?: string | null;
  /** The targets already chosen for the spell
   * being cast: a TARGET tag, so the player sees what is picked. */
  chosenTargets?: ReadonlySet<string>;
  /** You are choosing attackers: nobody else moves until the attack is sent. */
  choosingAttack?: boolean;
  /**
   * The owner's choice: every chosen card's gold gem number, in the
   * order chosen (choosing.ts `pickGems`: targets, picks, discards). Drawn
   * from the question alone, so only the asking player ever sees one.
   */
  gems?: ReadonlyMap<string, number>;
  /**
   * The owner's choice: the card a wrong click shakes; `n` counts the
   * clicks, so each one shakes it again.
   */
  shake?: { objectId: string; n: number } | null;
  /** The cards picked so far to pay a cost: a Ribbon each (a
   * tap leans); a click on one takes it back. */
  payPicks?: ReadonlyMap<string, PayMark>;
  /**
   * Whose turn it is and the step: a side's land row re-packs
   * once (the tidy-up) when that side's turn has begun -- past its untap
   * step -- and keeps its places otherwise. Absent: the row never tidies.
   */
  turnNow?: { turn: number; activeSeat: number; phase: string } | null | undefined;
  /** The cards in the sector or on the sprocket the
   * player is pointing at in the question: lit, and said ("pointed at"). */
  lit?: ReadonlySet<string>;
  /** Forge is asking for a CHOICE (a target, an attacker...), not just
   * what to do with priority: choosable objects then say "choose". */
  asking?: boolean;
  /**
   * The cards some player may still use from a graveyard or an
   * exile (pileFan.ts): each stands in the fan beside its pile's plate.
   */
  fans?: readonly FanCard[];
  /**
   * The owner's choice: the sides with a companion waiting
   * beside their plate (and whether that plate has Curse tabs, which push it
   * out): the table keeps each one's box clear (companion.ts).
   */
  companions?: CompanionSides;
  /** Your plate shows a Sideboard pile (its row holds four). */
  sideboard?: boolean;
  /** Every card now in a graveyard or an exile (one leaving a fan but staying there sinks into its tile). */
  pileCards?: ReadonlySet<string>;
  /**
   * Each card in a graveyard or an exile this viewer
   * may see, where it lies: a card a spell aims at peeks out of its tile
   * and wears the pointer.
   */
  piled?: ReadonlyMap<string, PiledCard>;
  /** The stack entry whose targets wear the pointer now (pointed at, else the front). */
  onStackFocus?: (id: string | null) => void;
  /** The right-hand column's contents, drawn inside the rail. */
  rail?: ReactNode;
  /** The notices over the play area (turn flash, pause dim, table notices): LAYER.notices. */
  top?: ReactNode;
  /**
   * The game-state windows over the play
   * area (the result banner, the pause window), placed as `top` is but at
   * LAYER.state with the away window: over the decision and report windows,
   * under the gear, the chat and the close-ups.
   */
  state?: ReactNode;
  /** Whose turn begins, in a game of 3 or 4: among the cards, so under the stack and the windows. */
  turnBanner?: ReactNode;
  /** Things drawn beside an object (the action pop-up), given where each
   * object is now. */
  overlay?: (at: (objectId: string) => Box | null, geometry: Geometry) => ReactNode;
}

/** A card lying in a pile, for its peek out of the tile. */
export interface PiledCard {
  id: string;
  seat: number;
  zone: "graveyard" | "exile";
  name: string;
  art: string | null;
  crop?: string | null;
  faceDown: boolean;
  look: string;
  /** Whose pile, in words: "Your graveyard", "Bob's graveyard". */
  pile?: string;
}
