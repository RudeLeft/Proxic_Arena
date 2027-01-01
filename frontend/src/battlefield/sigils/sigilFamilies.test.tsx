// @vitest-environment jsdom

// The owner's choice: sigils on cards.
//
// the picture family: every sigil has its picture, its group and a
//           rim from the four group colours (plus the strip's blue and grey);
//           no rim is gold.
// which sigils a card wears, from what the game sent: every glance
//           keyword (printed or given), the summary kinds as one "more
//           abilities" sigil with their number, haste never in the column.
// the left column's fixed order, bottom up: counters, can't be
//           harmed, can't / must, combat (evasion first), what it is, more.
// size: 0.17 of the card (23 px on Normal), never under 20 px.
// too many fold into one "…" mark at the top: more abilities first,
//           then what it is, combat, counters, can't / must; protection last.
// the middle strip: attacking or blocking as sigils (tapped is the
//           corner's tap mark; the owner's choice); no word across a card (no
//           TAPPED, no TARGET).
// haste only on the turn it matters, where the zZz would be.
// pointing at a sigil: its own note (picture, name, one line), in
//           the pop-out layer, beside it; "+N" lists what folded.
// chosen with no number: the gold gem with a tick.
// sector and sprocket are column sigils, not words.

import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board } from "../board/Board";
import { type BoardCard } from "../board/boardTypes";
import {
  BADGE_H,
  BADGE_ROOF,
  badgeRoof,
  CardBadges,
  fitColumn,
  FOLD_RANK,
  MARK_H,
} from "../card/CardBadges";
import { cardMarks, columnSigils, keywordSigil, middleSigils, stripSigils } from "./marks";
import { PickGem } from "../casting/PickGem";
import {
  CARD_W,
  GEM_LEFT,
  COLUMN_LEFT,
  notePlace,
  SIGIL_H,
  SIGIL_MIN_PX,
  sigilH,
  STRIP_CLEAR,
  STRIP_GAP,
  stripPlace,
} from "./SigilParts";
import {
  isSummaryKeyword,
  RIM_COLOUR,
  SIGIL_ORDER,
  SigilPicture,
  SIGILS,
  SUMMARY_KEYWORDS,
  type SigilId,
} from "./sigils";
import { COLOUR } from "../look/colours";
import { gameText } from "../../testing/gameFiles";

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
const draw = (battlefield: BoardCard[]) =>
  render(<Board battlefield={battlefield} hand={[]} viewerSeat={1} artUrl={(a) => a} />).container;
const cardOf = (c: HTMLElement, id: string) =>
  c.querySelector<HTMLElement>(`button[data-object-id="${id}"]`)!;
const room = { pile: false, mana: false, state: false, zzz: false };

describe("one picture family, rims by group, never gold", () => {
  it("every sigil draws its own picture on the 24 box, in its ink", () => {
    for (const id of Object.keys(SIGILS) as SigilId[]) {
      const { container } = render(<SigilPicture id={id} />);
      const svg = container.querySelector("svg")!;
      expect(svg.getAttribute("viewBox"), id).toBe("0 0 24 24");
      // The ivory inks (`.bf-gl`), not one stroke colour.
      expect(svg.getAttribute("class"), id).toBe("bf-gl");
      expect(svg.childElementCount, id).toBeGreaterThan(0);
    }
  });

  it("rims: ice, orange, violet, bone by group; blue and grey only in the strip; no gold", () => {
    expect(RIM_COLOUR).toEqual({
      ice: COLOUR.ice,
      orange: COLOUR.attack,
      violet: COLOUR.lose,
      bone: COLOUR.bone,
      block: COLOUR.block,
      tapped: COLOUR.grey62,
    });
    const golds = Object.entries(COLOUR)
      .filter(([name]) => name.startsWith("gold"))
      .map(([, v]) => v);
    for (const colour of Object.values(RIM_COLOUR)) expect(golds).not.toContain(colour);
    for (const [id, kind] of Object.entries(SIGILS)) {
      if (kind.group === 2) expect(kind.rim, id).toBe("ice");
      if (kind.group === 3) expect(kind.rim, id).toBe("violet");
      if (kind.group === 5 || kind.group === 6) expect(kind.rim, id).toBe("bone");
      if (kind.group === 4) expect(["orange", "bone"], id).toContain(kind.rim);
      if (kind.rim === "block" || kind.rim === "tapped") expect(kind.group, id).toBeNull();
    }
    expect(SIGILS.attacking.rim).toBe("orange");
    expect(SIGILS.blocking.rim).toBe("block");
    expect(SIGILS.tapped.rim).toBe("tapped");
  });
});

