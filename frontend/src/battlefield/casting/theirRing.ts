import type { Snapshot } from "../../match/board";

/**
 * Spec 0189 (Phase 12 Decision 57, Canvas 15 A) -- the ring on the waiting
 * screen while the other player chooses (spec 0173, Decision 39): which card
 * it is on and whose colour it wears, or null for no ring.
 *
 * - No ring on a card shown on the stack: the stack item already wears its
 *   owner's outline (spec 0181, `bf-stack-theirs` / `bf-stack-mine`). That is
 *   the item itself ("stack:N"), a copy on its way ("copying:N", drawn
 *   beside the stack in its owner's outline too) and a spell's
 *   own card ("card:N" as a spell entry's source; a trigger's or an
 *   ability's source stays on the table and keeps its ring).
 * - No ring on the card being cast ("casting"): it already shows big in
 *   front of everyone, floating, and a still ring at its resting box read as
 *   a second card behind it (owner, 1.98.0 screenshot).
 * - The colour follows spec 0181's rule for the stack edge: theirs (red)
 *   when the asking seat is not the seat this board is drawn from, yours
 *   (gold) otherwise -- which only a spectator watching from the asker's seat
 *   ever sees, as that spectator sees the asker's stack items gold.
 */
export function theirRing(
  asking: { seat: number | null; subject?: string | null } | null,
  board: Pick<Snapshot, "seat" | "stack"> &
    Partial<Pick<Snapshot, "copying">> & { spectator?: boolean | undefined },
): { subject: string; theirs: boolean } | null {
  const subject = asking?.subject ?? null;
  if (!subject || asking?.seat == null) return null;
  if (!board.spectator && asking.seat === board.seat) return null;
  if (subject === "casting") return null;
  const onStack = [...(board.stack ?? []), ...(board.copying ?? [])].some(
    (entry) =>
      entry.id === subject ||
      entry.copyingId === subject ||
      (entry.kind === "spell" && entry.source === subject),
  );
  if (onStack) return null;
  return { subject, theirs: asking.seat !== board.seat };
}
