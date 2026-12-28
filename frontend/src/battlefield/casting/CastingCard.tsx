// The spell being cast, in the middle of the table — spec 0042 (owner
// 2026-10-30, look C · Embers).
//
// Clicked in hand, a card used to vanish until it was paid for: a player
// who forgot its cost had to cancel and look again. Now it floats out of
// the hand to the middle, large, swaying, sparks in its own colour
// drifting up around it, its cost under it lighting up as it is paid; the
// questions about it sit beside it. Paid, it flies to where it lands (the
// stack, or the battlefield); cancelled, back to the hand. Both players
// see it: casting is public from its first step (CR 601.2a), and the
// snapshot names only what this viewer may know.
//
// Spec 0044 (owner 2026-10-31) -- the opponent sees its back while it is
// paid for (spec 0097: no caption under it); committed, it flips to the face,
// holds, and flies to the stack.
//
// Spec 0068 (owner 2026-11-09, A · Stay centred, see-through) -- it never
// moves: the middle of the SCREEN, full size, for every spell and every
// question. It no longer slides aside (owner 2026-11-01, item 4), docks
// beside the stack (spec 0044) or keeps its last spot (spec 0057, item 1).
// Instead, when the pointer (or the keyboard's focus) is on something to
// click for the question that the card covers, the card fades almost
// away; clicks always went through it (pointer-events: none).
//
// Spec 0110 (owner 2026-11-20, A · at its stack place through targeting and
// paying) -- the place is no longer the middle: it is the stack's next slot
// at the same big size (stepAside.ts castingStackBox), for every question of
// the cast and for both seats ("Yes, same spot"), so the middle of the table
// is never covered. Paid, it settles into its slot (a short move); the other
// player's back rises there, flips there and is held there.
//
// Spec 0179 (Phase 12 Standard 5 step 2, Decisions 46 E2 B, 47 E1 A+ and 46
// E6 C) -- one card, one journey: once paid (or cancelled), THIS card calms
// (its sway eases straight, its sparks die down, its cost folds in) and
// glides at full strength onto its place ([leave]); no second drawing takes
// over. The other player's back turns face up on this same card, where it
// waits, then glides the same way. CastingFlight is left for a hidden card
// going home (a cancelled cast seen as a back).

import { useLayoutEffect, useRef, useState } from "react";
import type { SnapshotCard } from "../../match/board";
import type { Box, Geometry } from "../board/layoutTypes";
import { symbolUrl } from "../card/ManaCost";
import { assignBalls, litShadow, type PaidStep, type PayPip } from "./manaBalls";
import { glideFramesAs, MOVE_MS } from "../motion/motion";
import { type AsideRun, castingStackBox, runFrames, runMs } from "./stepAside";
import { EASE, O, SPACE, T } from "../look/lookValues";
import { reducedMotion } from "../motion/reducedMotion";
import {
  CALM_MS,
  type Edge,
  FLIGHT_END_OPACITY,
  FLIP_MS,
  FLY_MS,
  HOLD_MS,
  JOURNEY_EASING,
  type Leave,
  SETTLE_MS,
  type TheirGlide,
} from "./castingTimes";
import { useSeeThrough } from "./seeThrough";
import { costPips, emberColour, Embers } from "./costPips";
import { Back, Face } from "./castFaces";

// Spec 0110 -- where the card waits: the stack's next slot (stepAside.ts,
// so the board can tell what it covers, spec 0091).
export { castingStackBox };

