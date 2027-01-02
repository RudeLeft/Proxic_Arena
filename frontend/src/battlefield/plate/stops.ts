// The Pass button's words.
//
// The game server passes priority for a player wherever one rule says
// nothing can matter (no settings; only priority is ever
// passed -- targets, payments and blocks are always asked). This module
// says what the Pass button will do.

import type { MatchOutcome } from "../../lobby/state";
import type { Snapshot, SnapshotPlayer } from "../../match/board";
import { andList, capital, numberWord, timesWord } from "../../base/words";
import { FAILED_WORDS, winWords } from "../../match/resultWords";
import { fitted } from "./actFit";
import { othersOf } from "../board/around";
import { loserOf } from "../motion/gameEnd";
import { attackingSeat } from "../casting/attackedSeat";
import { targetName } from "../windows/windowParts";

type BoardCard = Snapshot["battlefield"][number];

const hasKeyword = (card: BoardCard, word: string) =>
  (card.keywords ?? []).some((k) => k.toLowerCase() === word);

/**
 * A creature of yours that could attack now, as far as the
 * board shows: untapped, not summoning sick (or hasty), not a defender.
 * Only words hang on it; the game asks for attackers exactly as before.
 */
function couldAttack(board: Snapshot, mySeat: number): boolean {
  return board.battlefield.some(
    (c) =>
      c.seat === mySeat &&
      c.kind === "creature" &&
      !c.tapped &&
      (!c.sick || hasKeyword(c, "haste")) &&
      !hasKeyword(c, "defender"),
  );
}

/** Power, never damage: lifelink or prevention may change what is dealt. */
export function totalPower(cards: readonly BoardCard[]): number {
  return cards.reduce((sum, c) => sum + Math.max(0, c.power ?? 0), 0);
}

/** The power coming at [mySeat] that nobody blocks, from Forge's record of combat. */
export function unblockedPower(board: Snapshot, mySeat: number): number | null {
  if (!board.combat) return null;
  const blocked = new Set(board.combat.blocks.map((b) => b.attacker));
  const coming = attackingSeat(board, mySeat);
  const attackers = board.combat.attackers
    .filter((a) => !blocked.has(a.id) && coming(a.id))
    .map((a) => board.battlefield.find((c) => c.id === a.id))
    .filter((c): c is BoardCard => c !== undefined);
  return totalPower(attackers);
}

/**
 * A name with whose it is: "your Shock", "Pat's Shock". A name that already
 * starts with "The" takes no whose: "The Monarch" (the monarch's end-of-turn
 * draw), never "your The Monarch" (CI run 44910790927's trace; decided while
 * owner away). `whose` carries its own trailing space.
 */
export function owned(whose: string, name: string): string {
  return /^The\s/.test(name) ? name : `${whose}${name}`;
}

/**
 * "Pat's Lightning Bolt at you": whose it is, and every target, never "and N
 * more" (the owner's choice).
 */
function stackLine(board: Snapshot, mySeat: number): string {
  const top = board.stack[0]!;
  const whose =
    top.controller === mySeat
      ? "Your "
      : top.controller
        ? nameWhose(board.players.find((p) => p.seat === top.controller)?.name)
        : "";
  const targets = top.targets ?? [];
  if (!targets.length) return owned(whose, top.name);
  const at = targets.map((t) => targetName({ ...board, seat: mySeat }, t, "you"));
  return `${owned(whose, top.name)} at ${andList(at)}`;
}

/** Where the active player goes after this step, for "Pat goes on to …". */
const NEXT_STEP: Record<string, string> = {
  UNTAP: "their upkeep",
  UPKEEP: "their draw",
  DRAW: "their main phase",
  MAIN1: "combat",
  COMBAT_BEGIN: "attack",
  COMBAT_DECLARE_ATTACKERS: "combat damage",
  COMBAT_DECLARE_BLOCKERS: "combat damage",
  COMBAT_FIRST_STRIKE_DAMAGE: "combat damage",
  COMBAT_DAMAGE: "Main 2",
  COMBAT_END: "Main 2",
  MAIN2: "their end step",
};

