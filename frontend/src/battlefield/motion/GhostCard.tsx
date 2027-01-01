// A card leaving the table.

import { reducedMotion } from "./reducedMotion";
import { useLayoutEffect, useRef } from "react";
import cardBack from "../../assets/card-back.webp";
import { SharpCard } from "../../cards/closeUp";
import { liftFrames } from "../casting/leaving";
import {
  fateFrames,
  FLIP_MS,
  flipFrames,
  glideFrames,
  MERGE_MS,
  mergeFrames,
  MOVE_MS,
  placement,
  PULL_ARC,
  PULL_MS,
  RETURN_MS,
  HOME_FADE_FROM,
  lateFade,
  returnBackFrames,
  returnFrames,
} from "./motion";
import { LEAVING_LIFT } from "../look/layers";
import { PEEL_MS, peelFrames, TOKEN_MS, tokenFrames, turnUp } from "../board/piles";
import { STRIKE_MS } from "./graves";
import { StackPlaque } from "../card/StackPlaque";
import { CardFace } from "../card/CardFace";
import { SLOT_CARD } from "./drawn";
import type { Ghost } from "./ghosts";
import { CopyMark, FateMarks, Motes, ReturnBack } from "./marksDrawn";

/** A card that has left, on its way to its zone: drawn, never clickable,
 * gone once it gets there. */
