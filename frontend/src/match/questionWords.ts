// What a question says: its heading, the hint under it, and the game's own
// sentence as its title and line.

import type { Decision } from "./decision";
import { numberWord, capital } from "../base/words";

/**
 * What Forge is asking, in the player's words.
 *
 * Found by LOOKING at it (AGENTS TEST-011): a target choice was
 * headed "Your move" and footed "These are the actions Forge
 * says you can take", so a list of two player names read as a
 * list of things to do. The decision's kind was already in the
 * protocol and simply was not used.
 *
 * An unknown kind falls back to the general wording rather than
 * showing the raw name: a newer server asking something this
 * build has never heard of should still be answerable.
 */
export function headingFor(kind: string): string {
  switch (kind) {
    case "chooseTargetsFor":
      return "Choose a target";
    case "chooseTarget":
      return "Choose a new target";
    case "getAbilityToPlay":
      return "Choose which ability";
    case "chooseManaAbility":
      return "Choose which mana to make";
    case "applyManaToCost":
      // Phase 9 Amendment 13 (item 9, owner-approved words).
      return "Pay the mana";
    case "chooseCardsToDiscardToMaximumHandSize":
      return "Discard a card";
    case "declareAttackers":
      return "Declare attackers";
    case "declareBlockers":
      return "Declare blockers";
    case "chooseDefender":
      return "Choose what to attack";
    case "chooseBlockTarget":
      return "Choose what to block";
    case "assignCombatDamage":
      return "Assign combat damage";
    case "exertAttackers":
      return "Exert attackers";
    case "enlistAttackers":
      return "Enlist attackers";
    case "chooseCardsToRevealFromHand":
      return "Reveal from your hand";
    case "chooseCardsPile":
      return "Choose a pile";
    case "chooseKeywordForPump":
      return "Choose what it gains";
    case "chooseCardsForSplice":
      return "Splice a card onto it?";
    case "chooseSingleCardState":
      return "Choose a door";
    case "chooseCardsToDiscardUnlessType":
      return "Choose a card to discard";
    case "orderSimultaneousAbilities":
      return "Choose what resolves first";
    case "chooseSingleReplacementEffect":
      return "Choose which effect applies";
    case "chooseCounterType":
      return "Choose a kind of counter";
    case "chooseModeForAbility":
      // Spec 0169 Amendment 1 (Decision 23): the card's own header; the
      // count-aware form is modesHeading (the game screen asks it first).
      return "Choose one";
    case "announceRequirements":
      return "Choose how much";
    case "chooseSingleEntityForEffect":
      return "Choose one";
    case "chooseEntitiesForEffect":
      return "Choose from these";
    case "choosePermanentsToSacrifice":
      return "Choose what to sacrifice";
    case "choosePermanentsToDestroy":
      return "Choose what to destroy";
    case "orderMoveToZoneList":
      return "Put them in order";
    // Spec 0221 (Decision 95 S6, F-WIN-17) -- a label title becomes the
    // question its buttons answer, or a command.
    case "mulliganKeepHand":
      return "Keep this hand?";
    case "tuckCardsViaMulligan":
      return "Put a card back";
    case "chooseStartingPlayer":
      return "Play first or draw first?";
    case "chooseSaToActivateFromOpeningHand":
      return "Begin with it on the battlefield";
    case "chooseSomeType":
      return "Choose a type";
    case "chooseColor":
    case "chooseColors":
      return "Choose a color";
    case "specifyManaCombo":
      return "Choose the mana's colors";
    case "chooseProtectionType":
      return "Choose protection";
    case "chooseCardName":
      return "Name a card";
    case "chooseBinary":
      return "Heads or tails?";
    // Phase 9 Amendment 20: tapping to help pay, never "Your move".
    case "chooseCardsForConvokeOrImprovise":
      return "Tap to help pay";
    case "chooseNumber":
      return "Choose a number";
    case "divideAsYouChoose":
      return "Divide it between them";
    case "chooseSingleCardFace":
    case "chooseSingleSpellForEffect":
      return "Choose one";
    case "chooseSpellAbilitiesForEffect":
      return "Choose what it does";
    case "arrangeForScry":
      return "Scry: top or bottom?";
    case "arrangeForSurveil":
      return "Surveil: top or graveyard?";
    case "willPutCardOnTop":
      return "Top or bottom of your library?";
    case "CostPutCounter":
      return "Choose where the counter goes";
    case "CostRemoveCounter":
      return "Choose where to take a counter from";
    case "CostTapType":
      return "Choose what to tap";
    case "chooseCardsForCost":
      return "Choose what to pay with";
    case "chooseNumberForKeywordCost":
      return "Pay it extra times?";
    case "CostSacrifice":
      return "Choose what to sacrifice";
    case "CostDiscard":
      return "Choose what to discard";
    case "CostExile":
      return "Choose what to exile";
    case "CostReturn":
      return "Choose what to return to hand";
    case "CostReveal":
      return "Choose what to reveal";
    case "CostExert":
      return "Choose what to exert";
    case "CostBehold":
      return "Choose what to behold";
    case "CostCollectEvidence":
      return "Choose cards to collect as evidence";
    case "CostBlight":
      return "Choose what to blight";
    case "CostEnlist":
      return "Choose what to enlist";
    case "CostForage":
      return "Choose how to forage";
    case "CostGainLife":
      return "Choose an opponent";
    case "CostPutCardToLib":
      return "Choose what to put on top";
    case "CostUntapType":
      return "Choose what to untap";
    case "CostRemoveAnyCounter":
      return "Choose where to remove a counter";
    case "CostExiledMoveToGrave":
      return "Choose from exile";
    case "CostUnattach":
      return "Choose what to unattach";
    case "CostExileFromStack":
      return "Choose a spell to exile";
    case "confirmBidAction":
      return "Bid life";
    case "chooseFlipResult":
      return "Choose how the coin lands";
    case "chooseDiceToReroll":
      return "Reroll dice";
    case "chooseRollToModify":
      return "Change a roll";
    case "chooseRollToIgnore":
      return "Ignore a roll";
    case "chooseRollToSwap":
      return "Exchange a roll";
    case "chooseRollSwapValue":
      return "Power or toughness?";
    case "chooseSector":
      return "Choose a sector";
    case "chooseSprocket":
      return "Choose a sprocket";
    // Spec 0218 (Decision 92).
    case "chooseSticker":
      return "Choose a sticker";
    case "chooseStickerNamePosition":
      return "Choose the new name";
    case "chooseContraptionsToCrank":
      return "Crank Contraptions";
    case "divideShield":
      return "Divide the shield";
    case "confirmTrigger":
    case "confirmAction":
    case "confirmPayment":
    case "confirmReplacementEffect":
    case "confirmStaticApplication":
      return "Confirm";
    case "chooseOptionalCosts":
      // Spec 0042: it read "Your move", and a player took Archon's
      // Glory's Bargain for a trigger. optionalCostTitle names the cost.
      return "Pay an optional cost?";
    default:
      return "Your move";
  }
}

