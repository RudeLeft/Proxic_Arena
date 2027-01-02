// A card destroyed by magic, drawn: the canvas over it, and the corners that let go.

import { useLayoutEffect, useRef } from "react";
import { CORNER_OUT, CornerPiece, CORNERS } from "../casting/Corners";
import { LEVEL } from "../look/layers";
import { EASE } from "../look/lookValues";
import { reducedMotion } from "./reducedMotion";
import { FALL_MS, LET_GO_MS, lengthOf, type SpellFire, spellFirePainter } from "./spellFire";

/** A screen sharper than this draws the fire at this sharpness: it is all glow. */
const SHARPEST = 1.5;

/**
 * One burning card. Its clock is an animation that shows nothing, on the
 * board's clock: a click hurries it, and it is gone when that ends.
 */
export function SpellFireView({
  fire,
  width,
  height,
  done,
}: {
  fire: SpellFire;
  width: number;
  height: number;
  done: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const corners = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas || typeof canvas.animate !== "function" || reducedMotion()) {
      done();
      return;
    }
    const duration = lengthOf(fire.kind);
    const clock = canvas.animate([{ opacity: 1 }, { opacity: 1 }], {
      duration,
      delay: fire.delay,
      fill: "both",
    });
    clock.onfinish = done;
    const falling = [...(corners.current?.children ?? [])].map((corner, i) => {
      const [across, down] = CORNERS[i % 4]!;
      const open = `translate(${-across * 6}px, ${-down * 6}px)`;
      const fall = `translate(${-across * 24}px, ${90 + (i % 4) * 22}px) rotate(${i % 2 ? 70 : -60}deg)`;
      const whole = LET_GO_MS + FALL_MS;
      return corner.animate(
        [
          { transform: "none", filter: "grayscale(0)", opacity: 1, easing: EASE.decelerate },
          { offset: LET_GO_MS / whole, transform: open, opacity: 1, easing: EASE.cubicIn },
          { transform: fall, filter: "grayscale(1)", opacity: 0 },
        ],
        { duration: whole, delay: fire.delay, fill: "both" },
      );
    });
    const ink = canvas.getContext("2d");
    const sharp = Math.min(window.devicePixelRatio || 1, SHARPEST);
    canvas.width = Math.round(width * sharp);
    canvas.height = Math.round(height * sharp);
    const paint = ink && spellFirePainter(fire);
    let frame = 0;
    const draw = () => {
      if (!ink || !paint) return;
      frame = requestAnimationFrame(draw);
      const ms = Number(clock.currentTime ?? 0) - fire.delay;
      if (ms < 0) return;
      ink.setTransform(1, 0, 0, 1, 0, 0);
      ink.clearRect(0, 0, canvas.width, canvas.height);
      ink.setTransform(sharp, 0, 0, sharp, 0, 0);
      paint(ink, ms);
    };
    draw();
    return () => {
      cancelAnimationFrame(frame);
      clock.onfinish = null;
      clock.cancel();
      for (const run of falling) run.cancel();
    };
    // Runs once: it plays what it was given when it appeared.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div
      className="bf-fire"
      data-fire={fire.kind}
      data-fire-of={fire.of}
      style={{ zIndex: LEVEL.spellFire }}
    >
      <div ref={corners}>
        {fire.aims.flatMap((aim, n) =>
          CORNERS.map(([across, down]) => {
            const size = aim.h * 0.155;
            const out = aim.h * CORNER_OUT;
            return (
              <svg
                key={`${n}:${across}:${down}`}
                viewBox="0 0 30 30"
                style={{
                  left: aim.x + across * -(aim.w / 2 + out) - (across > 0 ? 0 : size),
                  top: aim.y + down * -(aim.h / 2 + out) - (down > 0 ? 0 : size),
                  width: size,
                  height: size,
                }}
              >
                <g
                  transform={`translate(${across > 0 ? 0 : 30} ${down > 0 ? 0 : 30}) scale(${across} ${down})`}
                >
                  <CornerPiece theirs={fire.theirs} />
                </g>
              </svg>
            );
          }),
        )}
      </div>
      <canvas ref={ref} style={{ width, height }} />
    </div>
  );
}
