// A spell destroyed by magic (the owner's choice): a countered one is marked by a glowing spell
// circle and burns from its middle out; one with nothing left to hit goes out and burns from its edges.
// The times, the burning card's mask, and the fire, circle, sparks and smoke drawn over it.

import middleSheet from "../../assets/burn/middle.webp";
import edgesSheet from "../../assets/burn/edges.webp";
import { COLOUR, rgbOf, tint } from "../look/colours";
import { EASE, T } from "../look/lookValues";
import { curveOf, paced, type Point } from "./motion";
import { type Pose, track } from "./graves";

// --- the times ---------------------------------------------------------------------

/** The countered card slides out from under the card that countered it. */
export const OUT_MS = paced(T[320]);
/** The circle lands on it, and it starts to burn. */
export const LAND_MS = paced(T[760]);
/** It burns for this long; its last sparks reach its graveyard after it. */
export const BURN_MS = paced(T[850]);
export const SPARKS_MS = paced(T[700]);
export const COUNTER_MS = LAND_MS + BURN_MS + SPARKS_MS;

/** The corners round what a fizzling spell aimed at open, then fall. */
export const LET_GO_MS = paced(T[240]);
export const FALL_MS = paced(T[700]);
/** Its glow sputters and dies, and it goes grey. */
export const GO_OUT_MS = paced(T[620]);
/** Then it burns up from its edges, and smoke is left. */
export const FIZZLE_BURN_AT = paced(T[600]);
export const FIZZLE_BURN_MS = paced(T[1000]);
export const SMOKE_MS = paced(T[560]);
export const FIZZLE_MS = FIZZLE_BURN_AT + FIZZLE_BURN_MS + SMOKE_MS;
/** The held spot stays until the spell is nearly gone: then the gap closes. */
export const FIZZLE_HOLD_MS = paced(T[1100]);

const easeOut = curveOf(EASE.decelerate);
const S = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

// --- the card ----------------------------------------------------------------------

/** A sheet is 6 x 6 frames (scripts/art/burn-sheets.py), each a card with its burnt part see-through. */
const SIDE = 6;
const FRAMES = SIDE * SIDE;

/** The card's own mask, a frame of its sheet at a time, from `at` for `long` of `total`. */
function maskFrames(total: number, at: number, long: number): Keyframe[] {
  const place = (i: number) =>
    `${((i % SIDE) * 100) / (SIDE - 1)}% ${(Math.floor(i / SIDE) * 100) / (SIDE - 1)}%`;
  const frames: Keyframe[] = [{ offset: 0, maskPosition: place(0), easing: EASE.steps1End }];
  for (let i = 1; i < FRAMES; i++)
    frames.push({
      offset: (at + (long * i) / (FRAMES - 1)) / total,
      maskPosition: place(i),
      easing: EASE.steps1End,
    });
  return [...frames, { offset: 1, maskPosition: place(FRAMES - 1) }];
}
export const counterMask = () => maskFrames(COUNTER_MS, LAND_MS, BURN_MS);
export const fizzleMask = () => maskFrames(FIZZLE_MS, FIZZLE_BURN_AT, FIZZLE_BURN_MS);

/** The countered card: out to `out` (beside the cards over it), then burning there; it never flies. */
export function counterFrames(
  from: Pose,
  out: Point,
  cardW: number,
  cardH: number,
  origin: Point,
): Keyframe[] {
  return track(
    COUNTER_MS,
    (ms) => {
      const p = easeOut(S(ms, 0, OUT_MS));
      const hit = S(ms, LAND_MS, LAND_MS + paced(T[200]));
      const shake = hit > 0 && hit < 1 ? Math.sin(hit * 26) * (1 - hit) * cardH * 0.03 : 0;
      return { ...from, x: lerp(from.x, out.x, p) + shake, y: lerp(from.y, out.y, p) };
    },
    cardW,
    cardH,
    origin,
    [OUT_MS, LAND_MS],
  );
}

/** The fizzled card stays where it is while its color goes out of it. */
export function fizzleFrames(from: Pose, cardW: number, cardH: number, origin: Point): Keyframe[] {
  return track(
    FIZZLE_MS,
    (ms) => {
      const p = S(ms, paced(T[160]), GO_OUT_MS);
      return {
        ...from,
        filter: `grayscale(${(0.85 * p).toFixed(3)}) brightness(${(1 - 0.35 * p).toFixed(3)})`,
      };
    },
    cardW,
    cardH,
    origin,
    [GO_OUT_MS],
    undefined,
    40,
  );
}

