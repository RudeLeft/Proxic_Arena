// The owner's choice: while attackers (or
// blockers) are chosen: from the moment one is picked, the steel blade (blue
// for blockers) runs from them to the pointer, and snaps onto a player's life
// shield, a planeswalker or battle (an attacker, blocking) the game offers as
// the pointer comes over it. As AimPointer's beam (the owner's choice):
// one pointer listener sets its attributes outside React, drawn in the
// board's one arrow drawing; it takes no input. What may be chosen is the
// game's (`targets`, combatPlan's `combatTargets`).
import { useContext, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { AimLayerContext } from "./AimPointer";
import { BladeArrow, paintBlade, type BladeTone } from "./Arrows";
import { TIP_GAP } from "../motion/arcs";
import { bladeArrow, type ArrowCard, type ArrowEnd, type BladeShape } from "./blade";
import { TAPPED_ORIGIN } from "../board/sizes";
import { type Box, type Geometry } from "../board/layoutTypes";
import { LIFE_R } from "../motion/motion";
import { reducedMotion } from "../motion/reducedMotion";
import { screenZoom, unzoomRect } from "../board/uiScale";

export function CombatAim({
  geometry,
  from,
  targets,
  tone,
}: {
  geometry: Geometry;
  /** The cards chosen so far, where they are drawn (a pile once). */
  from: readonly Box[];
  /** What the game offers to point them at. */
  targets: ReadonlySet<string>;
  tone: BladeTone;
}) {
  const layer = useContext(AimLayerContext);
  const own = useRef<SVGGElement>(null);
  const cardH = geometry.cardH;
  const cards: ArrowCard[] = from.map((box) => ({ box, origin: TAPPED_ORIGIN }));
  // The arrow to where the pointer was last, from the cards chosen now.
  const last = useRef<PointerEvent | null>(null);
  const aim = () => {
    const e = last.current;
    if (!e) return;
    const g = own.current;
    const board = g?.closest<HTMLElement>(".bf-board");
    if (!g || !board) return;
    // Window pixels to the board's own (the screen's zoom).
    const z = screenZoom(board);
    const frame = unzoomRect(board.getBoundingClientRect(), z);
    const hit =
      e.target instanceof Element
        ? e.target.closest<HTMLElement>('[data-choosable="true"][data-object-id]')
        : null;
    const id = hit?.dataset.objectId;
    let end: ArrowEnd = {
      point: { x: e.clientX / z - frame.left, y: e.clientY / z - frame.top },
    };
    if (hit && id && targets.has(id)) {
      const r = unzoomRect(hit.getBoundingClientRect(), z);
      const box = { x: r.left - frame.left, y: r.top - frame.top, w: r.width, h: r.height };
      end = id.startsWith("player:")
        ? {
            ring: { x: box.x + box.w / 2, y: box.y + box.h / 2 },
            r: LIFE_R * geometry.height + TIP_GAP * cardH,
          }
        : {
            card: { box: { ...box, scale: 1, rotation: 0, z: 0 }, origin: TAPPED_ORIGIN },
            gap: TIP_GAP * cardH,
          };
    }
    const shape: BladeShape | null = bladeArrow(cards, end, cardH);
    g.dataset.off = String(!shape);
    if (shape) paintBlade(g, shape);
  };
  const aimNow = useRef(aim);
  // Each drawing writes the stand-in shape below: straight back to the pointer.
  useLayoutEffect(() => {
    aimNow.current = aim;
    aim();
  });
  useEffect(() => {
    const move = (e: PointerEvent) => {
      last.current = e;
      aimNow.current();
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, []);
  // Drawn once, hidden until the pointer moves; paintBlade moves it after.
  const shape = bladeArrow(cards, { point: { x: 0, y: -geometry.height } }, cardH);
  if (!layer || !shape) return null;
  return createPortal(
    <g ref={own} className="bf-combat-aim" data-off="true">
      <BladeArrow shape={shape} uid={`combat-aim-${tone}`} tone={tone} reduced={reducedMotion()} />
    </g>,
    layer,
  );
}
