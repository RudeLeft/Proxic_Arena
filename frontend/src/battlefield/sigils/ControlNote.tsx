// The owner's choice: one hover
// note. Every control on the game screen that explains itself when pointed
// at does it with the game's own note -- the dark window the sigils and the
// Monarch mark use (`.bf-sigil-note`), with a title and a line -- never with the
// browser's small grey `title` tooltip. The places that explain themselves (the
// plate's tiles, name, Belt, counters, dungeon, emblem, poison and damage prevented;
// the gear and the chat window's buttons; Peek, Replay, "Look at …", a colour choice,
// a sticker; power and toughness, "Makes …", a card held in exile, a curse's tab,
// Cancel and "The game was restarted") and the companion card on the plate carry
// their note as two attributes (`noteAttrs`), and ONE `ControlNotes` per screen draws
// it:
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
// `ci/look/check-notes.mjs` (AGENTS UI-017) fails a `title` on a game-screen control.

import { overlaps } from "../windows/chatPlace";
import { capital, countWords } from "../../base/words";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { ManaText } from "../card/ManaCost";
import { NOTCH_DEPTH, NOTCH_END, NOTCH_GAP } from "../casting/pointing";
import { NOTE_GAP, notePlace } from "./SigilParts";
import { usePeople, saidLook } from "../board/people";
import { bandOf } from "../board/tabOrder";
import { useClearOfEdge } from "../board/useClearOfEdge";
import { screenZoom, uiScaleFor, UI_BASE_HEIGHT, unzoomRect } from "../board/uiScale";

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
  const scale = uiScaleFor(layer.height);
  const half = (noteH * scale) / 2;
  const edge = NOTE_GAP * scale;
  const top = Math.min(Math.max(Number(place.top), half + edge), layer.height - half - edge);
  return { ...place, top };
}

/** A note's box moved left of every one of [avoid] it would stand on (the card being cast, the stack). */
export function leftOf(box: NoteRect, avoid: readonly NoteRect[], gap: number): NoteRect {
  return [...avoid]
    .sort((a, b) => b.x - a.x)
    .reduce((at, a) => (overlaps(at, a) ? { ...at, x: a.x - gap - at.w } : at), box);
}

/** What a note says: a title, and where it helps one line. */
interface ControlNoteText {
  title: string;
  line?: string | null | undefined;
}

/** The attributes a control wears for its note (in place of `title`). */
export interface NoteAttrs {
  "data-hover-note": string;
  "data-hover-note-line"?: string;
  /** A note about the card it points at: whose card it is (a seat, or "" unknown). */
  "data-hover-note-card"?: string;
  /** A card note's small capital heading ("Trigger", "Ability"). */
  "data-hover-note-kicker"?: string;
}

/** The note's attributes: spread them on the control (`<button {...noteAttrs("Graveyard", "3 cards")}>`). */
export function noteAttrs(title: string, line?: string | null): NoteAttrs {
  return line
    ? { "data-hover-note": title, "data-hover-note-line": line }
    : { "data-hover-note": title };
}

/** What a note about a card says: its heading, its name, whose card it is, its words. */
interface CardNoteText {
  /** The small grey capital heading ("Trigger", "Ability", a keyword); none for a card or a spell. */
  kicker?: string | null | undefined;
  /** Its name, in the Next label's words for a stack item ("Your Grapeshot's trigger"). */
  name: string;
  /** Whose it is: the name takes its owner's colour (yours gold, theirs red). */
  seat?: number | null | undefined;
  /** The game's words for it, mana as symbols; a new line per mode. */
  line?: string | null | undefined;
}

/**
 * The owner's choice: the note of a card drawn as
 * its picture: the trigger popup's look, its pointer aimed at the card.
 */
export function cardNoteAttrs({ kicker, name, seat, line }: CardNoteText): NoteAttrs {
  return {
    ...noteAttrs(name, line),
    "data-hover-note-card": seat === null || seat === undefined ? "" : String(seat),
    ...(kicker ? { "data-hover-note-kicker": kicker } : {}),
  };
}

/**
 * A count in a note, as the game's words write it (the owner's choice: words.ts):
 * "No cards", "One card", "12 cards" -- [one] and [many] the thing's two forms.
 */
