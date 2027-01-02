// The Pass button's words.

import { describe, expect, it } from "vitest";
import type { MatchOutcome } from "../../lobby/state";
import type { Snapshot } from "../../match/board";
import { combatPart, gameOverWords, passWords, waitingLine } from "./stops";

function board(
  phase: string,
  activeSeat: number,
  stack: { name: string }[] = [],
  battlefield: { seat: number; attacking: boolean }[] = [],
): Snapshot {
  return {
    phase,
    activeSeat,
    stack,
    battlefield,
    hand: [],
    graveyard: [],
    exile: [],
    players: [
      { seat: 1, name: "Alice" },
      { seat: 2, name: "Bob" },
    ],
  } as unknown as Snapshot;
}

/** A creature on the battlefield, for the combat words. */
const creature = (id: string, seat: number, power: number, more: object = {}) => ({
  id,
  seat,
  power,
  kind: "creature",
  tapped: false,
  sick: false,
  attacking: false,
  blocking: false,
  keywords: [],
  name: `Bear ${id}`,
  ...more,
});

describe("passWords", () => {
  it("says what passing does next, as MTG Arena's button does", () => {
    expect(passWords(board("UPKEEP", 1), 1).word).toBe("Next");
    // A short line; the note says it whole.
    expect(passWords(board("MAIN2", 1), 1)).toEqual({
      word: "End Turn",
      sub: "Their turn next",
      note: "Over to Bob",
    });
    const attack = [creature("card:1", 1, 2, { attacking: true })];
    expect(passWords(board("COMBAT_DECLARE_BLOCKERS", 1, [], attack), 1)).toEqual({
      word: "Next",
      sub: "To damage",
      note: "To damage",
    });
    // Nobody attacked: combat is over, on either side of the table.
    expect(passWords(board("COMBAT_DECLARE_ATTACKERS", 1), 1).sub).toBe("To Main 2");
    expect(passWords(board("COMBAT_DECLARE_ATTACKERS", 2), 1).sub).toBe("On to Main 2");
    expect(passWords(board("COMBAT_DECLARE_ATTACKERS", 2), 1).note).toBe("Bob goes on to Main 2");
    expect(passWords(board("COMBAT_END", 1), 1)).toEqual({
      word: "Next",
      sub: "To Main 2",
      note: "To Main 2",
    });
  });

  it("from Main 1, says where a pass lands: attacks only when something could attack", () => {
    const ready = board("MAIN1", 1, [], [creature("card:1", 1, 2)] as never[]);
    expect(passWords(ready, 1)).toEqual({ word: "Next", sub: "To attacks", note: "To attacks" });
    // Tapped, summoning sick or a defender: nothing can attack.
    for (const more of [{ tapped: true }, { sick: true }, { keywords: ["Defender"] }]) {
      const idle = board("MAIN1", 1, [], [creature("card:1", 1, 2, more)] as never[]);
      expect(passWords(idle, 1)).toEqual({
        word: "Next",
        sub: "To Main 2",
        note: "Nothing can attack, so this goes on to Main 2.",
      });
    }
    // Haste attacks the turn it arrives.
    const hasty = board("MAIN1", 1, [], [
      creature("card:1", 1, 2, { sick: true, keywords: ["Haste"] }),
    ] as never[]);
    expect(passWords(hasty, 1).sub).toBe("To attacks");
  });

  it("on the opponent's turn says where they go next", () => {
    expect(passWords(board("MAIN1", 2), 1)).toEqual({
      word: "Pass",
      sub: "On to combat",
      note: "Bob goes on to combat",
    });
    expect(passWords(board("UPKEEP", 2), 1).sub).toBe("On to their draw");
    expect(passWords(board("UPKEEP", 2), 1).note).toBe("Bob goes on to their draw");
    expect(passWords(board("MAIN2", 2), 1).note).toBe("Bob goes on to their end step");
    expect(passWords(board("END_OF_TURN", 2), 1).sub).toBe("Your turn next");
  });

  it("names whose spell resolves and what it targets", () => {
    const bolt = (controller: number, targets: object[]) =>
      board("MAIN1", 1, [{ name: "Lightning Bolt", kind: "spell", controller, targets } as never]);
    // The button says whose and what; the note names it and its target.
    expect(passWords(bolt(2, [{ player: 1 }]), 1)).toEqual({
      word: "Resolve",
      sub: "Their spell",
      note: "Bob's Lightning Bolt at you",
    });
    expect(passWords(bolt(1, [{ player: 2 }]), 1).sub).toBe("Your spell");
    expect(passWords(bolt(1, [{ player: 2 }]), 1).note).toBe("Your Lightning Bolt at Bob");
    const atBear = {
      ...bolt(2, [{ object: "card:7" }, { player: 1 }]),
      battlefield: [creature("card:7", 1, 2)],
    } as unknown as Snapshot;
    expect(passWords(atBear, 1).note).toBe("Bob's Lightning Bolt at Bear card:7 and you");
    expect(passWords(bolt(2, []), 1).note).toBe("Bob's Lightning Bolt");
  });

  it("names a target in a graveyard", () => {
    const reanimate = {
      ...board("MAIN1", 1, [
        {
          name: "Reanimate",
          kind: "spell",
          controller: 1,
          targets: [{ object: "card:8" }],
        } as never,
      ]),
      graveyard: [{ id: "card:8", name: "Griselbrand", faceDown: false, known: true }],
    } as unknown as Snapshot;
    expect(passWords(reanimate, 1).note).toBe("Your Reanimate at Griselbrand");
  });

  it("an extra or a skipped turn: says whose turn is really next", () => {
    const with_ = (active: number, seat: number, kind: string) => {
      const b = board("MAIN2", active);
      return {
        ...b,
        players: b.players.map((p) => (p.seat === seat ? { ...p, states: [{ kind, n: 1 }] } : p)),
      } as Snapshot;
    };
    expect(passWords(board("MAIN2", 1), 1).sub).toBe("Their turn next");
    expect(passWords(with_(1, 1, "extraTurn"), 1).sub).toBe("Your turn next");
    expect(passWords(with_(1, 2, "skipTurn"), 1).sub).toBe("Your turn next");
    const end = (b: Snapshot) => passWords({ ...b, phase: "END_OF_TURN" }, 1).sub;
    expect(end(board("MAIN2", 2))).toBe("Your turn next");
    expect(end(with_(2, 2, "extraTurn"))).toBe("Their turn next");
  });

  it("while they attack, says the blocks come next, with the power coming", () => {
    const attacking = [
      creature("card:1", 2, 3, { attacking: true }),
      creature("card:2", 2, 4, { attacking: true }),
      creature("card:3", 1, 2),
    ];
    expect(passWords(board("COMBAT_DECLARE_ATTACKERS", 2, [], attacking), 1)).toEqual({
      word: "To Blocks",
      sub: "2 attackers, 7 power",
      note: "2 attackers with 7 power coming",
    });
    const blocked = {
      ...board("COMBAT_DECLARE_BLOCKERS", 2, [], attacking),
      combat: {
        attackers: [
          { id: "card:1", target: { player: 1 } },
          { id: "card:2", target: { player: 1 } },
        ],
        blocks: [{ blocker: "card:3", attacker: "card:2" }],
      },
    } as unknown as Snapshot;
    expect(passWords(blocked, 1)).toEqual({
      word: "To Damage",
      sub: "3 power gets through",
      note: "3 power gets through",
    });
    // No attack, or another step of their turn: back to them.
    expect(passWords(board("COMBAT_DECLARE_ATTACKERS", 2, [], []), 1).word).toBe("Pass");
    expect(passWords(board("COMBAT_END", 2, [], attacking), 1).word).toBe("Pass");
  });
});

