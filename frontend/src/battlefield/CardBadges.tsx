// Spec 0076 (owner 2026-11-12, option A on the canvas counters-1112) --
// counters and the Ring-bearer as pictures. A round badge with a picture
// and a number is something you count (one per kind of counter, the number
// always shown, "1" too); a gold-rimmed square is something the card is
// (the Ring-bearer: a gold ring, no number). They stack upward from the
// card's lower-left corner, the strip a crowded row still shows. Four or
// more kinds: the first three, then a grey "··· N" for the rest. Pointing
// says spec 0045's words; the close-up keeps them too. The pictures and
// colours are the canvas's, exactly; colour always comes with a picture.

import { sameProps } from "./sameProps";
import { memo, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { counterWords } from "./Board";
import { columnSigils, sortMarks, type CardMark, type ColumnFacts } from "./marks";
import { SHIELD, SIGILS } from "./sigils";
import {
  noteOf,
  Sigil,
  SIGIL_H,
  SigilNote,
  sigilH,
  stripPlace,
  tapPlace,
  useSigilPointing,
  type NoteText,
} from "./SigilParts";
import { SigilTile } from "./SigilTile";
import { pointerFoot } from "./TargetPointer";
import {
  BADGE_GROW_MS,
  BADGE_OUT_MS,
  BADGE_POP_MS,
  useBadgeChanges,
  type Playing,
} from "./sizeTicks";
import { paced } from "./motion";
import { onLifeClocks, preventedBlowIn } from "./lifeTicks";
import { capital } from "../words";
import { Hourglass } from "../Hourglass";
import { COLOUR, tint } from "./colours";
import { SHADOW, T } from "./lookValues";

const W = COLOUR.white;

/** The canvas's pictures (G), on a 20x20 box (the ring on 24x24). */
const GLYPH: Record<string, ReactNode> = {
  up: (
    <path
      d="M4 13.5 L10 6.5 L16 13.5"
      fill="none"
      stroke={W}
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  down: (
    <path
      d="M4 6.5 L10 13.5 L16 6.5"
      fill="none"
      stroke={W}
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  bolt: <path d="M11.5 1.5 L4 11 H9 L8 18.5 L16 8.5 H11 Z" fill={W} />,
  shield: <path d="M10 2 L17 4.8 V10 C17 14 14 16.8 10 18 C6 16.8 3 14 3 10 V4.8 Z" fill={W} />,
  stun: (
    <path
      d="M10 1.5 L11.9 8.1 L18.5 10 L11.9 11.9 L10 18.5 L8.1 11.9 L1.5 10 L8.1 8.1 Z"
      fill={COLOUR.gold6}
    />
  ),
  oil: (
    <path
      d="M10 2 C10 2 4.2 9.2 4.2 13 A5.8 5.8 0 0 0 15.8 13 C15.8 9.2 10 2 10 2 Z"
      fill={COLOUR.violet88}
    />
  ),
  lore: (
    <path
      d="M2.5 4.5 H8.5 C9.6 4.5 10 5.3 10 5.3 C10 5.3 10.4 4.5 11.5 4.5 H17.5 V15.5 H11.5 C10.4 15.5 10 16.3 10 16.3 C10 16.3 9.6 15.5 8.5 15.5 H2.5 Z M10 5.3 V16.3"
      fill={W}
      stroke={COLOUR.orange36}
      strokeWidth="1"
    />
  ),
  more: (
    <>
      <circle cx="4.5" cy="10" r="2.2" fill={W} />
      <circle cx="10" cy="10" r="2.2" fill={W} />
      <circle cx="15.5" cy="10" r="2.2" fill={W} />
    </>
  ),
};

/** The kinds drawn (the canvas's KIND): colour, picture, and whether it
 * changes power/toughness (those come first). */
export const COUNTER_KIND: Record<string, { colour: string; glyph: string; pt?: boolean }> = {
  P1P1: { colour: COLOUR.green57, glyph: "up", pt: true },
  M1M1: { colour: COLOUR.red47, glyph: "down", pt: true },
  CHARGE: { colour: COLOUR.blue50, glyph: "bolt" },
  SHIELD: { colour: COLOUR.slate63, glyph: "shield" },
  STUN: { colour: COLOUR.gold75d, glyph: "stun" },
  OIL: { colour: COLOUR.mauve37, glyph: "oil" },
  LORE: { colour: COLOUR.gold56, glyph: "lore" },
  TIME: { colour: COLOUR.teal58, glyph: "time" },
};
/** Any other kind: grey, with its name as a word (spec 0182; its first letters before). */
export const OTHER_COLOUR = COLOUR.grey43;

/**
 * Spec 0182 (Decision 50 D4) -- a rare kind's word on its badge: its name as
 * players say it, the first word only ("quest", "experience", "ice").
 */
export function counterWord(name: string): string {
  // Board's counterName, without importing the Board: "P2P2" is "+2/+2".
  const pt = /^([PM])(\d+)([PM])(\d+)$/.exec(name);
  if (pt) return `${pt[1] === "P" ? "+" : "-"}${pt[2]}/${pt[3] === "P" ? "+" : "-"}${pt[4]}`;
  return name.replaceAll("_", " ").toLowerCase().trim().split(/\s+/)[0] ?? "";
}
/** Past this many kinds, the rest fold into "··· N" (spec 0076 item 2). */
export const SHOWN_KINDS = 3;

function Glyph({ name }: { name: string }) {
  const kind = COUNTER_KIND[name];
  // Spec 0182 -- a rare kind: its word, not two letters.
  if (!kind) return <span className="bf-badge-word">{counterWord(name)}</span>;
  // Spec 0157 -- the time counter's hourglass is the canvas's "B: glass
  // only", with gradients of its own (on a 24x24 box).
  if (kind?.glyph === "time") return <Hourglass />;
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      {kind ? (
        GLYPH[kind.glyph]
      ) : (
        <text
          x="10"
          y="14"
          textAnchor="middle"
          style={{ fontFamily: "var(--pa-display)" }}
          fontWeight="800"
          fontSize="9.5"
          fill={W}
        >
          {name.slice(0, 2)}
        </text>
      )}
    </svg>
  );
}

/**
 * Spec 0079 -- the copy mark's picture: two overlapping cards, gold (the
 * canvas copies-1112's). A gold-rimmed square, as the Ring-bearer's: a copy
 * is something the card is.
 */
export const TWIN = (
  <svg viewBox="0 0 20 20" aria-hidden="true">
    <rect
      x="2.5"
      y="5"
      width="9"
      height="12"
      rx="1.5"
      fill="none"
      stroke={COLOUR.gold83}
      strokeWidth="1.8"
    />
    <rect
      x="8.5"
      y="2.5"
      width="9"
      height="12"
      rx="1.5"
      fill={COLOUR.moss3}
      stroke={COLOUR.gold83}
      strokeWidth="1.8"
    />
  </svg>
);

/**
 * Spec 0083 (owner 2026-11-13, canvas gaps-polish-1113, 18 B) -- two more
 * "something the card is" squares, on a spell's stack card: split second (a
 * stopwatch) and can't be countered (a seal with a tick). The canvas's.
 */
export const STOPWATCH = (
  <svg viewBox="0 0 20 20" aria-hidden="true">
    <circle cx="10" cy="11" r="6.5" fill="none" stroke={COLOUR.gold83} strokeWidth="1.8" />
    <path
      d="M10 11 V7.5 M8 2.5 H12 M10 2.5 V4.5"
      stroke={COLOUR.gold83}
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);
export const SEAL = (
  <svg viewBox="0 0 20 20" aria-hidden="true">
    <path
      d="M10 2 L12 4.2 L15 3.8 L15.4 6.8 L18 8.4 L16.6 11 L17.6 13.8 L14.8 14.8 L13.6 17.6 L10.8 16.6 L10 16.8 L7.2 17.6 L6 14.8 L3.2 13.8 L4.2 11 L2.8 8.4 L5.4 6.8 L5.8 3.8 L8.8 4.2 Z"
      fill="none"
      stroke={COLOUR.gold83}
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M6.8 10.2 L9 12.4 L13.4 7.8"
      fill="none"
      stroke={COLOUR.gold83}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Spec 0080 (owner 2026-11-12, canvas survive-1112) -- three more "something
 * the card is" squares, the canvas's pictures exactly: phased out (two cards,
 * one dashed, pale blue: Q2 A), a regeneration shield (a green shield with a
 * tick: Q3 B), indestructible (a gold hexagon in a hexagon: Q4b F1's mark at
 * rest).
 */
export const PHASED = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect
      x="3"
      y="6"
      width="11"
      height="14"
      rx="2"
      fill="none"
      stroke={COLOUR.blue82b}
      strokeWidth="1.8"
      strokeDasharray="2.6 2"
    />
    <rect
      x="9"
      y="3"
      width="11"
      height="14"
      rx="2"
      fill={tint(COLOUR.blue82b, 0.267)}
      stroke={COLOUR.blue94}
      strokeWidth="1.6"
    />
  </svg>
);
export const REGEN_SHIELD = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M12 2 L20 5 V11 C20 16.5 16.5 20.5 12 22 C7.5 20.5 4 16.5 4 11 V5 Z"
      fill={COLOUR.green36}
      stroke={COLOUR.white}
      strokeWidth="1.6"
    />
    <path d="M8 12 L11 15 L16 9" fill="none" stroke={COLOUR.green90} strokeWidth="2" />
  </svg>
);