describe("which sigils, from what the game sent", () => {
  it("every glance keyword is a sigil of its own, printed or given", () => {
    const glance: [string, SigilId][] = [
      ["Hexproof", "hexproof"],
      ["Hexproof from black", "hexproof"],
      ["Shroud", "shroud"],
      ["Protection from red", "protection"],
      ["Ward {2}", "ward"],
      ["Umbra armor", "umbra"],
      ["Decayed", "decayed"],
      ["Flying", "flying"],
      ["Menace", "menace"],
      ["Fear", "fear"],
      ["Intimidate", "intimidate"],
      ["Shadow", "shadow"],
      ["Horsemanship", "horsemanship"],
      ["Skulk", "skulk"],
      ["Mountainwalk", "mountainwalk"],
      ["Forestwalk", "forestwalk"],
      ["Islandwalk", "islandwalk"],
      ["Swampwalk", "swampwalk"],
      ["Plainswalk", "plainswalk"],
      ["Nonbasic landwalk", "mountainwalk"],
      ["First Strike", "firststrike"],
      ["Double Strike", "doublestrike"],
      ["Deathtouch", "deathtouch"],
      ["Trample", "trample"],
      ["Lifelink", "lifelink"],
      ["Infect", "infect"],
      ["Wither", "wither"],
      ["Toxic 2", "toxic"],
      ["Vigilance", "vigilance"],
      ["Reach", "reach"],
      ["Defender", "defender"],
      ["Banding", "banding"],
      ["Flanking", "flanking"],
    ];
    for (const [title, id] of glance) expect(keywordSigil(title), title).toBe(id);
    // Haste, indestructible (its own field) and the summary kinds are not.
    for (const title of ["Haste", "Indestructible", "Prowess", "Bushido 2", "Echo {2}{R}"])
      expect(keywordSigil(title), title).toBeNull();
  });

  it("the summary kinds share one 'more abilities' sigil with their number", () => {
    expect(SUMMARY_KEYWORDS).toHaveLength(37);
    expect(isSummaryKeyword("Bushido 2")).toBe(true);
    expect(isSummaryKeyword("Cumulative upkeep {1}")).toBe(true);
    expect(isSummaryKeyword("Flying")).toBe(false);
    const marks = cardMarks({ keywords: ["Prowess", "Exalted", "Flying", "Haste"] });
    expect(marks.map((m) => m.sigil)).toEqual(["flying", "more"]);
    const more = marks[1]!;
    expect(more.n).toBe(2);
    expect(more.words).toBe("Other abilities");
    expect(more.meaning).toBe("Prowess, Exalted");
  });

  it("an unknown landwalk wears the land picture and its note names the land", () => {
    const [m] = cardMarks({ keywords: ["Snow swampwalk"] });
    expect(m!.sigil).toBe("mountainwalk");
    expect(m!.meaning).toContain("snow Swamp");
  });
});

describe("the left column's fixed order", () => {
  it("groups bottom up: can't be harmed, can't / must, combat (evasion first), what it is, more", () => {
    const groups = SIGIL_ORDER.map((id) => SIGILS[id].group!);
    expect([...groups].sort((a, b) => a - b)).toEqual(groups);
    expect(SIGIL_ORDER.indexOf("flying")).toBeLessThan(SIGIL_ORDER.indexOf("firststrike"));
    expect(SIGIL_ORDER.indexOf("unblockable")).toBeLessThan(SIGIL_ORDER.indexOf("deathtouch"));
    const all = columnSigils({
      keywords: ["Prowess", "Trample", "Flying", "Decayed", "Hexproof"],
      copy: true,
      indestructible: true,
    });
    expect(all.map((m) => m.sigil)).toEqual([
      "hexproof",
      "indestructible",
      "decayed",
      "flying",
      "trample",
      "copy",
      "more",
    ]);
  });

  it("on the card: counters lowest, then the sigils in order", () => {
    const bears = permanent({
      keywords: ["Trample", "Hexproof"],
      counters: [{ name: "P1P1", count: 1 }],
    });
    const card = cardOf(draw([bears]), bears.id);
    const order = [...card.querySelectorAll<HTMLElement>(".bf-badge-at")].map(
      (a) => a.querySelector<HTMLElement>("[data-sigil]")?.dataset.sigil ?? "counter",
    );
    expect(order).toEqual(["counter", "hexproof", "trample"]);
  });
});