/**
 * The owner's choice: what an act button says: its heading, one
 * short line under it (no card names, no sentences), and its hover note's
 * line, which keeps the whole of what the short line leaves out.
 */
export interface ActWords {
  word: string;
  sub: string;
  note: string;
}

/** "Your spell", "Their ability": whose the top of the stack is, and what. */
function stackWhose(board: Snapshot, mySeat: number): string {
  const top = board.stack[0];
  if (!top) return "";
  const what = top.kind === "spell" ? "spell" : "ability";
  if (top.controller === mySeat) return `Your ${what}`;
  // By name where "their" could be anyone's: to a spectator, and in a game for 3 or 4.
  const name =
    mySeat < 0 || board.around
      ? board.players.find((p) => p.seat === top.controller)?.name
      : undefined;
  return fitted("line", name ? `${name}'s ${what}` : `Their ${what}`, `Their ${what}`);
}

/** Whether [seat]'s turn is followed by another of its own: an extra turn, or the other's skipped. */
function againTurn(board: Snapshot, seat: number): boolean {
  const has = (kind: "extraTurn" | "skipTurn", mine: boolean) =>
    board.players.some(
      (p) => (p.seat === seat) === mine && (p.states ?? []).some((s) => s.kind === kind),
    );
  if (has("extraTurn", false)) return false;
  return has("extraTurn", true) || (has("skipTurn", false) && !has("skipTurn", true));
}

/** In a game for 3 or 4, "Sam's turn next": who plays after [seat]; null in a game for 2. */
function turnNext(board: Snapshot, mySeat: number, seat: number): ActWords | null {
  if (!board.around) return null;
  const has = (p: SnapshotPlayer, kind: string) => p.states?.some((s) => s.kind === kind) ?? false;
  const order = [...othersOf({ seat, players: board.players })].filter((p) => !p.out);
  const next =
    board.players.find((p) => has(p, "extraTurn")) ?? order.find((p) => !has(p, "skipTurn"));
  const mine = !next || next.seat === mySeat;
  const whole = mine ? "Your turn next" : `${nameWhose(next.name)}turn next`;
  return {
    word: seat === mySeat ? "End Turn" : "Pass",
    sub: mine ? whole : fitted("line", whole, "Their turn next"),
    note: whole,
  };
}

/**
 * What passing does, in the player's words — the way MTG Arena's button says
 * "Next", "Resolve" or "End turn". Words only: the pass itself is the same
 * answer whatever the button says. Where it really lands, whose spell it is,
 * and the power in combat. The line is short; the note says it whole.
 */
