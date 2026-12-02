// @vitest-environment jsdom

// Spec 0131 -- useQuestionState: state kept with the question it was set
// for. Under another question it reads empty from that question's first
// render; a question gone (answered, or set aside while the table catches
// up) drops it, so the same question shown again starts afresh; and a set
// that changes nothing renders nothing.

import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useQuestionState } from "./questionState";

const NONE: ReadonlySet<string> = new Set();

describe("useQuestionState", () => {
  it("reads empty under a new question from its first render, and keeps each set with its question", () => {
    const seen: (string | null)[] = [];
    const { result, rerender } = renderHook(
      ({ q }: { q: number | null }) => {
        const state = useQuestionState<string | null>(q, null);
        seen.push(state[0]);
        return state;
      },
      { initialProps: { q: 1 } },
    );
    act(() => result.current[1]("card:5"));
    expect(result.current[0]).toBe("card:5");
    seen.length = 0;
    rerender({ q: 2 });
    // Every render of question 2, the first included: nothing of question 1's.
    expect(seen).toEqual(seen.map(() => null));
    act(() => result.current[1]((was) => (was === null ? "card:6" : `${was}+`)));
    expect(result.current[0]).toBe("card:6");
  });

  it("drops what was kept when the question goes, so it starts afresh if shown again", () => {
    const { result, rerender } = renderHook<
      ReturnType<typeof useQuestionState<ReadonlySet<string>>>,
      { q: number | null }
    >(({ q }) => useQuestionState<ReadonlySet<string>>(q, NONE), { initialProps: { q: 7 } });
    act(() => result.current[1](new Set(["card:1"])));
    expect([...result.current[0]]).toEqual(["card:1"]);
    rerender({ q: null });
    expect(result.current[0]).toBe(NONE);
    rerender({ q: 7 });
    expect(result.current[0]).toBe(NONE);
  });

  it("a set that changes nothing on screen does not render", () => {
    let renders = 0;
    const { result } = renderHook(() => {
      renders += 1;
      return useQuestionState(3, false);
    });
    const before = renders;
    act(() => result.current[1](false));
    expect(renders).toBe(before);
    act(() => result.current[1](true));
    expect(renders).toBe(before + 1);
  });
});
