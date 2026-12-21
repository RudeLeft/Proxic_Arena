// @vitest-environment jsdom

// Spec 0183 (Decision 54, and two fixes) on the real game screen (its socket
// replaced, handed the questions the worker sends; harness as fixes0180screen's).
//
// F-0183-C  a land tapped for the payment wears its TAP sign; clicking it
//           sends its take-back ("unpick:card:N"), never a payment.
// F-0183-D  a "Choose one" with ONE legal mode lists it as a button.
// F-0183-E  the Cancel's whole sentence is on the act button (fix b).
// F-0183-C2 (spec 0210) no land paying mana is numbered after the receipt
//           either: not at once, not 1000 ms later (the 1.5 s hold).
// F-0210b-A (spec 0210b, Decision 84) no creature tapped for Convoke is
//           numbered either, asked or held; a sacrifice pick still is.
// F-0211-T (spec 0211, Decision 85) the land in the payment wears no gold TAP
//           corner sign, only its gold edge and the one tap mark on its
//           top-left corner; a click on the card or on the tap mark still
//           sends its take-back.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../lobby";
import { reduceMatch, type MatchState } from "../match";
import { endLifeSteps } from "./lifeTicks";

const socket = vi.hoisted(() => ({
  onState: null as null | ((apply: (previous: MatchState) => MatchState) => void),
  answers: [] as (string | null)[],
}));
vi.mock("../match", async (original) => ({
  ...(await original<typeof import("../match")>()),
  connectMatch: (_url: string, onState: (apply: (previous: MatchState) => MatchState) => void) => {
    socket.onState = onState;
    return {
      answer: (_id: number, actionId: string | null) => socket.answers.push(actionId),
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

beforeEach(() => {
  socket.answers = [];
  endLifeSteps();
  window.sessionStorage.clear();
  window.localStorage.clear();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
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
      playState: "finished",
      currentTime: 0,
      playbackRate: 1,
      effect: { getComputedTiming: () => ({ endTime: 0, iterations: 1 }), updateTiming() {} },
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
  get: () => 1080,
});

const match = {
  matchId: "m-183",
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
const land = (id: string, tapped: boolean) => ({
  id,
  seat: 1,
  owner: 1,
  name: "Mountain",
  kind: "land",
  types: "Basic Land - Mountain",
  tapped,
  faceDown: false,
  known: true,
});
const strike = {
  id: "card:9",
  seat: 1,
  owner: 1,
  name: "Lightning Strike",
  kind: "instant",
  types: "Instant",
  manaCost: "{1}{R}",
  tapped: false,
  faceDown: false,
  known: true,
};
function board(over: Record<string, unknown> = {}): Record<string, unknown> {
  revision += 1;
  return {
    stateRevision: revision,
    gameEpoch: 1,
    turn: 9,
    phase: "MAIN1",
    activeSeat: 1,
    seat: 1,
    players: [
      { seat: 1, name: "Alice", life: 14, handCount: 1, libraryCount: 39, graveyardCount: 0 },
      { seat: 2, name: "Bob", life: 14, handCount: 3, libraryCount: 38, graveyardCount: 0 },
    ],
    battlefield: [land("card:4", true), land("card:5", false), land("card:6", false)],
    hand: [],
    otherHands: [],
    graveyard: [],
    exile: [],
    stack: [],
    casting: [strike],
    moves: [],
    ...over,
  };
}
let decisionId = 40;
function ask(question: Record<string, unknown>) {
  decisionId += 1;
  act(() =>
    socket.onState!((previous) =>
      reduceMatch(previous, {
        type: "DECISION_REQUEST",
        decisionId,
        actedForSeat: 1,
        authorisedSeat: 1,
        stateVersion: revision,
        ...question,
      }),
    ),
  );
}
const open = () => render(<GameScreen match={match} me="u-1" onLeave={() => {}} />).container;
const cardOf = (c: HTMLElement, id: string) =>
  c.querySelector<HTMLElement>(`button.bf-card[data-object-id="${id}"]`)!;

/** The worker's payment question after card:4 was tapped for Lightning Strike. */
const paying = {
  kind: "applyManaToCost",
  prompt: "Pay {R} for Lightning Strike.",
  owing: "{R}",
  mandatory: false,
  about: { name: "Lightning Strike", kind: "spell", from: "hand", card: "card:9" },
  options: [
    { actionId: "mana:card:5", label: "Mountain", objectId: "card:5" },
    { actionId: "mana:card:6", label: "Mountain", objectId: "card:6" },
  ],
  picking: {
    word: "TAP",
    tone: "tap",
    picked: [{ objectId: "card:4", actionId: "unpick:card:4", label: "Mountain" }],
  },
};

describe("F-0183-C · a land tapped for the payment is taken back by a click", () => {
  it("it wears TAP and a click on it sends its take-back", () => {
    const c = open();
    send(board());
    ask(paying);
    const tapped = cardOf(c, "card:4");
    expect(tapped).not.toBeNull();
    fireEvent.click(tapped);
    expect(socket.answers).toEqual(["unpick:card:4"]);
  });

  it("an untapped land still pays", () => {
    const c = open();
    send(board());
    ask(paying);
    fireEvent.click(cardOf(c, "card:5"));
    expect(socket.answers).toEqual(["mana:card:5"]);
  });

  it("no gold Done and no numbered gem on a payment's picks", () => {
    const c = open();
    send(board());
    ask(paying);
    expect(c.textContent).not.toMatch(/Done with/);
    expect(cardOf(c, "card:4").getAttribute("data-gem")).toBeNull();
  });
});

describe("F-0183-C2 · spec 0210: no numbered gem on lands while the answer travels", () => {
  const gemmed = (c: HTMLElement) =>
    ["card:4", "card:5", "card:6"].filter((id) => cardOf(c, id).getAttribute("data-gem") !== null);

  it("a land clicked, the receipt in: no land has a gem, at once and 1000 ms later", () => {
    const c = open();
    send(board());
    ask(paying);
    fireEvent.click(cardOf(c, "card:5"));
    expect(socket.answers).toEqual(["mana:card:5"]);
    expect(gemmed(c)).toEqual([]);
    // The server's receipt clears the question until the next one comes.
    act(() =>
      socket.onState!((previous) =>
        reduceMatch(previous, { type: "DECISION_ACCEPTED", decisionId }),
      ),
    );
    // The TAP signs are still held (spec 0070), so the check is not empty for lack of marks.
    expect(cardOf(c, "card:4").className).toContain("bf-pay-tap");
    expect(cardOf(c, "card:5").className).toContain("bf-pay-tap");
    expect(gemmed(c)).toEqual([]);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(gemmed(c)).toEqual([]);
  });
});

describe("F-0211-T · spec 0211: one tap mark, no TAP badge, the take-back kept", () => {
  const placeOf = (c: HTMLElement, id: string) => cardOf(c, id).parentElement!;

  it("the paying land: gold edge, the tap mark top-left, no corner sign, nothing in the middle", () => {
    const c = open();
    send(board());
    ask(paying);
    const land = cardOf(c, "card:4");
    expect(land.className).toContain("bf-pay-tap");
    expect(land.dataset["tapped"]).toBe("true");
    expect(placeOf(c, "card:4").querySelector(":scope > .bf-pay-sign")).toBeNull();
    expect(c.querySelector('.bf-pay-sign[data-sign="tap"]')).toBeNull();
    const mark = placeOf(c, "card:4").querySelector<HTMLElement>(":scope > .bf-tap")!;
    expect(mark.dataset["tapAt"]).toBe("corner");
    expect(mark.querySelector("[data-sigil='tapped']")).not.toBeNull();
    expect(land.querySelector(".bf-strip")).toBeNull();
    // The untapped lands wear none.
    expect(placeOf(c, "card:5").querySelector(".bf-tap")).toBeNull();
  });

  it("a click on the card takes it back", () => {
    const c = open();
    send(board());
    ask(paying);
    fireEvent.click(cardOf(c, "card:4"));
    expect(socket.answers).toEqual(["unpick:card:4"]);
  });

  it("a click on its tap mark is the card's click: the take-back too", () => {
    const c = open();
    send(board());
    ask(paying);
    fireEvent.click(placeOf(c, "card:4").querySelector<HTMLElement>(":scope > .bf-tap")!);
    expect(socket.answers).toEqual(["unpick:card:4"]);
  });
});

// Spec 0210b (Decision 84) -- creatures tapped to help pay (Convoke) look as
// lands paying mana do: TAP, no number, while asked and while the answer
// travels. A cost pick (sacrifice) is still numbered.
const bear = (id: string) => ({
  id,
  seat: 1,
  owner: 1,
  name: "Grizzly Bears",
  kind: "creature",
  types: "Creature - Bear",
  power: 2,
  toughness: 2,
  tapped: false,
  faceDown: false,
  known: true,
});
const loxodon = {
  ...strike,
  name: "Venerated Loxodon",
  kind: "creature",
  types: "Creature - Elephant Cleric",
  manaCost: "{4}{W}",
};
/** The worker's Convoke question after card:7 was tapped for Venerated Loxodon. */
const convoking = {
  kind: "chooseCardsForConvokeOrImprovise",
  prompt: "Choose a creature to tap for Convoke. Still owed: {3}{W} (or pass when done).",
  mandatory: false,
  about: { name: "Venerated Loxodon", kind: "spell", from: "hand", card: "card:9" },
  options: [{ actionId: "card:8", label: "Grizzly Bears", objectId: "card:8" }],
  picking: {
    word: "TAP",
    tone: "tap",
    lean: true,
    picked: [{ objectId: "card:7", actionId: "unpick:card:7", label: "Grizzly Bears" }],
  },
};

describe("F-0210b-A · spec 0210b: no numbered gem on creatures tapped for Convoke", () => {
  const convokeBoard = () =>
    board({
      battlefield: [land("card:4", false), bear("card:7"), bear("card:8")],
      casting: [loxodon],
    });
  const gemmed = (c: HTMLElement) =>
    ["card:4", "card:7", "card:8"].filter((id) => cardOf(c, id).getAttribute("data-gem") !== null);

  it("while asked: the convoked creature wears TAP and no gem; Done stays", () => {
    const c = open();
    send(convokeBoard());
    ask(convoking);
    expect(cardOf(c, "card:7").className).toContain("bf-pay-tap");
    expect(gemmed(c)).toEqual([]);
    // The Done stays (Decision 84).
    const done = [...c.querySelectorAll("button")].map((b) => b.textContent);
    expect(done).toContain("Done with one card");
  });

  it("a second creature clicked, the receipt in: no gem, at once and 1000 ms later", () => {
    const c = open();
    send(convokeBoard());
    ask(convoking);
    fireEvent.click(cardOf(c, "card:8"));
    expect(socket.answers).toEqual(["card:8"]);
    expect(gemmed(c)).toEqual([]);
    act(() =>
      socket.onState!((previous) =>
        reduceMatch(previous, { type: "DECISION_ACCEPTED", decisionId }),
      ),
    );
    // Both TAP signs held (spec 0070): the check is not empty for lack of marks.
    expect(cardOf(c, "card:7").className).toContain("bf-pay-tap");
    expect(cardOf(c, "card:8").className).toContain("bf-pay-tap");
    expect(gemmed(c)).toEqual([]);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(gemmed(c)).toEqual([]);
  });

  it("a sacrifice pick still numbers its picks", () => {
    const c = open();
    send(convokeBoard());
    ask({
      ...convoking,
      kind: "CostSacrifice",
      prompt: "Sacrifice a creature.",
      picking: { ...convoking.picking, word: "SACRIFICE", tone: "sacrifice", lean: false },
    });
    expect(cardOf(c, "card:7").getAttribute("data-gem")).toBe("1");
  });
});

describe("F-0183-D · one legal mode is still a button", () => {
  it("Abrade with no artifact anywhere: its one mode is listed", () => {
    const c = open();
    send(board({ casting: [{ ...strike, name: "Abrade", manaCost: "{1}{R}" }] }));
    ask({
      kind: "chooseModeForAbility",
      prompt: "Choose a mode for Abrade.",
      mandatory: false,
      about: { name: "Abrade", kind: "spell", from: "hand", card: "card:9", cancel: "cast" },
      arrange: { modes: { num: 1, min: 1, repeat: false, chosen: [], paws: [0], escalate: null } },
      options: [
        {
          actionId: "mode:0:card:9",
          label: "Abrade deals 3 damage to target creature.",
          objectId: "card:9",
        },
      ],
    });
    const mode = [...c.querySelectorAll<HTMLButtonElement>("button")].find((b) =>
      (b.textContent ?? "").includes("Abrade deals 3 damage to target creature."),
    );
    expect(mode).toBeDefined();
    fireEvent.click(mode!);
    expect(socket.answers).toEqual(["mode:0:card:9"]);
  });
});

describe("F-0183-E · the Cancel says its whole sentence", () => {
  it("the act button says it short, its note carries every word (spec 0255)", () => {
    const c = open();
    send(board({ casting: [{ ...strike, name: "Abrade" }] }));
    ask({
      kind: "chooseModeForAbility",
      prompt: "Choose a mode for Abrade.",
      mandatory: false,
      about: { name: "Abrade", kind: "spell", from: "hand", card: "card:9", cancel: "cast" },
      arrange: {
        modes: { num: 1, min: 1, repeat: false, chosen: [], paws: [0, 0], escalate: null },
      },
      options: [
        {
          actionId: "mode:0:card:9",
          label: "Abrade deals 3 damage to target creature.",
          objectId: "card:9",
        },
        { actionId: "mode:1:card:9", label: "Destroy target artifact.", objectId: "card:9" },
      ],
    });
    const cancel = c.querySelector<HTMLElement>(".gs-act-cancel");
    expect(cancel?.querySelector(".gs-act-sub")?.textContent).toBe("Back to your hand (Esc)");
    expect(cancel?.dataset["hoverNoteLine"]).toBe(
      "It goes back to your hand. Nothing is spent. (Esc)",
    );
  });
});
