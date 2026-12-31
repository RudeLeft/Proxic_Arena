// @vitest-environment jsdom

// The owner's choice: given abilities, the size on the card, counters as
// words, a battle's defense.
//
// - where a given keyword came from, in its note: "From Rancor, while
//   attached." "From Goblin King." -- or "Given by an effect." when
//   the game named no card (never a guess).
// - a given sigil wears the plain "+" corner; a printed one does not;
//   a keyword counter's keyword wears the counter dot instead.
// - pointing at a given sigil lights the card that gives it: the
//   attachment's tab (Rancor), else the card itself (Goblin King);
//   leaving puts it out. Nothing is lit for "given by an effect".
// - pointing at a tab lights everything it gives: the host's sigils
//   and number that name it.
// - the size: only the size it has now, uncoloured; damage shows as
//   the toughness taken down, in orange ("7/5" on a 7/7 with 2
//   damage), gone when the damage is.
// - a rare counter kind: a plain counter picture (not its word).
// - a keyword counter shows once: on its keyword's sigil, not as a
//   badge too.
// - a battle's defense is its bottom bar's number, not a badge.
// - `givenBy` as the page reads it: ids only of cards, nothing else.

import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board } from "./Board";
import { type BoardCard } from "./boardTypes";
import { CardBadges } from "../card/CardBadges";
import { cardMarks, givenLine, keywordCounter } from "../sigils/marks";
import { asGivenBy } from "../../match/readCards";
import { sizeOf } from "../motion/sizeTicks";
import { wordsOf } from "../../testing/test-screen";

const size = { width: 1920, height: 1080 };
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(size.width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(size.height);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.querySelectorAll(".gs-popouts").forEach((h) => h.remove());
  document.body.innerHTML = "";
});

let next = 100;
function permanent(over: Partial<BoardCard>): BoardCard {
  return {
    id: `card:${next++}`,
    seat: 1,
    name: "Grizzly Bears",
    kind: "creature",
    types: "Creature — Bear",
    tapped: false,
    attacking: false,
    blocking: false,
    sick: false,
    faceDown: false,
    known: true,
    power: 2,
    toughness: 2,
    keywords: [],
    counters: [],
    attachedTo: null,
    art: null,
    ...over,
  };
}
const draw = (battlefield: BoardCard[]) =>
  render(<Board battlefield={battlefield} hand={[]} viewerSeat={1} artUrl={(a) => a} />, {
    container: document.body.appendChild(document.createElement("div")),
  }).container;
const cardOf = (c: HTMLElement, id: string) =>
  c.querySelector<HTMLElement>(`button.bf-card[data-object-id="${id}"]`)!;
const tabOf = (c: HTMLElement, id: string) =>
  c.querySelector<HTMLElement>(`.bf-tag[data-object-id="${id}"]`)!;
const sigilAt = (card: HTMLElement, sigil: string) =>
  card.querySelector<HTMLElement>(`[data-sigil="${sigil}"]`)!.closest<HTMLElement>(".bf-badge-at")!;
const room = { pile: false, mana: false, state: false, zzz: false };

/** Grizzly Bears with Rancor and Bonesplitter on them, and a Goblin beside Goblin King. */
function table() {
  const bears = permanent({
    power: 6,
    toughness: 2,
    keywords: ["Trample"],
    gained: ["Trample"],
  });
  const rancor = permanent({
    name: "Rancor",
    kind: "enchantment",
    types: "Enchantment — Aura",
    power: null,
    toughness: null,
    attachedTo: bears.id,
  });
  const splitter = permanent({
    name: "Bonesplitter",
    kind: "artifact",
    types: "Artifact — Equipment",
    power: null,
    toughness: null,
    attachedTo: bears.id,
  });
  bears.givenBy = [
    { id: rancor.id, name: "Rancor", attached: true, keywords: ["Trample"], power: 2 },
    { id: splitter.id, name: "Bonesplitter", attached: true, power: 2 },
  ];
  const king = permanent({ name: "Goblin King", types: "Creature — Goblin" });
  const goblin = permanent({
    name: "Raging Goblin",
    types: "Creature — Goblin Berserker",
    keywords: ["Haste", "Mountainwalk"],
    gained: ["Mountainwalk"],
    givenBy: [
      { id: king.id, name: "Goblin King", keywords: ["Mountainwalk"], power: 1, toughness: 1 },
    ],
  });
  return { bears, rancor, splitter, king, goblin };
}

