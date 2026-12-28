// The tabs of cards tucked under another, and the card one shows.

import { reducedMotion } from "../motion/reducedMotion";
import { useLayoutEffect, useRef } from "react";
import { EASE, O, T } from "../look/lookValues";
import { TAB_W, tabAt } from "./sizes";
import type { Box, Geometry } from "./layoutTypes";
import { paced, type Point } from "../motion/motion";
import { TargetPointer } from "../casting/TargetPointer";
import type { PiledCard } from "./boardTypes";
import { CardFace, lookOf } from "../card/CardFace";

/** Phase 10 A-17 -- a card shrunk into its tab is drawn this small (of a card). */
const TAB_CARD = 0.22;

/** Where an attached card's tab is: a small card's box, centred on the tab. */
export function tabBox(host: Box, i: number, n: number, g: Geometry): Box {
  const s = host.scale;
  const cx = host.x + host.w + (tabAt(i, n) + TAB_W / 2) * g.cardH * s;
  const cy = host.y + host.h / 2;
  const scale = TAB_CARD * s;
  const w = g.cardW * scale;
  const h = g.cardH * scale;
  return { x: cx - w / 2, y: cy - h / 2, w, h, scale, rotation: 0, z: host.z + 1 };
}

/**
 * Spec 0100, item 5 -- the peek card: it rises a little out of its tile
 * (from the tile's middle, small, to its place, 450 ms -- a Web Animation,
 * so a click hurries it), face up, wearing the four still corners while the
 * spell aims at it. With motion turned down it is simply there.
 */
export function PeekCard({
  card,
  box,
  tile,
  theirs,
  artUrl,
  z,
  label,
}: {
  card: PiledCard;
  box: Box;
  tile: Point;
  theirs: boolean;
  artUrl: (art: string) => string;
  z: number;
  /** Spec 0258 item 6 -- beside the spell: whose graveyard over it (null: the card before says it); absent in the strip. */
  label?: string | null | undefined;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof el.animate !== "function" || reducedMotion()) return undefined;
    const dx = tile.x - (box.x + box.w / 2);
    const dy = tile.y - (box.y + box.h / 2);
    const rise = el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(0.45)`, opacity: O[40] },
        {
          transform: `translate(${dx * 0.4}px, ${dy * 0.4 - box.h * 0.12}px) scale(0.8)`,
          opacity: 1,
          offset: 0.55,
        },
        { transform: "translate(0, 0) scale(1)", opacity: 1 },
      ],
      { duration: paced(T[450]), easing: EASE.rise },
    );
    return () => rise.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it comes out
  }, [card.id]);
  return (
    <div
      ref={ref}
      className="bf-peek"
      data-peek-of={card.id}
      data-peek-zone={card.zone}
      style={{
        left: box.x,
        top: box.y,
        width: box.w,
        height: box.h,
        zIndex: z,
        ["--card-h" as string]: `${box.h}px`,
      }}
    >
      {label === undefined ? (
        <TargetPointer theirs={theirs} drawnH={box.h} />
      ) : (
        label && <span className="bf-peek-whose">{label}</span>
      )}
      <div className="bf-peek-card">
        <CardFace
          name={card.name}
          look={lookOf(card.look, "")}
          type=""
          pt=""
          art={card.art ? artUrl(card.art) : null}
          crop={card.crop ? artUrl(card.crop) : null}
          faceDown={false}
          known
          cost={null}
          fit
        />
      </div>
    </div>
  );
}
