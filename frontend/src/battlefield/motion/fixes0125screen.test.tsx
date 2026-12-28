// @vitest-environment jsdom

// Spec 0125, item 2 (F-0125-C) -- "prevent the next N" on a player, on the
// plate (spec 0250: its own row): on a hit it stopped, its count ticks down on
// the creature square's clock and the row goes at 0; a part of a hit stopped
// (Lava Axe's 5 into 3) ticks the same; when the turn ends it just goes. The
// real game screen, its socket replaced, handed the boards the worker sends
// (harness as fixes0089screen's), from both seats.

import { act, fireEvent, render, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../../lobby/state";
import { reduceMatch, type MatchState } from "../../match/state";
import { endLifeSteps, lifeStillPlaying, startLifeSteps } from "./lifeTicks";
import { PREVENT_STEP_MS, PREVENT_TICK_AT_MS } from "../card/CardBadges";
import { useShownPrevent } from "../plate/PlateRows";

const socket = vi.hoisted(() => ({
  onState: null as null | ((apply: (previous: MatchState) => MatchState) => void),
}));
vi.mock("../../match/connection", async (original) => ({
  ...(await original<typeof import("../../match/connection")>()),
  connectMatch: (_url: string, onState: (apply: (previous: MatchState) => MatchState) => void) => {
    socket.onState = onState;
    return {
      answer: () => {},
      search: () => {},
      concede: () => {},
      endForAway: () => {},
      reportsClosed: () => {},
      close: () => {},
    };
  },
}));
vi.mock("../../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: EMPTY_LOBBY, setLobby: () => {}, send: () => {} }),
}));

const { GameScreen } = await import("../GameScreen");