describe("0.17 of the card, never under 20 px", () => {
  it("Normal: 0.17 (23 px on a 135 px card); smaller cards keep 20 px", () => {
    expect(SIGIL_H).toBe(0.17);
    expect(MARK_H).toBe(0.17);
    expect(SIGIL_MIN_PX).toBe(20);
    expect(Math.round(sigilH(135) * 135)).toBe(23);
    expect(sigilH(135)).toBe(0.17);
    for (const h of [60, 80, 96, 100, 117]) expect(sigilH(h) * h).toBeCloseTo(20, 6);
    expect(sigilH(undefined)).toBe(0.17);
  });

  it("the column and the strip carry it as --sigil-h; the CSS sizes the square by it", () => {
    const view = render(
      <CardBadges card={{ keywords: ["Flying"] }} pile={false} room={room} drawnH={80} />,
    );
    const badges = view.container.querySelector<HTMLElement>(".bf-badges")!;
    expect(Number(badges.style.getPropertyValue("--sigil-h")) * 80).toBeCloseTo(20, 2);
    const css = gameText("battlefield.css");
    expect(css).toMatch(
      /\.bf-mark \{[^}]*width: calc\(var\(--card-h\) \* var\(--sigil-h, 0\.17\)\)/,
    );
  });
});

describe("too many fold into one '…' mark at the top", () => {
  it("the fold order: more abilities, what it is, combat, can't / must; protection last; counters never", () => {
    const order = Object.entries(FOLD_RANK)
      .sort((a, b) => a[1] - b[1])
      .map(([g]) => Number(g));
    // Counters (group 1) last of all: only when not even they and the "+N" fit.
    expect(order).toEqual([6, 5, 4, 3, 2, 1]);
    // One column's worth: a counter and a sigil each of groups 2-6, little room.
    const items = [1, 2, 3, 4, 5, 6].map((group) => ({
      group,
      h: group === 1 ? BADGE_H : MARK_H,
    }));
    for (const r of [
      { ...room, state: true },
      { ...room, state: true, stripN: 2 },
      { ...room, state: true, zzz: true, stripN: 1 },
    ]) {
      const fit = fitColumn(items, r, MARK_H);
      expect(fit.folded).toBeGreaterThan(0);
      const kept = items.filter((_, i) => fit.keep[i]).map((i) => i.group);
      // Whatever stays is never folded after something that went.
      for (const k of kept)
        for (const g of items.filter((_, i) => !fit.keep[i]).map((i) => i.group))
          expect(FOLD_RANK[k]!).toBeGreaterThanOrEqual(FOLD_RANK[g]!);
      // The counter never folds.
      expect(kept).toContain(1);
    }
  });

  it('the folded mark (a "…", no count) is the column\'s top piece', () => {
    const view = render(
      <CardBadges
        card={{
          keywords: ["Hexproof", "Flying", "Trample", "Lifelink", "Vigilance", "Reach"],
        }}
        pile={false}
        room={{ ...room, state: true }}
      />,
    );
    const pieces = [...view.container.querySelectorAll<HTMLElement>(".bf-badge-at")];
    const top = pieces[pieces.length - 1]!;
    expect(top.querySelector(".bf-badge-more")!.textContent).toBe("");
    expect(view.container.querySelector('[data-mark="kw:hexproof"]')).toBeTruthy();
  });

  it("ONE left column (the Akroma example): the counter lowest, the '+N' its top, never a second column", () => {
    // The real-game check's crowded Plains: a counter and eleven abilities.
    const crowded = {
      counters: [{ name: "P1P1", count: 2 }],
      keywords: [
        "Hexproof",
        "Protection from red",
        "Ward {2}",
        "Flying",
        "Menace",
        "First Strike",
        "Trample",
        "Lifelink",
        "Vigilance",
        "Prowess",
        "Exalted",
      ],
    };
    for (const [drawnH, r] of [
      [137, room],
      [102, room],
      [137, { ...room, state: true, stripN: 1 }],
      [137, { ...room, state: true, stripN: 2 }],
      [102, { ...room, state: true, stripN: 2 }],
    ] as const) {
      const view = render(<CardBadges card={crowded} pile={false} room={r} drawnH={drawnH} />);
      expect(view.container.querySelectorAll(".bf-badge-col")).toHaveLength(1);
      const pieces = [...view.container.querySelectorAll<HTMLElement>(".bf-badge-at")];
      expect(pieces.length).toBeGreaterThan(2);
      // The counter at the foot (it never folds), the "+N" at the top.
      expect(pieces[0]!.querySelector('[data-counter="P1P1"]')).toBeTruthy();
      expect(pieces[pieces.length - 1]!.querySelector(".bf-badge-more")).toBeTruthy();
      // Protection and survival fold last: they stay while anything else folds.
      expect(view.container.querySelector('[data-mark="kw:hexproof"]')).toBeTruthy();
      view.unmount();
    }
    // With room, the counter is the column's lowest piece (the catalog's ①).
    const view = render(
      <CardBadges
        card={{ counters: [{ name: "P1P1", count: 2 }], keywords: ["Hexproof"] }}
        pile={false}
        room={room}
        drawnH={137}
      />,
    );
    const pieces = [...view.container.querySelectorAll<HTMLElement>(".bf-badge-at")];
    expect(
      pieces.map((p) =>
        p
          .querySelector("[data-counter], [data-mark]")!
          .getAttribute(p.querySelector("[data-counter]") ? "data-counter" : "data-mark"),
      ),
    ).toEqual(["P1P1", "kw:hexproof"]);
    // fitColumn puts everything it keeps in column 0.
    const items = Array.from({ length: 9 }, (_, i) => ({ group: (i % 5) + 2, h: MARK_H }));
    const fit = fitColumn(items, room, MARK_H);
    expect(fit.folded).toBeGreaterThan(0);
    expect(fit.placed.every((p) => p.column === 0)).toBe(true);
  });

  it("on a shrunk card the column's top stays clear of the name bar and its borders", () => {
    // The 200-permanent board at 1920x947 draws cards 90 px tall: 20 px
    // sigils, three and the "+N" reached 0.855 of the card, past the bar's
    // edge inside the 2 px of borders (CI run 48819142537).
    expect(badgeRoof(undefined)).toBe(BADGE_ROOF);
    expect(badgeRoof(300)).toBe(BADGE_ROOF);
    for (const drawnH of [90, 102, 137]) {
      const h = sigilH(drawnH);
      const roof = badgeRoof(drawnH);
      expect(roof).toBeLessThanOrEqual(1 - 0.132 - 2 / drawnH + 1e-9);
      const items = Array.from({ length: 6 }, (_, i) => ({ group: (i % 4) + 2, h }));
      const fit = fitColumn(items, { ...room, sigilH: h, roof }, h);
      const sizes = [...items.filter((_, i) => fit.keep[i]).map((i) => i.h), h];
      fit.placed.forEach((p, n) => expect(p.y + sizes[n]!).toBeLessThanOrEqual(roof + 1e-9));
    }
    // Drawn: on a 90 px card four sigils keep one beside a "+3" (under 0.86
    // two and a "+2" stood, the "+N" on the name bar's edge).
    const view = render(
      <CardBadges
        card={{ keywords: ["Hexproof", "Flying", "Trample", "Menace"] }}
        pile={false}
        room={room}
        drawnH={90}
      />,
    );
    expect(view.container.querySelector(".bf-badges")!.getAttribute("data-folded")).toBe("3");
    view.unmount();
  });

  it("an attacking, tapped Vampire Nighthawk shows flying, deathtouch and lifelink, no '+N'", () => {
    const hawk = permanent({
      name: "Vampire Nighthawk",
      keywords: ["Flying", "Deathtouch", "Lifelink"],
      attacking: true,
      tapped: true,
    });
    for (const drawnH of [137, 102]) {
      const h = sigilH(drawnH);
      // The strip makes way: two sigils, moved right of a sigil-wide column
      // (stripPlace's rule; the strip itself holds one, below).
      const at = stripPlace(2, h);
      expect(at.clears).toBe(true);
      expect(at.left).toBeGreaterThanOrEqual(COLUMN_LEFT + h + STRIP_CLEAR - 1e-9);
      expect(at.left + 2 * h + STRIP_GAP).toBeLessThanOrEqual(CARD_W - COLUMN_LEFT + 1e-9);
      const view = render(
        <CardBadges
          card={hawk}
          pile={false}
          room={{ ...room, state: true, stripN: middleSigils(hawk).length }}
          drawnH={drawnH}
        />,
      );
      expect(
        [...view.container.querySelectorAll<HTMLElement>(".bf-badges [data-sigil]")].map(
          (e) => e.dataset["sigil"],
        ),
      ).toEqual(["flying", "deathtouch", "lifelink"]);
      expect(view.container.querySelector(".bf-badge-more")).toBeNull();
      view.unmount();
    }
    // On the board: the strip stands where stripPlace says, the column shows
    // all three; tapped is the corner's tap mark.
    const board = draw([hawk]);
    const strip = board.querySelector<HTMLElement>(".bf-strip")!;
    expect(strip.dataset["strip"]).toBe("attacking");
    expect(board.querySelector(".bf-tap [data-sigil='tapped']")).toBeTruthy();
    const drawn = Number(strip.style.getPropertyValue("--sigil-h"));
    expect(Number(strip.style.getPropertyValue("--strip-left"))).toBeCloseTo(
      CARD_W / 2 - drawn / 2,
      3,
    );
    expect(cardOf(board, hawk.id).querySelectorAll(".bf-badges [data-sigil]")).toHaveLength(3);
    expect(cardOf(board, hawk.id).querySelector(".bf-badge-more")).toBeNull();
    // A one-sigil strip stays centred; and a strip too wide to move steps over.
    expect(stripPlace(1, 0.17).left).toBeCloseTo(CARD_W / 2 - 0.125, 6);
    expect(stripPlace(2, 0.26).clears).toBe(false);
  });
});

