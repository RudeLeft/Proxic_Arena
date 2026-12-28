// A deck's colors in Deck Depot, in its library row and its open header.

import { colourWord } from "../base/words";
// The board's own mana symbol files (P11-E6: one built file each). A row
// asks only for its deck's colors, when it is drawn.
import { symbolUrl } from "../battlefield/card/manaPictures";

/** The deck's colors as the board's mana symbols. Nothing until its colors are known. */
export function ColorPips({ colors, size }: { colors: string | null | undefined; size: number }) {
  if (colors === null || colors === undefined) return null;
  const symbols = colors === "" ? ["C"] : [...colors].filter((c) => colourWord(c));
  return (
    <span className="pa-pips">
      {symbols.map((symbol) => (
        <img
          key={symbol}
          src={symbolUrl(symbol)}
          width={size}
          height={size}
          alt=""
          draggable={false}
        />
      ))}
    </span>
  );
}
