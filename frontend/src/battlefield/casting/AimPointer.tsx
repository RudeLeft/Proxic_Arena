// While you choose targets:
//  - the gold ribbon follows your pointer from the card being cast (or the card
//    whose ability it is), and the 4 corners close in on what you point at;
//  - for an Aura or Equipment there is no line: the creature you point at
//    shows the tab the card will sit in.
// The pointer is followed outside React (one listener, a few attributes),
// so moving the mouse never re-draws the board.
//
// The owner's choice: ONE arrow drawing: the ribbon
// is drawn inside the board's own arrow SVG (`svg.bf-lines`, its
// `.bf-lines-aim` group, handed down by AimLayerContext), so it is at the
// arrows' level while you aim and stays there once chosen. In a second SVG at a
// level of its own the same arrow would visibly change level at the click. The
// tab preview is an HTML piece beside the SVG, at the same layer.
import { createContext, useContext, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { screenZoom, unzoomRect } from "../board/uiScale";
import { paintRibbon, Ribbon } from "./Arrows";
import { DRAWN_H, quad, ribbon } from "./bands";
import { CORNER_OUT, CornerPiece, CORNERS, LIFE_CORNER_OUT } from "./Corners";
import { rectEdge, type Route } from "../motion/arcs";
import { LAYER } from "../look/layers";
import type { Box, Geometry } from "../board/layoutTypes";
import { reducedMotion } from "../motion/reducedMotion";

/** The group inside the board's arrow SVG the aiming ribbon draws into (Board.tsx). */
export const AimLayerContext = createContext<SVGGElement | null>(null);

/** How far short of the pointer's tip the ribbon stops, in card heights. */
const SHORT = 0.04;

/** How far the mouse moves before the ribbon follows it, in card heights: where it lay it aims at nothing. */
const STIRS = 0.25;

/** The ribbon's way from `from` to `to`: one gentle arc, lifted a little. */
export function aimRoute(
  from: { x: number; y: number },
  to: { x: number; y: number },
  cardH: number,
): Route {
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const lift = Math.min(cardH * 0.5, dist * 0.18);
  return quad(from, { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - lift }, to);
}

export function AimPointer({
  geometry,
  from,
  attach,
}: {
  geometry: Geometry;
  /** The card the choice is for, where it is drawn; none, no ribbon. */
  from: Box | null;
  /** An Aura's or Equipment's name while its creature is chosen: a tab preview, no ribbon. */
  attach: string | null;
}) {
  const layer = useContext(AimLayerContext);
  const own = useRef<SVGGElement | SVGSVGElement | null>(null);
  const beam = useRef<SVGGElement>(null);
  const corners = useRef<SVGGElement>(null);
  const tab = useRef<HTMLSpanElement>(null);
  const cardH = geometry.cardH;
  const k = cardH / DRAWN_H;
  const fx = from?.x;
  const fy = from?.y;
  const fw = from?.w;
  const fh = from?.h;
  // Where the mouse lay as the choice began; null once it has moved off, or onto something to choose.
  const lay = useRef<{ x: number; y: number } | null | undefined>(undefined);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const here: Element | null = own.current ?? tab.current;
      const board = here?.closest<HTMLElement>(".bf-board") ?? here?.parentElement;
      if (!board) return;
      // Window pixels to the board's own (the screen's zoom).
      const z = screenZoom(board);
      const frame = unzoomRect(board.getBoundingClientRect(), z);
      const at = { x: e.clientX / z - frame.left, y: e.clientY / z - frame.top };
      const hit =
        e.target instanceof Element
          ? e.target.closest<HTMLElement>('[data-choosable="true"][data-object-id]')
          : null;
      const box = hit ? unzoomRect(hit.getBoundingClientRect(), z) : undefined;
      const player = hit?.dataset.objectId?.startsWith("player:") ?? false;
      if (attach !== null) {
        // The tab the card will sit in, on the creature pointed at.
        const el = tab.current;
        if (!el) return;
        if (!box || player || !hit?.classList.contains("bf-card")) {
          el.dataset.off = "true";
          return;
        }
        el.dataset.off = "false";
        el.dataset.on = hit.dataset.objectId ?? "";
        el.style.left = `${box.right - frame.left}px`;
        el.style.top = `${box.top - frame.top}px`;
        el.style.height = `${box.height}px`;
        return;
      }
      if (!beam.current || !corners.current || fx === undefined) return;
      const card = { x: fx, y: fy!, w: fw!, h: fh!, scale: 1, rotation: 0, z: 0 };
      let end = at;
      if (box) {
        // The corners: round the card, or round a player's life shield.
        const out = player ? LIFE_CORNER_OUT : cardH * CORNER_OUT;
        const held = {
          ...card,
          x: box.left - frame.left - out,
          y: box.top - frame.top - out,
          w: box.width + out * 2,
          h: box.height + out * 2,
        };
        const centre = { x: held.x + held.w / 2, y: held.y + held.h / 2 };
        end = rectEdge(held, rectEdge(card, centre));
        const at4 = corners.current;
        at4.setAttribute("transform", `translate(${centre.x.toFixed(1)} ${centre.y.toFixed(1)})`);
        const size = player ? 1 : k;
        at4.querySelectorAll(".bf-corners > g").forEach((piece, i) => {
          const [across, down] = CORNERS[i]!;
          piece.setAttribute(
            "transform",
            `translate(${((-across * held.w) / 2).toFixed(1)} ${((-down * held.h) / 2).toFixed(1)}) scale(${(across * size).toFixed(3)} ${(down * size).toFixed(3)})`,
          );
        });
        at4.dataset.off = "false";
        at4.dataset.on = hit?.dataset.objectId ?? "";
      } else {
        corners.current.dataset.off = "true";
        delete corners.current.dataset.on;
      }
      lay.current = lay.current === undefined ? at : lay.current;
      if (
        box ||
        (lay.current && Math.hypot(at.x - lay.current.x, at.y - lay.current.y) > cardH * STIRS)
      )
        lay.current = null;
      const start = rectEdge(card, end);
      const len = Math.max(0.001, Math.hypot(end.x - start.x, end.y - start.y));
      const short = box ? 0 : Math.min(len, cardH * SHORT);
      const tip = {
        x: end.x - ((end.x - start.x) / len) * short,
        y: end.y - ((end.y - start.y) / len) * short,
      };
      const d = aimRoute(start, tip, cardH);
      paintRibbon(beam.current, d, cardH);
      // Inside the card being cast there is nothing to point from.
      const inside = at.x > fx && at.x < fx + fw! && at.y > fy! && at.y < fy! + fh!;
      beam.current.dataset.off = String(lay.current !== null || (inside && !box));
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, [attach, fx, fy, fw, fh, cardH, k]);
  if (attach !== null)
    return (
      <span
        ref={tab}
        className="bf-tab-preview"
        data-testid="tab-preview"
        data-off="true"
        style={{
          width: cardH * 0.12,
          fontSize: cardH * 0.07,
          zIndex: LAYER.arrows,
        }}
      >
        {attach}
      </span>
    );
  if (!from) return null;
  const drawing = (
    <>
      <g ref={beam} className="bf-pointer-beam" data-off="true">
        <Ribbon
          shape={ribbon(aimRoute({ x: 0, y: 0 }, { x: 0, y: cardH }, cardH), cardH)}
          k={k}
          reduced={reducedMotion()}
        />
      </g>
      <g ref={corners} className="bf-pointer-corners" data-off="true">
        <g className="bf-corners">
          {CORNERS.map(([across, down]) => (
            <g key={`${across}:${down}`}>
              <CornerPiece />
            </g>
          ))}
        </g>
      </g>
    </>
  );
  if (layer)
    return createPortal(
      <g
        ref={(el) => {
          own.current = el;
        }}
        className="bf-pointer"
        data-testid="aim-pointer"
      >
        {drawing}
      </g>,
      layer,
    );
  // No board arrow SVG to draw into (a bare test): its own, at the arrows' level.
  return (
    <svg
      ref={(el) => {
        own.current = el;
      }}
      className="bf-pointer"
      data-testid="aim-pointer"
      width={geometry.width}
      height={geometry.height}
      style={{ zIndex: LAYER.arrows }}
    >
      {drawing}
    </svg>
  );
}
