// From what the server sent to what the board draws — PHASE_07 §7.60.
//
// Pure, like layout(): a snapshot (and the one before it, for where
// things came from) in, the Board's props out. Every value is copied
// from the snapshot; nothing here decides a rule, reads a card's text
// or guesses an identity (§7.24, §6.80). What the server did not send
// to this viewer is not here to draw (§7.45).
//
// The one thing that is inferred is ANIMATION: where a card that just
// arrived came from, and where one that left went. That is presentation
// only (§7.34, §7.35) -- a wrong guess costs a glide in the wrong
// direction, never a wrong board, because the board is the snapshot.

import type { Snapshot, StackEntry, SurviveHow } from "../../match/board";
import { sameContent } from "./sameProps";
import { sizeChanges, type SizeChanges } from "../motion/sizeTicks";
import type { Merge, Return, StackView } from "./boardTypes";
import type { AnchorId } from "../motion/motion";
import { stackWords } from "../windows/triggers";
import { copyKey } from "./copies";
import { fanCards, onTheirWay } from "./pileFan";
import { isBetweenGames, isRestart } from "../windows/restart";
import type { BoardData, Moments, ShowFrom, Survive } from "./boardData";
import { faceOf, openingOf, restartLife, restartOf, tileMovesOf } from "./gameMoments";
import { sameRefs, tableCards, withPartners } from "./tableCards";
import { keptHandCard, opponentHandOf } from "./handCards";
import { stackGroups, withLeavers } from "./stackGroups";