export function passWords(board: Snapshot, mySeat: number): ActWords {
  if (board.stack[0]) {
    return { word: "Resolve", sub: stackWhose(board, mySeat), note: stackLine(board, mySeat) };
  }
  const other = board.players.find((p) => p.seat !== mySeat)?.name ?? "your opponent";
  const active = board.players.find((p) => p.seat === board.activeSeat);
  if (board.activeSeat !== mySeat) {
    // "Pass" while they attack read as giving up the
    // block. Say what comes next, so it is plain that blocks are still yours.
    const them = active?.name ?? other;
    const attacking =
      board.battlefield?.filter((c) => c.attacking && c.seat === board.activeSeat) ?? [];
    const coming = attacking.filter((c) => attackingSeat(board, mySeat)(c.id));
    if (board.phase === "COMBAT_DECLARE_ATTACKERS" && coming.length > 0) {
      const n = coming.length;
      const attackers = `${numberWord(n)} ${n === 1 ? "attacker" : "attackers"}`;
      const power = totalPower(coming);
      return {
        word: "To Blocks",
        sub: fitted("line", `${capital(attackers)}, ${power} power`, capital(attackers)),
        note: `${capital(attackers)} with ${power} power coming`,
      };
    }
    if (board.phase === "COMBAT_DECLARE_BLOCKERS" && coming.length > 0) {
      const through = unblockedPower(board, mySeat);
      return through === null
        ? { word: "To Damage", sub: "Combat damage next", note: "Combat damage is dealt next" }
        : {
            word: "To Damage",
            sub: fitted("line", `${through} power gets through`, `${through} power`),
            note: `${through} power gets through`,
          };
    }
    // Nobody attacking: combat is over, whatever its step.
    const next =
      board.phase.startsWith("COMBAT_") && board.phase !== "COMBAT_BEGIN" && attacking.length === 0
        ? "Main 2"
        : NEXT_STEP[board.phase];
    return next
      ? { word: "Pass", sub: `On to ${next}`, note: `${them} goes on to ${next}` }
      : (turnNext(board, mySeat, board.activeSeat) ??
          (againTurn(board, board.activeSeat)
            ? { word: "Pass", sub: "Their turn next", note: "Their turn next" }
            : { word: "Pass", sub: "Your turn next", note: "Your turn next" }));
  }
  const next = (sub: string, note = sub) => ({ word: "Next", sub, note });
  switch (board.phase) {
    case "UPKEEP":
    case "DRAW":
      return next("To your main phase");
    case "MAIN1": {
      if (couldAttack(board, mySeat)) return next("To attacks");
      // Main 2 is always a stop when you have something to do.
      return next("To Main 2", "Nothing can attack, so this goes on to Main 2.");
    }
    case "COMBAT_BEGIN":
      return next("To attacks");
    case "COMBAT_DECLARE_ATTACKERS":
    case "COMBAT_DECLARE_BLOCKERS":
    case "COMBAT_FIRST_STRIKE_DAMAGE":
      // Nobody attacking: combat is over.
      return board.battlefield.some((c) => c.attacking && c.seat === mySeat)
        ? next("To damage")
        : next("To Main 2");
    case "MAIN2":
    case "END_OF_TURN":
    case "CLEANUP":
      return (
        turnNext(board, mySeat, mySeat) ??
        (againTurn(board, mySeat)
          ? { word: "End Turn", sub: "Your turn next", note: "Your turn next" }
          : { word: "End Turn", sub: "Their turn next", note: `Over to ${other}` })
      );
    default:
      return next("To Main 2");
  }
}

/** The act line while the top of the stack rests; its note. */
export const RESTING_WORDS = "Resolving. Nobody can respond.";

/** The act button while it rests, where a click ends the wait. */
export const GO_ON_WORDS = {
  word: "Resolving…",
  sub: "Click to go on",
  note: "Nobody can respond. Click to go on without waiting.",
};

/** The canvas's eight steps; Forge's phase names fold into them. */
export const STEPS: { label: string; phases: string[] }[] = [
  { label: "Untap", phases: ["UNTAP"] },
  { label: "Upkeep", phases: ["UPKEEP"] },
  { label: "Draw", phases: ["DRAW"] },
  { label: "Main 1", phases: ["MAIN1"] },
  {
    label: "Combat",
    phases: [
      "COMBAT_BEGIN",
      "COMBAT_DECLARE_ATTACKERS",
      "COMBAT_DECLARE_BLOCKERS",
      "COMBAT_FIRST_STRIKE_DAMAGE",
      "COMBAT_DAMAGE",
      "COMBAT_END",
    ],
  },
  { label: "Main 2", phases: ["MAIN2"] },
  { label: "End", phases: ["END_OF_TURN"] },
  { label: "Cleanup", phases: ["CLEANUP"] },
];

/**
 * The rail's line when nothing is asked of you:
 * whose move it is ("Pat's move", never in capitals), what the screen
 * shows them doing under it, and the seat, so their corner can glow.
 *
 * `asking` is who the server says is being asked (`seat: null`: nobody,
 * the rules engine is working), or null when it has not said; `lastAsked`
 * the last seat it named; `resolving` true once nobody has been asked for
 * long enough to say so. Owner report 2026-10-23: while Krenko made
 * Goblins, each player's screen said it was waiting for the other.
 * A spectator passes a seat nobody has (-1): every seat is "theirs".
 *
 * `resting`: the top of the stack rests before it resolves,
 * nobody able to answer it, its card landed on this screen: "One moment /
 * Nobody can respond" (its note "Resolving.
 * Nobody can respond."), whoever's it is.
 */
