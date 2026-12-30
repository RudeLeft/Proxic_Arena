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
    l.commander ? "c" : l.sideboard ? "s" : "m",
  ].join("|");
/** Laid over a line to compare cards whatever part of the deck they are in. */
export const ANY_PART = { sideboard: false, commander: false };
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

/** [lines] with one copy more of [line]. */
export const oneMore = (lines: WorkingLine[], line: WorkingLine): WorkingLine[] =>
  lines.some((l) => sameLine(l, line))
    ? lines.map((l) => (sameLine(l, line) ? { ...l, quantity: l.quantity + 1 } : l))
    : [...lines, { ...line, quantity: 1, sideboard: Boolean(line.sideboard) }];

/** The changes a player makes to a line, each one made through [change]. */
export function lineChanges(change: (edit: Edit) => void) {
  const step = (line: WorkingLine, by: number) =>
    change((now) =>
      now
        .map((l) => (sameLine(l, line) ? { ...l, quantity: l.quantity + by } : l))
        .filter((l) => l.quantity > 0),
    );

  const add = (line: WorkingLine) => change((now) => oneMore(now, line));

  // Move a line to the other part of the deck, change its printing, take it out.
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
  /** [line] leads the deck: beside the commander there is, or in the place of those there are. */
  const lead = (line: WorkingLine, beside: boolean) =>
    change((now) =>
      merged(
        now.map((l) =>
          sameLine(l, line) ? { ...l, commander: true } : beside ? l : { ...l, commander: false },
        ),
      ),
    );
  /** The commanders go back to the list. */
  const unlead = () => change((now) => merged(now.map((l) => ({ ...l, commander: false }))));
  return { step, add, move, remove, reprint, lead, unlead };
}

/** The main deck, its commanders among them: not the sideboard, not a side deck. */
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
      cards.set(keyOf({ ...l, ...ANY_PART }), check.result.cards[i] ?? null),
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
    card: cards.get(keyOf({ ...line, ...ANY_PART })) ?? null,
    mark: marks.get(keyOf(line)) ?? null,
  }));
}
