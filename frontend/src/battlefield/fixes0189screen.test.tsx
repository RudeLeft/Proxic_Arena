// @vitest-environment jsdom

// Spec 0189 (Phase 12 Decision 57, Canvas 15 A) -- the ring on the waiting
// player's screen while the other player chooses (spec 0173, Decision 39) is
// red, their colour, and absent on a card shown on the stack, which
// already wears its red outline (spec 0181). The real game screen, its
// socket replaced, with spec 0112's Lab frames (fixes0112.round.json): on
// Bob's board (seat 2) at revision 139, Alice's Barter in Blood is
// "stack:17" (its card "card:5") and her Walking Corpse "card:60" is on the
// battlefield.

import { act, fireEvent, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { withLookTokens } from "./lookTokens";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../lobby";
import { reduceMatch, type MatchState } from "../match";

const socket = vi.hoisted(() => ({
  onState: null as null | ((apply: (previous: MatchState) => MatchState) => void),
  answered: [] as (string | null)[],
}));
vi.mock("../match", async (original) => ({
  ...(await original<typeof import("../match")>()),
  connectMatch: (_url: string, onState: (apply: (previous: MatchState) => MatchState) => void) => {
    socket.onState = onState;
    return {
      answer: (_id: number, actionId: string | null) => socket.answered.push(actionId),
      search: () => {},
      concede: () => {},
      endForAway: () => {},
      reportsClosed: () => {},
      close: () => {},
    };
  },
}));
vi.mock("../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: EMPTY_LOBBY, setLobby: () => {}, send: () => {} }),
}));

const { GameScreen } = await import("./GameScreen");
const { theirRing } = await import("./theirRing");
const { nothingWords } = await import("./choosing");

type Rec = Record<string, unknown>;
type Game = { seat1: Rec[]; seat2: Rec[] };
const ROUND = JSON.parse(
  readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "fixes0112.round.json"), "utf8"),
) as { barter: Game; noneFirst: Game };
const snap = (frames: Rec[], rev: number) =>
  frames.find(
    (f) => f["type"] === "MATCH_SNAPSHOT" && (f["state"] as Rec)["stateRevision"] === rev,
  )!;

beforeEach(() => {
  socket.answered = [];
  window.sessionStorage.clear();
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
  });
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal("CSSAnimation", class {});
  vi.stubGlobal("CSSTransition", class {});
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.animate = function () {
    return {
      cancel() {},
      finish() {},
      commitStyles() {},
      onfinish: null,
      oncancel: null,
      playState: "running",
      currentTime: 0,
      playbackRate: 1,
      effect: { getComputedTiming: () => ({ endTime: 0, iterations: 1 }) },
      updatePlaybackRate: () => {},
    } as unknown as Animation;
  };
  (Element.prototype as { getAnimations?: unknown }).getAnimations = () => [];
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (Element.prototype as { animate?: unknown }).animate;
  delete (Element.prototype as { getAnimations?: unknown }).getAnimations;
});
HTMLCanvasElement.prototype.getContext = (() => null) as never;
Object.defineProperty(HTMLElement.prototype, "clientWidth", {
  configurable: true,
  get: () => 1920,
});
Object.defineProperty(HTMLElement.prototype, "clientHeight", {
  configurable: true,
  get: () => 947,
});

const match = {
  matchId: "m-189",
  status: "RUNNING",
  failureCode: null,
  participants: [
    { seatNumber: 1, userId: "u-1", displayName: "Alice" },
    { seatNumber: 2, userId: "u-2", displayName: "Bob" },
  ],
  outcome: null,
} as unknown as MatchView;

/** A frame arrives, and its moments play out. */
function frame(f: Rec) {
  act(() => socket.onState!((previous) => reduceMatch(previous, f)));
  act(() => void vi.advanceTimersByTime(4000));
}
const open = (me: string) =>
  render(<GameScreen match={match} me={me} onLeave={() => {}} />).container;
