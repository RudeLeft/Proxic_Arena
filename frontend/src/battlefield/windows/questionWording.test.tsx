// @vitest-environment jsdom

// (the questions, windows, trays and buttons half) the new words of every W1 row page1 built, one exact assertion each.
// Pure word builders are called directly; words that only exist in a
// rendered window are read from the rendered window.

import { geometry as tableSizes } from "../board/geometry";
import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { MatchOutcome, MatchView } from "../../lobby/state";
import type { Snapshot, SnapshotCard } from "../../match/board";
import type { Decision, DecisionOption } from "../../match/decision";
import { awayEndText } from "../../match/words";
import { resultText, winWords } from "../../match/resultWords";
import { headingFor, hintFor } from "../../match/questionWords";
import { cancelWords } from "../../match/cancelWords";
import { targetWords } from "../../match/targetWords";
import { AwayWindow } from "./AwayWindow";
import { passWordFor } from "../casting/combatWords";
import { dealLine, dealTitle, dealWhy, dealingOf } from "../casting/dealing";
import { HiddenZoneTray, OrderCardsTray, PilesTray, RowsTray, SplitTray } from "./CardTrays";
import { placeWords } from "../casting/cardPlans";
import {
  CrankWindow,
  DiceWindow,
  ModesWindow,
  SprocketWindow,
  dungeonWords,
  modesTitle,
  diceWords,
} from "./DiceWindows";
import { discardWords } from "../casting/discard";
import type { Question } from "../board/interaction";
import { OpeningHand, times } from "./OpeningHand";
import { PlayLogView } from "./GameChat";
import { ChoiceWindow, ListTray } from "./ChoiceWindow";
import { saidOnce } from "./questionWords";
import { NameWindow } from "./NameWindow";
import { NumberWindow } from "./NumberWindow";
import { chosenTargets, costHint, dialWords, optionWords, targetsTitle } from "./questionWords";
import { RESTING_WORDS, gameOverWords, passWords, waitingLine } from "../plate/stops";
import { ConfirmWindow, CopyTargetWindow, OrderTray } from "./TriggerWindows";

const geometry = {
  ...tableSizes({ width: 1920, height: 1080 }),
  play: { x: 0, y: 0, w: 1600, h: 1000 },
  inset: 12,
  height: 1080,
};
const anchor = { x: 1200, y: 300, w: 120, h: 168, scale: 1, rotation: 0, z: 0 };

function card(id: string, name: string, over: Partial<SnapshotCard> = {}): SnapshotCard {
  return {
    id,
    art: null,
    seat: 1,
    name,
    kind: "creature",
    types: "Creature — Bear",
    power: 2,
    toughness: 2,
    keywords: [],
    tapped: false,
    sick: false,
    ...over,
  } as unknown as SnapshotCard;
}

function board(over: Partial<Snapshot> = {}): Snapshot {
  return {
    seat: 1,
    turn: 3,
    phase: "MAIN1",
    activeSeat: 1,
    prioritySeat: 1,
    battlefield: [],
    hand: [],
    graveyard: [],
    exile: [],
    stack: [],
    casting: [],
    combat: null,
    players: [
      { seat: 1, name: "Alice", life: 20, mulligans: 0, counters: [] },
      { seat: 2, name: "Bob", life: 20, mulligans: 0, counters: [] },
    ],
    ...over,
  } as unknown as Snapshot;
}

function decision(over: Record<string, unknown>): Decision {
  return {
    decisionId: 7,
    kind: "chooseSingleEntityForEffect",
    prompt: "",
    mandatory: false,
    options: [],
    about: null,
    arrange: null,
    looking: [],
    ...over,
  } as unknown as Decision;
}

const option = (actionId: string, over: Partial<DecisionOption> = {}): DecisionOption => ({
  actionId,
  label: null,
  objectId: null,
  payable: true,
  cost: null,
  ...over,
});

function common(d: Decision, b: Snapshot) {
  return {
    decision: d,
    question: {
      listed: d.options,
      onBoard: new Map(),
      cancel: null,
      context: "choose",
      canPass: true,
    } as unknown as Question,
    board: b,
    geometry,
    anchor,
    busy: false,
    notice: null,
    heading: "Choose one",
    passWord: "Pass",
    artUrl: (a: string) => a,
    onAnswer: vi.fn(),
  };
}

const tray = (d: Decision, b: Snapshot) => ({
  decision: d,
  board: b,
  geometry,
  busy: false,
  artUrl: (a: string) => a,
  onAnswer: vi.fn(),
  onPlan: vi.fn(),
});

const text = (c: Element, sel: string) => c.querySelector(sel)?.textContent ?? null;