export function countNote(n: number, one: string, many = `${one}s`): string {
  return capital(countWords(Math.max(0, n), one, many));
}

/** The noted control [target] is in, or null. Works across the chat's own window (no `instanceof`). */
function notedOf(target: EventTarget | null): HTMLElement | null {
  const el = target as Element | null;
  if (!el || typeof el.closest !== "function") return null;
  return el.closest<HTMLElement>("[data-hover-note]");
}

/** A note's or a control's words, lower case, without the marks between them. */
function wordsOf(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
}

/**
 * The owner's choice (AGENTS UI-017): true when a note only
 * repeats what its control already says ("Next / To attacks" on the button
 * "Next / To attacks"): such a note is not drawn.
 */
function onlyRepeats(el: HTMLElement, text: ControlNoteText): boolean {
  const shown = new Set(wordsOf(textOf(el)));
  const said = wordsOf(`${text.title} ${text.line ?? ""}`);
  return shown.size > 0 && said.every((w) => shown.has(w));
}

/**
 * The words a control shows, each piece of text apart (the act button's two lines are two spans).
 * Words cut off (a mode ended with "…" after two lines) are not shown.
 */
function textOf(node: Node): string {
  if (node.nodeType === 3) return node.textContent ?? "";
  const el = node as HTMLElement;
  if (el.scrollHeight > el.clientHeight + 1) return "";
  return Array.from(node.childNodes, textOf).join(" ");
}

/** The note an element carries now (a card note's heading and owner too). */
function noteTextOf(el: HTMLElement): ControlNoteText & {
  kicker?: string | null;
  card?: string | null;
} {
  return {
    title: el.getAttribute("data-hover-note") ?? "",
    line: el.getAttribute("data-hover-note-line"),
    kicker: el.getAttribute("data-hover-note-kicker"),
    card: el.getAttribute("data-hover-note-card"),
  };
}

const sameNote = (a: ReturnType<typeof noteTextOf>, b: ReturnType<typeof noteTextOf>) =>
  a.title === b.title && a.line === b.line && a.kicker === b.kicker && a.card === b.card;

interface Shown {
  el: HTMLElement;
  text: ReturnType<typeof noteTextOf>;
  by: "pointer" | "focus";
}

/**
 * The screen's one note: its holder (`.gs-notes`, LEVEL.note, empty and
 * pointer-events: none), and the note of the control pointed at or focused,
 * for every noted control inside the holder's parent (the game screen, the
 * chat's own window, a catalog stage).
 */