describe("gameOverWords", () => {
  const outcome = (winningSeat: number | null, more: object = {}) =>
    ({
      kind: "WINNER",
      winningSeat,
      endedOnTurn: 7,
      reason: null,
      concededSeat: null,
      ...more,
    }) as MatchOutcome;
  const lives = (one: number, two: number) =>
    ({
      ...board("MAIN1", 1),
      players: [
        { seat: 1, name: "Alice", life: one },
        { seat: 2, name: "Bob", life: two },
      ],
    }) as unknown as Snapshot;

  it("says who won, and why when the board shows it", () => {
    expect(gameOverWords(lives(5, 0), 1, outcome(1))).toEqual({
      word: "You won",
      sub: "Bob's life fell to 0",
      turn: "Turn 7",
    });
    expect(gameOverWords(lives(0, 5), 1, outcome(2))).toEqual({
      word: "Bob won",
      sub: "Your life fell to 0",
      turn: "Turn 7",
    });
    expect(gameOverWords(lives(5, 5), 1, outcome(1, { concededSeat: 2 })).sub).toBe("Bob conceded");
    expect(gameOverWords(lives(5, 5), 1, outcome(2, { concededSeat: 1 })).sub).toBe("You conceded");
    // Nothing to say why: the turn alone, never said twice.
    expect(gameOverWords(lives(5, 5), 1, outcome(1)).sub).toBe("");
  });

  it("gives Forge's reason for the loss", () => {
    expect(gameOverWords(lives(5, 5), 1, outcome(1, { lossReason: "Milled" })).sub).toBe(
      "Bob had to draw from an empty library",
    );
    expect(gameOverWords(lives(5, 5), 1, outcome(2, { lossReason: "Milled" })).sub).toBe(
      "You had to draw from an empty library",
    );
    expect(gameOverWords(lives(5, 0), 1, outcome(1, { lossReason: "Unheard" })).sub).toBe(
      "Bob's life fell to 0",
    );
  });

  // A negative life is said as it is.
  it("says where a life fell to, below zero too", () => {
    expect(gameOverWords(lives(14, -3), 1, outcome(1, { lossReason: "LifeReachedZero" }))).toEqual({
      word: "You won",
      sub: "Bob's life fell to -3",
      turn: "Turn 7",
    });
    expect(gameOverWords(lives(-12, 3), 1, outcome(2, { lossReason: "LifeReachedZero" })).sub).toBe(
      "Your life fell to -12",
    );
    expect(gameOverWords(lives(5, -3), -1, outcome(1, { lossReason: "LifeReachedZero" })).sub).toBe(
      "Bob's life fell to -3",
    );
    // No reason sent: the board says it.
    expect(gameOverWords(lives(5, -1), 1, outcome(1)).sub).toBe("Bob's life fell to -1");
    // A concession with life still above zero stays a concession.
    expect(gameOverWords(lives(5, 4), 1, outcome(1, { concededSeat: 2 })).sub).toBe("Bob conceded");
  });

  it("says Game over without a winner", () => {
    expect(gameOverWords(lives(5, 5), 1, null).word).toBe("Game over");
    expect(gameOverWords(lives(5, 5), 1, { ...outcome(null), kind: "DRAW" }).word).toBe("A draw");
    expect(gameOverWords(lives(5, 5), 1, null, true).sub).toBe(
      "Something went wrong, so this game has no winner. The admins have the details.",
    );
  });

  it("gives Forge's own sentence for an alternate win, word for word", () => {
    const maniac = outcome(1, { reason: "has won due to effect of 'Laboratory Maniac'" });
    expect(gameOverWords(lives(20, 20), 2, maniac)).toEqual({
      word: "Alice won",
      sub: "Alice won because of Laboratory Maniac",
      turn: "Turn 7",
    });
  });

  it("a spectator is nobody's you", () => {
    expect(gameOverWords(lives(5, 0), -1, outcome(1))).toEqual({
      word: "Alice won",
      sub: "Bob's life fell to 0",
      turn: "Turn 7",
    });
  });
});

