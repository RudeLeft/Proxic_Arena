import { describe, expect, it } from "vitest";
import type { Snapshot } from "../../match/board";
import type { Decision, DecisionOption } from "../../match/decision";
import {
  BUBBLE_MOST,
  colourSymbol,
  dialWords,
  fitsBubble,
  listGroups,
  optionWords,
  plainHint,
  sourceOf,
  chosenTargets,
  targetsTitle,
} from "./questionWords";

const option = (label: string, objectId: string | null = null): DecisionOption =>
  ({ actionId: label, label, objectId, payable: true }) as DecisionOption;

const board = (ids: string[], names: Record<string, string> = {}): Snapshot =>
  ({
    battlefield: ids.map((id) => ({ id, name: names[id] ?? id })),
    hand: [],
    graveyard: [],
    exile: [],
    stack: [],
    casting: [],
  }) as unknown as Snapshot;

describe("group 2 windows", () => {
  it("drops the Esc sentence from the hint: Cancel is a button", () => {
    expect(plainHint("chooseTargetsFor", 2)).not.toMatch(/Esc/);
    expect(plainHint("chooseTargetsFor", 2).length).toBeGreaterThan(0);
  });

  it("shows an option without its card's name in front", () => {
    expect(optionWords(option("Shock — cast"), "Shock")).toBe("cast");
    expect(optionWords(option("Shock — cast"), "Bolt")).toBe("Shock — cast");
    expect(optionWords(option("Shock — cast"), null)).toBe("Shock — cast");
  });

  it("reads colours as mana symbols", () => {
    expect(colourSymbol("Red")).toBe("R");
    expect(colourSymbol("blue")).toBe("U");
    expect(colourSymbol("Cast it")).toBeNull();
    expect(colourSymbol(null)).toBeNull();
  });

  it("puts a few short choices in a bubble, many or cards in the tray", () => {
    const few = ["One", "Two", "Three"].map((l) => option(l));
    expect(fitsBubble(few, board([]))).toBe(true);
    const many = Array.from({ length: BUBBLE_MOST + 1 }, (_, i) => option(`Choice ${i}`));
    expect(fitsBubble(many, board([]))).toBe(false);
    expect(fitsBubble([option("x".repeat(80))], board([]))).toBe(false);
    expect(fitsBubble([option("Goblin", "card:7")], board(["card:7"]))).toBe(false);
  });

  it("lists copies offering the same choices once, x N", () => {
    const names = { "card:1": "Mountain", "card:2": "Mountain", "card:3": "Shock" };
    const groups = listGroups(
      [
        option("Mountain — {T}: Add {R}.", "card:1"),
        option("Mountain — {T}: Add {R}.", "card:2"),
        option("Shock — cast", "card:3"),
      ].map((o, i) => ({ ...o, actionId: `a${i}` })),
      board(["card:1", "card:2", "card:3"], names),
    );
    expect(groups.map((g) => [g.card?.name, g.count, g.options[0]!.actionId])).toEqual([
      ["Mountain", 2, "a0"],
      ["Shock", 1, "a2"],
    ]);
  });

  it("finds the card a question's words name when the game names none", () => {
    const b = board(["card:9"], { "card:9": "Fiery Confluence" });
    const d = { about: null, prompt: "Choose a mode for Fiery Confluence." } as unknown as Decision;
    expect(sourceOf(b, d)?.id).toBe("card:9");
    expect(sourceOf(b, { ...d, prompt: "Choose a mode." })).toBeNull();
  });

  it("shows the card being cast, not another copy on the battlefield", () => {
    const b = board(["card:1"], { "card:1": "Sinew Sliver" });
    (b as unknown as { casting: unknown[] }).casting = [{ id: "card:9", name: "Sinew Sliver" }];
    const d = { about: { name: "Sinew Sliver" }, prompt: null } as unknown as Decision;
    expect(sourceOf(b, d)?.id).toBe("card:9");
  });

  it("shows the other player's card, never yours of the same name", () => {
    const mine = { id: "card:1", name: "Barter in Blood", art: "mine" };
    const b = {
      ...board([]),
      seat: 1,
      hand: [mine],
      stack: [{ id: "stack:4", name: mine.name, source: "card:9", controller: 2, art: "theirs" }],
    } as unknown as Snapshot;
    const named = { about: { name: mine.name }, prompt: null } as unknown as Decision;
    const worded = { about: null, prompt: `Sacrifice for ${mine.name}.` } as unknown as Decision;
    for (const d of [named, worded])
      expect(sourceOf(b, d)).toMatchObject({ id: "card:9", art: "theirs", seat: 2, known: true });
    // Gone from the stack: no picture, rather than yours.
    expect(sourceOf({ ...b, stack: [] }, named)).toBeNull();
    // Your own second copy, asked about its kicker in your hand, is yours.
    expect(sourceOf(b, { ...worded, kind: "chooseOptionalCosts" })?.id).toBe("card:1");
  });

  it("shows the card the game gives by its id, not the first of its name", () => {
    const b = board(["card:1", "card:2"], { "card:1": "Sinew Sliver", "card:2": "Sinew Sliver" });
    const d = { about: { name: "Sinew Sliver", card: "card:2" } } as unknown as Decision;
    expect(sourceOf(b, d)?.id).toBe("card:2");
  });
});

