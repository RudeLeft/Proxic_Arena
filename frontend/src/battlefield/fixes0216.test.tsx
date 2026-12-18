// @vitest-environment jsdom

// Spec 0216 (Phase 12 Decision 91, Canvas 38) -- four small looks.
//
// F-0216-A  Q1, the six fades spec 0209 found: no stack or casting card goes
//           see-through. F1 a stack card with nothing flying it in slides in
//           solid; F2 a stack card under its own flying copy switches at
//           once (no opacity ease); F3 a casting card with no place to rise
//           from rises solid, and one cast from a pile rises solid from its
//           tile; F4 out of the hand, solid; F5 and F6 a spell gone before it
//           was shown glides, solid, to its owner's graveyard (or exile) tile,
//           and with no tile is gone at once. The gate's PENDING list is
//           empty.
// F-0216-B  Q2 A, a nearly empty library: a light violet edge and number at
//           3 or fewer, the full violet when empty, no gold; the graveyard and
//           exile "playable" gold stays.
// F-0216-C  Q3 A, combat on the act button: attack orange with the dark sword,
//           block blue with the light shield, never red.
// F-0216-D  Q4 A, the "seen" eye: the cut-corner mark tile with a bone rim,
//           no ring, never gold, never under 20 px, on your hand card's
//           top-left and their hand card's bottom-left, never over the hand's
//           pick gem nor any other mark, the bar starting after it.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { withLookTokens } from "./lookTokens";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Snapshot, SnapshotCard } from "../match";
import { Board, type BoardHandCard } from "./Board";
import { CastingCard, CastingFlight, FLIGHT_END_OPACITY } from "./CastingCard";
import DevCatalogPage from "./catalog/DevCatalogPage";
import { snapshot } from "./catalog/madeUp";
import { castGoneTile, combatTone, libraryWarning } from "./GameScreen";
import { geometry, SIZE_STEPS, type Box } from "./layout";
import { anchors, boxAt } from "./motion";
import { RIM_COLOUR, SIGILS } from "./sigils";
import {
  CARD_W,
  GEM_SIZE,
  HAND_GEM_LEFT,
  NAME_BAR_H,
  SIGIL_MIN_PX,
  seenPlace,
  sigilH,
  TAP_GAP,
  TAP_POKE,
} from "./SigilParts";

const here = join(process.cwd(), "src", "battlefield");
const BOARD_CSS = withLookTokens(readFileSync(join(here, "battlefield.css"), "utf-8"));
const GAME_CSS = withLookTokens(readFileSync(join(here, "game.css"), "utf-8"));
const noComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

/** The body of the first rule whose selector is exactly [selector]. */
function rule(css: string, selector: string): string {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`(?:^|\\n|\\})\\s*${esc}\\s*\\{([^}]*)\\}`).exec(noComments(css));
  if (!m) throw new Error(`no rule ${selector}`);
  return m[1]!;
}
/** Every rule body for exactly [selector]. */
function rules(css: string, selector: string): string[] {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return [
    ...noComments(css).matchAll(new RegExp(`(?:^|\\n|\\})\\s*${esc}\\s*\\{([^}]*)\\}`, "g")),
  ].map((m) => m[1]!);
}
/** A keyframes block's body. */
function keyframes(css: string, name: string): string {
  const t = noComments(css);
  const at = t.indexOf(`@keyframes ${name} {`);
  if (at < 0) throw new Error(`no keyframes ${name}`);
  let depth = 0;
  for (let i = t.indexOf("{", at); i < t.length; i++) {
    if (t[i] === "{") depth += 1;
    else if (t[i] === "}" && --depth === 0) return t.slice(at, i + 1);
  }
  throw new Error(`unclosed keyframes ${name}`);
}

// --- recorded Web Animations --------------------------------------------------

