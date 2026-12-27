// The lines of a working deck, without drawing: when two are the same, each
// change a player makes to them, and how they look with the server's check.

import type { Shown } from "./BuilderDeckLines";
import type { DeckCheck, WorkingLine } from "./workingDecks";

/** Same card, same printing, same part of the deck. */
const keyOf = (l: WorkingLine) =>
  [
    l.cardName.toLowerCase(),
    (l.setCode ?? "").toLowerCase(),
    l.collectorNumber ?? "",
    l.sideboard ? "s" : "m",
  ].join("|");
export const sameLine = (a: WorkingLine, b: WorkingLine) => keyOf(a) === keyOf(b);
export const sameList = (a: WorkingLine[], b: WorkingLine[]) =>
  a.length === b.length && a.every((l, i) => sameLine(l, b[i]!) && l.quantity === b[i]!.quantity);

/** One change to the deck's lines. */
export type Edit = (lines: WorkingLine[]) => WorkingLine[];

export const merged = (next: WorkingLine[]) =>
  next.reduce<WorkingLine[]>((out, l) => {
    const same = out.find((o) => sameLine(o, l));
    if (same) same.quantity += l.quantity;
    else out.push({ ...l });
    return out;
  }, []);

/** The changes a player makes to a line, each one made through [change]. */
export function lineChanges(change: (edit: Edit) => void) {
  const step = (line: WorkingLine, by: number) =>
    change((now) =>
      now
        .map((l) => (sameLine(l, line) ? { ...l, quantity: l.quantity + by } : l))
        .filter((l) => l.quantity > 0),
    );

  const add = (line: WorkingLine) =>
    change((now) =>
      now.some((l) => sameLine(l, line))
        ? now.map((l) => (sameLine(l, line) ? { ...l, quantity: l.quantity + 1 } : l))
        : [...now, { ...line, quantity: 1, sideboard: Boolean(line.sideboard) }],
    );

  // Spec 0275 -- move a line to the other part of the deck, change its printing, take it out.
  const move = (line: WorkingLine) =>
    change((now) =>
      merged(now.map((l) => (sameLine(l, line) ? { ...l, sideboard: !l.sideboard } : l))),
    );
  const remove = (line: WorkingLine) => change((now) => now.filter((l) => !sameLine(l, line)));
  const reprint = (line: WorkingLine, picked: WorkingLine) =>
    change((now) =>
      merged(
        now.map((l) =>
          sameLine(l, line)
            ? {
                ...l,
                setCode: picked.setCode ?? null,
                collectorNumber: picked.collectorNumber ?? null,
              }
            : l,
        ),
      ),
    );
  return { step, add, move, remove, reprint };
}

/** The main deck: not the sideboard, not a side deck. */
export const mainOf = (view: Shown[]) => view.filter((s) => !s.line.sideboard && !s.card?.section);

/**
 * Each line with its card and mark, from the newest check: matched by the
 * line itself, so a line added since keeps its place until the next answer.
 */
export function shownOf(
  lines: WorkingLine[],
  check: { sent: WorkingLine[]; result: DeckCheck } | null,
): Shown[] {
  const cards = new Map<string, Shown["card"]>();
  const marks = new Map<string, Shown["mark"]>();
  if (check) {
    check.sent.forEach((l, i) =>
      cards.set(keyOf({ ...l, sideboard: false }), check.result.cards[i] ?? null),
    );
    for (const r of check.result.reasons)
      for (const i of r.lines) {
        const l = check.sent[i];
        if (!l) continue;
        const key = keyOf(l);
        if (marks.get(key) !== "stop") marks.set(key, r.stops ? "stop" : "warn");
      }
  }
  return lines.map((line) => ({
    key: keyOf(line),
    line,
    card: cards.get(keyOf({ ...line, sideboard: false })) ?? null,
    mark: marks.get(keyOf(line)) ?? null,
  }));
}
