// @vitest-environment jsdom
// Abandon Game once a game is being played: both players must agree (the owner's choice).
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reduceMatch, EMPTY_MATCH, type AbandonAsk } from "../../match/state";
import { ESCAPE_ORDER } from "../look/layers";
import { AbandonTold, useAbandonShown } from "./AbandonWindow";
import { useKeyOwner } from "./keys";

const calls: string[] = [];
let status = 204;
beforeEach(() => {
  calls.length = 0;
  status = 204;
  vi.stubGlobal("fetch", (url: string) => {
    calls.push(String(url));
    return Promise.resolve({
      ok: status < 400,
      status,
      json: () => Promise.resolve({}),
    } as Response);
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function Page({
  ask,
  seat,
  onClose,
}: {
  ask: AbandonAsk | null;
  seat: number;
  onClose?: () => void;
}) {
  const { shown, keepWaiting } = useAbandonShown(ask, seat);
  return shown ? (
    <AbandonTold
      shown={shown}
      matchId="m1"
      name="Pat"
      face={null}
      many={false}
      onClose={onClose ?? keepWaiting}
    />
  ) : (
    <p>the table</p>
  );
}
const button = (c: HTMLElement, name: string) =>
  [...c.querySelectorAll("button")].find((b) => b.textContent === name)!;
/** A press, and what comes of it once the server has answered. */
const press = (element: HTMLElement) =>
  act(() => {
    fireEvent.click(element);
    return Promise.resolve();
  });
const askedBy = (seat: number, now = Date.now()) =>
  reduceMatch(EMPTY_MATCH, { type: "ABANDON_ASKED", seat, now, aloneAt: now + 120_000 });

describe("Abandon Game takes both players", () => {
  it("the other player is asked, and ends it or plays on", async () => {
    const closed = vi.fn();
    const { container: c } = render(
      <Page ask={askedBy(1).abandon ?? null} seat={2} onClose={closed} />,
    );
    expect(c.textContent).toContain("Pat Wants to End This Game");
    expect(c.textContent).toContain("If you agree, nobody wins, and it can't be resumed.");
    expect(button(c, "Keep Playing").className).toContain("gs-win-btn-main");
    await press(button(c, "Keep Playing"));
    expect(calls).toEqual(["/api/matches/m1/play-on"]);
    expect(closed).toHaveBeenCalledOnce();
    await press(button(c, "End the Game"));
    expect(calls.at(-1)).toBe("/api/matches/m1/abandon");
  });

  it("Escape keeps playing, and never answers a question of the game's behind it", async () => {
    const behind = vi.fn();
    function Behind() {
      useKeyOwner("Escape", ESCAPE_ORDER.cancel, true, behind);
      return null;
    }
    render(
      <>
        <Behind />
        <Page ask={askedBy(1).abandon ?? null} seat={2} onClose={vi.fn()} />
      </>,
    );
    await act(() => {
      fireEvent.keyDown(document.body, { key: "Escape" });
      return Promise.resolve();
    });
    expect(calls).toEqual(["/api/matches/m1/play-on"]);
    expect(behind).not.toHaveBeenCalled();
  });

  it("an answer that did not arrive leaves the question open and says so", async () => {
    status = 500;
    const closed = vi.fn();
    const { container: c } = render(
      <Page ask={askedBy(1).abandon ?? null} seat={2} onClose={closed} />,
    );
    await press(button(c, "Keep Playing"));
    expect(closed).not.toHaveBeenCalled();
    expect(c.textContent).toContain("That didn't reach the game. Try again.");
  });

  it("the asker is told the other plays on", () => {
    const state = reduceMatch(askedBy(1), { type: "ABANDON_DECLINED", seat: 1 });
    const { container: c } = render(<Page ask={state.abandon ?? null} seat={1} />);
    expect(c.textContent).toContain("Pat Wants to Keep Playing");
    expect(c.textContent).toContain("You can ask again next turn, or concede.");
    cleanup();
    expect(render(<Page ask={state.abandon ?? null} seat={2} />).container.textContent).toBe(
      "the table",
    );
  });

  it("after 2 minutes with no answer the asker may end it alone, by the server's clock", () => {
    vi.useFakeTimers();
    // The server's clock is an hour behind this page's.
    const ask = askedBy(1, Date.now() - 3_600_000).abandon ?? null;
    const { container: c } = render(<Page ask={ask} seat={1} />);
    expect(c.textContent).toBe("the table");
    act(() => void vi.advanceTimersByTime(119_000));
    expect(c.textContent).toBe("the table");
    act(() => void vi.advanceTimersByTime(2_000));
    expect(c.textContent).toContain("Pat Hasn't Answered for 2 Minutes");
    expect(button(c, "End the Game").className).toContain("gs-win-btn-main");
    fireEvent.click(button(c, "Keep Waiting"));
    expect(c.textContent).toBe("the table");
  });
});
