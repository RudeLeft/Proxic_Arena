// @vitest-environment jsdom

// Dice, rolls and the Un-set choices.

import { act, fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Snapshot, SnapshotCard, SnapshotRoll } from "../../match/board";
import type { Decision, DiceLayout } from "../../match/decision";
import { cubeTurn } from "./Die3D";
import { PASS_ANSWER, yesNo } from "./triggers";
import { WindowFacts } from "./GameWindow";
import {
  CrankWindow,
  DiceWindow,
  DungeonWindow,
  nextRooms,
  RoomWindow,
  ModesWindow,
  modesTitle,
  dungeonDepth,
  dungeonWords,
  ROLL_LINGER_MS,
  RollsOverlay,
  SectorWindow,
  SprocketWindow,
  binaryTitle,
  diceWords,
  rollWords,
} from "./DiceWindows";
import { Die3D } from "./Die3D";
import type { Geometry } from "../board/layoutTypes";
import type { Question } from "../board/interaction";

const geometry = {
  play: { x: 0, y: 0, w: 1600, h: 1000 },
  inset: 12,
  height: 1080,
} as unknown as Geometry;
const anchor = { x: 1200, y: 300, w: 120, h: 168, scale: 1, rotation: 0, z: 0 };

function card(over: Partial<SnapshotCard>): SnapshotCard {
  return {
    id: "card:1",
    art: null,
    seat: 1,
    name: "Savannah Lions",
    kind: "creature",
    types: "Creature — Cat",
    sector: null,
    sprocket: null,
    ...over,
  } as SnapshotCard;
}

function board(over: Partial<Snapshot> = {}): Snapshot {
  return {
    seat: 1,
    battlefield: [],
    hand: [],
    graveyard: [],
    exile: [],
    stack: [],
    casting: [],
    players: [],
    ...over,
  } as unknown as Snapshot;
}

function decision(over: Record<string, unknown>): Decision {
  return {
    decisionId: 7,
    kind: "chooseDiceToReroll",
    prompt: "",
    mandatory: false,
    options: [],
    about: null,
    arrange: null,
    ...over,
  } as unknown as Decision;
}

const dice = (over: Partial<DiceLayout>): DiceLayout => ({
  how: "reroll",
  sides: 6,
  rolls: [4],
  by: [],
  price: null,
  power: null,
  toughness: null,
  ...over,
});

function common(d: Decision, b: Snapshot, onAnswer = vi.fn()) {
  return {
    decision: d,
    question: { listed: d.options, onBoard: new Map() } as unknown as Question,
    board: b,
    geometry,
    anchor,
    busy: false,
    notice: null,
    heading: "",
    passWord: "Pass",
    artUrl: (a: string) => a,
    onAnswer,
  };
}

describe("2-way choices", () => {
  // The owner's choice: the question the buttons answer, naming what is called.
  it("only a coin call is 'Heads or tails?'", () => {
    const binary = (b: string | null) => decision({ kind: "chooseBinary", arrange: { binary: b } });
    expect(binaryTitle(binary("HeadsOrTails"))).toBe("Heads or tails?");
    expect(binaryTitle(binary("IncreaseOrDecrease"))).toBe("Raise or lower the roll?");
    expect(binaryTitle(binary("OddsOrEvens"))).toBe("Odd or even?");
    expect(binaryTitle(binary("PlayOrDraw"))).toBe("Play first or draw first?");
    expect(binaryTitle(binary(null))).toBeNull();
  });
});

