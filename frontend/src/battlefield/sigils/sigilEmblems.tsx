// Spec 0193 (Phase 12 Decision 65; Canvas 20 v2) -- the sigil emblems: the
// raised ivory pictures that stand in the sigil tiles (SigilTile.tsx), lifted
// from the approved canvas (local/notes/phase-12/canvases/
// canvas-20-v2-sigil-style.html, its `G` table with hexproof = H1 and ward =
// W1). Each is drawn once, on a 24-unit box, by ink classes the style sheet
// paints (battlefield.css `.bf-gl`):
//
//   s   an ivory line           f   an ivory shape (filled and edged)
//   d   an ivory dot or shape   k   a dark cut line
//   kf  a dark cut shape        kd  a dark cut dot
//   kx  a dark knockout line under an ivory one
//
// No ring: the emblem fills the tile (Decision 65, "without the circle in the
// middle so the icon that matters is bigger"). Protection is drawn in
// sigils.tsx (the ivory shield holding the mana symbol it names).

import type { ReactNode } from "react";

/** The canvas emblems, keyed by sigil id (protection is drawn apart). */
export const EMBLEMS: Record<string, ReactNode> = {
  hexproof: (
    <>
      <path className="f" d="M12 2L20.66 7V17L12 22L3.34 17V7Z" />
      <circle className="k" cx="12" cy="12" r="4.6" strokeWidth="2" />
      <path className="k" d="M12 4.6v2.6M12 16.8v2.6" strokeWidth="1.8" />
      <path className="k kx" d="M6.2 17.8L17.8 6.2" strokeWidth="3.6" />
      <path className="s" d="M6.2 17.8L17.8 6.2" strokeWidth="1.5" />
    </>
  ),
  shroud: (
    <>
      <path
        className="f"
        d="M12 2.5C8.5 3.5 7 6.5 7 9.5c0 1.5.4 2.6 1 3.4L4 21l3-1.2 1.2 1.7 1.6-1.6 2.2 1.6 2.2-1.6 1.6 1.6 1.2-1.7 3 1.2-4-8.1c.6-.8 1-1.9 1-3.4 0-3-1.5-6-5-7z"
      />
      <ellipse className="kf" cx="12" cy="10" rx="2.6" ry="3.2" strokeWidth=".4" />
      <circle className="d" cx="10.9" cy="10.2" r="0.55" />
      <circle className="d" cx="13.1" cy="10.2" r="0.55" />
      <path className="k" d="M8.2 15.5l2.2 4.4M15.8 15.5l-2.2 4.4" strokeWidth="0.9" />
    </>
  ),
  ward: (
    <>
      <path className="s" d="M1.8 20.5a10.2 10.2 0 0 1 20.4 0" />
      <path className="s" d="M5.6 20.5a6.4 6.4 0 0 1 12.8 0" strokeWidth="1.6" />
      <path className="s" d="M1 21h22" />
      <circle className="f" cx="12" cy="17.6" r="2.5" />
      <path className="s" d="M2.6 2.6l3.4 3M2.6 2.6h3M2.6 2.6v3" />
    </>
  ),
  indestructible: (
    <>
      <path
        className="f"
        d="M12.00 1.00L14.53 5.90L19.78 4.22L18.10 9.47L23.00 12.00L18.10 14.53L19.78 19.78L14.53 18.10L12.00 23.00L9.47 18.10L4.22 19.78L5.90 14.53L1.00 12.00L5.90 9.47L4.22 4.22L9.47 5.90Z"
      />
      <g transform="translate(12 12.3) scale(0.62) translate(-12 -11.8)">
        <path
          className="f"
          d="M12 2.5l7.5 3v5.5c0 5.2-3.3 8.8-7.5 10.5-4.2-1.7-7.5-5.3-7.5-10.5V5.5z"
          strokeWidth="1.9354838709677418"
        />
        <path
          className="k kx"
          d="M12 2.5l7.5 3v5.5c0 5.2-3.3 8.8-7.5 10.5-4.2-1.7-7.5-5.3-7.5-10.5V5.5z"
          strokeWidth="2.096774193548387"
        />
      </g>
      <path className="k" d="M12 8v7.6" strokeWidth="1.7" />
    </>
  ),
  umbra: (
    <>
      <path
        className="s"
        d="M12 2.3c3.6 0 6.5 1 6.5 2.2S15.6 6.7 12 6.7 5.5 5.7 5.5 4.5 8.4 2.3 12 2.3z"
      />
      <path
        className="f"
        d="M12 9l5.5 2.2v3.6c0 3.2-2.3 5.4-5.5 6.7-3.2-1.3-5.5-3.5-5.5-6.7v-3.6z"
      />
    </>
  ),
  absorb: (
    <>
      <path
        className="f"
        d="M12 2.5l7.5 3v5.5c0 5.2-3.3 8.8-7.5 10.5-4.2-1.7-7.5-5.3-7.5-10.5V5.5z"
      />
      <path className="k" d="M8.5 11.5h7" strokeWidth="2" />
    </>
  ),
  regen: (
    <>
      <path
        className="f"
        d="M12 2.5l7.5 3v5.5c0 5.2-3.3 8.8-7.5 10.5-4.2-1.7-7.5-5.3-7.5-10.5V5.5z"
      />
      <path className="kf" d="M8.5 15c0-4 2.5-6.5 7-7-.5 4.5-3 7-7 7z" strokeWidth=".6" />
      <path className="k" d="M8.5 15l3.5-3.5" strokeWidth="1.2" />
    </>
  ),
  prevent: (
    <>
      <path
        className="f"
        d="M12 2.5l7.5 3v5.5c0 5.2-3.3 8.8-7.5 10.5-4.2-1.7-7.5-5.3-7.5-10.5V5.5z"
      />
      <path
        className="kf"
        d="M12 7s-3 3.6-3 5.6a3 3 0 0 0 6 0C15 10.6 12 7 12 7z"
        strokeWidth=".6"
      />
    </>
  ),
  phased: (
    <>
      <rect className="s" x="5" y="3.5" width="14" height="17" rx="2" strokeDasharray="3 2.4" />
    </>
  ),
  noattack: (
    <>
      <path className="s" d="M17 6l-.6 2.8-5.6 5.6-2.2-2.2L14.2 6.6z" />
      <path className="s" d="M7.4 11.6l4 4M9 14l-2.4 2.4" />
      <circle className="s" cx="12" cy="12" r="9.5" />
      <path className="s" d="M5.3 5.3l13.4 13.4" />
    </>
  ),
  noblock: (
    <>
      <path className="s" d="M7 7.5h10v9H7zM7 12h10M10.3 7.5V12M13.7 12v4.5" />
      <circle className="s" cx="12" cy="12" r="9.5" />
      <path className="s" d="M5.3 5.3l13.4 13.4" />
    </>
  ),
  noboth: (
    <>
      <path className="s" d="M12.5 5l-.4 2.3-3.6 3.6-1.6-1.6 3.6-3.6zM5.6 8.4l2.6 2.6" />
      <path className="s" d="M11.5 13h6v5.5h-6zM11.5 15.7h6M14.5 13v2.7" />
      <circle className="s" cx="12" cy="12" r="9.5" />
      <path className="s" d="M5.3 5.3l13.4 13.4" />
    </>
  ),
  mustattack: (
    <>
      <path className="f" d="M15 4l-.8 3.6-7.4 7.4-2.4-2.4L11.8 5.2z" />
      <path className="s" d="M3.4 11.4l5.2 5.2M5.6 14.4L3 17" />
      <path className="s" d="M19.5 6v8.5" />
      <circle className="d" cx="19.5" cy="19" r="1.5" />
    </>
  ),
  lure: (
    <>
      <path className="s" d="M12 3v10" />
      <path className="s" d="M12 13a4 4 0 1 0 4 4" />
      <circle className="d" cx="12" cy="4" r="1.6" />
    </>
  ),
  // Spec 0213 (Canvas 36 Q4 1 A): a shield with an exclamation mark -- it must block.
  mustblock: (
    <>
      <path
        className="f"
        d="M12 2.5l7.5 3v5.5c0 5.2-3.3 8.8-7.5 10.5-4.2-1.7-7.5-5.3-7.5-10.5V5.5z"
      />
      <path className="k" d="M12 7v6" strokeWidth="2.6" />
      <circle className="kd" cx="12" cy="16.6" r="1.5" />
    </>
  ),
  decayed: (
    <>
      <path
        className="s"
        d="M8 5.5a2.3 2.3 0 1 0-2.6 2.6l1 1 2.6-2.6zM16 18.5a2.3 2.3 0 1 0 2.6-2.6l-1-1-2.6 2.6z"
      />
      <path className="s" d="M9 7.5l3 3-1 1 3 3M15 16.5l-3-3" />
    </>
  ),
  goaded: (
    <>
      <circle className="s" cx="12" cy="12" r="7" />
      <circle className="d" cx="12" cy="12" r="2.6" />
      <path className="s" d="M12 2v4M12 18v4M2 12h4M18 12h4" />
    </>
  ),
  detained: (
    <>
      <path
        className="s"
        d="M7.5 12.5V6.8a1.4 1.4 0 0 1 2.8 0V11M10.3 10.5V5.2a1.4 1.4 0 0 1 2.8 0v5.6M13.1 10.8V6.2a1.4 1.4 0 0 1 2.8 0v6M15.9 11.5V9.4a1.4 1.4 0 0 1 2.8 0v4.4c0 4-2.8 7-6.8 7h-1c-2.8 0-4.6-1.8-5.6-3.8l-1.8-3.3a1.4 1.4 0 0 1 2.4-1.4l1.6 2.2"
      />
    </>
  ),
  nountap: (
    <>
      <path className="s" d="M19 12a7 7 0 1 1-2.1-5" />
      <path className="s" d="M17.5 2.5v4.5H13" />
      <path className="s" d="M4 20L20 4" />
    </>
  ),
  exerted: (
    <>
      <path className="f" d="M12 3c3 4 5 6.5 5 9.5a5 5 0 0 1-10 0C7 9.5 9 7 12 3z" />
      <path className="k" d="M12 16v-4M10 14l2 2 2-2" strokeWidth="1.5" />
    </>
  ),
  lost: (
    <>
      <path
        className="s"
        d="M12 3v5M12 16v5M3 12h5M16 12h5M6.3 6.3l2.8 2.8M14.9 14.9l2.8 2.8M17.7 6.3l-2.8 2.8M9.1 14.9l-2.8 2.8"
      />
      <path className="s" d="M3.5 20.5l17-17" />
    </>
  ),
  borrowed: (
    <>
      <path className="s" d="M3 9h13l-3.5-3.5M21 15H8l3.5 3.5" />
    </>
  ),
  flying: (
    <>
      <path
        className="f"
        d="M3 19c2-6 6-11 18-15-2 5-5 7-8 8 2 .3 4 0 6-1-2 3-5 5-9 5 1 .6 2.4.8 4 .6C11 19 7 20.5 3 19z"
      />
    </>
  ),
  menace: (
    <>
      <circle className="f" cx="7.5" cy="7" r="2.8" />
      <path className="s" d="M2.5 20v-3a5 5 0 0 1 10 0v3" />
      <circle className="f" cx="16.5" cy="7" r="2.8" />
      <path className="s" d="M11.5 20v-3a5 5 0 0 1 10 0v3" />
    </>
  ),
  fear: (
    <>
      <path className="f" d="M11 3a8 8 0 1 0 7.5 11A6.5 6.5 0 0 1 11 3z" />
      <circle className="s" cx="18" cy="18.5" r="2.3" />
      <path
        className="s"
        d="M18 14.2v1.5M18 21.3v1.2M13.8 18.5h1.5M20.8 18.5h1.4M15.3 15.8l1 1M20.7 15.8l-1 1"
      />
    </>
  ),
  intimidate: (
    <>
      <circle className="s" cx="8.5" cy="12" r="6" />
      <circle className="s" cx="15.5" cy="12" r="6" />
      <path className="d" d="M12 7.1a6 6 0 0 1 0 9.8 6 6 0 0 1 0-9.8z" />
    </>
  ),
  shadow: (
    <>
      <g strokeDasharray="2.4 2">
        <circle className="s" cx="15.5" cy="6.5" r="2.8" />
        <path className="s" d="M10.5 20v-3.5a5 5 0 0 1 10 0V20" />
      </g>
      <circle className="f" cx="9" cy="8" r="2.8" />
      <path className="s" d="M4 21v-3a5 5 0 0 1 10 0v3" />
    </>
  ),
  horsemanship: (
    <>
      <path
        className="s"
        d="M8 21l1-6.5-3.5-2.5 2-4.5L11 5l1-2.5 1.5 2.5c4 .8 6.5 4.5 6 9.5l-2.5.3-2.5-2.3-1.5 2V21"
      />
      <circle className="d" cx="13.6" cy="8.6" r="1.1" />
    </>
  ),
  skulk: (
    <>
      <circle className="f" cx="15" cy="9.5" r="6.5" />
      <circle className="kd" cx="13" cy="8.5" r="1" />
      <circle className="kd" cx="17" cy="8.5" r="1" />
      <circle className="s" cx="5.5" cy="17.5" r="3" />
      <path className="s" d="M9.5 21.5h11" />
    </>
  ),
  mountainwalk: (
    <>
      <path className="f" d="M2.5 15.5L9 5l3.5 5.5 2-3 6.5 8z" />
      <path className="s" d="M3.5 20h14M15 17.5l3 2.5-3 2.5" />
    </>
  ),
  forestwalk: (
    <>
      <path className="f" d="M12 2.5L7 9.5h3l-4 6h12l-4-6h3z" />
      <path className="s" d="M3.5 20h14M15 17.5l3 2.5-3 2.5" />
    </>
  ),
  islandwalk: (
    <>
      <path
        className="s"
        d="M2.5 9c2-2 3.5-2 5.5 0s3.5 2 5.5 0 3.5-2 5.5 0M2.5 14c2-2 3.5-2 5.5 0s3.5 2 5.5 0 3.5-2 5.5 0"
      />
      <path className="s" d="M3.5 20h14M15 17.5l3 2.5-3 2.5" />
    </>
  ),
  swampwalk: (
    <>
      <path className="f" d="M5 15.5c0-4 3-8 7-8s7 4 7 8z" />
      <circle className="kd" cx="9.5" cy="12" r="1" />
      <circle className="kd" cx="14.5" cy="12" r="1" />
      <path className="s" d="M3.5 20h14M15 17.5l3 2.5-3 2.5" />
    </>
  ),
  plainswalk: (
    <>
      <circle className="f" cx="12" cy="10" r="3.5" />
      <path
        className="s"
        d="M12 2.5v2M12 15.5v1M4.5 10h2M17.5 10h2M6.7 4.7l1.4 1.4M15.9 4.7l-1.4 1.4"
      />
      <path className="s" d="M3.5 20h14M15 17.5l3 2.5-3 2.5" />
    </>
  ),
  unblockable: (
    <>
      <path
        className="f"
        d="M12 2.5l7.5 3v5.5c0 5.2-3.3 8.8-7.5 10.5-4.2-1.7-7.5-5.3-7.5-10.5V5.5z"
      />
      <path className="k kx" d="M3.5 21L20.5 3" strokeWidth="4.2" />
      <path className="s" d="M3.5 21L20.5 3" />
    </>
  ),
  firststrike: (
    <>
      <path className="f" d="M20 4l-1 4.5-8.5 8.5-3-3L16 5.5z" />
      <path className="s" d="M5.5 12.5l6 6M8 16l-4 4" />
    </>
  ),
  doublestrike: (
    <>
      <path className="f" d="M20 4l-.8 3.6-7.4 7.4-2.4-2.4L16.4 5z" />
      <path
        className="s"
        d="M4 4l.8 3.6 3.4 3.4M14.6 13l1 1M7.2 12.4l4.4 4.4M5.6 17.8l2.4-2.4M16.8 12.4l-4.4 4.4M18.4 17.8L16 15.4"
      />
    </>
  ),
  deathtouch: (
    <>
      <path
        className="f"
        d="M12 3c-4.4 0-7 2.8-7 6.6 0 2.3 1 3.8 2.4 4.7V18h9.2v-3.7c1.4-.9 2.4-2.4 2.4-4.7C19 5.8 16.4 3 12 3z"
      />
      <circle className="kd" cx="9.3" cy="10" r="1.8" />
      <circle className="kd" cx="14.7" cy="10" r="1.8" />
      <path className="s" d="M10 18v3M14 18v3" />
    </>
  ),
  trample: (
    <>
      <path className="s" d="M2.5 12h14M12.5 7l5 5-5 5" />
      <path className="s" d="M20 3v6M20 15v6" />
      <path className="s" d="M22 10.5l-1 .8M22 13.5l-1-.8" />
    </>
  ),
  lifelink: (
    <>
      <path
        className="f"
        d="M12 20.5s-7.5-4.6-7.5-10.3A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.6c0 5.7-7.5 10.3-7.5 10.3z"
      />
      <path className="k" d="M12 10.5v5.5M9.3 13.2h5.4" strokeWidth="1.8" />
    </>
  ),
  infect: (
    <>
      <circle className="s" cx="12" cy="12" r="5.5" />
      <path className="s" d="M12 2.5v19" />
    </>
  ),
  wither: (
    <>
      <path className="f" d="M4 20c0-8 4.5-14 15-15.5C18 13 13 18.5 4 20z" />
      <path className="k" d="M4 20l8-8" strokeWidth="1.4" />
    </>
  ),
  toxic: (
    <>
      <path className="f" d="M12 2.5S5.5 10 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10 12 2.5 12 2.5z" />
      <circle className="kd" cx="12" cy="15" r="2" />
    </>
  ),
  haste: (
    <>
      <path className="f" d="M13.5 2L5 13.5h6.2L10 22l9-12.5h-6.3L13.5 2z" />
    </>
  ),
  vigilance: (
    <>
      <path className="s" d="M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12z" />
      <circle className="f" cx="12" cy="12" r="3" />
    </>
  ),
  reach: (
    <>
      <path className="s" d="M12 21V7M6.5 12.5L12 7l5.5 5.5" />
      <path className="s" d="M3.5 3.5h17" />
    </>
  ),
  defender: (
    <>
      <path className="f" d="M3 5.5h18v14H3z" />
      <path
        className="k"
        d="M3 10.2h18M3 14.8h18M9 5.5v4.7M15 5.5v4.7M6 10.2v4.6M12 10.2v4.6M18 10.2v4.6M9 14.8v4.7M15 14.8v4.7"
        strokeWidth="1.2"
      />
    </>
  ),
  banding: (
    <>
      <path className="s" d="M6 21.5V3" />
      <path className="f" d="M6 4h12l-3 4 3 4H6z" />
    </>
  ),
  bandswith: (
    <>
      <path className="s" d="M4.5 21V4M13.5 21V9" />
      <path className="f" d="M4.5 5h7.5l-2 3 2 3H4.5z" />
      <path className="f" d="M13.5 10H20l-2 3 2 3h-6.5z" />
    </>
  ),
  flanking: (
    <>
      <path className="s" d="M2.5 12h10M9 8l4 4-4 4" />
      <path className="s" d="M16.5 5v14M20.5 5v14" />
    </>
  ),
  paired: (
    <>
      <path className="s" d="M10 14l4-4" />
      <path
        className="s"
        d="M8.8 11.2l-2.3 2.3a3.2 3.2 0 0 0 4.5 4.5l2.3-2.3M15.2 12.8l2.3-2.3A3.2 3.2 0 0 0 13 6l-2.3 2.3"
      />
    </>
  ),
  copy: (
    <>
      <rect className="f" x="8.5" y="7.5" width="11" height="13.5" rx="2" />
      <path className="s" d="M5 16.5V5a2 2 0 0 1 2-2h8.5" />
    </>
  ),
  ring: (
    <>
      <circle className="s" cx="12" cy="14" r="6.5" />
      <circle className="s" cx="12" cy="14" r="3.6" />
      <path className="s" d="M9 5.5L12 3l3 2.5" />
    </>
  ),
  prepared: (
    <>
      <path className="s" d="M12 21v-9" />
      <path className="f" d="M12 14c-4 0-6-3-6-6.5 4 0 6 2.5 6 6.5z" />
      <path className="f" d="M12 12c0-3.5 2-6.5 6-6.5 0 3.5-2.5 6.5-6 6.5z" />
    </>
  ),
  leaves: (
    <>
      <path
        className="s"
        d="M6 3h12M6 21h12M7.5 3c0 5 4.5 6 4.5 9s-4.5 4-4.5 9M16.5 3c0 5-4.5 6-4.5 9s4.5 4 4.5 9"
      />
    </>
  ),
  classlevel: (
    <>
      <path className="f" d="M6 3h12v18l-6-4-6 4z" />
      <path className="k" d="M10 8v5M14 8v5" strokeWidth="1.6" />
    </>
  ),
  chosen: (
    <>
      <path className="f" d="M3 12.5l9.5-9.5H21v8.5L11.5 21z" />
      <circle className="kd" cx="16.5" cy="7.5" r="1.7" />
    </>
  ),
  monstrous: (
    <>
      <path className="s" d="M6 20C8 13 10 8 15 3M10 21c2-6 4-10 9-14M3.5 15C5 11 6.5 8.5 10 5" />
    </>
  ),
  renowned: (
    <>
      <path className="s" d="M7 20C3 16 3 9 6 5M17 20c4-4 4-11 1-15" />
      <path className="s" d="M5 9l-2-1M4.5 13l-2 0M5.5 17l-2 1M19 9l2-1M19.5 13l2 0M18.5 17l2 1" />
      <path
        className="f"
        d="M12 7l1.5 3 3.2.4-2.4 2.2.7 3.2L12 14.3l-3 1.5.7-3.2-2.4-2.2 3.2-.4z"
      />
    </>
  ),
  suspected: (
    <>
      <circle className="s" cx="10" cy="10" r="6" />
      <path className="s" d="M14.5 14.5L21 21" />
      <path className="s" d="M9 8.5a1.6 1.6 0 1 1 2.2 1.6c-.7.3-1.2.8-1.2 1.6M10 13.5v.1" />
    </>
  ),
  saddled: (
    <>
      <path className="f" d="M3 10c3 0 4 3 9 3s6-3 9-3c0 5-4 8-9 8s-9-3-9-8z" />
      <path className="s" d="M7 16v4M17 16v4" />
    </>
  ),
  // Spec 0197 (Decision 69) -- lifted from Canvas 23 (canvas-23-five-statuses.html,
  // its `G` additions): Case solved a case file with a tick; used (exhaust or
  // power-up) an empty battery; harnessed the card's own ∞ with an over-under
  // crossing; a battle's protector a knight's helm with a T-shaped slit.
  casesolved: (
    <>
      <path className="f" d="M2.2 6.2h7.2l2.1 2.4h10.3v12H2.2z" />
      <path className="k" d="M6.9 14.3l3.4 3.3 6.8-6.8" strokeWidth="2.6" />
    </>
  ),
  used: (
    <>
      <path className="f" d="M1.8 6.6h17.6v10.8H1.8z" />
      <path className="f" d="M19.4 9.6h2.8v4.8h-2.8z" />
      <path className="kf" d="M4.1 8.9h13v6.2h-13z" strokeWidth=".2" />
      <path className="d" d="M5.3 10.1h2.3v3.8H5.3z" />
    </>
  ),
  harnessed: (
    <>
      <path
        className="s"
        strokeWidth="3"
        d="M12 12c-2.2-3.1-3.9-4.6-6-4.6a4.6 4.6 0 0 0 0 9.2c2.1 0 3.8-1.5 6-4.6s3.9-4.6 6-4.6a4.6 4.6 0 0 1 0 9.2c-2.1 0-3.8-1.5-6-4.6z"
      />
      <path className="k" d="M10.5 9.95L13.5 14.05" strokeWidth="5.4" strokeLinecap="butt" />
      <path className="s" strokeWidth="3" strokeLinecap="butt" d="M10.1 9.4L13.9 14.6" />
    </>
  ),
  // Spec 0213 (Canvas 36 Q4 2 A): a card inside a circling arrow -- changed for good.
  perpetual: (
    <>
      <path className="s" d="M19.6 8.4A8.4 8.4 0 1 0 20.4 13" strokeWidth="1.8" />
      <path className="d" d="M17.2 4.6l4.6.6-1.6 4.4z" />
      <rect className="f" x="8.6" y="7.4" width="6.8" height="9.2" rx="1" />
      <path className="k" d="M10.4 10h3.2M10.4 12.4h3.2M10.4 14.8h2" strokeWidth="1" />
    </>
  ),
  // Spec 0218 (Canvas 39 Q5 A): a sticker with its corner peeling up.
  sticker: (
    <>
      <path className="f" d="M4 4h16v10.5L14.5 20H4z" />
      <path className="d" d="M14.5 20v-5.5H20z" />
      <path className="k" d="M7.5 9h9M7.5 12.5h5" strokeWidth="1.6" />
    </>
  ),
  protector: (
    <>
      <path className="f" d="M4.5 10.5C4.5 5.8 7.8 3 12 3s7.5 2.8 7.5 7.5V18l-3.2 3H7.7l-3.2-3z" />
      <path className="kf" d="M6.4 9.6h11.2v2.5h-4.3v6.3h-2.6v-6.3H6.4z" strokeWidth=".2" />
      <circle className="kd" cx="8.2" cy="15.6" r=".9" />
      <circle className="kd" cx="15.8" cy="15.6" r=".9" />
    </>
  ),
  sector: (
    <>
      <circle className="s" cx="12" cy="12" r="9" />
      <path className="s" d="M12 12V3M12 12l7.8 4.5M12 12l-7.8 4.5" />
    </>
  ),
  sprocket: (
    <>
      <circle className="f" cx="12" cy="12" r="4" />
      <path
        className="s"
        d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"
      />
    </>
  ),
  more: (
    <>
      <path
        className="s"
        d="M7.5 3.5h10.5a2 2 0 0 1 2 2v1.5h-3.5M7.5 3.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V5.5"
      />
      <path className="s" d="M9 9h5.5M9 12.5h5.5M9 16h3.5" />
    </>
  ),
  attacking: (
    <>
      <path className="f" d="M19 3.5l-.8 4-9 9-3.2-3.2 9-9z" />
      <path className="s" d="M4.5 12.5l7 7M7.5 16.5L3.5 20.5" />
    </>
  ),
  blocking: (
    <>
      <path
        className="f"
        d="M12 2.5l7.5 3v5.5c0 5.2-3.3 8.8-7.5 10.5-4.2-1.7-7.5-5.3-7.5-10.5V5.5z"
      />
    </>
  ),
  // Spec 0254 (Decision 120, Canvas 51 D) -- the owner's Tapped.svg, the tap
  // symbol printed on cards: an ivory card turned on its corner, the arrow cut
  // in it dark.
  tapped: (
    <>
      <path
        className="f"
        d="M11.85 22.65C11.08 23.43 9.81 23.43 9.04 22.65L1.35 14.96C.57 14.19 .57 12.92 1.35 12.15L12.15 1.34C12.93 .57 14.19 .57 14.96 1.34L22.66 9.04C23.43 9.81 23.43 11.07 22.66 11.85Z"
        strokeWidth=".4"
      />
      <path
        className="kd"
        d="M20.22 13.89H11.58L14.75 11.64C13.57 10.7 12.21 10.24 10.67 10.24C9.9 10.24 9.37 10.39 9.09 10.68C8.8 10.97 8.66 11.51 8.66 12.28C8.66 14.41 9.76 16.68 11.95 19.09L9.45 21.62C6.55 18.09 5.1 14.93 5.1 12.15C5.1 10.49 5.6 9.17 6.61 8.18C7.61 7.2 8.95 6.71 10.61 6.71C12.64 6.71 14.85 7.48 17.24 9.02L19.1 5.86Z"
      />
    </>
  ),
  // Spec 0216 (Decision 91 Q4 A) -- the "seen" eye: an ivory eye with a dark
  // pupil cut in it (spec 0070's eye, bigger, no ring).
  seen: (
    <>
      <path
        className="f"
        d="M1.5 12S5.3 5.5 12 5.5 22.5 12 22.5 12 18.7 18.5 12 18.5 1.5 12 1.5 12z"
      />
      <circle className="kf" cx="12" cy="12" r="3.6" strokeWidth=".4" />
      <circle className="d" cx="13.2" cy="10.8" r="1" />
    </>
  ),
  // Spec 0227 (Decision 98 S4 A, Canvas 41) -- the pile fan's marks as ivory
  // emblems: foretold the seen eye, plotted a clock, an ability usable from
  // there its bolt (spec 0087's pictures, off the gold square).
  foretold: (
    <>
      <path
        className="f"
        d="M1.5 12S5.3 5.5 12 5.5 22.5 12 22.5 12 18.7 18.5 12 18.5 1.5 12 1.5 12z"
      />
      <circle className="kf" cx="12" cy="12" r="3.6" strokeWidth=".4" />
      <circle className="d" cx="13.2" cy="10.8" r="1" />
    </>
  ),
  plotted: (
    <>
      <circle className="s" cx="12" cy="12" r="8.6" />
      <path className="s" d="M12 6.6V12l3.8 2.6" />
    </>
  ),
  usable: (
    <>
      <path className="f" strokeWidth="1" d="M13.5 2.5 5 13.5h6l-1.5 8 8.5-11h-6z" />
    </>
  ),
};

