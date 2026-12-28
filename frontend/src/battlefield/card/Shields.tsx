// The shields drawn on a card: hexproof's dome and an umbra's.

import { COLOUR } from "../look/colours";

/** Spec 0080 (Q4b F1) -- the dome's hex grid (the canvas's), one pattern per dome. */
export function HexDome({ id }: { id: string }) {
  const grid = `bf-hex-${id.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
  return (
    <svg viewBox="-60 -70 120 140" preserveAspectRatio="none">
      <defs>
        <pattern id={grid} width="12" height="10.4" patternUnits="userSpaceOnUse">
          <path
            d="M3 0 H9 L12 5.2 L9 10.4 H3 L0 5.2 Z"
            fill="none"
            stroke={COLOUR.gold90b}
            strokeWidth=".9"
          />
        </pattern>
        <radialGradient id={`${grid}-g`}>
          <stop offset="55%" stopColor={COLOUR.gold87} stopOpacity="0" />
          <stop offset="100%" stopColor={COLOUR.gold87} stopOpacity=".55" />
        </radialGradient>
      </defs>
      <ellipse rx="58" ry="68" fill={`url(#${grid}-g)`} />
      <ellipse rx="58" ry="68" fill={`url(#${grid})`} opacity=".8" />
      <ellipse rx="58" ry="68" fill="none" stroke={COLOUR.gold96} strokeWidth="1.6" />
    </svg>
  );
}

/**
 * Spec 0089 (Q4 B, variant b) -- the umbra's gold heater shield, the
 * canvas's shape (100 x 122), with the umbra's own picture inside (a gold
 * gradient when it has none), an inner rim, and the crack drawn across it at
 * the blow (CSS, delayed to --crack-at on the board's clock).
 */
export function UmbraShield({
  id,
  src,
  tone = "gold",
}: {
  id: string;
  src: string | null;
  /** Spec 0101, row 3 -- "silver": a shield counter's steel-blue heater shield (the canvas's #b4c2d2). */
  tone?: "gold" | "silver";
}) {
  const clip = `bf-umbra-${id.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
  const silver = tone === "silver";
  const heater = "M6 6 H94 V50 C94 84 72 104 50 116 C28 104 6 84 6 50 Z";
  return (
    <svg viewBox="0 0 100 122" preserveAspectRatio="none">
      <defs>
        <clipPath id={clip}>
          <path d={heater} />
        </clipPath>
        <linearGradient id={`${clip}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={silver ? COLOUR.slate92 : COLOUR.gold91c} />
          <stop offset="1" stopColor={silver ? COLOUR.slate31 : COLOUR.gold47} />
        </linearGradient>
      </defs>
      <path d={heater} fill={`url(#${clip}-g)`} fillOpacity=".82" />
      {src && (
        <image
          href={src}
          x="6"
          y="6"
          width="88"
          height="110"
          preserveAspectRatio="xMidYMid slice"
          clipPath={`url(#${clip})`}
          opacity=".9"
        />
      )}
      <path d={heater} fill="none" stroke={silver ? COLOUR.slate78 : COLOUR.gold} strokeWidth="4" />
      <path
        d="M14 14 H86 V50 C86 78 68 95 50 105 C32 95 14 78 14 50 Z"
        fill="none"
        stroke={COLOUR.gold96}
        strokeWidth="1.6"
        opacity=".8"
      />
      <g
        className="bf-umbra-crack"
        fill="none"
        stroke={COLOUR.gold98}
        strokeWidth="2.2"
        strokeLinecap="round"
      >
        <path d="M50 50 L36 30 L30 14 M50 50 L66 34 L74 18 M50 50 L44 74 L50 100 M50 50 L72 62 M50 50 L24 60" />
      </g>
    </svg>
  );
}
