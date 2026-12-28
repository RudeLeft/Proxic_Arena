// @vitest-environment jsdom

// Spec 0257 (Phase 12 Decision 124, Canvas 56) -- no "+N more": what is
// folded away is named. Each test reads what the player sees, and each fails
// on 1.116.0's code.
//
// F-0257-A  the plate's "See all" names the marks behind it (plate0250.test.tsx).
// F-0257-B  a card's folded marks: a "…" mark, no number; pointing says
//           "Also on this card" and names each.
// F-0257-C  the other-abilities mark's note is titled "Other abilities".
// F-0257-D  the pile fan's last card says "Open pile"; pointing says "Also
//           playable" and names each card behind it, a face-down one as
//           "A face-down card" (fixes0106screen.test.tsx, both seats' views).
// F-0257-E  notices past the three shown: one line, "Waiting: ...", naming each.
// F-0257-F  the Voice Chat box's strip says "See all 11" (voice0155.test.tsx).

import { fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CardBadges } from "./CardBadges";
import { NoticeStack } from "../../shell/NoticeStack";
import type { Notice } from "../../shell/notices";

const room = { pile: false, mana: false, state: false, zzz: false };

afterEach(() => {
  document.body.innerHTML = "";
});

/** Points at the column piece holding [selector] and returns the note drawn (title, then its lines). */
function pointAt(c: HTMLElement, selector: string): string[] {
  fireEvent.pointerEnter(c.querySelector(selector)!.closest(".bf-badge-at")!, {
    pointerType: "mouse",
  });
  const note = document.querySelector<HTMLElement>(".bf-sigil-note .bf-sigil-note-words")!;
  return [...note.children].map((el) => el.textContent);
}

function withHolder() {
  const holder = document.body.appendChild(document.createElement("div"));
  holder.className = "gs-popouts";
}

describe("F-0257-B · a card's folded marks", () => {
  it('a "…" mark with no number; its note is "Also on this card" and names each', () => {
    withHolder();
    const c = render(
      <CardBadges
        card={{ keywords: ["Hexproof", "Flying", "Trample", "Menace"] }}
        pile={false}
        room={room}
        drawnH={90}
      />,
    ).container;
    const more = c.querySelector<HTMLElement>(".bf-badge-more")!;
    expect(more.textContent).toBe("");
    expect(more.querySelectorAll("svg circle")).toHaveLength(3);
    expect(pointAt(c, ".bf-badge-more")).toEqual([
      "Also on this card",
      "Flying",
      "Menace",
      "Trample",
    ]);
  });
});

describe("F-0257-C · the other-abilities mark", () => {
  it('its note is titled "Other abilities", the list under it', () => {
    withHolder();
    const c = render(
      <CardBadges card={{ keywords: ["Prowess", "Exalted"] }} pile={false} room={room} />,
    ).container;
    expect(pointAt(c, '[data-sigil="more"]')).toEqual(["Other abilities", "Prowess, Exalted"]);
  });
});

describe("F-0257-E · notices waiting past the three shown", () => {
  const notice = (title: string): Notice => ({
    key: title,
    tone: "gold",
    label: "News",
    title,
    actions: [],
  });

  it('one line names each waiting one, the next to come up first: "Waiting: a · b"', () => {
    const c = render(
      <NoticeStack
        place="page"
        notices={[
          notice("Pat has the slow connection."),
          notice("Update coming"),
          notice("Your deck was sent."),
          notice("A picture couldn't load."),
          notice("Pat is back."),
        ]}
      />,
    ).container;
    expect(c.querySelectorAll("[data-notice]")).toHaveLength(3);
    expect(c.querySelector(".pa-notes-more")!.textContent).toBe(
      "Waiting: Update coming · Pat has the slow connection",
    );
  });
});