describe("the attacking sword and the blocking shield", () => {
  it("are 48 px on a 190 px card, larger than a sigil, and never smaller on the smallest card", () => {
    expect(stripPlace(1, sigilH(190)).size * 190).toBeCloseTo(47.5, 1);
    for (const drawnH of [90, 102, 137, 190, 250]) {
      const h = sigilH(drawnH);
      const at = stripPlace(1, h);
      if (drawnH > 90) expect(at.size, `${drawnH}`).toBeGreaterThan(h);
      else expect(at.size).toBeGreaterThanOrEqual(h);
      // Right of the left column, left of the pick gem, above the bottom bar.
      expect(at.clears, `${drawnH}`).toBe(true);
      expect(at.left + at.size, `${drawnH}`).toBeLessThan(GEM_LEFT);
      expect(at.top + at.size, `${drawnH}`).toBeLessThan(1 - 0.132);
    }
  });

  it("have no tile, on a card and in the note", () => {
    const c = draw([permanent({ attacking: true }), permanent({ seat: 2, blocking: true })]);
    for (const id of ["attacking", "blocking"]) {
      const mark = c.querySelector(`.bf-strip [data-sigil="${id}"]`)!;
      expect(mark.querySelector("svg")!.dataset["tile"], id).toBe("combat");
      expect(mark.querySelector(".bf-tile-metal, .bf-tile-face"), id).toBeNull();
    }
  });
});

