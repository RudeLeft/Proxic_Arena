// A death's own moments: the wipe's flash, a broken umbra, a spent Treasure.

import { coinFrames, type FightMark, type Ghost, type Tab } from "./ghosts";
import { boxAt, COIN_MS, paced, SWEEP_MS, WIPE_AT } from "./motion";
import { GHOST_AT as UMBRA_GHOST_AT, umbraGhostBox, umbraMarks, umbraTimes } from "./umbra";
import { RESOLVE_MS } from "./boardTimes";
import { type Side, TAB_W, tabAt } from "../board/sizes";
import type { Box } from "../board/layoutTypes";
import { INSIDE } from "../look/layers";
import { SLOT_CARD } from "./drawn";
import { COLOUR, tint } from "../look/colours";
import { SHADOW, T } from "../look/lookValues";
import { PEEL_MS } from "../board/piles";
import type { TableUpdate } from "./tableUpdate";
import type { TileMove } from "../board/boardData";
import { HELD_ARC, heldFlyFrames } from "./markMotion";

/** What a death adds to a card's leaving. */
export function playDeaths(
  update: TableUpdate,
  {
    leaving,
    umbrasGoing,
    hold,
  }: { leaving: Ghost[]; umbrasGoing: { id: string; was: Tab; host: string }[]; hold: number },
) {
  const { setSweep, before, stack, now, departures, g, where, elements, result, setMarks } = update;

  // A-07: several leaving the table at once is a board wipe -- a pale
  // flash sweeps the table first, then they all go together.
  // Spec 0084: spent cards never count toward a wipe, and never wait for its flash.
  const killed = (ghost: Ghost) => !!ghost.fate && ghost.fate !== "spent";
  // Spec 0089: an umbra destroyed instead is destroyed too (it counts).
  const wiped =
    leaving.filter((ghost) => killed(ghost) && !ghost.fight && !ghost.inFight).length +
      umbrasGoing.length >=
    WIPE_AT;
  if (wiped) {
    setSweep(performance.now());
    for (const ghost of leaving) if (killed(ghost)) ghost.delay = Math.max(ghost.delay, SWEEP_MS);
  }
  // Spec 0089 (Q4 B, variant b) -- when the blow lands (the survivors'
  // moment, spec 0080: after any fights, the resolving spell's beam, a
  // wipe's flash), the umbra's shield takes it: the tab swings out and
  // unfolds into the shield before it, the shield cracks and shatters, and
  // a small ghost of the umbra goes to its owner's graveyard (the pile's
  // number ticks as it lands). The creature stays, glowing softly.
  if (umbrasGoing.length > 0) {
    const resolvedNow = before.stack.some((e) => !(stack ?? []).some((x) => x.id === e.s.id));
    const times = umbraTimes(hold + (resolvedNow ? RESOLVE_MS : 0) + (wiped ? SWEEP_MS : 0));
    const added: FightMark[] = [];
    for (const { id, was, host } of umbrasGoing) {
      const at = now.get(host);
      const hostBefore = before.at.get(host)?.box ?? at?.box;
      if (!at || !hostBefore) continue;
      const tw = TAB_W * hostBefore.h;
      const tab: Box = {
        ...was.box,
        x: was.box.x + was.box.w / 2 - tw / 2,
        y: hostBefore.y + hostBefore.h * 0.015,
        w: tw,
        h: hostBefore.h * 0.97,
      };
      const toMiddle = was.drawn.side === "viewer" ? -1 : 1;
      for (const mark of umbraMarks(
        `umbra:${id}:${performance.now()}`,
        id,
        at.box,
        tab,
        times.start,
        times.blow,
        toMiddle,
      ))
        added.push({
          ...mark,
          ...(mark.kind === "umbratab"
            ? { heldTab: { name: was.drawn.name, known: true, src: null } }
            : mark.kind === "umbrashield"
              ? { src: was.drawn.crop ?? was.drawn.art ?? null }
              : {}),
          style: { ...mark.style, zIndex: INSIDE.high },
        });
      const dest = departures?.get(id) ?? `${was.drawn.side}:graveyard`;
      leaving.push({
        ...was.drawn,
        id,
        box: umbraGhostBox(at.box, g.cardW, g.cardH),
        origin: { x: 0.5, y: 0.5 },
        to: boxAt(where[dest], g),
        toOrigin: { x: 0.5, y: 0.5 },
        fade: true,
        delay: times.blow + UMBRA_GHOST_AT,
        waits: true,
      });
      // The creature it saved: a soft pale-gold glow as the blow meets the shield.
      elements.current
        .get(result.slots.find((x) => x.ids.includes(host))?.ids[0] ?? host)
        ?.querySelector<HTMLElement>(SLOT_CARD)
        ?.animate(
          [
            { offset: 0, boxShadow: `0 0 0 0 ${tint(COLOUR.gold94, 0)}` },
            {
              offset: 0.5,
              boxShadow: SHADOW.umbraSaved,
            },
            { offset: 1, boxShadow: `0 0 0 0 ${tint(COLOUR.gold94, 0)}` },
          ],
          { duration: paced(T[500]), delay: times.blow, easing: "ease-in-out" },
        );
    }
    if (added.length > 0) setMarks((list) => [...list, ...added]);
  }
  // Spec 0084 (1 A) -- a spent Treasure gives a small coin spark as its
  // mana flies: a coin flips up off it, a spark swelling behind it.
  const coins: FightMark[] = [];
  for (const ghost of leaving) {
    // A Treasure by its type line, as the game sent it (never its name).
    const types = before.cards.get(ghost.id)?.types ?? "";
    if (ghost.fate !== "spent" || !/\bTreasure\b/.test(types)) continue;
    const size = ghost.box.h * 0.2;
    coins.push({
      key: `coin:${ghost.id}:${performance.now()}`,
      kind: "coin",
      style: {
        left: ghost.box.x + ghost.box.w / 2 - size / 2,
        top: ghost.box.y + ghost.box.h * 0.2 - size / 2,
        width: size,
        height: size,
      },
      frames: coinFrames(ghost.box.h),
      duration: COIN_MS,
      delay: ghost.delay + (ghost.peel ? PEEL_MS : 0),
      of: ghost.id,
    });
  }
  if (coins.length > 0) setMarks((list) => [...list, ...coins]);
}

