// Spec 0135 — the badge and record symbols, drawn in the page (owner decision
// 3, "drawn medallions"): one hidden <svg> of <symbol>s, defined once on the
// page that shows them (the Hall; Account, spec 0145), and each medallion or
// record card draws one with <use>. No picture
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
  // Spec 0136 -- the ten badges from each game's numbers (the swarm is canvas 2's).
  burst:
    "M12 1l2.2 5.1L19.8 4l-1.9 5.4L23 12l-5.1 2.6 1.9 5.4-5.6-2.1L12 23l-2.2-5.1L4.2 20l1.9-5.4L1 12l5.1-2.6L4.2 4l5.6 2.1z",
  overkill: "M10 2h4v10h4.5L12 19.5 5.5 12H10zM3 21h18v2H3z",
  gem: "M6 3h12l4 6-10 13L2 9zm1.4 6.5L12 18l4.6-8.5z",
  brink: "M12 2l6.5 7H14v6h-4V9H5.5zM2 18h9l2 4H2z",
  fountain:
    "M11 2h2v6.5c1.6-1.8 4-2.6 6-1.8-2.2.2-4.2 1.7-5 4.3h-4C9.2 8.4 7.2 6.9 5 6.7c2-.8 4.4 0 6 1.8zM3 12h18c0 3.9-3.1 7-7 7v3h-4v-3c-3.9 0-7-3.1-7-7z",
  vial: "M9 2h6v2h-1v5.2l5.6 9.6A2.2 2.2 0 0 1 17.7 22H6.3a2.2 2.2 0 0 1-1.9-3.2L10 9.2V4H9z",
  books: "M3 4h5v16H3zM9 6h4.5v14H9zM14.6 6.6l3.9-1.1 3.7 13.9-3.9 1.1z",
  swarm:
    "M7 4.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zm10 0a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zM12 12.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zM4.5 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm15 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
  sparkle:
    "M11 2l2.1 6.4L19.5 10.5l-6.4 2.1L11 19l-2.1-6.4L2.5 10.5l6.4-2.1zM19 14.5l1 2.8 2.8 1-2.8 1-1 2.8-1-2.8-2.8-1 2.8-1z",
  dice: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm3 3.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm8 8a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm-4-4a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z",
  // Spec 0141 -- the 17 new badges, each its own shape.
  check: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.6 14.6-4.3-4.3 1.6-1.6 2.7 2.7 6-6 1.6 1.6z",
  five: "M12 1.6a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8zM19.3 7a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8zM16.5 15.6a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8zM7.5 15.6a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8zM4.7 7a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8z",
  dynasty:
    "M2 11l4 3 3-6 3 5 3-5 3 6 4-3-2 8H4zM4 20h16v2H4zM5 3l1.5 3L8 3l1.5 3L11 3v3H5zM13 3l1.5 3L16 3l1.5 3L19 3v3h-6z",
  broom: "M11 2h2v9h-2zM7 11h10l3 11h-3l-1-4-1 4h-2l-1-4-1 4h-2l-1-4-1 4H4z",
  infinity:
    "M6.5 7a5 5 0 1 0 3.6 8.5L12 13.6l1.9 1.9A5 5 0 1 0 17.5 7a5 5 0 0 0-3.6 1.5L12 10.4l-1.9-1.9A5 5 0 0 0 6.5 7zm0 2.6c.7 0 1.3.3 1.8.7l1.7 1.7-1.7 1.7a2.4 2.4 0 1 1-1.8-4.1zm11 0a2.4 2.4 0 1 1-1.8 4.1L14 12l1.7-1.7c.5-.4 1.1-.7 1.8-.7z",
  needle:
    "M19.6 2.2a2.2 2.2 0 0 1 2.2 2.2c0 .6-.2 1.1-.6 1.5L7.4 19.7 2.6 21.4l1.7-4.8L18.1 2.8c.4-.4.9-.6 1.5-.6zm-.3 1.6-1 1 .9.9 1-1z",
  branch:
    "M3 21C7 13 13 7 21 3c-3 8-9 14-18 18zm4.6-5.4c-1.9-.6-3-2.2-3-4.4 2.1.2 3.4 1.6 3.6 3.6zm3.6-3.6c-1.9-.6-3-2.2-3-4.4 2.1.2 3.4 1.6 3.6 3.6zm1.3 3.9c.7-1.8 2.4-2.8 4.6-2.7-.4 2.1-1.8 3.3-3.8 3.4z",
  wave: "M2 12c2.5-4 5-4 7.5 0s5 4 7.5 0c1.6-2.6 3.3-3.6 5-3v13H2z",
  screw:
    "M8 2h8l-1 3H9zM10 5h4v13l-2 4-2-4zM8.5 7.5l7-1.5v2l-7 1.5zm0 4 7-1.5v2l-7 1.5zm0 4 7-1.5v2l-7 1.5z",
  pentagon: "M12 2l10 7.3-3.8 11.7H5.8L2 9.3z",
  hat: "M7 3h10v12H7zM3 16h18v3H3zM7 12h10v2H7z",
  swords:
    "M3 2h3l9.5 9.5-1.6 1.6L4.5 3.7zM21 2v3l-9.5 9.5-1.6-1.6L19.4 3.5zM4.6 15.8l3.6 3.6-2 2-3.6-3.6zM19.4 15.8l2 2-3.6 3.6-2-2zM6.2 13.8l4 4-1.4 1.4-4-4zM17.8 13.8l1.4 1.4-4 4-1.4-1.4z",
  spade:
    "M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm6 4.5c-2.2 2.6-4.5 4.3-4.5 6.6a2.2 2.2 0 0 0 3.6 1.7L10.4 17.5h3.2l-.7-2.7a2.2 2.2 0 0 0 3.6-1.7c0-2.3-2.3-4-4.5-6.6z",
  orb: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm-3.2 3.6a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8z",
  plus: "M9 3h6v6h6v6h-6v6H9v-6H3V9h6z",
  gift: "M3 8h8v4H3zM13 8h8v4h-8zM4.5 13H11v9H4.5zM13 13h6.5v9H13zM12 7.5C10 3.5 6.2 3.2 6.2 5.4 6.2 7 9 7.6 12 7.5zm0 0c2-4 5.8-4.3 5.8-2.1 0 1.6-2.8 2.2-5.8 2.1z",
  flood:
    "M12 2s5 6 5 9.2a5 5 0 0 1-10 0C7 8 12 2 12 2zM2 18c2.5-2.2 5-2.2 7.5 0s5 2.2 7.5 0 3.6-2 5-.6V22H2z",
};

/** Symbols with holes (a ring, eyes, a cut-out): drawn even-odd, the rest filled whole. */
const HOLES = new Set([
  "target",
  "peace",
  "clock",
  "skull",
  "scroll",
  "cards",
  "gem",
  "dice",
  "check",
  "infinity",
  "needle",
  "spade",
  "orb",
]);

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
