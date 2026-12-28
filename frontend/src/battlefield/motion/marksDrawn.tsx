// The marks of a fight and of a card's fate, drawn.

import { reducedMotion } from "./reducedMotion";
import { memo, useLayoutEffect, useRef } from "react";
import { COLOUR } from "../look/colours";
import { T } from "../look/lookValues";
import cardBack from "../../assets/card-back.webp";
import { type Fate, paced } from "./motion";
import { LEVEL } from "../look/layers";
import { STRIKE_FX_MS, strikeBeamFrames, strikePulseFrames, strikeRingFrames } from "./graves";
import { REGEN_SHIELD, SEAL, STOPWATCH, TWIN } from "../card/CardBadges";
import { FIZZLE_BEAM_OUT_AT, FIZZLE_REACH_MS, FIZZLE_RING_MS } from "../board/copies";
import {
  CRACK,
  CRACK_CARD,
  type FightMark,
  type Fizzle,
  type ReturnMark,
  type Strike,
} from "./ghosts";
import { POISON_DROP } from "./poison";
import { HexDome, UmbraShield } from "../card/Shields";

function FightMarkDrawn({ mark, done }: { mark: FightMark; done: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || typeof element.animate !== "function") {
      done();
      return;
    }
    const animation = element.animate(mark.frames, {
      duration: mark.duration,
      delay: mark.delay,
      easing: "linear",
      fill: "both",
    });
    animation.onfinish = done;
    return () => {
      animation.onfinish = null;
      animation.cancel();
    };
    // Runs once: a mark plays what it was given when it appeared.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div
      ref={ref}
      className={`bf-fight-${mark.kind}${mark.deathtouch ? " bf-fight-deathtouch" : ""}${mark.poison ? " bf-fight-poisoned" : ""}${mark.tone ? ` bf-fight-${mark.tone}` : ""}`}
      data-fight={mark.kind}
      data-of={mark.of}
      data-ghost-of={mark.ghostOf}
      data-impact={mark.impact}
      data-damage-number={mark.damageNumber}
      style={{ ...mark.style, opacity: 0 }}
    >
      {mark.kind === "crack" ? (
        mark.card ? (
          CRACK_CARD
        ) : (
          CRACK
        )
      ) : mark.kind === "dome" ? (
        <HexDome id={mark.key} />
      ) : mark.kind === "shieldbreak" ? (
        REGEN_SHIELD
      ) : mark.kind === "poison" ? (
        <>
          {POISON_DROP}
          <span>{mark.text}</span>
        </>
      ) : mark.kind === "umbrashield" ? (
        <UmbraShield id={mark.key} src={mark.src ?? null} />
      ) : mark.kind === "silvershield" ? (
        <UmbraShield id={mark.key} src={null} tone="silver" />
      ) : mark.kind === "regenshield" ? (
        REGEN_SHIELD
      ) : mark.kind === "umbratab" && mark.heldTab ? (
        <>
          <span className="bf-tag-glyph" />
          <span className="bf-tag-name">{mark.heldTab.name}</span>
        </>
      ) : mark.kind === "heldtab" && mark.heldTab ? (
        <>
          <span className={`bf-tag-pic${mark.heldTab.known ? "" : " bf-tag-pic-back"}`}>
            {mark.heldTab.src && <img src={mark.heldTab.src} alt="" />}
          </span>
          {mark.heldTab.known && <span className="bf-tag-name">{mark.heldTab.name}</span>}
        </>
      ) : (
        mark.text
      )}
    </div>
  );
}

export const FightMarkView = memo(FightMarkDrawn, (a, b) => a.mark === b.mark);

/**
 * Spec 0074 (F · Struck by the beam) -- the countering spell's gold beam
 * (spec 0069's, from its stud to the countered spell's ripple) flares, a
 * pulse runs down it, and the ripple bursts. Each part is an animation on
 * the board's clock (a click hurries it); gone when the beam has faded.
 */
