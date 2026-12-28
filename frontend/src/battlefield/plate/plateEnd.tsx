// How a game's end enters: the banner and each plate.

import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { useHurry } from "./playerMarks";
import {
  BANNER_AT,
  BANNER_MS,
  BREAK_AT,
  BREAK_MS,
  CRACK_IN_MS,
  DIM_MS,
  dimAt,
  type EndHow,
  type Ending,
  FLARE_AT,
  FLARE_MS,
  flareFrames,
  GLOW_MS,
  shardFrames,
} from "../motion/gameEnd";
import { COLOUR, tint } from "../look/colours";
import { DROP, EASE, SHADOW, T } from "../look/lookValues";

/** Spec 0089 (Q1 A) -- what one plate plays at the end of the game, or null. */
export interface PlateEnd {
  role: "lost" | "won";
  how: EndHow;
  /** When the end began (performance.now()), or -1: shown at once. */
  start: number;
}

export function plateEnd(
  end: { ending: Ending; start: number } | null,
  seat: number,
): PlateEnd | null {
  if (!end) return null;
  const role = end.ending.loser === seat ? "lost" : end.ending.winner === seat ? "won" : null;
  return role ? { role, how: end.ending.how, start: end.start } : null;
}

/**
 * Spec 0089 (Q1 A) -- the result banner fades in once the plates have
 * played the end (BANNER_AT after it began); not clickable until it is in.
 * A click hurries it with everything else (A-00). `start` -1: at once.
 */
export function EndEnter({ start, children }: { start: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [entering, setEntering] = useState(start >= 0);
  useHurry(ref, entering);
  useLayoutEffect(() => {
    const el = ref.current;
    if (start < 0 || !el || typeof el.animate !== "function") {
      setEntering(false);
      return undefined;
    }
    const wait = Math.max(0, BANNER_AT - (performance.now() - start));
    const animation = el.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: BANNER_MS,
      delay: wait,
      easing: EASE.cubicOut,
      fill: "backwards",
    });
    animation.onfinish = () => setEntering(false);
    animation.oncancel = () => setEntering(false);
    return () => {
      animation.onfinish = null;
      animation.oncancel = null;
    };
  }, [start]);
  return (
    <div
      ref={ref}
      className={`gs-over-enter${entering ? " gs-over-entering" : ""}`}
      data-entering={entering ? "true" : undefined}
    >
      {children}
    </div>
  );
}

/**
 * Spec 0089 (Q1 A) -- the plate's part in the end of the game, each a Web
 * Animation from the end's start (a click hurries it): the loser's shield
 * cracks apart and dims (poison: the Poison row glows, the shield only
 * dims; a concession: it dims, nothing breaks), the loser's plate dims; the
 * winner's plate flares along its top edge, glows gold, its shield glows.
 * The end states are classes, so they stay (and simply show with reduce
 * motion); each animation holds the plate as it was until it starts.
 */
export function usePlateEnd(
  end: PlateEnd | null,
  plate: { current: HTMLElement | null },
  shield: { current: HTMLElement | null },
  flare: { current: HTMLElement | null },
): void {
  useHurry(plate, end !== null && end.start >= 0);
  useLayoutEffect(() => {
    if (!end || end.start < 0) return;
    const el = plate.current;
    if (!el || typeof el.animate !== "function") return;
    const since = performance.now() - end.start;
    const at = (ms: number) => Math.max(0, ms - since);
    const life = shield.current;
    const play = (
      target: Element | null | undefined,
      frames: Keyframe[],
      delay: number,
      duration: number,
      easing = "linear",
    ) => target?.animate?.(frames, { duration, delay: at(delay), easing, fill: "backwards" });
    if (end.role === "lost") {
      const dim = dimAt(end.how);
      play(
        el,
        [{ filter: "brightness(1) saturate(1)" }, { filter: "brightness(0.58) saturate(0.35)" }],
        dim.plate,
        DIM_MS,
        EASE.cubicOut,
      );
      play(
        life?.querySelector(".gs-life-shield"),
        [{ filter: "grayscale(0) brightness(1)" }, { filter: "grayscale(0.85) brightness(0.55)" }],
        dim.shield,
        DIM_MS,
        EASE.cubicOut,
      );
      if (end.how === "life") {
        play(
          life?.querySelector(".gs-life-crack"),
          [{ opacity: 0 }, { opacity: 1 }],
          0,
          CRACK_IN_MS,
        );
        life
          ?.querySelectorAll(".gs-life-shard")
          .forEach((shard, i) => play(shard, shardFrames(i), BREAK_AT, BREAK_MS));
      }
      if (end.how === "poison")
        play(
          el.querySelector('[data-mark="poison"]'),
          [
            { filter: `drop-shadow(0 0 0 ${tint(COLOUR.green83, 0)})` },
            { filter: DROP.poisonClosed },
          ],
          BREAK_AT,
          T[400],
          EASE.cubicOut,
        );
      return;
    }
    // The winner: the light along the top edge, the plate's glow, the shield's.
    const width = el.offsetWidth || 216;
    play(flare.current, flareFrames(width), FLARE_AT, FLARE_MS);
    play(
      el,
      [
        {
          boxShadow: SHADOW.endPlate,
        },
        {
          boxShadow: SHADOW.seatWon,
        },
      ],
      FLARE_AT,
      GLOW_MS,
      EASE.cubicOut,
    );
    play(
      life?.querySelector(".gs-life-shield"),
      [{ filter: `drop-shadow(0 0 0 ${tint(COLOUR.gold87, 0)})` }, { filter: DROP.lifeShield2 }],
      FLARE_AT,
      GLOW_MS,
      EASE.cubicOut,
    );
    // Once per end: the plate plays it as it begins.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [end?.start, end?.role]);
}
