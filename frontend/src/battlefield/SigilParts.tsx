// Spec 0178 (Phase 12 Standard 6 step 1; Decisions 49-52) -- a sigil as the
// card draws it, and the pieces round it:
//
//   - `Sigil`: its tile (SigilTile.tsx, spec 0193: a cut-corner silver tile
//     whose rim light is its group's colour, the raised ivory emblem). It grows with the card and is never under 20 px
//     (`sigilH`: 0.17 of the card's height, 23 px on a Normal card at
//     1920x1080, more on a Compact one so it stays 20).
//   - `SigilNote`: pointing at a sigil shows its own note -- its picture, its
//     name and one line -- in the window family, beside it, through the
//     pop-out layer's portal (Standard 1: over cards and arrows, under
//     windows). It replaces the one browser tooltip for the whole column. It
//     never takes the pointer.
//   - `StateStrip`: attacking, blocking and tapped as state sigils where the
//     words were, side by side when two apply (Decision 51 D8a): no word is
//     written across a card's picture.
//   - `HasteSigil`: haste only on the turn it matters, where the zZz would
//     be (Decision 49 D1 (ii)).
//   - Spec 0182 (Decision 50 D3): a given sigil wears a plain "+" corner (a
//     keyword counter's, a counter dot instead), its note says where it came
//     from, and pointing at it lights the card that gives it -- its tab when
//     it is attached, else the card itself (`lightSources`).

