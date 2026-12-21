// Spec 0087 (owner 2026-11-13, A · glow and a fan beside the plate; canvas
// gaps-marks-1113 sections 6-9, Amendment 1) -- one card standing in a fan
// beside a plate: the card, its pile's corner sign (graveyard or exile, the
// canvas's), the mark it wears (foretold: an eye; plotted: a clock;
// Amendment 1's ability from a graveyard: a bolt) -- since spec 0227
// (Decision 98 S4 A, Canvas 41) on the mark tile with the bone rim, no longer
// spec 0087's gold-rimmed square -- and a suspended card's round time badge. It is drawn where pileFan.ts
// puts it; Board.tsx moves it (rising out of its tile, back into it, closing
// the gap) on the board's clock, so a click hurries it (A-00).

import { Breath } from "./Breath";
import { TargetPointer } from "./TargetPointer";
import type { CSSProperties, ReactNode } from "react";
import type { Box } from "./layout";
import { fanName, type FanCard, type FanMore, type FanZone } from "./pileFan";
import { noteAttrs } from "./ControlNote";
import { paced } from "./motion";
import { countWords } from "../words";
import { Hourglass } from "../Hourglass";
import { COLOUR } from "./colours";
import { FanMark, sigilH } from "./SigilParts";
import { O, T } from "./lookValues";

/** The canvas's corner signs: an exile star on blue, a tombstone on grey. */
const SIGN: Record<FanZone, ReactNode> = {
  exile: (
    <path
      d="M10 1.5 L12.2 7.8 L18.5 10 L12.2 12.2 L10 18.5 L7.8 12.2 L1.5 10 L7.8 7.8 Z"
      fill={COLOUR.blue96}
    />
  ),
  graveyard: <path d="M5 18 V8 A5 5 0 0 1 15 8 V18 Z" fill={COLOUR.grey94} />,
};

export function FanCardView({
  card,
  box,
  face,
  className,
  breathes = false,
  sight = null,
  label,
  data,
  handlers,
}: {
  /** Spec 0100, item 5 -- a spell or ability on the stack aims at it: the corners (whose). */
  sight?: "mine" | "theirs" | null;
  card: FanCard;
  box: Box;
  /** The card's face (Board's CardFace, as the hand draws it). */
  face: ReactNode;
  /** What the board's act() says of it (choosable, selected, unpayable...). */
  className: string;
  /** Spec 0090 (2) -- it breathes "you can pick this": its soft glow layer (Breath). */
  breathes?: boolean;
  label: string;
  data: Record<string, string | undefined>;
  handlers: {
    onClick?: (() => void) | undefined;
    onContextMenu?: ((event: { preventDefault: () => void }) => void) | undefined;
  };
}) {
  const square = card.square ?? (card.how === "ability" && card.known ? "ability" : null);
  const style: CSSProperties = {
    width: box.w,
    height: box.h,
    transform: `translate3d(${box.x}px, ${box.y}px, 0)`,
    zIndex: box.z,
    ["--card-h" as string]: `${box.h}px`,
  };
  return (
    <div
      className={`bf-fan-card bf-fan-${card.side}${card.how === "suspended" ? " bf-fan-suspended" : ""}`}
      style={style}
      data-fan-card={card.id}
      data-fan-side={card.side}
      data-fan-zone={card.zone}
      data-fan-how={card.how}
      // A trigger or ability of this card rises from it (Board's railBox).
      data-rise-from={card.id}
    >
      <button
        type="button"
        className={`bf-card bf-fan-face${className}${breathes ? " bf-breathes" : ""}`}
        aria-label={label}
        {...data}
        {...handlers}
        data-object-id={card.id}
        data-zone={`${card.side}:${card.zone}`}
        data-controller={card.side}
        data-face={card.faceDown ? "down" : "up"}
      >
        {face}
      </button>
      {breathes && <Breath />}
      {sight && <TargetPointer theirs={sight === "theirs"} />}
      <span
        className={`bf-fan-sign bf-fan-sign-${card.zone}`}
        data-sign={card.zone}
        aria-hidden="true"
      >
        <svg viewBox="0 0 20 20">{SIGN[card.zone]}</svg>
      </span>
      {square && <FanMark kind={square} h={sigilH(box.h)} />}
      {card.how === "suspended" && card.time !== null && (
        <span className="bf-fan-time" data-time={card.time} aria-hidden="true">
          <span className="bf-fan-time-g">
            {/* Spec 0157 -- hourglass B, "glass only". */}
            <Hourglass />
          </span>
          <span className="bf-fan-time-n">{card.time}</span>
        </span>
      )}
    </div>
  );
}

/**
 * Spec 0106 (Q4 B) -- the card in a fan's last place, past seven cards. A
 * click (or Enter: it is a button) opens the pile viewer on the pile of the
 * newest card it stands for -- the player's own for their fan, the other
 * player's for his, showing what the pile tile shows (ZoneViewer). Spec 0257
 * (Decision 124): a card back saying "Open pile", no count; its note, "Also
 * playable", names each card behind it as the viewer may know it.
 */