export function waitingLine(
  board: Snapshot,
  mySeat: number,
  asking: { seat: number | null; doing?: string | null; subject?: string | null } | null,
  lastAsked: number | null,
  resolving: boolean,
  resting = false,
): ActWords & { seat: number | null } {
  const top = board.stack[0];
  const moment = { word: "One moment", sub: "", note: "", seat: null };
  if (resting && top?.rest) return { ...moment, sub: "Nobody can respond", note: RESTING_WORDS };
  if (asking === null) {
    // Never told (an older server): guessed from priority, as before. Their
    // spell on the stack and you not asked: it is theirs that is going on.
    const theirSpell = top && top.controller !== null && top.controller !== mySeat ? top : null;
    if (board.prioritySeat === mySeat && !theirSpell) return moment;
    return movesLine(board, mySeat, theirSpell ? theirSpell.controller! : board.prioritySeat);
  }
  if (asking.seat === null && resolving) {
    return {
      word: "Resolving…",
      sub: top ? stackWhose(board, mySeat) : "",
      note: top ? top.name : "",
      seat: null,
    };
  }
  // Nobody, but only for a moment: questions follow each other in
  // milliseconds, so the line stays on whoever was last asked.
  const asked = asking.seat ?? lastAsked;
  // Never on a player who is out: then it is the move of who has it now.
  const gone = board.players.some((p) => p.seat === asked && p.out);
  const seat = gone ? (board.prioritySeat ?? board.activeSeat) : asked;
  if (seat === null || seat === mySeat) return moment;
  return movesLine(
    board,
    mySeat,
    seat,
    asking.seat === seat ? (asking.doing ?? null) : null,
    asking.seat === seat ? (asking.subject ?? null) : null,
  );
}

/** A line said short on the button and whole in its note. */
interface Said {
  sub: string;
  note: string;
}
const said = (sub: string, note = sub): Said => ({ sub, note });

function movesLine(
  board: Snapshot,
  mySeat: number,
  seat: number | null,
  doing: string | null = null,
  subject: string | null = null,
): ActWords & { seat: number | null } {
  const player = board.players.find((p) => p.seat === seat);
  const name = player?.name;
  // Before the first turn, they are choosing their hand;
  // how many times they mulliganed is public.
  const mulligans = player?.mulligans ?? 0;
  // Not while they answer something else the server names (who
  // plays first): only a plain "Choosing" may be the hand.
  const pregame =
    board.turn === 0 && (doing === null || doing === "Choosing" || mulligans > 0)
      ? mulligans > 0
        ? said(
            fitted("line", `Mulliganed ${timesWord(mulligans)}`, "Mulliganed"),
            `Mulliganed ${timesWord(mulligans)}`,
          )
        : said("Choosing their hand", "Choosing their opening hand")
      : null;
  const line =
    seat === null
      ? said("")
      : (pregame ??
        doingLine(board, mySeat, doing, subject) ??
        whatTheyDo(board, mySeat, seat) ??
        stepLine(board, mySeat));
  // "Their move" when no name is known (one line).
  return { word: name ? `${name}'s move` : "Their move", ...line, seat };
}

/**
 * The server's word for what they are doing: its
 * own words for a choice everyone can see ("Splitting the cards"); for any
 * other choice, what it is for -- never "May respond", which is for when
 * they are being given the chance to.
 *
 * The owner's choice: what it is for is the decision's SUBJECT, as
 * the server names it (`subject`: "card:N", "stack:N" or "casting"), read
 * from this reader's own board: "Choosing a target for their Boggart
 * Shenanigans". Never the stack's top (a trigger is chosen for before it is
 * on the stack). A subject this reader can't see, or can't name (face
 * down), is not named: "Choosing a target", "Making a choice".
 *
 * The button says what (a server word too long for its line
 * says "Making a choice"); the card is named in its note.
 */