type Counter = { name: string; count: number };

/** The badges' order (the canvas's): +1/+1 and -1/-1 first, then the most. */
export function badgeOrder(counters: readonly Counter[]): Counter[] {
  const pt = (c: Counter) => (COUNTER_KIND[c.name]?.pt ? 1 : 0);
  return (
    counters
      // Loyalty, and a battle's defense (spec 0182, Decision 50 D4), are its bottom bar's number.
      .filter((c) => c.name !== "LOYALTY" && c.name !== "DEFENSE")
      .slice()
      .sort((a, b) => pt(b) - pt(a) || b.count - a.count)
  );
}

export const BADGE_H = 0.15;
/** A sigil's share of the card's height (spec 0085's square; never under 20 px: SigilParts' sigilH). */
export const MARK_H = SIGIL_H;

/**
 * Where badges may stand, in fractions of the card's height measured up
 * from its bottom edge. Spec 0076 item 5: a badge never sits under (or
 * over) anything else on the card -- the bars, the x N, a land's mana
 * symbols, the middle strip (spec 0178: the attacking, blocking and tapped
 * sigils where the words were), the zZz or the haste sigil in its place.
 * Each band below is that mark's box (battlefield.css), padded for its 1px
 * borders at the smallest card.
 */
export const BADGE_GAP = 0.018;
/** Above the bottom bar (0.132). */
export const BADGE_FLOOR = 0.15;
/** Above a land's mana pill (bottom 18%, 0.17 tall + its border). */
export const BADGE_FLOOR_MANA = 0.39;
/** Below the name bar (0.132). */
export const BADGE_ROOF = 0.86;
/**
 * The roof on a card drawn [drawnH] px tall. The column stands in the
 * card's padding box, its 2 px of borders shorter than the card, so its top
 * clears the name bar (0.132) only below 1 - 0.132 - 2/H: under 250 px
 * that is below BADGE_ROOF. It did not matter while the column never
 * reached its roof; spec 0178's 20 px sigils fill it on a shrunk card (90
 * px, the 200-permanent board at 1920x947), and the "+N" met the name bar
 * (CI run 48819142537; F-0076-D).
 */
