// Spec 0220 (Phase 12 Decision 95 S4 A, Canvas 40; closes Canvas 12
// sub-question 5b) -- a card or token with no picture shows its words in the
// picture's place: its rules text as the game sent it (`rulesText`, Forge's
// own current text, sent only for a card the server put no picture on), line
// by line, with every mana symbol drawn as its picture (ManaText). The words
// are the card's own, never changed (UI-011); a card with a picture never
// gets them (the server keeps them off it).
//
// Spec 0227 (Phase 12 Decision 98 S5 A, Canvas 41) -- on the table (`fit`)
// the words keep their size and, when the window can't hold them all, end
// in "…" after the last whole word that fits: no line is cut part way down
// and nothing goes missing without a sign. The close-up shows them all.

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ManaText } from "./ManaCost";

/** Spec 0227 -- what the cut words end with (UI-011: "…", never three dots). */
export const CUT_MARK = " …";

/** The words of [lines] kept to [keep] of them, the last kept line ending in the cut mark. */
export function cutLines(lines: readonly string[], keep: number | null): string[] {
  if (keep === null) return [...lines];
  const out: string[] = [];
  let left = keep;
  for (const line of lines) {
    // The cut falls between two lines: the line before it says so.
    if (left === 0 && out.length > 0) break;
    const words = line.split(" ");
    if (left >= words.length) {
      out.push(line);
      left -= words.length;
      continue;
    }
    out.push(`${words.slice(0, left).join(" ")}${CUT_MARK}`.trim());
    return out;
  }
  if (out.length < lines.length && out.length > 0)
    out[out.length - 1] = `${out[out.length - 1]}${CUT_MARK}`;
  return out;
}

/** A card's rules text, one line per paragraph, mana as symbols. */
export function RulesWords(props: {
  text: string;
  className?: string;
  /** Spec 0227 -- on the table: cut to the window with "…" (else every word). */
  fit?: boolean;
}) {
  // A new text is measured afresh.
  return <Words key={props.text} {...props} />;
}

function Words({
  text,
  className,
  fit = false,
}: {
  text: string;
  className?: string;
  fit?: boolean;
}) {
  const lines = useMemo(() => text.split("\n").filter((line) => line.trim() !== ""), [text]);
  const total = useMemo(() => lines.reduce((n, line) => n + line.split(" ").length, 0), [lines]);
  const ref = useRef<HTMLSpanElement>(null);
  // Words kept (null: all of them), found by halving before the paint: `lo`
  // words are known to fit, `hi` known not to.
  const [keep, setKeep] = useState<number | null>(null);
  const search = useRef({ lo: 0, hi: 0 });
  const [size, setSize] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!fit || !el) return;
    const over = el.scrollHeight > el.clientHeight + 0.5;
    const s = search.current;
    if (keep === null) {
      if (!over) return;
      s.lo = 0;
      s.hi = total;
      setKeep(Math.floor(total / 2));
      return;
    }
    if (over) s.hi = keep;
    else s.lo = keep;
    if (s.hi - s.lo <= 1) {
      if (keep !== s.lo) setKeep(s.lo);
      return;
    }
    setKeep(Math.floor((s.lo + s.hi) / 2));
  }, [fit, keep, total, size]);

  // The card drawn at another size, or the font arriving: measure again.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!fit || !el) return;
    let last = -1;
    const again = () => {
      const h = el.parentElement?.clientHeight ?? 0;
      if (h !== last) {
        last = h;
        setKeep(null);
        setSize((n) => n + 1);
      }
    };
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(again);
    if (el.parentElement) watch?.observe(el.parentElement);
    let live = true;
    void document.fonts?.ready.then(() => {
      if (live) {
        last = -1;
        again();
      }
    });
    return () => {
      live = false;
      watch?.disconnect();
    };
  }, [fit]);

  if (lines.length === 0) return null;
  const shown = fit ? cutLines(lines, keep) : lines;
  return (
    <span
      ref={ref}
      className={`bf-rules${className ? ` ${className}` : ""}`}
      data-rules-text=""
      data-cut={fit && keep !== null ? "true" : undefined}
    >
      {shown.map((line, i) => (
        <span key={i} className="bf-rules-line">
          <ManaText text={line} />
        </span>
      ))}
    </span>
  );
}