const ring = (c: ParentNode) => c.querySelector<HTMLElement>(".gs-their-ring");
const css = withLookTokens(
  readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "game.css"), "utf8"),
);
const rule = (selector: string) =>
  new RegExp(`\\n${selector.replace(/[.]/g, "\\.")} \\{([^}]*)\\}`).exec(css)?.[1] ?? "";

describe("F-0189-A · the ring is red, their colour", () => {
  it("on a battlefield card they are choosing for: the red ring, not gold", () => {
    const c = open("u-2");
    frame(snap(ROUND.barter.seat2, 139));
    frame({ type: "MATCH_ASKING", seat: 1, doing: "Choosing", subject: "card:60" });
    const r = ring(c)!;
    expect(r).not.toBeNull();
    expect(r.dataset.subject).toBe("card:60");
    expect(r.classList.contains("gs-their-ring-mine")).toBe(false);
    // The sheet: red border and glow on the waiting player's ring.
    const theirs = rule(".gs-their-ring");
    expect(theirs).toMatch(/border-color: var\(--c-theirs\);/);
    expect(theirs).toMatch(/box-shadow: 0 0 14px rgb\(var\(--c-theirs-rgb\) \/ 55%\);/);
    expect(theirs).not.toMatch(/gold/);
  });
});

describe("F-0189-B · no ring on a card shown on the stack", () => {
  it("their stack item (it wears its red outline), and the spell's own card", () => {
    const c = open("u-2");
    frame(snap(ROUND.barter.seat2, 139));
    expect(c.querySelector('[data-object-id="stack:17"]')!.className).toContain("bf-stack-theirs");
    frame({ type: "MATCH_ASKING", seat: 1, doing: "Choosing", subject: "stack:17" });
    expect(c.querySelector(".gs-waiting .gs-waiting-sub")!.textContent).toBe("Making a choice");
    expect(c.querySelector(".gs-waiting")!.getAttribute("data-hover-note-line")).toBe(
      "Making a choice for their Barter in Blood",
    );
    expect(ring(c)).toBeNull();
    frame({ type: "MATCH_ASKING", seat: 1, doing: "Choosing", subject: "card:5" });
    expect(ring(c)).toBeNull();
    // Back on a battlefield card: the ring again.
    frame({ type: "MATCH_ASKING", seat: 1, doing: "Choosing", subject: "card:60" });
    expect(ring(c)).not.toBeNull();
  });
});

describe("F-0189-B · no ring on their card being cast", () => {
  it("their spell floating big while they choose: no still frame behind it", () => {
    const s = snap(ROUND.barter.seat2, 139);
    const state = s["state"] as Rec;
    const corpse = (state["battlefield"] as Rec[]).find((c) => c["id"] === "card:60")!;
    const cast = { ...corpse, id: "card:990", zone: "stack" };
    const c = open("u-2");
    frame({ ...s, state: { ...state, stateRevision: 140, casting: [cast] } });
    frame({ type: "MATCH_ASKING", seat: 1, doing: "Choosing", subject: "casting" });
    expect(c.querySelector(".gs-cast")).not.toBeNull();
    expect(ring(c)).toBeNull();
  });
});

describe("F-0189-C · a spectator: spec 0181's rule", () => {
  const watching = (viewFrom: number) => {
    const s = snap(ROUND.barter.seat2, 139);
    const state: Rec = { ...(s["state"] as Rec), spectator: true, viewFrom };
    delete state["seat"];
    return { ...s, state };
  };
  it("watching from the other seat: red; from the asker's: gold, as their stack edge", () => {
    let c = open("u-9");
    frame(watching(2));
    frame({ type: "MATCH_ASKING", seat: 1, doing: "Choosing", subject: "card:60" });
    expect(ring(c)!.classList.contains("gs-their-ring-mine")).toBe(false);
    frame({ type: "MATCH_ASKING", seat: 1, doing: "Choosing", subject: "stack:17" });
    expect(ring(c)).toBeNull();
    c.remove();
    c = open("u-9");
    frame(watching(1));
    frame({ type: "MATCH_ASKING", seat: 1, doing: "Choosing", subject: "card:60" });
    expect(ring(c)!.classList.contains("gs-their-ring-mine")).toBe(true);
    const mine = rule(".gs-their-ring-mine");
    expect(mine).toMatch(/border-color: var\(--c-gold\);/);
  });
});