/** Protection from a name or everything: the shield with a dark ring. */
export const PRO_ANY: ReactNode = (
  <>
    <path
      className="f"
      d="M12 2.5l7.5 3v5.5c0 5.2-3.3 8.8-7.5 10.5-4.2-1.7-7.5-5.3-7.5-10.5V5.5z"
    />
    <circle className="k" cx="12" cy="11.5" r="3.6" strokeWidth="1.6" />
  </>
);

/**
 * Spec 0220 (Phase 12 Decision 95 S1 A, Canvas 40) -- hexproof's hexagon and
 * its slash, without the round in its middle: "hexproof from black" holds the
 * black mana symbol there instead (sigils.tsx), as protection from red holds
 * red.
 */
export const HEX_FRAME: ReactNode = (
  <>
    <path className="f" d="M12 2L20.66 7V17L12 22L3.34 17V7Z" />
    <path className="k kx" d="M6.2 17.8L17.8 6.2" strokeWidth="3.6" />
    <path className="s" d="M6.2 17.8L17.8 6.2" strokeWidth="1.5" />
  </>
);

/** What a protection or hexproof sigil names, when it is not a colour (spec 0220). */
export type Holds = "creatures" | "artifacts" | "everything";

/** A regular polygon's path round (cx, cy): [n] points alternating radii [r1], [r2]. */
function star(n: number, r1: number, r2: number, cx: number, cy: number, turn = -90): string {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? r1 : r2;
    const a = ((turn + (i * 180) / n) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
}

/** A gear's path round (cx, cy): [teeth] square teeth from [inner] out to [outer]. */
function gear(teeth: number, inner: number, outer: number, cx: number, cy: number): string {
  const pts: string[] = [];
  const step = 360 / teeth;
  const at = (r: number, deg: number) => {
    const a = (deg * Math.PI) / 180;
    return `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  };
  for (let i = 0; i < teeth; i++) {
    const d = i * step - 90;
    pts.push(at(inner, d - step * 0.5), at(inner, d - step * 0.22));
    pts.push(at(outer, d - step * 0.18), at(outer, d + step * 0.18));
    pts.push(at(inner, d + step * 0.22));
  }
  return `M${pts.join("L")}Z`;
}

/**
 * Spec 0220 (Decision 95 S1 A) -- the dark cut pictures a sigil holds in its
 * middle, round (12, [cy]) on the 24 box: a claw for creatures, a gear for
 * artifacts, a star for everything. Cut into the ivory shield or hexagon,
 * as protection's empty shield had its dark ring.
 */
export function holdsPicture(holds: Holds, cy: number): ReactNode {
  switch (holds) {
    case "creatures":
      return (
        <path
          className="k bf-holds"
          data-holds="creatures"
          d={`M9.2 ${cy + 3.6}Q8.6 ${cy} 10.6 ${cy - 4}M12 ${cy + 4}Q11.4 ${cy} 13.4 ${cy - 4.2}M14.8 ${cy + 3.6}Q14.2 ${cy} 16.2 ${cy - 3.6}`}
          strokeWidth="1.5"
        />
      );
    case "artifacts":
      return (
        <>
          <path
            className="kf bf-holds"
            data-holds="artifacts"
            d={gear(8, 3.3, 4.7, 12, cy)}
            strokeWidth=".3"
          />
          <circle className="d" cx="12" cy={cy} r="1.5" />
        </>
      );
    case "everything":
      return (
        <path
          className="kf bf-holds"
          data-holds="everything"
          d={star(5, 4.9, 2, 12, cy)}
          strokeWidth=".3"
        />
      );
  }
}
