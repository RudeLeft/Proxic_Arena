// Reports in a game of 3 or 4 (the owner's choice): one that is not about you shows for a
// moment, then folds into the Reports button at the bottom left; a click there opens them
// all. One about you, your cards or your life stays until you close it, as in a game for 2.

import { useEffect, useRef, useState } from "react";
import type { SnapshotReveal } from "../../match/board";
import { T } from "../look/lookValues";
import { reportsOf } from "./reports";

/** How long a report about the others stands. */
export const REPORT_STANDS_MS = T[6000]; // not paced: read
/** Looked at again when the pointer is on the column, which holds it. */
const HELD_MS = T[1000]; // not paced: a wait

/** Is it about [me]: said to them, or showing a card of theirs? */
export function aboutMe(report: SnapshotReveal, me: number | null): boolean {
  if (me === null) return false;
  return (
    report.by === me ||
    /\b(?:you|your|yours)\b/i.test(`${report.byWords ?? ""} ${report.said ?? report.title}`) ||
    report.cards.some((c) => c.seat === me || c.owner === me)
  );
}

/** The window without the [folded] ones; null when all of them are. */
export function withoutFolded(
  open: SnapshotReveal,
  folded: ReadonlySet<string>,
): SnapshotReveal | null {
  const left = reportsOf(open).filter((r) => !folded.has(r.key));
  const newest = left.pop();
  if (!newest) return null;
  const one = { ...newest };
  delete one.gathered;
  delete one.earlierCards;
  return left.length > 0 ? { ...one, gathered: left } : one;
}

export interface FoldedReports {
  /** What the window shows now. */
  shown: SnapshotReveal | null;
  /** How many wait behind the button. */
  count: number;
  /** The button: opens them all, or folds them again. */
  toggle: () => void;
  /** The window's Close closes them all. */
  closed: () => void;
}

export function useFoldedReports(
  open: SnapshotReveal | null,
  /** The viewer's seat (null: nobody); undefined: a game for 2, or reports that must stay. */
  me: number | null | undefined,
): FoldedReports {
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const [all, setAll] = useState(false);
  const seen = useRef(new Map<string, number>());
  const theirs = open && me !== undefined ? reportsOf(open).filter((r) => !aboutMe(r, me)) : [];
  const waiting = theirs.filter((r) => !folded.has(r.key)).map((r) => r.key);
  const waits = waiting.join("\n");
  useEffect(() => {
    if (!waits) return undefined;
    const keys = waits.split("\n");
    for (const key of keys) if (!seen.current.has(key)) seen.current.set(key, performance.now());
    let timer = 0;
    const look = () => {
      const now = performance.now();
      const ends = keys.map((k) => ({ k, at: seen.current.get(k)! + REPORT_STANDS_MS }));
      const over = ends.filter((e) => e.at <= now).map((e) => e.k);
      if (over.length > 0 && !document.querySelector(".gs-report-rows:hover")) {
        setFolded((was) => new Set([...was, ...over]));
        return;
      }
      const next = Math.min(...ends.map((e) => e.at)) - now;
      timer = window.setTimeout(look, next > 0 ? next : HELD_MS);
    };
    look();
    return () => window.clearTimeout(timer);
  }, [waits]);
  const count = theirs.length - waiting.length;
  return {
    shown: open && !all && count > 0 ? withoutFolded(open, folded) : open,
    count,
    toggle: () => {
      if (all) setFolded((was) => new Set([...was, ...theirs.map((r) => r.key)]));
      setAll(!all);
    },
    closed: () => setAll(false),
  };
}