describe("F-0189-B · what counts as shown on the stack", () => {
  const entry = (id: string, kind: string, source: string | null, copyingId?: string) =>
    ({ id, kind, source, ...(copyingId ? { copyingId } : {}) }) as never;
  const stack = [
    entry("stack:3", "trigger", "card:40"),
    entry("stack:4", "spell", "card:7"),
    entry("stack:5", "spell", "card:8", "copying:2"),
  ];
  const copying = [entry("copying:9", "spell", "card:8")];
  const ask = (subject: string) => theirRing({ seat: 1, subject }, { seat: 2, stack, copying });
  it("the item, a spell's own card, a copy's way-there id: no ring", () => {
    expect(ask("stack:3")).toBeNull();
    expect(ask("card:7")).toBeNull();
    expect(ask("copying:2")).toBeNull();
    expect(ask("copying:9")).toBeNull();
  });
  it("a trigger's source on the table: the red ring", () => {
    expect(ask("card:40")).toEqual({ subject: "card:40", theirs: true });
  });
  it("the card being cast: no ring (it shows big, floating)", () => {
    expect(ask("casting")).toBeNull();
  });
  it("never on the asker's own screen", () => {
    expect(theirRing({ seat: 2, subject: "card:40" }, { seat: 2, stack })).toBeNull();
  });
});

// --- Decision 59 ---------------------------------------------------------------------------

describe("F-0189-E · Decision 59: the words when a clicked card can't do anything", () => {
  const asked = (unavailable: Record<string, string>) => ({ unavailable }) as never;
  it("their move: wait for your turn; your own: this card can't; the game's reason wins", () => {
    expect(nothingWords(null, "card:75", true)).toBe("Wait for your turn to act");
    expect(nothingWords(asked({}), "card:75", false)).toBe("This card can't do anything right now");
    const reason = asked({ "card:75": "Shroud: nothing can target it." });
    expect(nothingWords(reason, "card:75", true)).toBe("Shroud: nothing can target it.");
    expect(nothingWords(reason, "card:75", false)).toBe("Shroud: nothing can target it.");
  });

  it("Bob clicks his own Grizzly Bears while Alice's spell is on the stack: wait for your turn", () => {
    const c = open("u-2");
    frame(snap(ROUND.barter.seat2, 139));
    act(
      () =>
        void fireEvent.click(
          c.querySelector<HTMLElement>('.bf-cards button.bf-card[data-object-id="card:75"]')!,
        ),
    );
    expect(c.querySelector(".gs-nothing-note")?.textContent).toBe("Wait for your turn to act");
  });

  it("on his own move (a question to play), the same click: this card can't", () => {
    const B = ROUND.barter.seat2;
    const c = open("u-2");
    frame(snap(B, 139));
    const q = B.find((f) => f["type"] === "DECISION_REQUEST")!;
    frame({ ...q, kind: "chooseSpellAbilityToPlay", prompt: null, options: [], arrange: null });
    act(
      () =>
        void fireEvent.click(
          c.querySelector<HTMLElement>('.bf-cards button.bf-card[data-object-id="card:75"]')!,
        ),
    );
    expect(c.querySelector(".gs-nothing-note")?.textContent).toBe(
      "This card can't do anything right now",
    );
  });
});

// --- Decision 60 ---------------------------------------------------------------------------

