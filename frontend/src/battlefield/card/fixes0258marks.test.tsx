// @vitest-environment jsdom

// Spec 0258 (Phase 12 Decision 125, Canvas 57) -- a card's marks.
// F-0258-H  item 22: no lone "…": a card with room for one mark shows its
//           first mark, and pointing at it also names the marks that did not fit.
// F-0258-O  item 25: a mark's hover note moves with its card as it slides.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CardBadges } from "./CardBadges";

afterEach(() => {
  document.body.innerHTML = "";
});

describe("F-0258-H · item 22: room for one mark shows the mark, never a lone '…'", () => {
  it("Nadaar just arrived (room for one): its Vigilance picture shows; its note names the rest", () => {
    const holder = document.body.appendChild(document.createElement("div"));
    holder.className = "gs-popouts";
    // Just arrived (its zZz), drawn 90 px tall in a full row: room for one mark.
    const room = { pile: false, mana: false, state: false, zzz: true };
    const c = render(
      <CardBadges
        card={{ name: "Nadaar, Selfless Paladin", keywords: ["Vigilance", "Prowess"] }}
        pile={false}
        room={room}
        drawnH={90}
      />,
    ).container;
    const shown = [...c.querySelectorAll<HTMLElement>(".bf-badge-at")];
    expect(shown).toHaveLength(1);
    expect(c.querySelector(".bf-badge-more")).toBeNull();
    expect(shown[0]!.querySelector("[data-sigil]")?.getAttribute("data-sigil")).toBe("vigilance");
    fireEvent.pointerEnter(shown[0]!, { pointerType: "mouse" });
    const note = document.querySelector<HTMLElement>(".bf-sigil-note .bf-sigil-note-words")!;
    const lines = [...note.children].map((el) => el.textContent);
    expect(lines[0]).toBe("Vigilance");
    expect(lines[lines.length - 1]).toBe("Also on this card: Other ability");
  });
});

describe("F-0258-O · item 25: a hover note follows its card", () => {
  it("pointing at a mark, then the card slides 200 px left: the note stands beside it, not where it was", () => {
    vi.useFakeTimers();
    const holder = document.body.appendChild(document.createElement("div"));
    holder.className = "gs-popouts";
    let cardLeft = 900;
    const spy = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element,
    ) {
      if (this.classList.contains("gs-popouts")) return new DOMRect(0, 0, 1920, 1080);
      if (this.classList.contains("bf-badge-at")) return new DOMRect(cardLeft, 500, 20, 20);
      return new DOMRect(0, 0, 0, 0);
    });
    const c = render(
      <CardBadges
        card={{ name: "Nadaar, Selfless Paladin", keywords: ["Vigilance"] }}
        pile={false}
        room={{ pile: false, mana: false, state: false, zzz: false }}
        drawnH={136}
      />,
    ).container;
    fireEvent.pointerEnter(c.querySelector(".bf-badge-at")!, { pointerType: "mouse" });
    const note = () => document.querySelector<HTMLElement>(".bf-sigil-note")!;
    const before = parseFloat(note().style.left);
    cardLeft = 700;
    act(() => {
      vi.advanceTimersByTime(50);
    });
    expect(parseFloat(note().style.left)).toBeCloseTo(before - 200, 3);
    spy.mockRestore();
    vi.useRealTimers();
  });
});