export function badgeRoof(drawnH: number | undefined): number {
  if (drawnH === undefined || !(drawnH > 0)) return BADGE_ROOF;
  return Math.min(BADGE_ROOF, 1 - 0.132 - 2 / drawnH);
}
/**
 * Spec 0211 (Decision 85) -- the roof on a tapped card drawn [drawnH] px
 * tall: below the tap mark's foot (SigilParts.tapPlace). On a card 100 px
 * and taller that foot is on the name bar's, so badgeRoof already keeps
 * below it; on a smaller one (90 px, 1920x947 Compact) the 20 px sigil
 * reaches up to 2 px lower, and the column's top steps down with it.
 */
export function tapRoof(drawnH: number | undefined): number {
  if (drawnH === undefined || !(drawnH > 0)) return 1;
  const h = sigilH(drawnH);
  const at = tapPlace(h, false);
  // The column stands in the padding box (1 px border): its top in the
  // card's box is drawnH - 1 - roof * drawnH.
  return 1 - 1 / drawnH - (at.top + h);
}
/**
 * Spec 0212 (Decision 86 F-B) -- the roof on a card wearing the target
 * pointer inside it, drawn [drawnH] px tall: below the pointer's foot
 * (TargetPointer.pointerFoot, the share included), by the column's own gap.
 * The column stands in the padding box (1 px border), as tapRoof's.
 */
export function pointerRoof(drawnH: number | undefined, share = false): number {
  if (drawnH === undefined || !(drawnH > 0)) return 1;
  return 1 - 1 / drawnH - pointerFoot(drawnH, share) - BADGE_GAP;
}
/** Below a pile's x N (top 0.155, about 0.12 tall at the smallest card). */
export const BADGE_ROOF_PILE = 0.72;
/** Spec 0178 -- the middle strip, centred: a sigil's height (badges keep BADGE_GAP above). */
export function stateBand(h: number = MARK_H): readonly [number, number] {
  return [0.5 - h / 2, 0.5 + h / 2];
}
export const STATE_BAND: readonly [number, number] = stateBand();
/** The zZz's box (top 0.145, 0.27 tall): above the middle strip (spec 0092; spec 0178 raised
 *  it 0.005 so the strip's sigils clear it); haste stands in it. */
