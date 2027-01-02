// The owner's choice: a card on the battlefield pointed at for half a second is shown in full
// beside it, never on top of it, and goes as soon as the pointer moves on or presses. It is the
// picture a right click opens; it never takes the pointer. A card chosen for it stands beside it
// ("Named", Pithing Needle), a chosen type or color is a line under it. A card's name in a window
// (`data-card-name`) shows its card beside that window, at once.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { andList } from "../../base/words";
import type { Snapshot } from "../../match/board";
import { screenZoom, unzoomRect } from "../board/uiScale";
import { T } from "../look/lookValues";
import { chosenKinds } from "../sigils/states";
import { overlaps } from "./chatPlace";
import { BigCard, cardOf, NamedCard } from "./windowParts";

/** How long the pointer rests on a card before it is shown. */
export const POINT_MS = T[500]; // not paced: a wait
/** Its height, of the screen's; a card is 5 wide to 7 tall. */
const TALL = 0.4;
const GAP = 16;
/** Clear of the table's gold edge, on every side. */
const EDGE = 20;
/** A named card's width, of the large card's it stands beside. */
const NAMED = 0.65;
/** Room under the card for the line of what was chosen. */
const LINE = 36;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Where the full card stands: right of [card] or left of it, where it covers none of [avoid] when
 * it can, with [named] cards on its far side and a [line] under it. `far` is the edge those cards
 * are measured from.
 */
export function pointedPlace(
  card: Box,
  layer: { w: number; h: number },
  avoid: readonly Box[],
  { named = 0, line = false }: { named?: number; line?: boolean } = {},
) {
  const h = layer.h * TALL;
  const w = (h * 5) / 7;
  const all = w + named * (w * NAMED + GAP);
  const low = layer.h - h - EDGE - (line ? LINE : 0);
  const y = Math.min(Math.max(card.y + card.h / 2 - h / 2, EDGE), low);
  const sides = [
    { from: card.x + card.w + GAP, x: card.x + card.w + GAP, far: "left" as const },
    { from: card.x - GAP - all, x: card.x - GAP - w, far: "right" as const },
  ].filter(({ from }) => from >= EDGE && from + all <= layer.w - EDGE);
  const clear = sides.find(
    ({ from }) => !avoid.some((a) => overlaps({ x: from, y, w: all, h }, a)),
  );
  const side = clear ?? sides[0];
  return side ? { x: side.x, y, w, h, far: side.far } : null;
}

export function PointedCard({
  board,
  artUrl,
  over = "",
}: {
  board: Snapshot;
  artUrl: (art: string) => string;
  /** The fight, window or spell now on the table: a new one sends the card away until the mouse moves. */
  over?: string;
}) {
  const holder = useRef<HTMLDivElement | null>(null);
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [box, setBox] = useState<ReturnType<typeof pointedPlace>>(null);
  const away = useRef(() => {});
  useEffect(() => away.current(), [over]);
  useEffect(() => {
    const scope = holder.current?.parentElement;
    if (!scope) return undefined;
    let on: HTMLElement | null = null;
    let timer = 0;
    const leave = () => {
      window.clearTimeout(timer);
      setEl(null);
    };
    const enter = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const at = event.target as Element;
      const listed = at.closest<HTMLElement>("[data-card-name]");
      const card = listed ?? at.closest<HTMLElement>(".bf-card[data-object-id]");
      // A mark on the card has a note of its own.
      const next = card && (listed || !at.closest(".bf-sigil, [data-hover-note]")) ? card : null;
      if (next === on) return;
      on = next;
      leave();
      // A name in a list being read: its card at once.
      if (listed) setEl(listed);
      else if (next) timer = window.setTimeout(() => setEl(next), POINT_MS);
    };
    // The same card again once the mouse really moves.
    const moved = (event: PointerEvent) => {
      if (on === null && (event.movementX !== 0 || event.movementY !== 0)) enter(event);
    };
    away.current = () => {
      on = null;
      leave();
    };
    const gone = (event: PointerEvent) => {
      if (event.relatedTarget) return;
      away.current();
    };
    scope.addEventListener("pointerover", enter);
    scope.addEventListener("pointermove", moved);
    scope.addEventListener("pointerout", gone);
    // Pressed: gone until the pointer comes back to a card.
    scope.addEventListener("pointerdown", leave, true);
    return () => {
      window.clearTimeout(timer);
      scope.removeEventListener("pointerover", enter);
      scope.removeEventListener("pointermove", moved);
      scope.removeEventListener("pointerout", gone);
      scope.removeEventListener("pointerdown", leave, true);
    };
  }, []);
  const id = el?.dataset["objectId"];
  const listed = el?.dataset["cardName"];
  const card = id && board.battlefield.some((c) => c.id === id) ? cardOf(board, id) : null;
  const named = card?.states?.chosenNames ?? [];
  const kinds = chosenKinds(card?.states);
  useLayoutEffect(() => {
    const layerEl = holder.current;
    if (!el?.isConnected || !layerEl) return;
    const z = screenZoom(layerEl);
    const layer = unzoomRect(layerEl.getBoundingClientRect(), z);
    const local = (of: Element): Box => {
      const r = unzoomRect(of.getBoundingClientRect(), z);
      return { x: r.left - layer.left, y: r.top - layer.top, w: r.width, h: r.height };
    };
    const avoid = [
      ...(layerEl.parentElement?.querySelectorAll(".gs-cast, .bf-stack-slot, .gs-win") ?? []),
    ].map(local);
    // A small card at the side of the table: beside its strip, over none of its neighbours.
    const wing = el.dataset["zone"]?.split(":")[0];
    const strip = layerEl.parentElement?.querySelector(`.bf-wing-${wing} .bf-wing-pane`);
    const pointed = local(el);
    if (strip) {
      const { x, w } = local(strip);
      Object.assign(pointed, { x, w });
    }
    const size = { w: layer.width, h: layer.height };
    const from = el.closest(".gs-win");
    const next =
      // A name in a window: beside the window; beside the name itself where there is no room.
      (from && pointedPlace(local(from), size, avoid)) ??
      pointedPlace(pointed, size, avoid, { named: named.length, line: kinds.length > 0 });
    setBox((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
  }, [el, board, named.length, kinds.length]);
  return (
    <div ref={holder} className="gs-notes">
      {el?.isConnected && box && (card || listed) && (
        <div
          className="gs-pointed-card"
          data-pointed={card?.id ?? listed}
          style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
        >
          {card ? (
            <BigCard card={card} artUrl={artUrl} named />
          ) : (
            <NamedCard
              name={listed!}
              types={el.dataset["cardTypes"]}
              text={el.dataset["cardText"]}
            />
          )}
          {named.map((name, i) => {
            const far = GAP + i * (box.w * NAMED + GAP);
            return (
              <div
                key={name}
                className="gs-pointed-named"
                style={{
                  [box.far]: box.w + far,
                  width: box.w * NAMED,
                  height: box.h * NAMED,
                }}
              >
                <b>Named</b>
                <NamedCard name={name} />
              </div>
            );
          })}
          {kinds.length > 0 && <p className="gs-pointed-line">Chosen: {andList(kinds)}</p>}
        </div>
      )}
    </div>
  );
}
