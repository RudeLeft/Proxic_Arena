// Cards that were here and still are: each glides to its new place.

import type { TileMove } from "../board/boardData";
import { HAND_ORIGIN, OPPONENT_HAND_ORIGIN, type Side } from "../board/sizes";
import type { Box } from "../board/layoutTypes";
import type { Fusion, Ghost } from "./ghosts";
import { type Drawn, glide, SLOT_CARD } from "./drawn";
import {
  fateFrames,
  FLIP_MS,
  flipFrames,
  glideFrames,
  MERGE_COLOUR,
  MERGE_MS,
  mergeFrames,
  paced,
  placedNow,
  type Point,
  PULL_ARC,
  PULL_LEAN,
  PULL_MS,
  RETURN_MS,
  returnFrames,
  TETHER_MS,
} from "./motion";
import { type Pose, poseOf, SHOW_MS, showAt, showFrames, type TileChange } from "./graves";
import { LEVEL } from "../look/layers";
import { T } from "../look/lookValues";
import { drawnWhole } from "./stackPlaces";
import { STACK_KIND } from "../card/CardFace";
import { closeUpOf } from "../../cards/closeUp";
import { centreOf } from "./arcs";
import { TETHERS_GONE_MS } from "./boardTimes";
import type { TableUpdate } from "./tableUpdate";

