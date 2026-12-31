// @vitest-environment jsdom

// The start of a game says who goes first, and its end says how it was won.

import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { Snapshot } from "../../match/board";
import { type GameOver, overWhy, ResultBanner } from "../windows/ResultBanner";
import { StartBanner, useWonRoll } from "./turnStart";

const board = (over: Partial<Snapshot>) =>
  ({
    gameEpoch: 1,
    turn: 0,
    seat: 1,
    activeSeat: 1,
    spectator: false,
    players: [
      { seat: 1, name: "RudeLeft" },
      { seat: 2, name: "The Computer" },
    ],
    ...over,
  }) as unknown as Snapshot;

function Table({ now, asked }: { now: Snapshot; asked: string | null }) {
  const won = useWonRoll("m-1", 1, 2, asked);
  return <StartBanner board={now} wonRoll={won} />;
}
const start = (asked: string, first: Partial<Snapshot>, before: Partial<Snapshot> = {}) => {
  const page = render(<Table now={board(before)} asked={asked} />);
  page.rerender(<Table now={board({ ...before, turn: 1, ...first })} asked={null} />);
  return page.container.textContent;
};

beforeEach(() => sessionStorage.clear());

describe("who goes first", () => {
  it("the computer won the roll and starts", () =>
    expect(start("mulliganKeepHand", { activeSeat: 2 })).toBe(
      "The Computer Won the RollThe Computer Goes First",
    ));
  it("you won it and start", () =>
    expect(start("chooseStartingPlayer", { activeSeat: 1 })).toBe("You Won the RollYou Go First"));
  it("you won it and drew first", () =>
    expect(start("chooseStartingPlayer", { activeSeat: 2 })).toBe(
      "You Won the RollThe Computer Goes First",
    ));

  it("the page refreshed between the roll and the first turn still knows", () => {
    render(<Table now={board({})} asked="chooseStartingPlayer" />).unmount();
    expect(start("mulliganKeepHand", { activeSeat: 1 })).toBe("You Won the RollYou Go First");
  });
  it("a game a card started again has no roll", () =>
    expect(start("mulliganKeepHand", { activeSeat: 2 }, { gameEpoch: 2 })).toBe(
      "The Computer Goes First",
    ));
  it("a page opened later says nothing, nor does the next turn", () => {
    const page = render(<StartBanner board={board({ turn: 1 })} wonRoll={null} />);
    page.rerender(<StartBanner board={board({ turn: 2, activeSeat: 2 })} wonRoll={null} />);
    expect(page.container.textContent).toBe("");
  });
});

describe("the end", () => {
  const over = (won: boolean): GameOver => ({
    word: won ? "You won" : "The Computer won",
    sub: "Your life fell to 0",
    turn: "Turn 14",
    won,
    aside: false,
    leaveWord: "Back to the room",
    face: <i>winner</i>,
    onShow: () => {},
  });
  const shown = (won: boolean) =>
    render(
      <ResultBanner
        over={over(won)}
        onLeave={() => {}}
        onAside={() => {}}
        again={{ word: "Play Again", line: "Pat wants to play again", run: () => {} }}
      />,
    ).container;

  it("a win is Victory, in gold; a loss names the winner", () => {
    expect(shown(true).querySelector("h2")!.textContent).toBe("Victory");
    expect(shown(true).querySelector(".gs-over-won .gs-over-face")).toBeTruthy();
    expect(shown(false).querySelector("h2")!.textContent).toBe("The Computer Won");
    expect(shown(false).querySelector(".gs-over-won")).toBeNull();
  });
  it("why and when in one sentence, and the 3 ways on", () => {
    const page = shown(false);
    expect(page.querySelector(".gs-over-why")!.textContent).toBe("Your life fell to 0 on turn 14.");
    expect([...page.querySelectorAll("button")].map((b) => b.textContent)).toEqual([
      "Play Again",
      "Back to the Room",
      "Look at the Battlefield",
    ]);
    expect(page.textContent).toContain("Pat Wants to Play Again");
  });
  it.each([
    ["Pat conceded", "Turn 7", "Pat conceded on turn 7."],
    [
      "Pat lost because a card made their opponent win",
      "Turn 7",
      "Pat lost because a card made their opponent win. Turn 7.",
    ],
    ["Something went wrong.", "", "Something went wrong."],
    ["", "Turn 3", "Turn 3."],
  ])("%s, %s", (sub, turn, line) => expect(overWhy(sub, turn)).toBe(line));
});