describe("F-0189-F · Decision 60: the life shield glows in its own shape and breathes", () => {
  const flat = css.replace(/\r\n/g, "\n").replace(/\/\*[\s\S]*?\*\//g, "");
  const reducedBlocks = /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n\}/g;
  /** Every rule (selector list and body) naming the choosable life banner, outside reduced motion. */
  const lifeRules = [...flat.replace(reducedBlocks, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => ({ sels: m[1]!.split(",").map((x) => x.trim()), body: m[2]! }))
    .filter((r) => r.sels.some((x) => x.includes(".gs-life.gs-choosable")));
  /** All that applies to one selector: the bodies of every rule that lists it. */
  const rulesFor = (selector: string) =>
    lifeRules
      .filter((r) => r.sels.includes(selector))
      .map((r) => r.body)
      .join("\n");
  const glow = (pseudo: string) => rulesFor(`.gs-life.gs-choosable:not(.gs-targeted)::${pseudo}`);
  const keyframes = (name: string) =>
    new RegExp(`@keyframes ${name} \\{([\\s\\S]*?)\\n\\}`).exec(flat)?.[1] ?? "";
  const reduced = (flat.match(reducedBlocks) ?? []).join("\n");

  it("no box: nothing draws a rectangle round the choosable shield", () => {
    expect(lifeRules.length).toBeGreaterThan(0);
    for (const r of lifeRules) {
      const shadow = /box-shadow:\s*([^;]*);/.exec(r.body)?.[1];
      if (shadow !== undefined) expect(shadow).toBe("none");
    }
    // Not among the boxes that breathe gold (cards and the tray keep theirs).
    const boxes = /@media \(prefers-reduced-motion: no-preference\) \{\s*([^{]*)\{/.exec(flat)![1]!;
    expect(boxes).toContain(".bf-card.bf-choosable.bf-breathes");
    expect(boxes).not.toContain("gs-life");
  });

  it("the glow is the shield's picture with a still drop shadow, brighter at its peak", () => {
    for (const pseudo of ["before", "after"]) {
      const body = glow(pseudo);
      expect(body).toContain('url("../assets/life-banner.svg")');
      expect(body).toMatch(/filter: drop-shadow\(/);
      expect(body).not.toMatch(/border-radius|box-shadow/);
    }
    // The peak: three gold drop shadows, the widest 20 px (a card's bright half: 18 px at 75%).
    expect(glow("after").match(/drop-shadow\(/g)).toHaveLength(3);
    expect(glow("after")).toContain("drop-shadow(0 0 20px rgb(var(--c-gold-85b-rgb) / 90%))");
  });

  it("A's pace and B's breathing: 1.8 s, the shield swells 8% round its centre; only opacity and transform move", () => {
    const shield = rulesFor(".gs-life.gs-choosable:not(.gs-targeted) .gs-life-shield");
    expect(shield).toMatch(/animation: gs-shield-swell 1800ms ease-in-out infinite;/);
    expect(shield).toContain("transform-origin: 50% 50%;");
    for (const name of ["gs-shield-swell", "gs-shield-dim", "gs-shield-bright"]) {
      const body = keyframes(name);
      expect(body).toContain("transform: scale(1.08);");
      const props = new Set([...body.matchAll(/([a-z-]+):/g)].map((m) => m[1]));
      expect([...props].every((p) => p === "opacity" || p === "transform")).toBe(true);
    }
    // Longhands: the minifier turns a shorthand without a name into "animation: none".
    expect(glow("before")).not.toMatch(/animation:/);
    expect(glow("before")).toContain("animation-duration: 1800ms;");
    expect(glow("before")).toContain("animation-iteration-count: infinite;");
    expect(glow("before")).toContain("animation-name: gs-shield-dim;");
    expect(glow("after")).toContain("animation-name: gs-shield-bright;");
  });

  it("reduced motion: the bright glow still, no swell, no box", () => {
    expect(reduced).toMatch(
      /\.gs-life\.gs-choosable:not\(\.gs-targeted\) \.gs-life-shield \{\s*animation: none;/,
    );
    expect(reduced).toMatch(
      /\.gs-life\.gs-choosable:not\(\.gs-targeted\)::after \{\s*animation: none;\s*opacity: 1;/,
    );
    expect(reduced).toMatch(/\.gs-life\.gs-choosable \{\s*box-shadow: none;/);
  });
});