export const ZZZ_BAND: readonly [number, number] = [0.585, 0.855];
/** A sector or sprocket word (top 38%, 0.1 tall + borders): gone since spec 0178 (they are sigils). */
export const ZONE_BAND: readonly [number, number] = [0.5, 0.635];
/**
 * Spec 0178 (Standard 6 item 3; the catalog's Akroma example) -- ONE left
 * column: what does not fit up it folds into the "+N" at its top, never a
 * second column to the right.
 */
export const BADGE_COLUMNS = 1;

export interface BadgeRoom {
  pile: boolean;
  mana: boolean;
  /** The middle strip is drawn (attacking, blocking, tapped). */
  state: boolean;
  /**
   * Spec 0178 -- how many sigils the strip holds. Known, the column steps
   * over the strip only where it really overlaps it (stripPlace: a sigil
   * clears it, a counter's wider badge may not); unknown, everywhere.
   */
  stripN?: number;
  /** Spec 0256 -- how much of the card shows, from its left, in an overlapped row. */
  shown?: number;
  /** The zZz, or haste in its place. */
  zzz: boolean;
  /** A sector or sprocket word (none since spec 0178). */
  zone?: boolean;
  /** Spec 0211 -- tapped: the column's top keeps below the tap mark (tapRoof). */
  tapped?: boolean;
  /**
   * Spec 0212 -- the target pointer stands inside the card, under its name
   * (with the divided-damage share): the column's top keeps below it
   * (pointerRoof).
   */
  pointer?: { share: boolean } | undefined;
  /** The sigils' share of the card's height (sigilH), for the middle strip's band. */
  sigilH?: number;
  /** The column's top on this card (badgeRoof); BADGE_ROOF when not known. */
  roof?: number;
}

/**
 * Each item's column and height off the bottom: up the column from the
 * floor, stepping over every band. Null when they do not all fit in it
 * (BADGE_COLUMNS, one since spec 0178). [wide] marks the items wider than a
 * sigil (a counter's badge, its picture and number): spec 0178 steps over
 * the middle strip only for what really overlaps it.
 */
export function placeBadges(
  heights: readonly number[],
  room: BadgeRoom,
  wide: readonly boolean[] = [],
): { column: number; y: number }[] | null {
  const floor = room.mana ? BADGE_FLOOR_MANA : BADGE_FLOOR;
  const roof = room.pile ? BADGE_ROOF_PILE : (room.roof ?? BADGE_ROOF);
  const others = [...(room.zzz ? [ZZZ_BAND] : []), ...(room.zone ? [ZONE_BAND] : [])];
  const strip = room.state ? stateBand(room.sigilH) : null;
  const sigilClears =
    room.stripN !== undefined && stripPlace(room.stripN, room.sigilH ?? MARK_H, room.shown).clears;
  const out: { column: number; y: number }[] = [];
  let column = 0;
  let next = floor;
  for (const [i, h] of heights.entries()) {
    const bands = strip && !(sigilClears && !wide[i]) ? [strip, ...others] : others;
    for (;;) {
      let y = next;
      for (let moved = true; moved;) {
        moved = false;
        for (const [a, b] of bands)
          if (y < b && y + h > a) {
            y = b;
            moved = true;
          }
      }
      if (y + h <= roof + 1e-9) {
        out.push({ column, y });
        next = y + h + BADGE_GAP;
        break;
      }
      if (next === floor) return null; // not even one fits in a column
      column += 1;
      if (column >= BADGE_COLUMNS) return null;
      next = floor;
    }
  }
  return out;
}

/**
 * Spec 0178 (Decision 50, "too many fold into a +N") -- which go first when
 * the column is full: "more abilities", then what it is, then combat, then
 * can't / must; protection and survival fold last. Lower folds first;
 * inside a rank, the higher on the card first. Counters (group 1) are not
 * sigils and never fold (the coordinator's ruling, 2026-12-11): they always
 * stand at the column's foot. Their rank here is only a last resort, for a
 * card with no room even for its counters and the "+N".
 */
export const FOLD_RANK: Readonly<Record<number, number>> = Object.freeze({
  6: 0,
  5: 1,
  4: 2,
  3: 3,
  2: 4,
  1: 5,
});

/**
 * The column, folded to fit: which items stay (in order, bottom up), and
 * where each stands, with the "+N" last (at the top) when any folded.
 * [extra] are items already folded (a fourth kind of counter and on). When
 * not even one item fits beside the "+N", only the "+N" stands.
 */