describe("the roll windows", () => {
  it("say what passing means, name the card letting you change it and its price", () => {
    const reroll = decision({
      prompt: "You rolled 4. Choose dice to reroll, or pass.",
      arrange: {
        dice: dice({ by: [{ id: "card:9", name: "Monitor Monitor" }], price: "{1}" }),
      },
    });
    expect(diceWords(reroll)).toMatchObject({
      title: "Reroll the 4 for {1}?",
      says: "Monitor Monitor lets you reroll for {1}.",
      pass: "Keep the 4",
      main: "Reroll for {1}",
    });
    const nudge = decision({
      kind: "chooseRollToModify",
      arrange: {
        dice: dice({ how: "nudge", rolls: [6], by: [{ id: "c", name: "Xenosquirrels" }] }),
      },
    });
    expect(diceWords(nudge)).toMatchObject({ title: "Change the 6 by one?", pass: "Keep the 6" });
    expect(rollWords([1, 4, 6])).toBe("1, 4 and 6");
  });

  it("draws each roll as a 3D die to click; the pass keeps it; ignoring has no pass", () => {
    const onAnswer = vi.fn();
    const d = decision({
      kind: "chooseRollToIgnore",
      mandatory: true,
      options: [
        { actionId: "chooseRollToIgnore:0", label: "Roll: 4" },
        { actionId: "chooseRollToIgnore:1", label: "Roll: 5" },
      ] as Decision["options"],
      arrange: { dice: dice({ how: "ignore", rolls: [4, 5] }) },
    });
    const c = render(<DiceWindow {...common(d, board(), onAnswer)} />).container;
    const dies = [...c.querySelectorAll("[data-value]")];
    expect(dies.map((x) => x.getAttribute("data-value"))).toEqual(["4", "5"]);
    expect(c.querySelectorAll(".gs-die-cube .gs-die-face")).toHaveLength(12);
    fireEvent.click(c.querySelectorAll<HTMLButtonElement>(".gs-dice-pick")[1]!);
    expect(onAnswer).toHaveBeenCalledWith("chooseRollToIgnore:1");
    expect([...c.querySelectorAll("button")].some((b) => b.textContent === "Pass")).toBe(false);
  });

  it("the power-or-toughness buttons show the creature's numbers", () => {
    const onAnswer = vi.fn();
    const d = decision({
      kind: "chooseRollSwapValue",
      options: [
        { actionId: "v:0", label: "Power" },
        { actionId: "v:1", label: "Toughness" },
      ] as Decision["options"],
      arrange: {
        dice: dice({ how: "swapValue", rolls: [1], power: 5, toughness: 1 }),
      },
    });
    const c = render(<DiceWindow {...common(d, board(), onAnswer)} />).container;
    const words = [...c.querySelectorAll("button")].map((b) => b.textContent);
    expect(words).toEqual(expect.arrayContaining(["Power (5)", "Toughness (1)", "Don't Swap"]));
    fireEvent.click([...c.querySelectorAll("button")].find((b) => b.textContent === "Don't Swap")!);
    expect(onAnswer).toHaveBeenCalledWith(null);
  });

  it("a d20 is drawn in its own shape with its number", () => {
    const d = decision({
      options: [{ actionId: "chooseDiceToReroll:0", label: "Roll: 17" }] as Decision["options"],
      arrange: { dice: dice({ sides: 20, rolls: [17] }) },
    });
    const c = render(<DiceWindow {...common(d, board())} />).container;
    expect(c.querySelector(".gs-die-poly")!.textContent).toBe("17");
  });
});

describe("the 3D die", () => {
  it("lands on the face rolled, always turning forward with whole extra spins", () => {
    expect(cubeTurn(1, [0, 0], false)).toEqual([0, 0]);
    expect(cubeTurn(5, [0, 0], false)).toEqual([-90, 0]);
    const [x, y] = cubeTurn(3, [720, 360], true);
    expect(x).toBeGreaterThan(720);
    expect(y).toBeGreaterThan(360);
    expect(((x % 360) + 360) % 360).toBe(0);
    expect(((y % 360) + 360) % 360).toBe(270);
  });
});

