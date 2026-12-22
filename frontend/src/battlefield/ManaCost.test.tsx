// @vitest-environment jsdom

// Mana costs as symbols (owner 2026-10-21).

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ManaCost, ManaText, costChange, manaSymbols, manaValue, symbolUrl } from "./ManaCost";

describe("mana costs", () => {
  it("reads Forge's notation into the symbols' names", () => {
    expect(manaSymbols("{1}{R}")).toEqual(["1", "R"]);
    expect(manaSymbols("{X}{W}{W}")).toEqual(["X", "W", "W"]);
    expect(manaSymbols("{W/U}{2/G}{R/P}{C}")).toEqual(["WU", "2G", "RP", "C"]);
    expect(manaSymbols(null)).toEqual([]);
  });

  it("counts mana value as the rules do: X nothing, {2/W} 2", () => {
    expect(manaValue("{1}{R}")).toBe(2);
    expect(manaValue("{X}{R}")).toBe(1);
    expect(manaValue("{2/W}{W/U}")).toBe(3);
    expect(manaValue("{10}")).toBe(10);
  });

  it("says whether the cost now is less or more than printed", () => {
    expect(costChange("{R}", "{1}{R}")).toBe("down");
    expect(costChange("{2}{R}", "{1}{R}")).toBe("up");
    expect(costChange("{1}{R}", "{1}{R}")).toBeNull();
    expect(costChange(null, "{1}{R}")).toBeNull();
  });

  it("draws the symbol pictures", () => {
    const { container } = render(<ManaCost cost="{R}" change="down" />);
    const pips = [...container.querySelectorAll("img.bf-pip")];
    expect(pips.map((pip) => pip.getAttribute("src"))).toEqual([symbolUrl("R")]);
    // Spec 0058, item 2: no ring for a lower cost; a higher one keeps its edge.
    expect(container.querySelector(".bf-cost")!.className).toBe("bf-cost");
    const up = render(<ManaCost cost="{2}{R}" change="up" />).container;
    expect(up.querySelector(".bf-cost-up")).not.toBeNull();
  });
});

describe("game words with mana in them", () => {
  it("draws each symbol as its picture among the words (spec 0113, W1-271)", () => {
    const { container } = render(<p>{<ManaText text="{T}: Add {R}. Still owing {1}{R}" />}</p>);
    const pips = [...container.querySelectorAll("img.bf-pip")];
    expect(pips.map((pip) => pip.getAttribute("src"))).toEqual(
      ["T", "R", "1", "R"].map((symbol) => symbolUrl(symbol)),
    );
    expect(container.textContent).toBe(": Add . Still owing ");
  });
});