type Recorded = {
  element: Element;
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
  animation: { onfinish: null | (() => void) };
};
let animations: Recorded[] = [];
let still = false;
beforeEach(() => {
  animations = [];
  still = false;
  endLifeSteps();
  window.sessionStorage.clear();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduce") ? still : false,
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
  Element.prototype.animate = function (this: Element, frames: Keyframe[], options: unknown) {
    const animation = {
      cancel() {},
      finish() {},
      onfinish: null,
      oncancel: null,
      playState: "running",
      currentTime: 0,
      playbackRate: 1,
      effect: { getComputedTiming: () => ({ endTime: 0, iterations: 1 }) },
      updatePlaybackRate: () => {},
    } as unknown as Animation & { onfinish: null | (() => void) };
    animations.push({
      element: this,
      frames,
      options: (typeof options === "number" ? { duration: options } : options) as never,
      animation,
    });
    return animation;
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
  matchId: "m-125",
  status: "RUNNING",
  failureCode: null,
  participants: [
    { seatNumber: 1, userId: "u-1", displayName: "Alice" },
    { seatNumber: 2, userId: "u-2", displayName: "Bob" },
  ],
  outcome: null,
} as unknown as MatchView;

let revision = 0;
function send(state: Record<string, unknown>) {
  act(() =>
    socket.onState!((previous) => reduceMatch(previous, { type: "MATCH_SNAPSHOT", state })),
  );
}
const alice = { seat: 1, name: "Alice", life: 20, handCount: 3, libraryCount: 41 };
const bob = (over: Record<string, unknown> = {}) => ({
  seat: 2,
  name: "Bob",
  life: 20,
  handCount: 5,
  libraryCount: 44,
  ...over,
});
function state(seat: number, over: Record<string, unknown> = {}): Record<string, unknown> {
  revision += 1;
  return {
    stateRevision: revision,
    gameEpoch: 1,
    turn: 4,
    phase: "MAIN1",
    activeSeat: 1,
    seat,
    players: [alice, bob()],
    battlefield: [],
    hand: [],
    otherHands: [],
    graveyard: [],
    exile: [],
    stack: [],
    casting: [],
    moves: [],
    ...over,
  };
}
/** The Salve's "prevent the next 3" on Bob (his player entry, as the worker sends it). */
const shielded = (seat: number) => state(seat, { players: [alice, bob({ preventNext: 3 })] });
/** The Bolt resolves at Bob: all 3 stopped (amount 0, prevented 3, by "prevent-next"). */
const bolted = (seat: number) =>
  state(seat, {
    players: [alice, bob()],
    damage: {
      key: `damage:${revision + 1}`,
      hits: [
        {
          source: "card:90",
          target: { player: 2 },
          amount: 0,
          prevented: 3,
          by: "prevent-next",
        },
      ],
    },
  });
const plate = (c: HTMLElement, seat: number) =>
  c.querySelector<HTMLElement>(`.gs-seat[data-seat="${seat}"]`)!;
const rowOf = (c: HTMLElement, seat: number) =>
  plate(c, seat).querySelector<HTMLElement>('[data-mark="prevent"]:not(.gs-mark-gone)');
const leftOn = (c: HTMLElement, seat: number) =>
  rowOf(c, seat)?.querySelector(".gs-mark-n")?.firstChild?.textContent ?? null;
const later = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

function open(seat: number) {
  const view = render(
    <GameScreen match={match} me={seat === 1 ? "u-1" : "u-2"} onLeave={() => {}} />,
  );
  send(state(seat));
  return view;
}

describe("F-0125-C · a player's Prevent damage row", () => {
  it("appears on Bob's plate with his count and words, from Alice's seat", () => {
    const c = open(1).container;
    expect(rowOf(c, 2)).toBeNull();
    send(shielded(1));
    expect(rowOf(c, 2)!.textContent).toBe("Prevent damage3");
    fireEvent.pointerEnter(rowOf(c, 2)!);
    expect(c.querySelector(".gs-player-note")!.textContent).toContain(
      "Prevent the next 3 damage to Bob this turn.",
    );
    // Never on Alice's plate.
    expect(rowOf(c, 1)).toBeNull();
  });

  it("on Bob's own screen: in his words (you)", () => {
    const c = open(2).container;
    send(shielded(2));
    fireEvent.pointerEnter(rowOf(c, 2)!);
    expect(c.querySelector(".gs-player-note")!.textContent).toContain(
      "Prevent the next 3 damage to you this turn.",
    );
  });

  it("ticks on a hit it stopped, 3, 2, 1, 0 on the creature square's clock, then goes", () => {
    const c = open(1).container;
    send(shielded(1));
    send(bolted(1));
    // All of it stopped: the pale shield over his life shield, as before (0101).
    expect(c.querySelector('[data-fight="ward"][data-of="player:2"]')).not.toBeNull();
    expect(leftOn(c, 2)).toBe("3");
    later(PREVENT_TICK_AT_MS - 1);
    expect(leftOn(c, 2)).toBe("3");
    later(1);
    expect(leftOn(c, 2)).toBe("2");
    later(PREVENT_STEP_MS);
    expect(leftOn(c, 2)).toBe("1");
    later(PREVENT_STEP_MS);
    expect(rowOf(c, 2)).toBeNull();
  });

  it("part of a hit (Lava Axe's 5 into 3): the same tick and the red −2 as any hit; no pale shield", () => {
    const c = open(2).container;
    send(shielded(2));
    animations = [];
    revision += 1;
    send({
      ...state(2, { players: [alice, bob({ life: 18 })] }),
      damage: {
        key: "damage:axe",
        hits: [
          { source: "card:91", target: { player: 2 }, amount: 0, prevented: 3, by: "prevent-next" },
          { source: "card:91", target: { player: 2 }, amount: 2 },
        ],
      },
      life: {
        key: "life:axe",
        changes: [{ player: 2, amount: 2, kind: "damage", source: "card:91" }],
      },
    });
    expect(leftOn(c, 2)).toBe("3");
    later(PREVENT_TICK_AT_MS);
    expect(leftOn(c, 2)).toBe("2");
    // No pale shield over the life shield for the part stopped.
    expect(c.querySelector('[data-fight="ward"][data-of="player:2"]')).toBeNull();
  });

  it("in combat it ticks as the blow lands on the life shield, never before (a 6/6 into 3)", () => {
    // Alice's Colossal Dreadmaw attacks Bob, who Salved himself: 3 stopped,
    // 3 through. The fight plays on its clock; the badge waits for the blow.
    const maw = {
      id: "card:30",
      seat: 1,
      owner: 1,
      name: "Colossal Dreadmaw",
      kind: "creature",
      types: "Creature — Dinosaur",
      tapped: true,
      attacking: true,
      faceDown: false,
      known: true,
      power: 6,
      toughness: 6,
      damage: 0,
      keywords: ["Trample"],
    };
    const fighting = (over: Record<string, unknown>) =>
      state(2, {
        phase: "COMBAT_DAMAGE",
        battlefield: [maw],
        combat: { attackers: [{ id: "card:30", target: { player: 2 } }], blocks: [] },
        ...over,
      });
    const c = open(2).container;
    send(fighting({ phase: "COMBAT_DECLARE_BLOCKERS", players: [alice, bob({ preventNext: 3 })] }));
    animations = [];
    send(
      fighting({
        players: [alice, bob({ life: 17 })],
        damage: {
          key: "damage:maw",
          combat: "regular",
          hits: [
            {
              source: "card:30",
              target: { player: 2 },
              amount: 0,
              prevented: 3,
              by: "prevent-next",
            },
            { source: "card:30", target: { player: 2 }, amount: 3 },
          ],
          fights: [{ attacker: "card:30", defender: { player: 2 }, blockers: [] }],
        },
        life: {
          key: "life:maw",
          changes: [{ player: 2, amount: 3, kind: "damage", source: "card:30", combat: true }],
        },
      }),
    );
    // The blow on Bob's life shield, on the fight clock (its red −3 lands then).
    const blow = lifeStillPlaying("fights").find((s) => s.seat === 2 && s.amount < 0)!;
    expect(blow).toBeTruthy();
    expect(blow.at).toBeGreaterThan(PREVENT_TICK_AT_MS);
    // The 3 holds until the blow; then 2, 1, gone a step each.
    later(blow.at - 1);
    expect(leftOn(c, 2)).toBe("3");
    later(1);
    expect(leftOn(c, 2)).toBe("2");
    later(PREVENT_STEP_MS);
    expect(leftOn(c, 2)).toBe("1");
    later(PREVENT_STEP_MS);
    expect(rowOf(c, 2)).toBeNull();
  });

  it("a fight clock already playing when the board comes: the tick waits for its blow", () => {
    const first = { key: "damage:8", prevented: 0 };
    const shown = (seat: number, key: string) => {
      startLifeSteps(() => 0, [{ seat, at: 900, amount: 0, prevented: 3 }]);
      const hook = renderHook(
        (p: { count: number; soaked: typeof first }) => useShownPrevent(2, p.count, p.soaked),
        { initialProps: { count: 3, soaked: first } },
      );
      hook.rerender({ count: 0, soaked: { key, prevented: 3 } });
      return hook.result;
    };
    const his = shown(2, "damage:9");
    later(899);
    expect(his.current).toBe(3);
    later(1);
    expect(his.current).toBe(2);
    endLifeSteps();
    // Another seat's blow is not his: the spell's beat.
    const other = shown(1, "damage:10");
    later(PREVENT_TICK_AT_MS);
    expect(other.current).toBe(2);
    endLifeSteps();
  });

  it("the board that showed the row never drawn (a held spell): the tick still plays from 3", () => {
    const c = open(1).container;
    // Straight from no row to the Bolt's board: the Salve's board was skipped.
    send(bolted(1));
    expect(leftOn(c, 2)).toBe("3");
  });

  it("the turn ends with it unused: no tick, it just goes", () => {
    const c = open(1).container;
    send(shielded(1));
    send(state(1, { turn: 5, activeSeat: 2 }));
    expect(rowOf(c, 2)).toBeNull();
    expect(plate(c, 2).querySelector(".gs-mark-gone")!.textContent).toBe("Prevent damage3");
  });

  it("reduce motion: it shows and goes with no ticking or fading", () => {
    still = true;
    const c = open(1).container;
    send(shielded(1));
    expect(leftOn(c, 2)).toBe("3");
    send(bolted(1));
    expect(plate(c, 2).querySelector(".gs-mark")).toBeNull();
  });
});
