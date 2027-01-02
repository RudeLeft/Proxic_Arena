// The marks of a fight and of a card's fate, drawn.

import { memo, useLayoutEffect, useRef } from "react";
import cardBack from "../../assets/card-back.webp";
import { type Fate } from "./motion";
import { LEVEL } from "../look/layers";
import { REGEN_SHIELD, SEAL, STOPWATCH, TWIN } from "../card/CardBadges";
import { CRACK, CRACK_CARD, type FightMark, type ReturnMark } from "./ghosts";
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
      ) : mark.drawn ? (
        mark.drawn
      ) : (
        mark.text
      )}
    </div>
  );
}

export const FightMarkView = memo(FightMarkDrawn, (a, b) => a.mark === b.mark);

/** The card back that turns down over a returning card's face. */
export function ReturnBack() {
  return <img className="bf-return-back" src={cardBack} alt="" draggable={false} />;
}

/**
 * One back of a riffling library, or the spark
 * a token grows out of. Its animation is on the board's clock (a click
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
    // The flare a token grows out of, with its rays.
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
 * Shatter's red flash and cracks, drawn on the card; its
 * shake, darkening and tilt are the ghost's own animation (fateFrames).
 * A creature's light as it comes alive is the ghost's filter; its rising motes are Motes.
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
 * The gold copy mark: a gold-rimmed square ("something
 * the card is", two overlapping cards in it. On a copied spell's stack card.
 * The owner's choice: on a whole card it sits up on the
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
 * The gold-rimmed square on a spell's stack card:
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

/** The pale light rising off an exiled card: fixed places, so a test can count them. */
const MOTES = Array.from({ length: 14 }, (_, i) => ({
  x: 8 + ((i * 37) % 84),
  y: 20 + ((i * 53) % 70),
  rise: 40 + ((i * 29) % 45),
  late: (i * 47) % 160,
}));
export function Motes({ kind }: { kind?: "gold" }) {
  return (
    <span className="bf-motes">
      {MOTES.map((m, i) => (
        <span
          key={i}
          // A copy ends in gold motes.
          className={kind ? `bf-mote bf-mote-${kind}` : "bf-mote"}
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