export function fitColumn(
  items: readonly { h: number; group: number }[],
  room: BadgeRoom,
  moreH: number,
  extra = 0,
): { keep: boolean[]; placed: { column: number; y: number }[]; folded: number; lone?: boolean } {
  const keep = items.map(() => true);
  const order = items
    .map((_, i) => i)
    .sort((a, b) => FOLD_RANK[items[a]!.group]! - FOLD_RANK[items[b]!.group]! || b - a);
  for (let next = 0; ; next++) {
    const shown = items.filter((_, i) => keep[i]);
    const folded = items.length - shown.length + extra;
    const placed = placeBadges(
      [...shown.map((s) => s.h), ...(folded > 0 ? [moreH] : [])],
      room,
      shown.map((s) => s.group === 1),
    );
    if (placed && shown.length > 0) return { keep, placed, folded };
    if (next >= order.length) {
      // Spec 0258 item 22 (Decision 125) -- room for one mark (or less): the
      // first one (the last to fold) where the "…" would stand, never a lone
      // "…"; its note names the rest.
      const first = order[order.length - 1]!;
      const at = placeBadges([items[first]!.h], room, [items[first]!.group === 1]) ??
        placeBadges([moreH], room) ?? [{ column: 0, y: BADGE_FLOOR }];
      return { keep: items.map((_, i) => i === first), placed: at, folded: folded - 1, lone: true };
    }
    keep[order[next]!] = false;
  }
}

/**
 * Spec 0085 -- a sigil that has just ended (the turn's end took the trample
 * away): drawn where it stood until it has shrunk away (0078's leaving
 * look), then gone. `key` is this leaving's own (one per round).
 */
export interface GoneMark {
  key: string;
  mark: CardMark;
  /** ms from now until it starts to shrink (with the round's other changes). */
  delay: number;
}

/** Spec 0085 -- a sigil shrinks away over this long (the canvas's 0.35 s). */
export const MARK_OUT_MS = paced(T[350]);

/** One piece of the column: a counter badge or a sigil, what pointing says, what it folds into. */
interface ColumnItem {
  key: string;
  h: number;
  group: number;
  node: ReactNode;
  note: NoteText;
}

/**
 * A permanent's left column, or nothing: its counters (round badges, spec
 * 0076) and its sigils in the fixed order (spec 0178), up from the lower
 * left. Loyalty is not one: it is the planeswalker's number in the bottom
 * bar (`figure`), unchanged.
 */
