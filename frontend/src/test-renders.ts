// Tests only. Spec 0225: React's DevTools hook, put in before react-dom loads
// (test-setup.ts imports this right after test-env.ts), so a test can count
// the components each commit drew, by name -- as the speed kit's RECORDER
// counts them in the real page (e2e/speed-kit.ts): a component that did work
// in the commit, a subtree the commit did not touch skipped. Nothing is
// walked unless a test turns it on (countRenders).

import { fireEvent } from "@testing-library/dom";

interface Fiber {
  tag: number;
  flags: number;
  type: { displayName?: string; name?: string } | null;
  elementType: { type?: { name?: string } } | null;
  child: Fiber | null;
  sibling: Fiber | null;
  alternate: Fiber | null;
}

/** Function, class, forwardRef, memo and simple memo components (the speed kit's set). */
const COMPONENT = new Set([0, 1, 11, 14, 15]);
const counts = new Map<string, number>();
let on = false;

const nameOf = (f: Fiber) =>
  f.type?.displayName || f.type?.name || f.elementType?.type?.name || `tag${f.tag}`;

function walk(root: Fiber) {
  const stack = [root];
  while (stack.length) {
    const f = stack.pop()!;
    // PerformedWork: it rendered in this commit.
    if (COMPONENT.has(f.tag) && (f.flags & 1) === 1)
      counts.set(nameOf(f), (counts.get(nameOf(f)) ?? 0) + 1);
    // A subtree this commit did not touch: its flags are stale.
    if (f.alternate && f.child === f.alternate.child) {
      if (f.sibling) stack.push(f.sibling);
      continue;
    }
    if (f.sibling) stack.push(f.sibling);
    if (f.child) stack.push(f.child);
  }
}

const host = globalThis as Record<string, unknown>;
if (host["__REACT_DEVTOOLS_GLOBAL_HOOK__"] === undefined) {
  host["__REACT_DEVTOOLS_GLOBAL_HOOK__"] = {
    renderers: new Map(),
    supportsFiber: true,
    isDisabled: false,
    inject(this: { renderers: Map<number, unknown> }, renderer: unknown) {
      this.renderers.set(1, renderer);
      return 1;
    },
    checkDCE() {},
    onScheduleFiberRoot() {},
    onCommitFiberUnmount() {},
    onPostCommitFiberRoot() {},
    onCommitFiberRoot(_id: number, root: { current: Fiber }) {
      if (on) walk(root.current);
    },
  };
}

/**
 * Count renders from now on: `of(name)` is how many times the component
 * [name] (a memo's inner function by its own name) drew since the last
 * `clear()`. `stop()` when done.
 */
export function countRenders() {
  counts.clear();
  on = true;
  return {
    of: (name: string) => counts.get(name) ?? 0,
    clear: () => counts.clear(),
    stop: () => {
      on = false;
      counts.clear();
    },
  };
}

// Spec 0262 (C-11) -- what the game-screen tests read and do, one copy for
// every test file: the words a piece shows, the hover note drawn on the
// screen, and the mouse pointing at a control and leaving it (TEST-014).
// From @testing-library/dom, not /react: this file loads before react-dom
// (above); test-setup.ts loads /react, which wraps these events in act().

/** The mana symbol a picture draws ("G" for src/assets/mana/sym_G.png), or "" for another picture. */
export const symbolOf = (img: Element): string =>
  /sym_([^./]+)\.png/.exec(img.getAttribute("src") ?? "")?.[1] ?? "";

/**
 * What a piece shows, its pieces of text apart: its words, and each mana
 * picture as its symbol ("{2}", read from the picture drawn); nothing hidden
 * from sight.
 */
export function wordsOf(el: Element | null): string {
  if (!el) return "";
  const walk = (n: Node): string => {
    if (n.nodeType === 3) return n.textContent ?? "";
    const e = n as Element;
    if (e.tagName === "IMG") {
      const sym = symbolOf(e);
      return sym ? `{${sym}}` : "";
    }
    return Array.from(e.childNodes, walk).join(" ");
  };
  return walk(el).replace(/\s+/g, " ").replace(/\} \{/g, "}{").trim();
}

/** The hover note drawn on the screen now, or null. */
export const noteOn = (c: HTMLElement) =>
  c.querySelector<HTMLElement>(".gs-notes .gs-control-note");

/** The mouse onto [el]. */
export const point = (el: Element) => {
  fireEvent.pointerOver(el, { pointerType: "mouse" });
};

/** The mouse off [el], onto the page. */
export const leave = (el: Element) => {
  fireEvent.pointerOut(el, { pointerType: "mouse", relatedTarget: document.body });
};
