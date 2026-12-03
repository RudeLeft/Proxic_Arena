// Spec 0135 — the badge and record symbols, drawn in the page (owner decision
// 3, "drawn medallions"): one hidden <svg> of <symbol>s, defined once on the
// Hall, and each medallion or record card draws one with <use>. No picture
// file, so no request (Phase 11 limits). Most shapes are canvas 2's own (the
// spoon has a fuller bowl).

const SYMBOLS: Record<string, string> = {
  flame:
    "M12 2c1 4 6 6.5 6 12a6 6 0 0 1-12 0c0-3 1.6-4.6 2.6-6.6.6 1.6 1.6 2.6 2.4 3.1C11.6 8 12.2 5 12 2z",
  bolt: "M13.5 2 4 14h7l-1.5 8L19 10h-7z",
  crown: "M3 7l4.5 4L12 4l4.5 7L21 7l-2 12H5z",
  shield: "M12 2l8 3v6.5c0 5-3.4 9-8 10.5-4.6-1.5-8-5.5-8-10.5V5z",
  sword: "M20.5 2.5 21 7 10.5 17.5l1.5 1.5-1.5 1.5-2-2-3 3L4 18l3-3-2-2L6.5 11.5 8 13 18.5 2.5z",
  star: "M12 2l3 6.8 7.4.7-5.6 4.9 1.7 7.3L12 17.9l-6.5 3.8 1.7-7.3L1.6 9.5 9 8.8z",
  heart:
    "M12 21s-8.5-5.2-8.5-11.2A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 8.5 3.2C20.5 15.8 12 21 12 21z",
  drop: "M12 2s7 8 7 13a7 7 0 0 1-14 0c0-5 7-13 7-13z",
  glass: "M6 2h12v5l-4.5 5L18 17v5H6v-5l4.5-5L6 7z",
  cards: "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm3 5 2 4 2-4z",
  moon: "M20 14.5A8.5 8.5 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z",
  book: "M3 5c3-1 6-1 8.5 1v14C9 18.5 6 18.5 3 19.5zM21 5c-3-1-6-1-8.5 1v14c2.5-1.5 5.5-1.5 8.5-.5z",
  fist: "M5 9a2 2 0 0 1 4 0V7a2 2 0 0 1 4 0 2 2 0 0 1 4 0v1a2 2 0 0 1 3 1.7V14c0 4.4-3.6 8-8 8h-1c-3.3 0-6-2.7-6-6z",
  skull:
    "M12 2a8 8 0 0 0-8 8c0 3 1.5 5 3 6v3h2v-2h2v2h2v-2h2v2h2v-3c1.5-1 3-3 3-6a8 8 0 0 0-8-8zm-3 7.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm6 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4z",
  spoon:
    "M17 3c2.2 0 3.5 1.8 3 4-.5 2.4-2.8 4.3-5 4-.5 0-1-.2-1.4-.4L6.4 18.6a1.5 1.5 0 0 1-2.1-2.1l8-7.2c-.2-.4-.3-.9-.3-1.3.2-2.6 2.6-5 5-5z",
  target:
    "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12zm0 3.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  scroll:
    "M6 3h11a3 3 0 0 1 3 3v1h-4v12a2 2 0 0 1-2 2H6a3 3 0 0 1-3-3v-1h3V3zm2 4v2h6V7zm0 4v2h6v-2z",
  sun: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM11 1h2v4h-2zM11 19h2v4h-2zM1 11h4v2H1zM19 11h4v2h-4zM4.2 5.6l1.4-1.4 2.8 2.8-1.4 1.4zM15.6 17l1.4-1.4 2.8 2.8-1.4 1.4zM4.2 18.4l2.8-2.8 1.4 1.4-2.8 2.8zM15.6 7l2.8-2.8 1.4 1.4L17 8.4z",
  flag: "M5 2h2v20H5zM8 3h11l-3 4 3 4H8z",
  podium: "M9 6h6v16H9zM2 12h6v10H2zM16 15h6v7h-6z",
  peace:
    "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1 2.1V11l-5.4 5.4A8 8 0 0 1 11 4.1zm2 0a8 8 0 0 1 5.4 12.3L13 11zm-2 9.7v6.1a8 8 0 0 1-4.1-1.7zm2 0 4.1 4.4a8 8 0 0 1-4.1 1.7z",
  clock:
    "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm-1 2v6l5 3 1-1.7-4-2.4V7z",
};

/** Symbols with holes (a ring, eyes, a cut-out): drawn even-odd, the rest filled whole. */
const HOLES = new Set(["target", "peace", "clock", "skull", "scroll", "cards"]);

/** The id a symbol is drawn by. */
export const symbolId = (name: string) => `pa-sym-${name}`;

/** Every symbol, once, for the page to <use>. */
export function HallSymbols() {
  return (
    <svg className="pa-hp-symbols" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        {Object.entries(SYMBOLS).map(([name, d]) => (
          <symbol key={name} id={symbolId(name)} viewBox="0 0 24 24">
            <path d={d} fillRule={HOLES.has(name) ? "evenodd" : "nonzero"} />
          </symbol>
        ))}
      </defs>
    </svg>
  );
}

/** One symbol, drawn from the page's set. */
export function Glyph({ name, className }: { name: string; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <use href={`#${symbolId(name)}`} />
    </svg>
  );
}