function CardBadgesView({
  card,
  pile,
  room,
  artUrl,
  gone,
  onGone,
  drawnH,
}: {
  card: {
    /** Spec 0078 -- its id: a change to its counters plays on its badges. */
    id?: string;
    /** Spec 0187 -- its name: a counter from its own ability says so. */
    name?: string;
    counters?: readonly Counter[];
    counterFrom?: readonly { counter: string; added: number; from: string }[] | undefined;
    /** Spec 0082 -- prepared: the spell's picture in its sigil. */
    prepared?: { id: string; name: string; art: string | null; crop: string | null } | undefined;
  } & ColumnFacts;
  /** Spec 0082 -- a picture's address (the prepared spell's). */
  artUrl?: ((art: string) => string) | undefined;
  /** A pile: its cards are identical, counters included -- "on each". */
  pile: boolean;
  /** What else is on the card, which the badges keep clear of. */
  room: BadgeRoom;
  /** Spec 0085 -- its sigils that have just ended, shrinking away. */
  gone?: readonly GoneMark[] | undefined;
  /** Spec 0085 -- one of them has gone. */
  onGone?: ((key: string) => void) | undefined;
  /** Spec 0178 -- how tall the card is drawn, in pixels: its sigils never go under 20 px. */
  drawnH?: number | undefined;
}) {
  // Spec 0078 (2 A, 8 B) -- a counter taken off for good: its badge stays,
  // with the number it had, until it has shrunk away.
  const changes = useBadgeChanges(card.id ?? "");
  const leaving: Counter[] = [];
  for (const p of card.id ? changes : [])
    for (const b of p.change.badges)
      if (b.to === 0 && p.wait + BADGE_OUT_MS > 0 && !card.counters?.some((c) => c.name === b.name))
        leaving.push({ name: b.name, count: b.from });
  // Spec 0254 item 7 -- a badge's number changes as its change plays (when
  // the effect reaches the card), with its pop, never before.
  const shownCount = (c: Counter): number => {
    let next: { wait: number; from: number } | null = null;
    for (const p of card.id ? changes : [])
      for (const b of p.change.badges)
        if (b.name === c.name && b.from > 0 && p.wait > 0 && (!next || p.wait < next.wait))
          next = { wait: p.wait, from: b.from };
    return next ? next.from : c.count;
  };
  const ref = useRef<HTMLSpanElement>(null);
  const { pointed, on } = useSigilPointing();
  useLayoutEffect(() => {
    if (!ref.current) return;
    playBadges(ref.current, card.id ? changes : []);
    playGone(ref.current, gone ?? [], onGone);
  });
  // Spec 0178 -- its sigils in the fixed order, with those just ended (spec 0085).
  const now = columnSigils(card);
  // Spec 0182 (Standard 6 item 10) -- a keyword counter its sigil shows is not a badge too.
  const onSigil = new Set(now.flatMap((m) => (m.kwCounter ? [m.kwCounter] : [])));
  const kinds = badgeOrder([...(card.counters ?? []), ...leaving]).filter(
    (c) => !onSigil.has(c.name),
  );
  const ending = (gone ?? []).filter((g) => !now.some((m) => m.key === g.mark.key));
  const sigils = sortMarks([...now, ...ending.map((g) => g.mark)]);
  if (kinds.length === 0 && sigils.length === 0) return null;
  const h = sigilH(drawnH);
  const place: BadgeRoom = {
    ...room,
    sigilH: h,
    roof: Math.min(
      badgeRoof(drawnH),
      room.tapped ? tapRoof(drawnH) : 1,
      room.pointer ? pointerRoof(drawnH, room.pointer.share) : 1,
    ),
  };
  const counterWordsOf = (c: Counter) =>
    counterWords({ name: card.name, counters: [c], counterFrom: card.counterFrom }, pile).join(
      ". ",
    );
  const counterItem = (c: Counter): ColumnItem => ({
    key: `counter:${c.name}`,
    h: BADGE_H,
    group: 1,
    note: { title: capital(counterWordsOf(c)) },
    node: (
      <span
        className="bf-badge"
        data-counter={c.name}
        data-leaving={leaving.some((l) => l.name === c.name) ? "true" : undefined}
        style={{ ["--k" as string]: COUNTER_KIND[c.name]?.colour ?? OTHER_COLOUR }}
      >
        <span className={COUNTER_KIND[c.name] ? "bf-badge-g" : "bf-badge-g bf-badge-g-word"}>
          <Glyph name={c.name} />
        </span>
        <span className="bf-badge-n">{shownCount(c)}</span>
      </span>
    ),
  });
  const sigilItem = (m: CardMark): ColumnItem => {
    const leavingNow = ending.some((g) => g.mark.key === m.key);
    let node: ReactNode;
    if (m.sigil === "prevent")
      node = <PreventSquare id={card.id} n={card.preventNext ?? 0} used={card.preventUsed} />;
    else if (m.sigil === "prepared" && card.prepared) {
      // Spec 0082 -- the prepared spell's picture (its art crop, else the
      // card; the sprout without one) in its sigil.
      const art = card.prepared.crop ?? card.prepared.art;
      node = (
        <Sigil mark={m} leaving={leavingNow} markOf={card.prepared.id}>
          {art && artUrl ? <img src={artUrl(art)} alt="" /> : undefined}
        </Sigil>
      );
    } else node = <Sigil mark={m} leaving={leavingNow} />;
    return { key: m.key, h, group: SIGILS[m.sigil].group ?? 5, note: noteOf(m), node };
  };
  const shownKinds = kinds.slice(0, SHOWN_KINDS);
  const extraKinds = kinds.slice(SHOWN_KINDS);
  const all: ColumnItem[] = [...shownKinds.map(counterItem), ...sigils.map(sigilItem)];
  const fit = fitColumn(all, place, h, extraKinds.length);
  const foldedItems = [...all.filter((_, i) => !fit.keep[i]), ...extraKinds.map(counterItem)];
  const items = all
    .filter((_, i) => fit.keep[i])
    .map((item) =>
      fit.lone
        ? { ...item, note: { ...item.note, also: foldedItems.map((i) => i.note.title) } }
        : item,
    );
  if (fit.folded > 0 && !fit.lone)
    items.push({
      key: "more",
      h,
      group: 6,
      // Spec 0257 (Decision 124) -- a "…" mark, no count; its note names each.
      note: {
        title: "Also on this card",
        list: foldedItems.map((i) => i.note.title),
      },
      node: (
        <span className="bf-badge bf-badge-more" data-counter="more">
          <svg className="bf-badge-dots" viewBox="0 0 24 24">
            <circle cx="5" cy="12" r="2.6" />
            <circle cx="12" cy="12" r="2.6" />
            <circle cx="19" cy="12" r="2.6" />
          </svg>
        </span>
      ),
    });
  // A column is a flex column from the bottom; each item's margin below
  // puts it at its height (column-reverse: the first item is the lowest).
  const columns: (ColumnItem & { below: number })[][] = [];
  items.forEach((item, n) => {
    const at = fit.placed[n] ?? { column: 0, y: BADGE_FLOOR };
    const col = (columns[at.column] ??= []);
    col.push({ ...item, below: at.y - lastTop(col) });
  });
  return (
    <span
      ref={ref}
      className="bf-badges"
      style={{ ["--sigil-h" as string]: h.toFixed(4) }}
      data-badges={kinds.length + sigils.length}
      data-folded={fit.folded > 0 ? fit.folded : undefined}
    >
      {columns.map((col, c) => (
        <span key={c} className="bf-badge-col">
          {col.map((item) => (
            <span
              key={item.key}
              className="bf-badge-at"
              data-note={item.note.title}
              style={{ marginBottom: `calc(var(--card-h) * ${item.below.toFixed(4)})` }}
              {...on(item.note)}
            >
              {item.node}
            </span>
          ))}
        </span>
      ))}
      {pointed && <SigilNote anchor={pointed.el} note={pointed.note} />}
    </span>
  );
}

