// @vitest-environment jsdom

// Spec 0225 (Phase 12 Decision 98 S1 A) -- the four small speed fixes, with
// nothing visible changing: the parts drawn for every card are drawn only
// when they show something, and nothing is drawn again that changes nothing.
//
// The renders are counted the way the speed kit counts them (e2e/speed-kit.ts
// RECORDER): React's DevTools hook, put in before react-dom loads
// (test-renders.ts), walks each commit and counts the components that did
// work, by name.
//
// F-0225-A  StateStrip: a card with no attacking or blocking sigil mounts no
//           strip; the update that brings the first one mounts it, with it.
// F-0225-B  NameWords: a name with no sticker is plain text (no NameWords);
//           a sticker in the name still shows as its little sticker.
// F-0225-C  TapMark: drawn again only when its size, gem or pick changes; an
//           update to anything else (its own card's counters, another card)
//           leaves it as it was; its clicks are still the card's (the newest
//           onPick), and it comes back when the card taps again.
// F-0225-D  Sigil and SigilTile: a card drawn again with the same sigils does
//           not draw them again.
// F-0225-E  look-tokens.css is imported once (battlefield.css), and every page
//           with game.css draws the Board, which brings battlefield.css.
// F-0225-F  TableContexts is gone: the game screen's two providers are its own.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { countRenders } from "../test-renders";
import { Board, CardFace, type BoardCard } from "./Board";
import type { CardMark } from "./marks";
import { Sigil } from "./SigilParts";