/** A card a leaving one held flies back. */
export function playHeldFlights(
  update: TableUpdate,
  { leaving, tm }: { leaving: Ghost[]; tm: readonly TileMove[] },
) {
  const { before, viewerSeat, where, artUrl, setMarks } = update;

  // Spec 0085 (4 A) -- a holder leaving: each held card's tab flies from
  // its edge to that card's exile pile as the holder's fate starts; a
  // card that stays in exile (an imprint, a Hideaway card) sinks there
  // with its tab, and never rises.
  const heldFlights: FightMark[] = [];
  for (const ghost of leaving) {
    const card = before.cards.get(ghost.id);
    const holding = card?.holding ?? [];
    if (holding.length === 0) continue;
    const attachedN = before.cards.size
      ? [...before.cards.values()].filter((c) => c.attachedTo === ghost.id).length
      : 0;
    const total = attachedN + holding.length;
    const h = ghost.box.h;
    holding.forEach((held, j) => {
      const fromX = ghost.box.x + ghost.box.w + (tabAt(attachedN + j, total) + TAB_W / 2) * h;
      const fromY = ghost.box.y + h / 2;
      const side: Side = held.seat === viewerSeat ? "viewer" : "opponent";
      const pile = where[`${side}:exile`];
      const stays = !tm.some((m) => m.card === held.id && m.from.zone === "exile");
      const tw = TAB_W * h;
      const th = 0.97 * h;
      const flight = heldFlyFrames(
        pile.x - fromX,
        pile.y - fromY,
        HELD_ARC * h,
        stays,
        Math.max(0, ghost.delay - paced(T[50])),
      );
      heldFlights.push({
        key: `heldtab:${ghost.id}:${held.id}:${performance.now()}`,
        kind: "heldtab",
        style: {
          left: fromX - tw / 2,
          top: fromY - th / 2,
          width: tw,
          height: th,
          ["--card-h" as string]: `${h}px`,
        },
        frames: flight.frames,
        duration: flight.duration,
        delay: 0,
        of: held.id,
        heldTab: {
          name: held.name,
          known: held.known,
          src: held.known && (held.crop ?? held.art) ? artUrl((held.crop ?? held.art)!) : null,
        },
      });
    });
  }
  if (heldFlights.length > 0) setMarks((list) => [...list, ...heldFlights]);
}
