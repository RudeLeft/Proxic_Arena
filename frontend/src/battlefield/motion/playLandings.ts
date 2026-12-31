// Cards new to the table or a hand: each comes from where it was.

import type { Box } from "../board/layoutTypes";
import {
  boxAt,
  FLIP_MS,
  flipFrames,
  glideFrames,
  MOVE_MS,
  paced,
  type Point,
  RETURN_MS,
  returnFrames,
} from "./motion";
import type { TileMove } from "../board/boardData";
import type { Ghost } from "./ghosts";
import { type Drawn, glide, SLOT_CARD } from "./drawn";
import { SHOW_MS, type TileChange } from "./graves";
import { boxOn, TOKEN_MS, tokenFrames, turnUp } from "../board/piles";
import { freedGlowFrames } from "./markMotion";
import {
  COPY_FLIP_AT,
  COPY_GHOST_MS,
  COPY_MARK_AT,
  copyGhostFrames,
  holdThenFlip,
} from "../board/copies";
import { drawnWhole } from "./stackPlaces";
import { STACK_KIND } from "../card/CardFace";
import { closeUpOf } from "../../cards/closeUp";
import { LEVEL } from "../look/layers";
import { T } from "../look/lookValues";
import { DRAW_BEAT_MS } from "../windows/opening";
import type { TableUpdate } from "./tableUpdate";

