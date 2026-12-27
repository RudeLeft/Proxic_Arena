// What the game screen says about a match, kept from Phase 6's text panel
// (PHASE_06 §6.17) when the battlefield replaced it (§7.60): the question
// headings and hints, the result line, and where
// the game connection lives. The panel itself was removed 2026-10-22.

import type { Decision, DecisionAbout } from "./decision";
import type { MatchView } from "../lobby/lobby";
import { andList, article, capital, lowerFirst, numberWord, orList } from "../base/words";
import { fitted } from "../battlefield/actFit";

/**
 * Spec 0056 — a game the server stopped under (an update, a restart): told
 * plainly, never as a result and never as a plain "game over". The
 * owner-approved words, for the banner (title and line) and in full.
 */
export const SERVER_UPDATE_TITLE = "The server is being updated";
export const SERVER_UPDATE_LINE =
  "This game couldn't be finished before the update. It isn't counted as a win or a loss. Your room is still here.";
export const SERVER_UPDATE_WORDS = `${SERVER_UPDATE_TITLE}. ${SERVER_UPDATE_LINE}`;

/**
 * Spec 0056 — this game ended because the server stopped: the server said
 * so on the game's socket ([stopping]), or the match ended SERVER_RESTARTED
 * (at the stop, or found by the next start's recovery).
 */
export function serverWasUpdated(match: MatchView, stopping = false): boolean {
  return (
    stopping || (match.status === "FAILED_RUNTIME" && match.failureCode === "SERVER_RESTARTED")
  );
}

/**
 * Spec 0172 (Phase 12 Standard 3, Decision 33) -- a game that failed: the
 * Game over banner's sub-line and the result's sentence, word for word as
 * the owner chose them. The admins' record has the details.
 */
export const FAILED_WORDS =
  "Something went wrong, so this game has no winner. The admins have the details.";

/**
 * FORGE decided this, and the page only reads it.
 *
 * Nothing here looks at life totals, connections or who left.
 * The winner is a SEAT the server sent; turning it into "you" or
 * a name is the only interpretation allowed, and it uses the
 * participant list the page already holds.
 */
export function resultText(
  match: MatchView,
  mySeat: number | null,
  /** Spec 0067 -- a spectator (no seat of their own): each seat's player by name. */
  nameOf: ((seat: number) => string | undefined) | null = null,
): string {
  if (serverWasUpdated(match)) return SERVER_UPDATE_WORDS;
  if (match.status === "FAILED_RUNTIME" || match.outcome?.kind === "FAILED") {
    // §6.154 — not a loss for anybody. A match that stopped is a
    // fault, and recording a winner for it would be a lie.
    // Spec 0172 (Decision 33) -- the owner's words, exactly.
    return FAILED_WORDS;
  }
  const outcome = match.outcome;
  if (!outcome) return "The game is over.";

  const turn = outcome.endedOnTurn > 0 ? ` on turn ${outcome.endedOnTurn}` : "";
  if (outcome.kind === "DRAW") return `The game was a draw${turn}.`;
  if (outcome.kind !== "WINNER" || outcome.winningSeat === null) {
    return `The game ended without a result${turn}.`;
  }
  // P6-AP — Forge's own sentence for why, when it gave one. Every
  // PlayerOutcome reads "has won ...", so "The winner" is its
  // subject; nothing about it is reworded.
  // §7.55 — a concession, said as one: Forge's result, and who gave up.
  // Spec 0067 -- a spectator is nobody's "you": the players by name.
  const named = mySeat === null && nameOf ? nameOf : null;
  if (named) {
    // Spec 0113 (W1-132): never "Seat 2".
    const winner = named(outcome.winningSeat) ?? "A player";
    if (outcome.concededSeat !== null) {
      return `${named(outcome.concededSeat) ?? "A player"} conceded${turn}. ${winner} won.`;
    }
    return outcome.reason ? `${winWords(winner, outcome.reason, turn)}.` : `${winner} won${turn}.`;
  }
  if (outcome.concededSeat !== null) {
    if (outcome.concededSeat === mySeat) return `You conceded${turn}. Your opponent won.`;
    if (outcome.winningSeat === mySeat) return `Your opponent conceded${turn}. You won.`;
  }
  // Spec 0113 (W1-131): "You won on turn 5 because of Laboratory Maniac.",
  // never "The winner has won ...".
  const won = (who: string) =>
    outcome.reason ? `${winWords(who, outcome.reason, turn)}.` : `${who} won${turn}.`;
  if (outcome.winningSeat === mySeat) return won("You");

  // The match participant list carries seats, not names (§5.47
  // keeps other people's decks out of it, and names were never
  // needed before). With two seats "your opponent" is exact; with
  // more it would not be, so the seat is named instead. FMT-005
  // keeps that case representable even though Open Format is two.
  return match.participants.length === 2 ? won("Your opponent") : won("Another player");
}