// The dial's words, as the owner approved them.
describe("the dial's words", () => {
  const ask = (kind: string, number: object, extra: Partial<Decision> = {}): Decision =>
    ({
      kind,
      prompt: null,
      about: { name: "Fireball", kind: "spell", from: "hand", copy: null, copies: null },
      arrange: {
        number: {
          values: [0, 1, 2],
          canMake: null,
          keyword: null,
          each: null,
          says: null,
          ...number,
        },
      },
      ...extra,
    }) as unknown as Decision;

  it("X: the card's sentence, what can be made, and a button that casts", () => {
    const words = dialWords(
      ask("announceRequirements", { canMake: 5, says: "Fireball deals X damage." }),
      "Fireball",
      null,
    );
    expect(words.title).toBe("Choose X");
    // The card's words alone; the mana under the dial.
    expect(words.says).toBe("Fireball deals X damage.");
    expect(words.have).toBe("You have 5 mana");
    expect(words.button(3)).toBe("Cast Fireball with X = 3");
  });

  it("the starting bid says what it counts, never X or Cast", () => {
    const says = "Each player may bid life. You start the bidding with a bid of any number.";
    const words = dialWords(
      ask("announceRequirements", { says, counts: "bid" }),
      "Pain's Reward",
      null,
    );
    expect(words.title).toBe("Your starting bid");
    expect(words.says).toBe(says);
    expect(words.button(0)).toBe("Bid 0 life");
    expect(words.button(3)).toBe("Bid 3 life");
    // Without the worker's "counts", an X stays an X.
    expect(dialWords(ask("announceRequirements", { says }), "Pain's Reward", null).title).toBe(
      "Choose X",
    );
  });

  it("an extra cost says what it counts, never X", () => {
    const says =
      "As an additional cost to cast this spell, you may pay {1}{G} any number of times.";
    const words = dialWords(
      ask("announceRequirements", { says, counts: "extra" }),
      "Taste of Paradise",
      null,
    );
    expect(words.title).toBe("Pay the extra cost how many times?");
    expect(words.says).toBe(says);
    expect(words.button(0)).toBe("Cast Taste of Paradise");
    expect(words.button(1)).toBe("Pay it once");
    expect(words.button(2)).toBe("Pay it twice");
    expect(words.button(4)).toBe("Pay it 4 times");
  });

  it("multikicker: how many times, what each time costs", () => {
    const words = dialWords(
      ask("chooseNumberForKeywordCost", { keyword: "Multikicker", each: "{2}", canMake: 5 }),
      "Everflowing Chalice",
      null,
    );
    expect(words.title).toBe("Kick it how many times?");
    expect(words.says).toBe("Each time costs {2} more. You can make 5 mana.");
    expect(words.button(0)).toBe("Cast it unkicked");
    expect(words.button(1)).toBe("Kick it once");
    expect(words.button(2)).toBe("Kick it twice");
  });

  it("energy: how much there is", () => {
    const words = dialWords(
      ask(
        "chooseNumber",
        { says: "Harnessed Lightning deals that much damage to that creature." },
        { prompt: "amount of energy to pay" },
      ),
      "Harnessed Lightning",
      3,
    );
    expect(words.title).toBe("Pay how much energy?");
    expect(words.says).toBe(
      "Harnessed Lightning deals that much damage to that creature. You have 3 energy.",
    );
    expect(words.button(2)).toBe("Pay 2 energy");
  });
});

describe("choosing several targets", () => {
  const asked = (chosen: string[], more: number, enough = true) =>
    ({
      kind: "chooseTargetsFor",
      options: [],
      arrange: { targets: { chosen, enough, more, cancel: "target:cancel" } },
    }) as unknown as Decision;
  const table = {
    ...board(["card:7"], { "card:7": "Hill Giant" }),
    players: [
      { seat: 1, name: "Pat" },
      { seat: 2, name: "RudeLeft" },
    ],
  } as unknown as Snapshot;

  it("titles the question by how many more may be chosen", () => {
    expect(targetsTitle(asked([], 3, false), "Choose a target")).toBe("Choose a target");
    expect(targetsTitle(asked(["player:2"], 2), "Choose a target")).toBe(
      "Choose up to 2 more targets",
    );
    expect(targetsTitle(asked(["player:2", "card:7"], 1), "Choose a target")).toBe(
      "Choose up to one more target",
    );
  });

  it("a card that needs exactly 2 never says up to", () => {
    const exactly = asked(["card:7"], 1, false);
    Object.assign(exactly.arrange!.targets!, { least: 2, most: 2 });
    expect(targetsTitle(exactly, "Choose a target")).toBe("Choose one more target");
    const upTo = asked(["card:7"], 1);
    Object.assign(upTo.arrange!.targets!, { least: 0, most: 2 });
    expect(targetsTitle(upTo, "Choose a target")).toBe("Choose up to one more target");
  });

  it("the count reached, the title says it is ready", () => {
    expect(targetsTitle(asked(["player:2", "card:7"], 0), "Choose a target")).toBe(
      "2 targets chosen",
    );
    expect(targetsTitle(asked(["card:7"], 0), "Choose a target")).toBe("One target chosen");
    // Not enough yet (a part still owed): the question's own heading.
    expect(targetsTitle(asked(["card:7"], 0, false), "Choose a target")).toBe("Choose a target");
  });

  it("names what is chosen, players and cards, in the order chosen", () => {
    // One per line, each with whose it is when the board says.
    expect(chosenTargets(asked(["player:2", "card:7"], 1), table)).toEqual([
      "RudeLeft",
      "Hill Giant",
    ]);
    expect(chosenTargets(asked([], 3, false), table)).toEqual([]);
  });
});
