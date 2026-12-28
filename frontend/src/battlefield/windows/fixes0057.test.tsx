// @vitest-environment jsdom

// Spec 0057 -- windows by the card asking, plainer words, Peek footers
// (F-0057-B, C, D, E, F, H).

import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { styled } from "../../testing/test-css";
import type { Snapshot, SnapshotCard, SnapshotReveal } from "../../match/board";
import type { Decision, DecisionOption } from "../../match/decision";
import { Board } from "../board/Board";
import { CastingFlight } from "../casting/CastingFlight";
import { castingStackBox } from "../casting/CastingCard";
import { ActionPopup } from "./ActionPopup";
import { Inspect, StackInspect } from "./Inspect";
import { ZoneViewer } from "./ZoneViewer";
import { Bubble } from "./GameWindow";
import { placeWindow, subjectOf, tableFor } from "../casting/pointing";
import { geometry as layoutGeometry } from "../board/geometry";
import { type Box, type Geometry } from "../board/layoutTypes";
import { RevealTray } from "./RevealTray";
import { TestPlate, plainPlayer } from "../plate/testPlate";
import { ConfirmWindow } from "./TriggerWindows";

const geometry = {
  play: { x: 0, y: 0, w: 1600, h: 1000 },
  inset: 12,
  height: 1080,
  cardW: 100,
  cardH: 140,
} as unknown as Geometry;

const box = (x: number, y: number, w = 100, h = 140): Box => ({
  x,
  y,
  w,
  h,
  scale: 1,
  rotation: 0,
  z: 0,
});

function card(over: Partial<SnapshotCard>): SnapshotCard {
  return {
    id: "card:1",
    art: null,
    seat: 1,
    name: "Elvish Eulogist",
    tapped: false,
    faceDown: false,
    known: true,
    kind: "creature",
    types: "Creature — Elf Shaman",
    power: 1,
    toughness: 1,
    manaCost: "{G}",
    damage: 0,
    sick: false,
    attacking: false,
    blocking: false,
    counters: [],
    keywords: [],
    text: "",
    ...over,
  } as unknown as SnapshotCard;
}

function board(over: Partial<Snapshot> = {}): Snapshot {
  return {
    seat: 1,
    battlefield: [],
    hand: [],
    graveyard: [],
    exile: [],
    otherHands: [],
    stack: [],
    casting: [],
    players: [{ seat: 1, name: "Pat" }],
    ...over,
  } as unknown as Snapshot;
}

function decision(over: Record<string, unknown>): Decision {
  return {
    decisionId: 7,
    kind: "confirmPayment",
    prompt: "",
    mandatory: false,
    options: [],
    about: null,
    arrange: null,
    ...over,
  } as unknown as Decision;
}

// --- item 2: Peek footers ------------------------------------------------------------------

describe("every window's Peek says 'or hold Space' (F-0057-C)", () => {
  const hint = (c: Element) => {
    const foot = c.querySelector(".gs-peek-foot");
    expect(foot).not.toBeNull();
    const peek = foot!.querySelector(".gs-win-peek-hint")!;
    expect(peek.querySelector(".gs-peek-btn")).not.toBeNull();
    expect(peek.querySelector(".gs-peek-or")!.textContent).toBe("or hold Space");
    return foot!;
  };

  it("the revealed cards: Peek on the left, Close on the right", () => {
    const reveal: SnapshotReveal = {
      key: "reveal:1",
      title: "Goblin Ringleader revealed:",
      cards: [card({ id: "revealed:1:0", name: "Goblin Piker" })],
    };
    const c = render(
      <RevealTray
        reveal={reveal}
        geometry={geometry}
        atTop={false}
        artUrl={(a) => a}
        onClose={vi.fn()}
      />,
    ).container;
    const foot = hint(c);
    // Close is in the footer's right half, not beside Peek.
    expect(foot.querySelector(".gs-peek-foot-buttons .gs-reveal-close")!.textContent).toBe("Close");
    expect(c.querySelector(".gs-reveal-head .gs-peek-btn")).toBeNull();
  });

  it("a card's close-up and a stack card's", () => {
    const b = board({
      battlefield: [card({})],
      stack: [
        {
          id: "stack:1",
          description: "Lightning Bolt deals 3 damage",
          source: null,
          name: "Lightning Bolt",
          controller: 1,
          kind: "spell",
          targets: [],
          art: null,
        },
      ] as never,
    });
    const one = render(
      <Inspect
        card={card({})}
        name="Elvish Eulogist"
        costNow={null}
        artUrl={(a) => a}
        board={b}
        mySeat={1}
        onClose={vi.fn()}
      />,
    ).container;
    expect(hint(one).querySelector(".gs-peek-foot-buttons")!.textContent).toBe("Close");
    const two = render(
      <StackInspect board={b} id="stack:1" mySeat={1} artUrl={(a) => a} onClose={vi.fn()} />,
    ).container;
    expect(hint(two).querySelector(".gs-peek-foot-buttons")!.textContent).toBe("Close");
  });

  it("a graveyard opened: the hint at the foot, clear of the close", () => {
    const b = board({ graveyard: [card({ id: "card:9", name: "Llanowar Elves" })] });
    const c = render(
      <ZoneViewer
        board={b}
        seat={1}
        zone="graveyard"
        mySeat={1}
        artUrl={(a) => a}
        onZone={vi.fn()}
        onInspect={vi.fn()}
        onClose={vi.fn()}
      />,
    ).container;
    hint(c);
    expect(c.querySelector(".gs-ztray-head .gs-peek-btn")).toBeNull();
  });

  it("a player's list", () => {
    const c = render(<TestPlate player={plainPlayer({ command: ["Chandra emblem"] })} />).container;
    fireEvent.click(c.querySelector(".gs-mark")!);
    expect(hint(c).querySelector(".gs-peek-foot-buttons")!.textContent).toBe("Close");
  });
});