export function CastingCard({
  card,
  geometry,
  box,
  from,
  owing,
  cost = null,
  paid = null,
  artUrl,
  hiddenBy = null,
  asking = null,
  theirs = null,
  onRisen,
  aside = null,
  onAsideDone,
  going = false,
  leave = null,
  edge = "mine",
}: {
  /**
   * Spec 0266 item 6 (Decision 134 Q6 A) -- whose stack edge it wears from its
   * first frame: yours gold, theirs red, the edge it keeps on the stack.
   */
  edge?: Edge;
  /**
   * Spec 0179 -- cast or cancelled, its journey not begun yet (the frame
   * before it is told where to go): drawn exactly as it last was.
   */
  going?: boolean;
  /** Spec 0179 -- its journey: this card, calming, glides to its place. */
  leave?: Leave | null;
  /**
   * Spec 0091 -- a step aside while a card under it is spent or tapped to
   * pay (stepAside.ts): played once per run, on the page's clock.
   */
  aside?: AsideRun | null;
  /** Spec 0091 -- the step's animation is over (back at its place), or was hurried there. */
  onAsideDone?: ((key: string) => void) | undefined;
  /**
   * Spec 0081 -- told when the rise has landed at its place (spec 0110: the
   * stack's next slot), or at once when there is none: a free spell is cast
   * then, and (spec 0249) a question about the card is shown.
   */
  onRisen?: (() => void) | undefined;
  card: SnapshotCard;
  geometry: Geometry;
  /** Spec 0110 -- where it waits: castingStackBox (the stack's next slot, big). */
  box: Box;
  /** Where it rose from (the card clicked in hand), when known. */
  from: Box | null;
  /**
   * Spec 0072 -- the other player's spell (a spectator's: either player's):
   * where it rose from -- the middle back of their fan, a card of theirs you
   * were shown, or a pile -- making the A-00 Glide to its place (spec 0110: the stack's next slot).
   */
  theirs?: TheirGlide | null;
  /** Forge's "still owing", while it is being paid for (spec 0058: the last one, kept). */
  owing: string[] | null;
  /** Spec 0058, item 7 -- the cost being paid, as symbols; the printed cost when not known yet. */
  cost?: readonly string[] | null;
  /**
   * Spec 0062 -- each mana the game says paid this cost, in order: its pip
   * lights in its colour, and its ball (manaBalls) flies to it. Replaces
   * spec 0058's one spark from the land just tapped.
   */
  paid?: readonly PaidStep[] | null;
  artUrl: (art: string) => string;
  /** Spec 0044: the opponent's spell, still being paid for -- its back, and their name. */
  hiddenBy?: string | null;
  /** Spec 0068 -- the question being asked (its id): see-through is read again for each. */
  asking?: number | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Spec 0179 -- on its way (going, or its journey begun), it is drawn as it
  // last was while cast: its back or face, its cost pips as last lit. The
  // board no longer has it being cast, so what it says now is not used.
  const held = going || leave !== null;
  const lastHiddenBy = useRef(hiddenBy);
  if (!held) lastHiddenBy.current = hiddenBy;
  const hiddenName = held ? lastHiddenBy.current : hiddenBy;
  const hidden = hiddenName !== null;
  // Spec 0068, item 2 -- your own card fades off what you point at under
  // it; the other player's never needs to (nothing of yours waits on it).
  const see = useSeeThrough(ref, !hidden && !theirs && !held, asking);
  const [gliding] = useState(() => !!theirs && !reducedMotion());
  const colour = emberColour(hidden ? null : card.manaCost);
  // Rise out of the hand once, when it first appears.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof el.animate !== "function") {
      onRisen?.();
      return;
    }
    // Landed, or hurried there (not when it was cancelled on the way).
    const tell = (rise: Animation) => {
      const landed = () => !leaveRef.current && onRisen?.();
      const done = rise.finished as Promise<Animation> | undefined;
      if (done !== undefined) void done.then(landed, landed);
      else rise.onfinish = landed;
    };
    if (theirs) {
      // Spec 0072, item 1 -- the Glide, 450 ms on its arc, no fade (adds
      // no time; a click hurries it, as every Glide on the board). The
      // words come once it is nearly there (the canvas).
      if (!gliding) {
        onRisen?.();
        return;
      }
      tell(
        el.animate(
          glideFramesAs(box, theirs.box, box, geometry.cardW, geometry.cardH, theirs.origin),
          { duration: MOVE_MS, easing: "linear" },
        ),
      );
      return;
    }
    // Spec 0238 -- reduced motion: it is simply there, in its place.
    if (!from || reducedMotion()) {
      onRisen?.();
      return;
    }
    const dx = from.x + from.w / 2 - (box.x + box.w / 2);
    const dy = from.y + from.h / 2 - (box.y + box.h / 2);
    // Spec 0216 (Decision 91 Q1 F3, F4) -- out of the hand, or out of its
    // graveyard or exile tile (ownPileRise), solid the whole way (it started
    // at 0.6 and went solid on the way).
    tell(
      el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(${from.h / box.h})`, opacity: 1 },
          { transform: "translate(0, 0) scale(1)", opacity: 1 },
        ],
        { duration: FLY_MS, easing: EASE.cast },
      ),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it arrives
  }, [card.id]);
  // Spec 0091 -- the step aside: the card and the line under it slide
  // aside together, are held while what it uncovered plays, and glide back
  // (added to its rise, never replacing it). Reduce motion: no slide, the
  // card goes see-through for that moment instead. A Web Animation inside
  // the board, so a click hurries it (A-00).
  const doneRef = useRef(onAsideDone);
  doneRef.current = onAsideDone;
  const stepRef = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!aside || aside.done || !el || held) return undefined;
    const key = aside.key;
    if (typeof el.animate !== "function") {
      doneRef.current?.(key);
      return undefined;
    }
    const step = el.animate(runFrames(aside), {
      duration: runMs(aside),
      easing: "linear",
      ...(aside.still ? {} : { composite: "add" as CompositeOperation }),
    });
    stepRef.current = step;
    const elapsed = performance.now() - aside.start;
    if (elapsed > 0) step.currentTime = elapsed;
    el.dataset["stepAside"] = aside.still ? "see-through" : "aside";
    let over = false;
    const finish = () => {
      if (over) return;
      over = true;
      delete el.dataset["stepAside"];
      doneRef.current?.(key);
    };
    const finished = step.finished as Promise<Animation> | undefined;
    if (finished !== undefined) void finished.then(finish, () => undefined);
    else step.onfinish = finish;
    return () => {
      over = true;
      delete el.dataset["stepAside"];
      step.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per run
  }, [aside?.key]);
  // Spec 0062 -- the opponent's spell is a back: no pips (its cost is not
  // even sent); the balls fly to the back itself (data-ball-for).
  const pipsNow: PayPip[] =
    hidden || theirs ? [] : assignBalls(costPips(cost ?? card.manaCost, owing), paid ?? []);
  const lastPips = useRef(pipsNow);
  if (!held) lastPips.current = pipsNow;
  const pips = held ? lastPips.current : pipsNow;
  // Spec 0179 -- the journey, once per [leave] (one card, one journey).
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  const swayRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const faceRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const now = leaveRef.current;
    if (!now) return undefined;
    const done = () => (leaveRef.current ?? now).onDone();
    if (!el || typeof el.animate !== "function" || (!now.to && !now.reveal && !now.gone)) {
      done();
      return undefined;
    }
    // A step aside still under way is over: the journey starts where it is
    // (fromOffset), never back at its place first.
    stepRef.current?.cancel();
    // Spec 0238 -- reduced motion: no journey, the card is simply in its new
    // place; the other player's is face up at once, for as long as it is held.
    if (reducedMotion()) {
      if (!now.reveal || !faceRef.current || !backRef.current) {
        done();
        return undefined;
      }
      faceRef.current.style.transform = "none";
      backRef.current.style.visibility = "hidden";
      const held = window.setTimeout(done, HOLD_MS);
      return () => window.clearTimeout(held);
    }
    const moves: Animation[] = [];
    // It calms as it sets off (E1 A): the sway eases to straight from where
    // it is, the sparks die down, the cost folds into the card.
    const sway = swayRef.current;
    if (sway) {
      const from = getComputedStyle(sway).transform;
      sway.style.animation = "none";
      moves.push(
        sway.animate(
          [{ transform: from && from !== "none" ? from : "none" }, { transform: "none" }],
          {
            duration: CALM_MS,
            easing: "ease-out",
            fill: "forwards",
          },
        ),
      );
    }
    const embers = el.querySelector<HTMLElement>(".gs-cast-embers");
    if (embers)
      moves.push(
        embers.animate([{ opacity: 1 }, { opacity: 0 }], { duration: CALM_MS, fill: "forwards" }),
      );
    const costLine = el.querySelector<HTMLElement>(".gs-cast-cost");
    if (costLine)
      moves.push(
        costLine.animate(
          [
            { transform: "translateX(-50%)", opacity: 1 },
            { transform: `translateX(-50%) translateY(${SPACE.n40}px) scale(0.5)`, opacity: 0 },
          ],
          { duration: CALM_MS, easing: "ease-in", fill: "forwards" },
        ),
      );
    // Decision 46 E6 C -- the other player's back turns face up right here, on
    // this card, and is held a moment before it glides.
    if (now.reveal && backRef.current && faceRef.current && flashRef.current) {
      const half = FLIP_MS / 2;
      moves.push(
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
    const ox = now.fromOffset?.dx ?? 0;
    const oy = now.fromOffset?.dy ?? 0;
    let glide: Animation | null = null;
    const toward = (there: Box) => ({
      transform: `translate(${there.x + there.w / 2 - (box.x + box.w / 2)}px, ${there.y + there.h / 2 - (box.y + box.h / 2)}px) scale(${there.h / box.h}) rotate(${there.rotation}deg)`,
      // Gate 7a E0 0.1, E1 A -- at full strength the whole way.
      opacity: FLIGHT_END_OPACITY,
    });
    // Its place, or -- its spell already gone before this viewer saw it on
    // the stack (and not on the battlefield) -- the tile its card went to.
    const placeNow = () => {
      const latest = leaveRef.current ?? now;
      return latest.to ?? latest.gone ?? null;
    };
    const go = () => {
      const there = placeNow();
      // Spec 0216 (Decision 91 Q1 F5/F6) -- shown face up all the same, then
      // it glides, solid, onto its owner's graveyard (or exile) tile, as every
      // finished spell does; with no tile to go to it is gone at once. It used
      // to fade where it stood.
      if (!there) {
        done();
        return;
      }
      const latest = leaveRef.current ?? now;
      const landing = latest.to ? latest.landing : false;
      const start = { transform: `translate(${ox}px, ${oy}px) scale(1) rotate(0deg)`, opacity: 1 };
      const end = toward(there);
      const dx = there.x + there.w / 2 - (box.x + box.w / 2);
      const dy = there.y + there.h / 2 - (box.y + box.h / 2);
      glide = el.animate(
        landing
          ? [
              start,
              {
                transform: `translate(${(ox + dx) * 0.5}px, ${(oy + dy) * 0.5 - 60}px) scale(0.75) rotate(5deg)`,
                opacity: 1,
                offset: 0.5,
              },
              end,
            ]
          : [start, end],
        { duration: FLY_MS, easing: JOURNEY_EASING, fill: "forwards" },
      );
      // Its place moved while it travelled (the stack grew, a row shifted):
      // a short glide on to where it is now, then it has arrived.
      glide.onfinish = () => {
        const later = placeNow();
        if (
          !later ||
          !glide ||
          (Math.abs(later.x - there.x) < 3 && Math.abs(later.y - there.y) < 3)
        ) {
          done();
          return;
        }
        glide.commitStyles();
        glide.cancel();
        glide = el.animate(
          [
            { transform: el.style.transform, opacity: Number(el.style.opacity || 1) },
            toward(later),
          ],
          { duration: SETTLE_MS, easing: "ease-out", fill: "forwards" },
        );
        glide.onfinish = done;
      };
    };
    // Your own sets off at once (Decision 47: no wait); the other player's
    // turns over and is held first (spec 0044, kept).
    const wait = now.reveal ? FLIP_MS + HOLD_MS : 0;
    const timer = wait > 0 ? window.setTimeout(go, wait) : null;
    if (timer === null) go();
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      glide?.cancel();
      moves.forEach((m) => m.cancel());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per journey
  }, [leave?.key]);
  const turning = hidden && !!leave?.reveal;
  // Spec 0216 fix -- a card that rises from a place (the hand, or its
  // graveyard, exile or library tile) is moved by its Web Animation alone:
  // the CSS `gs-cast-in` animates transform too, and a CSS animation made in
  // the same frame overrides a script one, so it would hold the card at its
  // resting place for its first frames (CI: Panglacial Wurm first drawn 826
  // px from the Library tile). It stays for a card with nothing to rise from.
  // Decided once, as it arrives: `from` goes null later (the target picked,
  // paying), and taking the class off then would start gs-cast-in again --
  // the card dipped and shrank while being paid (CI, Victim of Night).
  const [rising] = useState(() => !theirs && !!from && !leave);
  return (
    <div
      ref={ref}
      className={`gs-cast gs-cast-${edge}${see ? " gs-cast-see" : ""}${gliding ? " gs-cast-glide" : ""}${rising ? " gs-cast-rise" : ""}${leave ? " gs-cast-leaving" : ""}`}
      data-from={theirs ? "theirs" : undefined}
      data-see-through={see ? "true" : undefined}
      data-object-id={card.id}
      data-ball-for={card.id}
      data-card={leave ? card.id : undefined}
      data-landing={leave?.landing ? "true" : undefined}
      data-from-aside={leave?.fromOffset ? "true" : undefined}
      data-journey={leave ? "leaving" : going ? "going" : undefined}
      style={{
        left: box.x,
        top: box.y,
        width: box.w,
        height: box.h,
        ...(leave?.fromOffset
          ? { transform: `translate(${leave.fromOffset.dx}px, ${leave.fromOffset.dy}px)` }
          : {}),
        ["--gs-cast-colour" as string]: colour,
      }}
    >
      <Embers colour={colour} />
      <div ref={swayRef} className="gs-cast-sway">
        {hidden ? (
          // Spec 0179 (E6 C) -- the back on a turning leaf, so the same back
          // turns over in place; the face behind it only once it is revealed.
          <>
            {turning && (
              <div ref={faceRef} className="gs-cast-turn" style={{ transform: "scaleX(0)" }}>
                <Face card={card} artUrl={artUrl} />
              </div>
            )}
            <div ref={backRef} className="gs-cast-turn">
              <Back />
            </div>
            {turning && <span ref={flashRef} className="gs-cast-flash" />}
          </>
        ) : (
          <Face card={card} artUrl={artUrl} />
        )}
      </div>
      {pips.length > 0 && (
        <div className="gs-cast-cost">
          {pips.map((pip, i) => {
            // Spec 0062 -- lit in the colour of the mana that paid it; its
            // ball finds it by `data-ball`.
            const lit = pip.paid && pip.colour ? { boxShadow: litShadow(pip.colour) } : undefined;
            const data = {
              "data-ball": pip.ball,
              "data-paid-by": pip.paid ? (pip.colour ?? "") : undefined,
            };
            // Spec 0058, item 6 -- a point of generic mana: a plain grey pip;
            // spec 0258 item 9 (Decision 125) -- once paid, the paying mana's
            // symbol, as an ability's (Board PayPips).
            const paidBy =
              pip.generic && pip.paid && pip.colour ? symbolUrl(pip.colour) : undefined;
            if (paidBy)
              return (
                <img
                  key={i}
                  className="gs-cast-pip gs-cast-pip-paid"
                  src={paidBy}
                  alt=""
                  style={lit}
                  {...data}
                />
              );
            if (pip.generic) {
              return (
                <span
                  key={i}
                  className={`gs-cast-pip gs-cast-pip-generic${pip.paid ? " gs-cast-pip-paid" : ""}`}
                  style={lit}
                  {...data}
                />
              );
            }
            const url = symbolUrl(pip.symbol);
            return url ? (
              <img
                key={i}
                className={`gs-cast-pip${pip.paid ? " gs-cast-pip-paid" : ""}`}
                src={url}
                alt=""
                style={lit}
                {...data}
              />
            ) : (
              <span
                key={i}
                className={`gs-cast-pip gs-cast-pip-text${pip.paid ? " gs-cast-pip-paid" : ""}`}
                style={lit}
                {...data}
              >
                {pip.symbol}
              </span>
            );
          })}
        </div>
      )}
      {/* Spec 0100, item 1 -- the X it was paid with rides it onto the stack card's corner. */}
      {leave && leave.x !== undefined && (
        <span className="gs-cast-xmed" data-x={leave.x}>
          X={leave.x}
        </span>
      )}
    </div>
  );
}