export function FanMoreView({
  more,
  onOpen,
}: {
  more: FanMore;
  onOpen?: ((more: FanMore) => void) | undefined;
}) {
  const { box } = more;
  const style: CSSProperties = {
    width: box.w,
    height: box.h,
    transform: `translate3d(${box.x}px, ${box.y}px, 0)`,
    zIndex: box.z,
    ["--card-h" as string]: `${box.h}px`,
  };
  return (
    <div
      className={`bf-fan-card bf-fan-${more.side} bf-fan-more-card`}
      style={style}
      data-fan-more={more.side}
      data-fan-count={more.count}
      data-fan-zone={more.zone}
    >
      <button
        type="button"
        className="bf-card bf-fan-face bf-fan-more"
        {...noteAttrs("Also playable", more.names.join(", "))}
        onClick={() => onOpen?.(more)}
      >
        <span className="bf-card-back" aria-hidden="true" />
        <b className="bf-fan-more-n">Open pile</b>
      </button>
    </div>
  );
}

/** The words a screen reader hears for a fan card (and pointing says). */
export function fanWords(card: FanCard, whose: string): string {
  const what = fanName(card);
  const where = card.zone === "graveyard" ? `${whose} graveyard` : `${whose} exile`;
  const how =
    card.how === "suspended"
      ? `suspended, with ${countWords(card.time ?? 0, "time counter")}`
      : card.how === "ability"
        ? card.mine
          ? "you may use its ability from there"
          : "its ability may be used from there"
        : card.mine
          ? "you may play it from there"
          : "may be played from there";
  const square =
    card.square === "foretold" ? ", foretold" : card.square === "plotted" ? ", plotted" : "";
  return `${what}, in ${where}${square}, ${how}`;
}

// --- the movements (the canvas's, on the board's clock) ------------------------

/** Rising out of its tile into the fan (the canvas: 0.45 s, from 0.6 of the tile's size). */
export const FAN_RISE_MS = paced(T[450]);
/** Back into its tile when it can no longer be used. */
export const FAN_SINK_MS = paced(T[400]);
/** The fan closing a gap (the canvas: 0.4 s, eased in and out). */
export const FAN_CLOSE_MS = paced(T[400]);
/** The glow's swell as it lands (the canvas: a bump over 0.5 s, 0.3 s in). */
export const FAN_GLOW_MS = paced(T[500]);
/** The time badge's pop and its rising −1 (the canvas: 0.3 s pop; the number rises 34 px). */
export const FAN_TICK_MS = paced(T[300]);
export const FAN_FLOAT_MS = T[1000]; // not paced: a wait (spec 0106)
/** Spec 0106 -- a new "+N" popping in after the fan (the canvas: 0.35 s, a slight overshoot). */
export const FAN_MORE_MS = paced(T[350]);
/** A tile's pulse as a card rises out of it. */
export const TILE_PULSE_MS = paced(T[500]);

/**
 * Spec 0099 (Q2b) -- a new fan card waiting to rise is not drawn at all: never
 * a faint copy on its tile while the card it is flies there. Played for the
 * wait, over the rise's held first frame.
 */
export const FAN_WAIT: Keyframe[] = [{ opacity: 0 }, { opacity: 0 }];

/** From a tile's centre, small and faint, to its place in the fan. */
export function riseFrames(
  from: { x: number; y: number },
  box: Box,
  tileScale: number,
): Keyframe[] {
  const dx = from.x - (box.x + box.w / 2);
  const dy = from.y - (box.y + box.h / 2);
  return [
    {
      transform: `translate3d(${box.x + dx}px, ${box.y + dy}px, 0) scale(${tileScale})`,
      opacity: O[30],
    },
    {
      transform: `translate3d(${box.x + dx * 0.4}px, ${box.y + dy * 0.4}px, 0) scale(${(tileScale + 1) / 2})`,
      opacity: 1,
      offset: 0.55,
    },
    { transform: `translate3d(${box.x}px, ${box.y}px, 0) scale(1)`, opacity: 1 },
  ];
}

/** From its place in the fan back into its tile, shrinking and fading there. */
export function sinkFrames(box: Box, to: { x: number; y: number }, tileScale: number): Keyframe[] {
  const dx = to.x - (box.x + box.w / 2);
  const dy = to.y - (box.y + box.h / 2);
  return [
    { transform: `translate3d(${box.x}px, ${box.y}px, 0) scale(1)`, opacity: 1 },
    {
      transform: `translate3d(${box.x + dx}px, ${box.y + dy}px, 0) scale(${tileScale})`,
      opacity: 0,
    },
  ];
}

/** Spec 0106 -- the "+N" growing in at its place (hidden until then: `fill: "backwards"`). */
export function morePopFrames(box: Box): Keyframe[] {
  return [
    { transform: `translate3d(${box.x}px, ${box.y}px, 0) scale(0)`, opacity: 0 },
    { transform: `translate3d(${box.x}px, ${box.y}px, 0) scale(1)`, opacity: 1 },
  ];
}

/** The gap closing: from where it stood to where it stands now. */
export function closeFrames(was: Box, box: Box): Keyframe[] {
  return [
    { transform: `translate3d(${was.x}px, ${was.y}px, 0)` },
    { transform: `translate3d(${box.x}px, ${box.y}px, 0)` },
  ];
}
