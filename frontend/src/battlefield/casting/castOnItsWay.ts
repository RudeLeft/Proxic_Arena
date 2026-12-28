// A spell between the hand and the stack: what is known of it, and when it may show.

import type { Snapshot, SnapshotCard, StackEntry } from "../../match/board";
import type { Decision } from "../../match/decision";
import { stackGroups } from "../board/stackGroups";
import { STACK_READ_SCALE } from "../motion/stackPlaces";
import type { Box, Geometry } from "../board/layoutTypes";
import { anchors, boxAt } from "../motion/motion";

// --- the right-hand column ------------------------------------------------------------

/**
 * Spec 0081 -- a cast card's rise reports when it lands (CastingCard's
 * onRisen); in case nothing ever draws it (or the tab is hidden), a free
 * spell goes on, and spec 0249's question is shown, after this long (four
 * Glides) all the same.
 */
export const RISE_CAP_MS = 1_800; // not paced: a limit (spec 0106)

/**
 * Spec 0110 -- how many stack cards the card being cast ([card]) waits
 * over: everything on the stack but its own spell (which is there already
 * once it is cast, while it lingers or settles), so its place stays the same
 * slot from the hand to the stack. Spec 0248 -- as they are drawn (nine of one
 * trigger are one card), and the digits of the biggest "×N" among them.
 */
export function stackUnder(
  board: { stack: readonly StackEntry[] } | null | undefined,
  card: string,
): { count: number; many: number } {
  const groups = stackGroups((board?.stack ?? []).filter((entry) => !spellOf(entry, card)));
  const most = Math.max(1, ...groups.map((g) => g.ids.length));
  return { count: groups.length, many: most > 1 ? String(most).length : 0 };
}

/**
 * Spec 0066 -- the stack object that IS the spell cast from this card: its
 * source is the card, and it is a spell -- not a trigger of the permanent
 * it became (Wasteland Strangler's "When it enters..." has the same
 * source), which rises from the card on the table instead.
 */
export function spellOf(entry: { source?: string | null; kind?: string }, card: string): boolean {
  return entry.source === card && (entry.kind ?? "spell") === "spell";
}

/**
 * Amendment 13 (item 2), spec 0066 item 1 -- the card whose spell is still on
 * its way to the stack, so its stack card (and its arrows) wait: a cast
 * card in the air -- yours, or the other player's turning over, held and
 * flying (a reveal flight) -- or lingering for its balls, or cast this very
 * frame (before its flight exists). Null for none. (A cancelled hidden cast
 * goes back to a hand: no stack card has it as its source.)
 */
/** Spec 0174 -- the longest `afterPaint` waits when no frame comes (a hidden tab). */
export const AFTER_PAINT_CAP_MS = 100; // not paced: a limit (spec 0106)

/**
 * Spec 0174 (Gate 7a E0 0.1) -- runs [then] once the frame being drawn now
 * has been painted: two animation frames (the first runs before that paint,
 * the second after it), or AFTER_PAINT_CAP_MS when no frame comes.
 */
export function afterPaint(then: () => void): void {
  let done = false;
  const once = () => {
    if (done) return;
    done = true;
    then();
  };
  window.setTimeout(once, AFTER_PAINT_CAP_MS);
  if (typeof window.requestAnimationFrame === "function")
    window.requestAnimationFrame(() => window.requestAnimationFrame(once));
}

/** Spec 0174 (E0 0.4) -- the questions that choose a modal spell's modes before it is cast. */
const ANNOUNCE_KINDS: ReadonlySet<string> = new Set(["chooseModeForAbility"]);

/**
 * Spec 0174 (Gate 7a E0 0.4) -- the spell in your hand a mode question is
 * about, before the game has made it a cast (no `casting` entry yet): the
 * card the worker names (`about.card`, spec 0173), a spell, in this hand.
 * Never a guess by name (PROTO-001), never another player's card.
 */
export function announcedFromHand(
  board: Snapshot | null,
  decision: Decision | null,
): SnapshotCard | null {
  if (!board || !decision || board.casting.length > 0 || board.spectator) return null;
  if (!ANNOUNCE_KINDS.has(decision.kind)) return null;
  const about = decision.about;
  if (!about || about.kind !== "spell" || !about.card) return null;
  return board.hand.find((card) => card.id === about.card) ?? null;
}

/**
 * Spec 0179 (Standard 5 items 3-4) -- the stack size every casting card is
 * placed for: the readable one, the stack's one size. (Spec 0174's `seenFor`
 * placed your own for the half size, over the stack it answered.)
 */
export const CAST_PLACE = STACK_READ_SCALE;

export function castOnItsWay(
  flight: { card: { id: string }; hidden: boolean; landed?: boolean } | null,
  lingering: string | null,
  lastCast: string | null,
  casting: string | null,
): string | null {
  // Spec 0174 (Gate 7a E0 0.1) -- landed: its stack card is shown, solid,
  // under it, for the frame before the flight goes.
  if (flight && !flight.hidden) return flight.landed ? null : flight.card.id;
  // (The other player's too, face down while its balls fly: spec 0066.)
  if (lingering !== null) return lingering;
  return lastCast !== null && lastCast !== casting ? lastCast : null;
}

/**
 * Spec 0216 (Phase 12 Decision 91 Q1 F5/F6) -- the graveyard or exile tile a
 * cast card's card went to, when the board puts it there: in a graveyard or
 * an exile the board lists, or moved there in this board. Its owner's side
 * of the table (`viewer` is this screen's seat, as castOrigin reads it); null
 * when the board puts it in neither (a cancelled cast going back to the hand).
 */
export function castGoneTile(card: SnapshotCard, board: Snapshot, geometry: Geometry): Box | null {
  const kept =
    board.graveyard.find((c) => c.id === card.id) ?? board.exile.find((c) => c.id === card.id);
  const move = (board.moves ?? []).find(
    (m) => m.card === card.id && (m.to.zone === "graveyard" || m.to.zone === "exile"),
  );
  const zone = kept
    ? board.graveyard.some((c) => c.id === card.id)
      ? "graveyard"
      : "exile"
    : (move?.to.zone as "graveyard" | "exile" | undefined);
  if (!zone) return null;
  const owner = kept?.seat ?? move?.to.seat ?? card.seat;
  const side = owner === board.seat ? "viewer" : "opponent";
  return boxAt(anchors(geometry)[`${side}:${zone}`], geometry);
}
