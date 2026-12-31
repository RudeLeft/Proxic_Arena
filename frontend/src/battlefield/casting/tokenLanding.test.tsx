// @vitest-environment jsdom

import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Snapshot } from "../../match/board";
import type { Decision } from "../../match/decision";
import { TOKEN_MS } from "../board/piles";
import { useTokenLanding } from "./tokenLanding";

const reaver = { id: "card:1", token: false };
const army = { id: "card:2", token: true };
const board = (...battlefield: object[]) => ({ gameEpoch: 1, battlefield }) as unknown as Snapshot;
const asks = (kind: string, id: string) =>
  ({ decisionId: 1, kind, options: [{ actionId: "a", objectId: id }] }) as unknown as Decision;

function Screen({ now, decision }: { now: Snapshot; decision: Decision | null }) {
  return <p>{useTokenLanding(decision, now) ? "One moment" : "Your move"}</p>;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("Lazotep Reaver's new Army is asked about once it has landed; a card already there at once", () => {
  const which = asks("chooseSingleEntityForEffect", army.id);
  const view = render(<Screen now={board(reaver)} decision={null} />);
  const after = board(reaver, army);
  view.rerender(<Screen now={after} decision={which} />);
  expect(view.container.textContent).toBe("One moment");
  act(() => void vi.advanceTimersByTime(TOKEN_MS + 5));
  expect(view.container.textContent).toBe("Your move");
  view.rerender(<Screen now={after} decision={asks("chooseSingleEntityForEffect", reaver.id)} />);
  expect(view.container.textContent).toBe("Your move");
});

it("your own turn to play never waits for a token", () => {
  const view = render(<Screen now={board(reaver)} decision={null} />);
  view.rerender(
    <Screen now={board(reaver, army)} decision={asks("chooseSpellAbilityToPlay", army.id)} />,
  );
  expect(view.container.textContent).toBe("Your move");
});