describe("the middle strip: state sigils, no words across a card", () => {
  it("the close-up's states: attacking and tapped; blocking blue; tapped alone", () => {
    expect(stripSigils({ attacking: true, tapped: true }).map((m) => m.sigil)).toEqual([
      "attacking",
      "tapped",
    ]);
    expect(stripSigils({ blocking: true }).map((m) => m.sigil)).toEqual(["blocking"]);
    expect(stripSigils({ tapped: true }).map((m) => m.sigil)).toEqual(["tapped"]);
    expect(stripSigils({})).toEqual([]);
    // The owner's choice: the card's middle strip never holds tapped.
    expect(middleSigils({ attacking: true, tapped: true }).map((m) => m.sigil)).toEqual([
      "attacking",
    ]);
    expect(middleSigils({ tapped: true })).toEqual([]);
  });

  it("on the board: no TAPPED, ATTACKING, BLOCKING or TARGET words; the strip holds the sigils", () => {
    const attacker = permanent({ attacking: true, tapped: true });
    const blocker = permanent({ seat: 2, blocking: true });
    const tapped = permanent({ tapped: true });
    const c = draw([attacker, blocker, tapped]);
    const strip = (id: string) =>
      cardOf(c, id).querySelector<HTMLElement>(".bf-strip")?.dataset.strip;
    expect(strip(attacker.id)).toBe("attacking");
    expect(strip(blocker.id)).toBe("blocking");
    // The owner's choice: tapped is the corner's tap mark, no strip.
    expect(strip(tapped.id)).toBeUndefined();
    for (const id of [attacker.id, blocker.id]) {
      const words = cardOf(c, id).querySelector(".bf-strip")!.textContent;
      expect(words).toBe("");
    }
    for (const id of [attacker.id, tapped.id])
      expect(cardOf(c, id).parentElement!.querySelector(".bf-tap")!.textContent).toBe("");
  });
});