// --- item 3: a cost you chose to pay ------------------------------------------------------

describe("a chosen cost: the effect, 'Cancel' and the action (F-0057-D)", () => {
  const eulogist = decision({
    prompt: "Sacrifice Elvish Eulogist?",
    options: [{ actionId: "confirm:yes", role: "yes", label: "Pay the cost" }],
    about: {
      name: "Elvish Eulogist",
      kind: "ability",
      from: null,
      copy: null,
      copies: null,
      card: "card:1",
      act: "Sacrifice",
      effect: "You gain 1 life for each Elf card in your graveyard.",
    },
  });

  it("asks once, says what it does, and its buttons are Cancel and Sacrifice", () => {
    const onAnswer = vi.fn();
    const c = render(
      <ConfirmWindow
        decision={eulogist}
        board={board({ battlefield: [card({})] })}
        anchor={box(400, 500)}
        geometry={geometry}
        busy={false}
        artUrl={(a) => a}
        onAnswer={onAnswer}
        onYesToAll={vi.fn()}
        onSkipAll={vi.fn()}
      />,
    ).container;
    expect(c.querySelector(".gs-win-title")!.textContent).toBe("Sacrifice Elvish Eulogist?");
    // The question is not said twice: the line is the effect.
    expect(c.textContent.split("Sacrifice Elvish Eulogist?").length - 1).toBe(1);
    expect(c.querySelector(".gs-cost-effect")!.textContent).toBe(
      "You gain 1 life for each Elf card in your graveyard.",
    );
    const buttons = [...c.querySelectorAll(".gs-win-actions > button")].map((b) => b.textContent);
    expect(buttons).toEqual(["Cancel", "Sacrifice"]);
    fireEvent.click(c.querySelector(".gs-cost-act")!);
    expect(onAnswer).toHaveBeenCalledWith("confirm:yes");
  });

  it("a trigger's own 'you may pay' is still Skip and Pay", () => {
    const c = render(
      <ConfirmWindow
        decision={decision({
          prompt: "Pay {2}{R} for Skirk Drill Sergeant?",
          options: [
            {
              actionId: "confirm:yes",
              role: "yes",
              label: "Yes, pay {2}{R} for Skirk Drill Sergeant",
            },
            { actionId: "confirm:no", role: "no", label: "No" },
          ],
          about: {
            name: "Skirk Drill Sergeant",
            kind: "trigger",
            from: null,
            copy: null,
            copies: null,
          },
        })}
        board={board()}
        anchor={box(400, 500)}
        geometry={geometry}
        busy={false}
        artUrl={(a) => a}
        onAnswer={vi.fn()}
        onYesToAll={vi.fn()}
        onSkipAll={vi.fn()}
      />,
    ).container;
    const buttons = [...c.querySelectorAll(".gs-win-actions > button")].map((b) => b.textContent);
    expect(buttons).toEqual(["Don't Pay", "Pay"]);
  });
});

// --- item 4: the To pay pill ---------------------------------------------------------------