/**
 * The hint under a question. [mandatory]: the question cannot be passed
 * (`Decision.mandatory`); a hint about passing is shown only when passing is
 * possible (spec 0169, B6).
 */
export function hintFor(kind: string, options: number, mandatory = false): string {
  if (options === 0) {
    return "There is nothing you can do right now. Pass to go on.";
  }
  switch (kind) {
    case "chooseTargetsFor":
      // §6.93 — the candidates are Forge's, and saying so is not
      // decoration: it is why an option that looks wrong is not
      // a bug in the page.
      return "These are the legal targets. Cancel (or Esc) backs out.";
    case "getAbilityToPlay":
      return "That card can do more than one thing. Cancel (or Esc) backs out.";
    case "applyManaToCost":
    case "chooseManaAbility":
      // The card shows what is still due, so the hint says what the choice
      // IS (Phase 9 Amendment 13, item 9).
      return "Tap a land or another mana source, or use mana you already made. Cancel (or Esc) takes back the whole spell.";
    case "chooseCardsToDiscardToMaximumHandSize":
      return "You are over your maximum hand size. This can't be skipped.";
    case "declareAttackers":
      // Spec 0221 (Decision 95 S5, F-WIN-24) -- the act button's own words.
      return "Choose attackers, then what they attack.";
    case "declareBlockers":
      return "Choose blockers one at a time. Pass to take the damage.";
    case "assignCombatDamage":
      return "Assign the damage one point at a time. The game assigns none of it for you.";
    case "exertAttackers":
      return "Choose each attacker to exert, one at a time. Pass when you are done.";
    case "enlistAttackers":
      return "Choose each attacker to enlist, one at a time. Pass when you are done.";
    case "chooseCounterType":
      // The prompt above already names the card, because Forge
      // wrote it. What this adds is that the kind MATTERS: these
      // are not interchangeable, and nothing will pick for you.
      return "Each kind of counter does something different. You have to choose one.";
    case "chooseModeForAbility":
      // A modal card does ONE of these. Passing, where it is
      // allowed at all, means "no more modes" rather than
      // cancelling the spell -- which is worth saying, because
      // every other Pass in this panel cancels something. Spec 0169 (B6):
      // said only when passing is possible. Amendment 1 (Decision 23): a
      // choice that must be made gets no sentence at all -- the title is
      // the card's own words and the options follow. THE HINT HOOK: where
      // a card's choices need a sentence or two (owner: "some choices may
      // be confusing"), it goes here, per card or per kind, with its own
      // canvas; none is invented yet.
      return mandatory ? "" : "You may pass: then no option is chosen.";
    case "chooseSingleEntityForEffect":
      // The generic chooser: sacrificing something, exiling
      // something, searching a library. Forge's own line above
      // says which, so this says where the list came from -- a
      // library search shows cards nobody else can see, and that
      // being deliberate rather than a leak is worth knowing. Spec 0221
      // (Decision 95 S5, N-1): the sentence stops before "the line above".
      return "Only these can be chosen.";
    case "mulliganKeepHand":
      // Says what mulliganing COSTS, because the prompt gives the
      // hand size and not the consequence.
      return "A mulligan draws a new hand of 7. Each time, you put one more card back.";
    case "tuckCardsViaMulligan":
      return "These go to the bottom of your library. This can't be skipped.";
    case "chooseStartingPlayer":
      return "On the play you are a turn ahead; on the draw you are a card ahead.";
    case "chooseSaToActivateFromOpeningHand":
      // §6.68 — it is NOT cast: no mana, no stack, nothing to respond
      // to. Saying so stops the page reading like a free spell.
      return "These start the game on the battlefield. They aren't cast and cost nothing. Choose them one at a time in the order they happen, then pass when you have the ones you want.";
    case "chooseSomeType":
    case "chooseColor":
    case "chooseColors":
    case "chooseProtectionType":
    case "chooseCardName":
      // Says where the list came from, because this is the one
      // family of choices that is NOT about anything on the
      // board: the list is Forge's, not the page's (P6-AH).
      return "Choose one of these. None of them is a card on the battlefield.";
    case "chooseBinary":
      // The call is yours; the flip is not. Worth saying, because
      // a player who calls heads and loses should know the game
      // flipped it, not the page.
      return "You call it. The game flips it, and the result is announced.";
    case "orderMoveToZoneList":
      // The prompt names the END being chosen for — "closest to
      // the top", "closest to the bottom" — because that is the
      // entire decision, and a list of cards with no end named
      // reads as a choice of ONE rather than a sort.
      return "Choose them one by one, in order. You have to put them all in order.";
    case "chooseEntitiesForEffect":
      // Several, one click at a time. The prompt carries the
      // count -- how many more are needed, or how many more are
      // allowed -- so this says what the clicking IS.
      return "Choose them one at a time.";
    case "choosePermanentsToSacrifice":
    case "choosePermanentsToDestroy":
      // Spec 0001: an edict asks YOU about your own, even on the
      // other player's spell -- so this says whose choice it is.
      // Asked even with one to choose (0001 D2): you see what you
      // lose before it goes.
      return "It is your choice: choose one of yours on the battlefield.";
    case "announceRequirements":
      // Says what the number COSTS, because that is the part a
      // list of numbers does not show. Not "the list stops at
      // what you can pay" -- it does not, deliberately, and a
      // hint that describes the page wrongly is worse than none.
      return "You pay for the number you choose. Bigger numbers appear when you have the mana for them.";
    case "CostPutCounter":
    case "CostRemoveCounter":
    case "CostTapType":
    case "CostSacrifice":
    case "CostDiscard":
    case "CostExile":
    case "CostReturn":
    case "CostReveal":
    case "CostExert":
    case "CostBehold":
    case "CostCollectEvidence":
    case "CostBlight":
    case "CostEnlist":
    case "CostForage":
    case "CostGainLife":
    case "CostPutCardToLib":
    case "CostUntapType":
    case "CostRemoveAnyCounter":
    case "CostExiledMoveToGrave":
    case "CostUnattach":
    case "CostExileFromStack":
      return "This is part of paying for what you are doing. Cancel (or Esc) backs out.";
    case "arrangeForScry":
    case "arrangeForSurveil":
    case "willPutCardOnTop":
      // Library cards: worth saying they are shown to this player
      // alone, as Forge shows them (spec 0001: as pictures).
      return "Only you can see these cards.";
    case "divideAsYouChoose":
      return "Each target gets at least one. What is left goes to the targets after this one.";
    case "chooseNumber":
      return "Choose one of these numbers. You have to choose.";
    case "chooseNumberForKeywordCost":
      return "Each extra time costs more and does more. You can also choose None.";
    case "chooseCardsForCost":
      // An "unless you pay" while something resolves: passing is a real
      // answer (spec 0221: said by the title, not by pointing at it).
      return "Choose the cards to pay with.";
    case "chooseOptionalCosts":
      return "Pay it as you cast the spell, or choose No to cast it without.";
    // Phase 9 Amendment 20: the kinds whose window already says it all --
    // no filler line under them.
    case "chooseBlockTarget":
    case "chooseDefender":
    case "chooseCardsPile":
    case "chooseCardsForConvokeOrImprovise":
    case "chooseCardsForSplice":
    case "chooseCardsToDiscardUnlessType":
    case "chooseCardsToRevealFromHand":
    case "chooseContraptionsToCrank":
    case "chooseDiceToReroll":
    case "chooseFlipResult":
    case "chooseKeywordForPump":
    case "chooseRollSwapValue":
    case "chooseRollToIgnore":
    case "chooseRollToModify":
    case "chooseRollToSwap":
    case "chooseSector":
    case "chooseSingleCardFace":
    case "chooseSingleCardState":
    case "chooseSingleReplacementEffect":
    case "chooseSingleSpellForEffect":
    case "chooseSpellAbilitiesForEffect":
    case "chooseSpellAbilityToPlay":
    case "chooseSprocket":
    case "chooseSticker":
    case "chooseStickerNamePosition":
    case "chooseTarget":
    case "confirmAction":
    case "confirmBidAction":
    case "confirmPayment":
    case "confirmReplacementEffect":
    case "confirmStaticApplication":
    case "confirmTrigger":
    case "divideShield":
    case "orderSimultaneousAbilities":
    case "specifyManaCombo":
      return "";
    // A kind this page has never seen (§7.33): still a plain word.
    default:
      return "Choose one of these.";
  }
}