describe("haste on the turn it matters, where the zZz would be", () => {
  it("hasty: the haste sigil, no zZz; sick: the zZz, no haste; later: neither", () => {
    const fresh = permanent({ keywords: ["Haste"], hasty: true });
    const sick = permanent({ sick: true });
    const old = permanent({ keywords: ["Haste"] });
    const c = draw([fresh, sick, old]);
    expect(cardOf(c, fresh.id).querySelector(".bf-haste [data-sigil='haste']")).toBeTruthy();
    expect(cardOf(c, fresh.id).querySelector(".bf-zz")).toBeNull();
    expect(cardOf(c, sick.id).querySelector(".bf-zz")).toBeTruthy();
    expect(cardOf(c, sick.id).querySelector(".bf-haste")).toBeNull();
    expect(cardOf(c, old.id).querySelector(".bf-haste, .bf-zz")).toBeNull();
    // Never in the column.
    expect(cardOf(c, old.id).querySelector("[data-sigil='haste']")).toBeNull();
  });
});

describe("pointing at a sigil shows its own note", () => {
  it("its picture, its name and one line, in the pop-out layer; leaving takes it away", () => {
    const holder = document.body.appendChild(document.createElement("div"));
    holder.className = "gs-popouts";
    const view = render(
      <CardBadges card={{ keywords: ["Deathtouch"] }} pile={false} room={room} />,
    );
    const at = view.container.querySelector<HTMLElement>(".bf-badge-at")!;
    expect(at.dataset.note).toBe("Deathtouch");
    fireEvent.pointerEnter(at);
    const note = holder.querySelector<HTMLElement>(".bf-sigil-note")!;
    expect(note.dataset.sigilNote).toBe("deathtouch");
    expect(note.querySelector(".bf-sigil-big svg")).toBeTruthy();
    expect(note.textContent).toContain("Deathtouch");
    expect(note.textContent).toContain("Any damage it deals to a creature destroys it.");
    fireEvent.pointerLeave(at);
    expect(holder.querySelector(".bf-sigil-note")).toBeNull();
  });

  it("stands beside the sigil: on its right, or on its left near the screen's right edge", () => {
    const layer = new DOMRect(0, 0, 1920, 1080);
    const left = notePlace(new DOMRect(100, 500, 23, 23), layer);
    expect(left.left).toBe(123 + 8);
    expect(left.top).toBeCloseTo(511.5);
    const right = notePlace(new DOMRect(1700, 500, 23, 23), layer);
    expect(right.right).toBe(1920 - 1700 + 8);
    expect(right.left).toBeUndefined();
  });

  it("a touch has no pointing: no note", () => {
    const holder = document.body.appendChild(document.createElement("div"));
    holder.className = "gs-popouts";
    const view = render(<CardBadges card={{ keywords: ["Flying"] }} pile={false} room={room} />);
    fireEvent.pointerEnter(view.container.querySelector(".bf-badge-at")!, {
      pointerType: "touch",
    });
    expect(holder.querySelector(".bf-sigil-note")).toBeNull();
  });
});

describe("chosen with no number: the gold gem with a tick", () => {
  it("a tick in place of the number", () => {
    const { container } = render(<PickGem />);
    expect(container.querySelector("[data-gem='tick'] .bf-gem-tick")).toBeTruthy();
    expect(container.querySelector(".bf-gem b")).toBeNull();
    const numbered = render(<PickGem n={2} />).container;
    expect(numbered.querySelector(".bf-gem b")!.textContent).toBe("2");
  });
});

describe("sector and sprocket are column sigils, not words", () => {
  it("sector: its Greek letter; sprocket: the gear with its number", () => {
    const marks = columnSigils({ sector: "Beta", sprocket: 2 });
    expect(marks.map((m) => [m.sigil, m.letter ?? m.n])).toEqual([
      ["sector", "β"],
      ["sprocket", 2],
    ]);
    const card = permanent({ sector: "Alpha" });
    const c = cardOf(draw([card]), card.id);
    expect(c.querySelector("[data-sigil='sector'] text")!.textContent).toBe("α");
  });
});
