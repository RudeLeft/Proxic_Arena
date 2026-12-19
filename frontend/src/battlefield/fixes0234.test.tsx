// @vitest-environment jsdom

// Spec 0234 (Phase 12 Decisions 101 S2 A and 102 S2 A) -- one hover note, one
// button look.
//
// F-0234-A  the note: pointing shows the control's note (title and line), leaving or
//           pressing hides it, a touch shows none, the Tab key's focus shows it and a
//           click's does not, and it follows its words while shown.
// F-0234-B  no browser tooltip on the game screen: every catalog drawing has no `title`,
//           and the places Canvas 42 listed carry the game's note with their words.
// F-0234-C  one button look: the pages' family reads the game's own names (gold,
//           8 px corners, the white ring, the outlined second, its letter spacing),
//           keeps its two sizes; the game chat uses the game's buttons; the leftover
//           rules are gone.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ControlNotes, countNote, noteAttrs } from "./ControlNote";
import DevCatalogPage from "./catalog/DevCatalogPage";
import { PoisonBadge } from "./PoisonBadge";
import { PreventBadge } from "./PreventBadge";
import { PeekButton } from "./GameWindow";
import { pileNote } from "./GameScreen";
import { ChatPanel } from "../LobbyChat";
import { EMPTY_LOBBY } from "../lobby";
import { FitName } from "../FitName";
import { BeltMark } from "../BeltMark";
import { Avatar } from "../avatars";

const read = (path: string) =>
  readFileSync(join(process.cwd(), "src", path), "utf8").replace(/\r\n/g, "\n");
/** One rule's body in a sheet (the first rule with exactly that selector). */
const rule = (sheet: string, selector: string) => {
  const at = sheet.search(
    new RegExp(`(^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\{`),
  );
  if (at < 0) return "";
  return sheet.slice(sheet.indexOf("{", at) + 1, sheet.indexOf("}", at));
};

beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("fetch", () => Promise.resolve({ ok: false }));
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1920);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(1080);
});
afterEach(() => {
  document.documentElement.removeAttribute("data-focus-by");
});

/** A screen with one noted control and the screen's one note holder. */
function screen(title = "Your graveyard", line: string | null = "3 cards.") {
  const c = render(
    <section className="gs-screen">
      <button type="button" className="gs-zone" {...noteAttrs(title, line)}>
        Graveyard
      </button>
      <button type="button" className="gs-other">
        Other
      </button>
      <ControlNotes />
    </section>,
  ).container;
  return {
    c,
    control: c.querySelector<HTMLElement>(".gs-zone")!,
    other: c.querySelector<HTMLElement>(".gs-other")!,
    note: () => c.querySelector<HTMLElement>(".gs-notes .gs-control-note"),
  };
}

const point = (el: Element, type = "mouse") =>
  act(() => {
    fireEvent.pointerOver(el, { pointerType: type });
  });