export function GhostCard({
  ghost,
  cardW,
  cardH,
  done,
}: {
  ghost: Ghost;
  cardW: number;
  cardH: number;
  done: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const from = placement(ghost.box, cardW, cardH, ghost.origin);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || typeof element.animate !== "function" || reducedMotion()) {
      done();
      return;
    }
    // The old face flips away where it is.
    if (ghost.flip) {
      const card = element.querySelector<HTMLElement>(SLOT_CARD);
      if (!card) {
        done();
        return;
      }
      const turn = card.animate(flipFrames(cardH * ghost.box.scale, "out"), {
        duration: FLIP_MS,
        easing: "linear",
        fill: "both",
      });
      turn.onfinish = done;
      return () => {
        turn.onfinish = null;
        turn.cancel();
      };
    }
    // Pulled into the merge, gone at the slam.
    if (ghost.merge) {
      const pulled = element.animate(
        mergeFrames(
          ghost.merge.part,
          ghost.box,
          ghost.to,
          cardW,
          cardH,
          ghost.origin,
          ghost.merge.colour,
          ghost.merge.start,
        ),
        { duration: MERGE_MS, easing: "linear", fill: "both" },
      );
      pulled.onfinish = done;
      return () => {
        pulled.onfinish = null;
        pulled.cancel();
      };
    }
    // Its whole movement, worked out already (graves.ts).
    if (ghost.own) {
      const run = element.animate(ghost.own.frames, {
        duration: ghost.own.duration,
        easing: "linear",
        delay: ghost.delay,
        fill: ghost.waits ? "forwards" : "both",
      });
      element.classList.add("bf-moving");
      run.onfinish = done;
      // And the card inside it turning (Clone's old face, flipping away).
      const card = ghost.inner ? element.querySelector<HTMLElement>(SLOT_CARD) : null;
      const turn =
        ghost.inner && card && typeof card.animate === "function"
          ? card.animate(ghost.inner.frames, {
              duration: ghost.inner.duration,
              delay: ghost.inner.delay,
              easing: "linear",
              fill: "both",
            })
          : null;
      return () => {
        run.onfinish = null;
        run.cancel();
        turn?.cancel();
      };
    }
    // Glide to where it went -- first showing it was
    // defeated or exiled, in the same animation.
    // Out of a pile, it peels off the top first.
    const fated = ghost.fate
      ? ghost.peel
        ? peelFrames(
            ghost.fate,
            ghost.box,
            ghost.to,
            cardW,
            cardH,
            ghost.origin,
            ghost.toOrigin,
            ghost.peel.dx,
            ghost.peel.dy,
          )
        : fateFrames(ghost.fate, ghost.box, ghost.to, cardW, cardH, ghost.origin, ghost.toOrigin)
      : null;
    // A token grows out of its source, then Glides to its pile;
    // a card out of the other player's hidden hand turns face up on the way.
    const made = ghost.token
      ? tokenFrames(ghost.box, ghost.to, cardW, cardH, ghost.toOrigin, ghost.spread)
      : null;
    const turned = ghost.turn
      ? turnUp(
          glideFrames(ghost.box, ghost.to, cardW, cardH, ghost.origin, ghost.toOrigin, null, null, {
            about: ghost.origin,
          }),
          ghost.turn,
        )
      : null;
    // Lift and glide, back to a hand or a library.
    const returned = ghost.returning
      ? returnFrames(
          ghost.box,
          ghost.to,
          cardW,
          cardH,
          ghost.origin,
          ghost.toOrigin,
          ghost.returning.seen,
        )
      : null;
    const glide = glideFrames(
      ghost.box,
      ghost.to,
      cardW,
      cardH,
      ghost.origin,
      ghost.toOrigin,
      { from: ghost.faint ? 0.2 : 1, to: ghost.fade && !ghost.lift ? 0.15 : 1 },
      null,
      // Pulled along its chain.
      { about: ghost.origin, ...(ghost.chained ? { arc: PULL_ARC } : {}) },
    );
    const animation = element.animate(
      fated?.frames ??
        returned ??
        made ??
        turned ??
        (ghost.home ? lateFade(glide, 1, 0, HOME_FADE_FROM) : glide),
      {
        duration:
          fated?.duration ??
          (returned ? RETURN_MS : made ? TOKEN_MS : ghost.chained ? PULL_MS : MOVE_MS),
        easing: "linear",
        delay: ghost.delay,
        // One waiting under its pile is unseen until it starts.
        fill: ghost.waits ? "forwards" : "both",
      },
    );
    element.classList.add("bf-moving");
    animation.onfinish = done;
    // Killed in a fight -- its moves in the fight, on its card, first.
    const card = ghost.fight ? element.querySelector<HTMLElement>(SLOT_CARD) : null;
    // The resolved spell lifting off the stack while its
    // spark runs, and settling as it lands (its card inside: transform only).
    const lifted =
      ghost.lift && typeof element.querySelector === "function"
        ? element.querySelector<HTMLElement>(SLOT_CARD)
        : null;
    const lifting =
      ghost.lift && lifted && typeof lifted.animate === "function"
        ? lifted.animate(liftFrames(ghost.lift, MOVE_MS, cardH), {
            duration: ghost.lift + MOVE_MS,
            delay: Math.max(0, ghost.delay - ghost.lift),
            easing: "linear",
            fill: "both",
          })
        : null;
    const fought =
      ghost.fight && card && typeof card.animate === "function"
        ? card.animate(ghost.fight.frames, {
            duration: ghost.fight.duration,
            delay: ghost.fight.delay,
            easing: "linear",
            id: "fight",
          })
        : null;
    // Turning face down on the way, a card back over its face.
    const back = ghost.returning?.back
      ? element.querySelector<HTMLElement>(".bf-return-back")
      : null;
    const turnedDown =
      back && typeof back.animate === "function"
        ? back.animate(returnBackFrames(), {
            duration: RETURN_MS,
            delay: ghost.delay,
            easing: "linear",
            fill: "both",
          })
        : null;
    // Unmounting (or StrictMode's rehearsal) stops it without finishing it.
    return () => {
      animation.onfinish = null;
      animation.cancel();
      fought?.cancel();
      turnedDown?.cancel();
      lifting?.cancel();
    };
    // Runs once: a ghost goes where it was sent when it appeared.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Unseen until the casting card flying onto its
  // spot has landed (made after its own movement, so it wins until then).
  useLayoutEffect(() => {
    const element = ref.current;
    if (!ghost.unseen || !element || typeof element.animate !== "function") return undefined;
    const unseen = element.animate([{ opacity: 0 }, { opacity: 0 }], {
      duration: ghost.unseen,
      id: "unseen-landing",
    });
    return () => unseen.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once
  }, []);
  return (
    <div
      ref={ref}
      className="bf-slot bf-ghost"
      data-ghost-of={ghost.id}
      data-fate={ghost.fate}
      data-chained={ghost.chained ? "true" : undefined}
      data-flip={ghost.flip ? "true" : undefined}
      data-merge={ghost.merge?.part}
      data-fought={ghost.fight ? "true" : undefined}
      data-return={ghost.returning?.zone}
      style={{
        width: cardW,
        height: cardH,
        ...from,
        zIndex: ghost.zIndex ?? ghost.box.z + LEAVING_LIFT,
        ...(ghost.waits ? { opacity: 0 } : {}),
        ...(ghost.stack ? { ["--stack-scale" as string]: String(ghost.box.scale) } : {}),
        ...(ghost.fate
          ? { ["--fx-delay" as string]: `${ghost.delay + (ghost.peel ? PEEL_MS : 0)}ms` }
          : {}),
        // A countered spell's ash rises as the beam strikes it;
        // an exiled card's light as it rises.
        ...(ghost.ash ? { ["--fx-delay" as string]: `${ghost.delay + STRIKE_MS}ms` } : {}),
        ...(ghost.motes ? { ["--fx-delay" as string]: `${ghost.delay}ms` } : {}),
        // A copy's gold motes as it ends; a fizzled spell's smoke.
        ...(ghost.gold || ghost.smoke
          ? { ["--fx-delay" as string]: `${ghost.delay + (ghost.fxAt ?? 0)}ms` }
          : {}),
      }}
      data-peel={ghost.peel ? "true" : undefined}
      data-token={ghost.token ? "true" : undefined}
      data-turn={ghost.turn}
      data-countered={ghost.ash ? "true" : undefined}
      data-copy-end={ghost.gold ? "true" : undefined}
      data-fizzled={ghost.smoke ? "true" : undefined}
      data-bundle={ghost.badge}
      data-bundled={ghost.bundled ? "true" : undefined}
    >
      {ghost.turn === "back" ? (
        // The other player's card back, as their fan draws it.
        <div className="bf-card bf-opp-hand">
          <img className="bf-opp-back" src={cardBack} alt="" draggable={false} />
        </div>
      ) : ghost.stack ? (
        // As it was on the stack.
        <div className={`bf-card bf-stack-card bf-look-artifact${ghost.stack.whose}`}>
          <SharpCard low={ghost.stack.low} high={ghost.stack.high} className="bf-stack-whole" />
          {ghost.returning?.back && <ReturnBack />}
          {ghost.mark && <CopyMark onPicture />}
        </div>
      ) : (
        <div className={`bf-card bf-look-${ghost.look}`}>
          {ghost.plaque ? (
            <StackPlaque name={ghost.name} text={ghost.text ?? ""} kind={ghost.type} />
          ) : (
            <CardFace {...ghost} />
          )}
          {ghost.mark && <CopyMark />}
          {ghost.fate && <FateMarks fate={ghost.fate} />}
          {ghost.returning?.back && <ReturnBack />}
          {ghost.badge !== undefined && <span className="bf-pile">×{ghost.badge}</span>}
        </div>
      )}
      {(ghost.fate === "exiled" || ghost.motes) && <Motes />}
      {ghost.ash && <Motes ash />}
      {ghost.gold && <Motes kind="gold" />}
      {ghost.smoke && <Motes kind="smoke" />}
    </div>
  );
}