/**
 * Spec 0042 -- an optional cost asked as itself: Archon's Glory's one
 * option "Bargain – Sacrifice an artifact, enchantment or token" is
 * "Bargain?"; several are "Pay optional costs?".
 */
export function optionalCostTitle(decision: Decision): string {
  const names = decision.options.map((o) => (o.label ?? "").split(/\s[–—·-]\s/)[0]!.trim());
  return names.length === 1 && names[0] ? `${names[0]}?` : "Pay optional costs?";
}

/**
 * Spec 0169 Amendment 1 (Decision 23) -- a modal card's header, as the card
 * prints it, from how many modes the game asks for ([min]..[num] of the
 * [offered] modes): "Choose one", "Choose 2", "Choose one or both",
 * "Choose up to 2", "Choose one or more", "Choose any number", and
 * "Choose 2 to 4" for the rest. Never the word "mode".
 */
export function modesHeading(min: number, num: number, offered = Infinity): string {
  if (num <= 1) return "Choose one";
  if (min >= num) return `Choose ${numberWord(num)}`;
  if (min <= 0) return num >= offered ? "Choose any number" : `Choose up to ${numberWord(num)}`;
  if (min === 1 && num === 2) return "Choose one or both";
  if (min === 1 && num >= offered) return "Choose one or more";
  return `Choose ${numberWord(min)} to ${numberWord(num)}`;
}