describe("F-0234-A · the game's note on a control", () => {
  it("pointing shows the title and the line in the sigils' note window; leaving hides it", () => {
    const s = screen();
    expect(s.note()).toBeNull();
    point(s.control);
    const note = s.note()!;
    expect(note).not.toBeNull();
    expect(note.classList.contains("bf-sigil-note")).toBe(true);
    expect(note.getAttribute("role")).toBe("tooltip");
    expect(note.querySelector("b")!.textContent).toBe("Your graveyard");
    expect(note.querySelector(".bf-sigil-note-words > span")!.textContent).toBe("3 cards.");
    act(() => {
      fireEvent.pointerOut(s.control, { pointerType: "mouse", relatedTarget: s.other });
    });
    expect(s.note()).toBeNull();
  });

  it("a press hides it until the pointer leaves; a touch shows none", () => {
    const s = screen();
    point(s.control);
    act(() => {
      fireEvent.pointerDown(s.control, { pointerType: "mouse" });
    });
    expect(s.note()).toBeNull();
    point(s.control);
    expect(s.note()).toBeNull();
    act(() => {
      fireEvent.pointerOut(s.control, { pointerType: "mouse", relatedTarget: s.other });
    });
    point(s.control);
    expect(s.note()).not.toBeNull();
    const t = screen("Exile");
    point(t.control, "touch");
    expect(t.note()).toBeNull();
  });

  it("the Tab key's focus shows it; a click's focus does not", () => {
    const s = screen();
    const matches = vi.spyOn(Element.prototype, "matches");
    matches.mockImplementation(function (this: Element, sel: string) {
      if (sel === ":focus-visible") return document.documentElement.dataset["focusBy"] === "key";
      return false;
    });
    document.documentElement.dataset["focusBy"] = "pointer";
    act(() => s.control.focus());
    expect(s.note()).toBeNull();
    act(() => s.control.blur());
    document.documentElement.dataset["focusBy"] = "key";
    act(() => s.control.focus());
    expect(s.note()!.querySelector("b")!.textContent).toBe("Your graveyard");
    act(() => s.control.blur());
    expect(s.note()).toBeNull();
    matches.mockRestore();
  });

  it("a note with no line is a title alone; the words follow the control while shown", async () => {
    const s = screen("Peek", null);
    point(s.control);
    expect(s.note()!.querySelectorAll(".bf-sigil-note-words > span")).toHaveLength(0);
    await act(async () => {
      s.control.setAttribute("data-hover-note-line", "4 cards.");
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(s.note()!.querySelector(".bf-sigil-note-words > span")!.textContent).toBe("4 cards.");
  });

  it("counts as the game writes them (Decision 102): no cards, one card, 12 cards", () => {
    expect(countNote(0, "card")).toBe("No cards");
    expect(countNote(1, "card")).toBe("One card");
    expect(countNote(12, "card")).toBe("12 cards");
    expect(pileNote(3, false)).toBe("3 cards. Open it to look through them.");
    expect(pileNote(0, false)).toBe("No cards.");
    expect(pileNote(2, true)).toBe(
      "2 cards. Open it to look through them. You can play some of them from there.",
    );
  });
});

describe("F-0234-B · no browser tooltip on the game screen", () => {
  it("no catalog drawing has a title; the noted pieces carry the game's note", async () => {
    const c = render(
      <MemoryRouter initialEntries={["/dev/catalog?all=1"]}>
        <DevCatalogPage />
      </MemoryRouter>,
    ).container;
    await new Promise((r) => setTimeout(r, 0));
    const drawn = [...c.querySelectorAll("[data-entry]")];
    expect(drawn.length).toBeGreaterThan(200);
    const titled = drawn.flatMap((d) =>
      // The catalog's own labels (ct-*) are the dev page's, not the game's.
      [...d.querySelectorAll("[title]")]
        .filter((el) => !/^ct-/.test(String(el.className)))
        .map(
          (el) =>
            `${el.closest("[data-entry]")!.getAttribute("data-entry")}: ${el.outerHTML.slice(0, 80)}`,
        ),
    );
    expect(titled).toEqual([]);
    const noted = new Set(
      drawn.flatMap((d) => [...d.querySelectorAll("[data-hover-note]")].map((el) => el.className)),
    );
    // The plate, the table, the windows and the act bar each have noted pieces drawn.
    expect([...noted].join(" ")).toMatch(/gs-zone/);
    expect([...noted].join(" ")).toMatch(/bf-pt/);
    expect([...noted].join(" ")).toMatch(/gs-peek-btn/);
  });

  it("the plate's poison and damage prevented: the screen reader's words kept, the note in digits", () => {
    const p = render(<PoisonBadge count={3} pulses={0} />).container.querySelector(".gs-poison")!;
    expect(p.getAttribute("title")).toBeNull();
    expect(p.getAttribute("role")).toBe("img");
    expect(p.getAttribute("aria-label")).toBe("3 poison counters");
    expect(p.getAttribute("data-hover-note")).toBe("Poison");
    const d = render(
      <PreventBadge seat={1} count={3} soaked={null} who="you" />,
    ).container.querySelector(".gs-prevent")!;
    expect(d.getAttribute("title")).toBeNull();
    expect(d.getAttribute("aria-label")).toBe("Prevent the next 3 damage to you this turn");
    expect(d.getAttribute("data-hover-note")).toBe("Damage prevented");
  });

  it("Peek keeps its accessible name; its note says how", () => {
    const b = render(<PeekButton />).container.querySelector("button")!;
    expect(b.getAttribute("title")).toBeNull();
    expect(b.getAttribute("aria-label")).toBe("Peek: hold to see the battlefield (or hold Space)");
    expect(b.getAttribute("data-hover-note-line")).toBe(
      "Hold to see the battlefield (or hold Space).",
    );
  });

  it("the shared pieces: a note in the game, the pages' title unchanged", () => {
    const pageName = render(<FitName name="RudeLeft" />).container.firstElementChild!;
    expect(pageName.getAttribute("title")).toBe("RudeLeft");
    const gameName = render(<FitName name="RudeLeft" note={noteAttrs("RudeLeft", "That's you.")} />)
      .container.firstElementChild!;
    expect(gameName.getAttribute("title")).toBeNull();
    expect(gameName.getAttribute("data-hover-note")).toBe("RudeLeft");
    expect(
      render(<BeltMark />)
        .container.querySelector("img")!
        .getAttribute("title"),
    ).toBe("Champion's Belt holder");
    const belt = render(
      <BeltMark note={noteAttrs("Champion's Belt", "You hold it.")} />,
    ).container.querySelector("img")!;
    expect(belt.getAttribute("title")).toBeNull();
    expect(belt.getAttribute("alt")).toBe("Champion's Belt holder");
    const medal = (noted: boolean) =>
      render(<Avatar avatar={null} size={56} rank={1} noted={noted} />).container.querySelector(
        ".pa-medal",
      )!;
    expect(medal(false).getAttribute("title")).toBe("Reigning Proxic Champion");
    expect(medal(true).getAttribute("title")).toBeNull();
    expect(medal(true).getAttribute("data-hover-note")).toBe("Reigning Proxic Champion");
    expect(medal(true).getAttribute("aria-label")).toBe("Reigning Proxic Champion");
  });
});

describe("F-0234-C · one button look on the pages and in the game chat", () => {
  const base = read("shell/base.css");
  const game = read("battlefield/game.css");
  const win = rule(game, ".gs-win-btn");
  const main = rule(game, ".gs-win-btn-main");

  it("the page family reads the game's names: gold, corners, letter spacing, the outlined second", () => {
    const btn = rule(base, ".pa-btn");
    expect(win).toContain("border-radius: var(--radius-8);");
    expect(btn).toContain("border-radius: var(--radius-8);");
    const spacing = (r: string) => /letter-spacing: ([^;]+);/.exec(r)?.[1];
    expect(spacing(btn)).toBe(spacing(win));
    const pageMain = rule(base, ".pa-btn-main");
    for (const decl of [
      "border-color: var(--c-main-edge);",
      "background: linear-gradient(180deg, var(--c-main-top), var(--c-main-bottom));",
      "color: var(--c-main-ink);",
    ])
      expect(pageMain + main, decl).toContain(decl);
    expect(pageMain).toContain("border-color: var(--c-main-edge);");
    expect(main).toContain("border-color: var(--c-main-edge);");
    const second = rule(base, ".pa-btn-second");
    expect(second).toContain("border-color: rgb(var(--c-gold-line-rgb) / 55%);");
    expect(win).toContain("border: var(--border-1) solid rgb(var(--c-gold-line-rgb) / 55%);");
    expect(second).toContain("color: var(--c-gold-line);");
    expect(win).toContain("color: var(--c-gold-line);");
  });

  it("the white ring with its dark halo, as the game's", () => {
    const page = rule(base, ".pa-btn:focus-visible");
    const screenRing = rule(
      game,
      '.gs-screen :focus-visible:not(:where([role$="dialog"], [data-scrolls]))',
    );
    for (const decl of [
      "outline: var(--border-2) solid var(--c-focus);",
      "outline-offset: 2px;",
      "box-shadow: var(--shadow-focus-visible);",
    ]) {
      expect(page, decl).toContain(decl);
      expect(screenRing, decl).toContain(decl);
    }
    expect(page).not.toContain("--pa-brass");
  });

  it("the pages keep their two sizes, and read the one list and the one colour list", () => {
    expect(rule(base, ".pa-btn")).toContain("min-height: 40px;");
    expect(rule(base, ".pa-btn-sm")).toContain("min-height: 32px;");
    expect(base).toMatch(/@import "\.\.\/battlefield\/look-tokens\.css";/);
    expect(read("main.tsx")).toMatch(/ensureColourStyles\(\);/);
    expect(base).not.toMatch(/#ebb25a|#d6963c/);
  });

  it("the old slate button and the three leftover rules are gone", () => {
    expect(base).not.toMatch(/\.pa-button\b/);
    expect(game).not.toMatch(/\.pa-button\b/);
    expect(read("shell/app.css")).not.toMatch(/\.pa-button\b/);
  });

  it("the game chat's five buttons are the game's set: Send the gold, the rest outlined", () => {
    const c = render(
      <ChatPanel
        lobby={EMPTY_LOBBY}
        me={null}
        lines={[]}
        look="game"
        onSay={() => {}}
        onReact={() => {}}
        onClose={() => {}}
      />,
    ).container;
    const send = [...c.querySelectorAll("button")].find((b) => b.textContent === "Send")!;
    expect(send.className).toBe("gs-win-btn gs-win-btn-main");
    const close = [...c.querySelectorAll("button")].find((b) => b.textContent === "Close")!;
    expect(close.className.split(" ")).toContain("gs-win-btn");
    const smile = c.querySelector<HTMLElement>('button[aria-label="Emoji"]')!;
    expect(smile.className.split(" ")).toContain("gs-win-btn");
    expect(c.innerHTML).not.toMatch(/pa-button/);
    const chat = read("LobbyChat.tsx");
    expect(chat).toMatch(/"gs-win-btn pa-chat-delete"/);
    expect(chat).toMatch(/look === "game" \? "gs-win-btn" : "pa-btn pa-btn-sm"/);
  });
});