/** Each card that was not drawn before arrives. */
export function playLandings(
  update: TableUpdate,
  {
    flights,
    tokenIndex,
    madeAt,
    copySource,
    sparkAt,
    spreadOf,
    spark,
    glowOriginal,
    markIn,
    landAt,
    riseOf,
    riseInto,
    risen,
    freedRise,
    fromTheirHand,
    leftBack,
    hold,
    joins,
    backGhost,
    drawn0,
    drawStart,
    isBack,
    backLook,
    tick,
  }: {
    flights: Map<string, { from: Box; origin: Point; delay: number }>;
    tokenIndex: Map<string, number>;
    madeAt: (i: number) => number;
    copySource: (id: string) => Point | null;
    sparkAt: Point;
    spreadOf: (id: string) => { x: number; y: number };
    spark: (id: string, delay: number) => void;
    glowOriginal: (id: string, delay: number) => void;
    markIn: (element: HTMLElement | undefined, delay: number) => void;
    landAt: Map<string, number>;
    riseOf: Map<string, { start: number; move: TileMove }>;
    riseInto: Map<string, { start: number; move: TileMove }>;
    risen: (
      r: { start: number; move: TileMove },
      box: Box,
      origin: Point,
      half: "after" | null,
    ) => Keyframe[];
    freedRise: Map<string, number>;
    fromTheirHand: (id: string) => boolean;
    leftBack: { box: Box; origin: { x: number; y: number } } | undefined;
    hold: number;
    joins: Ghost[];
    backGhost: (id: string, to: Box, toOrigin: Point) => Ghost;
    drawn0: Map<string, number>;
    drawStart: (tile: string) => number;
    isBack: (id: string) => boolean;
    backLook: Drawn;
    tick: (tile: string, at: number, by: number) => Map<string, TileChange[]>;
  },
) {
  const {
    items,
    before,
    flyingOnto,
    elements,
    g,
    byId,
    markReturn,
    pace,
    now,
    viewerSeat,
    artUrl,
    drawn,
    where,
    arrivals,
    returns,
  } = update;

  for (const item of items) {
    if (before.mounted.has(item.id)) continue; // the same element: CSS glides it
    // A held spot is drawn where its card stood, from the first frame.
    if (item.id.startsWith("held:")) continue;
    // The cast card is flying onto it: it appears where that lands.
    if (item.id === flyingOnto && item.ids.length === 1) continue;
    // The table turned: the hand of whoever sits across now is simply there.
    if (
      before.across !== g.around?.across &&
      !byId.has(item.id) &&
      !arrivals?.has(item.id) &&
      drawn.get(item.id)?.side === "opponent"
    )
      continue;
    const element = elements.current.get(item.id);
    if (!element || typeof element.animate !== "function") continue;
    // The other player's new card back, taking over a card going there.
    const flight = flights.get(item.id);
    if (flight) {
      glide(
        element,
        returnFrames(flight.from, item.box, g.cardW, g.cardH, flight.origin, item.origin, "in"),
        flight.delay,
        RETURN_MS,
      );
      continue;
    }
    // A token grows out of what made it, then Glides here.
    const nth = tokenIndex.get(item.id);
    if (nth !== undefined) {
      const delay = madeAt(nth);
      glide(
        element,
        tokenFrames(
          boxOn(copySource(item.id) ?? sparkAt, item.box),
          item.box,
          g.cardW,
          g.cardH,
          item.origin,
          spreadOf(item.id),
        ),
        delay,
        TOKEN_MS,
      );
      spark(item.id, delay);
      if (byId.get(item.id)?.copy) {
        glowOriginal(item.id, delay);
        markIn(element, delay + TOKEN_MS);
      }
      landAt.set(item.id, delay + TOKEN_MS);
      continue;
    }
    // (H · Rise and show) out of a graveyard or exile onto the
    // table or into a hand you can see -- the same element all the way,
    // landing as that card; or the other player's new back, taking over
    // a card risen into his hidden hand (it turns face down near his fan).
    const rise = riseOf.get(item.id);
    const into = rise ? undefined : riseInto.get(item.id);
    if (rise || into) {
      const r = (rise ?? into)!;
      glide(element, risen(r, item.box, item.origin, into ? "after" : null), r.start, SHOW_MS);
      landAt.set(item.id, r.start + SHOW_MS);
      // Freed from its holder: it glows gold as it rises.
      const freedAt = freedRise.get(item.id);
      const face = element.querySelector<HTMLElement>(SLOT_CARD);
      if (freedAt !== undefined && face && typeof face.animate === "function")
        face.animate(freedGlowFrames(SHOW_MS), {
          duration: SHOW_MS,
          delay: freedAt,
          easing: "linear",
          fill: "backwards",
        });
      if (rise && r.move.to.zone === "hand")
        markReturn(
          item.id,
          { zone: "hand", side: r.move.to.side, where: null, hidden: false },
          r.start,
          SHOW_MS,
        );
      continue;
    }
    // Out of the other player's hidden hand, from the back
    // that left, turning face up on the way (the back narrows away).
    if (fromTheirHand(item.id)) {
      glide(
        element,
        turnUp(
          glideFrames(leftBack!.box, item.box, g.cardW, g.cardH, leftBack!.origin, item.origin),
          "face",
        ),
        hold,
        MOVE_MS,
      );
      joins.push(backGhost(item.id, item.box, item.origin));
      landAt.set(item.id, hold + MOVE_MS);
      continue;
    }
    // A permanent spell that enters as a copy (Clone):
    // it glides to its place as it was on the stack; a see-through copy
    // of what it copied lifts off that creature and glides onto it; then
    // it lifts, flips and settles as the copied face, and the gold
    // copy mark grows in. Nothing to point at (the original out of
    // sight): it lands, then flips.
    const copied = byId.get(item.id);
    const cast =
      copied?.copy && !copied.token ? before.stack.find((e) => e.s.card === item.id) : undefined;
    if (cast && !before.at.has(item.id)) {
      const s = cast.s;
      const { delay } = pace(item.id);
      const of = copied!.copyOf;
      const original = of ? (before.at.get(of) ?? now.get(of)) : undefined;
      const flipAt = delay + (original ? COPY_FLIP_AT : MOVE_MS);
      const side = s.seat === undefined || s.seat === viewerSeat ? "viewer" : "opponent";
      const whole = drawnWhole(s, cast.box.scale);
      const run = holdThenFlip(
        glideFrames(cast.box, item.box, g.cardW, g.cardH, { x: 0, y: 0 }, item.origin),
        flipAt - delay,
      );
      joins.push({
        name: s.name,
        look: "artifact",
        type: STACK_KIND[s.kind ?? "spell"] ?? "Spell",
        fit: true,
        pt: "",
        art: s.art ? artUrl(s.art) : null,
        crop: s.crop ? artUrl(s.crop) : null,
        faceDown: s.name === "Face-down",
        known: false,
        cost: s.manaCost ?? null,
        side,
        id: item.id,
        box: cast.box,
        origin: { x: 0, y: 0 },
        to: item.box,
        toOrigin: item.origin,
        fade: false,
        delay,
        own: { frames: run.frames, duration: run.ms },
        waits: false,
        inner: {
          frames: flipFrames(g.cardH * item.box.scale, "out"),
          duration: FLIP_MS,
          delay: flipAt,
        },
        stack: whole
          ? {
              low: artUrl(s.art),
              high: closeUpOf(artUrl(s.art)),
              whose: side === "viewer" ? " bf-stack-mine" : " bf-stack-theirs",
            }
          : undefined,
        zIndex: LEVEL.leaveResolving,
      });
      // The card itself: unseen until the flip turns its new face round.
      element.animate(
        [
          { offset: 0, opacity: 0 },
          { offset: 0.47, opacity: 0 },
          { offset: 0.48, opacity: 1 },
          { offset: 1, opacity: 1 },
        ],
        { duration: FLIP_MS, delay: flipAt, easing: "linear", fill: "backwards" },
      );
      element
        .querySelector<HTMLElement>(SLOT_CARD)
        ?.animate(flipFrames(g.cardH * item.box.scale, "in"), {
          duration: FLIP_MS,
          delay: flipAt,
          easing: "linear",
          fill: "backwards",
        });
      if (original && of) {
        const lookOfOriginal =
          before.drawn.get(before.itemOf.get(of) ?? of) ??
          drawn.get(items.find((one) => one.ids.includes(of))?.id ?? of);
        if (lookOfOriginal)
          joins.push({
            ...lookOfOriginal,
            id: `copy:${item.id}`,
            box: original.box,
            origin: original.origin,
            to: item.box,
            toOrigin: item.origin,
            fade: false,
            delay,
            own: {
              frames: copyGhostFrames(
                original.box,
                original.origin,
                item.box,
                item.origin,
                g.cardW,
                g.cardH,
              ),
              duration: COPY_GHOST_MS,
            },
            waits: true,
            zIndex: LEVEL.leaveCopy,
          });
        glowOriginal(item.id, delay + paced(T[80]));
      }
      markIn(element, flipAt + (COPY_MARK_AT - COPY_FLIP_AT));
      landAt.set(item.id, flipAt + FLIP_MS);
      continue;
    }
    // A new element: from wherever the object was drawn before (a
    // pile it left, the hand), or else from its zone in the rail.
    const was = before.at.get(item.id);
    const fromStack = was ? undefined : before.stack.find((e) => e.s.card === item.id);
    // Off its tab (Equipment left behind by a host that went).
    const offTab = before.tabs.get(item.id);
    // Glide, from wherever it was drawn.
    const fromBox = offTab
      ? offTab.box
      : was
        ? was.box
        : fromStack
          ? fromStack.box
          : boxAt(where[arrivals?.get(item.id) ?? "stack"], g);
    const fromOrigin = was && !offTab ? was.origin : item.origin;
    // Back to a hand it can be seen in, from the table (out of a
    // pile) or the stack (a spell returned): it lifts and glides there.
    const back = returns?.get(item.id);
    if (back?.zone === "hand" && (was || fromStack) && !offTab) {
      glide(
        element,
        returnFrames(fromBox, item.box, g.cardW, g.cardH, fromOrigin, item.origin),
        hold,
        RETURN_MS,
      );
      markReturn(item.id, back, hold);
      continue;
    }
    // The owner's choice ("As it leaves"): drawn, or
    // found by a search, from a library into a hand: it lifts off its
    // owner's Library tile and glides to the hand, the number dropping
    // by one as it leaves. After the spell that did it has resolved
    // (RESOLVE_MS), after a mill off the same library, a beat apart.
    // Yours (or one you are shown) turns face up on the way, as the
    // other player's hand card does; their hidden card is
    // a back the whole way.
    const drawnFrom = arrivals?.get(item.id);
    if (!was && !fromStack && !offTab && !byId.has(item.id) && drawnFrom?.endsWith(":library")) {
      const nth = drawn0.get(drawnFrom) ?? 0;
      drawn0.set(drawnFrom, nth + 1);
      const delay = drawStart(drawnFrom) + nth * DRAW_BEAT_MS;
      const path = glideFrames(fromBox, item.box, g.cardW, g.cardH, item.origin, item.origin);
      if (isBack(item.id)) {
        // Unseen until it lifts (a back on the tile's back would be one too many).
        glide(
          element,
          path.map((f, i) => ({ ...f, opacity: i === 0 ? 0 : 1 })),
          delay,
          MOVE_MS,
        );
      } else {
        glide(element, turnUp(path, "face"), delay, MOVE_MS);
        joins.push({
          ...backLook,
          side: drawnFrom.startsWith("viewer") ? "viewer" : "opponent",
          id: item.id,
          box: fromBox,
          origin: item.origin,
          to: item.box,
          toOrigin: item.origin,
          fade: false,
          delay,
          turn: "back",
          waits: true,
        });
      }
      tick(drawnFrom, delay, -1);
      landAt.set(item.id, delay + MOVE_MS);
      continue;
    }
    const { delay, duration } = pace(item.id);
    glide(
      element,
      glideFrames(fromBox, item.box, g.cardW, g.cardH, fromOrigin, item.origin, {
        // A permanent spell leaves the stack as its
        // own card, solid: never faint at its stack spot.
        from: was || fromStack ? 1 : 0.2,
        to: 1,
      }),
      delay,
      duration,
    );
    landAt.set(item.id, delay + duration);
  }
}
