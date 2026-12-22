// @vitest-environment jsdom

// Spec 0258 item 22 (Phase 12 Decision 125, Canvas 57) -- no lone "…": a card
// with room for one mark shows its first mark, and pointing at it also names
// the marks that did not fit. Reads what the player sees.

import { fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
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
