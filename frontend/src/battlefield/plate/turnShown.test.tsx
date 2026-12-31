// @vitest-environment jsdom

// While a fight is still being shown, the column keeps the fight's turn and step.

import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { Snapshot } from "../../match/board";
import { endLifeSteps, startLifeSteps } from "../motion/lifeTicks";
import { useTurnShown } from "./steadyAct";

const board = (over: object) =>
  ({ gameEpoch: 1, turn: 4, phase: "COMBAT_DAMAGE", activeSeat: 2, ...over }) as Snapshot;

afterEach(() => endLifeSteps());

it("says your turn only once their fight is over", () => {
  const { result, rerender } = renderHook((b: Snapshot) => useTurnShown(b), {
    initialProps: board({}),
  });
  // No life changes hands in it: still a fight.
  act(() => startLifeSteps(() => 0, []));
  rerender(board({ turn: 5, phase: "MAIN1", activeSeat: 1 }));
  expect(result.current).toMatchObject({ turn: 4, phase: "COMBAT_DAMAGE", activeSeat: 2 });
  act(() => endLifeSteps("fights"));
  expect(result.current).toMatchObject({ turn: 5, phase: "MAIN1", activeSeat: 1 });
});