describe("what's still to pay, under the stack card (F-0057-E)", () => {
  beforeEach(() => {
    // jsdom does no layout: give the board a size and a ResizeObserver.
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1920);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(1080);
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
  });

  // Spec 0254 (Decision 120) -- small circles under the card, no words.
  it("shows the cost's circles under the top stack card, with no words", () => {
    const c = render(
      <Board
        battlefield={[]}
        hand={[]}
        viewerSeat={1}
        artUrl={(a: string) => a}
        stack={[
          { id: "stack:1", name: "Rhystic Study", source: null, targets: [], kind: "trigger" },
        ]}
        stackPay={[
          { symbol: "1", paid: false, generic: true },
          { symbol: "1", paid: false, generic: true },
        ]}
      />,
    ).container;
    const row = c.querySelector(".bf-stack-slot .bf-owe-pips");
    expect(row).not.toBeNull();
    expect(row!.querySelectorAll(".bf-owe-pip")).toHaveLength(2);
    expect(row!.textContent).toBe("");
    expect(c.textContent).not.toContain("Still to pay");
  });
});

// --- item 5: play it, or throw it away ----------------------------------------------------

describe("a card's play is the main choice; discarding it is marked (F-0057-H)", () => {
  const cave = card({ id: "card:5", name: "Forgotten Cave", kind: "land", types: "Land" });
  const options: DecisionOption[] = [
    {
      actionId: "action:20:card:5",
      label:
        "Forgotten Cave · {R}, Discard Forgotten Cave · Cycling ({R}, Discard this card: Draw a card.)",
      objectId: "card:5",
      payable: true,
      cost: null,
      use: {
        kind: "cycling",
        title: "Cycle it instead",
        cost: "{R}",
        line: "Discard Forgotten Cave and draw a card. You won't have it as a land.",
      },
    },
    {
      actionId: "action:19:card:5",
      label: "Forgotten Cave · no cost · Play land",
      objectId: "card:5",
      payable: true,
      cost: null,
      use: { kind: "land", title: "Play it as your land", cost: null, line: "It comes in tapped." },
    },
  ];

  it("puts the play first, gold, and the cycling red, saying what is lost", () => {
    const onChoose = vi.fn();
    const c = render(
      <ActionPopup
        anchor={box(500, 900)}
        geometry={geometry}
        name="Forgotten Cave"
        card={cave}
        artUrl={(a) => a}
        options={options}
        notNow={[]}
        why={null}
        busy={false}
        onChoose={onChoose}
        onInspect={vi.fn()}
        onClose={vi.fn()}
      />,
    ).container;
    const rows = [...c.querySelectorAll<HTMLButtonElement>(".gs-ab-use")];
    expect(rows.map((r) => r.dataset["use"])).toEqual(["land", "cycling"]);
    expect(rows[0]!.classList.contains("gs-ab-play")).toBe(true);
    expect(rows[0]!.textContent).toContain("Play it as your land");
    expect(rows[0]!.textContent).toContain("It comes in tapped.");
    expect(rows[1]!.classList.contains("gs-ab-discard")).toBe(true);
    expect(rows[1]!.querySelector(".gs-ab-title")!.textContent).toBe("Cycle it instead: ");
    expect(rows[1]!.querySelectorAll(".gs-ab-title img.bf-pip")).toHaveLength(1);
    expect(rows[1]!.querySelector(".gs-ab-line")!.textContent).toBe(
      "Discard Forgotten Cave and draw a card. You won't have it as a land.",
    );
    // The play is the one focused first: Enter plays, never discards.
    expect(document.activeElement).toBe(rows[0]);
    fireEvent.click(rows[1]!);
    expect(onChoose).toHaveBeenCalledWith("action:20:card:5");
  });

  it("leaves a card without such a choice as it was", () => {
    const c = render(
      <ActionPopup
        anchor={box(500, 900)}
        geometry={geometry}
        name="Shock"
        card={card({ name: "Shock" })}
        artUrl={(a) => a}
        options={[
          {
            actionId: "action:3:card:2",
            label: "Shock · {R} · Shock deals 2 damage to any target.",
            objectId: "card:2",
            payable: true,
            cost: "{R}",
          },
        ]}
        notNow={[]}
        why={null}
        busy={false}
        onChoose={vi.fn()}
        onInspect={vi.fn()}
        onClose={vi.fn()}
      />,
    ).container;
    expect(c.querySelector(".gs-ab-use")).toBeNull();
    expect(c.querySelector(".gs-ab")!.textContent).toContain("Shock deals 2 damage");
  });
});

// --- item 6: windows by the card asking ----------------------------------------------------
// Spec 0173 (Decision 35) replaced item 6's rule ("else by the stack"): the
// window now always points at its card, by pointing.ts; these keep item 6's
// intent (above a hand card, beside a battlefield card, never over a card to
// click) under the new rule.