describe("sectors and sprockets", () => {
  it("each sector says who is in it, and pointing at one lights them", () => {
    const onLight = vi.fn();
    const b = board({
      battlefield: [
        card({ id: "card:1", sector: "Gamma" }),
        card({ id: "card:2", seat: 2, name: "Hill Giant", sector: "Gamma" }),
        card({ id: "card:3", sector: "Alpha" }),
      ],
    });
    const d = decision({
      kind: "chooseSector",
      mandatory: true,
      prompt: "Choose a sector.",
      options: ["Alpha", "Beta", "Gamma"].map((l, i) => ({
        actionId: `chooseSector:${i}`,
        label: l,
      })),
    });
    const c = render(<SectorWindow {...common(d, b)} onLight={onLight} />).container;
    const places = [...c.querySelectorAll(".gs-place")];
    expect(places.map((p) => p.textContent)).toEqual([
      "AlphaYour Savannah Lions",
      "BetaEmpty",
      "GammaYour Savannah Lions, their Hill Giant",
    ]);
    fireEvent.mouseEnter(places[2]!);
    expect(onLight).toHaveBeenLastCalledWith(["card:1", "card:2"]);
  });

  it("repeats grouped, '6 Warrior Tokens', never one name six times", () => {
    const tokens = Array.from({ length: 6 }, (_, i) =>
      card({ id: `card:${10 + i}`, seat: 2, name: "Warrior Token", sector: "Beta" }),
    );
    const b = board({
      battlefield: [
        ...tokens,
        card({ id: "card:1", name: "Grizzly Bears", sector: "Beta" }),
        card({ id: "card:2", name: "Grizzly Bears", sector: "Beta" }),
        card({ id: "card:3", sector: "Beta" }),
      ],
    });
    const d = decision({
      kind: "chooseSector",
      mandatory: true,
      prompt: "Assign Hill Giant to a sector.",
      options: ["Alpha", "Beta", "Gamma"].map((l, i) => ({
        actionId: `chooseSector:${i}`,
        label: l,
      })),
    });
    const c = render(<SectorWindow {...common(d, b)} onLight={() => {}} />).container;
    const beta = c.querySelectorAll(".gs-place")[1]!;
    expect(beta.querySelector("span")!.textContent).toBe(
      "Their 6 Warrior Tokens, your 2 Grizzly Bears, your Savannah Lions",
    );
  });

  it("each sprocket says when it cranks and what is on it", () => {
    const b = board({
      battlefield: [card({ id: "card:5", name: "Boomflinger", kind: "artifact", sprocket: 3 })],
    });
    const d = decision({
      kind: "chooseSprocket",
      mandatory: true,
      prompt: "Assemble Goblin Slingshot onto a sprocket.",
      options: [
        { actionId: "chooseSprocket:0", label: "Sprocket 1, cranks next turn" },
        { actionId: "chooseSprocket:1", label: "Sprocket 2" },
        { actionId: "chooseSprocket:2", label: "Sprocket 3 (1 there)" },
      ] as Decision["options"],
      arrange: { crankNext: 1 },
    });
    const c = render(<SprocketWindow {...common(d, b)} onLight={vi.fn()} />).container;
    expect([...c.querySelectorAll(".gs-place")].map((p) => p.textContent)).toEqual([
      "Sprocket 1Cranks next turn, empty",
      "Sprocket 2Cranks in 2 turns, empty",
      "Sprocket 3Cranks in 3 turns, Boomflinger",
    ]);
  });

  it("cranking shows the Contraption and says Crank / Don't crank", () => {
    const onAnswer = vi.fn();
    const b = board({
      battlefield: [
        card({ id: "card:68", name: "Goblin Slingshot", kind: "artifact", sprocket: 3 }),
      ],
    });
    const d = decision({
      kind: "chooseContraptionsToCrank",
      prompt: "Crank which Contraptions on sprocket 3? (up to 1, or pass)",
      options: [
        { actionId: "card:68", label: "Goblin Slingshot", objectId: "card:68" },
      ] as Decision["options"],
    });
    const c = render(<CrankWindow {...common(d, b, onAnswer)} />).container;
    expect(c.textContent).toContain("Crank Goblin Slingshot?");
    expect(c.querySelector(".gs-win-bigcard")).not.toBeNull();
    fireEvent.click([...c.querySelectorAll("button")].find((x) => x.textContent === "Crank")!);
    expect(onAnswer).toHaveBeenCalledWith("card:68");
  });

  it("every Contraption chosen: they stay, signed, and Done cranks them; a click takes one back", () => {
    const onAnswer = vi.fn();
    const two = ["68", "69"].map((n) =>
      card({ id: `card:${n}`, name: `Contraption ${n}`, kind: "artifact", sprocket: 3 }),
    );
    const d = decision({
      kind: "chooseContraptionsToCrank",
      prompt: "Crank which Contraptions on sprocket 3? (up to 2, or pass)",
      options: [{ actionId: "picks:done", label: "Done", objectId: null }] as Decision["options"],
      picking: {
        word: "CRANK",
        tone: "other",
        picked: two.map((c) => ({ objectId: c.id, actionId: `unpick:${c.id}`, label: c.name })),
        least: 0,
        most: 2,
      },
    });
    const c = render(
      <CrankWindow {...common(d, board({ battlefield: two }), onAnswer)} />,
    ).container;
    expect(c.textContent).not.toContain("Don't Crank");
    expect(c.querySelectorAll(".gs-win-tile-picked")).toHaveLength(2);
    fireEvent.click(c.querySelector(".gs-win-tile-picked")!);
    expect(onAnswer).toHaveBeenLastCalledWith("unpick:card:68");
    fireEvent.click(c.querySelector(".gs-targets-done")!);
    expect(onAnswer).toHaveBeenLastCalledWith("picks:done");
  });
});

