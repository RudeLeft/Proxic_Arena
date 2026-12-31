// @vitest-environment jsdom

// The owner's choice: label titles as questions or commands, the
// game's own question as the title of the vague
// windows, a yes-or-no in our words with buttons that say what happens, the
// missed moves in the play log (the page half; the
// worker half is RefusalWordsTest).

import { geometry as tableSizes } from "../board/geometry";
import { fireEvent, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Snapshot } from "../../match/board";
import type { Decision } from "../../match/decision";
import type { PlayLogLine } from "../../match/playLog";
import { askedTitle, headingFor, headingOf, hintFor, promptOf } from "../../match/questionWords";
import { clearLog, recentLines } from "../../report/reportLog";
import { PlayLogView, awayWords } from "./GameChat";
import type { Box } from "../board/layoutTypes";
import { NO_LABEL, forgetLogged, labelOf } from "./noLabel";
import { ConfirmWindow } from "./TriggerWindows";
import { HiddenZoneTray } from "./CardTrays";
import { cardMarks } from "../sigils/marks";
import type { SnapshotCard } from "../../match/board";

const geometry = {
  ...tableSizes({ width: 1920, height: 1080 }),
  play: { x: 0, y: 0, w: 1600, h: 1000 },
  inset: 12,
  height: 1080,
  cardW: 100,
  cardH: 140,
};

const box = (x: number, y: number, w = 100, h = 140): Box => ({
  x,
  y,
  w,
  h,
  scale: 1,
  rotation: 0,
  z: 0,
});

function board(): Snapshot {
  return {
    seat: 1,
    battlefield: [],
    hand: [],
    graveyard: [],
    exile: [],
    otherHands: [],
    stack: [],
    casting: [],
    players: [{ seat: 1, name: "Pat" }],
  } as unknown as Snapshot;
}

function decision(over: Record<string, unknown>): Decision {
  return {
    decisionId: 7,
    kind: "confirmAction",
    prompt: null,
    mandatory: true,
    options: [],
    about: null,
    arrange: null,
    ...over,
  } as unknown as Decision;
}

describe("the word leftovers (S5)", () => {
  it("no hint talks about the line above (N-1)", () => {
    for (const kind of [
      "chooseSingleEntityForEffect",
      "chooseEntitiesForEffect",
      "arrangeForScry",
      "arrangeForSurveil",
      "willPutCardOnTop",
      "chooseCardsForCost",
    ]) {
      expect(hintFor(kind, 2)).not.toMatch(/line above/i);
    }
    expect(hintFor("chooseSingleEntityForEffect", 2)).toBe("Only these can be chosen.");
    expect(hintFor("chooseEntitiesForEffect", 2)).toBe("Choose them one at a time.");
    expect(hintFor("arrangeForScry", 2)).toBe("Only you can see these cards.");
    expect(hintFor("chooseCardsForCost", 2)).toBe("Choose the cards to pay with.");
  });

  it("the attack hint is the act button's words (F-WIN-24)", () => {
    expect(hintFor("declareAttackers", 2)).toBe("Choose attackers, then what they attack.");
  });

  it("an option with no words: 'This choice', written once and logged once (F-WIN-22)", () => {
    clearLog();
    forgetLogged();
    expect(labelOf({ actionId: "choose:7", label: null }, "chooseNumber")).toBe(NO_LABEL);
    expect(labelOf({ actionId: "choose:7", label: null }, "chooseNumber")).toBe(NO_LABEL);
    expect(labelOf({ actionId: "choose:8", label: "Island" }, "chooseNumber")).toBe("Island");
    const logged = recentLines().filter((l) => l.kind === "no-label");
    expect(logged).toHaveLength(1);
    expect(logged[0]!.text).toBe('chooseNumber: choose:7 shown as "This choice"');
  });
});

describe("label titles are questions or commands (S6)", () => {
  it("as the owner chose them", () => {
    expect(headingFor("chooseBinary")).toBe("Heads or tails?");
    expect(headingFor("chooseStartingPlayer")).toBe("Play first or draw first?");
    expect(headingFor("mulliganKeepHand")).toBe("Keep this hand?");
    expect(headingFor("divideAsYouChoose")).toBe("Divide it between them");
    expect(headingFor("arrangeForScry")).toBe("Scry: top or bottom?");
    expect(headingFor("arrangeForSurveil")).toBe("Surveil: top or graveyard?");
    expect(headingFor("willPutCardOnTop")).toBe("Top or bottom of your library?");
    expect(headingFor("CostBlight")).toBe("Choose what to blight");
    expect(headingFor("CostForage")).toBe("Choose how to forage");
    expect(headingFor("CostCollectEvidence")).toBe("Choose cards to collect as evidence");
  });
});