describe("W1 the match's words: headings, hints, targets, Cancel, the result", () => {
  it("the non-Vampire hint names the creature", () => {
    const w = targetWords(
      "Destroy target non-Vampire, non-Werewolf, non-Zombie creature.",
      "Victim of Night",
    );
    expect(w!.hint).toBe("Choose a target creature that isn't a Vampire, Werewolf or Zombie.");
  });
  it("a digit count in the card's words is a number word", () => {
    expect(targetWords("Arc Trail deals 2 damage to 2 target creatures.", "Arc Trail")!.hint).toBe(
      "Choose 2 target creatures.",
    );
  });
  it("'copies' is made an instruction", () => {
    expect(targetWords("Twincast copies target spell.", "Twincast")!.title).toBe(
      "Copy target spell",
    );
  });
  it("the headings", () => {
    expect(headingFor("chooseTarget")).toBe("Choose a new target");
    expect(headingFor("chooseCardsForSplice")).toBe("Splice a card onto it?");
    expect(headingFor("chooseCardsToDiscardUnlessType")).toBe("Choose a card to discard");
    expect(headingFor("choosePermanentsToSacrifice")).toBe("Choose what to sacrifice");
    expect(headingFor("choosePermanentsToDestroy")).toBe("Choose what to destroy");
    expect(headingFor("chooseFlipResult")).toBe("Choose how the coin lands");
    expect(headingFor("chooseSomeType")).toBe("Choose a type");
    expect(headingFor("chooseColor")).toBe("Choose a color");
    expect(headingFor("specifyManaCombo")).toBe("Choose the mana's colors");
    expect(headingFor("chooseProtectionType")).toBe("Choose protection");
    expect(headingFor("chooseCardName")).toBe("Name a card");
    expect(headingFor("chooseBinary")).toBe("Heads or tails?");
  });
  it("the hints", () => {
    expect(hintFor("chooseNumber", 0)).toBe(
      "There is nothing you can do right now. Pass to go on.",
    );
    expect(hintFor("applyManaToCost", 2)).toBe(
      "Tap a land or another mana source. Cancel (or Esc) takes back the whole spell.",
    );
    expect(hintFor("assignCombatDamage", 2)).toBe(
      "Assign the damage one point at a time. The game assigns none of it for you.",
    );
    expect(hintFor("chooseCounterType", 2)).toBe("Each kind of counter does something different.");
    // The owner's choice: no sentence for a choice that must
    // be made; the pass sentence, without "mode", when passing is possible.
    expect(hintFor("chooseModeForAbility", 2, true)).toBe("");
    expect(hintFor("chooseModeForAbility", 2)).toBe("You may pass: then no option is chosen.");
    expect(hintFor("mulliganKeepHand", 2)).toBe(
      "A mulligan draws a new hand of 7. Each time, you put one more card back.",
    );
    expect(hintFor("chooseColor", 2)).toBe("");
    expect(hintFor("orderMoveToZoneList", 2)).toBe(
      "Choose them one by one, in order. You have to put them all in order.",
    );
    expect(hintFor("announceRequirements", 2)).toBe(
      "You pay for the number you choose. Bigger numbers appear when you have the mana for them.",
    );
    expect(hintFor("divideAsYouChoose", 2)).toBe(
      "Each target gets at least one. What is left goes to the targets after this one.",
    );
    expect(hintFor("chooseNumber", 2)).toBe("Choose one of these numbers.");
    expect(hintFor("chooseNumberForKeywordCost", 2)).toBe(
      "Each extra time costs more and does more. You can also choose None.",
    );
  });
  it("Cancel", () => {
    const about = { copy: null, copies: null, from: "hand" };
    expect(cancelWords({ ...about, name: "Shock", kind: "spell" })).toEqual({
      word: "Cancel",
      of: "Shock",
      sub: "It goes back to your hand. Nothing is spent.",
      act: { word: "Cancel", sub: "Back to your hand (Esc)" },
    });
    expect(cancelWords({ ...about, name: "Cave", kind: "ability" }).sub).toBe(
      "The ability is not used. Nothing is spent.",
    );
    expect(cancelWords({ ...about, name: "Wall", kind: "trigger" }).sub).toBe(
      "The trigger does nothing.",
    );
  });
  it("who won and why, never 'The winner' or a seat", () => {
    const outcome = {
      kind: "WINNER",
      winningSeat: 1,
      concededSeat: null,
      endedOnTurn: 5,
      reason: "has won due to effect of 'Laboratory Maniac'",
    } as unknown as MatchOutcome;
    const match = {
      status: "FINISHED",
      outcome,
      participants: [{}, {}],
    } as unknown as MatchView;
    expect(resultText(match, 1)).toBe("You won on turn 5 because of Laboratory Maniac.");
    expect(resultText(match, 2)).toBe("Your opponent won on turn 5 because of Laboratory Maniac.");
    expect(
      resultText({ ...match, outcome: { ...outcome, reason: null } }, null, () => undefined),
    ).toBe("A player won on turn 5.");
    expect(winWords("Bob", "has won because all opponents have lost")).toBe(
      "Bob won because all opponents have lost",
    );
  });
});

describe("W1 stops.ts: the act button, the waiting line, game over", () => {
  const bolt = (targets: unknown[], players?: unknown[]) =>
    board({
      activeSeat: 2,
      stack: [{ id: "stack:1", name: "Lightning Bolt", controller: 2, targets }] as never,
      ...(players ? { players: players as never } : {}),
    });
  it("Resolve names every target", () => {
    expect(passWords(bolt([{ player: 1 }, { player: 2 }]), 1)).toEqual({
      word: "Resolve",
      sub: "Their ability",
      note: "Bob's Lightning Bolt at you and Bob",
    });
  });
  it("no 'Their's'", () => {
    const b = bolt([], [{ seat: 1, name: "Alice", life: 20 }]);
    expect(passWords(b, 1).note).toBe("Their Lightning Bolt");
    const over = board({
      players: [
        { seat: 1, name: "Alice", life: 20 },
        { seat: 2, life: -3 },
      ] as never,
    });
    const won = {
      kind: "WINNER",
      winningSeat: 1,
      concededSeat: null,
      endedOnTurn: 4,
      reason: null,
      lossReason: "LifeReachedZero",
    } as unknown as MatchOutcome;
    expect(gameOverWords(over, 1, won).sub).toBe("Their life fell to -3");
  });
  it("the attackers coming", () => {
    const b = board({
      activeSeat: 2,
      phase: "COMBAT_DECLARE_ATTACKERS",
      battlefield: [
        card("card:1", "Hill Giant", { seat: 2, attacking: true, power: 3 }),
        card("card:2", "Bear", { seat: 2, attacking: true, power: 2 }),
      ],
    });
    expect(passWords(b, 1)).toEqual({
      word: "To Blocks",
      sub: "2 attackers, 5 power",
      note: "2 attackers with 5 power coming",
    });
  });
  it("nothing can attack", () => {
    expect(passWords(board(), 1)).toEqual({
      word: "Next",
      sub: "To Main 2",
      note: "Nothing can attack, so this goes on to Main 2.",
    });
  });
  it("Pat goes on to attack", () => {
    expect(passWords(board({ activeSeat: 2, phase: "COMBAT_BEGIN" }), 1).note).toBe(
      "Bob goes on to attack",
    );
  });
  it("resting on the stack", () => {
    expect(RESTING_WORDS).toBe("Resolving. Nobody can respond.");
    const b = board({
      stack: [{ id: "stack:1", name: "Bear", controller: 1, rest: true }] as never,
    });
    expect(waitingLine(b, 1, { seat: null }, null, false, true)).toEqual({
      word: "One moment",
      sub: "Nobody can respond",
      note: "Resolving. Nobody can respond.",
      seat: null,
    });
  });
  it("mulliganed 3 times", () => {
    const b = board({
      turn: 0,
      players: [
        { seat: 1, name: "Alice", life: 20, mulligans: 0 },
        { seat: 2, name: "Bob", life: 20, mulligans: 3 },
      ] as never,
    });
    expect(waitingLine(b, 1, { seat: 2 }, 2, false).sub).toBe("Mulliganed 3 times");
  });
  it("the step, a comma, whose turn", () => {
    expect(waitingLine(board(), 1, { seat: 2 }, 2, false).sub).toBe("Main 1, your turn");
  });
  it("why the loser lost, as a sentence", () => {
    const lost = (lossReason: string, mySeat = 1) =>
      gameOverWords(board(), mySeat, {
        kind: "WINNER",
        winningSeat: 1,
        concededSeat: null,
        endedOnTurn: 4,
        reason: null,
        lossReason,
      }).sub;
    expect(lost("Milled")).toBe("Bob had to draw from an empty library");
    expect(lost("LifeReachedZero")).toBe("Bob's life reached zero");
    expect(lost("Poisoned")).toBe("Bob got 10 poison counters");
    expect(lost("CommanderDamage")).toBe("Bob took 21 damage from one commander");
    expect(lost("SpellEffect")).toBe("Bob lost because of a card");
    const to = (lostTo: string, unpaid?: boolean) => {
      const over = board();
      over.players = over.players.map((p) => (p.seat === 2 ? { ...p, lostTo, unpaid } : p));
      return gameOverWords(over, 2, {
        kind: "WINNER",
        winningSeat: 1,
        concededSeat: null,
        endedOnTurn: 4,
        reason: null,
        lossReason: "SpellEffect",
      }).sub;
    };
    expect(to("Pact of Negation", true)).toBe("You lost: Pact of Negation was not paid");
    expect(to("Phage the Untouchable")).toBe("You lost because of Phage the Untouchable");
    expect(lost("OpponentWon")).toBe("Bob lost because a card made their opponent win");
    expect(lost("OpponentWon", 2)).toBe("You lost because a card made your opponent win");
  });
  it("game over with Forge's reason", () => {
    const won = {
      kind: "WINNER",
      winningSeat: 1,
      concededSeat: null,
      endedOnTurn: 4,
      reason: "has won due to effect of 'Laboratory Maniac'",
    } as unknown as MatchOutcome;
    expect(gameOverWords(board(), 2, won).sub).toBe("Alice won because of Laboratory Maniac");
    expect(gameOverWords(board(), 1, won).sub).toBe("You won because of Laboratory Maniac");
  });
});

