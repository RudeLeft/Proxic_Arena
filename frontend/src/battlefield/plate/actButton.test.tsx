// @vitest-environment jsdom

// The owner's choice (AGENTS UI-020): the act button is ONE
// box, always there: every kind at the same place, 216 x 58, 12 px corners,
// never growing; one heading line and one short line, the game's own words
// never cut.
//
// every kind, drawn by the real game screen (its socket replaced,
//           handed the worker's questions) or by the real Rail: the box is
//           the one rule's, no other rule of game.css moves, sizes or rounds
//           it, and every line of words is one line.
// every line the button can show, in the widest letters a player
//           may get (actFit.ts), fits its one line: the words on the screen
//           in , and each word function across its whole range.
// "Your move" while a window holds the choice; while List choices
//           is open the button stays, greyed; every act button has its note.
// the hover note has the windows' 12 px corners.

import { act, fireEvent, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../../lobby/state";
import type { Snapshot } from "../../match/board";
import { EMPTY_MATCH, reduceMatch, type MatchState } from "../../match/state";
import { headingFor } from "../../match/questionWords";
import { cancelWords } from "../../match/cancelWords";
import { ACT_ROOM, actWidth, fitsAct, type ActFace } from "./actFit";
import { discardWords } from "../casting/discard";
import { endLifeSteps } from "../motion/lifeTicks";
import { withLookTokens } from "../look/lookTokens";
import { LONGEST_CLOCK, PauseAct, type PauseLook } from "../windows/pause";
import { passWords, waitingLine } from "./stops";
import { gameText } from "../../testing/gameFiles";

const socket = vi.hoisted(() => ({
  onState: null as null | ((apply: (previous: MatchState) => MatchState) => void),
  answers: [] as (string | null)[],
}));
vi.mock("../../match/connection", async (original) => ({
  ...(await original<typeof import("../../match/connection")>()),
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
vi.mock("../../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: EMPTY_LOBBY, setLobby: () => {}, send: () => {} }),
}));

const { GameScreen } = await import("../GameScreen");
const { Rail } = await import("./Rail");
const { combatWords, markedWords, resolveWords, yourMoveWords } =
  await import("../casting/combatWords");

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

// --- game.css, read as rules ---------------------------------------------------------------

/** A file of the repository, from its top folder. */
const read = (path: string) => readFileSync(join(process.cwd(), "..", path), "utf8");
interface Rule {
  selectors: string[];
  decls: Map<string, string>;
}
/** Every rule of a sheet (inside @media too), its selectors and declarations, tokens filled in. */
function rulesOf(css: string): Rule[] {
  const text = withLookTokens(css).replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: Rule[] = [];
  const walk = (block: string) => {
    let at = 0;
    while (at < block.length) {
      const open = block.indexOf("{", at);
      if (open < 0) break;
      const head = block.slice(at, open).trim();
      // The matching close brace.
      let depth = 1;
      let end = open + 1;
      for (; end < block.length && depth > 0; end++) {
        if (block[end] === "{") depth++;
        else if (block[end] === "}") depth--;
      }
      const body = block.slice(open + 1, end - 1);
      if (head.startsWith("@media")) walk(body);
      else if (!head.startsWith("@")) {
        const decls = new Map<string, string>();
        for (const part of body.split(";")) {
          const colon = part.indexOf(":");
          if (colon > 0) decls.set(part.slice(0, colon).trim(), part.slice(colon + 1).trim());
        }
        rules.push({ selectors: head.split(",").map((s) => s.trim()), decls });
      }
      at = end;
    }
  };
  walk(text);
  return rules;
}
const GAME = rulesOf(gameText("game.css"));
const BOARD = rulesOf(gameText("battlefield.css"));

/** The rules that apply to [el] (a selector jsdom can't read never matches). */
function rulesOn(el: Element, rules: Rule[] = GAME): Rule[] {
  return rules.filter((r) =>
    r.selectors.some((s) => {
      try {
        return el.matches(s);
      } catch {
        return false;
      }
    }),
  );
}

/** The one rule that places the act button. */
const BOX = GAME.find((r) => r.selectors.join(",") === ".gs-act,.gs-waiting")!;
/** What places, sizes or rounds a box. */
const GEOMETRY =
  /^(position|inset|left|top|right|bottom|width|height|min-width|min-height|max-width|max-height|border-radius|padding(-.+)?|flex-direction|box-sizing|gap)$/;
const px = (value: string | undefined) => Number(/^(-?[\d.]+)px$/.exec(value ?? "")?.[1]);

/**
 * The shared box rules, checked on an act button drawn on the screen: it is
 * the box's own (`.gs-act` or `.gs-waiting`), nothing else gives it a place,
 * size, corners or padding, its edge is 1 px, and each line is one line.
 */
function checkBox(box: HTMLElement, kind: string) {
  expect(box.matches(".gs-act, .gs-waiting"), kind).toBe(true);
  for (const rule of rulesOn(box)) {
    if (rule === BOX) continue;
    for (const [prop, value] of rule.decls) {
      expect(GEOMETRY.test(prop), `${kind}: ${rule.selectors.join(", ")} sets ${prop}`).toBe(false);
      if (prop === "margin") expect(value, `${kind}: margin`).toBe("0");
      if (prop === "border" || prop === "border-width") {
        expect(value.startsWith("1px"), `${kind}: ${prop} ${value}`).toBe(true);
      }
    }
  }
  const lines = box.querySelectorAll(
    ".gs-act-word, .gs-act-sub, .gs-waiting-word, .gs-waiting-name, .gs-waiting-sub",
  );
  expect(lines.length, `${kind}: its lines`).toBeGreaterThanOrEqual(1);
  expect(lines.length, `${kind}: its lines`).toBeLessThanOrEqual(2);
  for (const line of lines) {
    const set = rulesOn(line).flatMap((r) => [...r.decls]);
    const space = set.filter(([p]) => p === "white-space").map(([, v]) => v);
    expect(space, `${kind}: ${line.className} white-space`).toContain("nowrap");
    expect(
      space.filter((v) => v !== "nowrap"),
      `${kind}: ${line.className}`,
    ).toEqual([]);
    expect(
      set.filter(([p, v]) => p === "-webkit-line-clamp" || (p === "overflow" && v !== "hidden")),
      `${kind}: ${line.className}`,
    ).toEqual([]);
  }
  // The hover note (UI-017): every act button explains itself.
  expect(box.getAttribute("data-hover-note"), `${kind}: its note`).toBeTruthy();
}

/** A line's face, as the sheet draws it. */
function faceOf(line: Element): ActFace {
  if (line.matches(".gs-act-word, .gs-waiting-word")) return "heading";
  if (line.matches(".gs-waiting-name")) return "name";
  return "line";
}

/** The words of every act button drawn in , each with its face. */
const drawn: { kind: string; text: string; face: ActFace }[] = [];
function look(box: HTMLElement, kind: string) {
  checkBox(box, kind);
  for (const line of box.querySelectorAll(
    ".gs-act-word, .gs-act-sub, .gs-waiting-word, .gs-waiting-name, .gs-waiting-sub",
  )) {
    drawn.push({ kind, text: line.textContent ?? "", face: faceOf(line) });
  }
}

// --- the real game screen --------------------------------------------------------------------

const match = {
  matchId: "m-255",
  status: "RUNNING",
  failureCode: null,
  participants: [
    { seatNumber: 1, userId: "u-1", displayName: "Alice" },
    { seatNumber: 2, userId: "u-2", displayName: "Bob" },
  ],
  outcome: null,
} as unknown as MatchView;

let revision = 0;
function frame(message: Record<string, unknown>) {
  act(() => socket.onState!((previous) => reduceMatch(previous, message)));
}
function state(over: Record<string, unknown> = {}): Record<string, unknown> {
  revision += 1;
  return {
    stateRevision: revision,
    gameEpoch: 1,
    turn: 9,
    phase: "MAIN1",
    activeSeat: 1,
    seat: 1,
    players: [
      { seat: 1, name: "Alice", life: 14, handCount: 2, libraryCount: 39, graveyardCount: 0 },
      { seat: 2, name: "Bob", life: 14, handCount: 3, libraryCount: 38, graveyardCount: 0 },
    ],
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
const send = (over: Record<string, unknown> = {}) =>
  frame({ type: "MATCH_SNAPSHOT", state: state(over) });
let decisionId = 50;
function ask(question: Record<string, unknown>) {
  decisionId += 1;
  frame({
    type: "DECISION_REQUEST",
    decisionId,
    actedForSeat: 1,
    authorisedSeat: 1,
    stateVersion: revision,
    mandatory: false,
    options: [],
    ...question,
  });
}
const card = (id: string, seat: number, name: string, over: Record<string, unknown> = {}) => ({
  id,
  seat,
  owner: seat,
  name,
  kind: "creature",
  types: "Creature",
  tapped: false,
  faceDown: false,
  known: true,
  power: 2,
  toughness: 2,
  ...over,
});
const open = () => render(<GameScreen match={match} me="u-1" onLeave={() => {}} />).container;
/** The act button on the screen: exactly one. */
function actOf(c: HTMLElement): HTMLElement {
  const boxes = c.querySelectorAll<HTMLElement>(".gs-rail .gs-act, .gs-rail .gs-waiting");
  expect(boxes).toHaveLength(1);
  return boxes[0]!;
}

// --- the real Rail, for the kinds a jsdom screen can't reach (a countdown, game over) ---------

function boardOf(over: Record<string, unknown> = {}): Snapshot {
  return reduceMatch(EMPTY_MATCH, { type: "MATCH_SNAPSHOT", state: state(over) }).board!;
}
const PRIORITY = {
  context: "priority",
  onBoard: new Map(),
  listed: [],
  canPass: true,
  cancel: null,
  chosen: [],
} as unknown as NonNullable<Parameters<typeof Rail>[0]["question"]>;
function rail(props: Partial<Parameters<typeof Rail>[0]> & { board: Snapshot }): HTMLElement {
  return render(
    <Rail
      question={null}
      mySeat={1}
      asking={null}
      busy={false}
      onPick={() => {}}
      onPass={() => {}}
      combat={null}
      cancel={null}
      onAnswer={() => {}}
      countdown={null}
      onResolveAll={() => {}}
      onView={() => {}}
      over={null}
      onLeave={() => {}}
      {...props}
    />,
  ).container;
}
const bolt = { id: "stack:4", name: "Lightning Bolt", kind: "spell", controller: 1, targets: [] };
const over = {
  word: "You won",
  sub: "Bob had to draw from an empty library",
  turn: "Turn 12",
  won: true,
  aside: false,
  leaveWord: "Back to the room",
  onShow: () => {},
};

describe("every kind of act button is the one box", () => {
  it("the one rule: 216 x 58 at 9.7, 484, 12 px corners, and the room the words have", () => {
    expect(BOX.decls.get("left")).toBe("9.7px");
    expect(BOX.decls.get("top")).toBe("484px");
    expect(BOX.decls.get("width")).toBe("216px");
    expect(BOX.decls.get("height")).toBe("58px");
    expect(BOX.decls.get("border-radius")).toBe("12px");
    expect(BOX.decls.get("box-sizing")).toBe("border-box");
    // The room actFit.ts measures against: the box less its edges, padding, coin and gap.
    const [, right, , left] = BOX.decls.get("padding")!.split(/\s+/).map(px);
    const coin = GAME.find((r) => r.selectors.includes(".gs-coin"))!;
    expect(
      216 - 2 * 1 - left! - right! - px(coin.decls.get("width")) - px(BOX.decls.get("gap")),
    ).toBe(ACT_ROOM);
  });

  it("your move to pass, theirs, Passing, Cancel, discard, attack, block, and Your move", () => {
    const c = open();
    send();
    ask({ kind: "chooseSpellAbilityToPlay" });
    look(actOf(c), "pass");

    frame({ type: "DECISION_ACCEPTED", decisionId });
    frame({ type: "MATCH_ASKING", seat: 2, doing: "Choosing a target", subject: null });
    look(actOf(c), "their move");

    send({ passing: { turn: 9, why: "2 lands, you've already played a land this turn" } });
    frame({ type: "MATCH_ASKING", seat: null });
    look(actOf(c), "passing");
  });

  it("Cancel never grows: a payment for a spell", () => {
    const c = open();
    const strike = card("card:9", 1, "Lightning Strike", { kind: "instant", types: "Instant" });
    send({
      battlefield: [card("card:5", 1, "Mountain", { kind: "land", types: "Basic Land" })],
      casting: [strike],
    });
    ask({
      kind: "applyManaToCost",
      prompt: "Pay {R} for Lightning Strike.",
      owing: "{R}",
      about: { name: "Lightning Strike", kind: "spell", from: "graveyard", card: "card:9" },
      options: [{ actionId: "mana:card:5", label: "Mountain", objectId: "card:5" }],
    });
    const box = actOf(c);
    expect(box.classList.contains("gs-act-cancel")).toBe(true);
    look(box, "cancel");
  });

  it("the discard, idle and ready", () => {
    const c = open();
    const hand = ["Elvish Warrior", "Shock", "Overrun"].map((name, i) =>
      card(`card:${20 + i}`, 1, name),
    );
    send({ phase: "CLEANUP", hand });
    ask({
      kind: "chooseCardsToDiscardToMaximumHandSize",
      mandatory: true,
      options: hand.map((h) => ({ actionId: `discard:${h.id}`, label: h.name, objectId: h.id })),
    });
    look(actOf(c), "discard idle");
    fireEvent.click(c.querySelector<HTMLElement>('[data-object-id="card:20"]')!);
    look(actOf(c), "discard ready");
  });

  it("attack, and the list open over it: the same box, held", () => {
    const c = open();
    const bears = card("card:62", 1, "Grizzly Bears");
    send({ phase: "COMBAT_DECLARE_ATTACKERS", battlefield: [bears] });
    ask({
      kind: "declareAttackers",
      prompt: null,
      options: [{ actionId: "attacker:card:62", label: "Grizzly Bears", objectId: "card:62" }],
    });
    look(actOf(c), "attack");
    fireEvent.click(c.querySelector<HTMLElement>(".gs-list-choices")!);
    const held = actOf(c);
    look(held, "attack, list open");
    expect(held.closest("fieldset.gs-act-held")).not.toBeNull();
    expect(held.matches(":disabled")).toBe(true);
  });

  it("block", () => {
    const c = open();
    const goblin = card("card:61", 2, "Raging Goblin", { attacking: true });
    const wall = card("card:63", 1, "Wall of Wood");
    send({
      phase: "COMBAT_DECLARE_BLOCKERS",
      activeSeat: 2,
      battlefield: [goblin, wall],
      combat: { attackers: [{ id: "card:61", target: { player: 1 } }], blocks: [] },
    });
    ask({
      kind: "declareBlockers",
      prompt: null,
      options: [{ actionId: "blocker:card:63", label: "Wall of Wood", objectId: "card:63" }],
    });
    look(actOf(c), "block");
  });

  it("Your move while the opening hand's window asks", () => {
    const c = open();
    const hand = ["Forest", "Forest", "Bears"].map((name, i) => card(`card:${30 + i}`, 1, name));
    send({ turn: 0, phase: "UNTAP", hand });
    ask({
      kind: "mulliganKeepHand",
      mandatory: true,
      prompt: "Keep?",
      options: [
        { objectId: null, actionId: "mulligan:keep", label: "Keep" },
        { objectId: null, actionId: "mulligan:again", label: "Mulligan" },
      ],
    });
    const box = actOf(c);
    look(box, "your move");
    expect(box.querySelector(".gs-waiting-name")?.textContent).toBe("Your move");
    expect(box.querySelector(".gs-waiting-sub")?.textContent).toBe("Keep this hand?");
    expect(box.querySelector("button")).toBeNull();
  });

  it("the countdown, paused, resting, triggers going on, catching up, game over and leave", () => {
    const own = boardOf({ stack: [bolt], prioritySeat: 1 });
    look(actOf(rail({ board: own, question: PRIORITY, countdown: 5 })), "countdown");
    look(actOf(rail({ board: own, question: PRIORITY, windowPaused: true })), "paused");
    const resting = boardOf({ stack: [{ ...bolt, rest: { ms: 900 } }] });
    look(
      actOf(rail({ board: resting, asking: { seat: null }, resting: true })),
      "nobody can respond",
    );
    const asked = { ...PRIORITY, context: "choose" } as typeof PRIORITY;
    look(
      actOf(rail({ board: boardOf(), question: asked, placing: "answering" })),
      "triggers going on",
    );
    look(
      actOf(rail({ board: boardOf(), catchingUp: { progress: 0.4, onSkip: () => {} } })),
      "catching up",
    );
    look(actOf(rail({ board: boardOf(), over })), "game over");
    look(actOf(rail({ board: boardOf(), over: { ...over, aside: true } })), "leave");
  });

  it("the pause screen's four looks", () => {
    const look4: [string, PauseLook, boolean][] = [
      [
        "dropped",
        {
          dropped: { seat: 2, name: "Bob", at: { since: 0, back: false } },
          shown: true,
          goesOn: null,
          now: 4000,
          poked: 0,
        } as unknown as PauseLook,
        false,
      ],
      [
        "back, catching up",
        {
          dropped: { seat: 2, name: "Bob", at: { since: 0, back: true } },
          shown: true,
          goesOn: null,
          now: 4000,
          poked: 0,
        } as unknown as PauseLook,
        false,
      ],
      [
        "goes on",
        { dropped: null, shown: true, goesOn: { seat: 2, name: "Bob" }, now: 0 } as never,
        false,
      ],
      ["reconnecting", { dropped: null, shown: false, goesOn: null, now: 0 } as never, true],
    ];
    for (const [kind, pause, mine] of look4) {
      const c = render(
        <div className="gs-rail">
          <PauseAct look={pause} mine={mine} />
        </div>,
      ).container;
      look(actOf(c), `pause: ${kind}`);
    }
  });

  it("breaks if a rule makes one grow (the old Cancel and Passing rules, planted)", () => {
    const planted = [
      ...GAME,
      ...rulesOf(".gs-act.gs-act-cancel { top: auto; bottom: 358px; height: auto; }"),
    ];
    const c = render(
      <div className="gs-rail">
        <button type="button" className="gs-act gs-act-cancel" />
      </div>,
    ).container;
    const grows = rulesOn(c.querySelector(".gs-act")!, planted).filter(
      (r) => r !== BOX && [...r.decls.keys()].some((p) => GEOMETRY.test(p)),
    );
    expect(grows).toHaveLength(1);
  });
});

// --- the words fit ---------------------------------------------------------------

describe("every line the button can show fits its one line", () => {
  const fits = (text: string, face: ActFace, why: string) =>
    expect(
      actWidth(text, face),
      `${why}: "${text}" is ${Math.round(actWidth(text, face))} px of ${ACT_ROOM}`,
    ).toBeLessThanOrEqual(ACT_ROOM);

  it("the words drawn on the screen above (a player's name may be cut: Bob is short)", () => {
    expect(drawn.length).toBeGreaterThan(30);
    for (const { kind, text, face } of drawn) fits(text, face, kind);
  });

  it("a long line does not fit, so the check can fail", () => {
    expect(fitsAct("Nothing can attack. On to Main 2.", "line")).toBe(false);
    expect(fitsAct("It goes back to your hand. Nothing is spent. (Esc)", "line")).toBe(false);
    expect(fitsAct("Choosing their opening hand", "line")).toBe(false);
  });

  const PHASES = [
    "UNTAP",
    "UPKEEP",
    "DRAW",
    "MAIN1",
    "COMBAT_BEGIN",
    "COMBAT_DECLARE_ATTACKERS",
    "COMBAT_DECLARE_BLOCKERS",
    "COMBAT_FIRST_STRIKE_DAMAGE",
    "COMBAT_DAMAGE",
    "COMBAT_END",
    "MAIN2",
    "END_OF_TURN",
    "CLEANUP",
  ];
  const attackers = (n: number, power: number, seat: number) =>
    Array.from({ length: n }, (_, i) =>
      card(`card:${100 + i}`, seat, "Hill Giant", { attacking: true, power }),
    );

  it("passing: every step, either turn, any number of attackers and any power", () => {
    for (const phase of PHASES) {
      for (const active of [1, 2]) {
        for (const [n, power] of [
          [0, 0],
          [1, 3],
          [2, 7],
          [12, 99],
          [40, 999],
        ] as const) {
          const b = boardOf({
            phase,
            activeSeat: active,
            battlefield: [...attackers(n, power, active), card("card:9", 1, "Bears")],
            combat: {
              attackers: attackers(n, power, active).map((a) => ({ id: a.id })),
              blocks: [],
            },
          });
          const w = passWords(b, 1);
          fits(w.word, "heading", `pass ${phase} ${active}`);
          fits(w.sub, "line", `pass ${phase} ${active} ${n}`);
          expect(w.note, "its note").toBeTruthy();
        }
      }
    }
    for (const kind of ["spell", "ability", "trigger"]) {
      for (const controller of [1, 2]) {
        const w = passWords(boardOf({ stack: [{ ...bolt, kind, controller }] }), 1);
        fits(w.sub, "line", `resolve ${kind}`);
        expect(w.note).toContain("Lightning Bolt");
      }
    }
  });

  // The server's words for what the other player is doing (AskingWords.kt), as sent.
  const SERVER_WORDS = [
    ...read("server/src/main/kotlin/net/barnflix/proxic/match/live/AskingWords.kt").matchAll(
      /"((?:Choosing|Splitting)[^"$]*)"/g,
    ),
  ].map((m) => m[1]!);

  it("their move: every word the server sends, a named card, mulligans, the steps", () => {
    expect(SERVER_WORDS).toContain("Choosing who goes first");
    expect(SERVER_WORDS.length).toBeGreaterThan(8);
    const giant = card("card:41", 2, "Asmoranomardicadaistinaculdacar, the Long-Named");
    for (const doing of [...SERVER_WORDS, "Choosing what to sacrifice. You choose next.", null]) {
      for (const subject of [null, "card:41"]) {
        for (const turn of [0, 9]) {
          for (const phase of PHASES) {
            const b = boardOf({
              turn,
              phase,
              battlefield: [giant],
              stack: turn ? [] : [],
              players: [
                { seat: 1, name: "Alice", life: 20 },
                { seat: 2, name: "Bob", life: 20, mulligans: turn === 0 ? 7 : 0 },
              ],
            });
            const w = waitingLine(b, 1, { seat: 2, doing, subject }, 2, false);
            fits(w.sub, "line", `waiting ${doing} ${phase}`);
            expect(w.sub).not.toContain("Asmoranomardicadaistinaculdacar");
          }
        }
      }
    }
    // Their spell, mine, resolving, a spectator.
    const stacked = boardOf({ stack: [{ ...bolt, controller: 2 }] });
    fits(waitingLine(stacked, 1, { seat: 2 }, 2, false).sub, "line", "may respond");
    fits(waitingLine(stacked, 1, { seat: null }, 2, true).sub, "line", "resolving");
    fits(waitingLine(stacked, -1, { seat: null }, 2, true).sub, "line", "resolving, watching");
    fits(waitingLine(boardOf(), -1, { seat: 2 }, 2, false).sub, "line", "watching");
  });

  it("your countdown and your combat, any count", () => {
    for (let n = 0; n <= 30; n++) {
      const w = resolveWords("Asmoranomardicadaistinaculdacar", n);
      fits(w.word, "heading", "countdown");
      fits(w.sub, "line", "countdown");
    }
    for (const n of [1, 2, 9, 12, 40]) {
      for (const kind of ["declareAttackers", "declareBlockers"]) {
        const m = markedWords(n, kind);
        fits(m.word, "heading", "chosen");
        fits(m.sub, "line", "chosen");
        for (const power of [0, 5, 99, 999]) {
          const b = boardOf({
            battlefield: [
              ...Array.from({ length: n }, (_, i) =>
                card(`card:${200 + i}`, 1, "Bears", { attacking: true, blocking: true, power }),
              ),
              ...attackers(n, power, 2),
            ],
            combat: {
              attackers: attackers(n, power, 2).map((a) => ({ id: a.id })),
              blocks: [],
            },
          });
          const w = combatWords(kind, b, 1);
          fits(w.word, "heading", `combat ${kind}`);
          fits(w.sub, "line", `combat ${kind} ${n} ${power}`);
        }
        const none = combatWords(kind, boardOf(), 1);
        fits(none.word, "heading", "no combat");
        fits(none.sub, "line", "no combat");
        const must = combatWords(kind, boardOf(), 1, true, "Grand Marshal of the Whole Host");
        fits(must.word, "heading", "must attack");
        fits(must.sub, "line", "must attack");
      }
    }
  });

  it("every Cancel, and every discard", () => {
    const zones = ["hand", "graveyard", "exile", "library", "command", "battlefield", "sideboard"];
    const abouts = [
      null,
      ...zones.map((from) => ({ name: "Lightning Bolt", kind: "spell", from })),
      { name: "Gingerbrute", kind: "ability" },
      { name: "Wall", kind: "trigger" },
      { name: "Shock", kind: "other" },
      { name: "Shock", kind: "spell", cancel: "stop" },
      { name: "Shock", kind: "spell", cancel: "decline", decline: "Giant Growth is countered." },
      { name: "Propaganda", kind: "tax", tax: "attack", creature: "Grizzly Bears" },
      { name: "War Cadence", kind: "tax", tax: "block", creature: "Wall", untap: true },
    ];
    for (const about of abouts) {
      const w = cancelWords(about as never);
      fits(w.act.word, "heading", "cancel");
      fits(w.act.sub, "line", `cancel ${JSON.stringify(about)}`);
    }
    for (const count of [1, 2, 9, 12]) {
      for (const names of [[], ["Shock"], ["Asmoranomardicadaistinaculdacar"]]) {
        const picks = names.length ? Array.from({ length: count }, () => names[0]!) : [];
        for (const picked of [picks, picks.slice(0, 1)]) {
          const w = discardWords(picked, count);
          fits(w.word, "heading", "discard");
          fits(w.sub, "line", "discard");
        }
      }
    }
  });

  it("Your move: what every kind of window asks, or its short form", () => {
    const kinds = [...read("frontend/src/match/questionWords.ts").matchAll(/case "(\w+)":/g)].map(
      (m) => m[1]!,
    );
    expect(kinds).toContain("mulliganKeepHand");
    const titles = [
      ...kinds.map(headingFor),
      "Choose a creature card with mana value 3 or less to put onto the battlefield",
      "Pay {2}{W}{W} for Asmoranomardicadaistinaculdacar to attack",
    ];
    for (const kind of kinds) {
      for (const title of titles) fits(yourMoveWords(title, kind).sub, "line", `your move ${kind}`);
    }
    expect(yourMoveWords("Scry: top or bottom?", "arrangeForScry").sub).toBe(
      "Scry: top or bottom?",
    );
    expect(yourMoveWords("Surveil: top or graveyard?", "arrangeForSurveil").sub).toBe(
      "Make a choice",
    );
  });

  it("the pause clock: the name where it fits, any minute", () => {
    for (const name of ["Bob", "Asmoranomardicadaistinaculdacar"]) {
      const c = render(
        <PauseAct
          look={
            {
              dropped: { seat: 2, name, at: { since: 0, back: false } },
              shown: true,
              goesOn: null,
              now: 59 * 60_000 + 59_000,
              poked: 0,
            } as unknown as PauseLook
          }
        />,
      ).container;
      const sub = c.querySelector(".gs-waiting-sub")?.textContent ?? "";
      expect(sub.endsWith(LONGEST_CLOCK)).toBe(true);
      fits(sub, "line", `pause ${name}`);
    }
  });
});

// --- --------------------------------------------------------------------

describe("always there, and each says the rest in its note", () => {
  it("Cancel: the card and the whole sentence in its note, short on the button", () => {
    const c = open();
    send({ casting: [card("card:9", 1, "Shock", { kind: "instant" })] });
    ask({
      kind: "chooseTargetsFor",
      prompt: "Shock deals 2 damage to any target.",
      about: { name: "Shock", kind: "spell", from: "hand" },
      arrange: { targets: { chosen: [], enough: false, more: 1, cancel: "target:cancel" } },
      options: [{ actionId: "target:player:2", label: "Bob" }],
    });
    const box = actOf(c);
    expect(box.querySelector(".gs-act-word")?.textContent).toBe("Cancel");
    expect(box.querySelector(".gs-act-sub")?.textContent).toBe("Back to your hand (Esc)");
    expect(box.dataset["hoverNote"]).toBe("Cancel Shock");
    expect(box.dataset["hoverNoteLine"]).toBe("It goes back to your hand. Nothing is spent. (Esc)");
  });

  it("their move names the card in the note only", () => {
    const c = open();
    send({ battlefield: [card("card:41", 2, "Boggart Shenanigans", { kind: "enchantment" })] });
    frame({ type: "MATCH_ASKING", seat: 2, doing: "Choosing a target", subject: "card:41" });
    const box = actOf(c);
    expect(box.textContent).toBe("Bob's moveChoosing a target");
    expect(box.dataset["hoverNoteLine"]).toBe("Choosing a target for their Boggart Shenanigans");
  });

  it("your move with the list open: Next stays live and named (the list has no Pass)", () => {
    const c = open();
    const bears = card("card:70", 1, "Grizzly Bears", { kind: "creature" });
    send({ hand: [bears] });
    ask({
      kind: "chooseSpellAbilityToPlay",
      options: [{ actionId: "play:card:70", label: "Grizzly Bears", objectId: "card:70" }],
    });
    fireEvent.click(c.querySelector<HTMLElement>(".gs-list-choices")!);
    const next = actOf(c);
    expect(next.closest("fieldset")).toBeNull();
    expect(next.matches(":disabled")).toBe(false);
    // A click outside the list only closes it (GameWindow); the next one passes.
    fireEvent.click(next);
    fireEvent.click(actOf(c));
    expect(socket.answers).toEqual([null]);
  });

  it("the list closed again: the button is live", () => {
    const c = open();
    send({ phase: "COMBAT_DECLARE_ATTACKERS", battlefield: [card("card:62", 1, "Grizzly Bears")] });
    ask({
      kind: "declareAttackers",
      prompt: null,
      options: [{ actionId: "attacker:card:62", label: "Grizzly Bears", objectId: "card:62" }],
    });
    fireEvent.click(c.querySelector<HTMLElement>(".gs-list-choices")!);
    expect(actOf(c).matches(":disabled")).toBe(true);
    fireEvent.click(c.querySelector<HTMLElement>(".gs-list-choices")!);
    const live = actOf(c) as HTMLButtonElement;
    expect(live.closest("fieldset")).toBeNull();
    expect(live.disabled).toBe(false);
    fireEvent.click(live);
    expect(socket.answers).toEqual([null]);
  });
});

describe("the hover note has the windows' corners", () => {
  it("12 px, as a window's", () => {
    const note = document.createElement("div");
    note.className = "bf-sigil-note gs-control-note";
    const radius = rulesOn(note, BOARD)
      .map((r) => r.decls.get("border-radius"))
      .filter(Boolean);
    expect(radius).toEqual(["12px"]);
  });
});