/** Each card that stays moves, taps, turns or fuses. */
export function playMoves(
  update: TableUpdate,
  {
    gap,
    isBack,
    discardGap,
    hiddenDiscards,
    tileBox,
    graveGhosts,
    ghostAt,
    hold,
    tileAt,
    tick,
    landAt,
    stackNow,
    closeAt,
  }: {
    gap: number | null;
    isBack: (id: string) => boolean;
    discardGap: number | null;
    hiddenDiscards: TileMove[];
    tileBox: (side: Side, zone: string) => { box: Box; origin: { x: number; y: number } };
    graveGhosts: Ghost[];
    ghostAt: (
      look: Drawn,
      id: string,
      at: { box: Box; origin: Point },
      frames: Keyframe[],
      duration: number,
      delay: number,
      extra?: Partial<Ghost>,
    ) => Ghost;
    hold: number;
    tileAt: (side: Side, zone: string) => Pose;
    tick: (tile: string, at: number, by: number) => Map<string, TileChange[]>;
    landAt: Map<string, number>;
    stackNow: Set<string>;
    closeAt: Map<Side, number>;
  },
) {
  const {
    before,
    survive,
    playedFlickers,
    ref,
    items,
    elements,
    g,
    merges,
    playedMerges,
    viewerSeat,
    artUrl,
    pointed,
    returns,
    markReturn,
    where,
    pace,
    setGhosts,
    setFusions,
    timers,
    setTethers,
  } = update;

  const pulls: { key: string; from: Point; to: Point }[] = [];
  const flips: Ghost[] = [];
  // Phase 10 A-10 -- the cards merged into a permanent this update, each
  // played by its merge (not a Glide to exile, not a stack card resolving).
  const merged = new Set<string>();
  const fused: Fusion[] = [];
  // Phase 10 A-00 -- the same card, somewhere new (a tap, a row
  // re-centring, a stolen creature crossing the table): Glide there,
  // not the old straight CSS slide. A pointed-at hand card rising is
  // not a journey: its quick CSS settle stays.
  // Spec 0072, item 1 -- the other player cast from their hidden hand:
  // the back at `handLeft` rose to the middle (the casting card starts
  // there), so each back after it takes the place of the one after it
  // and the fan closes on the gap -- not its last back vanishing.
  const wasAt = (id: string) => {
    if (gap !== null && isBack(id)) {
      const [, seat, index] = id.split(":");
      if (Number(index) >= gap) return before.at.get(`hidden-hand:${seat}:${Number(index) + 1}`);
    }
    // Spec 0074: their discards left the middle of the fan; it closes.
    if (discardGap !== null && isBack(id)) {
      const [, seat, index] = id.split(":");
      if (Number(index) >= discardGap)
        return before.at.get(`hidden-hand:${seat}:${Number(index) + hiddenDiscards.length}`);
    }
    return before.at.get(id);
  };
  // Spec 0080 (Q1 A) -- flickered (Ephemerate): Banished (A-05) to its
  // exile, then risen and shown (0074) straight back to its place. Once
  // per board: pointing at a card re-runs this.
  const flickering =
    survive && survive.key !== playedFlickers.current ? survive.flickers : undefined;
  // Spec 0095 -- what each card is playing, read once for the whole
  // table (the first time a card has to glide) instead of once per card
  // between the animations this loop starts: asking each card in turn
  // made the browser work out every style again for each.
  let playing: Map<Element, Animation[]> | null = null;
  const animationsOf = (element: HTMLElement): Animation[] => {
    if (playing === null) {
      playing = new Map();
      const root = ref.current;
      if (root && typeof root.getAnimations === "function")
        for (const a of root.getAnimations({ subtree: true })) {
          const effect = a.effect as KeyframeEffect | null;
          const target = effect?.target;
          if (!target || effect.pseudoElement) continue;
          const list = playing.get(target);
          if (list) list.push(a);
          else playing.set(target, [a]);
        }
      else return element.getAnimations?.() ?? [];
    }
    return playing.get(element) ?? [];
  };
  for (const item of items) {
    if (!before.mounted.has(item.id)) continue;
    const was = wasAt(item.id);
    if (!was) continue;
    const via = flickering?.get(item.id);
    const flickHost = via ? elements.current.get(item.id) : undefined;
    const flickLook = via ? before.drawn.get(item.id) : undefined;
    if (via && flickHost && flickLook?.table && typeof flickHost.animate === "function") {
      const exile = tileBox(via, "exile");
      const out = fateFrames(
        "exiled",
        was.box,
        exile.box,
        g.cardW,
        g.cardH,
        was.origin,
        exile.origin,
      );
      graveGhosts.push(
        ghostAt(flickLook, `flicker:${item.id}`, was, out.frames, out.duration, hold, {
          motes: true,
          zIndex: LEVEL.pileFlight,
        }),
      );
      const start = hold + out.duration;
      glide(
        flickHost,
        showFrames(
          tileAt(via, "exile"),
          showAt(g.rail.x, g.height, via === "opponent"),
          poseOf(item.box, item.origin),
          g.cardW,
          g.cardH,
          item.origin,
          "table",
          null,
          item.box,
        ),
        start,
        SHOW_MS,
      );
      // Not drawn in its place while its ghost goes.
      flickHost.animate([{ opacity: 0 }, { opacity: 0 }], {
        duration: start,
        id: "flicker-away",
      });
      tick(`${via}:exile`, start, 1);
      tick(`${via}:exile`, start + paced(T[120]), -1);
      landAt.set(item.id, start + SHOW_MS);
      continue;
    }
    // A-10 (owner 2026-11-06, Amendment 13): two cards become one -- the
    // table dims, both are pulled together and slam at the merged card's
    // spot, a flash with sparks and a ring, and the merged card rises
    // out of the light and settles. Its new face is NOT also flipped
    // (A-09), and its partner does not also Glide to exile or resolve.
    // Once per board: pointing at a card re-runs this, and must not merge again.
    const merge = merges !== playedMerges.current ? merges?.get(item.id) : undefined;
    const oldLook = before.drawn.get(item.id);
    const host = elements.current.get(item.id);
    if (merge && item.drawn.table && oldLook && host && typeof host.animate === "function") {
      const colour = MERGE_COLOUR[merge.kind];
      const moving = host.getAnimations?.().some((a) => a.playState === "running") ?? false;
      const start = moving ? placedNow(host) : null;
      if (moving) for (const a of host.getAnimations()) if (a.id !== "fight") a.cancel();
      // Above the dimmed table while it runs; its own place after.
      host.style.zIndex = String(LEVEL.mergeHost);
      const run = host.animate(
        mergeFrames("new", was.box, item.box, g.cardW, g.cardH, item.origin, colour, start),
        { duration: MERGE_MS, easing: "linear" },
      );
      const settled = () => {
        host.style.zIndex = host.dataset["z"] ?? "";
      };
      run.onfinish = settled;
      run.oncancel = settled;
      // Its old face, pulled in from where it was, gone at the slam.
      flips.push({
        ...oldLook,
        id: `merge:${item.id}`,
        box: was.box,
        origin: item.origin,
        to: item.box,
        toOrigin: item.origin,
        fade: false,
        delay: 0,
        zIndex: LEVEL.merge,
        merge: { part: "old", colour, start },
      });
      for (const partner of merge.partners) {
        const onTable = before.at.get(partner);
        const looks = before.drawn.get(partner);
        const onStack = before.stack.find((e) => e.s.card === partner);
        if (onTable && looks) {
          // A meld partner, from its place on the table.
          flips.push({
            ...looks,
            id: partner,
            ...onTable,
            to: item.box,
            toOrigin: onTable.origin,
            fade: false,
            delay: 0,
            zIndex: LEVEL.mergePartner,
            merge: { part: "partner", colour, start: null },
          });
        } else if (onStack) {
          // A mutating spell, from its place on the stack, as it looked there.
          const s = onStack.s;
          const side = s.seat === undefined || s.seat === viewerSeat ? "viewer" : "opponent";
          const whole = drawnWhole(s, onStack.box.scale);
          flips.push({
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
            id: s.id,
            box: onStack.box,
            origin: { x: 0, y: 0 },
            to: item.box,
            toOrigin: { x: 0, y: 0 },
            fade: false,
            delay: 0,
            stack: whole
              ? {
                  low: artUrl(s.art),
                  high: closeUpOf(artUrl(s.art)),
                  whose: side === "viewer" ? " bf-stack-mine" : " bf-stack-theirs",
                }
              : undefined,
            zIndex: LEVEL.mergePartner,
            merge: { part: "partner", colour, start: null },
          });
        }
        merged.add(partner);
      }
      fused.push({
        key: `merge:${item.id}:${performance.now()}`,
        kind: merge.kind,
        at: centreOf(item.box, item.origin),
        size: g.cardW * item.box.scale,
      });
      continue;
    }
    // A-09: a card that changed form -- transformed, day or night, turned
    // face up -- lifts, flips over in the air and settles: its old face a
    // ghost turning away, the card itself turning round.
    const oldFace = before.drawn.get(item.id);
    if (
      item.drawn.table &&
      oldFace &&
      (oldFace.faceDown !== item.drawn.faceDown ||
        // Spec 0083 (15 A): a Room's door unlocking renames it; only that
        // door opens (RoomDoors), the card does not turn over.
        (oldFace.name !== item.drawn.name && !(oldFace.room && item.drawn.room)))
    ) {
      const card = elements.current.get(item.id)?.querySelector<HTMLElement>(SLOT_CARD);
      if (card && typeof card.animate === "function") {
        card.animate(flipFrames(g.cardH * item.box.scale, "in"), {
          duration: FLIP_MS,
          easing: "linear",
          fill: "backwards",
        });
        flips.push({
          ...oldFace,
          id: item.id,
          box: was.box,
          origin: was.origin,
          to: was.box,
          toOrigin: was.origin,
          fade: false,
          delay: 0,
          flip: true,
          zIndex: was.box.z + 1,
        });
      }
    }
    const same =
      Math.abs(was.box.x - item.box.x) < 0.5 &&
      Math.abs(was.box.y - item.box.y) < 0.5 &&
      Math.abs(was.box.scale - item.box.scale) < 0.001 &&
      was.box.rotation === item.box.rotation;
    // A hand card pointed at rises on its own (CSS); played, it glides (spec 0256).
    const inHand = !item.drawn.table && !before.drawn.get(item.id)?.table;
    if (same || (inHand && (item.id === pointed || before.pointed === item.id))) continue;
    const element = elements.current.get(item.id);
    if (!element || typeof element.animate !== "function") continue;
    // Still gliding from the last board: set off from where it is now.
    const moving = animationsOf(element).some((a) => a.playState === "running" && a.id !== "fight");
    // Spec 0072: a back closing the gap sets off from the place of the
    // back after it (the CSS transition the new place just started says
    // nothing about that).
    const start = moving && was === before.at.get(item.id) ? placedNow(element) : null;
    // A fight's moves are on its card, not its place: they play on.
    if (moving) for (const a of animationsOf(element)) if (a.id !== "fight") a.cancel();
    // A-14: off the table and back into a hand it can be seen in (yours,
    // or a card shown to you): the same card lifts and glides into its
    // place there -- a card of that hand, no pop.
    const goingBack = returns?.get(item.id);
    if (goingBack?.zone === "hand" && before.drawn.get(item.id)?.table && !item.drawn.table) {
      glide(
        element,
        returnFrames(was.box, item.box, g.cardW, g.cardH, was.origin, item.origin, "whole", start),
        hold,
        RETURN_MS,
      );
      markReturn(item.id, goingBack, hold);
      continue;
    }
    // A-08: a permanent that changed sides is pulled across.
    const was_ = before.drawn.get(item.id);
    if (item.drawn.table && was_ && was_.side !== item.drawn.side) {
      const taker = before.stack.find(
        (entry) =>
          !stackNow.has(entry.s.id) &&
          entry.s.targets.some((t) => "object" in t && item.ids.includes(t.object)),
      );
      const from = taker
        ? { x: taker.box.x + taker.box.w / 2, y: taker.box.y + taker.box.h / 2 }
        : where[`${item.drawn.side}:life`];
      pulls.push({
        key: `${item.id}:${performance.now()}`,
        from,
        to: centreOf(was.box, was.origin),
      });
      glide(
        element,
        glideFrames(was.box, item.box, g.cardW, g.cardH, was.origin, item.origin, null, start, {
          arc: PULL_ARC,
          lean: PULL_LEAN,
        }),
        TETHER_MS + hold,
        PULL_MS,
      );
      element.classList.remove("bf-pulled");
      void element.offsetWidth;
      element.classList.add("bf-pulled");
      continue;
    }
    const { delay, duration } = pace(item.id);
    // Spec 0074: a hand closes on its discards as they lift, not before.
    const closing =
      item.origin === HAND_ORIGIN
        ? closeAt.get("viewer")
        : item.origin === OPPONENT_HAND_ORIGIN
          ? closeAt.get("opponent")
          : undefined;
    glide(
      element,
      glideFrames(was.box, item.box, g.cardW, g.cardH, was.origin, item.origin, null, start),
      Math.max(delay, closing ?? 0),
      duration,
    );
  }
  if (flips.length > 0) setGhosts((list) => [...list, ...flips]);
  if (fused.length > 0) {
    setFusions((list) => [...list, ...fused]);
    timers.current.push(
      window.setTimeout(
        () => setFusions((list) => list.filter((f) => !fused.includes(f))),
        TETHERS_GONE_MS,
      ),
    );
  }
  if (pulls.length > 0) {
    setTethers((list) => [...list, ...pulls]);
    timers.current.push(
      window.setTimeout(
        () => setTethers((list) => list.filter((t) => !pulls.includes(t))),
        TETHERS_GONE_MS,
      ),
    );
  }
  return { merged };
}