describe("W1 discard.ts", () => {
  it("counts in words", () => {
    expect(discardWords([], 2)).toEqual({
      word: "Discard 2",
      sub: "Choose 2 cards",
      note: "Choose 2 cards in your hand.",
      ready: false,
    });
    expect(discardWords(["Shock"], 2).sub).toBe("1 of 2 chosen");
    expect(discardWords(["Shock"], 2).note).toBe("1 chosen. Choose 1 more.");
    expect(discardWords(["Shock", "Bolt"], 2).word).toBe("Discard 2 cards");
  });
});

describe("W1 QuestionWindows: targets, the dial, the lists", () => {
  const asked = (chosen: string[], more: number, enough = true) =>
    decision({
      kind: "chooseTargetsFor",
      arrange: { targets: { chosen, enough, more, cancel: "target:cancel" } },
    });
  const table = board({ battlefield: [card("card:7", "Hill Giant")] });
  it("how many more, in words", () => {
    expect(targetsTitle(asked(["card:7"], 1), "Choose a target")).toBe(
      "Choose up to 1 more target",
    );
    expect(targetsTitle(asked(["card:7"], 2), "Choose a target")).toBe(
      "Choose up to 2 more targets",
    );
  });
  it("chosen so far; never 'Seat 3'", () => {
    // One per line, with whose each card is (the Next label's words).
    expect(chosenTargets(asked(["player:2", "card:7"], 1), table)).toEqual([
      "Bob",
      "your Hill Giant",
    ]);
    expect(chosenTargets(asked(["player:3"], 1), table)).toEqual(["a player"]);
  });
  it("Done with 2 targets", () => {
    const d = asked(["player:2", "card:7"], 1);
    const c = render(<ChoiceWindow {...common(d, table)} />).container;
    expect(text(c, ".gs-targets-done")).toBe("Done with 2 Targets");
    const none = render(<ChoiceWindow {...common(asked([], 1), table)} />).container;
    expect(text(none, ".gs-targets-done")).toBe("Done with No Target");
  });
  it.each([
    ["Discard a card to draw one?", "hand", "Creature", "Choose a card in your hand."],
    ["Choose a card to pair with", "battlefield", "Creature", "Choose a creature of yours."],
    [
      "Choose what Hyena Umbra enchants",
      "battlefield",
      "Creature",
      "Choose the creature this enchants.",
    ],
    ["Keep 1 Thalia", "battlefield", "Creature", ""],
    ["Choose a card", "graveyard", "Creature", ""],
  ])("%s, from the %s: where to choose", (prompt, zone, types, hint) => {
    const mine = [card("card:1", "Bears", { types }), card("card:2", "Elves", { types })];
    const d = decision({
      kind: "chooseSingleEntityForEffect",
      prompt,
      options: mine.map((c) => option(c.id, { objectId: c.id, label: c.name })),
    });
    expect(costHint(d, board({ [zone]: mine }))).toBe(hint);
    // One of theirs among them: nothing is "yours".
    const theirs = [mine[0]!, { ...mine[1]!, seat: 2 }];
    expect(costHint(d, board({ battlefield: theirs, hand: [] }))).not.toContain("yours");
  });
  it("a No that costs something says what", () => {
    const no = (kind: string, prompt: string) => {
      const d = decision({ kind, prompt, options: [option("card:1")] });
      return passWordFor(d, common(d, table).question, false);
    };
    expect(no("chooseSingleEntityForEffect", "Discard a card to draw one?")).toBe("Don't discard");
    expect(no("chooseCardsForCost", "Choose one to discard. (or you lose 2 life.)")).toBe(
      "Lose 2 life",
    );
    expect(no("chooseCardsForCost", "Choose one to discard.")).toBe("Pass");
  });
  it("an extra cost is No and a gold answer, side by side", () => {
    const d = decision({
      kind: "chooseOptionalCosts",
      prompt: "Entwine {2}?",
      options: [option("cost:0", { label: "Entwine {2}" })],
      canPass: true,
    });
    const c = render(<ChoiceWindow {...common(d, table)} passWord="No" />).container;
    const gold = c.querySelector<HTMLElement>("button.gs-win-btn-main")!;
    expect(gold.textContent).toContain("Entwine");
    const no = [...c.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent === "No")!;
    expect(no.parentElement).toBe(gold.parentElement);
  });
  it("a land's 5 kinds of mana are 5 lines of words, never its picture 5 times", () => {
    const forest = card("card:7", "Forest", { kind: "land", types: "Land" });
    const d = decision({
      kind: "applyManaToCost",
      heading: "Choose which mana to make",
      options: [..."WUBRG"].map((m) =>
        option(`make:${m}`, { objectId: "card:7", label: `Forest · {T}: Add {${m}}.` }),
      ),
    });
    const c = render(<ChoiceWindow {...common(d, board({ battlefield: [forest] }))} />).container;
    const rows = [...c.querySelectorAll(".gs-option")];
    expect(rows).toHaveLength(5);
    expect(new Set(rows.map((r) => r.innerHTML)).size, "each says its own mana").toBe(5);
    expect(c.querySelector(".gs-win-tile"), "no card pictures").toBeNull();
  });
  it("the list's line", () => {
    const cave = card("card:5", "Forgotten Cave", { kind: "land", types: "Land" });
    const d = decision({
      kind: "chooseSpellAbilityToPlay",
      prompt: null,
      options: [
        option("play:1", { objectId: "card:5", label: "Forgotten Cave · Cycling {R}" }),
        option("play:2", { objectId: "card:5", label: "Forgotten Cave · Play it", payable: false }),
      ],
    });
    const c = render(
      <ListTray {...common(d, board({ battlefield: [cave] }))} onClose={vi.fn()} />,
    ).container;
    expect(c.textContent).toContain("Dimmed ones can't be paid for right now.");
    expect(text(c, ".gs-win-from")).toBe("2 choices");
  });
  it("the list closes by its cross or a click outside, which does nothing else", () => {
    const close = vi.fn();
    const under = vi.fn();
    const d = decision({ kind: "chooseSpellAbilityToPlay", options: [option("play:1")] });
    const c = render(
      <>
        <button onClick={under}>a card</button>
        <ListTray {...common(d, board())} onClose={close} />
      </>,
    );
    fireEvent.click(c.container.querySelector(".gs-win-from")!);
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(c.container.querySelector(".gs-ztray-close")!);
    expect(close).toHaveBeenCalledTimes(1);
    fireEvent.click(c.getByRole("button", { name: "a card" }));
    expect(close).toHaveBeenCalledTimes(2);
    expect(under).not.toHaveBeenCalled();
  });
  it("the dial's words", () => {
    const ask = (kind: string, number: Record<string, unknown>, over = {}) =>
      decision({ kind, arrange: { number: { values: [0, 1, 2], ...number } }, ...over });
    const x = dialWords(ask("announceRequirements", { canMake: 3 }), "Fireball", null);
    // The card's words alone; the mana under the dial.
    expect(x.says).toBe("");
    expect(x.have).toBe("You have 3 mana");
    expect(x.button(3)).toBe("Cast Fireball with X = 3");
    const kick = dialWords(
      ask("chooseNumberForKeywordCost", { keyword: "Multikicker", canMake: null }),
      "Chalice",
      null,
    );
    expect(kick.button(2)).toBe("Kick it twice");
    expect(
      dialWords(ask("chooseNumberForKeywordCost", { keyword: "Buyback" }), "It", null).button(3),
    ).toBe("Pay it 3 times");
    const energy = dialWords(
      ask("chooseNumber", { counts: "energy" }, { prompt: "amount of energy to pay" }),
      "Harnessed Lightning",
      3,
    );
    expect(energy.title).toBe("Spend how much energy?");
    expect(energy.says).toBe("You have 3.");
    expect(energy.button(2)).toBe("Spend 2");
  });
  it("more than you can pay, in one sentence", () => {
    const d = decision({
      kind: "chooseNumber",
      options: [option("n:0", { payable: false, cost: "{3}" })],
      arrange: { number: { values: [3], canMake: 1, says: null } },
    });
    const c = render(<NumberWindow {...common(d, board())} />).container;
    expect(text(c, ".gs-dial-over")).toBe(", which is more than you can pay now");
    expect(text(c, ".gs-dial-cost")!.startsWith("Cost: ")).toBe(true);
  });
  it("the name window", () => {
    const d = decision({
      kind: "chooseCardName",
      arrange: { name: { title: "Name a card", says: null, objects: [] } },
      results: { query: "zz", total: 0, options: [] },
    });
    const c = render(
      <NameWindow {...common(d, board())} onSearch={vi.fn()} naming={null} />,
    ).container;
    fireEvent.change(c.querySelector("input")!, { target: { value: "zz" } });
    expect(c.textContent).toContain("No card has that name.");
  });
  it("an option with no words is 'This choice', never its id", () => {
    expect(optionWords(option("choose:7"), null)).toBe("This choice");
  });
});