describe("a six-sided roll changed past its faces", () => {
  it.each([0, 7, 12])("%i is written, never drawn as the 1 face", (value) => {
    const c = render(<Die3D value={value} sides={6} />).container;
    expect(c.querySelector(".gs-die-poly")?.textContent).toBe(String(value));
  });
});

describe("a roll on the stack", () => {
  const roll = (n: number, source = "card:51"): SnapshotRoll => ({
    n,
    seat: 1,
    source,
    name: "Ebony Fly",
    sides: 6,
    results: [4],
  });
  const at = (id: string) =>
    id === "stack:14" || id === "card:51" ? { x: 1300, y: 200, w: 120, h: 168 } : null;

  it("tumbles beside the card that rolled while it is on the stack, then lingers and goes", () => {
    const stack = [{ id: "stack:14", source: "card:51" }];
    const arrived = new Map([[3, 1000]]);
    const overlay = (now: number, onStack: boolean) => (
      <RollsOverlay
        rolls={[roll(2), roll(3)]}
        stack={onStack ? stack : []}
        since={1}
        arrived={arrived}
        now={now}
        at={at}
      />
    );
    // One overlay, as the game screen keeps it: it saw the die on the stack.
    const view = render(overlay(1500, true));
    const draw = (now: number, onStack: boolean) => {
      view.rerender(overlay(now, onStack));
      return view.container;
    };
    // Only the newest roll for the card (a reroll replaces the die).
    const on = draw(1500, true);
    expect([...on.querySelectorAll("[data-roll]")].map((x) => x.getAttribute("data-roll"))).toEqual(
      ["3"],
    );
    expect(on.querySelector("[data-roll] .gs-die")!.getAttribute("data-value")).toBe("4");
    expect(on.querySelector(".gs-roll-fading")).toBeNull();
    // Resolved: a moment more, fading, then gone. The moment is counted from when it
    // resolved, however long its ability took (Ebony Fly's question).
    vi.useFakeTimers();
    try {
      expect(draw(60_000, false).querySelector(".gs-roll-fading")).not.toBeNull();
      act(() => void vi.advanceTimersByTime(ROLL_LINGER_MS));
      expect(view.container.querySelector("[data-roll]")).not.toBeNull();
      act(() => void vi.advanceTimersByTime(700));
      expect(view.container.querySelector("[data-roll]")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("rolls made before the page opened don't tumble", () => {
    const c = render(
      <RollsOverlay
        rolls={[roll(2)]}
        stack={[{ id: "stack:14", source: "card:51" }]}
        since={2}
        arrived={new Map()}
        now={0}
        at={at}
      />,
    ).container;
    expect(c.querySelector("[data-roll]")).toBeNull();
    act(() => {});
  });
});

describe("dungeons", () => {
  const lostMine = {
    name: "Lost Mine of Phandelver",
    rooms: [
      { name: "Cave Entrance", says: "Scry 1.", next: ["Goblin Lair", "Mine Tunnels"] },
      {
        name: "Goblin Lair",
        says: "Create a 1/1 red Goblin creature token.",
        next: ["Storeroom", "Dark Pool"],
      },
      {
        name: "Mine Tunnels",
        says: "Create a Treasure token.",
        next: ["Dark Pool", "Fungi Cavern"],
      },
      {
        name: "Storeroom",
        says: "Put a +1/+1 counter on target creature.",
        next: ["Temple of Dumathoin"],
      },
      {
        name: "Dark Pool",
        says: "Each opponent loses 1 life and you gain 1 life.",
        next: ["Temple of Dumathoin"],
      },
      {
        name: "Fungi Cavern",
        says: "Target creature gets -4/-0 until your next turn.",
        next: ["Temple of Dumathoin"],
      },
      { name: "Temple of Dumathoin", says: "Draw a card.", next: [] },
    ],
  };

  it("says how many rooms, how deep, and the first and last room's words", () => {
    expect(dungeonDepth(lostMine)).toBe(4);
    expect(dungeonWords(lostMine)).toBe(
      "7 rooms, 4 deep: Cave Entrance (scry 1) to Temple of Dumathoin (draw a card)",
    );
  });

  it("which room is next: a click on a lit room of the map enters it", () => {
    const onAnswer = vi.fn();
    const d = decision({
      kind: "chooseSingleSpellForEffect",
      mandatory: true,
      options: [
        { actionId: "room:0", label: "Goblin Lair: Create a 1/1 red Goblin creature token." },
        { actionId: "room:1", label: "Mine Tunnels: Create a Treasure token." },
      ],
    });
    const rooms = lostMine.rooms.map((r, i) => ({ ...r, here: i === 0 }));
    const b = board({
      players: [{ commandWords: [{ name: lostMine.name, rooms }] }] as never,
      stack: [{ id: "stack:1", name: "Nadaar, Selfless Paladin" }] as never,
    });
    const next = nextRooms(d, b)!;
    const c = render(<RoomWindow {...common(d, b, onAnswer)} next={next} />).container;
    expect(c.textContent).toContain("Venture Into Which Room?");
    const lit = [...c.querySelectorAll("button.gs-chart-room")];
    expect(lit.map((r) => r.textContent)).toEqual(["Goblin Lair", "Mine Tunnels"]);
    fireEvent.click(lit[1]!);
    expect(onAnswer).toHaveBeenCalledWith("room:1");
    // Any other choice of abilities keeps its own window.
    const other = [{ actionId: "x", label: "Draw a card." }];
    expect(nextRooms({ ...d, options: other } as never, b)).toBeNull();
  });

  it("shows each dungeon with its rooms, naming the card asking", () => {
    const onAnswer = vi.fn();
    const d = decision({
      kind: "chooseSingleCardFace",
      mandatory: true,
      prompt: "Which dungeon do you want to venture into?",
      options: [{ actionId: "chooseSingleCardFace:0", label: "Lost Mine of Phandelver" }],
      arrange: { dungeons: [lostMine] },
    });
    const b = board({ stack: [{ id: "stack:1", name: "Nadaar, Selfless Paladin" }] as never });
    const c = render(<DungeonWindow {...common(d, b, onAnswer)} />).container;
    expect(c.textContent).toContain("Nadaar, Selfless Paladin");
    expect(c.querySelector(".gs-place")!.textContent).toContain("7 rooms, 4 deep");
    fireEvent.click(c.querySelector(".gs-place")!);
    expect(onAnswer).toHaveBeenCalledWith("chooseSingleCardFace:0");
  });
});

describe("a yes/no worded as one answer", () => {
  it("a lone 'Pay the cost' and a pass are a yes and a no", () => {
    const pair = yesNo(
      decision({
        kind: "confirmPayment",
        prompt: "Exile Grizzly Bears?",
        options: [{ actionId: "confirm:yes", role: "yes", label: "Pay the cost" }],
      }),
    );
    expect(pair?.yes.actionId).toBe("confirm:yes");
    expect(pair?.no.actionId).toBe(PASS_ANSWER);
    // A mandatory one-answer question is not a yes/no.
    expect(
      yesNo(
        decision({
          kind: "confirmPayment",
          mandatory: true,
          options: [{ actionId: "confirm:yes", role: "yes", label: "Pay the cost" }],
        }),
      ),
    ).toBeNull();
  });

  it("Mages' Contest's bid is a yes/no", () => {
    expect(
      yesNo(
        decision({
          kind: "confirmBidAction",
          options: [
            { actionId: "y", label: "Yes: Mages' Contest: top the bid?", role: "yes" },
            { actionId: "n", label: "No", role: "no" },
          ],
        }),
      ),
    ).not.toBeNull();
  });
});

describe("several modes, ticked then Done", () => {
  const cryptic = (over: Record<string, unknown> = {}) =>
    decision({
      kind: "chooseModeForAbility",
      mandatory: true,
      prompt: "Choose a mode for Cryptic Command.",
      options: [
        { actionId: "mode:0", label: "Counter target spell." },
        { actionId: "mode:1", label: "Return target permanent to its owner's hand." },
        { actionId: "mode:2", label: "Tap all creatures your opponents control." },
        { actionId: "mode:3", label: "Draw a card." },
      ],
      arrange: {
        modes: {
          num: 2,
          min: 2,
          repeat: false,
          budget: null,
          spent: null,
          chosen: [],
          paws: [0, 0, 0, 0],
          escalate: null,
        },
      },
      ...over,
    });

  it("counts, dims what can't be added, and gives the modes in order on Done", () => {
    const onDone = vi.fn();
    const c = render(<ModesFree d={cryptic()} onDone={onDone} />).container;
    const title = () => c.querySelector(".gs-win-title")!.textContent;
    const modes = () => [...c.querySelectorAll<HTMLButtonElement>(".gs-mode")];
    const done = () => c.querySelector<HTMLButtonElement>(".gs-modes-done")!;
    expect(title()).toBe("Choose 2");
    expect(done().disabled).toBe(true);
    fireEvent.click(modes()[3]!);
    fireEvent.click(modes()[1]!);
    expect(title()).toBe("Choose 2 (2 Chosen)");
    // The count is reached: the others dim and can't be added.
    expect(modes()[0]!.disabled).toBe(true);
    // A tick taken back.
    fireEvent.click(modes()[3]!);
    expect(title()).toBe("Choose 2 (1 Chosen)");
    fireEvent.click(modes()[2]!);
    fireEvent.click(done());
    expect(onDone).toHaveBeenCalledWith([
      "Return target permanent to its owner's hand.",
      "Tap all creatures your opponents control.",
    ]);
  });

  it("escalate says what each extra mode costs; a paw-print budget counts paws", () => {
    expect(
      modesTitle(
        {
          num: 3,
          min: 1,
          repeat: false,
          budget: null,
          spent: null,
          chosen: [],
          paws: [],
          escalate: "Discard a card",
        },
        1,
        0,
      ),
    ).toBe("Choose one to 3 (1 chosen)");
    expect(
      modesTitle(
        {
          num: 5,
          min: 0,
          repeat: true,
          budget: 5,
          spent: 0,
          chosen: [],
          paws: [1, 2, 3],
          escalate: null,
        },
        2,
        3,
      ),
    ).toBe("Choose modes: 3 of 5 paw prints used");
    const c = render(
      <ModesFree
        d={cryptic({
          arrange: {
            modes: {
              num: 3,
              min: 1,
              repeat: false,
              budget: null,
              spent: null,
              chosen: [],
              paws: [],
              escalate: "Discard a card",
            },
          },
        })}
        onDone={vi.fn()}
      />,
    ).container;
    expect(c.textContent).toContain("Each mode after the first costs: Discard a card");
  });
});

/** The modes window with the shared test props. */
function ModesFree({ d, onDone }: { d: Decision; onDone: (labels: string[]) => void }) {
  return <ModesWindow {...common(d, board())} onDone={onDone} />;
}

describe("every window shows a refusal and who it answers for", () => {
  const ignore = decision({
    kind: "chooseRollToIgnore",
    mandatory: true,
    options: [
      { actionId: "i:0", label: "Roll: 4" },
      { actionId: "i:1", label: "Roll: 5" },
    ],
    arrange: { dice: dice({ how: "ignore", rolls: [4, 5] }) },
  });

  it("in a window that has no words of its own for either", () => {
    const c = render(
      <WindowFacts.Provider
        value={{
          notice: "The game moved on before that arrived.",
          playing: "Playing for Bob",
          vote: "You choose how Bob votes.",
        }}
      >
        <DiceWindow {...common(ignore, board())} />
      </WindowFacts.Provider>,
    ).container;
    expect(c.querySelector(".gs-win-notice")!.textContent).toContain("The game moved on");
    expect(c.querySelector(".gs-win-acting")!.textContent).toBe("You choose how Bob votes.");
    const playing = c.querySelector(".gs-win-playing")!;
    expect(playing.textContent).toBe("Playing for Bob");
    const title = c.querySelector(".gs-win-title")!;
    expect(playing.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("nothing when there is nothing to say", () => {
    const c = render(<DiceWindow {...common(ignore, board())} />).container;
    expect(c.querySelector(".gs-win-notice")).toBeNull();
    expect(c.querySelector(".gs-win-acting")).toBeNull();
  });
});
