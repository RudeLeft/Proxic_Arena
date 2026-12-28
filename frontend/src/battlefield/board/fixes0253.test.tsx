// @vitest-environment jsdom
// Spec 0253 (Phase 12 Decision 119) -- the owner's play-through of 1.112.0.

import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TablePointer } from "../casting/TablePointer";
import { endSizeSteps, startSizeSteps } from "../motion/sizeTicks";
import { gameText } from "../../testing/gameFiles";

afterEach(() => {
  act(() => endSizeSteps());
  cleanup();
});

describe("F-0253-H · a target's outline stays until its counter shows", () => {
  const look = { theirs: false, share: undefined, drawnH: 140 };
  const scene = (targeted: boolean) => (
    <TablePointer card="card:1" targeted={targeted} look={look} />
  );
  const size = (power: number) => ({ power, toughness: power, loyalty: null, badges: {} }) as never;

  it("goes at once when nothing about the card changes", () => {
    const view = render(scene(true));
    expect(view.container.querySelector(".bf-tpointer")).not.toBeNull();
    view.rerender(scene(false));
    expect(view.container.querySelector(".bf-tpointer")).toBeNull();
  });

  it("stays while the counter is still to come, and goes as it lands", async () => {
    let now = 0;
    const view = render(scene(true));
    startSizeSteps("round", () => now, [
      {
        key: "round:card:1",
        at: 500,
        change: {
          card: "card:1",
          from: size(1),
          to: size(2),
          look: null,
          float: null,
          badges: [{ name: "+1/+1", from: 0, to: 1 }],
          fromBadge: true,
        },
      },
    ]);
    view.rerender(scene(false));
    expect(view.container.querySelector(".bf-tpointer")).not.toBeNull();
    now = 2000;
    await act(() => new Promise((done) => setTimeout(done, 60)));
    expect(view.container.querySelector(".bf-tpointer")).toBeNull();
  });
});

describe("F-0253-A · Firefox draws what is placed by `transform` in its place", () => {
  it.each([
    ["battlefield.css", "bf-read-in"],
    ["battlefield.css", "bf-stack-in"],
    ["game.css", "gs-known-in"],
  ])("%s %s moves by `transform`, added to its place", (file, name) => {
    const css = gameText(file);
    const frames = css.slice(css.indexOf(`@keyframes ${name}`)).split("\n}")[0]!;
    expect(frames).toMatch(/ transform: translate/);
    expect(frames).not.toMatch(/ (translate|scale|rotate):/);
    expect(css).toMatch(
      new RegExp(`animation: ${name} [^;]*;\\s*(/\\*[^*]*\\*/\\s*)?animation-composition: add;`),
    );
  });
});
