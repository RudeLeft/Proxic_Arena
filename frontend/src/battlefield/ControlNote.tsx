// Spec 0234 (Phase 12 Decision 101 S2 A, Canvas 42 section 2) -- one hover
// note. Every control on the game screen that explains itself when pointed
// at does it with the game's own note -- the dark window the sigils and the
// Monarch mark use (spec 0178's `.bf-sigil-note`), with a title and a line --
// never with the browser's small grey `title` tooltip. The 28 places that had
// the grey box (the plate's tiles, name, Belt, counters, dungeon, emblem,
// poison and damage prevented; the gear and the chat window's buttons; Peek,
// Replay, "Look at …", a colour choice, a sticker; power and toughness,
// "Makes …", a card held in exile, a curse's tab, Cancel and "The game was
// restarted") and the companion card on the plate carry their note as two
// attributes (`noteAttrs`), and ONE `ControlNotes` per screen draws it:
//
//   - pointing (mouse or pen; a touch has no pointing) shows it, leaving or
//     pressing hides it, as the browser's box did;
//   - keyboard focus shows it too (the Tab key only: a click's focus does not);
//   - beside the control -- beside the whole plate for a plate's piece, so it
//     never covers the name or the life total -- wholly on the screen, growing
//     with the screen as the sigils' notes do (`plateNotePlace`);
//   - over every window and the chat (LEVEL.note), since a window's own
//     buttons have notes; it never takes the pointer.
//
// `ci/check-notes.mjs` (AGENTS UI-017) fails a `title` on a game-screen control.

import { capital, countWords } from "../words";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { NOTE_GAP, notePlace } from "./SigilParts";
import { screenZoom, unzoomRect } from "./uiScale";
import { ManaText } from "./ManaCost";

/** Focus by the Tab key (`:focus-visible`), as the white ring shows it. */
export function focusByKey(el: HTMLElement): boolean {
  try {
    return el.matches(":focus-visible");
  } catch {
    return el.ownerDocument.documentElement.dataset["focusBy"] === "key";
  }
}

/**
 * Where a note about a plate's piece stands: beside the whole plate (never over
 * its name or life), level with the piece, and wholly on the screen.
 * [noteH] is the note's height before scaling (0 until measured).
 */
export function plateNotePlace(
  piece: DOMRect,
  plate: DOMRect | null,
  layer: DOMRect,
  noteH: number,
): CSSProperties {
  const beside = plate ? new DOMRect(plate.left, piece.top, plate.width, piece.height) : piece;
  const place = notePlace(beside, layer);
  const scale = Math.max(1, layer.height / 1080);
  const half = (noteH * scale) / 2;
  const edge = NOTE_GAP * scale;
  const top = Math.min(Math.max(Number(place.top), half + edge), layer.height - half - edge);
  return { ...place, top };
}

/** What a note says: a title, and where it helps one line. */
export interface ControlNoteText {
  title: string;
  line?: string | null | undefined;
}

/** The attributes a control wears for its note (in place of `title`). */
export interface NoteAttrs {
  "data-hover-note": string;
  "data-hover-note-line"?: string;
}

/** The note's attributes: spread them on the control (`<button {...noteAttrs("Graveyard", "3 cards")}>`). */
export function noteAttrs(title: string, line?: string | null): NoteAttrs {
  return line
    ? { "data-hover-note": title, "data-hover-note-line": line }
    : { "data-hover-note": title };
}

/**
 * A count in a note, as the game's words write it (Decision 102 S1 A, words.ts):
 * "No cards", "One card", "12 cards" -- [one] and [many] the thing's two forms.
 */
export function countNote(n: number, one: string, many = `${one}s`): string {
  return capital(countWords(Math.max(0, n), one, many));
}

/** The noted control [target] is in, or null. Works across the chat's own window (no `instanceof`). */
export function notedOf(target: EventTarget | null): HTMLElement | null {
  const el = target as Element | null;
  if (!el || typeof el.closest !== "function") return null;
  return el.closest<HTMLElement>("[data-hover-note]");
}

/** A note's or a control's words, lower case, without the marks between them. */
function wordsOf(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
}

/**
 * Spec 0258 item 7 (Decision 125, AGENTS UI-017) -- true when a note only
 * repeats what its control already says ("Next / To attacks" on the button
 * "Next / To attacks"): such a note is not drawn.
 */
function onlyRepeats(el: HTMLElement, text: ControlNoteText): boolean {
  const shown = new Set(wordsOf(textOf(el)));
  const said = wordsOf(`${text.title} ${text.line ?? ""}`);
  return shown.size > 0 && said.every((w) => shown.has(w));
}

/** The words a control shows, each piece of text apart (the act button's two lines are two spans). */
function textOf(node: Node): string {
  if (node.nodeType === 3) return node.textContent ?? "";
  return Array.from(node.childNodes, textOf).join(" ");
}

/** The note an element carries now. */
export function noteTextOf(el: HTMLElement): ControlNoteText {
  return {
    title: el.getAttribute("data-hover-note") ?? "",
    line: el.getAttribute("data-hover-note-line"),
  };
}

interface Shown {
  el: HTMLElement;
  text: ControlNoteText;
  by: "pointer" | "focus";
}

/**
 * The screen's one note: its holder (`.gs-notes`, LEVEL.note, empty and
 * pointer-events: none), and the note of the control pointed at or focused,
 * for every noted control inside the holder's parent (the game screen, the
 * chat's own window, a catalog stage).
 */