function doingLine(
  board: Snapshot,
  mySeat: number,
  doing: string | null,
  subject: string | null = null,
): Said | null {
  if (!doing) return null;
  // The owner's choice: a target question: "Choosing a target for Shock".
  const what = doing === "Choosing a target" ? "Choosing a target" : "Making a choice";
  if (doing !== "Choosing" && doing !== "Choosing a target") {
    return said(fitted("line", doing, "Making a choice"), doing);
  }
  const named = subjectNamed(board, subject);
  if (!named) return said(what);
  if (named.seat === mySeat) return said(what, `${what} for ${owned("your ", named.name)}`);
  // A spectator (mySeat -1) reads whose by name.
  const owner = board.players.find((p) => p.seat === named.seat)?.name;
  return said(
    what,
    `${what} for ${owned(mySeat < 0 && owner ? `${owner}'s ` : "their ", named.name)}`,
  );
}

/**
 * The owner's choice: the subject's name and whose it is, from this
 * reader's board; null when the reader can't see or can't name it.
 */
function subjectNamed(
  board: Snapshot,
  subject: string | null,
): { id: string; name: string; seat: number | null } | null {
  if (!subject) return null;
  if (subject === "casting") {
    const card = board.casting[0];
    return card && !(card.faceDown && !card.known) && card.name
      ? { id: card.id, name: card.name, seat: card.seat }
      : null;
  }
  const entry = board.stack.find((s) => s.id === subject);
  if (entry) return entry.name ? { id: entry.id, name: entry.name, seat: entry.controller } : null;
  const card = board.battlefield.find((c) => c.id === subject);
  return card && !(card.faceDown && !card.known) && card.name
    ? { id: card.id, name: card.name, seat: card.seat }
    : null;
}

/** The step, and whose turn it is: "Main 1, their turn". */
function stepLine(board: Snapshot, mySeat: number): Said {
  const step = STEPS.find((s) => s.phases.includes(board.phase))?.label;
  if (!step) return said("");
  if (board.activeSeat === mySeat) return said(`${step}, your turn`);
  // By name to a spectator (mySeat -1), and in a game for 3 or 4.
  const active = board.players.find((p) => p.seat === board.activeSeat)?.name;
  const whole = `${step}, ${(mySeat < 0 || board.around) && active ? `${active}'s` : "their"} turn`;
  return said(fitted("line", whole, step), whole);
}

/**
 * What the other player is doing, from what is on screen
 * only (the step and the stack), never from their question; null when
 * the screen cannot tell.
 */
function whatTheyDo(board: Snapshot, mySeat: number, seat: number): Said | null {
  const top = board.stack[0];
  if (top && top.controller === mySeat) {
    return said("May respond", `May respond to ${owned("your ", top.name)}`);
  }
  if (top) return null;
  // Once some are declared, the step's priority follows: not choosing.
  const theirs = board.battlefield.filter((c) => c.seat === seat);
  if (
    board.phase === "COMBAT_DECLARE_ATTACKERS" &&
    seat === board.activeSeat &&
    !theirs.some((c) => c.attacking)
  ) {
    return said("Choosing attackers");
  }
  if (
    board.phase === "COMBAT_DECLARE_BLOCKERS" &&
    seat !== board.activeSeat &&
    (!board.around ||
      board.battlefield.some((c) => c.attacking && attackingSeat(board, seat)(c.id))) &&
    !theirs.some((c) => c.blocking)
  ) {
    return said("Choosing blockers");
  }
  return null;
}

/** "Bob" / "you" as the loser, for {@link LOSS_WORDS}. */
interface Loser {
  you: boolean;
  name: string;
  /** The card that did it, and whether by a cost not paid. */
  lostTo?: string | undefined;
  unpaid?: boolean | undefined;
}

/**
 * Forge's reasons for a loss, in a player's words, as whole sentences: "Bob's
 * life reached zero".
 */
