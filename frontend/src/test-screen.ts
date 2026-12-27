// Tests only. Spec 0262 (C-11) -- what the game-screen tests read and do, one
// copy for every test file: the words a piece shows, the hover note drawn on
// the screen, and the mouse pointing at a control and leaving it (TEST-014).

import { fireEvent } from "@testing-library/dom";

/** The mana symbol a picture draws ("G" for src/assets/mana/sym_G.png), or "" for another picture. */
export const symbolOf = (img: Element): string =>
  /sym_([^./]+)\.png/.exec(img.getAttribute("src") ?? "")?.[1] ?? "";

/**
 * What a piece shows, its pieces of text apart: its words, and each mana
 * picture as its symbol ("{2}", read from the picture drawn); nothing hidden
 * from sight.
 */
export function wordsOf(el: Element | null): string {
  if (!el) return "";
  const walk = (n: Node): string => {
    if (n.nodeType === 3) return n.textContent ?? "";
    const e = n as Element;
    if (e.tagName === "IMG") {
      const sym = symbolOf(e);
      return sym ? `{${sym}}` : "";
    }
    return Array.from(e.childNodes, walk).join(" ");
  };
  return walk(el).replace(/\s+/g, " ").replace(/\} \{/g, "}{").trim();
}

/** The hover note drawn on the screen now, or null. */
export const noteOn = (c: HTMLElement) =>
  c.querySelector<HTMLElement>(".gs-notes .gs-control-note");

/** The mouse onto [el]. */
export const point = (el: Element) => {
  fireEvent.pointerOver(el, { pointerType: "mouse" });
};

/** The mouse off [el], onto the page. */
export const leave = (el: Element) => {
  fireEvent.pointerOut(el, { pointerType: "mouse", relatedTarget: document.body });
};
