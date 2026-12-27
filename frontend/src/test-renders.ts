// Tests only. Spec 0225: React's DevTools hook, put in before react-dom loads
// (test-setup.ts imports this right after test-env.ts), so a test can count
// the components each commit drew, by name -- as the speed kit's RECORDER
// counts them in the real page (e2e/speed-kit.ts): a component that did work
// in the commit, a subtree the commit did not touch skipped. Nothing is
// walked unless a test turns it on (countRenders).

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