export const CardBadges = memo(CardBadgesView, sameProps);

/** Spec 0101, row 7 -- when the count starts ticking after the board arrives (a resolving spell's blow, plus a beat), and each step. */
export const PREVENT_TICK_AT_MS = paced(T[430]);
export const PREVENT_STEP_MS = T[100]; // not paced: a wait (spec 0106)

/**
 * Spec 0101, row 7 -- the square, and its count ticking down when used (CSS
 * on the board's arrival; compositor-only). Spec 0125: the tick starts as
 * the blow lands -- in a fight, at its moment on the fight clock (the same
 * moment the creature's damage shows; lifeTicks' preventedBlowIn, read again
 * when the board's fight clock starts after this square is drawn, before
 * the frame is painted); for a resolving spell, PREVENT_TICK_AT_MS.
 */
function PreventSquare({
  id,
  n,
  used,
}: {
  id?: string | undefined;
  n: number;
  used?: { from: number; to: number } | undefined;
}) {
  const start = usePreventStart(id, used);
  const steps = used
    ? Array.from({ length: used.from - used.to + 1 }, (_, i) => used.from - i)
    : [n];
  const goneAt = used && used.to === 0 ? start + steps.length * PREVENT_STEP_MS : null;
  return (
    <span
      className="bf-mark bf-sigil bf-rim-ice bf-mark-prevent"
      data-mark="prevent-next"
      data-sigil="prevent"
      data-rim="ice"
      data-prevent={used ? used.to : n}
      data-used={used ? "true" : undefined}
      style={goneAt !== null ? { ["--gone-at" as string]: `${goneAt}ms` } : undefined}
    >
      {/* Spec 0178 -- the shield sigil, its count ticking inside (spec 0101 row 7);
          spec 0193 -- in its tile, the ivory shield, the count dark on it. */}
      <SigilTile mode="card" id="prevent" body={<path className="f" d={SHIELD} />} />
      {steps.map((k, i) => (
        <span
          key={k}
          className="bf-prevent-n bf-prevent-step"
          style={
            used
              ? {
                  ["--step-at" as string]: `${i === 0 ? 0 : start + (i - 1) * PREVENT_STEP_MS}ms`,
                  ["--step-ms" as string]: `${i === 0 ? start : PREVENT_STEP_MS}ms`,
                }
              : undefined
          }
        >
          {k}
        </span>
      ))}
    </span>
  );
}

/**
 * Spec 0125 -- when a used square's tick starts, from the moment it was
 * drawn used: its fight blow's (if a fight clock is playing one on [id]),
 * else the resolving spell's beat. Timed again only before the tick began.
 */
function usePreventStart(
  id: string | undefined,
  used: { from: number; to: number } | undefined,
): number {
  const drawnAt = useRef({ used, at: 0 });
  if (drawnAt.current.used !== used)
    drawnAt.current = { used, at: typeof performance === "undefined" ? 0 : performance.now() };
  const [blow, setBlow] = useState<{ used: typeof used; at: number } | null>(null);
  useLayoutEffect(() => {
    if (!used || !id) return undefined;
    const look = () => {
      const left = preventedBlowIn(id);
      if (left === null) return;
      const at = performance.now() - drawnAt.current.at + left;
      setBlow((was) => {
        const began = was && was.used === used && performance.now() - drawnAt.current.at >= was.at;
        if (began || (was && was.used === used && Math.abs(was.at - at) < 1)) return was;
        return { used, at };
      });
    };
    look();
    return onLifeClocks(look);
  }, [id, used]);
  return blow && blow.used === used ? blow.at : PREVENT_TICK_AT_MS;
}

