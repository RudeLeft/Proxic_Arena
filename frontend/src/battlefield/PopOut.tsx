// Spec 0170, Standard 1 move 2 -- the plate pop-outs (a player's status list,
// the watching list, the this-turn list, the known cards, the dungeon map
// while it steps) leave the rail through a portal into the game screen's
// pop-out layer (`.gs-popouts`, LAYER.popouts): over every card, arrow and
// the stack, under the casting card, notices, prompts and every window. The
// rail is a sealed box (its `transform: scale(--rail-scale)`), so inside it
// no number could ever rise above a card (inventory F-LAY-04); spec 0086's
// lift of the whole rail while a map stepped goes with this.
//
// Each pop-out is placed from its plate piece's MEASURED rectangle, as the
// chat's floating window is placed from the rail's: the corner the rail's
// CSS put it at (so many rail units left of the tray, so many above its
// top) becomes the same pixels on the screen, and the pop-out keeps the
// rail's units by scaling as the rail does (Phase 10: nothing moves).
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { screenZoom, unzoomRect } from "./uiScale";

export type PopOutCorner = "top-right" | "bottom-right" | "top-left";

/** The layer's holder in [from]'s game screen, else the page's, else none (a bare test). */
export function popOutHolder(from: Element | null): HTMLElement | null {
  const screen = from?.closest(".gs-screen") ?? null;
  return (
    (screen ?? document).querySelector<HTMLElement>(".gs-popouts") ??
    document.querySelector<HTMLElement>(".gs-popouts")
  );
}

/**
 * Where a pop-out's holder goes: its [corner] at the anchor's corner moved
 * by (dx, dy) rail units, scaled as the anchor is drawn.
 */
export function popOutPlace(
  anchor: DOMRect,
  scale: number,
  layer: DOMRect,
  corner: PopOutCorner,
  dx: number,
  dy: number,
): CSSProperties {
  const x = anchor.left + dx * scale;
  const transform = `scale(${scale.toFixed(4)})`;
  if (corner === "bottom-right") {
    const y = anchor.bottom + dy * scale;
    return {
      right: layer.right - x,
      bottom: layer.bottom - y,
      transformOrigin: "bottom right",
      transform,
    };
  }
  const y = anchor.top + dy * scale;
  if (corner === "top-left")
    return { left: x - layer.left, top: y - layer.top, transformOrigin: "top left", transform };
  return { right: layer.right - x, top: y - layer.top, transformOrigin: "top right", transform };
}

/** How big the anchor is drawn against its own CSS size (the rail's scale). */
export function drawnScale(anchor: HTMLElement, rect: DOMRect): number {
  const own = anchor.offsetWidth;
  return own > 0 && rect.width > 0 ? rect.width / own : 1;
}

export function PopOut({
  anchor,
  corner,
  dx = 0,
  dy = 0,
  className = "",
  holderRef,
  children,
}: {
  /** The plate piece the pop-out opens from (its rectangle places the pop-out). */
  anchor: HTMLElement | null;
  corner: PopOutCorner;
  /** From the anchor's corner, in the rail's units. */
  dx?: number;
  dy?: number;
  className?: string;
  /** The holder, for "a click inside the pop-out is not a click away". */
  holderRef?: { current: HTMLElement | null };
  children: ReactNode;
}) {
  const own = useRef<HTMLDivElement | null>(null);
  const [style, setStyle] = useState<CSSProperties>({});
  const [holder, setHolder] = useState<HTMLElement | null>(() => popOutHolder(anchor));
  useLayoutEffect(() => {
    const found = popOutHolder(anchor);
    if (found !== holder) setHolder(found);
    const place = () => {
      if (!anchor || !found) return;
      // Spec 0212 -- in the screen's own units (its zoom undone): the
      // holder is inside the zoomed screen.
      const z = screenZoom(found);
      const a = unzoomRect(anchor.getBoundingClientRect(), z);
      const next = popOutPlace(
        a,
        drawnScale(anchor, a),
        unzoomRect(found.getBoundingClientRect(), z),
        corner,
        dx,
        dy,
      );
      setStyle((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
    };
    place();
    window.addEventListener("resize", place);
    const watch = typeof ResizeObserver === "function" && anchor ? new ResizeObserver(place) : null;
    if (anchor) watch?.observe(anchor);
    return () => {
      window.removeEventListener("resize", place);
      watch?.disconnect();
    };
  }, [anchor, holder, corner, dx, dy]);
  const node = (
    <div
      ref={(el) => {
        own.current = el;
        if (holderRef) holderRef.current = el;
      }}
      className={`gs-popout gs-popout-${corner}${className ? ` ${className}` : ""}`}
      style={style}
    >
      {children}
    </div>
  );
  // Nothing until the anchor is known: the first measure (a layout effect)
  // places the holder before anything is painted.
  if (!anchor) return null;
  return holder ? createPortal(node, holder) : node;
}
