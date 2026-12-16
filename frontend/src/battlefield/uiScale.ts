// Spec 0212 (Phase 12 Decision 86 F-D, Canvas 35 A) -- the game screen grows
// with the screen by its height / 1080, all of it, as one.
//
// The root cause of F-D: the board, its cards and the side rail were sized
// from the window (layout.ts `geometry`, the rail's `--rail-scale`), but
// every window, plaque, word and corner button was sized in CSS pixels and
// in rem on the page's 16 px root (styles.css `--pa-size-*`, game.css's
// fixed widths, effects.ts PLAQUE_H, the report column's rows). On a
// 3840x2160 screen at 100% the table doubled and they stayed 1920-sized.
//
// The fix is at the root, once: the game screen is laid out for a screen
// 1080 tall (the board measures its own box, which `zoom` makes 1080 tall)
// and `.gs-screen` is drawn at `zoom: --ui-scale`. So 3840x2160 is exactly
// 1920x1080 twice as big, 2560x1440 is it 4/3 as big, and an ultrawide
// 3440x1440 is a 2580x1080 table 4/3 as big. Below 1080 tall the scale
// stays 1: today's sizes, and the board keeps its own rule there (it is
// laid out for the window and shrinks with it, as it always has; the
// windows and words do not shrink below 1080's look).
//
// What zoom changes for code: lengths set inside the screen (style left /
// top, offsetWidth, clientWidth) are the screen's own 1080-tall units;
// getBoundingClientRect and a pointer's clientX are the window's. Code that
// mixes them divides the window's by `screenZoom` (or measures the ratio,
// as Board.tsx's `k` already did). A viewport unit inside the zoomed screen
// is the window's, zoomed again: style sheets divide it by `--ui-scale`.

import { useEffect, useState } from "react";

/** The screen height the game screen is laid out for, and grows from. */
export const UI_BASE_HEIGHT = 1080;

/** The game screen's scale on a window [height] CSS px tall: height / 1080, never under 1. */
export function uiScaleFor(height: number): number {
  return height > UI_BASE_HEIGHT ? height / UI_BASE_HEIGHT : 1;
}

/** The scale now, kept as the window is resized. */
export function useUiScale(): number {
  const read = () => (typeof window === "undefined" ? 1 : uiScaleFor(window.innerHeight));
  const [scale, setScale] = useState(read);
  useEffect(() => {
    const resized = () => setScale((was) => (was === read() ? was : read()));
    resized();
    window.addEventListener("resize", resized);
    return () => window.removeEventListener("resize", resized);
  }, []);
  return scale;
}

/** The inline style that draws a game screen at [scale] (nothing at 1). */
export function uiScaleStyle(scale: number): Record<string, string> {
  return scale === 1 ? {} : { zoom: String(scale), "--ui-scale": String(scale) };
}

/**
 * The zoom of the game screen [el] is in (1 outside one): a window-pixel
 * length (getBoundingClientRect, clientX) over it is a length in the
 * screen's own units.
 */
export function screenZoom(el: Element | null | undefined): number {
  // Outside a screen (the flights' layer on the page): the page's screen;
  // in the chat's own second window: none, so 1.
  const page = el ? el.ownerDocument : typeof document === "undefined" ? null : document;
  const screen =
    el?.closest<HTMLElement>(".gs-screen") ?? page?.querySelector<HTMLElement>(".gs-screen");
  const z = Number(screen?.dataset["uiScale"]);
  return z > 0 ? z : 1;
}

/** A window rectangle in the screen's own units (the same rectangle at zoom 1). */
export function unzoomRect(r: DOMRect, z: number): DOMRect {
  if (z === 1) return r;
  return new DOMRect(r.left / z, r.top / z, r.width / z, r.height / z);
}