describe("windows sit by the card asking (F-0057-F, as amended by spec 0173)", () => {
  const g2 = {
    ...geometry,
    play: { x: 0, y: 0, w: 1700, h: 1080 },
  };
  const ask = (card: Box, over: Partial<Parameters<typeof placeWindow>[0]> = {}) => ({
    card,
    keep: [],
    yourLands: [],
    theirLands: [],
    rest: [],
    ...over,
  });
  const size = { w: 380, h: 240 };

  it("a hand card: above it, pointing down", () => {
    const hand = box(600, 800);
    const placed = placeWindow(ask(hand, { inHand: true }), size, tableFor(g2));
    expect(placed.side).toBe("above");
    expect(placed.y + placed.h).toBeLessThanOrEqual(hand.y);
    expect(placed.x).toBeLessThanOrEqual(hand.x + hand.w / 2);
    expect(placed.x + placed.w).toBeGreaterThanOrEqual(hand.x + hand.w / 2);
  });

  it("a battlefield card: beside it, on the side with room", () => {
    expect(placeWindow(ask(box(200, 400)), size, tableFor(g2)).side).toBe("right");
    const near = box(1300, 400);
    const placed = placeWindow(ask(near), size, tableFor(g2));
    expect(placed.side).toBe("left");
    expect(placed.x + placed.w).toBeLessThanOrEqual(near.x);
  });

  it("never over a card to click: above or below it instead, still pointing at it", () => {
    const left = box(200, 400);
    const blocking = [box(330, 400, 400, 300), box(0, 400, 190, 300)];
    const placed = placeWindow(ask(left, { keep: blocking }), size, tableFor(g2));
    expect(["above", "below"]).toContain(placed.side);
    for (const b of blocking) {
      const covers =
        placed.x < b.x + b.w &&
        b.x < placed.x + placed.w &&
        placed.y < b.y + b.h &&
        b.y < placed.y + placed.h;
      expect(covers).toBe(false);
    }
  });

  it("the game names the card -- an ability, a card in hand, and a trigger's source too", () => {
    const eulogist = card({ id: "card:1" });
    const b = board({
      battlefield: [eulogist],
      hand: [card({ id: "card:4", name: "Wren's Run Vanquisher" })],
    });
    const at = (id: string) =>
      id === "card:1" ? box(300, 400) : id === "card:4" ? box(700, 900) : null;
    const about = (over: Record<string, unknown>) =>
      decision({
        about: { name: "x", kind: "ability", from: null, copy: null, copies: null, ...over },
      });
    expect(subjectOf(about({ card: "card:1" }), b, at, null)?.id).toBe("card:1");
    // getAbilityToPlay: which way to cast the card in hand.
    expect(subjectOf(about({ kind: "card", card: "card:4" }), b, at, null)?.inHand).toBe(true);
    // Spec 0173: a trigger points at its source while you choose.
    expect(subjectOf(about({ kind: "trigger", card: "card:1" }), b, at, null)?.id).toBe("card:1");
    expect(subjectOf(decision({}), b, at, null)).toBeNull();
  });

  it("the bubble points at the card from the side it takes", () => {
    const c = render(
      <Bubble
        anchor={box(200, 400)}
        geometry={g2}
        from="Elvish Eulogist"
        title="Sacrifice Elvish Eulogist?"
        actions={null}
      />,
    ).container;
    const bubble = c.querySelector<HTMLElement>(".gs-bubble")!;
    expect(bubble.dataset["side"]).toBe("right");
    expect(bubble.classList.contains("gs-bubble-right")).toBe(true);
    expect(parseFloat(bubble.style.left)).toBeGreaterThan(300);
  });
});

// --- item 1: the card being cast ----------------------------------------------------------

// Spec 0068 supersedes item 1's "does not move aside" and "stays where it
// was between questions": the card never moves from its one place, so there
// is no spot to keep. Its flight back starts there. Spec 0110: that place
// is the stack's next slot (castingStackBox), no longer the middle.
describe("the card being cast (F-0057-B, as specs 0068 and 0110)", () => {
  it("flies back from its place at the stack's next slot, where it always is", () => {
    const g = layoutGeometry({ width: 1920, height: 1080 });
    const middle = castingStackBox(g, 0);
    const c = render(
      <CastingFlight
        card={card({ id: "card:3", name: "Allosaurus Rider" })}
        geometry={g}
        box={middle}
        to={box(600, 900)}
        artUrl={(a) => a}
        onDone={vi.fn()}
      />,
    ).container;
    const flying = c.querySelector<HTMLElement>(".gs-cast-leaving")!;
    expect(flying.style.left).toBe(styled("left", `${middle.x}px`));
    expect(flying.style.top).toBe(styled("top", `${middle.y}px`));
  });
});