/** The held spot's outline goes with the corners round it. */
export function heldBreakFrames(): Keyframe[] {
  return [
    { offset: 0, opacity: 1 },
    { offset: 0.6, opacity: 1 },
    { offset: 1, opacity: 0 },
  ];
}

// --- what is drawn over it -----------------------------------------------------------

/** A place a card is drawn: its middle, size and turn. */
export interface Spot extends Point {
  w: number;
  h: number;
  r: number;
}

export interface SpellFire {
  key: string;
  /** The spell's card (or its stack entry), for tests and the jump check. */
  of: string;
  kind: "countered" | "fizzled";
  /** Where the card burns. */
  card: Spot;
  /** The middle of the card that countered it: the magic leaps from there. Null: nothing shown did. */
  from: Point | null;
  /** Its graveyard tile, where the sparks go; null for what goes nowhere. */
  to: Point | null;
  /** The magic's color: the countering card's, or the fizzled spell's own. */
  colour: string;
  /** What a fizzled spell aimed at: the corners there let go. */
  aims: Spot[];
  theirs: boolean;
  delay: number;
}

export const lengthOf = (kind: SpellFire["kind"]) =>
  kind === "countered" ? COUNTER_MS : FIZZLE_MS;

type Ink = CanvasRenderingContext2D;
const TURN = Math.PI * 2;
const FRAME_W = 120;
const FRAME_H = 168;
/** Room round a frame for the fire's glow, so it is never cut off along the card's border. */
const PAD = 14;
const BAND_W = FRAME_W + 2 * PAD;
const BAND_H = FRAME_H + 2 * PAD;

interface Sheet {
  picture: HTMLImageElement;
  /** The frame each of its points burns in, read from the picture once. */
  burnt: Uint8Array | null;
}
const sheets = new Map<string, Sheet>();
function sheetOf(kind: SpellFire["kind"]): Sheet | null {
  const src = kind === "countered" ? middleSheet : edgesSheet;
  let sheet = sheets.get(src);
  if (!sheet) {
    const picture = new Image();
    picture.src = src;
    sheet = { picture, burnt: null };
    sheets.set(src, sheet);
  }
  return sheet.picture.complete && sheet.picture.naturalWidth > 0 ? sheet : null;
}
/** Both sheets fetched as a game opens, so the first counter finds them. */
export function warmSpellFire() {
  sheetOf("countered");
  sheetOf("fizzled");
}

function paper(w: number, h: number, draw: (ink: Ink) => void, read = false) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ink = canvas.getContext("2d", { willReadFrequently: read });
  if (ink) draw(ink);
  return canvas;
}

function burntAt(sheet: Sheet, x: number, y: number): number {
  if (!sheet.burnt) {
    const { picture } = sheet;
    const burnt = new Uint8Array(FRAME_W * FRAME_H).fill(FRAMES - 1);
    paper(
      picture.naturalWidth,
      picture.naturalHeight,
      (ink) => {
        ink.drawImage(picture, 0, 0);
        const { data, width } = ink.getImageData(0, 0, picture.naturalWidth, picture.naturalHeight);
        for (let f = FRAMES - 1; f >= 0; f--)
          for (let j = 0; j < FRAME_H; j++)
            for (let i = 0; i < FRAME_W; i++) {
              const px = (f % SIDE) * FRAME_W + i;
              const py = Math.floor(f / SIDE) * FRAME_H + j;
              if (data[(py * width + px) * 4 + 3]! < 128) burnt[j * FRAME_W + i] = f;
            }
      },
      true,
    );
    sheet.burnt = burnt;
  }
  return sheet.burnt[Math.floor(y * FRAME_H) * FRAME_W + Math.floor(x * FRAME_W)]!;
}

