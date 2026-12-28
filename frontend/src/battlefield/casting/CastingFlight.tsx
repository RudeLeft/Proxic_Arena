// A cast card's flight to its place on the stack.

import { useLayoutEffect, useRef } from "react";
import type { SnapshotCard } from "../../match/board";
import type { Box, Geometry } from "../board/layoutTypes";
import { glideFramesAs, lateFade, MOVE_EASING, MOVE_MS } from "../motion/motion";
import type { Offset } from "./stepAside";
import { EASE, O, T } from "../look/lookValues";
import { reducedMotion } from "../motion/reducedMotion";
import {
  DECIDE_MS,
  type Edge,
  FLIGHT_END_OPACITY,
  FLIP_MS,
  FLY_MS,
  HOLD_MS,
  SETTLE_MS,
  type TheirGlide,
} from "./castingTimes";
import { emberColour } from "./costPips";
import { Back, Face } from "./castFaces";

/**
 * The card leaving its place (spec 0110: the stack's next slot, big): to
 * where it landed (paid: a short settle into its stack slot) or back to the
 * hand (cancelled). Drawn once, then gone; the real card is already in
 * its place underneath.
 *
 * Spec 0044: the opponent's card was face down. Committed (`reveal`), it
 * turns over with a flash and is held a moment before it flies; cancelled
 * (`hidden`), it goes back still face down.
 *
 * Owner 2026-11-01 (item 2): when nobody can answer it (the opponent is
 * tapped out), the game resolves the spell a few hundredths of a second
 * after it is cast. The card waits DECIDE_MS before it sets off, long
 * enough for that news to arrive: a permanent already on the battlefield
 * (`landing`) is flown straight onto its place there, landing at full size
 * and opacity (the board shows the real card only once it has); otherwise
 * it goes to the stack as before. One flight, to the right place, instead
 * of a flight to an empty stack while the creature slides out of it.
 */
export function CastingFlight({
  card,
  geometry,
  box,
  to,
  artUrl,
  onDone,
  reveal = false,
  hidden = false,
  landing = false,
  back = null,
  fromOffset = null,
  x,
  gone = null,
  edge = "mine",
}: {
  /** Spec 0266 item 6 -- whose stack edge it wears (CastingCard's `edge`). */
  edge?: Edge;
  /**
   * Spec 0216 (Decision 91 Q1 F6) -- where its card went when its spell left
   * before this screen saw it on the stack: its owner's graveyard or exile
   * tile (Leave's `gone`). It glides there, solid; it never fades.
   */
  gone?: Box | null;
  /**
   * Spec 0100, item 1 (round 2 Q1 B) -- the X its caster paid: a gold X
   * medallion pops on the card's top-right corner and flies with it onto
   * the stack card's corner (where the stack card keeps it).
   */
  x?: number | undefined;
  /**
   * Spec 0091 Amendment 1 -- it was held aside (its step) when its spell
   * left the stack: it sets off at once from where it is, not its place.
   */
  fromOffset?: Offset | null;
  card: SnapshotCard;
  geometry: Geometry;
  /** Spec 0110 -- where it sets off from: the CastingCard's own castingStackBox. */
  box: Box;
  to: Box | null;
  /**
   * Spec 0072, item 3 -- the other player's spell, cancelled: at once, the
   * A-00 Glide back where it came from (their hand's new back, which makes
   * the same Glide fading in as this fades out; a card of theirs you were
   * shown; a pile), ending at `opacity`. Face up if it rose face up.
   */
  back?: (TheirGlide & { opacity: number; turn?: boolean }) | null;
  artUrl: (art: string) => string;
  onDone: () => void;
  reveal?: boolean;
  hidden?: boolean;
  /** `to` is the card's place on the battlefield: land there, solid. */
  landing?: boolean;
}) {
  // Spec 0110 -- it sets off from the stack's next slot, where it always is
  // (the other player's turns over and is held there first).
  // Where it goes is read when it sets off, not when it is drawn.
  const toRef = useRef(to);
  toRef.current = to;
  const goneRef = useRef(gone);
  goneRef.current = gone;
  const landingRef = useRef(landing);
  landingRef.current = landing;
  const ref = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const faceRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (back) {
      // Reduce motion: no glide, it is simply back (spec 0072, item 4).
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
    // Spec 0238 -- reduced motion: it is simply back (the one card left to
    // this drawing is the other player's back going home).
    if (!el || (!to && !reveal && !gone) || typeof el.animate !== "function" || reducedMotion()) {
      onDone();
      return;
    }
    let animation: Animation | null = null;
    const turns: Animation[] = [];
    if (reveal && backRef.current && faceRef.current && flashRef.current) {
      const half = FLIP_MS / 2;
      turns.push(
        backRef.current.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], {
          duration: half,
          easing: "ease-in",
          fill: "forwards",
        }),
        faceRef.current.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], {
          duration: half,
          delay: half,
          easing: "ease-out",
          fill: "both",
        }),
        flashRef.current.animate([{ opacity: 0 }, { opacity: O[85] }, { opacity: 0 }], {
          duration: FLIP_MS,
          delay: half - T[60],
          easing: "ease-out",
          fill: "both",
        }),
      );
    }
    const wait = reveal ? FLIP_MS + HOLD_MS : fromOffset ? 0 : DECIDE_MS;
    const ox = fromOffset?.dx ?? 0;
    const oy = fromOffset?.dy ?? 0;
    const timer = window.setTimeout(() => {
      // Already resolved before this viewer saw it on the stack (and not on
      // the battlefield): spec 0216 (Decision 91 Q1 F6) -- shown face up all
      // the same, then it glides, solid, onto its owner's graveyard (or
      // exile) tile; with none to go to, it is gone at once (it used to fade
      // where it stood).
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
        // Spec 0174 (Gate 7a E0 0.1, Decision 47 E1) -- it lands at full
        // strength, wherever it lands: the stack card is drawn solid under
        // it before it goes (GameScreen `landed`), so nothing is blank
        // between. It used to dim to 0.35 and the stack card faded in from 0
        // after it had gone: 1-3 empty frames in every hand-off filmed.
        opacity: FLIGHT_END_OPACITY,
      };
      animation = el.animate(
        landingRef.current && toRef.current
          ? [
              start,
              {
                transform: `translate(${(ox + dx) * 0.5}px, ${(oy + dy) * 0.5 - 60}px) scale(0.75) rotate(5deg)`,
                opacity: 1,
                offset: 0.5,
              },
              end,
            ]
          : // Spec 0110 -- into its stack slot it is already beside: a short
            // settle, straight in as it shrinks (no arc over the table).
            [start, end],
        { duration: FLY_MS, easing: EASE.castBack, fill: "forwards" },
      );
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
      turns.forEach((turn) => turn.cancel());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once
  }, []);
  return (
    <div
      ref={ref}
      className={`gs-cast gs-cast-${edge} gs-cast-leaving`}
      data-card={card.id}
      data-landing={landing ? "true" : undefined}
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
      {reveal ? (
        <>
          <div ref={faceRef} className="gs-cast-turn" style={{ transform: "scaleX(0)" }}>
            <Face card={card} artUrl={artUrl} />
          </div>
          <div ref={backRef} className="gs-cast-turn">
            <Back />
          </div>
          <span ref={flashRef} className="gs-cast-flash" />
        </>
      ) : hidden ? (
        <Back />
      ) : (
        <Face card={card} artUrl={artUrl} />
      )}
      {x !== undefined && !back && !hidden && (
        <span className="gs-cast-xmed" data-x={x}>
          X={x}
        </span>
      )}
    </div>
  );
}
