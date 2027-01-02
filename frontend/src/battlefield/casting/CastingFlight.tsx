// A hidden or cancelled card's flight from the stack's next slot.

import { useLayoutEffect, useRef } from "react";
import type { SnapshotCard } from "../../match/board";
import type { Box, Geometry } from "../board/layoutTypes";
import { glideFramesAs, lateFade, MOVE_EASING, MOVE_MS } from "../motion/motion";
import type { Offset } from "./stepAside";
import { EASE } from "../look/lookValues";
import { reducedMotion } from "../motion/reducedMotion";
import {
  DECIDE_MS,
  type Edge,
  FLIGHT_END_OPACITY,
  FLY_MS,
  SETTLE_MS,
  type TheirGlide,
} from "./castingTimes";
import { emberColour } from "./costPips";
import { Back, Face } from "./castFaces";

/**
 * A hidden card's drawing as it leaves the stack's next slot (CastingCard draws every
 * other one): the other player's cancelled spell gliding back where it came from (`back`),
 * or a card seen only as its back going to where it now is. Drawn once, then gone; the
 * real card is already in its place underneath.
 */
export function CastingFlight({
  card,
  geometry,
  box,
  to,
  artUrl,
  onDone,
  hidden = false,
  back = null,
  fromOffset = null,
  gone = null,
  edge = "mine",
  look,
}: {
  /** Whose stack edge it wears (CastingCard's `edge`). */
  edge?: Edge;
  /** Its player's colour instead, in a game of 3 or 4. */
  look?: string | undefined;
  /**
   * The owner's choice: where its card went when its spell left
   * before this screen saw it on the stack: its owner's graveyard or exile
   * tile (Leave's `gone`). It glides there, solid; it never fades.
   */
  gone?: Box | null;
  /**
   * It was held aside (its step) when its spell
   * left the stack: it sets off at once from where it is, not its place.
   */
  fromOffset?: Offset | null;
  card: SnapshotCard;
  geometry: Geometry;
  /** Where it sets off from: the CastingCard's own castingStackBox. */
  box: Box;
  to: Box | null;
  /**
   * The other player's spell, cancelled: at once, the
   * Glide back where it came from (their hand's new back, which makes
   * the same Glide fading in as this fades out; a card of theirs you were
   * shown; a pile), ending at `opacity`. Face up if it rose face up.
   */
  back?: (TheirGlide & { opacity: number; turn?: boolean }) | null;
  artUrl: (art: string) => string;
  onDone: () => void;
  hidden?: boolean;
}) {
  // Where it goes is read when it sets off, not when it is drawn.
  const toRef = useRef(to);
  toRef.current = to;
  const goneRef = useRef(gone);
  goneRef.current = gone;
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (back) {
      // Reduce motion: no glide, it is simply back.
      if (!el || typeof el.animate !== "function" || reducedMotion()) {
        onDone();
        return undefined;
      }
      const going = el.animate(
        lateFade(
          glideFramesAs(box, box, back.box, geometry.cardW, geometry.cardH, back.origin),
          1,
          back.opacity,
        ),
        { duration: MOVE_MS, easing: "linear", fill: "forwards" },
      );
      // Into their fan: the back turns round as it goes, losing its glow,
      // so it lands looking exactly like the fan's backs (drawn upside down:
      // they face him), and that back takes over in one frame.
      const face = back.turn ? el.querySelector<HTMLElement>(".gs-cast-back") : null;
      const turning = face?.animate(
        [
          { transform: "rotate(0deg)" },
          { transform: "rotate(180deg)", boxShadow: "0 0 0 0 transparent" },
        ],
        { duration: MOVE_MS, easing: MOVE_EASING, fill: "forwards" },
      );
      going.onfinish = onDone;
      return () => {
        going.cancel();
        turning?.cancel();
      };
    }
    // Reduced motion: it is simply back (the one card left to
    // this drawing is the other player's back going home).
    if (!el || (!to && !gone) || typeof el.animate !== "function" || reducedMotion()) {
      onDone();
      return;
    }
    let animation: Animation | null = null;
    const wait = fromOffset ? 0 : DECIDE_MS;
    const ox = fromOffset?.dx ?? 0;
    const oy = fromOffset?.dy ?? 0;
    const timer = window.setTimeout(() => {
      // With nowhere to go to, it is gone at once.
      const there = toRef.current ?? goneRef.current;
      if (!there) {
        onDone();
        return;
      }
      const dx = there.x + there.w / 2 - (box.x + box.w / 2);
      const dy = there.y + there.h / 2 - (box.y + box.h / 2);
      const start = { transform: `translate(${ox}px, ${oy}px) scale(1) rotate(0deg)`, opacity: 1 };
      const end = {
        transform: `translate(${dx}px, ${dy}px) scale(${there.h / box.h}) rotate(${there.rotation}deg)`,
        opacity: FLIGHT_END_OPACITY,
      };
      // A short settle, straight in as it shrinks (no arc over the table).
      animation = el.animate([start, end], {
        duration: FLY_MS,
        easing: EASE.castBack,
        fill: "forwards",
      });
      // The row can shift while it flies (a tapped card splits from its
      // pile): a short glide to where its place is now, then done.
      animation.onfinish = () => {
        const now = toRef.current ?? goneRef.current;
        if (
          !now ||
          !animation ||
          (Math.abs(now.x - there.x) < 3 && Math.abs(now.y - there.y) < 3)
        ) {
          onDone();
          return;
        }
        animation.commitStyles();
        animation.cancel();
        const nx = now.x + now.w / 2 - (box.x + box.w / 2);
        const ny = now.y + now.h / 2 - (box.y + box.h / 2);
        animation = el.animate(
          [
            { transform: el.style.transform, opacity: Number(el.style.opacity || 1) },
            {
              transform: `translate(${nx}px, ${ny}px) scale(${now.h / box.h}) rotate(${now.rotation}deg)`,
              opacity: FLIGHT_END_OPACITY,
            },
          ],
          { duration: SETTLE_MS, easing: "ease-out", fill: "forwards" },
        );
        animation.onfinish = onDone;
      };
    }, wait);
    return () => {
      window.clearTimeout(timer);
      animation?.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once
  }, []);
  return (
    <div
      ref={ref}
      className={`gs-cast gs-cast-${edge}${look ? ` ${look}` : ""} gs-cast-leaving`}
      data-card={card.id}
      data-going={back ? "back" : undefined}
      data-from-aside={fromOffset ? "true" : undefined}
      style={{
        left: box.x,
        top: box.y,
        width: box.w,
        height: box.h,
        ...(fromOffset ? { transform: `translate(${fromOffset.dx}px, ${fromOffset.dy}px)` } : {}),
        ["--gs-cast-colour" as string]: emberColour(card.manaCost),
      }}
    >
      {hidden ? <Back /> : <Face card={card} artUrl={artUrl} />}
    </div>
  );
}
