// @vitest-environment jsdom

// The owner's choice: no search box over card pictures, one ready to
// type in over a long list of words, and the three messages in the standard
// note. (Even margins are measured on the page: e2e/window-margins.spec.ts.)

import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HiddenZoneTray } from "./CardTrays";
import { messageWords } from "../sigils/ControlNote";
import { ChoiceWindow } from "./ChoiceWindow";
import { common, decision, option, snapCard, snapshot } from "../catalog/madeUp";
import { geometry } from "../board/geometry";

const g = geometry({ width: 1920, height: 1080 });
const at = { x: 800, y: 400, w: 98, h: 137, scale: 1, rotation: 0, z: 0 };

const cards = [
  ...Array.from({ length: 20 }, (_, i) =>
    snapCard(`card:${i}`, `Spell ${i}`, { types: "Instant", kind: "instant" }),
  ),
  snapCard("card:90", "Forest", { types: "Basic Land - Forest", kind: "land" }),
];
const picks = cards.map((c) => option(`pick:${c.id}`, { objectId: c.id, label: c.name }));

describe("where the search box is", () => {
  it.each(["library", "sideboard", "graveyard", "other"])(
    "cards from the %s: no box; All, Spells and Lands; a click chooses",
    (zone) => {
      const d = decision({
        kind: "chooseSingleCardForZoneChange",
        looking: cards,
        options: picks,
        arrange: { zone },
      });
      const c = common(d, snapshot(), g, at, "Choose");
      const onAnswer = vi.fn();
      const view = render(<HiddenZoneTray {...c} onAnswer={onAnswer} onPlan={() => {}} />);
      expect(view.container.querySelector("input")).toBeNull();
      fireEvent.click(view.getByRole("button", { name: "Lands" }));
      expect(view.container.querySelectorAll(".gs-win-tile")).toHaveLength(1);
      fireEvent.click(view.container.querySelector(".gs-win-tile")!);
      expect(onAnswer).toHaveBeenCalledWith("pick:card:90");
      view.unmount();
    },
  );

  it("cards on the table or in a graveyard: no box", () => {
    const d = decision({ kind: "chooseCardsForEffect", options: picks });
    const board = snapshot({ graveyard: cards });
    const { container } = render(<ChoiceWindow {...common(d, board, g, at, "Choose a card")} />);
    expect(container.querySelectorAll(".gs-win-tile")).toHaveLength(21);
    expect(container.querySelector("input")).toBeNull();
  });

  it("a long list of words: the box is ready to type in, and finds", () => {
    const d = decision({
      kind: "chooseSomeType",
      options: Array.from({ length: 60 }, (_, i) => option(`t:${i}`, { label: `Type ${i}` })),
    });
    const { container } = render(
      <ChoiceWindow {...common(d, snapshot(), g, at, "Choose a type")} />,
    );
    const box = container.querySelector("input")!;
    expect(document.activeElement).toBe(box);
    fireEvent.change(box, { target: { value: "type 42" } });
    expect([...container.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["Type 42"]);
  });
});

describe("creature types", () => {
  it("yours come first, most first, then all of them; a search is 1 list", () => {
    const own: Record<string, number> = { Zombie: 4, Construct: 8 };
    const d = decision({
      kind: "chooseSomeType",
      options: [
        "Advisor",
        "Construct",
        "Elf",
        "Zombie",
        ...Array.from({ length: 30 }, (_, i) => `Unusual Type ${i}`),
      ].map((label) =>
        option(`t:${label}`, { label, ...(own[label] ? { yours: own[label] } : {}) }),
      ),
    });
    const answered: (string | null)[] = [];
    const { container } = render(
      <ChoiceWindow
        {...common(d, snapshot(), g, at, "Choose a type")}
        onAnswer={(id) => answered.push(id)}
      />,
    );
    const words = () => [...container.querySelectorAll("li")].map((li) => li.textContent);
    expect(words().slice(0, 4)).toEqual(["Construct 8", "Zombie 4", "Advisor", "Construct"]);
    expect(words()).toHaveLength(36);
    fireEvent.click(container.querySelector("li button")!);
    expect(answered).toEqual(["t:Construct"]);
    fireEvent.change(container.querySelector("input")!, { target: { value: "zom" } });
    expect(words()).toEqual(["Zombie"]);
  });
});

describe("a message as a title and its reason: every word kept", () => {
  it.each([
    ["This card can't do anything right now", "This card can't do anything right now", undefined],
    [
      "Hexproof: your spells and abilities can't target it.",
      "Hexproof",
      "Your spells and abilities can't target it.",
    ],
    [
      "Mogg Flunkies can't attack alone. Choose another attacker with it.",
      "Mogg Flunkies can't attack alone",
      "Choose another attacker with it.",
    ],
    [
      "Agony Warp wasn't cast: you must choose a Flagbearer if you can.",
      "Agony Warp wasn't cast",
      "You must choose a Flagbearer if you can.",
    ],
    [
      "Circle of Protection: Red wasn't cast: you must choose a Flagbearer if you can.",
      "Circle of Protection: Red wasn't cast",
      "You must choose a Flagbearer if you can.",
    ],
    ["Mr. Orfeo can't block alone.", "Mr. Orfeo can't block alone", undefined],
  ])("%s", (text, title, line) => {
    expect(messageWords(text)).toEqual(line === undefined ? { title } : { title, line });
  });
});