describe("a given keyword says where it came from", () => {
  it("names the card the game named; attached says so; none: given by an effect", () => {
    expect(givenLine([{ id: "card:1", name: "Rancor", attached: true }])).toBe(
      "From Rancor, while attached.",
    );
    expect(givenLine([{ id: "card:2", name: "Goblin King" }])).toBe("From Goblin King.");
    expect(givenLine([])).toBe("Given by an effect.");
    expect(givenLine([{ id: "card:3" }])).toBe("From a face-down card.");
    expect(
      givenLine([
        { id: "card:2", name: "Goblin King" },
        { id: "card:4", name: "Goblin Chieftain" },
      ]),
    ).toBe("From Goblin King and Goblin Chieftain.");
  });

  it("the note under the sigil's own line", () => {
    const holder = document.body.appendChild(document.createElement("div"));
    holder.className = "gs-popouts";
    const { bears } = table();
    const view = render(<CardBadges card={bears} pile={false} room={room} />);
    fireEvent.pointerEnter(view.container.querySelector<HTMLElement>(".bf-badge-at")!);
    const note = holder.querySelector<HTMLElement>(".bf-sigil-note")!;
    expect(note.textContent).toContain("Trample");
    expect(note.textContent).toContain("From Rancor, while attached.");
  });

  it("a pump the game named no card for (Giant Growth's trample): given by an effect", () => {
    const [mark] = cardMarks({ keywords: ["Trample"], gained: ["Trample"] });
    expect(mark!.given).toEqual({ by: [], line: "Given by an effect." });
  });
});

describe("the plain + corner on a given sigil only", () => {
  it("given: + ; printed: none; a keyword counter: the counter dot", () => {
    const given = render(
      <CardBadges card={{ keywords: ["Trample"], gained: ["Trample"] }} pile={false} room={room} />,
    ).container.querySelector<HTMLElement>("[data-sigil='trample']")!;
    expect(given.dataset.given).toBe("true");
    const printed = render(
      <CardBadges card={{ keywords: ["Trample"] }} pile={false} room={room} />,
    ).container.querySelector<HTMLElement>("[data-sigil='trample']")!;
    expect(printed.dataset.given).toBeUndefined();
    const counted = render(
      <CardBadges
        card={{
          keywords: ["Flying"],
          gained: ["Flying"],
          counters: [{ name: "Flying", count: 1 }],
        }}
        pile={false}
        room={room}
      />,
    ).container.querySelector<HTMLElement>("[data-sigil='flying']")!;
    expect(counted.dataset.given).toBeUndefined();
    expect(counted.dataset.kwCounter).toBe("Flying");
  });
});

describe("pointing lights the card that gives it", () => {
  it("Rancor's trample lights Rancor's tab, not a card; leaving puts it out", () => {
    const { bears, rancor, splitter, king, goblin } = table();
    const c = draw([bears, rancor, splitter, king, goblin]);
    const at = sigilAt(cardOf(c, bears.id), "trample");
    fireEvent.pointerEnter(at);
    expect(tabOf(c, rancor.id).dataset.lit).toBe("source");
    expect(tabOf(c, splitter.id).dataset.lit).toBeUndefined();
    expect(c.querySelectorAll("[data-lit]")).toHaveLength(1);
    fireEvent.pointerLeave(at);
    expect(c.querySelectorAll("[data-lit]")).toHaveLength(0);
  });

  it("Goblin King's mountainwalk lights Goblin King itself (no tab)", () => {
    const { bears, rancor, splitter, king, goblin } = table();
    const c = draw([bears, rancor, splitter, king, goblin]);
    const at = sigilAt(cardOf(c, goblin.id), "mountainwalk");
    fireEvent.pointerEnter(at);
    expect(cardOf(c, king.id).dataset.lit).toBe("source");
    expect(c.querySelectorAll("[data-lit]")).toHaveLength(1);
    fireEvent.pointerLeave(at);
    expect(cardOf(c, king.id).dataset.lit).toBeUndefined();
  });

  it("given by an effect: nothing is lit", () => {
    const pumped = permanent({ keywords: ["Trample"], gained: ["Trample"] });
    const c = draw([pumped]);
    fireEvent.pointerEnter(sigilAt(cardOf(c, pumped.id), "trample"));
    expect(c.querySelectorAll("[data-lit]")).toHaveLength(0);
  });
});

