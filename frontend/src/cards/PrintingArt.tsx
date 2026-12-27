// One printing's picture as the printings window (spec 0274) and the
// comparison (spec 0283) show it: sharp, turned the way the card reads, its
// words where there is no picture.

import { useState } from "react";
import { CardWords } from "./cardPicture";
import { SharpCard } from "./closeUp";
import { pictureOf, startTurn } from "../builder/printingPick";

/** What Flip needs to know of a printing. */
export interface Faces {
  layout: string | null;
  backFace: boolean;
}

export const canFlip = (faces: Faces | null) =>
  Boolean(faces && (faces.backFace || faces.layout === "flip"));

export function PrintingArt({
  id,
  faces,
  name,
  typeLine,
  foldedRules,
  flipped,
  turn = 0,
  className,
}: {
  id: string;
  faces: Faces | null;
  name: string;
  typeLine: string;
  foldedRules: string;
  flipped: boolean;
  /** Degrees it was turned by hand. */
  turn?: number;
  className: string;
}) {
  const [broken, setBroken] = useState<string | null>(null);
  const face = flipped && faces?.backFace ? 1 : 0;
  // A Kamigawa flip card flips by turning upside down; a split card or a battle starts sideways.
  const turned =
    startTurn(faces?.layout ?? null, typeLine, foldedRules) +
    turn +
    (flipped && faces?.layout === "flip" ? 180 : 0);
  const sideways = turned % 180 === 90;
  const words = broken === `${id}-${face}`;
  return (
    <span
      className={`pa-zoom-art ${className}${words ? " pa-zoom-words" : ""}`}
      style={{
        transform: turned ? `rotate(${turned}deg)${sideways ? " scale(0.7165)" : ""}` : undefined,
      }}
    >
      {words ? (
        <CardWords name={name} typeLine={typeLine} fit={false} />
      ) : (
        <SharpCard
          key={`${id}-${face}`}
          low={pictureOf(id, false, face)}
          high={pictureOf(id, true, face)}
          onFailed={() => setBroken(`${id}-${face}`)}
        />
      )}
    </span>
  );
}