export function boardFromSnapshot(snapshot: Snapshot, previous: Snapshot | null): BoardData {
  // Spec 0102, item 1 -- the restart's sweep: game 1's table to the empty one
  // between the games. Nothing is inferred across it (ids are kept across a
  // restart, so a card's "move" would be game 1's to game 2's): the table is
  // drawn at rest, and the sweep carries every card home.
  if (previous && isRestart(previous, snapshot) && isBetweenGames(snapshot))
    return {
      ...boardFromSnapshot(snapshot, null),
      life: restartLife(snapshot, previous),
      restart: restartOf(snapshot, previous),
    };
  const viewer = snapshot.seat;
  const side = (seat: number) => (seat === viewer ? "viewer" : "opponent");
  const onBoard = new Set(snapshot.battlefield.map((c) => c.id));

  // A stack object's line starts at its source only when that source is
  // a permanent on the board (an activated ability); a spell's starts at
  // the stack itself.
  const grouped = (list: readonly StackEntry[]) => {
    const groups = stackGroups(list);
    // Spec 0082 -- a group of copies keeps one key while it lasts: on its
    // way, on the stack, ticking down (never its first member's id).
    const used = new Map<string, number>();
    return groups.map((g) => {
      const base = copyKey(g.entry);
      if (!base) return { ...g, key: null };
      const n = used.get(base) ?? 0;
      used.set(base, n + 1);
      return { ...g, key: n === 0 ? base : `${base}#${n}` };
    });
  };
  // Spec 0087 -- a trigger or ability of a card in a graveyard or an exile
  // (a suspended card's upkeep, rebound, Unearth): it rises from the
  // card in its fan (data-rise-from is the card's id), else from the tile of
  // the pile it is in -- never sliding in at the stack spot. A trigger of a
  // card anywhere else keeps rising from its own picture (spec 0086).
  //
  // Spec 0088 (owner Q1 A) -- and a TRIGGER of a card lying in a graveyard or
  // exile tile (Solemn Simulacrum's death draw, Gempalm's "when you cycle"):
  // the tile glows, the card rises out of it and is shown (0074's rise and
  // show), and the trigger lifts off it (`showFrom`: the card as this viewer
  // saw it there, and whether it arrived there this update -- off the table,
  // or out of a hand -- so the show waits for it to land). A trigger of the
  // spell being cast (cascade, "when you cast") lifts off that spell on the
  // stack ("spell:card:N"). An ability of a card the other player cycled from
  // their hidden hand lifts off the middle of their fan (`fromTheirHand`),
  // where the card back left from. A source this viewer never saw keeps the
  // stack-spot entrance: nothing is guessed.
  const raw = snapshot.moves ?? [];
  const pileRise = (
    source: string,
    kind: string,
  ): { riseFrom?: string; showFrom?: ShowFrom; fromTheirHand?: number } => {
    const found = (previous ? [snapshot, previous] : [snapshot]).flatMap((board) =>
      (["graveyard", "exile"] as const).flatMap((zone) =>
        board[zone].filter((c) => c.id === source).map((card) => ({ card, zone })),
      ),
    );
    if (found.some((f) => f.card.uses?.length)) return { riseFrom: source };
    const lies = found[0];
    if (lies) {
      const riseFrom = `pile:${lies.card.seat}:${lies.zone}`;
      const came = raw.find((m) => m.card === source && m.to.zone === lies.zone);
      const theirHand =
        came?.from.zone === "hand" &&
        came.from.seat !== null &&
        came.from.seat !== viewer &&
        !(previous?.otherHands ?? []).some((c) => c.id === source)
          ? came.from.seat
          : undefined;
      if (kind === "trigger" && lies.card.known !== false)
        return {
          riseFrom,
          showFrom: {
            card: source,
            face: faceOf(lies.card),
            side: side(lies.card.seat),
            zone: lies.zone,
            came:
              came?.from.zone === "battlefield"
                ? lies.zone === "exile"
                  ? "exiled"
                  : came.spent
                    ? "spent"
                    : "defeated"
                : came?.from.zone === "hand"
                  ? "hand"
                  : null,
          },
        };
      return theirHand !== undefined ? { riseFrom, fromTheirHand: theirHand } : { riseFrom };
    }
    if (kind === "trigger" && snapshot.stack.some((e) => e.kind === "spell" && e.source === source))
      return { riseFrom: `spell:${source}` };
    return kind === "trigger" ? { riseFrom: source } : {};
  };
  const view = (
    { entry, ids, things, key }: ReturnType<typeof grouped>[number],
    waiting: boolean,
  ): StackView => ({
    ...(ids.length > 1 ? { count: ids.length, members: ids } : {}),
    // Spec 0079 -- a copy of a spell, and the entry it copies.
    ...(entry.copy ? { copy: true, copyOf: entry.copyOf ?? null } : {}),
    // Spec 0082 -- its lasting key, the cards it draws (for the jump check),
    // and, on its way, that it is not on the stack yet.
    ...(key ? { key, things } : {}),
    ...(waiting ? { waiting: true } : {}),
    ...(entry.aiming ? { aiming: true } : {}),
    // Spec 0083 (18 B) -- what the spell is: its gold squares.
    ...(entry.splitSecond ? { splitSecond: true } : {}),
    ...(entry.cantBeCountered ? { cantBeCountered: true } : {}),
    // Spec 0105 -- resting before it resolves: the ring on its corner.
    ...(entry.rest ? { rest: entry.rest } : {}),
    // Spec 0101, row 6 -- a ward trigger, and the creature it wards.
    ...(entry.ward && entry.source ? { ward: entry.source } : {}),
    // Spec 0100 -- what its caster chose: X, the modes, the extra costs, an
    // overload's reach, each target's share.
    ...(entry.x !== undefined ? { x: entry.x } : {}),
    ...(entry.modes ? { modes: entry.modes } : {}),
    ...(entry.extra ? { extra: entry.extra } : {}),
    ...(entry.kicks ? { kicks: entry.kicks } : {}),
    ...(entry.hits ? { hits: entry.hits } : {}),
    ...(entry.shares ? { shares: entry.shares } : {}),
    id: entry.id,
    name: entry.name,
    art: entry.art,
    crop: entry.crop ?? null,
    manaCost: entry.manaCost,
    // Spec 0230 (Decision 100) -- a spell's words, for a picture that fails; a flipped source.
    ...(entry.rulesText ? { rulesText: entry.rulesText } : {}),
    ...(entry.flipped ? { flipped: true } : {}),
    kind: entry.kind,
    by: snapshot.players.find((p) => p.seat === entry.controller)?.name ?? null,
    source: entry.source && onBoard.has(entry.source) ? entry.source : null,
    // Spec 0084 -- its card gone from the table as it was played: it lifts off where it was.
    ...(entry.source && !onBoard.has(entry.source) && entry.kind !== "spell"
      ? { leftFrom: entry.source }
      : {}),
    // Spec 0086, Amendment 1 -- a trigger from the rail's pictures rises from there.
    ...(entry.kind === "trigger" && entry.from && entry.controller
      ? { riseFrom: `${entry.from}:${entry.controller}` }
      : (entry.kind === "trigger" || entry.kind === "ability") &&
          entry.source &&
          !onBoard.has(entry.source)
        ? pileRise(entry.source, entry.kind)
        : {}),
    targets: entry.targets,
    // Spec 0045 — what it does, for the label when pointed at.
    ...(entry.kind !== "spell" ? { does: stackWords(entry.description, entry.name) } : {}),
    // Spec 0028 — whose it is, and the card it is (a permanent spell
    // flies onto the table from its place in the stack).
    ...(entry.controller ? { seat: entry.controller } : {}),
    card: entry.kind === "spell" ? (entry.source ?? null) : null,
  });
  const stack: StackView[] = grouped(snapshot.stack).map((g) => view(g, false));
  const copying: StackView[] = grouped(snapshot.copying ?? []).map((g) => view(g, true));

  const arrivals = new Map<string, AnchorId>();
  const departures = new Map<string, AnchorId>();
  // Phase 10 A-00 -- where each card came from and went, as the game moved
  // it. The comparisons below stay only for an older worker, or a move the
  // game did not report: they guessed, and a card put into a library was
  // drawn going to exile.
  const anchorOf = (place: { zone: string; seat: number | null }): AnchorId | null => {
    if (place.zone === "stack") return "stack";
    if (place.seat === null) return null;
    return ["hand", "library", "graveyard", "exile"].includes(place.zone)
      ? (`${side(place.seat)}:${place.zone}` as AnchorId)
      : null;
  };
  const cameFrom = new Map<string, AnchorId>();
  const wentTo = new Map<string, AnchorId>();
  const moves = withLeavers(snapshot, previous);
  for (const move of moves) {
    if (!move.card) continue;
    if (move.to.zone === "battlefield" && !cameFrom.has(move.card)) {
      const from = anchorOf(move.from);
      if (from) cameFrom.set(move.card, from);
    }
    if (move.from.zone === "battlefield") {
      const to = anchorOf(move.to);
      if (to) wentTo.set(move.card, to);
    }
  }
  // Phase 10 A-10 -- what merged into what, as the game says (a meld
  // partner exiled `into` the melded card, a mutating spell `into` its
  // creature): never guessed from a rename and a card gone to exile.
  const merges = new Map<string, Merge>();
  for (const move of moves) {
    if (!move.card || !move.into || !onBoard.has(move.into)) continue;
    const kind = move.to.zone === "merged" ? "mutate" : "meld";
    const merge = merges.get(move.into) ?? { kind, partners: [] };
    if (!merge.partners.includes(move.card)) merge.partners.push(move.card);
    merges.set(move.into, merge);
  }
  // Phase 10 A-14 -- back to a hand, onto or into a library, as the game
  // says: whose, where in the library (top, bottom, shuffled in), and
  // whether this viewer can see it there. Only from the table or the stack,
  // whose cards the board draws; a named card only (the record names a card
  // the viewer saw at one end).
  const returns = new Map<string, Return>();
  const seenInHands = new Set([...snapshot.hand, ...snapshot.otherHands].map((c) => c.id));
  for (const move of moves) {
    if (!move.card || move.to.seat === null) continue;
    if (move.from.zone !== "battlefield" && move.from.zone !== "stack") continue;
    if (move.to.zone !== "hand" && move.to.zone !== "library") continue;
    returns.set(move.card, {
      zone: move.to.zone,
      side: side(move.to.seat),
      where: move.to.zone === "library" ? (move.where ?? null) : null,
      hidden: move.to.zone === "library" || !seenInHands.has(move.card),
    });
  }
  // Spec 0074 -- discards, mills, out of a graveyard or exile; spells countered.
  const tileMoves = tileMovesOf(snapshot, previous, moves);
  const countered = new Set(
    moves.flatMap((m) =>
      m.card && m.why === "countered" && m.from.zone === "stack" ? [m.card] : [],
    ),
  );
  const leftBy = new Map<string, string>();
  for (const l of snapshot.left ?? []) {
    countered.add(l.stack);
    if (l.by) leftBy.set(l.stack, l.by);
  }
  // Spec 0079 -- the spells that did nothing, their targets gone (a copy's too).
  const fizzled = new Set(
    moves.flatMap((m) =>
      m.card && m.why === "fizzled" && m.from.zone === "stack" ? [m.card] : [],
    ),
  );
  if (previous && previous.gameEpoch === snapshot.gameEpoch) {
    const wasOnBoard = new Set(previous.battlefield.map((c) => c.id));
    const wasInHand = new Set([...previous.hand, ...previous.otherHands].map((c) => c.id));
    const wasInGraveyard = new Set(previous.graveyard.map((c) => c.id));
    const wasInExile = new Set(previous.exile.map((c) => c.id));
    for (const card of snapshot.battlefield) {
      if (wasOnBoard.has(card.id)) continue;
      const from = cameFrom.get(card.id);
      if (from) {
        // From the stack is the board's own default (it flies from its
        // place there).
        if (from !== "stack") arrivals.set(card.id, from);
        continue;
      }
      // A land played comes from the hand; reanimation from the
      // graveyard; anything else through the stack (the default).
      if (wasInHand.has(card.id)) arrivals.set(card.id, `${side(card.seat)}:hand`);
      else if (wasInGraveyard.has(card.id)) arrivals.set(card.id, `${side(card.seat)}:graveyard`);
      else if (wasInExile.has(card.id)) arrivals.set(card.id, `${side(card.seat)}:exile`);
    }
    const inGraveyard = new Set(snapshot.graveyard.map((c) => c.id));
    const inExile = new Set(snapshot.exile.map((c) => c.id));
    const inHands = new Set([...snapshot.hand, ...snapshot.otherHands].map((c) => c.id));
    const handGrew = new Map(
      snapshot.players.map((p) => [
        p.seat,
        p.handCount > (previous.players.find((q) => q.seat === p.seat)?.handCount ?? p.handCount),
      ]),
    );
    for (const card of previous.battlefield) {
      if (onBoard.has(card.id)) continue;
      // Into a hand the board can see: it is drawn there and simply moves.
      if (inHands.has(card.id)) continue;
      const to = wentTo.get(card.id);
      if (to) {
        departures.set(card.id, to);
        continue;
      }
      if (inGraveyard.has(card.id)) continue; // the default
      if (inExile.has(card.id)) {
        departures.set(card.id, `${side(card.seat)}:exile`);
        continue;
      }
      // Into a hand the board cannot see (bounced to the opponent): the
      // hand count grew. Otherwise exile (face-down, or a new id) is
      // the likeliest place.
      departures.set(
        card.id,
        handGrew.get(card.seat) ? `${side(card.seat)}:hand` : `${side(card.seat)}:exile`,
      );
    }
    // Spec 0099 Amendment 1 -- a spell card that left the stack for a pile
    // (resolved, countered, did nothing, exiled by flashback or an
    // Adventure): that pile, as the game says, for its ghost to fly to.
    for (const move of moves) {
      if (!move.card || move.from.zone !== "stack" || typeof move.to.seat !== "number") continue;
      const now =
        move.to.zone === "graveyard"
          ? inGraveyard.has(move.card)
          : move.to.zone === "exile" && inExile.has(move.card);
      if (!now) continue;
      departures.set(move.card, `${side(move.to.seat)}:${move.to.zone}` as AnchorId);
    }
    // ... and without the move: a board drawn after a held one (the other
    // player's spell, held on the stack THEIR_SPELL_HOLD_MS) carries a later round's
    // moves. The spell's card gone from the stack and now in a pile: there.
    const onStackNow = new Set(snapshot.stack.flatMap((e) => (e.source ? [e.source] : [])));
    for (const entry of previous.stack) {
      const card = entry.kind === "spell" ? entry.source : null;
      if (!card || departures.has(card) || onStackNow.has(card)) continue;
      const pile = inExile.has(card) ? "exile" : inGraveyard.has(card) ? "graveyard" : null;
      if (!pile) continue;
      const owner = (pile === "exile" ? snapshot.exile : snapshot.graveyard).find(
        (c) => c.id === card,
      )!.seat;
      departures.set(card, `${side(owner)}:${pile}`);
    }
    // Spec 0123 (P11-A2) -- a card drawn (or found by a search) into a hand
    // comes off its owner's Library tile, as the game moved it. Your own is
    // named; the other player's is not (an id is a live handle on a hidden
    // card), so their draws go to their hand's new backs, the last ones, by
    // place only -- as A-14's returns take the first new backs. The opening
    // deal is spec 0089's (openingOf), never played twice.
    if (!openingOf(snapshot, previous)) {
      const hiddenOf = (s: Snapshot, seat: number) =>
        Math.max(
          0,
          (s.players.find((p) => p.seat === seat)?.handCount ?? 0) -
            s.otherHands.filter((c) => c.seat === seat).length,
        );
      const unnamed = new Map<number, number>();
      for (const move of moves) {
        if (move.from.zone !== "library" || move.to.zone !== "hand") continue;
        if (move.from.seat === null || move.to.seat === null) continue;
        const library = `${side(move.from.seat)}:library` as AnchorId;
        if (move.card && inHands.has(move.card) && !wasInHand.has(move.card))
          arrivals.set(move.card, library);
        else if (!move.card && move.to.seat !== viewer)
          unnamed.set(move.to.seat, (unnamed.get(move.to.seat) ?? 0) + 1);
      }
      for (const [seat, n] of unnamed) {
        const was = hiddenOf(previous, seat);
        const now = hiddenOf(snapshot, seat);
        const fresh = Math.min(n, now - was);
        for (let i = now - fresh; i < now; i++)
          arrivals.set(`hidden-hand:${seat}:${i}`, `${side(seat)}:library` as AnchorId);
      }
    }
  }

  // Spec 0080 -- flickers (one move, by way of an exile) and survivors.
  const flickers = new Map<string, "viewer" | "opponent">();
  for (const move of snapshot.moves ?? [])
    if (move.card && move.why === "flickered" && onBoard.has(move.card))
      flickers.set(move.card, side(move.via?.seat ?? move.to.seat ?? viewer));
  const survivedNow = new Map<string, SurviveHow>();
  const umbras = new Map<string, string>();
  for (const s of snapshot.survived ?? []) {
    survivedNow.set(s.card, s.how);
    if (s.how === "umbra" && s.by) umbras.set(s.by, s.card);
  }
  const phased = new Map<string, boolean>();
  for (const p of snapshot.phased ?? []) if (onBoard.has(p.card)) phased.set(p.card, p.out);
  const survive: Survive | null =
    flickers.size > 0 || survivedNow.size > 0 || phased.size > 0
      ? {
          key: `${snapshot.gameEpoch}:${snapshot.stateRevision}`,
          flickers,
          survived: survivedNow,
          umbras,
          phased,
        }
      : null;

  // Spec 0084 -- spent, shuffled, crewed.
  const spent = new Set(
    moves.flatMap((m) => (m.card && m.spent && m.from.zone === "battlefield" ? [m.card] : [])),
  );
  const shuffles = [...new Set(snapshot.shuffles ?? [])].map((seat) => side(seat));
  const crewed = new Map((snapshot.crewed ?? []).map((c) => [c.card, c.by]));
  // Spec 0125, item 1 -- a lone block refused for menace (the attacker on the table).
  const menaceRefused = new Set(
    (snapshot.blockRefused ?? []).flatMap((r) =>
      r.why === "menace" && onBoard.has(r.attacker) ? [r.attacker] : [],
    ),
  );
  const moments: Moments | null =
    spent.size > 0 || shuffles.length > 0 || crewed.size > 0 || menaceRefused.size > 0
      ? {
          key: `${snapshot.gameEpoch}:${snapshot.stateRevision}`,
          spent,
          shuffles,
          crewed,
          ...(menaceRefused.size > 0 ? { menaceRefused } : {}),
        }
      : null;

  return {
    battlefield: withPartners(tableCards(snapshot, previous)),
    hand: snapshot.hand.map(keptHandCard),
    opponentHand: opponentHandOf(snapshot),
    combat: snapshot.combat,
    stack,
    copying,
    damage: snapshot.damage,
    life: snapshot.life ?? null,
    sizes: sizesOf(snapshot, previous),
    arrivals,
    departures,
    merges,
    returns,
    tileMoves,
    countered,
    leftBy,
    fizzled,
    survive,
    moments,
    fans: [...fanCards(snapshot), ...onTheirWay(snapshot, previous)],
    opening: openingOf(snapshot, previous),
  };
}