const LOSS_WORDS: Record<string, (who: Loser) => string> = {
  Milled: (w) => `${w.you ? "You" : w.name} had to draw from an empty library`,
  LifeReachedZero: (w) => `${w.you ? "Your" : `${w.name}'s`} life reached zero`,
  Poisoned: (w) => `${w.you ? "You" : w.name} got 10 poison counters`,
  CommanderDamage: (w) => `${w.you ? "You" : w.name} took 21 damage from one commander`,
  SpellEffect: (w) => {
    const lost = `${w.you ? "You" : w.name} lost`;
    return w.unpaid && w.lostTo
      ? `${lost}: ${w.lostTo} was not paid`
      : `${lost} because of ${w.lostTo ?? "a card"}`;
  },
  OpponentWon: (w) =>
    `${w.you ? "You" : w.name} lost because a card made ${w.you ? "your" : "their"} opponent win`,
};

/** Why you are out of a game the others play on ([out]: the engine's own name for it), or "" for a concession. */
export function outWords(
  out: string,
  me: Pick<SnapshotPlayer, "life" | "lostTo" | "unpaid"> | undefined,
): string {
  if (out === "LifeReachedZero") return `Your life fell to ${me?.life ?? 0}.`;
  const why = LOSS_WORDS[out]?.({ ...me, you: true, name: "" });
  return why ? `${why}.` : "";
}

/** "Pat's " for a name, "Their " without one (never "Their's"). */
function nameWhose(name: string | undefined): string {
  return name ? `${name}'s ` : "Their ";
}

/**
 * Game over, said once: who won (`word`), why
 * (`sub`: Forge's reason for the loss, a concession, where a life at 0 or
 * below fell to on the board, or Forge's own sentence for an alternate win, word for
 * word), and the turn it ended on. `stopped`: the game failed
 * before it finished. A spectator passes a seat nobody has (-1).
 */
export function gameOverWords(
  board: Snapshot,
  mySeat: number,
  outcome: MatchOutcome | null,
  stopped = false,
): { word: string; sub: string; turn: string } {
  const turn = outcome && outcome.endedOnTurn > 0 ? `Turn ${outcome.endedOnTurn}` : "";
  const nameOf = (seat: number) =>
    seat === mySeat ? "Your " : nameWhose(board.players.find((p) => p.seat === seat)?.name);
  if (stopped || outcome?.kind === "FAILED") {
    return { word: "Game over", sub: FAILED_WORDS, turn };
  }
  if (!outcome || outcome.kind !== "WINNER" || outcome.winningSeat === null) {
    return outcome?.kind === "DRAW"
      ? { word: "A draw", sub: "", turn }
      : { word: "Game over", sub: "Nobody won it", turn };
  }
  const won = outcome.winningSeat === mySeat;
  const winner = board.players.find((p) => p.seat === outcome.winningSeat)?.name ?? "Your opponent";
  const loser = loserOf(outcome, board);
  // Why the loser lost, from Forge's own reason.
  const why = outcome.lossReason ? LOSS_WORDS[outcome.lossReason] : undefined;
  // A life at 0 or below says where it fell to, from
  // the final board: "Bob's life fell to -3".
  const fell = loser && loser.life <= 0 ? `${nameOf(loser.seat)}life fell to ${loser.life}` : null;
  const conceded =
    outcome.concededSeat === null
      ? null
      : outcome.concededSeat === mySeat
        ? "You conceded"
        : `${board.players.find((p) => p.seat === outcome.concededSeat)?.name ?? "Your opponent"} conceded`;
  const sub =
    outcome.lossReason === "LifeReachedZero" && fell
      ? fell
      : why && loser
        ? why({ ...loser, you: loser.seat === mySeat })
        : (conceded ??
          (outcome.reason
            ? capital(winWords(won ? "You" : winner, outcome.reason))
            : (fell ?? "")));
  return { word: won ? "You won" : `${winner} won`, sub, turn };
}

/** Which part of combat a phase is, for the turn ladder; null outside those parts. */
export function combatPart(phase: string): string | null {
  switch (phase) {
    case "COMBAT_DECLARE_ATTACKERS":
      return "Attackers";
    case "COMBAT_DECLARE_BLOCKERS":
      return "Blockers";
    case "COMBAT_FIRST_STRIKE_DAMAGE":
    case "COMBAT_DAMAGE":
      return "Damage";
    default:
      return null;
  }
}