let renders = countRenders();
/** Renders of [name] since the last clear. */
const n = (name: string) => renders.of(name);

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1920);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(1080);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  renders = countRenders();
});
afterEach(() => {
  renders.stop();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

let next = 1;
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
const forest = (over: Partial<BoardCard> = {}) =>
  permanent({
    name: "Forest",
    kind: "land",
    types: "Basic Land — Forest",
    makes: ["G"],
    power: null,
    toughness: null,
    ...over,
  });
const cardOf = (c: ParentNode, id: string) =>
  c.querySelector<HTMLElement>(`button.bf-card[data-object-id="${id}"]`)!;
const tapOf = (c: ParentNode, id: string) =>
  cardOf(c, id).parentElement!.querySelector<HTMLElement>(":scope > .bf-tap");

function board(cards: BoardCard[], extra: Partial<Parameters<typeof Board>[0]> = {}) {
  return <Board battlefield={cards} hand={[]} viewerSeat={1} artUrl={(a) => a} {...extra} />;
}

describe("F-0225-A · the status strip only with a sigil to show", () => {
  it("no strip for a card with no marks; the update that brings one mounts it at once", () => {
    const bear = permanent({});
    const land = forest({ tapped: true });
    const view = render(board([bear, land]));
    expect(n("StateStrip"), "two mark-less cards mount no strip").toBe(0);
    expect(view.container.querySelector(".bf-strip")).toBeNull();

    renders.clear();
    view.rerender(board([{ ...bear, attacking: true, tapped: true }, land]));
    expect(n("StateStrip"), "the attacker's strip, and only it").toBe(1);
    expect(
      cardOf(view.container, bear.id).querySelector<HTMLElement>(".bf-strip")!.dataset,
    ).toMatchObject({
      strip: "attacking",
    });
    expect(cardOf(view.container, land.id).querySelector(".bf-strip")).toBeNull();

    // Combat over: the strip goes with its sigil.
    view.rerender(board([{ ...bear, tapped: true }, land]));
    expect(cardOf(view.container, bear.id).querySelector(".bf-strip")).toBeNull();
  });
});

describe("F-0225-B · a name is plain text unless a sticker is in it", () => {
  it("no NameWords for a plain name; a name sticker still shows", () => {
    const plain = permanent({ name: "Goblin Piker" });
    const stickered = permanent({
      name: "Minotaur Goblin",
      states: {
        stickers: [{ kind: "name", word: "Minotaur", sheet: "Ancestral Hot Dog Minotaur" }],
      },
    });
    const view = render(board([plain]));
    expect(n("NameWords"), "a plain name draws no NameWords").toBe(0);
    expect(cardOf(view.container, plain.id).querySelector(".bf-name")!.textContent).toBe(
      "Goblin Piker",
    );

    renders.clear();
    view.rerender(board([plain, stickered]));
    expect(n("NameWords"), "the stickered name, and only it").toBe(1);
    const name = cardOf(view.container, stickered.id).querySelector(".bf-name")!;
    expect(name.textContent).toBe("Minotaur Goblin");
    expect(name.querySelector("[data-name-sticker]")?.textContent).toBe("Minotaur");
  });
});

describe("F-0225-B · on a stack card too (its name fits its bar)", () => {
  it("no NameWords for a plain name; a name sticker still shows", () => {
    const face = (name: string, nameStickers?: string[]) => (
      <span className="bf-card">
        <CardFace
          name={name}
          {...(nameStickers ? { nameStickers } : {})}
          look="creature"
          type="Creature"
          pt="2/2"
          art={null}
          faceDown={false}
          fit
        />
      </span>
    );
    const view = render(face("Goblin Piker"));
    expect(n("BarName"), "the fitted bar").toBe(1);
    expect(n("NameWords")).toBe(0);
    expect(view.container.querySelector(".bf-name")!.textContent).toBe("Goblin Piker");
    view.rerender(face("Minotaur Goblin", ["Minotaur"]));
    expect(n("NameWords")).toBe(1);
    expect(view.container.querySelector("[data-name-sticker]")?.textContent).toBe("Minotaur");
  });
});

describe("F-0225-C · the tap mark drawn again only when it changes", () => {
  it("an update to anything else leaves it; its clicks stay the card's; it comes back on a new tap", () => {
    const land = forest({ tapped: true });
    const bear = permanent({});
    const first = vi.fn();
    const view = render(board([land, bear], { onPick: first }));
    expect(n("TapMarkView"), "the tapped land's tap mark").toBe(1);
    expect(tapOf(view.container, land.id)).not.toBeNull();

    // Its own card drawn again (a counter), another card changed, a new onPick.
    renders.clear();
    const second = vi.fn();
    view.rerender(
      board(
        [
          { ...land, counters: [{ name: "CHARGE", count: 1 }] },
          { ...bear, damage: 1 },
        ],
        { onPick: second },
      ),
    );
    expect(n("Flight"), "the cards were drawn again").toBeGreaterThan(0);
    expect(n("TapMarkView"), "the tap mark was not").toBe(0);
    expect(n("SigilView"), "nor its sigil").toBe(0);
    expect(n("SigilTileView"), "nor its tile").toBe(0);
    // Its click is the card's, with the newest onPick.
    fireEvent.click(tapOf(view.container, land.id)!);
    expect(second).toHaveBeenCalledWith(land.id, [land.id]);
    expect(first).not.toHaveBeenCalled();

    // A gem in the corner moves it: drawn again, just right of the gem.
    renders.clear();
    view.rerender(board([land, bear], { onPick: second, gems: new Map([[land.id, 1]]) }));
    expect(n("TapMarkView")).toBeGreaterThan(0);
    expect(tapOf(view.container, land.id)!.dataset["tapAt"]).toBe("after-gem");

    // Untapped: gone. Tapped again: a new tap mark, at once.
    view.rerender(board([{ ...land, tapped: false }, bear], { onPick: second }));
    expect(tapOf(view.container, land.id)).toBeNull();
    renders.clear();
    view.rerender(board([land, bear], { onPick: second }));
    expect(n("TapMarkView")).toBe(1);
    expect(tapOf(view.container, land.id)!.dataset["tapAt"]).toBe("corner");
  });
});

describe("F-0225-D · sigils drawn again only when they change", () => {
  it("a card drawn again with the same sigils keeps them", () => {
    const flyer = permanent({ name: "Serra Angel", keywords: ["Flying", "Vigilance"] });
    const view = render(board([flyer]));
    expect(n("SigilView"), "flying and vigilance").toBe(2);
    renders.clear();
    view.rerender(board([{ ...flyer, damage: 2 }]));
    expect(n("CardBadgesView"), "its badges were drawn again").toBeGreaterThan(0);
    expect(n("SigilView")).toBe(0);
    expect(n("SigilTileView")).toBe(0);
    // A new sigil is drawn; the two it had are not.
    renders.clear();
    view.rerender(board([{ ...flyer, damage: 2, keywords: ["Flying", "Vigilance", "Lifelink"] }]));
    expect(n("SigilView")).toBe(1);
    expect(
      cardOf(view.container, flyer.id).querySelectorAll(".bf-badges [data-sigil]"),
    ).toHaveLength(3);
  });

  it("a sigil whose number changes draws its number again, not its tile", () => {
    const mark = (n: number): CardMark => ({
      key: "sprocket",
      sigil: "sprocket",
      words: "On sprocket",
      meaning: "Its Contraption sprocket.",
      n,
    });
    const view = render(<Sigil mark={mark(1)} />);
    renders.clear();
    view.rerender(<Sigil mark={mark(2)} />);
    // (A memo with its own compare counts twice when it draws: its memo and its body.)
    expect(n("SigilView")).toBeGreaterThan(0);
    expect(n("SigilTileView"), "the tile is the same").toBe(0);
    expect(view.container.querySelector(".bf-sigil-n")!.textContent).toBe("2");
    renders.clear();
    view.rerender(<Sigil mark={mark(2)} />);
    expect(n("SigilView"), "the same mark, a new object").toBe(0);
  });
});

describe("F-0225-E · look-tokens.css imported once", () => {
  const src = join(process.cwd(), "src");
  const read = (path: string) => readFileSync(join(src, path), "utf8");
  it("battlefield.css imports it; game.css does not; every page with game.css draws the Board", () => {
    const IMPORT = '@import "./look-tokens.css";';
    expect(read("battlefield/battlefield.css").split(IMPORT)).toHaveLength(2);
    expect(read("battlefield/game.css")).not.toContain(IMPORT);
    for (const page of [
      "battlefield/GameScreen.tsx",
      "battlefield/DevBenchPage.tsx",
      "battlefield/catalog/DevCatalogPage.tsx",
    ]) {
      const code = read(page);
      expect(code, page).toMatch(/import "\.{1,2}\/(?:\.\.\/)?game\.css";/);
      expect(code, page).toMatch(/from "\.{1,2}\/Board"|import "\.\.\/battlefield\.css";/);
    }
  });
});

describe("F-0225-F · no TableContexts", () => {
  it("the game screen holds its two providers itself", () => {
    const code = readFileSync(join(process.cwd(), "src", "battlefield", "GameScreen.tsx"), "utf8");
    expect(code).not.toMatch(/function TableContexts|<TableContexts/);
    expect(code).toMatch(/<SeatsContext\.Provider value=\{match\.participants\}>/);
    expect(code).toMatch(/<GemTone\.Provider value=\{dealing \? "damage" : "gold"\}>/);
  });
});