export function ControlNotes({ viewerSeat }: { viewerSeat?: number | undefined } = {}) {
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
        return sameNote(text, was.text) ? was : { ...was, text };
      }),
    );
    watch.observe(el, {
      attributes: true,
      attributeFilter: [
        "data-hover-note",
        "data-hover-note-line",
        "data-hover-note-kicker",
        "data-hover-note-card",
      ],
    });
    return () => watch.disconnect();
  }, [shown?.el]);
  return (
    <div ref={holderRef} className="gs-notes">
      {shown &&
        shown.el.isConnected &&
        holderRef.current &&
        !onlyRepeats(shown.el, shown.text) &&
        (shown.text.card === null || shown.text.card === undefined ? (
          <ControlNote anchor={shown.el} text={shown.text} holder={holderRef.current} />
        ) : (
          <CardNote
            anchor={shown.el}
            text={{
              kicker: shown.text.kicker,
              name: shown.text.title,
              line: shown.text.line,
              seat: shown.text.card === "" ? null : Number(shown.text.card),
            }}
            viewerSeat={viewerSeat}
            holder={holderRef.current}
          />
        ))}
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
  useClearOfEdge(self);
  useLayoutEffect(() => {
    // A List choices row's piece too: beside the whole row, never over its
    // choices' words.
    const plate = anchor.closest(".gs-seat, .gs-win-group");
    // In the screen's own units (its zoom undone).
    const z = screenZoom(holder);
    const layer = unzoomRect(holder.getBoundingClientRect(), z);
    const next = plateNotePlace(
      unzoomRect(anchor.getBoundingClientRect(), z),
      plate ? unzoomRect(plate.getBoundingClientRect(), z) : null,
      layer,
      self.current?.offsetHeight ?? 0,
    );
    // Never over the card being cast or the stack: its words are what is being read.
    if (next.right !== undefined && !anchor.closest(".bf-stack-slot, .gs-cast")) {
      const scale = uiScaleFor(layer.height);
      const w = (self.current?.offsetWidth ?? 0) * scale;
      const h = (self.current?.offsetHeight ?? 0) * scale;
      const x = layer.width - Number(next.right) - w;
      const clear = leftOf(
        { x, y: Number(next.top) - h / 2, w, h },
        [
          ...(holder.parentElement?.querySelectorAll(".gs-cast, .bf-stack-slot, .bf-stack-tag") ??
            []),
        ].map((el) => {
          const r = rectOf(unzoomRect(el.getBoundingClientRect(), z));
          return { ...r, x: r.x - layer.left, y: r.y - layer.top };
        }),
        NOTE_GAP * scale,
      );
      next.right = Number(next.right) + x - clear.x;
    }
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

/** A box on the screen, in the screen's own units. */
export interface NoteRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A card note's width before scaling: the Next box's look, a little wider for the words. */
export const CARD_NOTE_W = 250;

/** Where a card note stands, and where its pointer is along its edge. */
interface CardNotePlace {
  /** Its box on the screen (scaled). */
  box: NoteRect;
  /** The side of the card it stands on. */
  side: "left" | "right" | "above" | "below";
  /** Its scale: the side column's (the Next box is drawn at the screen's height over 900). */
  scale: number;
  /** The pointer's middle, along the box's edge, before scaling. */
  notch: number;
}

/**
 * The owner's choice: a card note beside its card, toward the table:
 * on the card's left when the card is in the right part of the screen (the
 * stack), else on its right; its middle level with the card's middle, slid up
 * or down to stay on the screen; its pointer's tip NOTCH_GAP (in 1080 units)
 * from the card. Never over the card or [avoid] (the side column, the Next
 * label): when its side has no room it takes the other side. [beside] is the
 * edge it stands off (the whole plate for a card on a plate), [card] what it
 * aims at. [h] is its height before scaling. In a [row] of cards, where either
 * side would cover the next one, it stands above its card, or below it.
 */
export function cardNotePlace(
  card: NoteRect,
  layer: NoteRect,
  h: number,
  avoid: readonly NoteRect[] = [],
  beside: NoteRect = card,
  row: readonly NoteRect[] = [],
): CardNotePlace {
  const scale = layer.h / 900;
  const w = CARD_NOTE_W * scale;
  const tall = h * scale;
  const gap = NOTCH_GAP * (layer.h / UI_BASE_HEIGHT) + NOTCH_DEPTH * scale;
  const edge = NOTE_GAP * scale;
  const aim = card.y + card.h / 2;
  const y = Math.min(Math.max(aim - tall / 2, layer.y + edge), layer.y + layer.h - edge - tall);
  const at = (side: "left" | "right"): NoteRect => ({
    x: side === "left" ? beside.x - gap - w : beside.x + beside.w + gap,
    y,
    w,
    h: tall,
  });
  const fits = (box: NoteRect) =>
    box.x >= layer.x &&
    box.x + box.w <= layer.x + layer.w &&
    ![...avoid, ...row].some((a) => overlaps(box, a));
  const first = card.x + card.w / 2 - layer.x > layer.w * 0.62 ? "left" : "right";
  const other = first === "left" ? "right" : "left";
  if (row.length > 0 && !fits(at(first)) && !fits(at(other))) {
    const middle = card.x + card.w / 2;
    const x = Math.min(Math.max(middle - w / 2, layer.x + edge), layer.x + layer.w - edge - w);
    const above = card.y - gap - tall;
    const up = above >= layer.y + edge;
    return {
      box: { x, y: up ? above : card.y + card.h + gap, w, h: tall },
      side: up ? "above" : "below",
      scale,
      notch: Math.min(Math.max((middle - x) / scale, NOTCH_END), CARD_NOTE_W - NOTCH_END),
    };
  }
  const side = fits(at(first)) || !fits(at(other)) ? first : other;
  const notch = Math.min(
    Math.max((aim - y) / scale, NOTCH_END),
    Math.max(NOTCH_END, h - NOTCH_END),
  );
  return { box: at(side), side, scale, notch };
}

const rectOf = (r: DOMRect): NoteRect => ({ x: r.left, y: r.top, w: r.width, h: r.height });

/**
 * The owner's choice: the note about a card: the side column's box (a
 * small grey capital heading, the name in its owner's colour, the game's words
 * with mana as symbols), its pointer on the edge facing the card.
 */
export function CardNote({
  anchor,
  text,
  viewerSeat,
  holder,
}: {
  anchor: HTMLElement;
  text: CardNoteText;
  viewerSeat: number | undefined;
  holder: HTMLElement;
}) {
  const [place, setPlace] = useState<CardNotePlace | null>(null);
  const self = useRef<HTMLDivElement | null>(null);
  useClearOfEdge(self);
  useLayoutEffect(() => {
    const z = screenZoom(holder);
    const layer = unzoomRect(holder.getBoundingClientRect(), z);
    const local = (el: Element): NoteRect => {
      const r = rectOf(unzoomRect(el.getBoundingClientRect(), z));
      return { ...r, x: r.x - layer.left, y: r.y - layer.top };
    };
    const scope = holder.parentElement ?? holder;
    const avoid = [...scope.querySelectorAll(".bf-rail, .gs-next")].map(local);
    const plate = anchor.closest(".gs-seat");
    // A stack strip: level with the part of it that shows,
    // standing off its badges (its number and caster's picture), never over them.
    const whole = local(anchor);
    const card = { ...whole, h: whole.h * bandOf(anchor) };
    const tag = anchor.closest(".bf-stack-slot")?.querySelector(".bf-stack-tag");
    const badges = tag ? local(tag) : null;
    const row = [
      ...(anchor.closest("[data-window]")?.querySelectorAll("[data-hover-note-card]") ?? []),
    ].filter((el) => el !== anchor);
    const next = cardNotePlace(
      card,
      { x: 0, y: 0, w: layer.width, h: layer.height },
      self.current?.offsetHeight ?? 0,
      avoid,
      plate
        ? { ...local(plate), y: card.y, h: card.h }
        : badges
          ? {
              ...card,
              x: Math.min(badges.x, card.x),
              w: card.x + card.w - Math.min(badges.x, card.x),
            }
          : card,
      row.map(local),
    );
    // The card being cast may stand where the note would: left of that too.
    next.box = leftOf(
      next.box,
      [...scope.querySelectorAll(".gs-cast")].map(local),
      NOTE_GAP * next.scale,
    );
    setPlace((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
  }, [anchor, holder, text, place]);
  const people = usePeople();
  const tone =
    text.seat === null || text.seat === undefined || viewerSeat === undefined
      ? null
      : text.seat === viewerSeat
        ? "mine"
        : "theirs";
  const style: CSSProperties = place
    ? {
        left: place.box.x,
        top: place.box.y,
        transform: `scale(${place.scale.toFixed(4)})`,
        ["--gs-card-note-notch" as string]: `${place.notch}px`,
      }
    : { visibility: "hidden" };
  return createPortal(
    <div
      ref={self}
      className="gs-control-note gs-card-note"
      data-control-note={text.name}
      data-side={place?.side}
      style={style}
    >
      {text.kicker && <span className="gs-card-note-kicker">{text.kicker}</span>}
      <span className={`gs-card-note-name ${saidLook(people, text.seat, tone)}`}>{text.name}</span>
      {text.line?.split("\n").map((said, i) => (
        <span key={i} className="gs-card-note-said">
          <ManaText text={said} />
        </span>
      ))}
      <i className="gs-card-note-notch" />
    </div>,
    holder,
  );
}

function NoteWords({ title, line }: ControlNoteText) {
  // A mana code in a note ("Reroll the 4 for {1}?") is its symbol.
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
 * The owner's choice: a message as the note lays it out: the title,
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
 * The game's answer to something you did (a refusal, a card that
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