it("an uncrewed Vehicle has its size on the plaque; a planeswalker its loyalty in the shield", () => {
  const copter = permanent({
    types: "Artifact - Vehicle",
    kind: "artifact",
    power: null,
    toughness: null,
    idle: "3/3",
  });
  const karn = permanent({
    types: "Legendary Planeswalker - Karn",
    kind: "planeswalker",
    power: null,
    toughness: null,
    counters: [{ name: "LOYALTY", count: 6 }],
  });
  const c = draw([copter, karn]);
  expect(cardOf(c, copter.id).querySelector(".bf-plaque")!.textContent).toBe("3/3");
  expect(cardOf(c, copter.id).querySelector(".bf-type")!.textContent).toBe("Vehicle");
  expect(cardOf(c, karn.id).querySelector(".bf-loyalty")!.textContent).toBe("6");
  expect(cardOf(c, karn.id).querySelector(".bf-plaque")).toBeNull();
});

describe("pointing at a tab lights what it gives", () => {
  it("Rancor's tab lights the Bears' trample and their number; Bonesplitter's only the number", () => {
    const { bears, rancor, splitter } = table();
    const c = draw([bears, rancor, splitter]);
    const card = cardOf(c, bears.id);
    fireEvent.pointerEnter(tabOf(c, rancor.id));
    expect(card.querySelector<HTMLElement>("[data-sigil='trample']")!.dataset.lit).toBe("given");
    expect(card.querySelector<HTMLElement>(".bf-pt")!.dataset.lit).toBe("given");
    fireEvent.pointerLeave(tabOf(c, rancor.id));
    expect(c.querySelectorAll("[data-lit]")).toHaveLength(0);
    fireEvent.pointerEnter(tabOf(c, splitter.id));
    expect(card.querySelector<HTMLElement>("[data-sigil='trample']")!.dataset.lit).toBeUndefined();
    expect(card.querySelector<HTMLElement>(".bf-pt")!.dataset.lit).toBe("given");
  });
});

describe("the size it has now; damage takes the toughness down, orange", () => {
  it("a 7/7 with 2 damage reads 7/5, the 5 orange; pointing says the damage", () => {
    const pridemate = permanent({
      name: "Ajani's Pridemate",
      power: 7,
      toughness: 7,
      basePower: 2,
      baseToughness: 2,
      damage: 2,
    });
    const pt = cardOf(draw([pridemate]), pridemate.id).querySelector<HTMLElement>(".bf-pt")!;
    expect(pt.textContent).toBe("7/5");
    expect(pt.querySelector(".dmg")!.textContent).toBe("5");
    expect(pt.querySelectorAll("span")).toHaveLength(1);
    expect(pt.dataset.damaged).toBe("true");
    expect(pt.dataset["hoverNoteLine"]).toBe("7/7 with 2 damage");
  });

  it("cleanup: the damage gone, 7/7, nothing coloured (bigger than printed is not green)", () => {
    const pridemate = permanent({ power: 7, toughness: 7, basePower: 2, baseToughness: 2 });
    const pt = cardOf(draw([pridemate]), pridemate.id).querySelector<HTMLElement>(".bf-pt")!;
    expect(pt.textContent).toBe("7/7");
    expect(pt.querySelectorAll("span")).toHaveLength(0);
    expect(pt.dataset.damaged).toBeUndefined();
    expect(pt.dataset["hoverNoteLine"]).toBe("7/7");
  });
});