describe("the vague titles get the game's own question (S7, F-WIN-06)", () => {
  it("'Choose one' and 'Choose from these' become the prompt, said once", () => {
    const one = decision({
      kind: "chooseSingleEntityForEffect",
      prompt: "Choose a creature to sacrifice.",
    });
    expect(headingOf(one)).toBe("Choose a creature to sacrifice");
    expect(promptOf(one)).toBeNull();
    const several = decision({
      kind: "chooseEntitiesForEffect",
      prompt: "Choose up to 2 cards to put into your hand. The rest go to the bottom.",
    });
    expect(headingOf(several)).toBe("Choose up to 2 cards to put into your hand");
    expect(promptOf(several)).toBe("The rest go to the bottom.");
  });

  it("'Confirm' becomes the question; a kind with no prompt keeps its label", () => {
    expect(headingOf(decision({ kind: "confirmAction", prompt: "Draw 2 cards?" }))).toBe(
      "Draw 2 cards?",
    );
    expect(headingOf(decision({ kind: "confirmAction", prompt: null }))).toBeNull();
    expect(headingFor("confirmAction")).toBe("Confirm");
    // Not one of the vague kinds: unchanged.
    expect(askedTitle(decision({ kind: "chooseNumber", prompt: "Choose a number." }))).toBeNull();
    // Too long for a title: the label stays, the prompt is its line.
    const long = `Choose ${"a very long engine sentence ".repeat(4)}.`;
    expect(askedTitle(decision({ kind: "chooseSingleEntityForEffect", prompt: long }))).toBeNull();
  });

  it("a card's name with a dot in it stays whole", () => {
    const asked = (prompt: string) => headingOf(decision({ kind: "confirmAction", prompt }));
    expect(asked("Sacrifice Mr. Orfeo, the Boulder?")).toBe("Sacrifice Mr. Orfeo, the Boulder?");
    expect(asked("Sacrifice Dr. Julius Jumblemorph? You gain 1 life.")).toBe(
      "Sacrifice Dr. Julius Jumblemorph?",
    );
  });
});

describe("the few-cards tray asks the game's question (S7, F-WIN-06)", () => {
  const cards = ["Grizzly Bears", "Shock", "Island"].map(
    (name, i) =>
      ({
        id: `card:${i + 1}`,
        art: null,
        seat: 1,
        name,
        kind: "spell",
        types: "Sorcery",
        keywords: [],
        tapped: false,
        sick: false,
      }) as unknown as SnapshotCard,
  );
  const dig = (prompt: string | null) =>
    render(
      <HiddenZoneTray
        decision={decision({
          kind: "chooseSingleEntityForEffect",
          prompt,
          mandatory: false,
          options: cards.map((c) => ({
            actionId: `pick:${c.id}`,
            label: c.name,
            objectId: c.id,
            payable: true,
            cost: null,
          })),
          arrange: { zone: "library" },
          looking: cards,
        })}
        board={board()}
        geometry={geometry}
        busy={false}
        artUrl={(a) => a}
        onAnswer={vi.fn()}
        onPlan={vi.fn()}
      />,
    ).container;

  it("the question is the title, said once; the rest is the line", () => {
    const c = dig("Choose a card to put into your hand. The rest go to the bottom.");
    expect(c.querySelector(".gs-win-title")!.textContent).toBe(
      "Choose a Card to Put Into Your Hand",
    );
    expect(c.textContent).toContain("The rest go to the bottom.");
    expect(c.textContent.split("Choose a Card to Put Into Your Hand").length - 1).toBe(1);
  });

  it("no question: the kind's own label stays", () => {
    const c = dig(null);
    expect(c.querySelector(".gs-win-title")!.textContent).toBe("Choose from These");
  });
});

