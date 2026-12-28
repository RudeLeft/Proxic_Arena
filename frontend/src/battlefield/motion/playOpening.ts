// The opening hands are dealt, thrown back and put on the bottom.

import type { TileChange } from "./graves";
import type { FightMark, Ghost } from "./ghosts";
import { type Drawn, glide } from "./drawn";
import type { Side } from "../board/sizes";
import { UI_BASE_HEIGHT } from "../board/uiScale";
import { INSIDE } from "../look/layers";
import { T } from "../look/lookValues";
import {
  DEAL_MS,
  DEAL_NUMBER_AT,
  dealAt,
  PUT_BACK_MS,
  sweepAt,
  sweptAt as sweptInAt,
} from "../windows/opening";
import { boxAt, glideFrames } from "./motion";
import type { TableUpdate } from "./tableUpdate";

/** One step of the opening hands. */
export function playOpening(
  update: TableUpdate,
  {
    tick,
    gone,
    backLook,
  }: {
    tick: (tile: string, at: number, by: number) => Map<string, TileChange[]>;
    gone: Ghost[];
    backLook: Drawn;
  },
) {
  const { opening, playedOpening, where, g, openingDelay, before, items, elements, setMarks } =
    update;

  // Spec 0074 -- each tile's number as its cards leave and land: the
  // number it showed, then each change at its moment (popping), on the
  // board's animation clock (a click hurries it with the cards).
  // Spec 0089 (Q2 A) -- before the first turn: the libraries count the
  // deal down and a mulligan's seven (or a put-back) up, card by card, with
  // a rising "−7" / "+7" / "+1" by the tile; the other player's backs go
  // into their library and come back (by place: which back is which is
  // never known); the riffle waits for the seven (below).
  if (opening && opening.key !== playedOpening.current) {
    playedOpening.current = opening.key;
    const numbers: FightMark[] = [];
    const say = (side: Side, n: number, at: number) => {
      const pile = where[`${side}:library`];
      const k = g.height / UI_BASE_HEIGHT;
      numbers.push({
        key: `opening:${opening.key}:${side}:${n}:${at}`,
        kind: "number",
        ...(n > 0 ? { tone: "green" as const } : {}),
        // The canvas's: just right of the tile's count, rising.
        style: {
          left: pile.x - 38 * k,
          top: pile.y,
          fontSize: 36 * k,
          zIndex: INSIDE.top,
        },
        frames: [
          { offset: 0, opacity: 0, transform: "translate(-50%, -50%)" },
          { offset: 0.12, opacity: 1, transform: `translate(-50%, calc(-50% - ${4 * k}px))` },
          { offset: 0.7, opacity: 1, transform: `translate(-50%, calc(-50% - ${21 * k}px))` },
          { offset: 1, opacity: 0, transform: `translate(-50%, calc(-50% - ${30 * k}px))` },
        ],
        duration: T[1100], // not paced: a number to read (spec 0106)
        delay: at + openingDelay,
        text: `${n > 0 ? "+" : "−"}${Math.abs(n)}`,
        of: `library:${side}`,
      });
    };
    for (const [side, o] of opening.sides) {
      const tile = `${side}:library`;
      const swept = o.out > 0 && o.where === "shuffled";
      for (let j = 0; j < o.out; j++)
        tick(tile, openingDelay + (swept ? sweptInAt(j) : PUT_BACK_MS + j * 60), 1);
      if (o.out > 0) say(side, o.out, swept ? sweptInAt(o.out - 1) : PUT_BACK_MS);
      for (let i = 0; i < o.dealt; i++) tick(tile, openingDelay + dealAt(i, swept) + 1, -1);
      if (o.dealt > 0) say(side, -o.dealt, dealAt(0, swept) + DEAL_NUMBER_AT);
      if (side !== "opponent") continue;
      // Their backs: those that go leave their fan -- all of them for a
      // mulligan, the middle ones for a put-back -- for their library.
      const backs = [...before.at.keys()]
        .filter((k) => k.startsWith("hidden-hand:"))
        .sort((a, b) => Number(a.split(":")[2]) - Number(b.split(":")[2]));
      const from =
        o.out >= backs.length
          ? 0
          : Math.max(0, Math.floor((backs.length - 1) / 2) - Math.floor((o.out - 1) / 2));
      backs.slice(from, from + o.out).forEach((key, j) => {
        const at = before.at.get(key);
        if (!at) return;
        gone.push({
          ...backLook,
          id: `${key}:opening:${opening.key}`,
          box: at.box,
          origin: at.origin,
          to: boxAt(where["opponent:library"], g),
          toOrigin: { x: 0.5, y: 0.5 },
          fade: true,
          delay: openingDelay + (swept ? sweepAt(j) : j * 60),
          waits: true,
        });
      });
      // Dealt again after a mulligan: the fan's backs are the same places,
      // so each flies in from the library on its own (hidden until it goes).
      if (swept && o.dealt > 0) {
        const lib = boxAt(where["opponent:library"], g);
        items
          .filter((item) => item.id.startsWith("hidden-hand:"))
          .slice(-o.dealt)
          .forEach((item, i) => {
            const element = elements.current.get(item.id);
            if (!element || typeof element.animate !== "function") return;
            const frames = glideFrames(
              {
                ...lib,
                x: lib.x + lib.w / 2 - item.box.w / 2,
                y: lib.y + lib.h / 2 - item.box.h / 2,
              },
              item.box,
              g.cardW,
              g.cardH,
              item.origin,
              item.origin,
            );
            frames[0] = { ...frames[0], opacity: 0 };
            for (let f = 1; f < frames.length; f++) frames[f] = { ...frames[f], opacity: 1 };
            glide(element, frames, openingDelay + dealAt(i, true), DEAL_MS);
          });
      }
    }
    if (numbers.length > 0) setMarks((list) => [...list, ...numbers]);
  }
}