/**
 * Spec 0113 (W1-131) -- who won, and Forge's reason why, as one sentence.
 * Every PlayerOutcome reads "has won ..." ("has won due to effect of
 * 'Laboratory Maniac'", "has won because all opponents have lost"), so its
 * subject is the winner: "Bob won on turn 5 because of Laboratory Maniac".
 * A reason in another shape follows a colon. No full stop.
 */
export function winWords(who: string, reason: string, turn = ""): string {
  const why = reason.trim().replace(/\.$/, "");
  const effect = /^has won due to (?:the )?effect of '(.+)'$/i.exec(why);
  if (effect) return `${who} won${turn} because of ${effect[1]!}`;
  const rest = /^has won\b\s*(.*)$/i.exec(why);
  if (rest) return rest[1] ? `${who} won${turn} ${rest[1]}` : `${who} won${turn}`;
  return `${who} won${turn}: ${why}`;
}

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

export function matchUrl(matchId: string): string {
  const scheme = location.protocol === "https:" ? "wss" : "ws";
  // P11-D4 -- `?deltas=1`: this page takes MATCH_DELTA (only what changed).
  return `${scheme}://${location.host}/ws/matches/${matchId}?deltas=1`;
}

/**
 * What Cancel says (owner 2026-10-22: "cancel all, by name"): backing out
 * undoes the whole thing -- Forge returns the card where it came from and
 * refunds any mana paid. Spec 0113 (W1-046..W1-048): whole sentences, no
 * " · ". Spec 0176 (Standard 4 item 3, Decision 37: "saying what comes
 * back", Gate 6 I-6): what the mana paid so far does, from the game's own
 * facts -- what was tapped for mana untaps, and mana that can't be undone (a
 * Treasure sacrificed, a pain land) stays in the pool -- and, while new
 * targets are chosen for a spell on the stack, backing out only stops the
 * choosing ("Stop choosing").
 *
 * Spec 0255 (Decision 122, Canvas 53 section 5) -- the act button says only
 * `act`: its heading and the cancel's own short result, no card name
 * ("Cancel / Back to your hand (Esc)"); the rest is its hover note.
 */