export function StrikeView({
  strike,
  width,
  height,
  k,
  done,
}: {
  strike: Strike;
  width: number;
  height: number;
  k: number;
  done: () => void;
}) {
  const beam = useRef<SVGPathElement>(null);
  const pulse = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const b = beam.current;
    if (!b || typeof b.animate !== "function" || reducedMotion()) {
      done();
      return;
    }
    const timing = {
      duration: STRIKE_FX_MS,
      delay: strike.delay,
      easing: "linear",
      fill: "both" as const,
    };
    const runs = [
      b.animate(strikeBeamFrames(strike.w), timing),
      pulse.current?.animate(strikePulseFrames(strike.points), timing),
      ring.current?.animate(strikeRingFrames(strike.ring.r, k), timing),
    ];
    runs[0]!.onfinish = done;
    return () => {
      runs[0]!.onfinish = null;
      for (const run of runs) run?.cancel();
    };
    // Runs once: a strike plays what it was given when it appeared.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div
      className="bf-strike"
      data-strike={strike.of}
      data-tone={strike.tone}
      style={{ zIndex: LEVEL.strike }}
    >
      <svg width={width} height={height}>
        <path
          ref={beam}
          d={strike.d}
          fill="none"
          stroke={strike.tone === "theirs" ? COLOUR.theirs : COLOUR.gold}
          strokeWidth={strike.w}
          strokeLinecap="round"
          style={{ opacity: 0 }}
        />
      </svg>
      <div ref={pulse} className="bf-strike-pulse" style={{ opacity: 0 }} />
      <div
        ref={ring}
        className="bf-strike-ring"
        style={{
          left: strike.ring.at.x,
          top: strike.ring.at.y,
          width: strike.ring.r * 2,
          height: strike.ring.r * 2,
          opacity: 0,
        }}
      />
    </div>
  );
}

/**
 * Spec 0079 (Q4 A) -- the beam draws to the held spot (FIZZLE_REACH_MS) and
 * fades; a dashed ring there grows, turns and breaks up. On the board's
 * clock (a click hurries it); gone when it ends.
 */
export function FizzleView({
  fizzle,
  width,
  height,
  done,
}: {
  fizzle: Fizzle;
  width: number;
  height: number;
  done: () => void;
}) {
  const beam = useRef<SVGPathElement>(null);
  const glow = useRef<SVGPathElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  useLayoutEffect(() => {
    const b = beam.current;
    const r = ring.current;
    if (!b || !r || typeof b.animate !== "function" || reducedMotion()) {
      done();
      return;
    }
    const total = FIZZLE_BEAM_OUT_AT + paced(T[300]);
    const at = (ms: number) => ms / total;
    const draw: Keyframe[] = [
      { offset: 0, strokeDashoffset: 1, opacity: 1 },
      { offset: at(FIZZLE_REACH_MS), strokeDashoffset: 0, opacity: 1 },
      { offset: at(FIZZLE_BEAM_OUT_AT), strokeDashoffset: 0, opacity: 1 },
      { offset: 1, strokeDashoffset: 0, opacity: 0 },
    ];
    const opts = { duration: total, delay: fizzle.delay, easing: "linear", fill: "both" as const };
    const runs = [b.animate(draw, opts)];
    if (glow.current) runs.push(glow.current.animate(draw, opts));
    runs.push(
      r.animate(
        [
          { offset: 0, opacity: 1, transform: "scale(0.35)", strokeDashoffset: 0 },
          { offset: 1, opacity: 0, transform: "scale(1)", strokeDashoffset: -20 },
        ],
        {
          duration: FIZZLE_RING_MS,
          delay: fizzle.delay + FIZZLE_REACH_MS,
          easing: "linear",
          fill: "forwards",
        },
      ),
    );
    const finish = () => {
      if (runs.every((run) => run.playState === "finished")) done();
    };
    for (const run of runs) run.onfinish = finish;
    return () => {
      for (const run of runs) {
        run.onfinish = null;
        run.cancel();
      }
    };
    // Runs once: it plays what it was given when it appeared.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <svg
      className="bf-fizzle"
      data-fizzle-of={fizzle.of}
      width={width}
      height={height}
      style={{ zIndex: LEVEL.fizzle }}
    >
      <path
        ref={glow}
        d={fizzle.d}
        pathLength={1}
        className="bf-fizzle-glow"
        strokeWidth={fizzle.w * 2.6}
        style={{ opacity: 0 }}
      />
      <path
        ref={beam}
        d={fizzle.d}
        pathLength={1}
        className="bf-fizzle-beam"
        strokeWidth={fizzle.w}
        style={{ opacity: 0 }}
      />
      <circle
        ref={ring}
        className="bf-fizzle-ring"
        cx={fizzle.ring.x}
        cy={fizzle.ring.y}
        r={fizzle.ring.r}
        style={{ opacity: 0, transformOrigin: `${fizzle.ring.x}px ${fizzle.ring.y}px` }}
      />
    </svg>
  );
}

/** Phase 10 A-14 -- the card back that turns down over a returning card's face. */
export function ReturnBack() {
  return <img className="bf-return-back" src={cardBack} alt="" draggable={false} />;
}

/**
 * Phase 10 A-14 -- one back of a riffling library, or (spec 0073) the spark
 * a token grows out of (spec 0075 took the destination's word tag away). Its animation is on the board's clock (a click
 * hurries it); it is gone when its animation ends.
 */
export function ReturnMarkView({ mark, done }: { mark: ReturnMark; done: () => void }) {
  const ref = useRef<HTMLDivElement & HTMLImageElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || typeof element.animate !== "function") {
      done();
      return;
    }
    const animation = element.animate(mark.frames, {
      duration: mark.duration,
      delay: mark.delay,
      easing: "linear",
      // Unseen (its own opacity 0) until it starts: "both" held a riffle's
      // backs at rest on the library through the card's whole flight (seen
      // in the film of the Lab's Chaos Warp).
      fill: "forwards",
    });
    animation.onfinish = done;
    return () => {
      animation.onfinish = null;
      animation.cancel();
    };
    // Runs once: a mark plays what it was given when it appeared.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = { ...mark.style, opacity: 0, zIndex: LEVEL.returnMark };
  if (mark.kind === "spark")
    // Spec 0073 -- the flare a token grows out of, with its rays.
    return (
      <div ref={ref} className="bf-token-spark" data-spark={mark.of} style={style}>
        {Array.from({ length: 8 }, (_, i) => (
          <span
            key={i}
            className="bf-token-ray"
            style={{ transform: `rotate(${i * 45}deg) translateY(calc(var(--card-h) * -0.2))` }}
          />
        ))}
      </div>
    );
  return (
    <img
      ref={ref}
      className="bf-return-riffle"
      data-riffle={mark.of}
      src={cardBack}
      alt=""
      draggable={false}
      style={style}
    />
  );
}