/** A soft dot of light in `colour`, white in its middle; or a puff of smoke. */
const dots = new Map<string, HTMLCanvasElement>();
function dotOf(colour: string, smoke = false): HTMLCanvasElement {
  const key = `${colour}:${smoke}`;
  const kept = dots.get(key);
  if (kept) return kept;
  const dot = paper(64, 64, (ink) => {
    const light = ink.createRadialGradient(32, 32, 0, 32, 32, 32);
    light.addColorStop(0, smoke ? tint(colour, 0.5) : COLOUR.white);
    light.addColorStop(0.2, smoke ? tint(colour, 0.4) : tint(pale(colour), 0.95));
    light.addColorStop(0.5, smoke ? tint(colour, 0.15) : tint(colour, 0.45));
    light.addColorStop(1, tint(colour, 0));
    ink.fillStyle = light;
    ink.fillRect(0, 0, 64, 64);
  });
  dots.set(key, dot);
  return dot;
}
/** Half way to white, as "r g b". */
const pale = (colour: string) =>
  rgbOf(colour)
    .map((c) => Math.round((c + 255 * 1.5) / 2.5))
    .join(" ");

/** The spell circle's 2 parts, which turn against each other: runes between 2 rings; 2 squares and a cross. */
const CIRCLE = 640;
const circles = new Map<string, [HTMLCanvasElement, HTMLCanvasElement]>();
function circleOf(colour: string): [HTMLCanvasElement, HTMLCanvasElement] {
  const kept = circles.get(colour);
  if (kept) return kept;
  const drawn = (lines: (ink: Ink) => void) =>
    paper(CIRCLE, CIRCLE, (ink) => {
      ink.translate(CIRCLE / 2, CIRCLE / 2);
      ink.lineCap = "round";
      ink.shadowColor = colour;
      for (const [blur, stroke, width] of [
        [34, colour, 7],
        [14, tint(pale(colour), 1), 4.5],
        [0, COLOUR.white, 2.6],
      ] as const) {
        ink.shadowBlur = blur;
        ink.strokeStyle = stroke;
        ink.lineWidth = width;
        lines(ink);
      }
    });
  const ring = (ink: Ink, r: number) => {
    ink.beginPath();
    ink.arc(0, 0, r, 0, TURN);
    ink.stroke();
  };
  const outer = drawn((ink) => {
    ring(ink, 282);
    ring(ink, 236);
    for (let i = 0; i < 18; i++) {
      ink.save();
      ink.rotate((i * TURN) / 18);
      ink.translate(-8, -273);
      ink.beginPath();
      // A rune: 3 strokes between the points of a small grid, another 3 each time.
      for (let k = 0; k < 3; k++) {
        const a = (i * 5 + k * 3) % 6;
        const b = (i * 7 + k * 5 + 1) % 6;
        ink.moveTo((a % 2) * 16, Math.floor(a / 2) * 14);
        ink.lineTo((b % 2) * 16, Math.floor(b / 2) * 14);
      }
      ink.stroke();
      ink.restore();
    }
  });
  const inner = drawn((ink) => {
    for (const turn of [0, TURN / 8]) {
      ink.beginPath();
      for (let i = 0; i <= 4; i++) {
        const a = (i * TURN) / 4 + turn;
        ink.lineTo(Math.sin(a) * 228, -Math.cos(a) * 228);
      }
      ink.stroke();
    }
    ring(ink, 112);
    ink.lineWidth *= 2.2;
    ink.beginPath();
    for (const side of [-1, 1]) {
      ink.moveTo(-58 * side, -58);
      ink.lineTo(58 * side, 58);
    }
    ink.stroke();
  });
  circles.set(colour, [outer, inner]);
  return [outer, inner];
}

interface Spark extends Point {
  vx: number;
  vy: number;
  born: number;
  lives: number;
  r: number;
  phase: number;
}