export function cancelWords(about: DecisionAbout | null): {
  word: string;
  /** Spec 0253 -- the card it is about (the note and the list say it). */
  of?: string;
  sub: string;
  /** Spec 0255 -- the act button's two lines. */
  act: { word: string; sub: string };
} {
  const act = (word: string, sub: string) => ({ word, sub: `${sub} (Esc)` });
  if (!about) {
    return {
      word: "Cancel",
      sub: "Back out. Nothing is spent.",
      act: act("Cancel", "Nothing is spent"),
    };
  }
  if (about.cancel === "stop") {
    return {
      word: "Stop choosing",
      sub: `${about.name} keeps the targets it had.`,
      act: act("Stop choosing", "Targets stay"),
    };
  }
  const spent = spentWords(about);
  // What was paid comes first: the act button shows one line (the whole
  // sentence is its hover note).
  const paid = about.untap || (about.kept ?? []).length > 0;
  // Spec 0203 (Decision 73) -- paying for an "unless": not paying is a
  // choice, and the line says what then happens ("Giant Growth is countered.").
  if (about.cancel === "decline") {
    const happens = about.decline ?? null;
    return {
      word: "Don't pay",
      sub: happens ? (paid ? `${happens} ${spent}` : happens) : spent,
      act: act("Don't pay", "Decline it"),
    };
  }
  switch (about.kind) {
    // Spec 0203 (Decision 72) -- an attack or block tax: passing keeps the
    // creature out ("Don't attack with Grizzly Bears / Nothing is spent.").
    case "tax":
      return {
        word: `Don't ${about.tax === "block" ? "block" : "attack"} with`,
        of: about.creature ?? "it",
        sub: spent,
        act: act(
          `Don't ${about.tax === "block" ? "block" : "attack"}`,
          paid ? "Back out" : "Nothing is spent",
        ),
      };
    case "spell":
      return {
        word: "Cancel",
        of: about.name,
        sub: paid
          ? `${spent} It goes back to your ${about.from ?? "hand"}.`
          : `It goes back to your ${about.from ?? "hand"}. ${spent}`,
        act: {
          word: "Cancel",
          sub: fitted(
            "line",
            `Back to your ${about.from ?? "hand"} (Esc)`,
            "Back where it was (Esc)",
          ),
        },
      };
    case "ability":
      // Spec 0258 item 19 -- foretelling is no ability: it is not foretold.
      if (about.keyword === "Foretell")
        return {
          word: "Cancel",
          of: about.name,
          sub: paid ? `${spent} It is not foretold.` : `It is not foretold. ${spent}`,
          act: act("Cancel", "Not foretold"),
        };
      return {
        word: "Cancel",
        of: about.name,
        sub: paid ? `${spent} The ability is not used.` : `The ability is not used. ${spent}`,
        act: act("Cancel", "Ability not used"),
      };
    case "trigger":
      return {
        word: "Cancel",
        of: about.name,
        sub: "The trigger does nothing.",
        act: act("Cancel", "Trigger not used"),
      };
    default:
      return {
        word: "Cancel",
        sub: `Nothing is done with ${about.name}.`,
        act: act("Cancel", "Nothing is done"),
      };
  }
}

/** The same said in one line: "Cancel Lightning Bolt". */
export function cancelLine(words: { word: string; of?: string }): string {
  return words.of ? `${words.word} ${words.of}` : words.word;
}

/**
 * Spec 0176 -- what happens to the mana paid so far when backing out, short
 * (canvas 10: "your lands untap"): what you tapped untaps; mana from a
 * source that can't be undone (a Treasure, a pain land's damage) stays.
 */
export function spentWords(about: DecisionAbout): string {
  const kept = about.kept ?? [];
  if (kept.length === 0) return about.untap ? "What you tapped untaps." : "Nothing is spent.";
  // A card's name keeps its capitals.
  const stays =
    kept.length === 1
      ? `${kept[0]}'s mana stays in your pool.`
      : `${about.untap ? "mana" : "Mana"} from ${andList(kept)} stays in your pool.`;
  return about.untap ? `What you tapped untaps; ${stays}` : stays;
}

/**
 * Spec 0055 (owner 2026-11-06, "A · Say what it does") -- a target window
 * says what the card will do, from the card's own words the game sends:
 * the title is the action ("Deal 1 damage"), then the sentence made plain
 * ("Boggart Shenanigans may deal 1 damage to a player or planeswalker."),
 * then what to click; a "may" can be declined in words ("Don't deal 1
 * damage"). Null without words to go on (the window keeps "Choose a
 * target").
 */
