// How long the stack's card has stood still.

/** Spec 0105 -- one resting stack card as this page drew it (performance.now() times). */
interface StackRestSeen {
  id: string;
  name: string;
  /** The rest the board said. */
  ms: number;
  /** First drawn with its rest; landed on the stack here; its ring's length. */
  seen: number;
  landed: number;
  ring: number;
  /** When a board no longer had it (it resolved), or null while it is there. */
  left: number | null;
}

/**
 * Spec 0105 -- the page's own record of the resting stack cards it drew, on
 * the window (`__proxicStackRests`), for the real-click game to read at its
 * end (F-0105-I): presentation only, the last 50.
 */
export function stackRestRecord(): StackRestSeen[] {
  if (typeof window === "undefined") return [];
  const holder = window as unknown as { __proxicStackRests?: StackRestSeen[] };
  const list = (holder.__proxicStackRests ??= []);
  if (list.length > 50) list.splice(0, list.length - 50);
  return list;
}
