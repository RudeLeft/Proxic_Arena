// Hits, sparks and merges, drawn over the table.

import { type Effect, type Fusion, MERGE_SPARKS } from "./ghosts";
import { RESOLVE_MS } from "./boardTimes";
import type { Dispatch, SetStateAction } from "react";
import {
  MERGE_COLOUR,
  MERGE_DIM,
  MERGE_FLASH_MS,
  MERGE_MS,
  MERGE_PULL_MS,
  MERGE_RING_MS,
} from "./motion";
import { LEVEL } from "../look/layers";

/** Each hit and spark. */
export function effectViews({
  effects,
  sizes,
}: {
  effects: Effect[];
  sizes: { number: number; line: number };
}) {
  return effects.map((effect) =>
    effect.kind === "spark" ? (
      <div
        key={effect.key}
        className="bf-spark"
        data-spark={effect.target}
        style={{
          left: effect.at.x,
          top: effect.at.y,
          ["--dx" as string]: `${(effect.to?.x ?? effect.at.x) - effect.at.x}px`,
          ["--dy" as string]: `${(effect.to?.y ?? effect.at.y) - effect.at.y}px`,
          ["--spark-ms" as string]: `${RESOLVE_MS}ms`,
          ["--fx-delay" as string]: `${effect.delay}ms`,
        }}
      />
    ) : (
      <div
        key={effect.key}
        className="bf-number"
        data-damage-number={effect.target}
        style={{
          left: effect.at.x,
          top: effect.at.y,
          fontSize: sizes.number,
          ["--fx-delay" as string]: `${effect.delay}ms`,
        }}
      >
        −{effect.amount}
      </div>
    ),
  );
}

/** Each merge: the dimmed table, the flash and its rays. */
export function fusionViews({
  fusions,
  setFusions,
}: {
  fusions: Fusion[];
  setFusions: Dispatch<SetStateAction<Fusion[]>>;
}) {
  return fusions.map((f) => (
    // The table dims; at the slam, a white flash with rays,
    // sparks and a ring in the merge's colour (CSS, delayed to the slam).
    <div
      key={f.key}
      className="bf-merge"
      data-merge={f.kind}
      style={{
        ["--merge-ms" as string]: `${MERGE_MS}ms`,
        ["--merge-slam" as string]: `${MERGE_PULL_MS}ms`,
        ["--merge-flash-ms" as string]: `${MERGE_FLASH_MS}ms`,
        ["--merge-ring-ms" as string]: `${MERGE_RING_MS}ms`,
        ["--merge-dim" as string]: String(MERGE_DIM),
        ["--merge-colour" as string]: MERGE_COLOUR[f.kind],
        ["--merge-w" as string]: `${f.size}px`,
      }}
      // Gone when its flash, the last of it, ends -- on the animation
      // clock, so a hurry or a slowed clock keeps it all together.
      onAnimationEnd={(event) => {
        if (event.animationName === "bf-merge-flash")
          setFusions((list) => list.filter((x) => x.key !== f.key));
      }}
    >
      <span className="bf-merge-dim" style={{ zIndex: LEVEL.dim }} />
      <span
        className="bf-merge-burst"
        style={{ left: f.at.x, top: f.at.y, zIndex: LEVEL.mergeBurst }}
      >
        <span className="bf-merge-flash" />
        <span className="bf-merge-ring" />
        {MERGE_SPARKS.map((s, i) => (
          <span
            key={i}
            className={`bf-merge-spark${s.white ? " bf-merge-spark-white" : ""}`}
            style={{
              ["--dx" as string]: `${s.dx * f.size}px`,
              ["--dy" as string]: `${s.dy * f.size}px`,
              ["--spark-ms" as string]: `${s.ms}ms`,
            }}
          />
        ))}
      </span>
    </div>
  ));
}