interface TargetWords {
  title: string | null;
  said: string;
  hint: string;
  /**
   * Spec 0109, item 5 -- the hint as an instruction, for the short window
   * beside your own spell's big card ("Choose a creature that isn't a
   * Vampire, Werewolf or Zombie.").
   */
  choose: string;
  decline: string | null;
  /** Spec 0266 item 3 -- what one target is ("creature card"), when the words say; else null. */
  noun: string | null;
}

const TITLE_MOST = 40;
/**
 * Where a target's noun phrase ends. Spec 0109, item 5: not at a comma --
 * "target non-Vampire, non-Werewolf, non-Zombie creature" and "target
 * artifact, enchantment, or land" run on (`readNoun` decides).
 */
const NOUN_END =
  /\s(?:gets?|gains?|deals?|reveals?|loses?|until|to|and(?!\/or (?!up ))|each|can't|becomes?|has|have|with|that|this|from|on|in|for)\b|\s?\(|[.;]|$/;
const WORD = String.raw`[\w'-]+`;
/** Spec 0245 -- "target player draw a card" ("may have target player draw ..."): the player, not what they do. */
const PLAYER_ACTS =
  /^((?:player|opponent)(?:,? or \w+)*) (?:adds?|chooses?|creates?|discards?|draws?|exiles?|gets?|looks?|may|mills?|pays?|puts?|returns?|sacrifices?|scry|scries|searches|search|shuffles?|skips?|surveils?|takes?|untaps?)\b.*$/i;
/** "non-Vampire, non-Werewolf, non-Zombie creature" (or "non-A, non-B or non-C creature"). */
const NON_RUN = new RegExp(
  String.raw`^((?:non-${WORD}(?:,\s*(?:or\s+)?|\s+or\s+))*non-${WORD})\s+(?!or\b)(?!non-)(${WORD}(?:\s+${WORD})*)$`,
  "i",
);
/** "artifact, enchantment, or land": single words, the last after "or". */
const OR_LIST = new RegExp(
  String.raw`^(?:non-)?${WORD}(?:,\s*(?:non-)?${WORD})*,?\s+or\s+(?:non-)?${WORD}(?:\s+${WORD})?$`,
  "i",
);

/**
 * Spec 0109, item 5 -- the kind of thing a target names, whole: the words
 * after "target" up to where the phrase ends, a comma list kept when it is
 * one ("artifact, enchantment, or land"). A run of "non-" words before the
 * noun, for one target, reads "creature that isn't a Vampire, Werewolf or
 * Zombie". Null when the words can't be read as a kind (only "non-" words,
 * no noun). Presentation only: it shapes the worker's words and decides
 * nothing (Forge highlights what may be chosen).
 */
export function readNoun(after: string, one: boolean): string | null {
  const run = after.slice(0, after.search(NOUN_END)).trim().replace(PLAYER_ACTS, "$1");
  const non = NON_RUN.exec(run);
  if (non) {
    if (!one) return run;
    const kinds = [...non[1]!.matchAll(new RegExp(String.raw`non-(${WORD})`, "gi"))].map(
      (m) => m[1]!,
    );
    return `${non[2]!} that isn't ${article(kinds[0] ?? "")} ${orList(kinds)}`;
  }
  const phrase = run.includes(",") && !OR_LIST.test(run) ? run.slice(0, run.indexOf(",")) : run;
  if (phrase.split(/[\s,]+/).every((w) => /^non-/i.test(w) || /^or$/i.test(w))) return null;
  return phrase;
}

const COUNTS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
/** Each "target" of a sentence, with the count and the "other" said right before it. */
const TARGET =
  /(?:\b(any number of|one or more|one,? two,? or three|(?:one|two) or (?:two|three)|up to (?:twice |that )?\w+|X|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+)?(?:\b(an)?(other)\s+)?\btarget\b/gi;

/** The fewest and the most a said count allows; null when only the game knows ("X", "any number of"). */
function countRange(count: string | undefined): [number | null, number | null] {
  if (!count) return [1, 1];
  const said = count.toLowerCase();
  const numbers = said.split(/[^a-z\d]+/).flatMap((word) => {
    if (/^\d+$/.test(word)) return [Number(word)];
    const at = COUNTS.indexOf(word);
    return at < 0 ? [] : [at + 1];
  });
  if (/^(up to|any number)/.test(said)) return [0, numbers[0] ?? null];
  return [numbers[0] ?? null, / more$/.test(said) ? null : (numbers.at(-1) ?? null)];
}

/** How many of this question's targets the game asks for. */
interface TargetCounts {
  least?: number;
  most?: number;
}

/**
 * The words of the target this question asks for: the first whose count is the
 * game's own ("Target creature you control fights up to one target creature
 * you don't control." has two), else the sentence's first.
 */
function askedTarget(sentence: string, { least, most }: TargetCounts) {
  const said = [...sentence.matchAll(TARGET)];
  const fits = said.find((m) => {
    const [low, high] = countRange(m[1]);
    return (low === null || low === least) && (high === null || high === most);
  });
  return (most !== undefined && fits) || said[0]!;
}

/** A target count: the card's own words, a figure in digits (spec 0232, "up to 2"). */
function countWord(count: string): string {
  return lowerFirst(count)
    .replace(/^x$/, "X")
    .replace(/\d+/, (n) => numberWord(Number(n)));
}

/**
 * The verbs a target sentence turns into an instruction ("deals" "deal");
 * spec 0113 (W1-357) adds "copies" "copy" and the other common ones.
 */
const VERBS =
  /^(deal|destroy|return|exile|gain|get|lose|tap|untap|sacrifice|counter|draw|put|create|fight|attach|copy|choose|reveal|discard|mill|shuffle|regenerate|prevent|transform|goad|double|cast|block|attack)$/i;

/**
 * Spec 0172 (Phase 12 Standard 3, Decisions 29 and 31) -- the words keep
 * what the rules say exactly: "target", "may", "up to" and each count; the
 * instruction is "Choose ..." (never "Click" or "pick"); "any target" is any
 * creature, player, planeswalker or battle, so it is said as the card says
 * it. [part] is this target's own facts from the game (Arc Trail's 2 damage
 * to any target, then 1 to any other target).
 */
export function targetWords(
  prompt: string | null,
  name: string | null,
  part: ({ damage?: number; other?: boolean } & TargetCounts) | null = null,
): TargetWords | null {
  if (!prompt) return null;
  let sentence = prompt.trim();
  // Spec 0172 -- the cost that follows is its own line (`costLine`), not the sentence's.
  sentence = sentence.replace(/\s*Next, you'll pay its cost:.*$/s, "").trim();
  // The worker's "Mogg Fanatic: It deals ..." form: the name, then the effect.
  if (name && sentence.startsWith(`${name}: `)) sentence = sentence.slice(name.length + 2);
  if (name) sentence = sentence.replace(/^(It|it) /, `${name} `);
  if (!/\btarget\b/i.test(sentence)) return null;

  // What to choose: the words after this question's "target" (or "any target").
  let hint: string;
  let one: string | null = null;
  if (part?.other && /\bany (?:other )?target\b/i.test(sentence)) {
    hint = "Choose any other target.";
  } else if (/\bany target\b/i.test(sentence)) {
    hint = "Choose any target.";
  } else {
    const asked = askedTarget(sentence, part ?? {});
    const after = sentence.slice(asked.index + asked[0].length).trimStart();
    const count = asked[1];
    const other = /\banother target\b/i.test(sentence);
    const noun = readNoun(after, !count || /^(up to )?one$/i.test(count));
    const lead = count
      ? `${countWord(count)} ${asked[3] ? "other " : ""}target`
      : other
        ? "another target"
        : "a target";
    if (!count && !other && noun) one = noun;
    hint =
      noun === null
        ? "Choose a highlighted card."
        : noun
          ? `Choose ${lead} ${noun}.`
          : "Choose a highlighted card or player.";
  }

  const said = capital(sentence);

  // The action: the sentence after the card's name ("may" set aside), its
  // verb made an instruction, cut before "to ..." or "until ...".
  let action = said;
  let optional = false;
  if (name && action.startsWith(`${name} `)) {
    action = action.slice(name.length + 1);
    if (action.startsWith("may ")) {
      optional = true;
      action = action.slice(4);
    }
    action = action.replace(/^(\w+?)(ies|e?s)\b/, (whole, stem: string, end: string) => {
      const verbs = end === "ies" ? [`${stem}y`] : end === "es" ? [`${stem}e`, stem] : [stem];
      return verbs.find((verb) => VERBS.test(verb)) ?? whole;
    });
  }
  optional ||= /\bmay\b/i.test(said);
  action = action.replace(/\.$/, "");
  // Spec 0243 -- "up to one" is a count ("Put a -1/-1 counter on up" was Yawgmoth's
  // title): the act ends before "on up to", and "Tap up to two" runs on.
  for (const cut of [/ until /, / on up to /, /(?<!\bup) to /]) {
    const at = action.search(cut);
    if (at > 0 && action.slice(0, at).trim().includes(" ")) action = action.slice(0, at);
  }
  // Spec 0172 -- this part's own amount, when the game says it (Arc Trail's 2, then 1).
  if (part?.damage) action = `Deal ${part.damage} damage`;
  const title = action.length > 0 && action.length <= TITLE_MOST ? capital(action) : null;
  return {
    title,
    said,
    hint,
    choose: hint,
    // Decision 31 (canvas option c): "Don't deal damage" -- the decline names the act, not its amount.
    decline:
      optional && title ? `Don't ${lowerFirst(title.replace(/\b\d+ (?=damage\b)/, ""))}` : null,
    noun: one,
  };
}

/**
 * Spec 0172 (Decision 31) -- a target question's title: an equip by its
 * keyword and card ("Equip Bonesplitter", never the sentence twice), else
 * the action its words say ("Deal 2 damage"), else null.
 */
export function targetTitle(decision: {
  kind: string;
  prompt: string | null;
  about?: { name: string; keyword?: string | null } | null;
  arrange?: {
    targets?: {
      damage?: number;
      other?: boolean;
      least?: number;
      most?: number;
      mode?: boolean;
    } | null;
  } | null;
}): string | null {
  if (decision.kind !== "chooseTargetsFor") return null;
  const about = decision.about ?? null;
  if (about?.keyword) return `${about.keyword} ${about.name}`;
  const t = decision.arrange?.targets ?? null;
  const words = targetWords(decision.prompt, about?.name ?? null, t);
  // Spec 0266 item 4 (Decision 134 Q4) -- a modal spell's every target window
  // is headed by its mode's words, whole (a long one wraps).
  if (t?.mode && words) return words.said.replace(/\.$/, "");
  if (words?.title) return words.title;
  // Spec 0266 item 3 (Decision 134 Q3) -- else what is chosen and how many,
  // from the game's counts and the card's words; never a plain "Choose a target".
  if (t?.most !== undefined && t.most > 1)
    return (t.least ?? t.most) < t.most
      ? `Choose up to ${t.most} targets`
      : `Choose ${t.most} targets`;
  if (words?.noun) return `Choose ${article(words.noun)} ${words.noun}`;
  // An Aura being cast: its "Enchant creature" (the worker's words for it).
  const aura = /(?:^|: )Enchant (.+?)\.?$/.exec(decision.prompt ?? "");
  return aura ? `Choose ${article(aura[1]!)} ${aura[1]!} to enchant` : null;
}

/**
 * Spec 0172 (Decision 31) -- "Next, you'll pay its cost: ..." on its own
 * line, after the target words; null when the prompt has none.
 */
export function costLine(prompt: string | null): string | null {
  const m = /Next, you'll pay its cost:.*$/s.exec(prompt ?? "");
  return m ? m[0].trim() : null;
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