/**
 * Phase 10 A-04 -- Shatter's red flash and cracks, drawn on the card; its
 * shake, darkening and tilt are the ghost's own animation (fateFrames).
 * A-05's light is the ghost's filter; its rising motes are Motes.
 */
export function FateMarks({ fate }: { fate: Fate }) {
  if (fate !== "defeated") return null;
  return (
    <>
      <span className="bf-fate-flash" />
      <svg className="bf-fate-cracks" viewBox="0 0 100 140" preserveAspectRatio="none">
        <path pathLength={1} d="M50 62 L31 31 L23 8" />
        <path pathLength={1} d="M50 62 L73 40 L92 31" />
        <path pathLength={1} d="M50 62 L42 96 L31 134" />
        <path pathLength={1} d="M50 62 L77 88 L83 124" />
        <path pathLength={1} d="M50 62 L12 73" />
      </svg>
    </>
  );
}

/**
 * Spec 0079 -- the gold copy mark: 0076's "gold-rimmed square = something
 * the card is", two overlapping cards in it. On a copied spell's stack card.
 * Spec 0265 item 6 (Decision 131 Q6, A-10): on a whole card it sits up on the
 * picture, never over the printed words; an art-crop card keeps it low.
 */
export function CopyMark({ onPicture = false }: { onPicture?: boolean }) {
  return (
    <span
      className={`bf-mark bf-mark-copy bf-copy-on-stack${onPicture ? " bf-copy-on-picture" : ""}`}
      data-copy-mark="true"
    >
      {TWIN}
    </span>
  );
}

/**
 * Spec 0083 (18 B) -- 0076's gold-rimmed square on a spell's stack card:
 * split second (a stopwatch) or can't be countered (a seal), low on the left
 * where a copy's mark goes (above it, on a copy). It pops in as the card
 * lands on the stack.
 */
export function SpellMark({ splitSecond, above }: { splitSecond: boolean; above: boolean }) {
  return (
    <span
      className={`bf-mark bf-spell-mark${above ? " bf-spell-mark-above" : ""}`}
      data-spell-mark={splitSecond ? "split-second" : "cant-be-countered"}
    >
      {splitSecond ? STOPWATCH : SEAL}
    </span>
  );
}

/** A-05 -- the pale light rising off an exiled card: fixed places, so a test can count them. */
const MOTES = Array.from({ length: 14 }, (_, i) => ({
  x: 8 + ((i * 37) % 84),
  y: 20 + ((i * 53) % 70),
  rise: 40 + ((i * 29) % 45),
  late: (i * 47) % 160,
}));
export function Motes({ ash = false, kind }: { ash?: boolean; kind?: "gold" | "smoke" }) {
  return (
    <span className="bf-motes">
      {MOTES.map((m, i) => (
        <span
          key={i}
          // Spec 0074 -- a countered spell crumbles to grey ash. Spec 0079 --
          // a copy ends in gold motes; a fizzled spell goes up in smoke.
          className={ash ? "bf-mote bf-mote-ash" : kind ? `bf-mote bf-mote-${kind}` : "bf-mote"}
          style={{
            left: `${m.x}%`,
            top: `${m.y}%`,
            ["--rise" as string]: `${m.rise}%`,
            ["--late" as string]: `${m.late}ms`,
          }}
        />
      ))}
    </span>
  );
}
