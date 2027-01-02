// @vitest-environment jsdom

// Cards that are in no deck, known by their names: a short list to cast from, a name pointed at in
// the naming window, the card named for a Pithing Needle, and the small plaque in a question.

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Snapshot } from "../../match/board";
import { cancelWords } from "../../match/cancelWords";
import type { DecisionAbout } from "../../match/decision";
import { asDecision } from "../../match/readDecision";
import { NamedCardsWindow } from "./NamedCardsWindow";
import { POINT_MS, PointedCard, pointedPlace } from "./PointedCard";
import type { Common } from "./questionParts";
import { NamedCard, Picture } from "./windowParts";

const picture = (name: string) => `/api/card-pictures/named?name=${encodeURIComponent(name)}`;

const shortList = (does?: string) =>
  asDecision({
    decisionId: 1,
    actedForSeat: 1,
    stateVersion: 1,
    kind: "chooseCardName",
    mandatory: true,
    prompt: "Choose a card name",
    options: [
      { actionId: "value:Thoughtseize", label: "Thoughtseize" },
      { actionId: "value:Lightning Bolt", label: "Lightning Bolt" },
    ],
    about: { name: "The Duke of Midrange", kind: "trigger" },
    arrange: {
      named: {
        cards: [
          { name: "Thoughtseize", types: "Sorcery", text: "You lose 2 life." },
          { name: "Lightning Bolt", types: "Instant", text: "3 damage to any target." },
        ],
        does,
      },
    },
  })!;

const board = {
  seat: 1,
  players: [],
  battlefield: [],
  hand: [],
  otherHands: [],
  graveyard: [],
  exile: [],
  stack: [],
  looking: [],
  command: [],
} as unknown as Snapshot;

const geometry = {
  play: { x: 0, y: 0, w: 1600, h: 1000 },
  halves: { viewer: { x: 0, y: 500, w: 1600, h: 500 } },
  lineH: 140,
  handTop: 900,
  inset: 12,
  height: 1080,
} as never;

describe("a short list of cards to cast", () => {
  const open = (does: string | undefined, onAnswer = vi.fn()) => {
    const props = {
      decision: shortList(does),
      board,
      geometry,
      anchor: null,
      busy: false,
      onAnswer,
    };
    return { ...render(<NamedCardsWindow {...(props as unknown as Common)} />), onAnswer };
  };
  it("shows each card's picture and says what a click does; 1 click answers", () => {
    const { container, onAnswer } = open("cast");
    expect(screen.getByText("Choose a Card to Cast")).toBeTruthy();
    expect(screen.getByText("You cast a copy of it for free.")).toBeTruthy();
    const cards = [...container.querySelectorAll<HTMLButtonElement>(".gs-win-tile")];
    expect(cards.map((c) => c.querySelector("img")!.getAttribute("src"))).toEqual([
      picture("Thoughtseize"),
      picture("Lightning Bolt"),
    ]);
    fireEvent.click(cards[1]!);
    expect(onAnswer).toHaveBeenCalledWith("value:Lightning Bolt");
  });
  it.each([
    ["mayPay", "You may cast a copy of it. You still pay its cost."],
    ["hand", "It goes to your hand."],
  ])("%s", (does, says) => {
    open(does);
    expect(screen.getByText(says)).toBeTruthy();
  });
  it("says no more than it knows", () => {
    open(undefined);
    expect(screen.getByText("Choose a Card")).toBeTruthy();
    expect(screen.queryByText(/copy|hand|battlefield/)).toBeNull();
  });
});

it("a card Arena has no picture of is a plaque with its words", () => {
  const { container } = render(<NamedCard name="Jace" types="Planeswalker" text="Draw a card." />);
  fireEvent.error(container.querySelector("img")!);
  expect(container.textContent).toBe("JaceDraw a card.Planeswalker");
});

describe("pointing", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.matches(".bf-card")) return new DOMRect(900, 400, 98, 137);
      if (this.matches(".gs-win, .gs-win *")) return new DOMRect(600, 200, 420, 500);
      return new DOMRect(0, 0, 1920, 1080);
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("a name in the list shows its card beside the window at once, and goes with the pointer", () => {
    const { container } = render(
      <div>
        <div className="gs-win">
          <button data-card-name="Hangarback Walker">Hangarback Walker</button>
        </div>
        <p />
        <PointedCard board={board} artUrl={(a) => a} />
      </div>,
    );
    fireEvent.pointerOver(container.querySelector("button")!);
    const shown = container.querySelector<HTMLElement>(".gs-pointed-card")!;
    expect(shown.querySelector("img")!.getAttribute("src")).toBe(picture("Hangarback Walker"));
    expect(parseFloat(shown.style.left)).toBeGreaterThan(1020);
    fireEvent.pointerOver(container.querySelector("p")!);
    expect(container.querySelector(".gs-pointed-card")).toBeNull();
  });

  const needle = (states: object) => {
    const card = { id: "card:4", seat: 1, name: "Pithing Needle", types: "Artifact", known: true };
    const { container } = render(
      <div>
        <button className="bf-card" data-object-id="card:4" />
        <PointedCard
          board={{ ...board, battlefield: [{ ...card, states }] } as unknown as Snapshot}
          artUrl={(a) => a}
        />
      </div>,
    );
    fireEvent.pointerOver(container.querySelector(".bf-card")!);
    act(() => void vi.advanceTimersByTime(POINT_MS));
    return container.querySelector<HTMLElement>(".gs-pointed-card")!;
  };
  it("a Needle shows the named card beside it, under the word Named", () => {
    const named = needle({ chosenNames: ["Hangarback Walker"] }).querySelector(
      ".gs-pointed-named",
    )!;
    expect(named.textContent).toBe("Named");
    expect(named.querySelector("img")!.getAttribute("src")).toBe(picture("Hangarback Walker"));
  });
  it("a chosen type is a line, with no card beside it", () => {
    const shown = needle({ chosenType: "Angel" });
    expect(shown.querySelector(".gs-pointed-line")!.textContent).toBe("Chosen: Angel");
    expect(shown.querySelector(".gs-pointed-named")).toBeNull();
  });
});

it("the named card and the line stay on the screen, clear of the card pointed at", () => {
  const layer = { w: 1920, h: 1080 };
  for (let x = 20; x <= 1800; x += 89) {
    const card = { x, y: 940, w: 98, h: 137 };
    const at = pointedPlace(card, layer, [], { named: 1, line: true })!;
    const named = at.w * 0.65 + 16;
    const from = at.far === "right" ? at.x - named : at.x;
    const to = at.far === "right" ? at.x + at.w : at.x + at.w + named;
    expect(from).toBeGreaterThanOrEqual(0);
    expect(to).toBeLessThanOrEqual(layer.w);
    expect(to <= card.x || from >= card.x + card.w, `card at ${x}`).toBe(true);
    expect(at.y + at.h + 30).toBeLessThanOrEqual(layer.h);
  }
});

it("backing out of a copy made to be cast says it is not cast, never where it goes", () => {
  const words = cancelWords({
    name: "Lightning Bolt",
    kind: "spell",
    from: "none",
  } as DecisionAbout);
  expect(words.act).toEqual({ word: "Cancel", sub: "Don't cast it (Esc)" });
  expect(words.sub).not.toMatch(/back|none/);
});

it("a trigger with no picture is a small plaque with its name in a question", () => {
  const { container } = render(<Picture card={null} name="Undercity" artUrl={(a) => a} />);
  expect(container.querySelector(".bf-plaque-small")!.textContent).toContain("Undercity");
  expect(container.querySelector("img")).toBeNull();
});