/**
 * Spec 0078 -- what changed in each permanent's size and counters between
 * the board drawn and this one (sizeTicks.ts), and the last size of each
 * creature that left the battlefield, as its move says. Public facts only:
 * the battlefield, which every seat sees, and the moves this seat is told.
 */
function sizesOf(snapshot: Snapshot, previous: Snapshot | null): SizeChanges | null {
  const last = new Map<string, { power: number; toughness: number }>();
  for (const move of snapshot.moves ?? [])
    if (move.card && move.from.zone === "battlefield" && move.last) last.set(move.card, move.last);
  if (!previous || previous.gameEpoch !== snapshot.gameEpoch) return null;
  const fresh = snapshot.damage && snapshot.damage.key !== previous.damage?.key;
  const struck = new Set(
    fresh
      ? snapshot.damage!.hits.flatMap((h) => ("object" in h.target ? [h.target.object] : []))
      : [],
  );
  const changes = sizeChanges(previous.battlefield, snapshot.battlefield, {
    wornOff: previous.turn !== snapshot.turn || snapshot.phase === "CLEANUP",
    struck,
  });
  if (changes.length === 0 && last.size === 0) return null;
  return { key: `${snapshot.gameEpoch}:${snapshot.stateRevision}`, changes, last };
}

/**
 * Spec 0096 -- the cards nothing happened to keep the objects of the board
 * before: each battlefield card, hand card and card in the other hand equal
 * (by contents) to the one with its id last time is that one, and a list all
 * of whose cards are kept, in the same order, is the list before. So the
 * board's layout and drawings, which look at these objects, can tell at a
 * glance that a card did not change; so is an unchanged combat. Every value
 * is the same as `next`'s.
 */
export function keepCards(next: BoardData, before: BoardData | null): BoardData {
  if (!before) return next;
  const battlefield = keptList(next.battlefield, before.battlefield);
  const hand = keptList(next.hand, before.hand);
  const opponentHand = keptList(next.opponentHand, before.opponentHand);
  // Who attacks and blocks, the same as before: the same object (layout's input).
  const combat =
    next.combat && before.combat && sameContent(next.combat, before.combat)
      ? before.combat
      : next.combat;
  return { ...next, battlefield, hand, opponentHand, combat };
}

function keptList<C extends { id: string }>(next: C[], before: C[]): C[] {
  // P11-C2 -- a card nothing happened to is already the object drawn before
  // (`tableCards`, `keptHandCard`): the same list, in the same order, is the
  // list before, with nothing compared. `sameContent` below starts with the
  // same identity test, so only a card drawn afresh is compared by contents.
  if (sameRefs(next, before)) return before;
  const was = new Map(before.map((card) => [card.id, card]));
  let changed = next.length !== before.length;
  const out = next.map((card, i) => {
    const old = was.get(card.id);
    const kept = old !== undefined && sameContent(old, card) ? old : card;
    if (kept !== before[i]) changed = true;
    return kept;
  });
  return changed ? out : before;
}