export function ControlNotes() {
  const holderRef = useRef<HTMLDivElement | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  useEffect(() => {
    const holder = holderRef.current;
    const scope = holder?.parentElement;
    if (!holder || !scope) return undefined;
    // A press hides the note until the pointer leaves that control (as the browser's box).
    let pressed: HTMLElement | null = null;
    const over = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const el = notedOf(event.target);
      if (el && pressed === el) return;
      pressed = null;
      setShown((was) => {
        if (!el) return was?.by === "pointer" ? null : was;
        if (was?.el === el && was.by === "pointer") return was;
        return { el, text: noteTextOf(el), by: "pointer" };
      });
    };
    const out = (event: PointerEvent) => {
      const from = notedOf(event.target);
      const to = notedOf(event.relatedTarget);
      if (!from || from === to) return;
      if (pressed === from) pressed = null;
      setShown((was) => (was?.el === from && was.by === "pointer" ? null : was));
    };
    const down = (event: PointerEvent) => {
      const el = notedOf(event.target);
      pressed = el;
      if (el) setShown((was) => (was?.el === el ? null : was));
    };
    const focus = (event: FocusEvent) => {
      const el = notedOf(event.target);
      if (!el || !focusByKey(event.target as HTMLElement)) return;
      setShown({ el, text: noteTextOf(el), by: "focus" });
    };
    const blur = (event: FocusEvent) => {
      const el = notedOf(event.target);
      if (el) setShown((was) => (was?.el === el && was.by === "focus" ? null : was));
    };
    scope.addEventListener("pointerover", over);
    scope.addEventListener("pointerout", out);
    scope.addEventListener("pointerdown", down, true);
    scope.addEventListener("focusin", focus);
    scope.addEventListener("focusout", blur);
    return () => {
      scope.removeEventListener("pointerover", over);
      scope.removeEventListener("pointerout", out);
      scope.removeEventListener("pointerdown", down, true);
      scope.removeEventListener("focusin", focus);
      scope.removeEventListener("focusout", blur);
    };
  }, []);
  // The words follow the control while it is shown (a count changing under the pointer).
  useEffect(() => {
    const el = shown?.el;
    if (!el || typeof MutationObserver === "undefined") return undefined;
    const watch = new MutationObserver(() =>
      setShown((was) => {
        if (!was || was.el !== el) return was;
        if (!el.hasAttribute("data-hover-note")) return null;
        const text = noteTextOf(el);
        return text.title === was.text.title && text.line === was.text.line
          ? was
          : { ...was, text };
      }),
    );
    watch.observe(el, {
      attributes: true,
      attributeFilter: ["data-hover-note", "data-hover-note-line"],
    });
    return () => watch.disconnect();
  }, [shown?.el]);
  return (
    <div ref={holderRef} className="gs-notes">
      {shown && shown.el.isConnected && holderRef.current && !onlyRepeats(shown.el, shown.text) && (
        <ControlNote anchor={shown.el} text={shown.text} holder={holderRef.current} />
      )}
    </div>
  );
}

/** The note itself, beside its control (beside the whole plate for a plate's piece). */
export function ControlNote({
  anchor,
  text,
  holder,
}: {
  anchor: HTMLElement;
  text: ControlNoteText;
  holder: HTMLElement;
}) {
  const [style, setStyle] = useState<CSSProperties | null>(null);
  const self = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    // Spec 0264 item 5d (A-09) -- a List choices row's piece too: beside the
    // whole row, never over its choices' words.
    const plate = anchor.closest(".gs-seat, .gs-win-group");
    // Spec 0212 -- in the screen's own units (its zoom undone).
    const z = screenZoom(holder);
    const next = plateNotePlace(
      unzoomRect(anchor.getBoundingClientRect(), z),
      plate ? unzoomRect(plate.getBoundingClientRect(), z) : null,
      unzoomRect(holder.getBoundingClientRect(), z),
      self.current?.offsetHeight ?? 0,
    );
    setStyle((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
  }, [anchor, holder, text, style]);
  return createPortal(
    <div
      ref={self}
      className="bf-sigil-note gs-control-note"
      data-control-note={text.title}
      style={style ?? { visibility: "hidden" }}
    >
      <NoteWords {...text} />
    </div>,
    holder,
  );
}

function NoteWords({ title, line }: ControlNoteText) {
  // Spec 0264 item 4 -- a mana code in a note ("Reroll the 4 for {1}?") is its symbol.
  return (
    <span className="bf-sigil-note-words">
      <b>
        <ManaText text={title} />
      </b>
      {line && (
        <span>
          <ManaText text={line} />
        </span>
      )}
    </span>
  );
}

/**
 * Spec 0251 (Decision 116) -- a message as the note lays it out: the title,
 * and the reason below when there is one. "Hexproof: your spells can't target
 * it." and "Mogg Flunkies can't attack alone. Choose another attacker with
 * it." each make two lines. Only how it is laid out: every word stays. A
 * card's name may hold a colon ("Circle of Protection: Red") or a dot ("Mr.
 * Foxglove"), so a colon before a small letter comes first, and a sentence
 * ends on a word of three letters or more.
 */
export function messageWords(text: string): ControlNoteText {
  const parts =
    /^(.+?): (?=[a-z])(.+)$/.exec(text) ??
    /^(.+): (.+)$/.exec(text) ??
    /^(.*\w{3})\. (.+)$/.exec(text);
  if (!parts) return { title: text.replace(/\.$/, "") };
  return { title: parts[1]!, line: capital(parts[2]!) };
}

/**
 * Spec 0251 -- the game's answer to something you did (a refusal, a card that
 * can't do anything, a wrong click), in the standard note; [className] places it.
 */
export function MessageNote({
  text,
  className,
  ...rest
}: ComponentProps<"div"> & { text: string; className: string }) {
  return (
    <div className={`bf-sigil-note gs-message-note ${className}`} {...rest}>
      <NoteWords {...messageWords(text)} />
    </div>
  );
}