/** Everything drawn for one burning card: call it with the time since it began. */
export function spellFirePainter(fire: SpellFire): (ink: Ink, ms: number) => void {
  const { card, colour, from, to } = fire;
  const countered = fire.kind === "countered";
  const burnAt = countered ? LAND_MS : FIZZLE_BURN_AT;
  const burnMs = countered ? BURN_MS : FIZZLE_BURN_MS;
  const tail = countered ? SPARKS_MS : SMOKE_MS;
  /** Lengths are shares of the card's height; 409 was the drawing's card. */
  const k = card.h / 409;
  const light = dotOf(colour);
  const smoke = dotOf(COLOUR.slate74, true);
  const band = paper(BAND_W, BAND_H, () => undefined);
  const soft = paper(BAND_W, BAND_H, () => undefined);
  const turn = (card.r * Math.PI) / 180;
  let sparks: Spark[] | null = null;
  let puffs: Spark[] = [];

  const glow = (ink: Ink, x: number, y: number, r: number, o: number, dot = light) => {
    if (o <= 0 || r <= 0) return;
    ink.globalCompositeOperation = dot === smoke ? "source-over" : "lighter";
    ink.globalAlpha = Math.min(1, o);
    ink.drawImage(dot, x - r, y - r, 2 * r, 2 * r);
  };

  const kindle = (sheet: Sheet) => {
    const at = () => {
      const u = Math.random();
      const v = Math.random();
      const x = (u - 0.5) * card.w;
      const y = (v - 0.5) * card.h;
      return {
        born: burnAt + (burntAt(sheet, u, v) / (FRAMES - 1)) * burnMs,
        x: card.x + x * Math.cos(turn) - y * Math.sin(turn),
        y: card.y + x * Math.sin(turn) + y * Math.cos(turn),
      };
    };
    sparks = Array.from({ length: countered ? 420 : 200 }, () => {
      const way = Math.random() * TURN;
      const speed = (12 + Math.random() * 58) * k;
      return {
        ...at(),
        vx: Math.cos(way) * speed,
        vy: countered ? Math.sin(way) * speed - 18 * k : -(20 + Math.random() * 75) * k,
        lives: tail * (0.55 + Math.random() * 0.45),
        r: (3 + Math.random() * Math.random() * 13) * k,
        phase: Math.random() * 9,
      };
    });
    puffs = countered
      ? []
      : Array.from({ length: 36 }, () => ({
          ...at(),
          vx: 14 * k,
          vy: -(60 + Math.random() * 120) * k,
          lives: tail * (0.7 + Math.random() * 0.3),
          r: (30 + Math.random() * 50) * k,
          phase: Math.random() * 9,
        }));
  };

  /** The fire along the burnt edge: what is whole now and gone a few frames on, widest and darkest first. */
  const burning = (ink: Ink, sheet: Sheet, ms: number) => {
    const now = Math.floor(S(ms, burnAt, burnAt + burnMs) * (FRAMES - 1));
    if (ms < burnAt || now >= FRAMES - 1) return;
    const b = band.getContext("2d");
    const s = soft.getContext("2d");
    if (!b || !s) return;
    const frame = (i: number) =>
      b.drawImage(
        sheet.picture,
        (i % SIDE) * FRAME_W,
        Math.floor(i / SIDE) * FRAME_H,
        FRAME_W,
        FRAME_H,
        PAD,
        PAD,
        FRAME_W,
        FRAME_H,
      );
    const w = (card.w * BAND_W) / FRAME_W;
    const h = (card.h * BAND_H) / FRAME_H;
    ink.save();
    ink.translate(card.x, card.y);
    ink.rotate(turn);
    for (const [wide, paint, o, lit, blur] of [
      [7, COLOUR.black, 0.55, false, 0],
      [3, colour, 1, true, 5],
      [2, colour, 0.9, true, 1],
      [1, tint(pale(colour), 1), 0.75, true, 0.6],
    ] as const) {
      b.globalCompositeOperation = "source-over";
      b.clearRect(0, 0, BAND_W, BAND_H);
      frame(now);
      b.globalCompositeOperation = "destination-out";
      frame(Math.min(FRAMES - 1, now + wide));
      b.globalCompositeOperation = "source-in";
      b.fillStyle = paint;
      b.fillRect(0, 0, BAND_W, BAND_H);
      ink.globalCompositeOperation = lit ? "lighter" : "source-over";
      ink.globalAlpha = o;
      // Softened while it is small: a blur at the card's own size costs a frame.
      s.clearRect(0, 0, BAND_W, BAND_H);
      s.filter = blur ? `blur(${blur}px)` : "none";
      s.drawImage(band, 0, 0);
      ink.drawImage(soft, -w / 2, -h / 2, w, h);
    }
    ink.restore();
  };

  const fly = (ink: Ink, list: readonly Spark[], ms: number, dot: HTMLCanvasElement) => {
    for (const s of list) {
      const p = (ms - s.born) / s.lives;
      if (p <= 0 || p >= 1) continue;
      const out = easeOut(Math.min(1, p * 1.6));
      const sway = Math.sin(p * 9 + s.phase) * 7 * k;
      const x = s.x + s.vx * out + sway;
      const y = s.y + s.vy * out;
      if (dot === smoke) {
        glow(ink, x, y, s.r * (0.5 + p * 1.3), Math.sin(Math.PI * p) * 0.5, dot);
        continue;
      }
      // Off to its graveyard: slow at first, then pulled in.
      const go = to ? S(p, 0.3, 1) ** 2 : 0;
      glow(
        ink,
        to ? lerp(x, to.x, go) : x,
        to ? lerp(y, to.y, go) : y,
        s.r * (1.25 - p * 0.6),
        Math.min(1, p * 9) * (1 - p) ** 0.35 * (1 - go * 0.5),
        dot,
      );
    }
  };

  const circle = (ink: Ink, ms: number) => {
    const comes = easeOut(S(ms, paced(T[420]), LAND_MS));
    const shown = comes * (1 - S(ms, LAND_MS + paced(T[120]), LAND_MS + paced(T[450])));
    if (shown <= 0) return;
    const [outer, inner] = circleOf(colour);
    const r = lerp(290, 168, S(ms, paced(T[470]), LAND_MS) ** 2) * k * 1.13;
    const spin = ms * 0.0016 + comes * 1.4;
    for (const [part, a] of [
      [outer, spin],
      [inner, -spin * 0.6],
    ] as const) {
      ink.save();
      ink.globalCompositeOperation = "lighter";
      ink.globalAlpha = shown;
      ink.translate(card.x, card.y);
      ink.rotate(a);
      ink.drawImage(part, -r, -r, 2 * r, 2 * r);
      ink.restore();
    }
  };

  /** Its flash and ripple as it lands. */
  const landing = (ink: Ink, ms: number) => {
    const p = S(ms, LAND_MS, LAND_MS + paced(T[300]));
    if (p <= 0 || p >= 1) return;
    glow(ink, card.x, card.y, lerp(60, 330, easeOut(p)) * k, 1 - p);
    ink.globalCompositeOperation = "lighter";
    ink.globalAlpha = (1 - p) ** 1.5;
    ink.strokeStyle = tint(pale(colour), 1);
    ink.lineWidth = (10 * (1 - p) + 1) * k;
    ink.beginPath();
    ink.arc(card.x, card.y, easeOut(p) * 300 * k, 0, TURN);
    ink.stroke();
  };

  /** The magic leaping across from the card that countered it. */
  const leap = (ink: Ink, ms: number) => {
    if (!from) return;
    for (let i = 0; i < 26; i++) {
      const p = S(ms, paced(T[280]) + i * 9, paced(T[480]) + i * 9);
      if (p <= 0 || p >= 1) continue;
      const bow = Math.sin(p * Math.PI) * ((i % 2 ? 1 : -1) * (14 + i * 3) - 50) * k;
      glow(ink, lerp(from.x, card.x, p), lerp(from.y, card.y, p) + bow, 20 * k * (1 - p / 2), 0.9);
    }
  };

  /** A fizzling spell's glow, failing. */
  const sputter = (ink: Ink, ms: number) => {
    const left = 1 - S(ms, paced(T[160]), GO_OUT_MS);
    if (left <= 0) return;
    const flicker = 0.7 + 0.5 * Math.sin(ms / 23) * Math.sin(ms / 41);
    glow(ink, card.x, card.y, card.h * 0.95, 0.55 * left * (ms < paced(T[160]) ? 1 : flicker));
  };

  return (ink, ms) => {
    const sheet = sheetOf(fire.kind);
    if (sheet && !sparks) kindle(sheet);
    if (countered) {
      leap(ink, ms);
      circle(ink, ms);
    } else sputter(ink, ms);
    if (sheet) burning(ink, sheet, ms);
    if (countered) landing(ink, ms);
    fly(ink, puffs, ms, smoke);
    if (sparks) fly(ink, sparks, ms, light);
    ink.globalCompositeOperation = "source-over";
    ink.globalAlpha = 1;
  };
}
