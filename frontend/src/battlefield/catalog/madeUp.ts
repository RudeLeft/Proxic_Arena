// Spec 0198 -- the catalog's made-up cards, players, boards and questions.
// Not a game: nothing here is sent or received. The cards' pictures are the
// made-up scans /dev/board uses (fixture.ts syntheticScan); the shapes are
// the ones the page tests build (wording0113a.test.tsx's board/decision).

import type { Snapshot, SnapshotCard, SnapshotPlayer, StackEntry } from "../../match/board";
import type { Decision, DecisionOption } from "../../match/decision";
import type { BoardCard, StackView } from "../board/boardTypes";
import type { Question } from "../board/interaction";
import type { Anchor } from "../windows/GameWindow";
import type { Geometry } from "../board/layoutTypes";
import type { Common } from "../windows/questionParts";
import { syntheticScan } from "../dev/fixture";
import { avatarUrl } from "../../ui/avatars";

/** A table card ([seat] 1 is yours when the seat switch is off). */
export function tableCard(
  id: string,
  seat: number,
  name: string,
  over: Partial<BoardCard> = {},
): BoardCard {
  return {
    id,
    seat,
    name,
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
    enteredAt: Number(id.replace(/\D/g, "")) || 1,
    art: syntheticScan(name),
    ...over,
  };
}

/** A land or two each side, so the table has its lines. */
export function lands(): BoardCard[] {
  return [
    tableCard("card:901", 1, "Forest", {
      kind: "land",
      types: "Basic Land — Forest",
      power: null,
      toughness: null,
    }),
    tableCard("card:902", 2, "Mountain", {
      kind: "land",
      types: "Basic Land — Mountain",
      power: null,
      toughness: null,
    }),
  ];
}

/** A stack entry for the table, as Board takes it. */
export function stackItem(
  id: string,
  seat: number,
  name: string,
  over: Partial<StackView> = {},
): StackView {
  return {
    id,
    name,
    seat,
    art: syntheticScan(name),
    manaCost: "{R}",
    kind: "spell",
    targets: [],
    caster: avatarUrl(seat === 1 ? "avatar-01" : "avatar-46"),
    ...over,
  } as StackView;
}

/** A snapshot card (the windows and close-ups read these). */
export function snapCard(id: string, name: string, over: Partial<SnapshotCard> = {}): SnapshotCard {
  return {
    id,
    art: syntheticScan(name),
    seat: 1,
    name,
    kind: "creature",
    types: "Creature — Bear",
    power: 2,
    toughness: 2,
    keywords: [],
    counters: [],
    tapped: false,
    sick: false,
    faceDown: false,
    known: true,
    attachedTo: null,
    ...over,
  } as unknown as SnapshotCard;
}

export function player(seat: number, over: Partial<SnapshotPlayer> = {}): SnapshotPlayer {
  return {
    seat,
    name: seat === 1 ? "Alice" : "RudeLeft",
    life: 20,
    handCount: 5,
    libraryCount: 47,
    graveyardCount: 3,
    mulligans: 0,
    counters: [],
    designations: [],
    command: [],
    ringTempted: 0,
    dungeonsCompleted: [],
    manaPool: {},
    states: [],
    ...over,
  };
}

/** A made-up snapshot: Alice (seat 1) and RudeLeft (seat 2), turn 5. */
export function snapshot(over: Partial<Snapshot> = {}): Snapshot {
  return {
    stateRevision: 1,
    gameEpoch: 1,
    dayTime: null,
    seat: 1,
    turn: 5,
    phase: "MAIN1",
    activeSeat: 1,
    prioritySeat: 1,
    notices: [],
    battlefield: [],
    hand: [],
    otherHands: [],
    graveyard: [],
    exile: [],
    stack: [],
    casting: [],
    combat: null,
    damage: null,
    players: [player(1), player(2)],
    ...over,
  };
}

export function stackEntry(
  id: string,
  name: string,
  controller: number,
  over: Partial<StackEntry> = {},
): StackEntry {
  return {
    id,
    description: `${name} deals 3 damage to any target.`,
    source: null,
    name,
    controller,
    kind: "spell",
    targets: [],
    art: syntheticScan(name),
    manaCost: "{R}",
    ...over,
  };
}

export function decision(over: Record<string, unknown>): Decision {
  return {
    decisionId: 7,
    kind: "chooseSingleEntityForEffect",
    prompt: "",
    mandatory: false,
    options: [],
    about: null,
    arrange: null,
    looking: [],
    ...over,
  } as unknown as Decision;
}

export const option = (actionId: string, over: Partial<DecisionOption> = {}): DecisionOption => ({
  actionId,
  label: null,
  objectId: null,
  payable: true,
  cost: null,
  ...over,
});

export function question(d: Decision, over: Partial<Question> = {}): Question {
  return {
    listed: d.options,
    onBoard: new Map(),
    cancel: null,
    context: "choose",
    canPass: true,
    chosen: [],
    ...over,
  } as unknown as Question;
}

/** A window's common props, pointing at a card box in the stage. */
export function common(
  d: Decision,
  b: Snapshot,
  g: Geometry,
  anchor: Anchor,
  heading: string,
): Common {
  return {
    decision: d,
    question: question(d),
    board: b,
    geometry: g,
    anchor,
    busy: false,
    notice: null,
    heading,
    passWord: "Pass",
    artUrl: (a: string) => a,
    onAnswer: () => {},
  };
}