describe("a name question sent again", () => {
  it("looks the typed name up again when its results are gone", () => {
    vi.useFakeTimers();
    try {
      const onSearch = vi.fn();
      const d = (results: unknown) =>
        decision({ kind: "chooseCardName", prompt: "Name a card.", results });
      const window = (results: unknown) => (
        <NameWindow {...common(d(results), board())} onSearch={onSearch} naming={null} />
      );
      const view = render(window(null));
      fireEvent.change(view.container.querySelector("input")!, { target: { value: "bolt" } });
      vi.advanceTimersByTime(300);
      expect(onSearch).toHaveBeenCalledTimes(1);
      view.rerender(window({ query: "bolt", total: 0, options: [] }));
      vi.advanceTimersByTime(300);
      expect(onSearch).toHaveBeenCalledTimes(1);
      view.rerender(window(null));
      vi.advanceTimersByTime(300);
      expect(onSearch).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("W1 TriggerWindows", () => {
  const goblin = (n: number, targets: unknown[] = []) =>
    Array.from({ length: n }, (_, i) => ({
      id: `stack:${i}`,
      name: "Goblin Arsonist",
      kind: "trigger",
      controller: 1,
      description: "Goblin Arsonist deals 1 damage to any target.",
      targets,
    }));
  const confirm = (kind: string, b: Snapshot) => {
    const d = decision({
      kind,
      about: { name: "Goblin Arsonist", kind: "trigger" },
      options: [
        option("yes", { label: "Yes", role: "yes" }),
        option("no", { label: "No", role: "no" }),
      ],
    });
    return render(
      <ConfirmWindow
        decision={d}
        board={b}
        anchor={anchor}
        geometry={geometry}
        busy={false}
        artUrl={(a) => a}
        onAnswer={vi.fn()}
        onEach={vi.fn()}
        onYesToAll={vi.fn()}
        onSkipAll={vi.fn()}
      />,
    ).container;
  };
  it("casualty: what it does is the title, what you get the line", () => {
    const d = decision({
      kind: "chooseNumberForKeywordCost",
      about: {
        name: "Make Disappear",
        kind: "spell",
        title: "Sacrifice a creature to copy it?",
        line: "The copy can have a new target.",
      },
      options: [
        option("yes", { label: "Sacrifice", role: "yes" }),
        option("no", { label: "No", role: "no" }),
      ],
    });
    const c = render(
      <ConfirmWindow
        decision={d}
        board={board()}
        anchor={anchor}
        geometry={geometry}
        busy={false}
        artUrl={(a) => a}
        onAnswer={vi.fn()}
        onEach={vi.fn()}
        onYesToAll={vi.fn()}
        onSkipAll={vi.fn()}
      />,
    ).container;
    expect(text(c, ".gs-win-title")).toBe("Sacrifice a Creature to Copy It?");
    expect(c.textContent).toContain("The copy can have a new target.");
    expect(text(c, ".gs-win-btn-main")).toBe("Sacrifice");
  });
  it("Delver's question shows the card it is about", () => {
    const d = decision({
      kind: "confirmAction",
      prompt: "Reveal Brainstorm?",
      about: { name: "Delver of Secrets", kind: "trigger" },
      looking: [card("card:9", "Brainstorm", { kind: "spell", types: "Instant" })],
      options: [
        option("yes", { label: "Reveal it", role: "yes" }),
        option("no", { label: "Don't reveal it", role: "no" }),
      ],
    });
    const c = render(
      <ConfirmWindow
        decision={d}
        board={board()}
        anchor={anchor}
        geometry={geometry}
        busy={false}
        artUrl={(a) => a}
        onAnswer={vi.fn()}
        onEach={vi.fn()}
        onYesToAll={vi.fn()}
        onSkipAll={vi.fn()}
      />,
    ).container;
    expect(text(c, ".gs-win-title")).toBe("Reveal Brainstorm?");
    expect(text(c, ".gs-win-bigcard")).toContain("Brainstorm");
    expect(text(c, ".gs-win-btn-main")).toBe("Reveal It");
  });
  it("says a line once (Case of the Gateway Express, Millstone)", () => {
    const title = "Choose target creature you don't control";
    expect(saidOnce("Choose target creature you don't control.", title)).toBe("");
    expect(saidOnce("Choose a target creature you don't control.", title)).toBe("");
    expect(saidOnce("Choose a target player.", "Target player mills two cards")).toBe(
      "Choose a target player.",
    );
  });
  it("7 copies, Yes to all 7, at the other player", () => {
    const c = confirm("confirmTrigger", board({ stack: goblin(7, [{ player: 3 }]) as never }));
    // The owner's choice: WHO · CARD and digits, "Yes to all 7".
    expect(text(c, ".gs-win-from")).toBe("Goblin Arsonist · 7 triggers");
    expect(c.textContent).toContain("Yes to All 7");
    expect(c.textContent).toContain("Choose Each One");
    expect(c.textContent).toContain("No to All 7");
    expect(text(c, ".gs-win-target")).toBe("Targeting the other player");
  });
  it('three targets read "A, B and C", never "A and B and C"', () => {
    const stack = [
      ...goblin(1, [{ object: "stack:8" }, { object: "stack:9" }, { player: 3 }]),
      { ...goblin(1)[0]!, id: "stack:8", name: "Grizzly Bears" },
      { ...goblin(1)[0]!, id: "stack:9", name: "Llanowar Elves" },
    ];
    const c = confirm("confirmTrigger", board({ stack: stack as never }));
    expect(text(c, ".gs-win-target")).toBe(
      "Targeting Grizzly Bears, Llanowar Elves and the other player",
    );
  });
  it("Don't pay for all 7 (\"Don't\" for a decline)", () => {
    const c = confirm("confirmPayment", board({ stack: goblin(7) as never }));
    expect(c.textContent).toContain("Don't Pay for All 7");
  });
  it("a trigger with several targets is asked one copy at a time, with one Done", () => {
    const d = decision({
      kind: "chooseTargetsFor",
      prompt: "Gravegouger exiles up to two target cards from a single graveyard.",
      about: { name: "Gravegouger", kind: "trigger", copy: 1, copies: 2 },
      arrange: {
        targets: { chosen: ["card:9", "card:8"], enough: true, more: 0, least: 0, most: 2 },
      },
      options: [option("picks:done", { label: "Done" })],
    });
    const c = render(
      <CopyTargetWindow
        decision={d}
        board={board()}
        anchor={anchor}
        geometry={geometry}
        busy={false}
        each={false}
        artUrl={(a) => a}
        onEach={vi.fn()}
        onAnswer={vi.fn()}
        onDeclineAll={vi.fn()}
        onDone={vi.fn()}
      />,
    ).container;
    expect(text(c, ".gs-win-from")).toBe("Gravegouger · trigger 1 of 2");
    expect(c.textContent).not.toContain("Choose Each One");
    expect(c.querySelectorAll(".gs-win-chip")).toHaveLength(0);
    expect(c.querySelectorAll(".gs-targets-done")).toHaveLength(1);
  });
  it("the copy's target window", () => {
    const d = decision({
      kind: "chooseTargetsFor",
      prompt: "Goblin Arsonist deals 1 damage to any target.",
      about: { name: "Goblin Arsonist", kind: "trigger", copy: 1, copies: 7 },
      options: [option("t:1", { objectId: "player:1" }), option("t:2", { objectId: "card:9" })],
    });
    const c = render(
      <CopyTargetWindow
        decision={d}
        board={board()}
        anchor={anchor}
        geometry={geometry}
        busy={false}
        each={false}
        artUrl={(a) => a}
        onEach={vi.fn()}
        onAnswer={vi.fn()}
        onDeclineAll={vi.fn()}
        onDone={vi.fn()}
      />,
    ).container;
    // The owner's choice: one window for all of them, no tick box.
    expect(text(c, ".gs-win-from")).toBe("Goblin Arsonist · 7 triggers");
    expect(c.querySelector("input[type=checkbox]")).toBeNull();
    expect(c.textContent).toContain("Choose Each One");
    expect([...c.querySelectorAll(".gs-win-chip")].map((b) => b.textContent)).toEqual([
      "You",
      "This choice",
    ]);
  });
  it("the order tray", () => {
    const d = decision({
      kind: "orderSimultaneousAbilities",
      options: [
        option("o:1", { label: "Soul Warden: gain 1 life" }),
        option("o:2", { label: "Ajani's Pridemate: put a counter" }),
        option("o:3", { label: "Goblin Arsonist: deal 1 damage" }),
      ],
    });
    const c = render(
      <OrderTray
        decision={d}
        board={board()}
        geometry={geometry}
        busy={false}
        artUrl={(a) => a}
        onDone={vi.fn()}
      />,
    ).container;
    expect(text(c, ".gs-win-from")).toBe("3 triggers at once");
    expect(text(c, ".gs-win-prompt")).toBe(
      "These are in a sensible order. To change it, choose Start Over.",
    );
  });
});

describe("W1 CardTrays and cardPlans", () => {
  const lib = [card("card:1", "Island"), card("card:2", "Forest"), card("card:3", "Swamp")];
  const asking = (kind: string, arrange: Record<string, unknown>, over = {}) =>
    decision({
      kind,
      looking: lib,
      options: lib.map((c) => option(`pick:${c.id}`, { objectId: c.id, label: c.name })),
      arrange,
      ...over,
    });
  it("to the graveyard in order; only you can see these", () => {
    const c = render(
      <OrderCardsTray {...tray(asking("orderMoveToZoneList", { to: "graveyard" }), board())} />,
    ).container;
    expect(text(c, ".gs-win-title")).toBe("Choose the Order They Go to Your Graveyard");
    expect(text(c, ".gs-win-from")).toBe("Only you can see these");
  });
  it("the bottom prompts", () => {
    const bottom = (first: string) =>
      render(
        <OrderCardsTray
          {...tray(asking("orderMoveToZoneList", { to: "bottom", first }), board())}
        />,
      ).container;
    expect(text(bottom("bottom"), ".gs-win-prompt")).toBe(
      "Choose them in order: 1 goes to the very bottom. Or choose Any order. Click a numbered card to take it back.",
    );
    expect(text(bottom("top"), ".gs-win-prompt")).toBe(
      "Choose them in order: 1 ends up nearest the top. Or choose Any order. Click a numbered card to take it back.",
    );
  });
  it("where a numbered card ends up", () => {
    expect(placeWords(1, "top", "top")).toBe("Second from the top");
    expect(placeWords(1, "bottom", "bottom")).toBe("Second from the bottom");
    expect(placeWords(0, "bottom", "top")).toBe("Nearest the top");
    expect(placeWords(1, "bottom", "top")).toBe("Second down");
    expect(placeWords(1, null, null)).toBe("Second");
  });
  it("the scry tray", () => {
    const c = render(<RowsTray {...tray(asking("arrangeForScry", {}), board())} />).container;
    expect(text(c, ".gs-win-prompt")).toBe(
      "Choose a card to move it to the other row. In the top row, card 1 is drawn first. Sooner moves a card up.",
    );
    expect(c.textContent).toContain("Top of library, in draw order");
  });
  it("no full stop in the hand tray's title", () => {
    const d = asking("chooseSingleEntityForEffect", { zone: "hand", owner: 2 });
    const c = render(<HiddenZoneTray {...tray(d, board())} />).container;
    expect(text(c, ".gs-win-title")).toBe("Look at Bob's Hand");
  });
  it("a split pile's label", () => {
    const c = render(<SplitTray {...tray(asking("chooseCardsPile", {}), board())} />).container;
    expect([...c.querySelectorAll(".gs-win-row-name")].map((r) => r.textContent)).toContain(
      "Pile 1: 3 cards",
    );
  });
  it("a pile to choose", () => {
    const d = asking("chooseCardsPile", {
      piles: [
        { cards: ["card:1", "card:2"], count: 3 },
        { cards: ["card:3"], count: 1 },
      ],
    });
    const c = render(<PilesTray {...tray(d, board())} />).container;
    expect(text(c, ".gs-win-row-name")).toBe("Pile 1: 3 cards, one face down");
  });
  // The owner's choice: the damage and divide trays are gone: damage
  // is dealt by clicking on the table (dealing.ts, DealWindow). Their lines:
  it("dealing combat damage by clicking", () => {
    const fight = (trample: boolean) =>
      decision({
        kind: "assignCombatDamage",
        options: [],
        arrange: {
          damage: {
            damage: 6,
            attacker: "card:9",
            blockers: [{ card: "card:1", lethal: 2 }],
            trample,
            divides: false,
          },
        },
      });
    const b = board({
      battlefield: [card("card:1", "Bear", { seat: 2 }), card("card:9", "Giant", { power: 6 })],
    });
    const t = dealingOf(fight(true), b)!;
    expect(dealTitle(t)).toBe("Assign 6 damage");
    expect(dealLine(t, [])).toBe("Choose a blocker or the player to give it 1 damage. 6 left.");
    expect(dealLine(t, ["card:1"])).toBe("5 left.");
    const n = dealingOf(fight(false), b)!;
    expect(dealLine(n, [])).toBe("Choose a blocker to give it 1 damage. 6 left.");
    expect(dealLine(n, Array<string>(6).fill("card:1"))).toBe("All 6 assigned.");
    // Trample: the player only once the blocker has enough.
    expect(dealWhy(t, ["card:1", ...Array<string>(5).fill("player:2")])).toBe(
      "Trample: each blocker needs enough to be destroyed before the player gets any.",
    );
  });
  it("dividing by clicking", () => {
    const d = decision({
      kind: "divideAsYouChoose",
      arrange: {
        divide: {
          total: 3,
          what: "damage",
          targets: [
            { object: "card:1", lethal: 2 },
            { object: "card:2", lethal: 2 },
          ],
          at: 0,
          values: [1, 2],
        },
      },
    });
    const split = dealingOf(
      d,
      board({ battlefield: [card("card:1", "Bear"), card("card:2", "Elf")] }),
    )!;
    expect(dealTitle(split)).toBe("Divide 3 damage");
    expect(dealLine(split, [])).toBe(
      "Choose a target to give it 1 damage; each target gets at least 1. 3 left.",
    );
    expect(dealWhy(split, ["card:1", "card:1", "card:1"])).toBe("Each target gets at least 1.");
  });
});

describe("W1 DiceWindows", () => {
  const dice = (over: Record<string, unknown>) => ({
    how: "reroll",
    sides: 6,
    rolls: [4],
    by: [],
    price: null,
    power: null,
    toughness: null,
    roller: null,
    ...over,
  });
  it("Reroll for {1}", () => {
    expect(
      diceWords(decision({ kind: "chooseDiceToReroll", arrange: { dice: dice({ price: "{1}" }) } }))
        .main,
    ).toBe("Reroll for {1}");
  });
  it("the die's caption, no '(?)'", () => {
    const d = decision({
      kind: "chooseRollSwapValue",
      options: [option("s:p", { label: "Power" }), option("s:t", { label: "Toughness" })],
      arrange: { dice: dice({ how: "swapValue", power: 3 }) },
    });
    const c = render(<DiceWindow {...common(d, board())} />).container;
    expect(text(c, ".gs-dice-pick > span:last-child")).toBe("your roll of 4");
    expect([...c.querySelectorAll("button.gs-option")].map((b) => b.textContent)).toEqual([
      "Power (3)",
      "Toughness",
    ]);
  });
  it("the sprocket window", () => {
    const d = decision({
      kind: "chooseSprocket",
      prompt: "Assemble Boomflinger onto a sprocket",
      options: [
        option("s:1", { label: "Sprocket 1" }),
        option("s:2", { label: "Sprocket 2" }),
        option("s:3", { label: "Sprocket 3" }),
      ],
      arrange: { crankNext: 1 },
    });
    const c = render(<SprocketWindow {...common(d, board())} onLight={vi.fn()} />).container;
    expect(c.textContent).toContain("Cranks in 2 turns");
    expect(c.textContent).toContain(
      "On each of your turns, one sprocket cranks: 1, then 2, then 3, then 1 again.",
    );
  });
  it("the crank window", () => {
    const gadget = (id: string, name: string) =>
      card(id, name, { kind: "artifact", types: "Artifact — Contraption", sprocket: 1 });
    const b = board({
      battlefield: [gadget("card:1", "Boomflinger"), gadget("card:2", "Gift Maker")],
    });
    const crank = (ids: string[]) =>
      render(
        <CrankWindow
          {...common(
            decision({
              kind: "chooseContraptionsToCrank",
              options: ids.map((id) => option(`c:${id}`, { objectId: id })),
              arrange: { crankNext: 1 },
            }),
            b,
          )}
        />,
      ).container;
    expect(crank(["card:1"]).textContent).toContain(
      "When cranked, it does what it says right away.",
    );
    expect(crank(["card:1", "card:2"]).textContent).toContain(
      "Choose each one you want to crank, then choose Don't crank for the rest.",
    );
  });
  it("a dungeon in words", () => {
    const room = (name: string, says: string, next: string[]) => ({ name, says, next });
    expect(
      dungeonWords({
        name: "Tomb",
        rooms: [
          room("Yawning Portal", "Gain 1 life.", ["Dungeon Level"]),
          room("Dungeon Level", "Scry 1.", ["Goblin Bazaar"]),
          room("Goblin Bazaar", "Create a Treasure token.", ["Throne of the Dead Three"]),
          room("Throne of the Dead Three", "Reveal the top 10 cards.", []),
        ],
      }),
    ).toBe(
      "4 rooms, 4 deep: Yawning Portal (gain 1 life) to Throne of the Dead Three (reveal the top 10 cards)",
    );
  });
  it("the modes window's title and button", () => {
    const modes = {
      num: 2,
      min: 2,
      repeat: false,
      budget: null,
      spent: null,
      chosen: [],
      paws: [],
      escalate: null,
    };
    expect(modesTitle({ ...modes, budget: 5, repeat: true }, 0, 3)).toBe(
      "Choose modes: 3 of 5 paw prints used",
    );
    expect(modesTitle(modes, 1, 0)).toBe("Choose 2 (1 chosen)");
    expect(modesTitle({ ...modes, num: 3, min: 1 }, 2, 0)).toBe("Choose one to 3 (2 chosen)");
    const d = decision({
      kind: "chooseModeForAbility",
      options: [
        option("m:1", { label: "Draw a card." }),
        option("m:2", { label: "Gain 2 life." }),
        option("m:3", { label: "Scry 2." }),
      ],
      arrange: { modes },
    });
    const c = render(<ModesWindow {...common(d, board())} onDone={vi.fn()} />).container;
    fireEvent.click(c.querySelector(".gs-mode")!);
    expect(text(c, ".gs-modes-done")).toBe("Choose 1 More");
  });
  it("a Season mode's paw prints in brackets", () => {
    const d = decision({
      kind: "chooseModeForAbility",
      options: [option("m:1", { label: "Draw a card." })],
      arrange: {
        modes: {
          num: 5,
          min: 0,
          repeat: true,
          budget: 5,
          spent: 0,
          chosen: [],
          paws: [2],
          escalate: null,
        },
      },
    });
    const c = render(<ModesWindow {...common(d, board())} onDone={vi.fn()} />).container;
    expect(text(c, ".gs-mode-words small")).toBe(" (2 paw prints)");
  });
});

describe("W1 the opening hand, the away window", () => {
  it("times in words", () => {
    expect([1, 2, 3].map(times)).toEqual(["once", "twice", "3 times"]);
  });
  it("away words", () => {
    expect(awayEndText("NOT_AWAY", "Pat")).toBe("Pat is back, or hasn't been gone 10 minutes yet.");
    const c = render(
      <AwayWindow
        name="Pat"
        face={null}
        minutes={10}
        note={null}
        sent={false}
        onWait={vi.fn()}
        onEnd={vi.fn()}
      />,
    ).container;
    expect(c.textContent).toContain("Pat Has Been Gone 10 Minutes");
    expect(c.textContent).toContain("End the game. You win.");
  });
});

describe("W1 the opening hand window", () => {
  const hand = [
    card("card:1", "Island", { kind: "land", types: "Basic Land — Island" }),
    card("card:2", "Forest", { kind: "land", types: "Basic Land — Forest" }),
    card("card:3", "Swamp", { kind: "land", types: "Basic Land — Swamp" }),
    card("card:4", "Bear"),
    card("card:5", "Elf"),
    card("card:6", "Giant"),
    card("card:7", "Shock", { kind: "instant", types: "Instant" }),
  ];
  const opening = (
    d: Decision,
    mulligans: number,
    onPutBack = vi.fn(),
    more: { others?: object[]; onBegin?: () => void } = {},
  ) =>
    render(
      <OpeningHand
        area={{ x: 0, w: 1600, h: 1000 }}
        decision={d}
        board={board({
          turn: 0,
          hand,
          players: [
            { seat: 1, name: "Alice", life: 20, mulligans, counters: [] },
            { seat: 2, name: "Bob", life: 20, mulligans: 3, counters: [] },
            ...(more.others ?? []),
          ] as never,
        })}
        busy={false}
        artUrl={(a) => a}
        onAnswer={vi.fn()}
        onPutBack={onPutBack}
        onBegin={more.onBegin ?? vi.fn()}
      />,
    ).container;
  it("keep or mulligan", () => {
    const c = opening(
      decision({
        kind: "mulliganKeepHand",
        options: [option("mulligan:keep"), option("mulligan:again")],
      }),
      0,
    );
    // The owner's choice: the title is the question the buttons answer.
    expect(text(c, ".gs-opening-title")).toBe("Keep this hand?");
    expect(text(c, ".gs-opening-line")).toBe("7 cards, 3 lands. Bob mulliganed 3 times.");
    const buttons = [...c.querySelectorAll(".gs-opening-button")].map((b) => b.textContent);
    expect(buttons[0]).toBe("Keep These 7");
    expect(buttons[1]).toContain("Draw 7 again and put 1 back");
  });
  it("3 players: the first mulligan is free, and the next costs one card", () => {
    const keep = decision({
      kind: "mulliganKeepHand",
      options: [option("mulligan:keep"), option("mulligan:again")],
    });
    const others = [{ seat: 3, name: "Cleo", life: 40, mulligans: 0, counters: [] }];
    const again = (mulligans: number) =>
      opening(keep, mulligans, vi.fn(), { others }).querySelectorAll(".gs-opening-button")[1]!
        .textContent;
    expect(again(0)).toContain("Draw 7 again, free this time");
    expect(again(1)).toContain("Draw 7 again and put 1 back");
  });
  it("one Leyline: a question about that card, alone and marked, answered by its buttons", () => {
    const d = decision({
      kind: "chooseSaToActivateFromOpeningHand",
      options: [option("opening:card:4", { objectId: "card:4" })],
    });
    const onBegin = vi.fn();
    const c = opening(d, 0, vi.fn(), { onBegin });
    expect(text(c, ".gs-opening-title")).toBe("Begin with It on the Battlefield?");
    expect(text(c, ".gs-opening-line")).toBe(
      "Bear may start the game on your side. Bob mulliganed 3 times.",
    );
    expect(c.querySelectorAll(".gs-opening-card")).toHaveLength(1);
    expect(c.querySelector(".gs-opening-card.gs-opening-on")).not.toBeNull();
    const buttons = [...c.querySelectorAll<HTMLButtonElement>(".gs-opening-button")];
    expect(buttons.map((b) => b.textContent)).toEqual(["Begin with It", "Keep It in Hand"]);
    fireEvent.click(buttons[0]!);
    fireEvent.click(buttons[1]!);
    expect(onBegin.mock.calls).toEqual([[["card:4"]], [[]]]);
  });
  it("the cards to put back", () => {
    const d = decision({
      kind: "tuckCardsViaMulligan",
      prompt: "Choose cards to put on the bottom (2 to go)",
      options: hand.map((h) => option(`tuck:${h.id}`, { objectId: h.id })),
    });
    const c = opening(d, 2);
    expect(text(c, ".gs-opening-title")).toBe("Put 2 cards back");
    expect(text(c, ".gs-opening-line")).toBe(
      "Choose the cards that go to the bottom of your library. 2 more to go.",
    );
  });
  it("keep these 5", () => {
    const d = decision({
      kind: "tuckCardsViaMulligan",
      prompt: "Choose cards to put on the bottom (2 to go)",
      options: hand.map((h) => option(`tuck:${h.id}`, { objectId: h.id })),
    });
    const c = opening(d, 2);
    const cards = c.querySelectorAll<HTMLButtonElement>(".gs-opening-card");
    fireEvent.click(cards[0]!);
    fireEvent.click(cards[1]!);
    const button = c.querySelector(".gs-opening-button")!.textContent;
    expect(button).toContain("Keep These 5");
    expect(button).toContain("The 2 you chose go to the bottom");
  });
  it("the cards to put back can be dealt again instead, in 1 click", () => {
    const d = decision({
      kind: "tuckCardsViaMulligan",
      prompt: "Choose cards to put on the bottom (2 to go)",
      options: hand.map((h) => option(`tuck:${h.id}`, { objectId: h.id })),
    });
    const put = vi.fn();
    const c = opening(d, 2, put);
    const again = [...c.querySelectorAll<HTMLButtonElement>(".gs-opening-button")].at(-1)!;
    expect(again.textContent).toContain("Draw 7 again and put 3 back");
    fireEvent.click(again);
    expect(put).toHaveBeenCalledWith([hand[0]!.id, hand[1]!.id], "mulligan:again");
  });
  it("begin with 2 on the battlefield", () => {
    const d = decision({
      kind: "chooseSaToActivateFromOpeningHand",
      options: hand.map((h) => option(`opening:${h.id}`, { objectId: h.id })),
    });
    const c = opening(d, 0);
    const cards = c.querySelectorAll<HTMLButtonElement>(".gs-opening-card");
    fireEvent.click(cards[0]!);
    fireEvent.click(cards[1]!);
    expect(text(c, ".gs-opening-button")).toBe("Begin with 2 on the Battlefield");
  });
  it("a Chancellor is used, never promised to the battlefield", () => {
    const d = decision({
      kind: "chooseSaToActivateFromOpeningHand",
      options: hand.map((h) => option(`opening:${h.id}`, { objectId: h.id })),
      arrange: { openingUse: true },
    });
    const c = opening(d, 0);
    expect(text(c, ".gs-opening-line")).toBe(
      "Use any of these from your opening hand? Bob mulliganed 3 times.",
    );
    expect(text(c, ".gs-opening-button")).toBe("Use None");
    fireEvent.click(c.querySelectorAll<HTMLButtonElement>(".gs-opening-card")[0]!);
    expect(text(c, ".gs-opening-button")).toBe("Use 1");
    expect(c.textContent).not.toMatch(/battlefield/i);
  });
});

describe("W1 the play log's turn line", () => {
  it("Turn 3, Bob (your turn)", () => {
    const c = render(
      <PlayLogView
        lines={
          [
            {
              n: 1,
              rev: 1,
              turn: 3,
              active: 1,
              step: "Main 1",
              kind: "cast",
              parts: ["Bob cast a spell."],
            },
          ] as never
        }
        nameOf={(seat) => (seat === 1 ? "Bob" : "Pat")}
        mySeat={1}
        onInspect={() => false}
      />,
    ).container;
    expect(text(c, ".gs-log-head")).toBe("Turn 3, Bob(Your turn)");
  });
  it("a comma or 's after a name stays on the name's line", () => {
    const c = render(
      <PlayLogView
        lines={
          [
            {
              n: 1,
              rev: 1,
              turn: 1,
              active: 1,
              step: "Main 1",
              kind: "draw",
              parts: [
                { player: 1 },
                " drew ",
                { name: "Swamp" },
                ", ",
                { name: "Swamp" },
                " and ",
                { name: "Swamp" },
                ". ",
                { name: "Weaponcraft Enthusiast" },
                "'s ability triggered",
              ],
            },
          ] as never
        }
        nameOf={() => "Pat"}
        mySeat={1}
        onInspect={() => false}
      />,
    ).container;
    const glued = [...c.querySelectorAll(".gs-log-glue")].map((g) => g.textContent);
    expect(glued).toEqual(["Swamp,", "Swamp.", "Weaponcraft Enthusiast's"]);
    expect(text(c, ".gs-log-text")).toBe(
      "Pat drew Swamp, Swamp and Swamp. Weaponcraft Enthusiast's ability triggered",
    );
  });
});
