// Spec 0168 (owner 2026-12-07, by prompt) -- one size standard for player
// pictures and deck icons, AGENTS.md UI-008.
//
// Every player picture (avatar) and deck icon in the Arena is one of these
// five sizes, measured as the PICTURE ITSELF: a rank ring, a border, an edge
// or a badge goes outside it, never inside (owner 2026-12-07, "the edge
// should always be on the outside"). A new place uses one of them too; a new size needs
// the owner's approval and a spec. The stylesheets read the same five as
// --pa-picture-xs ... --pa-picture-xl (styles.css), and avatarSizes.test.ts
// fails on any picture or deck icon sized any other way, in any file.
//
// The game screen is drawn as one picture that scales with the screen's
// height (the right-hand column in 900-pixel units, ×1.2 at 1080). Its faces
// are the standard size at 1920×1080 and grow with the table above that
// (spec 0168 Q5 A): inRail() turns a standard size into the column's units.

/** XS 28 -- chat faces, report-window rows. */
export const PICTURE_XS = 28;
/** S 40 -- every list; the stack's "cast by" face; the Hall leaderboard's deck icon; the room's deck select. */
export const PICTURE_S = 40;
/** M 56 -- featured faces (belt holders, seats, seat plates, game windows); Deck Depot rows' icons. */
export const PICTURE_M = 56;
/** L 80 -- the Account avatar picker and Deck Depot's deck icon picker. */
export const PICTURE_L = 80;
/** XL 120 -- the Account profile picture and the open deck's header icon. */
export const PICTURE_XL = 120;

/** Spec 0019 F2 — the one size for pictures in lists, and deck icons in rooms. */
export const ICON = PICTURE_S;
/** Spec 0020 — the one size for featured pictures: lobby seats, the Hall's places and belt. */
export const SEAT_AVATAR = PICTURE_M;

/** The five, smallest first. */
export const PICTURE_SIZES = [PICTURE_XS, PICTURE_S, PICTURE_M, PICTURE_L, PICTURE_XL] as const;

/** One of the five standard sizes. */
export type PictureSize = (typeof PICTURE_SIZES)[number];

/** A standard size in the game column's 900-pixel units (made only by inRail). */
export type RailSize = number & { readonly railSize: unique symbol };

/** The column's scale on a 1920×1080 screen: drawn 900 high, shown 1080 (--rail-scale). */
export const RAIL_SCALE_AT_1080 = 1080 / 900;

/**
 * [size] inside the game's scaled column (--rail-scale): it reads exactly
 * [size] at 1920×1080 and grows with the table on taller screens.
 */
export function inRail(size: PictureSize): RailSize {
  return (size / RAIL_SCALE_AT_1080) as RailSize;
}