interface Recorded {
  element: Element;
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
}
let animations: Recorded[] = [];
const size = { width: 1920, height: 1080 };
beforeEach(() => {
  animations = [];
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(size.width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(size.height);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("fetch", () => Promise.resolve({ ok: false }));
  // Motion on: the casting card's movements obey the setting (spec 0238).
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  Element.prototype.animate = function (this: Element, frames: Keyframe[], options: unknown) {
    animations.push({
      element: this,
      frames,
      options: (typeof options === "number" ? { duration: options } : options) as never,
    });
    return {
      cancel() {},
      finish() {},
      commitStyles() {},
      onfinish: null,
      oncancel: null,
      playState: "running",
      currentTime: 0,
      effect: { getComputedTiming: () => ({ endTime: 0, iterations: 1 }) },
    } as unknown as Animation;
  };
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (Element.prototype as { animate?: unknown }).animate;
});

const g = geometry(size);
const bolt = {
  id: "card:54",
  seat: 1,
  owner: 1,
  name: "Lightning Bolt",
  kind: "other",
  types: "Instant",
  tapped: false,
  faceDown: false,
  known: true,
  manaCost: "{R}",
} as unknown as SnapshotCard;
const place: Box = { x: 1300, y: 300, w: 180, h: 252, scale: 1.4, rotation: 0, z: 0 };
const castAt = (c: HTMLElement) => c.querySelector<HTMLElement>(".gs-cast")!;
const ownAnimations = (el: Element) => animations.filter((a) => a.element === el);
const centreOf = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

describe("F-0216-A · Q1: no stack or casting card goes see-through", () => {
  it("F1: a stack card with nothing flying it in slides in solid (bf-stack-in moves, never fades)", () => {
    const k = keyframes(BOARD_CSS, "bf-stack-in");
    expect(k).not.toMatch(/opacity/);
    expect(k).toMatch(/translate:\s*24px 0/);
    expect(rules(BOARD_CSS, ".bf-stack-slot").some((r) => /animation:\s*bf-stack-in/.test(r))).toBe(
      true,
    );
  });

  it("F2: a stack card under its own flying copy switches at once: the slot eases only its place", () => {
    for (const body of rules(BOARD_CSS, ".bf-stack-slot"))
      // Spec 0238 -- with reduced motion it goes to its place at once (`none`).
      if (/transition/.test(body) && !/transition:\s*none/.test(body)) {
        expect(body).toMatch(/transition:\s*transform/);
        expect(body).not.toMatch(/opacity|\ball\b/);
      }
  });

  it("F3: a casting card with no place to rise from rises a little, solid (gs-cast-in moves, never fades)", () => {
    const k = keyframes(GAME_CSS, "gs-cast-in");
    expect(k).not.toMatch(/opacity/);
    expect(k).toMatch(/transform:\s*translateY\(24px\)/);
  });

  it("F3, F4: out of the hand or a pile's tile it rises solid the whole way", () => {
    const from: Box = { x: 900, y: 950, w: 90, h: 126, scale: 1, rotation: 0, z: 0 };
    const c = render(
      <CastingCard
        card={bolt}
        geometry={g}
        box={place}
        from={from}
        owing={null}
        artUrl={(a) => a}
      />,
    ).container;
    const [rise] = ownAnimations(castAt(c));
    expect(rise).toBeTruthy();
    expect(String(rise!.frames[0]!.transform)).toMatch(/^translate\(/);
    expect(rise!.frames.map((f) => f.opacity)).toEqual([1, 1]);
  });

  it("F3 fix: a card rising from a place has the CSS rise off, so the Web Animation moves it from its first frame", () => {
    // A CSS animation made in the same frame overrides a script one on
    // transform: with gs-cast-in on, a library cast (Panglacial Wurm) was
    // first drawn at its resting place, 826 px from the Library tile (CI).
    const from: Box = { x: 40, y: 900, w: 90, h: 126, scale: 1, rotation: 0, z: 0 };
    const rising = castAt(
      render(
        <CastingCard
          card={bolt}
          geometry={g}
          box={place}
          from={from}
          owing={null}
          artUrl={(a) => a}
        />,
      ).container,
    );
    expect(rising.classList.contains("gs-cast-rise")).toBe(true);
    const still = castAt(
      render(
        <CastingCard
          card={{ ...bolt, id: "card:77" }}
          geometry={g}
          box={place}
          from={null}
          owing={null}
          artUrl={(a) => a}
        />,
      ).container,
    );
    expect(still.classList.contains("gs-cast-rise")).toBe(false);
    // Kept for the card's life: `from` goes null once the target is picked,
    // and taking the class off would start the CSS rise again mid-payment
    // (CI: Victim of Night dipped 18 px and shrank while its Swamps were paid).
    const kept = render(
      <CastingCard
        card={{ ...bolt, id: "card:78" }}
        geometry={g}
        box={place}
        from={from}
        owing={null}
        artUrl={(a) => a}
      />,
    );
    kept.rerender(
      <CastingCard
        card={{ ...bolt, id: "card:78" }}
        geometry={g}
        box={place}
        from={null}
        owing={null}
        artUrl={(a) => a}
      />,
    );
    expect(castAt(kept.container).classList.contains("gs-cast-rise")).toBe(true);
    // Every rule that names gs-cast-rise turns the CSS animation off.
    const off = rules(GAME_CSS, ".gs-cast.gs-cast-rise");
    expect(off.length).toBeGreaterThan(0);
    expect(off.join("\n")).toMatch(/animation:\s*none/);
  });

  it("F5: your spell gone before it was shown glides, solid, onto your graveyard tile", () => {
    const gone = boxAt(anchors(g)["viewer:graveyard"], g);
    const onDone = vi.fn();
    const c = render(
      <CastingCard
        card={bolt}
        geometry={g}
        box={place}
        from={null}
        owing={null}
        artUrl={(a) => a}
        leave={{
          key: 1,
          to: null,
          gone,
          reveal: false,
          landing: false,
          fromOffset: null,
          onDone,
        }}
      />,
    ).container;
    const glides = ownAnimations(castAt(c));
    expect(glides).toHaveLength(1);
    const frames = glides[0]!.frames;
    expect(frames.every((f) => f.opacity === 1 || f.opacity === FLIGHT_END_OPACITY)).toBe(true);
    const end = String(frames.at(-1)!.transform);
    const dx = centreOf(gone).x - centreOf(place).x;
    const dy = centreOf(gone).y - centreOf(place).y;
    expect(end).toContain(`translate(${dx}px, ${dy}px)`);
    expect(end).toContain(`scale(${gone.h / place.h})`);
    expect(onDone).not.toHaveBeenCalled();
  });

  it("F5: with no tile to go to it is gone at once, never faded", () => {
    const onDone = vi.fn();
    const c = render(
      <CastingCard
        card={bolt}
        geometry={g}
        box={place}
        from={null}
        owing={null}
        artUrl={(a) => a}
        leave={{ key: 1, to: null, reveal: false, landing: false, fromOffset: null, onDone }}
      />,
    ).container;
    expect(ownAnimations(castAt(c))).toHaveLength(0);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("F6: the other player's card, turned over, glides solid to their graveyard tile", () => {
    vi.useFakeTimers();
    try {
      const gone = boxAt(anchors(g)["opponent:graveyard"], g);
      const c = render(
        <CastingFlight
          card={{ ...bolt, seat: 2, owner: 2 }}
          geometry={g}
          box={place}
          to={null}
          gone={gone}
          reveal
          artUrl={(a) => a}
          onDone={() => {}}
        />,
      ).container;
      vi.runAllTimers();
      const own = ownAnimations(c.firstElementChild!);
      expect(own).toHaveLength(1);
      expect(own[0]!.frames.every((f) => f.opacity === 1)).toBe(true);
      const dy = centreOf(gone).y - centreOf(place).y;
      expect(String(own[0]!.frames.at(-1)!.transform)).toContain(`${dy}px)`);
    } finally {
      vi.useRealTimers();
    }
  });

  it("F5/F6: where the card went, from the board -- its owner's graveyard or exile, or nothing", () => {
    const board = (over: Partial<Snapshot>) => snapshot({ seat: 1, ...over });
    const tile = (id: "viewer:graveyard" | "viewer:exile" | "opponent:graveyard") =>
      boxAt(anchors(g)[id], g);
    expect(castGoneTile(bolt, board({ graveyard: [bolt] }), g)).toEqual(tile("viewer:graveyard"));
    expect(castGoneTile(bolt, board({ exile: [bolt] }), g)).toEqual(tile("viewer:exile"));
    const theirs = { ...bolt, seat: 2, owner: 2 } as SnapshotCard;
    expect(castGoneTile(theirs, board({ graveyard: [theirs] }), g)).toEqual(
      tile("opponent:graveyard"),
    );
    expect(
      castGoneTile(
        bolt,
        board({
          moves: [
            { card: bolt.id, from: { zone: "stack", seat: 1 }, to: { zone: "exile", seat: 1 } },
          ] as never,
        }),
        g,
      ),
    ).toEqual(tile("viewer:exile"));
    // A cancelled cast back in the hand: nowhere on the plate.
    expect(castGoneTile(bolt, board({}), g)).toBeNull();
  });

  it("the gate's PENDING list is empty: none of the six comes back", () => {
    const gate = readFileSync(join(process.cwd(), "..", "ci", "check-stack-fades.mjs"), "utf-8");
    expect(gate).toMatch(/export const PENDING = Object\.freeze\(\[\]\);/);
  });
});

describe("F-0216-B · Q2 A: a nearly empty library is light violet, never gold", () => {
  it("3 or fewer: the light violet edge and number; empty: the full violet", () => {
    expect(libraryWarning(4)).toBeNull();
    expect(libraryWarning(3)).toBe("low");
    expect(libraryWarning(0)).toBe("empty");
    const low = rule(GAME_CSS, ".gs-zone-low");
    expect(low).toContain("border-color: var(--c-lose-text);");
    expect(low).toMatch(/rgb\(var\(--c-lose-rgb\)/);
    expect(rule(GAME_CSS, ".gs-zone-low .gs-zone-n")).toContain("color: var(--c-lose-text);");
    for (const body of [low, rule(GAME_CSS, ".gs-zone-low .gs-zone-n")])
      expect(body).not.toMatch(/gold/);
    const empty = rule(GAME_CSS, ".gs-zone-empty");
    expect(empty).toContain("border-color: var(--c-lose);");
    expect(rule(GAME_CSS, ".gs-zone-empty .gs-zone-n")).toContain("color: var(--c-lose-text);");
  });

  it("the graveyard and exile tiles' 'playable from here' gold stays", () => {
    expect(GAME_CSS).toMatch(/\.gs-zone-playable[^{]*\{[^}]*gold/);
  });
});

describe("F-0216-C · Q3 A: attack orange, block blue, never red", () => {
  it("the tone by what is being chosen", () => {
    expect(combatTone("declareAttackers")).toBe("gs-act-attack");
    expect(combatTone("declareBlockers")).toBe("gs-act-block");
  });

  it("the attack button: orange edge, orange coin, the dark sword", () => {
    expect(rule(GAME_CSS, ".gs-act-combat.gs-act-attack")).toContain(
      "border-color: var(--c-attack);",
    );
    expect(rule(GAME_CSS, ".gs-act-combat.gs-act-attack .gs-coin")).toMatch(
      /linear-gradient\(180deg, var\(--c-attack\), var\(--c-orange-\d+\)\)/,
    );
    expect(rule(GAME_CSS, ".gs-act-combat.gs-act-attack .gs-coin svg path")).toContain(
      "stroke: var(--c-attack-ink);",
    );
  });

  it("the block button: blue edge, blue coin, the light shield", () => {
    expect(rule(GAME_CSS, ".gs-act-combat.gs-act-block")).toContain(
      "border-color: var(--c-block);",
    );
    expect(rule(GAME_CSS, ".gs-act-combat.gs-act-block .gs-coin")).toMatch(
      /linear-gradient\(180deg, var\(--c-block\), var\(--c-blue-\d+\)\)/,
    );
    expect(rule(GAME_CSS, ".gs-act-combat.gs-act-block .gs-coin svg path")).toContain(
      "stroke: var(--c-block-ink);",
    );
  });

  it("no combat button rule reads red or the other player's colour", () => {
    const t = noComments(GAME_CSS);
    for (const m of t.matchAll(/([^{}]*\.gs-act-combat[^{}]*)\{([^}]*)\}/g))
      expect(m[2], m[1]).not.toMatch(/--c-red|--c-theirs/);
  });
});

describe("F-0216-D · Q4 A: the seen eye on the mark tile", () => {
  it("is a state sigil with the bone rim: never gold, never theirs", () => {
    expect(SIGILS.seen.rim).toBe("bone");
    expect(SIGILS.seen.group).toBeNull();
    expect(RIM_COLOUR.bone).not.toMatch(/gold/);
    const seen = rule(BOARD_CSS, ".bf-seen");
    expect(seen).toMatch(/left:\s*calc\(var\(--card-h\)\s*\*\s*var\(--seen-left/);
    expect(seen).toMatch(/top:\s*calc\(var\(--card-h\)\s*\*\s*var\(--seen-edge/);
    expect(seen).not.toMatch(/border|radius|gold|theirs/);
  });

  it("the hand's gem box is the style sheet's (.bf-gem-top: left 50%, half the gem back)", () => {
    const top = rule(GAME_CSS, ".bf-gem-top");
    expect(top).toContain("left: 50%;");
    expect(top).toContain(`margin-left: calc(var(--card-h) * -${GEM_SIZE / 2});`);
    expect(HAND_GEM_LEFT).toBeCloseTo(CARD_W / 2 - GEM_SIZE / 2, 6);
  });

  // Every card height drawn at the supported screens (Normal and Compact),
  // the smallest card the table draws (90 px) and bigger reading cards.
  const heights = [
    ...[
      { width: 1920, height: 947 },
      { width: 1920, height: 1080 },
      { width: 2560, height: 1440 },
      { width: 3840, height: 2160 },
    ].flatMap((v) => SIZE_STEPS.map((s) => geometry(v).cardH * s)),
    90,
    116,
    300,
    480,
  ];
  for (const H of heights)
    it(`a ${H.toFixed(1)} px card: at least 20 px, clear of the gem, inside the corner, the bar after it`, () => {
      const h = sigilH(H);
      const at = seenPlace(h);
      expect(h * H).toBeGreaterThanOrEqual(SIGIL_MIN_PX - 1e-9);
      // Its right edge short of the hand's pick gem, by TAP_GAP.
      expect(at.left + h).toBeLessThanOrEqual(HAND_GEM_LEFT - TAP_GAP + 1e-9);
      // In the name bar's band, poking out at most TAP_POKE.
      expect(at.edge).toBeGreaterThanOrEqual(-TAP_POKE - 1e-9);
      expect(at.edge + h).toBeLessThanOrEqual(Math.max(NAME_BAR_H, h - TAP_POKE) + 1e-9);
      // Never further out to the side than the old round sign (0.081).
      expect(at.left).toBeGreaterThanOrEqual(-0.081);
      expect(at.clear).toBeCloseTo(at.left + h + TAP_GAP, 9);
    });

  const hand = (over: Partial<BoardHandCard>): BoardHandCard => ({
    id: "card:40",
    name: "Lightning Bolt",
    kind: "instant",
    types: "Instant",
    power: null,
    toughness: null,
    art: null,
    manaCost: "{R}",
    ...over,
  });

  it("on the board: your seen card wears the eye top left, the bar after it; a gem beside it, never under", () => {
    const c = render(
      <Board
        battlefield={[]}
        hand={[hand({ seen: true }), hand({ id: "card:41" })]}
        viewerSeat={1}
        artUrl={(a) => a}
        gems={new Map([["card:40", 1]])}
      />,
    ).container;
    const card = c.querySelector<HTMLElement>('button[data-object-id="card:40"]')!;
    const slot = card.parentElement!;
    const eye = slot.querySelector<HTMLElement>(":scope > .bf-seen")!;
    expect(eye.dataset["sign"]).toBe("seen");
    expect(eye.classList).toContain("bf-seen-top-left");
    expect(eye.querySelector('.bf-mark[data-sigil="seen"][data-rim="bone"]')).not.toBeNull();
    // Not the round, white-ringed pay sign.
    expect(slot.querySelector(".bf-pay-sign")).toBeNull();
    // No tap mark and no target pointer on a hand card.
    expect(slot.querySelector(".bf-tap, .bf-tpointer")).toBeNull();
    // The gem holds the top middle; the eye stays left of it.
    expect(slot.querySelector(":scope > .bf-gem")).not.toBeNull();
    const h = Number(eye.style.getPropertyValue("--sigil-h"));
    expect(Number(eye.style.getPropertyValue("--seen-left")) + h).toBeLessThanOrEqual(
      HAND_GEM_LEFT - TAP_GAP + 1e-4,
    );
    expect(card.dataset["seenMark"]).toBe("top-left");
    expect(Number(card.style.getPropertyValue("--seen-clear"))).toBeCloseTo(seenPlace(h).clear, 4);
    const other = c.querySelector<HTMLElement>('button[data-object-id="card:41"]')!;
    expect(other.parentElement!.querySelector(".bf-seen")).toBeNull();
    expect(other.dataset["seenMark"]).toBeUndefined();
  });

  it("on the board: their card revealed to you wears it bottom left (its top is off the screen)", () => {
    const c = render(
      <Board
        battlefield={[]}
        hand={[]}
        opponentHand={[
          {
            id: "card:50",
            shown: { ...hand({ id: "card:50" }), seen: true },
          },
        ]}
        viewerSeat={1}
        artUrl={(a) => a}
      />,
    ).container;
    const card = c.querySelector<HTMLElement>('button[data-object-id="card:50"]')!;
    const eye = card.parentElement!.querySelector<HTMLElement>(":scope > .bf-seen")!;
    expect(eye.classList).toContain("bf-seen-bottom-left");
    expect(card.dataset["seenMark"]).toBe("bottom-left");
    expect(rule(BOARD_CSS, ".bf-seen.bf-seen-bottom-left")).toMatch(
      /bottom:\s*calc\(var\(--card-h\)\s*\*\s*var\(--seen-edge/,
    );
    expect(rule(BOARD_CSS, '.bf-card[data-seen-mark="bottom-left"] .bf-bar-bottom')).toMatch(
      /padding-left:\s*calc\(var\(--card-h\)\s*\*\s*var\(--seen-clear/,
    );
  });
});

describe("the catalog draws the four (spec 0198's /dev/catalog)", () => {
  it("act-combat orange then blue, plate-zones violet, marks-seen-sign the tile", async () => {
    const page = render(
      <MemoryRouter initialEntries={["/dev/catalog?all=1"]}>
        <DevCatalogPage />
      </MemoryRouter>,
    ).container;
    await new Promise((r) => setTimeout(r, 0));
    const entry = (id: string) => page.querySelector<HTMLElement>(`[data-entry="${id}"]`)!;
    const attack = entry("act-combat").querySelectorAll(".gs-act-combat");
    expect([...attack].some((b) => b.classList.contains("gs-act-attack"))).toBe(true);
    expect([...attack].some((b) => b.classList.contains("gs-act-block"))).toBe(true);
    expect(entry("plate-zones").querySelector(".gs-seat-viewer .gs-zone-low")).not.toBeNull();
    expect(entry("plate-zones").querySelector(".gs-seat-viewer .gs-zone-empty")).not.toBeNull();
    expect(entry("marks-seen-sign").querySelector('.bf-seen [data-sigil="seen"]')).not.toBeNull();
    expect(entry("sigil-seen")).not.toBeNull();
  });
});