/** The heading of a question when its kind alone does not say it: a modal card's header (Amendment 1), else null. */
export function headingOf(decision: {
  kind: string;
  options: readonly unknown[];
  arrange?: { modes?: { min: number; num: number } | null } | null;
  prompt?: string | null;
}): string | null {
  // Spec 0221 (Decision 95 S6-S7, F-WIN-06) -- the game's own question as the title.
  const asked = askedTitle(decision);
  if (asked) return asked.title;
  if (decision.kind !== "chooseModeForAbility") return null;
  const modes = decision.arrange?.modes;
  return modes
    ? modesHeading(modes.min, modes.num, decision.options.length)
    : headingFor(decision.kind);
}

/**
 * Spec 0221 (Phase 12 Decision 95 S6 and S7, F-WIN-06) -- the kinds whose
 * title was a bare label ("Choose one", "Choose from these", "Confirm"):
 * the question itself is the game's own sentence for this card, sent as the
 * prompt ("Choose a creature to sacrifice", "Draw two cards?").
 */
const ASKED_KINDS = new Set([
  "chooseSingleEntityForEffect",
  "chooseEntitiesForEffect",
  "confirmTrigger",
  "confirmAction",
  "confirmPayment",
  "confirmReplacementEffect",
  "confirmStaticApplication",
]);