/** Spec 0085 -- each mark's leaving plays once (its key is the round's). */
const goneStarted = new Set<string>();

/** Spec 0085 -- a mark just ended shrinks away (0078's leaving look), then it is gone. */
function playGone(
  root: HTMLElement,
  gone: readonly GoneMark[],
  onGone: ((key: string) => void) | undefined,
) {
  for (const g of gone) {
    if (goneStarted.has(g.key)) continue;
    const mark = root.querySelector<HTMLElement>(
      `.bf-mark[data-mark="${g.mark.key}"][data-leaving]`,
    );
    if (!mark) continue;
    goneStarted.add(g.key);
    if (goneStarted.size > 400) {
      const oldest = goneStarted.values().next();
      if (!oldest.done) goneStarted.delete(oldest.value);
    }
    if (typeof mark.animate !== "function") {
      onGone?.(g.key);
      continue;
    }
    const shrink = mark.animate(
      [
        { offset: 0, transform: "scale(1)", opacity: 1 },
        { offset: 1, transform: "scale(0)", opacity: 0 },
      ],
      { duration: MARK_OUT_MS, delay: Math.max(0, g.delay), easing: "ease-in", fill: "forwards" },
    );
    const done = () => onGone?.(g.key);
    shrink.onfinish = done;
    shrink.oncancel = done;
  }
}

function lastTop(col: readonly { h: number; below: number }[]): number {
  return col.reduce((top, item) => top + item.below + item.h, 0);
}

/** Each badge change's look runs once. */
const played = new Set<string>();

/** The canvas's backOut: grows a little past its size, then settles. */
function backOut(p: number): number {
  const c1 = 1.9;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
}

/**
 * Spec 0078 -- a counter arriving (2 A): its badge grows in with a ring in
 * its colour, or its number pops; one taken off (8): its number pops down,
 * the last one's badge shrinks away. On the board's clock (A-00).
 */
function playBadges(root: HTMLElement, changes: readonly Playing[]) {
  for (const p of changes) {
    for (const b of p.change.badges) {
      const key = `${p.key}:${b.name}`;
      if (played.has(key)) continue;
      const badge = root.querySelector<HTMLElement>(`.bf-badge[data-counter="${b.name}"]`);
      if (!badge || typeof badge.animate !== "function") continue;
      played.add(key);
      if (played.size > 400) {
        const oldest = played.values().next();
        if (!oldest.done) played.delete(oldest.value);
      }
      const colour = COUNTER_KIND[b.name]?.colour ?? OTHER_COLOUR;
      if (b.from === 0) {
        const frames: Keyframe[] = [];
        for (let i = 0; i <= 10; i++) {
          const q = i / 10;
          frames.push({
            offset: q,
            transform: `scale(${Math.max(0.01, i === 0 ? 0.01 : backOut(q)).toFixed(3)})`,
            boxShadow: `0 0 0 ${(3 * (1 - q)).toFixed(2)}px ${colour}, ${SHADOW.badge}`,
          });
        }
        badge.animate(frames, {
          duration: BADGE_GROW_MS,
          delay: p.wait,
          easing: "linear",
          fill: "backwards",
        });
      } else if (b.to === 0) {
        badge.animate(
          [
            { offset: 0, transform: "scale(1)", opacity: 1 },
            { offset: 1, transform: "scale(0)", opacity: 0 },
          ],
          { duration: BADGE_OUT_MS, delay: p.wait, easing: "ease-in-out", fill: "forwards" },
        );
      } else {
        const n = badge.querySelector<HTMLElement>(".bf-badge-n");
        n?.animate(
          [
            { offset: 0, transform: "scale(1)" },
            { offset: 0.5, transform: "scale(1.5)" },
            { offset: 1, transform: "scale(1)" },
          ],
          { duration: BADGE_POP_MS, delay: p.wait, easing: "ease-in-out" },
        );
        // More of them: a ring in its colour with the pop (the canvas's "grow").
        if (b.to > b.from)
          badge.animate(
            [
              {
                offset: 0,
                boxShadow: `0 0 0 0px ${colour}, ${SHADOW.badge}`,
              },
              {
                offset: 0.5,
                boxShadow: `0 0 0 3px ${colour}, ${SHADOW.badge}`,
              },
              {
                offset: 1,
                boxShadow: `0 0 0 0px ${colour}, ${SHADOW.badge}`,
              },
            ],
            { duration: paced(T[500]), delay: p.wait, easing: "linear" },
          );
      }
    }
  }
}