import {
  useEffect,
  useLayoutEffect,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { type CardMark } from "./marks";
import { SIGILS } from "./sigils";
import { SigilTile } from "./SigilTile";
import { popOutHolder } from "./PopOut";

/** A sigil's share of its card's height (spec 0085's square: 23 px on a Normal card at 1080). */
export const SIGIL_H = 0.17;
/** Never smaller than this many pixels, at any card size (Decision 50). */
export const SIGIL_MIN_PX = 20;

/** The share of the card's height a sigil takes on a card drawn [drawnH] px tall: never under 20 px. */
export function sigilH(drawnH: number | undefined): number {
  if (drawnH === undefined || !(drawnH > 0)) return SIGIL_H;
  return Math.max(SIGIL_H, SIGIL_MIN_PX / drawnH);
}

/** A card's width over its height (layout.ts CARD_ASPECT, 5:7). */
export const CARD_W = 0.7143;
/** The left column's left edge (battlefield.css .bf-badges), and the same edge kept on the right. */
export const COLUMN_LEFT = 0.03;
/** Between the strip's sigils (battlefield.css .bf-strip gap). */
export const STRIP_GAP = 0.03;
/** Between the column and the strip when the strip makes way (the column's own gap, BADGE_GAP). */
export const STRIP_CLEAR = 0.018;

/**
 * Spec 0178 (Decision 49 D1, the attacking Nighthawk) -- where the middle
 * strip stands across the card, in card heights from its left edge, and
 * whether a sigil-wide column clears it. Centred when that already clears
 * a sigil in the column; else moved right just far enough to clear it, if
 * it still fits inside the card; else centred, and the column steps over it
 * (`clears` false).
 */
export function stripPlace(n: number, h: number): { left: number; clears: boolean } {
  const w = n * h + Math.max(0, n - 1) * STRIP_GAP;
  const centred = CARD_W / 2 - w / 2;
  const want = COLUMN_LEFT + h + STRIP_CLEAR;
  if (centred >= want - 1e-9) return { left: centred, clears: true };
  if (want + w <= CARD_W - COLUMN_LEFT + 1e-9) return { left: want, clears: true };
  return { left: centred, clears: false };
}

/** The older class each sigil kept from the spec that first drew it (tests and motion find them). */
const OLD_CLASS: Partial<Record<CardMark["sigil"], string>> = {
  ring: "bf-mark-ring",
  copy: "bf-mark-copy",
  phased: "bf-mark-phased",
  regen: "bf-mark-shield",
  indestructible: "bf-mark-hex",
  paired: "bf-mark-pair",
  lost: "bf-mark-lost",
  prepared: "bf-mark-prepared",
  prevent: "bf-mark-prevent",
};

/** The class list of a sigil's square: the sigil look, its rim, and its older name. */
export function sigilClass(mark: Pick<CardMark, "sigil">): string {
  const kind = SIGILS[mark.sigil];
  const old = OLD_CLASS[mark.sigil] ?? (kind.group === null ? "bf-mark-strip" : "bf-mark-kw");
  return `bf-mark bf-sigil bf-rim-${kind.rim} ${old}`;
}

/**
 * One sigil: its tile (spec 0193, Decision 65: the card tile, the emblem 80%
 * of it), with an optional body over the face in place of its emblem (a
 * prepared spell's art).
 */
export function Sigil({
  mark,
  leaving,
  markOf,
  children,
}: {
  mark: CardMark;
  leaving?: boolean | undefined;
  /** Spec 0082 -- the prepared spell's id (its picture rises from here). */
  markOf?: string | undefined;
  children?: ReactNode;
}) {
  return (
    <span
      className={sigilClass(mark)}
      data-mark={mark.key}
      data-sigil={mark.sigil}
      data-rim={SIGILS[mark.sigil].rim}
      data-note={mark.words}
      data-leaving={leaving ? "true" : undefined}
      data-mark-of={markOf}
      {...(mark.sigil === "copy" ? { "data-copy-mark": "true" } : {})}
      {...(mark.kwCounter
        ? { "data-kw-counter": mark.kwCounter }
        : mark.given
          ? { "data-given": "true", "data-given-by": mark.given.by.join(" ") || undefined }
          : {})}
    >
      <SigilTile
        mode="card"
        id={mark.sigil}
        colours={mark.colours}
        letter={mark.letter}
        bare={children !== undefined && children !== null}
      />
      {children}
      {mark.n !== undefined && <b className="bf-sigil-n">{mark.n}</b>}
    </span>
  );
}

/** What a note says: one sigil's title and line, or the "+N" list. */
export interface NoteText {
  title: string;
  line?: string | undefined;
  /** The sigil drawn big in the note (none for "+N"). */
  mark?: CardMark | undefined;
  /** "+N": what folded, one per line. */
  list?: readonly string[] | undefined;
}

/**
 * Spec 0197 (Canvas 23) -- [text] with the other player's name in it drawn in
 * their words' colour (`bf-said-theirs`, spec 0192); plain text otherwise.
 */
export function SaidWords({ text, theirs }: { text: string; theirs?: string | undefined }) {
  const at = theirs ? text.indexOf(theirs) : -1;
  if (!theirs || at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <span className="bf-said-theirs">{theirs}</span>
      {text.slice(at + theirs.length)}
    </>
  );
}

/** The pointing note of [mark]: its name and one line (the approved sheet's words). */
export function noteOf(mark: CardMark): NoteText {
  // Spec 0182 -- a given one says where it came from, under its line.
  return mark.given
    ? { title: mark.words, line: mark.meaning, mark, list: [mark.given.line] }
    : { title: mark.words, line: mark.meaning, mark };
}

/**
 * Spec 0182 (Decision 50 D3) -- light (or stop lighting) the cards that give
 * a sigil: each source's tab when it is attached here or anywhere (an Aura,
 * an Equipment), else the card itself on the battlefield. Only ids the game
 * named; nothing is lit for "given by an effect".
 */
export function lightSources(doc: Document, ids: readonly string[], on: boolean): void {
  for (const id of ids) {
    const sel = `[data-object-id="${CSS.escape(id)}"]`;
    const tabs = doc.querySelectorAll<HTMLElement>(`.bf-tag${sel}`);
    const els = tabs.length > 0 ? tabs : doc.querySelectorAll<HTMLElement>(`.bf-card${sel}`);
    for (const el of els) {
      if (on) el.dataset["lit"] = "source";
      else delete el.dataset["lit"];
    }
  }
}

/**
 * Spec 0182 -- pointing at a tab (Rancor on the Bears) lights everything it
 * gives: the sigils and the number that name it.
 */
export function lightGiven(doc: Document, sourceId: string, on: boolean): void {
  for (const el of doc.querySelectorAll<HTMLElement>(
    `[data-given-by~="${CSS.escape(sourceId)}"]`,
  )) {
    if (on) el.dataset["lit"] = "given";
    else delete el.dataset["lit"];
  }
}

/**
 * Pointing at a sigil (mouse or pen; a touch has no pointing): which one,
 * and its element (the note stands beside it). One per card piece.
 */
export function useSigilPointing(): {
  pointed: { el: HTMLElement; note: NoteText } | null;
  on: (note: NoteText) => {
    onPointerEnter: (event: PointerEvent<HTMLElement>) => void;
    onPointerLeave: (event: PointerEvent<HTMLElement>) => void;
  };
} {
  const [pointed, setPointed] = useState<{ el: HTMLElement; note: NoteText } | null>(null);
  // Spec 0182 -- a sigil that goes (or changes) while pointed at leaves nothing lit.
  useEffect(
    () => () => {
      const by = pointed?.note.mark?.given?.by ?? [];
      if (pointed && by.length) lightSources(pointed.el.ownerDocument, by, false);
    },
    [pointed],
  );
  return {
    pointed,
    on: (note) => ({
      onPointerEnter: (event) => {
        if (event.pointerType === "touch") return;
        setPointed({ el: event.currentTarget, note });
        const by = note.mark?.given?.by ?? [];
        if (by.length) lightSources(event.currentTarget.ownerDocument, by, true);
      },
      onPointerLeave: (event) => {
        const el = event.currentTarget;
        setPointed((was) => (was && was.el === el ? null : was));
        const by = note.mark?.given?.by ?? [];
        if (by.length) lightSources(el.ownerDocument, by, false);
      },
    }),
  };
}

/** The gap between a sigil and its note, in pixels at 1080 (it grows with the screen). */
export const NOTE_GAP = 8;

/**
 * Where a note stands, in the pop-out layer's pixels: beside the sigil on its
 * right, or on its left when the sigil is in the right part of the screen;
 * its middle level with the sigil's. The note grows with the screen's height
 * past 1080 (as the plates do), never shrinks under it.
 */
export function notePlace(anchor: DOMRect, layer: DOMRect): CSSProperties {
  const scale = Math.max(1, layer.height / 1080);
  const middle = anchor.top + anchor.height / 2 - layer.top;
  const onLeft = anchor.left + anchor.width / 2 - layer.left > layer.width * 0.62;
  const transform = `translateY(-50%) scale(${scale.toFixed(4)})`;
  return onLeft
    ? {
        right: layer.right - anchor.left + NOTE_GAP * scale,
        top: middle,
        transform,
        transformOrigin: "right center",
      }
    : {
        left: anchor.right - layer.left + NOTE_GAP * scale,
        top: middle,
        transform,
        transformOrigin: "left center",
      };
}

/** The note itself, through the pop-out layer's portal (nothing without a game screen's layer). */
export function SigilNote({ anchor, note }: { anchor: HTMLElement; note: NoteText }) {
  const [style, setStyle] = useState<CSSProperties | null>(null);
  const holder = popOutHolder(anchor);
  useLayoutEffect(() => {
    if (!holder) return;
    const next = notePlace(anchor.getBoundingClientRect(), holder.getBoundingClientRect());
    setStyle((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
  }, [anchor, holder, note]);
  if (!holder || !style) return null;
  return createPortal(
    <div
      className="bf-sigil-note"
      data-sigil-note={note.mark?.sigil ?? "more"}
      style={style}
      role="tooltip"
    >
      {note.mark && (
        <span className={`${sigilClass(note.mark)} bf-sigil-big`} aria-hidden="true">
          {/* Spec 0193 -- drawn large: the full tile, bevel and rim light. */}
          <SigilTile
            mode="full"
            id={note.mark.sigil}
            colours={note.mark.colours}
            letter={note.mark.letter}
          />
        </span>
      )}
      <span className="bf-sigil-note-words">
        <b>
          <SaidWords text={note.title} theirs={note.mark?.theirs} />
        </b>
        {note.line && <span>{note.line}</span>}
        {note.list?.map((l) => (
          <span key={l}>{l}</span>
        ))}
      </span>
    </div>,
    holder,
  );
}

/**
 * The middle strip: attacking, blocking and tapped, side by side, where the
 * words were. [h] is the sigils' share of the card's height (`sigilH`).
 */
export function StateStrip({ marks, h }: { marks: readonly CardMark[]; h: number }) {
  const { pointed, on } = useSigilPointing();
  if (marks.length === 0) return null;
  return (
    <span
      className="bf-strip"
      data-strip={marks.map((m) => m.sigil).join(" ")}
      style={{
        ["--sigil-h" as string]: h.toFixed(4),
        // Centred, or moved right to clear the left column (stripPlace).
        ["--strip-left" as string]: stripPlace(marks.length, h).left.toFixed(4),
      }}
    >
      {marks.map((m) => (
        <span key={m.key} className="bf-strip-at" {...on(noteOf(m))}>
          <Sigil mark={m} />
        </span>
      ))}
      {pointed && <SigilNote anchor={pointed.el} note={pointed.note} />}
    </span>
  );
}

/** Haste, on the turn it matters: where the zZz would be (bone rim, the bolt). */
export const HASTE_MARK: CardMark = {
  key: "haste",
  sigil: "haste",
  words: "Haste",
  meaning: SIGILS.haste.meaning,
};

export function HasteSigil({ h }: { h: number }) {
  const { pointed, on } = useSigilPointing();
  return (
    <span
      className="bf-haste"
      style={{ ["--sigil-h" as string]: h.toFixed(4) }}
      {...on(noteOf(HASTE_MARK))}
    >
      <Sigil mark={HASTE_MARK} />
      {pointed && <SigilNote anchor={pointed.el} note={pointed.note} />}
    </span>
  );
}