/** A title this long or longer stays the kind's own label, the prompt its line. */
const ASKED_MOST = 90;

/**
 * Spec 0221 -- for an {@link ASKED_KINDS} question with a prompt: its first
 * sentence as the title (no full stop; a question keeps its "?"), the rest
 * as the line under it (null when none). Null for any other question, or a
 * first sentence too long for a title.
 */
export function askedTitle(decision: {
  kind: string;
  prompt?: string | null;
}): { title: string; rest: string | null } | null {
  if (!ASKED_KINDS.has(decision.kind)) return null;
  return splitQuestion(decision.prompt) ?? shortQuestion(decision.prompt);
}

/**
 * Spec 0227 (Phase 12 Decision 98 S7 B, Canvas 41) -- the verbs a card's
 * question asks you to do to a card, in its own words. "draw", "mill" and
 * "gain" are left out: you never choose the card you draw or mill.
 */
const SHORT_VERBS =
  /\b(you may )?(choose|search|exile|return|put|reveal|sacrifice|discard|cast)\b/gi;
/** The noun a card's object ends on: "a permanent card", "an instant or sorcery card". */
const CARD_NOUN = /\b(?:cards?|permanents?|creatures?)(?: cards?)?\b/i;

/**
 * Spec 0227 (Phase 12 Decision 98 S7 B, Canvas 41) -- a card's question too
 * long for a title gets a short one made from its own words: its command
 * verb and the card it asks for ("You may choose a permanent card with mana
 * value 3 or less to put on the battlefield (up to one, or pass)" is
 * "Choose a permanent card"), the rest below with that card said as "one"
 * ("You may choose one with mana value 3 or less to put on the battlefield
 * (up to one, or pass).") and any later sentences after it.
 *
 * The verb is one the question says (a "you may" one first, then "choose",
 * then the first), outside any parenthesis (reminder text), and its card is
 * "a" or "an" something ending on card, permanent or creature, inside the
 * same clause (before a full stop, a semicolon or "then"). Nothing is added
 * but a capital, the "one" and a full stop. Null when no short title can be
 * made: the window keeps "Choose from these".
 */
