// Spec 0131 -- state that belongs to one question: the card it had
// selected, the actions offered for it, the list opened for it, "Same
// target for all", the cards lit while a choice is pointed at, the name
// being looked up. Each was cleared by an effect when a new question came,
// so for one paint the new question was drawn with the last one's state,
// and the clear cost the game screen a second render.
//
// Here the value is kept with the question it was set for (its
// decisionId) and reads as `empty` under any other question, or none: a
// new question is drawn without the last one's state from its very first
// render, and nothing has to clear it.

import { useCallback, useLayoutEffect, useRef, useState, type SetStateAction } from "react";

/**
 * [value, set] like useState, for state that belongs to the question
 * [question] (a decisionId; null while nothing is asked). [empty] is the
 * value under any other question: a constant, never a fresh object.
 */
export function useQuestionState<T>(
  question: number | null,
  empty: T,
): [T, (next: SetStateAction<T>) => void] {
  const [kept, setKept] = useState<{ question: number | null; value: T }>(() => ({
    question,
    value: empty,
  }));
  // The question on screen, for a set made by a click or an effect (both
  // run after the screen showed it). Not read while rendering.
  const shown = useRef(question);
  const emptyRef = useRef(empty);
  useLayoutEffect(() => {
    shown.current = question;
    // No question (it was answered, or set aside while the table catches
    // up): what was kept goes, as the old clear did, so a question set
    // aside and shown again starts afresh. Already empty (nearly always):
    // React sees nothing changed and does not render.
    if (question === null) {
      setKept((was) =>
        Object.is(was.value, emptyRef.current) ? was : { question: null, value: emptyRef.current },
      );
    }
  }, [question]);
  const set = useCallback((next: SetStateAction<T>) => {
    const now = shown.current;
    setKept((was) => {
      const before = was.question === now ? was.value : emptyRef.current;
      const value = typeof next === "function" ? (next as (before: T) => T)(before) : next;
      // Nothing changes on screen: no render (as useState's own bail-out).
      return Object.is(value, before) ? was : { question: now, value };
    });
  }, []);
  return [kept.question === question ? kept.value : empty, set];
}