describe("a yes-or-no in our words (S7, F-WIN-03, F-WIN-04)", () => {
  const ask = (over: Record<string, unknown>, table: Partial<Snapshot> = {}) => {
    const onAnswer = vi.fn();
    const c = render(
      <ConfirmWindow
        decision={decision(over)}
        board={{ ...board(), ...table }}
        anchor={box(400, 500)}
        geometry={geometry}
        busy={false}
        artUrl={(a) => a}
        onAnswer={onAnswer}
        onEach={vi.fn()}
        onYesToAll={vi.fn()}
        onSkipAll={vi.fn()}
      />,
    ).container;
    return { c, onAnswer };
  };
  const buttons = (c: Element) =>
    [...c.querySelectorAll(".gs-win-buttons > button")].map((b) => b.textContent);

  it("the title is the worker's question; the buttons say what happens; the roles answer", () => {
    const { c, onAnswer } = ask({
      prompt: "Draw 2 cards?",
      options: [
        { actionId: "confirm:yes", role: "yes", label: "Draw 2 cards" },
        { actionId: "confirm:no", role: "no", label: "Don't draw" },
      ],
    });
    expect(c.querySelector(".gs-win-title")!.textContent).toBe("Draw 2 Cards?");
    expect(buttons(c)).toEqual(["Don't Draw", "Draw 2 Cards"]);
    // Said once: the title, never again as a line under it.
    expect(c.textContent.split("Draw 2 Cards?").length - 1).toBe(1);
    fireEvent.click([...c.querySelectorAll("button")].find((b) => b.textContent === "Don't Draw")!);
    expect(onAnswer).toHaveBeenCalledWith("confirm:no");
  });

  it("a card asked about in your graveyard (Dredge) shows its picture", () => {
    const imp = { id: "card:4", name: "Stinkweed Imp", art: "the-imp.webp", kind: "creature" };
    const { c } = ask(
      {
        prompt: "Dredge Stinkweed Imp?",
        about: { name: "Stinkweed Imp", kind: "card", effect: "Mill 5 cards." },
        options: [
          { actionId: "confirm:yes", role: "yes", label: "Dredge" },
          { actionId: "confirm:no", role: "no", label: "Draw a card" },
        ],
      },
      { graveyard: [imp as unknown as SnapshotCard] },
    );
    expect(c.querySelector(".gs-win-picture")!.innerHTML).toContain("the-imp.webp");
  });

  it("never builds the title from the yes button's words", () => {
    const { c } = ask({
      prompt: "Use this triggered ability?",
      options: [
        {
          actionId: "confirm:yes",
          role: "yes",
          label: "Yes, use Grizzly Bears's triggered ability",
        },
        { actionId: "confirm:no", role: "no", label: "No" },
      ],
    });
    expect(c.querySelector(".gs-win-title")!.textContent).toBe("Use This Triggered Ability?");
  });

  it("a question with no words of its own: plain Yes and No", () => {
    const { c } = ask({
      prompt: "Apply the effect of Clone?",
      options: [
        { actionId: "confirm:yes", role: "yes", label: "Yes" },
        { actionId: "confirm:no", role: "no", label: "No" },
      ],
    });
    expect(buttons(c)).toEqual(["No", "Yes"]);
  });
});

describe("missed moves in the play log (S7)", () => {
  let n = 0;
  const line = (words: string, kind = "play"): PlayLogLine => ({
    n: ++n,
    rev: n,
    turn: 4,
    active: 2,
    step: "Main 1",
    kind,
    parts: [{ player: 2 }, ` ${words}`],
  });
  beforeEach(() => {
    n = 0;
  });

  it("the count in words, the battlefield up to date (F-WIN-09, F-WIN-20)", () => {
    expect(awayWords(1)).toBe("You missed one move. The battlefield is up to date.");
    expect(awayWords(3)).toBe("You missed 3 moves. The battlefield is up to date.");
    expect(awayWords(21)).toBe("You missed 21 moves. The battlefield is up to date.");
  });

  it("the mark sits above the first missed line, older lines above it", () => {
    const lines = [line("said hello."), line("played Forest."), line("cast Shock.")];
    const c = render(
      <PlayLogView
        lines={lines}
        nameOf={(seat) => (seat === 2 ? "Bob" : "Pat")}
        mySeat={1}
        onInspect={() => false}
        away={{ from: 2, count: 2 }}
      />,
    ).container;
    const mark = c.querySelector(".gs-log-away")!;
    expect(mark).not.toBeNull();
    expect(mark.textContent).toBe(
      "While you were awayYou missed 2 moves. The battlefield is up to date.",
    );
    const entries = [...c.querySelectorAll(".gs-log-ent")];
    const after = entries.filter(
      (e) => (mark.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
    );
    expect(after.map((e) => e.textContent)).toEqual(["Bob played Forest.", "Bob cast Shock."]);
    expect(entries[0]!.textContent).toBe("Bob said hello.");
  });

  it("no mark when nothing was missed", () => {
    const c = render(
      <PlayLogView
        lines={[line("played Forest.")]}
        nameOf={() => "Bob"}
        mySeat={1}
        onInspect={() => false}
      />,
    ).container;
    expect(c.querySelector(".gs-log-away")).toBeNull();
  });
});

describe("the sigil notes' words", () => {
  const note = (keyword: string) => cardMarks({ keywords: [keyword] })[0]!;

  it("a protection from a card type reads in the plural", () => {
    expect(note("Protection from creature").words).toBe("Protection from creatures");
    expect(note("Protection from artifact").words).toBe("Protection from artifacts");
    expect(note("Protection from red").words).toBe("Protection from red");
  });

  it("hexproof from a quality says what it stops", () => {
    expect(note("Hexproof from black").meaning).toBe(
      "Your opponents can't target it with black spells or with abilities from black sources.",
    );
    expect(note("Hexproof from artifacts").meaning).toBe(
      "Your opponents can't target it with artifact spells or with abilities from artifacts.",
    );
    expect(note("Hexproof").meaning).toBe(
      "Can't be the target of spells or abilities your opponents control.",
    );
  });
});
