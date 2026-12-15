// @vitest-environment jsdom

// Spec 0211 (Phase 12 Decision 85, Canvas 34 A) -- one tap mark on the
// top-left corner, never over another sigil or icon.
//
// F-0211-A  the style sheets say what tapPlace says: the tap mark's box, the
//           name bar, the gem, and the boxes of every other mark the
//           geometry below reads (pile, zZz, haste, strip, pay sign, seal,
//           target pointer and its share).
// F-0211-B  the tap mark's box meets no other mark's box on its card, for
//           every combination (pick gem, damage gem, tick gem with the target
//           pointer, divided-damage share, other state sigils, counters and
//           the left column with its "+N", the pile's count, a land's mana
//           symbol, the attack sword and the block shield, the zZz, haste,
//           another cost's corner sign, the attack seal, the name), at every
//           card height the supported screens draw (1920x947 Compact to
//           3840x2160 Normal); the name starts after it; tilted 5 degrees it
//           stays clear of the card above's power and toughness.
// F-0211-C  on the board: every tapped card wears the tap mark where
//           tapPlace says (just right of a gem that holds the corner), the
//           name clear of it, and nothing in the middle but attacking or
//           blocking; the tap mark turns with its card (same wrapper); no
//           TAP corner sign while paying; nothing on an untapped card or in
//           the hand.
// F-0211-D  the tap mark is a sigil: the grey tapped rim, never gold, never
//           under 20 px, and its note when pointed at.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board, type BoardCard } from "./Board";
import { BADGE_ROOF_PILE, badgeRoof, CardBadges, tapRoof } from "./CardBadges";
import { geometry, SIZE_STEPS, TAPPED_ORIGIN, TAPPED_TILT } from "./layout";
import { GemTone } from "./PickGem";
import type { PayMark } from "./payPicks";
import {
  CARD_W,
  COLUMN_LEFT,
  GEM_AT,
  GEM_SIZE,
  NAME_BAR_H,
  SIGIL_MIN_PX,
  sigilH,
  stripPlace,
  TAP_GAP,
  TAP_POKE,
  tapPlace,
} from "./SigilParts";

const css =
  readFileSync(join(process.cwd(), "src", "battlefield", "battlefield.css"), "utf-8") +
  readFileSync(join(process.cwd(), "src", "battlefield", "game.css"), "utf-8");

