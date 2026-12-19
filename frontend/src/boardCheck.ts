// The board-drawing check, for Admin › Server and checks — spec 0139.
//
// Admin imports this file only when "Run check" is pressed (a dynamic
// import), so PixiJS never loads into Admin before then (P11-E7): its code is
// in this file's chunks, not Admin's. It is also the home of the
// renderer's lifecycle check (BATTLEFIELD_RENDERING.md §1) since the /status
// page went (spec 0244): PixiJS, its no-eval stand-in for the page's
// Content-Security-Policy, and a renderer mounted into [host]. Here it draws
// once and is taken down again, so nothing keeps running while Admin is open.

import { fitCanvas, mountRenderer } from "./renderer";

export type BoardCheck = "ready" | "unavailable";

/** Mount a renderer in [host], let it draw one frame, take it down; never throws. */
export async function runBoardCheck(host: HTMLElement): Promise<BoardCheck> {
  try {
    const { Application } = await import("pixi.js");
    // PHASE_03 §3.100, §3.103: without it the policy refuses Pixi's shaders.
    await import("pixi.js/unsafe-eval");
    const size = fitCanvas(host.clientWidth || 320, (host.clientWidth || 320) / (16 / 9));
    const handle = await mountRenderer({
      container: host,
      width: size.width,
      height: size.height,
      app: new Application(),
    });
    await new Promise<void>((done) => requestAnimationFrame(() => done()));
    handle.destroy();
    return "ready";
  } catch {
    return "unavailable";
  }
}