// Owner report 2026-10-23: while Krenko made Goblins, each
// screen said it was waiting for the other player. Whose
// move, in plain words, what the screen shows them doing, and the seat.
describe("waitingLine", () => {
  const krenko = { name: "Krenko, Mob Boss", controller: 1 };
  const table = (prioritySeat: number, stack: object[] = []) =>
    ({ ...board("MAIN1", 1, stack as { name: string }[]), prioritySeat }) as Snapshot;
  const moment = { word: "One moment", sub: "", note: "", seat: null };

  it("while nobody is asked, both players read Resolving, naming the top of the stack", () => {
    const busy = table(2, [krenko]);
    // Whose it is on the button, the card named in the note.
    const resolving = (sub: string) => ({
      word: "Resolving…",
      sub,
      note: "Krenko, Mob Boss",
      seat: null,
    });
    expect(waitingLine(busy, 1, { seat: null }, 2, true)).toEqual(resolving("Your ability"));
    expect(waitingLine(busy, 2, { seat: null }, 2, true)).toEqual(resolving("Their ability"));
    expect(waitingLine(table(2), 1, { seat: null }, 2, true)).toEqual({
      word: "Resolving…",
      sub: "",
      note: "",
      seat: null,
    });
  });

  it("never names a player who is out: the move is whoever's has it now", () => {
    const players = [
      { seat: 1, name: "Dana", out: "conceded" },
      { seat: 2, name: "Cinder" },
    ];
    const left = { ...table(2), players } as unknown as Snapshot;
    expect(waitingLine(left, 1, { seat: null }, 1, false).word).toBe("Cinder's move");
    expect(waitingLine(left, -1, { seat: 1 }, 1, false).word).toBe("Cinder's move");
  });

  it("names the seat the server says is asked, not the one with priority", () => {
    // Priority says seat 2; the server says seat 1 is deciding.
    expect(waitingLine(table(2), 2, { seat: 1 }, 1, false)).toEqual({
      word: "Alice's move",
      sub: "Main 1, their turn",
      note: "Main 1, their turn",
      seat: 1,
    });
    expect(waitingLine(table(2), 1, { seat: 1 }, 1, false)).toEqual(moment);
  });

  it("between 2 questions, stays on whoever was last asked rather than flicker", () => {
    expect(waitingLine(table(2), 1, { seat: null }, 2, false)).toEqual({
      word: "Bob's move",
      sub: "Main 1, your turn",
      note: "Main 1, your turn",
      seat: 2,
    });
    expect(waitingLine(table(2), 1, { seat: null }, null, false)).toEqual(moment);
  });

  it("says what the other player is doing when the screen shows it", () => {
    const at = (phase: string, active: number, field: object[] = [], stack: object[] = []) =>
      ({
        ...board(phase, active, stack as { name: string }[], field as never[]),
        prioritySeat: 2,
      }) as Snapshot;
    const sub = (b: Snapshot) => waitingLine(b, 1, { seat: 2 }, 2, false).sub;
    expect(sub(at("COMBAT_DECLARE_ATTACKERS", 2))).toBe("Choosing attackers");
    expect(sub(at("COMBAT_DECLARE_BLOCKERS", 1))).toBe("Choosing blockers");
    // Once they have declared, the step's priority follows: not choosing.
    expect(sub(at("COMBAT_DECLARE_BLOCKERS", 1, [{ seat: 2, blocking: true }]))).toBe(
      "Combat, your turn",
    );
    expect(sub(at("MAIN1", 1, [], [{ name: "Shock", controller: 1 }]))).toBe("May respond");
    expect(
      waitingLine(at("MAIN1", 1, [], [{ name: "Shock", controller: 1 }]), 1, { seat: 2 }, 2, false)
        .note,
    ).toBe("May respond to your Shock");
    // The server's word for what they are doing wins,
    // and a choice that isn't priority is never "May respond".
    // The owner's choice: "for" names the decision's SUBJECT, never the
    // stack's top; no subject, no "for".
    // The card is named in the note; the button says what.
    const doing = (b: Snapshot, word: string | null, subject: string | null = null) =>
      waitingLine(b, 1, { seat: 2, doing: word, subject }, 2, false).note;
    const doingShort = (b: Snapshot, word: string | null, subject: string | null = null) =>
      waitingLine(b, 1, { seat: 2, doing: word, subject }, 2, false).sub;
    const fof = at("MAIN1", 1, [], [{ id: "stack:1", name: "Fact or Fiction", controller: 1 }]);
    expect(doing(fof, "Splitting the cards")).toBe("Splitting the cards");
    expect(doing(fof, "Choosing", "stack:1")).toBe("Making a choice for your Fact or Fiction");
    expect(doingShort(fof, "Choosing", "stack:1")).toBe("Making a choice");
    expect(doingShort(fof, null)).toBe("May respond");
    // A server word too long for the button's line: said short, whole in the note.
    expect(doingShort(fof, "Choosing the order of the cards to put back")).toBe("Making a choice");
    expect(doing(fof, "Choosing the order of the cards to put back")).toBe(
      "Choosing the order of the cards to put back",
    );
    // The stack's top is never guessed at.
    expect(doing(fof, "Choosing")).toBe("Making a choice");
    expect(
      doing(
        at("MAIN1", 2, [], [{ id: "stack:4", name: "Ponder", controller: 2 }]),
        "Choosing",
        "stack:4",
      ),
    ).toBe("Making a choice for their Ponder");
    expect(doing(fof, null)).toBe("May respond to your Fact or Fiction");
    // A name that starts with "The" takes no whose: never "your The Monarch".
    const crown = at("MAIN1", 1, [], [{ id: "stack:2", name: "The Monarch", controller: 1 }]);
    expect(waitingLine(crown, 1, { seat: 2 }, 2, false).note).toBe("May respond to The Monarch");
    expect(doing(crown, "Choosing", "stack:2")).toBe("Making a choice for The Monarch");
    expect(
      doing(
        at("MAIN1", 2, [], [{ id: "stack:3", name: "The Monarch", controller: 2 }]),
        "Choosing",
        "stack:3",
      ),
    ).toBe("Making a choice for The Monarch");
  });

  it("names the decision's subject, from the reader's own board, never a hidden card", () => {
    // Boggart Shenanigans' trigger: its source on the battlefield, nothing on the stack yet.
    const shenanigans = {
      ...board("MAIN1", 2, [], [
        { id: "card:41", seat: 2, name: "Boggart Shenanigans" },
        { id: "card:42", seat: 2, name: "Morph", faceDown: true, known: false },
      ] as never[]),
      prioritySeat: 2,
    } as Snapshot;
    const line = (doing: string, subject: string | null) =>
      waitingLine(shenanigans, 1, { seat: 2, doing, subject }, 2, false).note;
    expect(line("Choosing a target", "card:41")).toBe(
      "Choosing a target for their Boggart Shenanigans",
    );
    // No card name on the button.
    expect(
      waitingLine(
        shenanigans,
        1,
        { seat: 2, doing: "Choosing a target", subject: "card:41" },
        2,
        false,
      ).sub,
    ).toBe("Choosing a target");
    // A face-down card is never named; an unknown subject neither.
    expect(line("Choosing", "card:42")).toBe("Making a choice");
    expect(line("Choosing a target", "card:99")).toBe("Choosing a target");
    // The spell being cast.
    const casting = {
      ...shenanigans,
      casting: [{ id: "card:7", seat: 2, name: "Shock" }],
    } as unknown as Snapshot;
    expect(
      waitingLine(casting, 1, { seat: 2, doing: "Choosing a target", subject: "casting" }, 2, false)
        .note,
    ).toBe("Choosing a target for their Shock");
  });

  it("guesses from priority as before when the server has never said", () => {
    expect(waitingLine(table(2), 1, null, null, false).word).toBe("Bob's move");
    expect(waitingLine(table(1), 1, null, null, false)).toEqual(moment);
    // Their spell on the stack: it is theirs that is going on.
    const theirs = table(1, [{ name: "Shock", controller: 2 }]);
    expect(waitingLine(theirs, 1, null, null, false)).toEqual({
      word: "Bob's move",
      sub: "Main 1, your turn",
      note: "Main 1, your turn",
      seat: 2,
    });
  });

  it("before the first turn, says they are choosing their hand, and how many mulligans", () => {
    const pregame = (mulligans: number) =>
      ({
        ...table(2),
        turn: 0,
        players: [
          { seat: 1, name: "Alice", mulligans: 0 },
          { seat: 2, name: "Bob", mulligans },
        ],
      }) as unknown as Snapshot;
    expect(waitingLine(pregame(0), 1, { seat: 2 }, 2, false).sub).toBe("Choosing their hand");
    expect(waitingLine(pregame(0), 1, { seat: 2 }, 2, false).note).toBe(
      "Choosing their opening hand",
    );
    expect(waitingLine(pregame(1), 1, { seat: 2 }, 2, false).sub).toBe("Mulliganed once");
    expect(waitingLine(pregame(3), 1, { seat: 2 }, 2, false).sub).toBe("Mulliganed 3 times");
  });

  it("a spectator waits for whoever is asked, never for a moment of their own", () => {
    expect(waitingLine(table(1), -1, { seat: 1 }, 1, false).word).toBe("Alice's move");
  });
});

describe("combatPart", () => {
  it("names the part of combat the ladder's Combat row shows", () => {
    expect(combatPart("COMBAT_DECLARE_ATTACKERS")).toBe("Attackers");
    expect(combatPart("COMBAT_DECLARE_BLOCKERS")).toBe("Blockers");
    expect(combatPart("COMBAT_FIRST_STRIKE_DAMAGE")).toBe("Damage");
    expect(combatPart("COMBAT_DAMAGE")).toBe("Damage");
  });

  it("says nothing at the start or end of combat, or outside it", () => {
    expect(combatPart("COMBAT_BEGIN")).toBeNull();
    expect(combatPart("COMBAT_END")).toBeNull();
    expect(combatPart("MAIN1")).toBeNull();
  });
});
