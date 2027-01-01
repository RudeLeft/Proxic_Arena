// Vitest setup (Testing Library).
//
// Testing Library registers its own afterEach cleanup ONLY when
// vitest globals are enabled. They are not here, because this
// project prefers explicit imports. Without this file, every
// render() accumulates in the same document and tests see elements
// from earlier tests: the first symptom is "Found multiple elements
// with the text ...", and the subtler one is a query that passes
// because a PREVIOUS test rendered the thing it was looking for.

// First, before react-dom loads: the browser's AnimationEvent (test-env.ts).
import "./test-env";
// Then React's DevTools hook, also before react-dom loads (test-renders.ts).
import "./test-renders";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => cleanup());

// The owner's choice: a cost is always drawn as its mana symbols, in every message. So no test may
// leave one on the page as it is written ("{1}{R}"). Runs before the clean-up above.
afterEach(() => {
  const shown = typeof document === "undefined" ? "" : (document.body.textContent ?? "");
  const cost = /.{0,40}\{[0-9WUBRGCSTQXYZEP/]+\}.{0,20}/.exec(shown);
  if (cost) throw new Error(`A cost shown as text, not as symbols (ManaText): "${cost[0]}"`);
});
