// @vitest-environment jsdom
// A game for 3 or 4 when a player loses, stays away or asks to end it: the others play on.
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { asOutcome } from "../../lobby/readMessages";
import type { Snapshot } from "../../match/board";
import { EMPTY_MATCH, reduceMatch } from "../../match/state";
import { abandonText } from "../../match/words";
import { endingOf } from "../motion/gameEnd";
import { gameOverWords, outWords } from "../plate/stops";
import { useAbandonShown } from "./AbandonWindow";
import { AwayWindow } from "./AwayWindow";
import { EndAsk } from "./GameMenu";
import { OutWindow } from "./OutWindow";

afterEach(cleanup);

const button = (c: HTMLElement, name: string) =>
  [...c.querySelectorAll("button")].find((b) => b.textContent === name)!;

const away = (playOn: { agreed: string[]; waiting: string[] } | null, started = true) =>
  render(
    <AwayWindow
      name="Pat"
      face={null}
      minutes={10}
      note={null}
      sent={false}
      started={started}
      playOn={playOn}
      onWait={vi.fn()}
      onEnd={vi.fn()}
    />,
  ).container;

describe("a player gone 10 minutes", () => {
  it("is played on without once everyone here agrees, and the window says who has", () => {
    let c = away({ agreed: [], waiting: ["Alex", "you"] });
    expect(c.textContent).toContain("Playing on without Pat counts as Pat conceding.");
    expect(c.textContent).toContain("Everyone here has to agree.");
    expect(c.textContent).not.toContain("Waiting for");
    expect(button(c, "Play on Without Them")).toBeTruthy();
    cleanup();
    c = away({ agreed: ["Alex"], waiting: ["you"] });
    expect(c.textContent).toContain("Alex agreed. Waiting for you.");
    cleanup();
    // The computer has nothing to agree to.
    c = away({ agreed: [], waiting: ["you"] });
    expect(c.textContent).not.toContain("Everyone");
  });

  it("with nobody else left to play, you win; before the first turn nobody does", () => {
    expect(button(away(null), "End the game. You win.")).toBeTruthy();
    cleanup();
    expect(away({ agreed: [], waiting: ["you"] }, false).textContent).toContain("nobody wins");
  });

  it("the server's word on who agreed is kept until they are back", () => {
    const gone = { type: "MATCH_PAUSED", seat: 4, since: 5, awayAt: 6, now: 7 };
    const agreed = reduceMatch(EMPTY_MATCH, { ...gone, agreed: [1, 2] });
    expect(agreed.paused?.[4]?.agreed).toEqual([1, 2]);
    expect(reduceMatch(agreed, { ...gone, back: true }).paused?.[4]?.agreed).toEqual([]);
  });
});

describe("Abandon Game asks everyone still playing", () => {
  const asked = (agreed?: number[]) =>
    reduceMatch(EMPTY_MATCH, {
      type: "ABANDON_ASKED",
      seat: 1,
      now: Date.now(),
      aloneAt: Date.now() + 120_000,
      agreed,
    });
  function Shown({ agreed, seat }: { agreed?: number[]; seat: number | null }) {
    return <p>{useAbandonShown(asked(agreed).abandon, seat).shown ?? "nothing"}</p>;
  }

  it("until each has answered, and never somebody who is out", () => {
    const shown = (seat: number | null, agreed?: number[]) => {
      const text = render(<Shown seat={seat} {...(agreed ? { agreed } : {})} />).container
        .textContent;
      cleanup();
      return text;
    };
    expect(shown(2)).toBe("asked");
    expect(shown(2, [2])).toBe("nothing");
    expect(shown(3, [2])).toBe("asked");
    expect(shown(null)).toBe("nothing");
  });

  it("says who is still to answer, and who plays on", () => {
    expect(abandonText(asked([2]).abandon, 1, "Sam", ["Sam", "Alex"])).toBe(
      "Ending the game if everyone agrees. Waiting for Sam and Alex.",
    );
    expect(abandonText(asked().abandon, 3, "Sam", ["Sam"])).toBeNull();
    const no = reduceMatch(asked([2]), { type: "ABANDON_DECLINED", seat: 1, by: 3 });
    expect(no.abandon).toMatchObject({ declined: true, by: 3 });
  });

  it("the gear's questions say the others play on", () => {
    const ask = (what: "concede" | "abandon" | "leave") => {
      const c = render(
        <EndAsk
          what={what}
          opponent="Sam"
          many
          asks
          busy={false}
          onEnd={vi.fn()}
          onKeep={vi.fn()}
        />,
      ).container;
      const text = c.textContent;
      cleanup();
      return text;
    };
    expect(ask("concede")).toContain("You lose, and the others play on.");
    expect(ask("abandon")).toContain("Ask Everyone to End This Game?");
    expect(ask("leave")).toContain("The others play on, and you can't come back to watch.");
  });
});

describe("out of a game the others play on", () => {
  it("says why, and offers to watch or to leave", async () => {
    const stay = vi.fn();
    const leave = vi.fn(() => Promise.resolve("That did not reach the game."));
    const c = render(
      <OutWindow why={outWords("LifeReachedZero", { life: -2 })} onStay={stay} onLeave={leave} />,
    ).container;
    expect(c.textContent).toContain("Your life fell to -2. The others play on.");
    await act(() => {
      fireEvent.click(button(c, "Leave the Game"));
      return Promise.resolve();
    });
    expect(c.textContent).toContain("That did not reach the game.");
    fireEvent.click(button(c, "Keep Watching"));
    expect(stay).toHaveBeenCalledOnce();
    expect(outWords("CommanderDamage", { life: 12 })).toBe(
      "You took 21 damage from one commander.",
    );
    expect(outWords("Conceded", { life: 40 })).toBe("");
    const pact = { life: 20, lostTo: "Pact of Negation", unpaid: true };
    expect(outWords("SpellEffect", pact)).toBe("You lost: Pact of Negation was not paid.");
  });

  it("the end names the last to go out as the loser, not the first who did", () => {
    const players = [
      { seat: 1, name: "Sam", life: 12 },
      { seat: 2, name: "Pat", life: -4, out: "LifeReachedZero" },
      { seat: 3, name: "Alex", life: 0, out: "LifeReachedZero" },
    ];
    const board = { players } as unknown as Snapshot;
    const outcome = asOutcome({
      outcome: "WINNER",
      winningSeat: 1,
      endedOnTurn: 9,
      lossReason: "LifeReachedZero",
      losingSeat: 3,
    });
    expect(endingOf(outcome, board)).toEqual({ loser: 3, winner: 1, how: "life" });
    expect(gameOverWords(board, 2, outcome)).toEqual({
      word: "Sam won",
      sub: "Alex's life fell to 0",
      turn: "Turn 9",
    });
  });
});