// The owner's choice: no word on the badge -- a plain counter picture.
describe("a rare counter kind: a plain counter picture, no word", () => {
  it("quest: its number and the plain counter; the drawn kinds keep their pictures", () => {
    const view = render(
      <CardBadges
        card={{
          counters: [
            { name: "P1P1", count: 2 },
            { name: "QUEST", count: 3 },
          ],
        }}
        pile={false}
        room={room}
      />,
    );
    const quest = view.container.querySelector<HTMLElement>("[data-counter='QUEST']")!;
    expect(wordsOf(quest)).toBe("3");
    expect([...quest.querySelectorAll("svg circle")].map((c) => c.getAttribute("r"))).toEqual([
      "6.5",
      "2.4",
    ]);
    const plus = view.container.querySelector<HTMLElement>("[data-counter='P1P1']")!;
    expect(wordsOf(plus)).toBe("2");
    expect(plus.querySelector("svg path")).toBeTruthy();
  });
});

describe("a keyword counter shows once", () => {
  it("a flying counter: the flying sigil says so; no badge as well", () => {
    expect(keywordCounter("Flying")).toBe("flying");
    expect(keywordCounter("FIRST_STRIKE")).toBe("first strike");
    expect(keywordCounter("Hexproof:Card.Black")).toBe("hexproof:card.black");
    expect(keywordCounter("P1P1")).toBeNull();
    const holder = document.body.appendChild(document.createElement("div"));
    holder.className = "gs-popouts";
    const view = render(
      <CardBadges
        card={{
          keywords: ["Flying"],
          gained: ["Flying"],
          counters: [
            { name: "Flying", count: 1 },
            { name: "P1P1", count: 1 },
          ],
        }}
        pile={false}
        room={room}
      />,
    );
    expect(view.container.querySelector("[data-counter='Flying']")).toBeNull();
    expect(view.container.querySelector("[data-counter='P1P1']")).toBeTruthy();
    expect(view.container.querySelectorAll("[data-sigil='flying']")).toHaveLength(1);
    fireEvent.pointerEnter(
      view.container.querySelector("[data-sigil='flying']")!.closest(".bf-badge-at")!,
    );
    expect(holder.textContent).toContain("From a flying counter.");
  });
});

describe("a battle's defense in its bottom bar", () => {
  it("DEFENSE 5: the bar reads 5; no badge", () => {
    expect(
      sizeOf({
        id: "card:9",
        name: "Invasion of Tarkir",
        faceDown: false,
        power: null,
        toughness: null,
        counters: [{ name: "DEFENSE", count: 5 }],
      }).loyalty,
    ).toBe(5);
    const battle = permanent({
      name: "Invasion of Tarkir",
      kind: "battle",
      types: "Battle — Siege",
      power: null,
      toughness: null,
      counters: [{ name: "DEFENSE", count: 5 }],
    });
    const card = cardOf(draw([battle]), battle.id);
    expect(card.querySelector<HTMLElement>(".bf-pt")!.textContent).toBe("5");
    expect(card.querySelector("[data-counter='DEFENSE']")).toBeNull();
  });
});

describe("givenBy as the page reads it", () => {
  it("keeps card ids and their parts; drops anything else", () => {
    expect(
      asGivenBy([
        { id: "card:7", name: "Rancor", attached: true, keywords: ["Trample"], power: 2 },
        { id: "player:1", name: "Alice" },
        { name: "no id" },
        "card:8",
        { id: "card:9" },
      ]),
    ).toEqual([
      { id: "card:7", name: "Rancor", attached: true, keywords: ["Trample"], power: 2 },
      { id: "card:9" },
    ]);
    expect(asGivenBy(undefined)).toBeUndefined();
    expect(asGivenBy([])).toBeUndefined();
  });
});