/** The body of the first rule whose selector is exactly [selector]. */
function rule(selector: string): string {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`(?:^|\\n|\\})\\s*${esc}\\s*\\{([^}]*)\\}`).exec(css);
  if (!m) throw new Error(`no rule ${selector}`);
  return m[1]!;
}
/** A property's card-height factor: `calc(var(--card-h) * X)` (or `var(--n, X)` inside). */
function factor(body: string, prop: string): number {
  const m = new RegExp(
    `(?:^|[;\\s])${prop}:\\s*calc\\(var\\(--card-h\\)\\s*\\*\\s*([^)]+)\\)`,
  ).exec(body);
  if (!m) throw new Error(`no ${prop} in ${body}`);
  const v = m[1]!.trim();
  const fallback = /var\(--[\w-]+,\s*(-?[\d.]+)/.exec(v);
  return Number(fallback ? fallback[1] : v);
}

// --- the boxes on one card, in px from its border box's top-left -----------

interface Box {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
const meets = (a: Box, b: Box) =>
  a.x < b.x + b.w - 1e-6 &&
  b.x < a.x + a.w - 1e-6 &&
  a.y < b.y + b.h - 1e-6 &&
  b.y < a.y + a.h - 1e-6;

/** The 1 px card border: the marks inside the card stand in its padding box. */
const BORDER = 1;
/** The pile's x N (.bf-pile): 0.07 font, line height 1, 0.22em padding; "×10" wide. */
const PILE = { left: 0.03, top: 0.155, h: 0.07 * 1.44, w: 0.07 * 3.2 };
/** The zZz's box (.bf-zz) and haste's place (.bf-haste). */
const ZZ = { left: 0.045, top: 0.145, w: 0.25, h: 0.27 };
const HASTE = { left: 0.045, top: 0.15 };
/** Another cost's corner sign (.bf-pay-sign) and the attack seal (.bf-marked-n, lifted 0.06). */
const PAY = { out: 0.081, size: 0.207 };
const SEAL = { out: 0.08, size: 0.26, lift: 0.06 };
/** The target pointer (.bf-tpointer-arrow), at most 160 px of card, and its share. */
const POINTER = { foot: 0.0781, w: 0.1719, h: 0.1094, half: 0.0859 };
const SHARE = { left: 0.11, foot: 0.06, px: 13 * 1.3 + 3 };
/** A counter's badge is wider than a sigil: the column's widest piece. */
const COUNTER_W = 0.45;

interface Combo {
  name: string;
  gem?: boolean;
  pointer?: boolean;
  share?: boolean;
  pile?: boolean;
  zzz?: boolean;
  haste?: boolean;
  strip?: boolean;
  mana?: boolean;
  column?: boolean;
  pay?: boolean;
  seal?: boolean;
}
/** Every way a tapped card's corner is shared (the owner's list, and more). */
const COMBOS: readonly Combo[] = [
  { name: "a tapped card alone" },
  { name: "paying with a land: its mana symbol and its pile's count", mana: true, pile: true },
  { name: "a land with its mana symbol and the column", mana: true, column: true },
  { name: "a spell aimed at a tapped creature: gem and pointer", gem: true, pointer: true },
  {
    name: "two targets, divided damage: gem, pointer and share",
    gem: true,
    pointer: true,
    share: true,
  },
  { name: "attacking with counters: the sword and the column", strip: true, column: true },
  { name: "attacking with haste on the turn it matters", strip: true, haste: true, column: true },
  { name: "tapped for Convoke the turn it came in: the zZz", zzz: true, column: true },
  { name: "a tapped pile with its count and the column", pile: true, column: true },
  { name: "a sacrifice pick of a tapped creature: gem and the flame sign", gem: true, pay: true },
  {
    name: "a tapped blocker chosen: gem, the shield, the seal",
    gem: true,
    strip: true,
    seal: true,
  },
  {
    name: "everything at once",
    gem: true,
    pointer: true,
    share: true,
    pile: true,
    zzz: true,
    strip: true,
    column: true,
    pay: true,
    seal: true,
  },
];

/** The boxes of a [H]-px card wearing [c], the tap mark first. */
function boxes(H: number, c: Combo): Box[] {
  const S = sigilH(H);
  const W = CARD_W * H;
  const at = tapPlace(S, Boolean(c.gem));
  const tp = Math.min(H, 160);
  const out: Box[] = [{ name: "tap mark", x: at.left * H, y: at.top * H, w: S * H, h: S * H }];
  const inside = (name: string, x: number, y: number, w: number, h: number) =>
    out.push({ name, x: BORDER + x * H, y: BORDER + y * H, w: w * H, h: h * H });
  // The name, from where it starts (--tap-clear) to the card's right.
  inside("name", at.nameClear, 0, CARD_W - at.nameClear, NAME_BAR_H);
  if (c.pile) inside("pile count", PILE.left, PILE.top, PILE.w, PILE.h);
  if (c.zzz) inside("zZz", ZZ.left, ZZ.top, ZZ.w, ZZ.h);
  if (c.haste) inside("haste", HASTE.left, HASTE.top, S, S);
  if (c.strip) {
    const s = stripPlace(1, S);
    inside("attack sword / block shield", s.left, 0.5 - S / 2, S, S);
  }
  if (c.mana) inside("mana symbol", CARD_W / 2 - 0.12, 1 - 0.18 - 0.17, 0.24, 0.17);
  if (c.column) {
    // The column never rises above its roof (a pile's lower roof; a tapped
    // card's, tapRoof): in the padding box, measured up from its foot.
    const roof = c.pile ? BADGE_ROOF_PILE : Math.min(badgeRoof(H), tapRoof(H));
    out.push({
      name: "left column (counters, sigils, +N, copy, borrowed)",
      x: BORDER + COLUMN_LEFT * H,
      y: H - BORDER - roof * H,
      w: Math.max(S, COUNTER_W) * H,
      h: (roof - 0.15) * H,
    });
  }
  if (c.gem)
    out.push({ name: "pick gem", x: GEM_AT * H, y: GEM_AT * H, w: GEM_SIZE * H, h: GEM_SIZE * H });
  if (c.pointer)
    out.push({
      name: "target pointer",
      x: W / 2 - POINTER.half * tp,
      y: -(POINTER.foot + POINTER.h) * tp,
      w: POINTER.w * tp,
      h: POINTER.h * tp,
    });
  if (c.share)
    out.push({
      name: "divided damage share",
      x: W / 2 + SHARE.left * tp,
      y: -SHARE.foot * tp - SHARE.px,
      w: 0.3 * H,
      h: SHARE.px,
    });
  if (c.pay)
    out.push({
      name: "another cost's corner sign",
      x: W + PAY.out * H - PAY.size * H,
      y: -PAY.out * H,
      w: PAY.size * H,
      h: PAY.size * H,
    });
  if (c.seal)
    out.push({
      name: "attack seal",
      x: W + SEAL.out * H - SEAL.size * H,
      y: -(SEAL.out + SEAL.lift) * H,
      w: SEAL.size * H * 1.3,
      h: SEAL.size * H * 1.2,
    });
  return out;
}

/** Every card height the supported screens draw: Normal and Compact, 1920x947 to 3840x2160. */
const HEIGHTS = [
  { width: 1920, height: 947 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
  { width: 3840, height: 2160 },
].flatMap((v) =>
  SIZE_STEPS.map((s) => ({
    at: `${v.width}x${v.height} ${s === 1 ? "Normal" : "Compact"}`,
    H: geometry(v).cardH * s,
    v,
    s,
  })),
);

// --- the board --------------------------------------------------------------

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
    tapped: true,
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
const cardOf = (c: ParentNode, id: string) =>
  c.querySelector<HTMLElement>(`button.bf-card[data-object-id="${id}"]`)!;
const placeOf = (c: ParentNode, id: string) => cardOf(c, id).parentElement!;
const tapOf = (c: ParentNode, id: string) =>
  placeOf(c, id).querySelector<HTMLElement>(":scope > .bf-tap");
const num = (el: HTMLElement, prop: string) => Number(el.style.getPropertyValue(prop));

describe("F-0211-A · the style sheets say what tapPlace says", () => {
  it("the tap mark: absolute, at --tap-left / --tap-top, over the card, sized as a sigil", () => {
    const tap = rule(".bf-tap");
    expect(tap).toMatch(/position:\s*absolute/);
    expect(tap).toMatch(/left:\s*calc\(var\(--card-h\)\s*\*\s*var\(--tap-left/);
    expect(tap).toMatch(/top:\s*calc\(var\(--card-h\)\s*\*\s*var\(--tap-top/);
    expect(tap).toMatch(/z-index:\s*var\(--inside-mid\)/);
    // The name starts after it on a tapped card (a Room's top door too).
    expect(css).toMatch(
      /\.bf-card\[data-tap-mark="true"\] \.bf-bar-top,\s*\.bf-card\[data-tap-mark="true"\] \.bf-room-top \.bf-room-bar\s*\{\s*padding-left:\s*calc\(var\(--card-h\)\s*\*\s*var\(--tap-clear/,
    );
  });

  it("the boxes the geometry reads are the style sheets' own numbers", () => {
    expect(factor(rule(".bf-bar"), "height")).toBe(NAME_BAR_H);
    const gem = rule(".bf-gem");
    expect(factor(gem, "left")).toBe(GEM_AT);
    expect(factor(gem, "top")).toBe(GEM_AT);
    expect(factor(gem, "width")).toBe(GEM_SIZE);
    const pile = css.match(
      /\.bf-pile \{[^}]*left: calc\(var\(--card-h\) \* ([\d.]+)\);\s*top: calc\(var\(--card-h\) \* ([\d.]+)\)/,
    )!;
    expect([Number(pile[1]), Number(pile[2])]).toEqual([PILE.left, PILE.top]);
    const zz = rule(".bf-zz");
    expect([
      factor(zz, "left"),
      factor(zz, "top"),
      factor(zz, "width"),
      factor(zz, "height"),
    ]).toEqual([ZZ.left, ZZ.top, ZZ.w, ZZ.h]);
    const haste = css.match(
      /\.bf-haste \{\s*position: absolute;\s*left: calc\(var\(--card-h\) \* ([\d.]+)\);\s*top: calc\(var\(--card-h\) \* ([\d.]+)\)/,
    )!;
    expect([Number(haste[1]), Number(haste[2])]).toEqual([HASTE.left, HASTE.top]);
    const pay = rule(".bf-pay-sign");
    expect([factor(pay, "right"), factor(pay, "width")]).toEqual([-PAY.out, PAY.size]);
    const seal = rule(".bf-marked-n");
    expect([factor(seal, "right"), factor(seal, "width")]).toEqual([-SEAL.out, SEAL.size]);
    const arrow = rule(".bf-tpointer-arrow");
    expect(arrow).toContain(`bottom: calc(100% + var(--tp-h) * ${POINTER.foot})`);
    expect(arrow).toContain(`width: calc(var(--tp-h) * ${POINTER.w})`);
    expect(arrow).toContain(`height: calc(var(--tp-h) * ${POINTER.h})`);
    expect(rule(".bf-tpointer")).toContain("min(var(--card-h), 160px)");
    const share = rule(".bf-tpointer-share");
    expect(share).toContain(`left: calc(50% + var(--tp-h) * ${SHARE.left})`);
    expect(share).toContain(`bottom: calc(100% + var(--tp-h) * ${SHARE.foot})`);
  });
});

describe("F-0211-B · the tap mark never covers another mark", () => {
  for (const { at, H } of HEIGHTS)
    it(`${at} (a ${H.toFixed(1)} px card): every combination`, () => {
      for (const combo of COMBOS) {
        const [tap, ...rest] = boxes(H, combo);
        for (const other of rest)
          expect(meets(tap!, other), `${combo.name}: the tap mark meets the ${other.name}`).toBe(
            false,
          );
        // Never under 20 px.
        expect(tap!.w).toBeGreaterThanOrEqual(SIGIL_MIN_PX - 1e-9);
        // Sharing the corner: just right of the gem, on the same top edge.
        if (combo.gem) {
          const gem = rest.find((b) => b.name === "pick gem")!;
          expect(tap!.x - (gem.x + gem.w)).toBeCloseTo(TAP_GAP * H, 6);
        } else expect(tap!.x).toBeCloseTo(COLUMN_LEFT * H, 6);
        // It stays on the card's own width.
        expect(tap!.x + tap!.w).toBeLessThanOrEqual(CARD_W * H);
      }
    });

  it("on the smallest cards the column's top steps down below the tap mark (drawn)", () => {
    // Under 100 px (a 1920x947 to 1920x1000 window, Compact) the 20 px tap
    // mark reaches below the name bar: off a tapped card the roof is
    // badgeRoof's, tapped it is tapRoof's, lower.
    for (const small of [89.7, 91]) expect(tapRoof(small)).toBeLessThan(badgeRoof(small));
    // On a card 100 px and taller badgeRoof already keeps below the tap mark.
    for (const big of [102.3, 135, 180, 270])
      expect(tapRoof(big)).toBeGreaterThanOrEqual(badgeRoof(big) - 1e-9);
    // A 91 px card with three sigils: all three stand untapped; tapped, the
    // third would reach past the tap mark's foot, so two fold into "+2".
    const H = 91;
    const keywords = ["Flying", "Deathtouch", "Lifelink"];
    const column = (tapped: boolean) => {
      const view = render(
        <CardBadges
          card={{ keywords }}
          pile={false}
          room={{ pile: false, mana: false, state: false, zzz: false, tapped }}
          drawnH={H}
        />,
      );
      const sigil = num(view.container.querySelector<HTMLElement>(".bf-badges")!, "--sigil-h");
      let top = 0;
      const tops = [...view.container.querySelectorAll<HTMLElement>(".bf-badge-at")].map((at) => {
        const below = Number(/\* (-?[0-9.]+)\)/.exec(at.style.marginBottom)![1]);
        top = top + below + sigil;
        return top;
      });
      const more = view.container.querySelector(".bf-badge-more .bf-badge-n")?.textContent ?? null;
      view.unmount();
      return { top: Math.max(...tops), more };
    };
    const upright = column(false);
    const tapped = column(true);
    expect(upright.more).toBeNull();
    expect(upright.top).toBeLessThanOrEqual(badgeRoof(H) + 1e-6);
    expect(tapped.more).toBe("+2");
    expect(tapped.top).toBeLessThanOrEqual(tapRoof(H) + 1e-6);
  });

  it("the name starts after the tap mark, with the gem and without", () => {
    for (const { H } of HEIGHTS)
      for (const gem of [false, true]) {
        const at = tapPlace(sigilH(H), gem);
        expect(at.nameClear).toBeCloseTo(at.left + sigilH(H) + TAP_GAP, 9);
        // Some of the name is still seen.
        expect(CARD_W - at.nameClear).toBeGreaterThan(0.2);
      }
  });

  it("it rises at most TAP_POKE above its card; a taller sigil on a small card reaches lower", () => {
    for (const { H } of HEIGHTS) {
      const S = sigilH(H);
      const at = tapPlace(S, false);
      expect(at.top).toBeGreaterThanOrEqual(-TAP_POKE - 1e-9);
      // Its foot on the name bar's foot when it can be.
      if (S - NAME_BAR_H <= TAP_POKE) expect(at.top + S).toBeCloseTo(NAME_BAR_H, 9);
    }
  });

  it("tilted 5 degrees, it stays clear of the power and toughness of the card in the line above", () => {
    const t = (TAPPED_TILT * Math.PI) / 180;
    for (const { at, H, v, s } of HEIGHTS) {
      const g = geometry(v);
      const gap = (g.linePitch - g.cardH) * s;
      const S = sigilH(H);
      const place = tapPlace(S, false);
      // The tile's painted outline (SigilTile's oct(1): a 120 box, corners
      // cut 26 at 1 in), turned about the card's TAPPED_ORIGIN.
      const ox = TAPPED_ORIGIN.x * CARD_W * H;
      const oy = TAPPED_ORIGIN.y * H;
      const a = 1 / 120;
      const cut = 26 / 120;
      const b = 1 - a;
      const outline = [
        [a + cut, a],
        [b - cut, a],
        [b, a + cut],
        [a, a + cut],
      ];
      const tops = outline.map(([u, w]) => {
        const dx = (place.left + u! * S) * H - ox;
        const dy = (place.top + w! * S) * H - oy;
        return oy + dx * Math.sin(t) + dy * Math.cos(t);
      });
      const highest = Math.min(...tops);
      // The card above's bottom bar holds its size on the left: its text box
      // (0.075 tall, centred in the 0.132 bar) clear of the bar's foot; with
      // "Bigger text" (1.25 em) the box reaches lower, its digits' ink still
      // 0.1 em above the box's foot (line height 1).
      const textFoot = ((NAME_BAR_H - 0.075) / 2) * H;
      const bigInkFoot = ((NAME_BAR_H - 0.075 * 1.25) / 2 + 0.1 * 0.075 * 1.25) * H;
      expect(-highest - gap, at).toBeLessThan(textFoot);
      expect(-highest - gap, at).toBeLessThan(bigInkFoot);
    }
  });
});

describe("F-0211-C · on the board", () => {
  it("every tapped card wears the tap mark top-left; nothing in the middle but attacking or blocking", () => {
    const alone = permanent({});
    const attacker = permanent({ attacking: true, counters: [{ name: "P1P1", count: 2 }] });
    const blocker = permanent({ seat: 2, blocking: true });
    const land = permanent({
      name: "Plains",
      kind: "land",
      types: "Basic Land — Plains",
      makes: ["W"],
      power: null,
      toughness: null,
    });
    const sick = permanent({ sick: true });
    const hasty = permanent({ hasty: true, keywords: ["Haste"], attacking: true });
    const crowded = permanent({
      keywords: [
        "Flying",
        "First strike",
        "Deathtouch",
        "Lifelink",
        "Trample",
        "Vigilance",
        "Hexproof",
      ],
      copy: true,
      counters: [{ name: "P1P1", count: 1 }],
    });
    const faceDown = permanent({ faceDown: true, known: true, name: "Morph" });
    const upright = permanent({ tapped: false });
    const all = [alone, attacker, blocker, land, sick, hasty, crowded, faceDown, upright];
    const c = render(
      <Board battlefield={all} hand={[]} viewerSeat={1} artUrl={(a) => a} />,
    ).container;
    for (const card of all.filter((x) => x.tapped)) {
      const tap = tapOf(c, card.id);
      expect(tap, card.name).not.toBeNull();
      expect(tap!.dataset["tapAt"]).toBe("corner");
      const h = num(tap!, "--sigil-h");
      expect(num(tap!, "--tap-left")).toBeCloseTo(tapPlace(h, false).left, 4);
      expect(num(tap!, "--tap-top")).toBeCloseTo(tapPlace(h, false).top, 4);
      expect(num(cardOf(c, card.id), "--tap-clear")).toBeCloseTo(tapPlace(h, false).nameClear, 4);
      // The middle never holds tapped.
      const strip = cardOf(c, card.id).querySelector<HTMLElement>(".bf-strip");
      expect(strip?.dataset["strip"] ?? "").not.toContain("tapped");
      expect(cardOf(c, card.id).querySelector("[data-sigil='tapped']")).toBeNull();
      // It turns with its card: the same wrapper as the card, its gem and pointer.
      expect(tap!.parentElement).toBe(cardOf(c, card.id).parentElement);
    }
    expect(cardOf(c, attacker.id).querySelector<HTMLElement>(".bf-strip")!.dataset["strip"]).toBe(
      "attacking",
    );
    expect(cardOf(c, blocker.id).querySelector<HTMLElement>(".bf-strip")!.dataset["strip"]).toBe(
      "blocking",
    );
    expect(cardOf(c, alone.id).querySelector(".bf-strip")).toBeNull();
    // Their card too: the tapped state is public.
    expect(cardOf(c, blocker.id).dataset["controller"]).toBe("opponent");
    // Untapped: no tap mark, no name clearance.
    expect(tapOf(c, upright.id)).toBeNull();
    expect(cardOf(c, upright.id).style.getPropertyValue("--tap-clear")).toBe("");
  });

  it("with a gem in the corner it stands just right of it: number, tick and the damage gem", () => {
    const target = permanent({ name: "Savannah Lions" });
    const chosen = permanent({ name: "Thraben Inspector" });
    const damaged = permanent({ name: "Hill Giant" });
    const c = render(
      <Board
        battlefield={[target, chosen]}
        hand={[]}
        viewerSeat={1}
        artUrl={(a) => a}
        gems={new Map([[target.id, 1]])}
        chosenTargets={new Set([chosen.id])}
      />,
    ).container;
    for (const id of [target.id, chosen.id]) {
      const tap = tapOf(c, id)!;
      expect(placeOf(c, id).querySelector(":scope > .bf-gem")).not.toBeNull();
      expect(tap.dataset["tapAt"]).toBe("after-gem");
      const h = num(tap, "--sigil-h");
      expect(num(tap, "--tap-left")).toBeCloseTo(GEM_AT + GEM_SIZE + TAP_GAP, 4);
      expect(num(cardOf(c, id), "--tap-clear")).toBeCloseTo(tapPlace(h, true).nameClear, 4);
    }
    // The chosen target wears the pointer too, over the same wrapper.
    expect(placeOf(c, chosen.id).querySelector(".bf-tpointer")).not.toBeNull();
    const dmg = render(
      <GemTone.Provider value="damage">
        <Board
          battlefield={[damaged]}
          hand={[]}
          viewerSeat={1}
          artUrl={(a) => a}
          gems={new Map([[damaged.id, 3]])}
        />
      </GemTone.Provider>,
    ).container;
    expect(placeOf(dmg, damaged.id).querySelector(".bf-gem-damage")).not.toBeNull();
    expect(tapOf(dmg, damaged.id)!.dataset["tapAt"]).toBe("after-gem");
  });

  it("paying: the gold edge and the tap mark, no TAP corner sign; another cost keeps its sign", () => {
    const land = permanent({
      name: "Mountain",
      kind: "land",
      types: "Basic Land — Mountain",
      makes: ["R"],
      power: null,
      toughness: null,
    });
    const victim = permanent({});
    const tapMark: PayMark = {
      word: "TAP",
      tone: "tap",
      lean: false,
      actionId: `unpick:${land.id}`,
      mana: true,
    };
    const sac: PayMark = {
      word: "SACRIFICE",
      tone: "sacrifice",
      lean: false,
      actionId: `unpick:${victim.id}`,
      mana: false,
    };
    const picks = new Map<string, PayMark>([
      [land.id, tapMark],
      [victim.id, sac],
    ]);
    const onPick = vi.fn();
    const c = render(
      <Board
        battlefield={[land, victim]}
        hand={[]}
        viewerSeat={1}
        artUrl={(a) => a}
        payPicks={picks}
        gems={new Map([[victim.id, 1]])}
        onPick={onPick}
      />,
    ).container;
    expect(cardOf(c, land.id).className).toContain("bf-pay-tap");
    expect(placeOf(c, land.id).querySelector(".bf-pay-sign")).toBeNull();
    expect(c.querySelector('.bf-pay-sign[data-sign="tap"]')).toBeNull();
    expect(tapOf(c, land.id)!.dataset["tapAt"]).toBe("corner");
    // The flame stays on the top-right; the tap mark sits right of the gem.
    expect(
      placeOf(c, victim.id).querySelector(':scope > .bf-pay-sign[data-sign="sacrifice"]'),
    ).not.toBeNull();
    expect(tapOf(c, victim.id)!.dataset["tapAt"]).toBe("after-gem");
    // A click on the tap mark is the card's own click.
    fireEvent.click(tapOf(c, land.id)!);
    expect(onPick).toHaveBeenCalledWith(land.id, [land.id]);
  });

  it("picked to tap (it leans, not tapped yet: Convoke, a tap cost) wears the same tap mark", () => {
    const hero = permanent({ name: "Benalish Hero", tapped: false });
    const goat = permanent({ name: "Mountain Goat", tapped: false });
    const lean: PayMark = {
      word: "TAP",
      tone: "tap",
      lean: true,
      actionId: `unpick:${hero.id}`,
      mana: false,
    };
    const sac: PayMark = { ...lean, word: "SACRIFICE", tone: "sacrifice", lean: false };
    const onPick = vi.fn();
    const c = render(
      <Board
        battlefield={[hero, goat]}
        hand={[]}
        viewerSeat={1}
        artUrl={(a) => a}
        payPicks={
          new Map<string, PayMark>([
            [hero.id, lean],
            [goat.id, { ...sac, actionId: `unpick:${goat.id}` }],
          ])
        }
        onPick={onPick}
      />,
    ).container;
    expect(cardOf(c, hero.id).dataset["tapped"]).toBe("false");
    expect(cardOf(c, hero.id).dataset["tapMark"]).toBe("true");
    expect(tapOf(c, hero.id)!.dataset["tapAt"]).toBe("corner");
    expect(num(cardOf(c, hero.id), "--tap-clear")).toBeGreaterThan(0);
    expect(placeOf(c, hero.id).querySelector(".bf-pay-sign")).toBeNull();
    // Picked to sacrifice, untapped: no tap mark (its flame says it).
    expect(tapOf(c, goat.id)).toBeNull();
    expect(cardOf(c, goat.id).dataset["tapMark"]).toBeUndefined();
    fireEvent.click(tapOf(c, hero.id)!);
    expect(onPick).toHaveBeenCalledWith(hero.id, [hero.id]);
  });

  it("the hand fan wears none (a card in a hand is never tapped)", () => {
    const inHand = permanent({
      name: "Lightning Bolt",
      kind: "instant",
      types: "Instant",
      power: null,
      toughness: null,
    });
    const c = render(
      <Board battlefield={[]} hand={[inHand]} viewerSeat={1} artUrl={(a) => a} />,
    ).container;
    expect(c.querySelector(".bf-tap")).toBeNull();
  });
});

describe("F-0211-D · the tap mark is a sigil", () => {
  it("the grey tapped rim, never gold; at least 20 px; its note when pointed at", () => {
    const holder = document.body.appendChild(document.createElement("div"));
    holder.className = "gs-popouts";
    const card = permanent({});
    const c = render(
      <Board battlefield={[card]} hand={[]} viewerSeat={1} artUrl={(a) => a} />,
    ).container;
    const tap = tapOf(c, card.id)!;
    const sigil = tap.querySelector<HTMLElement>(".bf-mark")!;
    expect(sigil.dataset["sigil"]).toBe("tapped");
    expect(sigil.dataset["rim"]).toBe("tapped");
    expect(sigil.className).toContain("bf-rim-tapped");
    expect(num(tap, "--sigil-h")).toBeGreaterThanOrEqual(0.17 - 1e-9);
    expect(tap.textContent).toBe("");
    fireEvent.pointerEnter(tap, { pointerType: "mouse" });
    const note = document.querySelector(".gs-popouts .bf-sigil-note");
    expect(note?.textContent).toContain("Tapped");
    fireEvent.pointerLeave(tap, { pointerType: "mouse" });
    expect(document.querySelector(".gs-popouts .bf-sigil-note")).toBeNull();
  });
});
