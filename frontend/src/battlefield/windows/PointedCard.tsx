// The owner's choice: a card on the battlefield pointed at for half a second is shown in full
// beside it, never on top of it, and goes as soon as the pointer moves on or presses. It is the
// picture a right click opens; it never takes the pointer.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Snapshot } from "../../match/board";
import { screenZoom, unzoomRect } from "../board/uiScale";
import { T } from "../look/lookValues";
import { overlaps } from "./chatPlace";
import { BigCard, cardOf } from "./windowParts";

/** How long the pointer rests on a card before it is shown. */
export const POINT_MS = T[500]; // not paced: a wait
/** Its height, of the screen's; a card is 5 wide to 7 tall. */
const TALL = 0.4;
const GAP = 16;
/** Clear of the table's gold edge, on every side. */
const EDGE = 20;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where the full card stands: right of [card] or left of it, where it covers none of [avoid] when it can. */
export function pointedPlace(card: Box, layer: { w: number; h: number }, avoid: readonly Box[]) {
  const h = layer.h * TALL;
  const w = (h * 5) / 7;
  const y = Math.min(Math.max(card.y + card.h / 2 - h / 2, EDGE), layer.h - h - EDGE);
  const sides = [card.x + card.w + GAP, card.x - GAP - w]
    .map((x) => ({ x, y, w, h }))
    .filter((box) => box.x >= EDGE && box.x + w <= layer.w - EDGE);
  return sides.find((box) => !avoid.some((a) => overlaps(box, a))) ?? sides[0] ?? null;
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
  const [box, setBox] = useState<Box | null>(null);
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
      const card = at.closest<HTMLElement>(".bf-card[data-object-id]");
      // A mark on the card has a note of its own.
      const next = card && !at.closest(".bf-sigil, [data-hover-note]") ? card : null;
      if (next === on) return;
      on = next;
      leave();
      if (next) timer = window.setTimeout(() => setEl(next), POINT_MS);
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
  const card = id && board.battlefield.some((c) => c.id === id) ? cardOf(board, id) : null;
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
    const next = pointedPlace(pointed, { w: layer.width, h: layer.height }, avoid);
    setBox((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
  }, [el, board]);
  return (
    <div ref={holder} className="gs-notes">
      {el?.isConnected && card && box && (
        <div
          className="gs-pointed-card"
          data-pointed={card.id}
          style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
        >
          <BigCard card={card} artUrl={artUrl} named />
        </div>
      )}
    </div>
  );
}