export function shortQuestion(
  prompt: string | null | undefined,
): { title: string; rest: string } | null {
  const said = prompt?.trim();
  if (!said) return null;
  // Reminder text in brackets is blanked (same length, so places still match),
  // before the first sentence is found: a full stop inside brackets ends none.
  const blank = said.replace(/\([^)]*\)/g, (m) => " ".repeat(m.length));
  const end = /[.?!](?=\s+\S)/.exec(blank);
  const first = end ? said.slice(0, end.index + 1) : said;
  const later = end ? said.slice(end.index + 1).trim() : "";
  const plain = blank.slice(0, first.length);
  type Found = { may: boolean; verb: string; at: number; object: number; stop: number };
  const found: Found[] = [];
  for (const m of plain.matchAll(SHORT_VERBS)) {
    const at = m.index + (m[1]?.length ?? 0);
    const clause = /^[^.;?!]*?(?=[.;?!]|,? then\b|$)/i.exec(plain.slice(at))![0];
    const noun = CARD_NOUN.exec(clause);
    if (!noun) continue;
    const head = clause.slice(0, noun.index);
    const article = [...head.matchAll(/\b(?:an?)\s/gi)].pop();
    if (!article) continue;
    found.push({
      may: m[1] !== undefined,
      verb: m[2]!.toLowerCase(),
      at,
      object: at + article.index,
      stop: at + noun.index + noun[0].length,
    });
  }
  const pick =
    found.find((f) => f.may) ?? found.find((f) => f.verb === "choose") ?? found[0] ?? null;
  if (!pick) return null;
  const words = first.slice(pick.at, pick.stop);
  const title = capital(words);
  if (title.length >= ASKED_MOST) return null;
  let line = `${first.slice(0, pick.object)}one${first.slice(pick.stop)}`.trim();
  if (!/[.?!]$/.test(line)) line = `${line}.`;
  return { title, rest: later ? `${line} ${later}` : line };
}

/**
 * Spec 0221 -- a sentence or two as a title and a line: the first sentence
 * (no full stop; a question keeps its "?"), and the rest (null when none):
 * "Top the bid? Bob's bid is 5 life." is "Top the bid?" over "Bob's bid is
 * 5 life.". Null for no words, or a first sentence too long for a title.
 */
export function splitQuestion(
  prompt: string | null | undefined,
): { title: string; rest: string | null } | null {
  const said = prompt?.trim();
  if (!said) return null;
  const end = /[.?!](?=\s+\S)/.exec(said);
  const first = end ? said.slice(0, end.index + 1) : said;
  const rest = end ? said.slice(end.index + 1).trim() : "";
  const title = first.endsWith(".") ? first.slice(0, -1) : first;
  if (!title || title.length >= ASKED_MOST) return null;
  return { title, rest: rest || null };
}

/**
 * Spec 0169 Amendment 1 (Decision 23) -- the game's own prompt as the line
 * under a question's title: none for a modal card ("Choose a mode for
 * Abrade." said nothing the title and the options do not), the prompt for
 * every other kind.
 */
export function promptOf(decision: {
  kind: string;
  prompt?: string | null;
  about?: { title?: string | null; line?: string | null; vote?: unknown } | null;
}): string | null {
  if (decision.kind === "chooseModeForAbility") return null;
  // Spec 0243 -- a vote's title is whose it is, so its question is always said under it.
  if (decision.about?.vote != null) return decision.prompt ?? null;
  // Spec 0221 -- a prompt that is the title is not said again under it.
  const asked = askedTitle(decision);
  if (asked) return asked.rest;
  // Spec 0243 -- a cost's question is its title, and its line says the rest.
  if (decision.about?.title) return decision.about.line ?? null;
  return decision.prompt ?? null;
}

/**
 * Spec 0264 item 5b (Decision 131 Q6, A-07) -- the short form of a window's
 * question too long for the act button, so its line says what the window asks
 * instead of "Choose from these": "Put 2 cards from your hand on top of your
 * library" is "Put 2 cards back"; "Discard one card from Pat's hand." (Thoughtseize,
 * Collective Brutality) is "Choose one to discard". Null for any other.
 */
export function shortAsk(heading: string): string | null {
  const one = (n: string) => n === "a" || n === "one";
  const back = /^Put (a|one|\d+) cards? from your hand on top of your library/.exec(heading);
  if (back) return one(back[1]!) ? "Put a card back" : `Put ${back[1]} cards back`;
  const discard = /^Discard (?:up to )?(a|one|\d+) cards? from /.exec(heading);
  // "Choose a card to discard" is wider than the button's line (157 of 149 px, actFit).
  if (discard)
    return one(discard[1]!) ? "Choose one to discard" : `Choose ${discard[1]} to discard`;
  return null;
}
