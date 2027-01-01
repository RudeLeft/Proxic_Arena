// The owner's choice: a sigil as the
// card draws it, and the pieces round it:
//
//   - `Sigil`: its tile (SigilTile.tsx, a cut-corner silver tile
//     whose rim light is its group's colour, the raised ivory emblem). It grows with the card and is never under 20 px
//     (`sigilH`: 0.17 of the card's height, 23 px on a Normal card at
//     1920x1080, more on a Compact one so it stays 20).
//   - `SigilNote`: pointing at a sigil shows its own note -- its picture, its
//     name and one line -- in the window family, beside it, through the
//     pop-out layer's portal (Standard 1: over cards and arrows, under
//     windows). It replaces the one browser tooltip for the whole column. It
//     never takes the pointer.
//   - `StateStrip`: attacking and blocking as state sigils where the words
//     would be: no word is written across a card's picture.
//   - `TapMark`: the one tap mark (the owner's choice), the grey tapped sigil on
//     the card's top-left corner (`tapPlace`).
//   - `HasteSigil`: haste only on the turn it matters, where the zZz would
//     be.
//   - The owner's choice: a given sigil wears a plain "+" corner (a keyword
//     counter's, a counter dot instead), its note says where it came from, and
//     pointing at it lights the card that gives it -- its tab when it is
//     attached, else the card itself (`lightSources`).

import { ManaText } from "../card/ManaCost";
import {
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { actHandlers, type OnInspect, type OnPick } from "../board/cardClicks";
import { type CardMark } from "./marks";
import { sameProps } from "../board/sameProps";
import { SIGILS } from "./sigils";
import { SigilTile } from "./SigilTile";
import { popOutHolder } from "../plate/PopOut";
import { useClearOfEdge } from "../board/useClearOfEdge";
import { screenZoom, uiScaleFor, unzoomRect } from "../board/uiScale";
import { andList } from "../../base/words";

/** A sigil's share of its card's height (23 px on a Normal card at 1080). */
export const SIGIL_H = 0.17;
/** Never smaller than this many pixels, at any card size (the owner's choice). */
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
 * The owner's choice (the attacking Nighthawk): where the middle
 * strip stands across the card, in card heights from its left edge, and
 * whether a sigil-wide column clears it. Centred when that already clears
 * a sigil in the column; else moved right just far enough to clear it, if
 * it still fits inside the card; else centred, and the column steps over it
 * (`clears` false). Where the next card covers its right,
 * in the middle of the share that shows, whole. Its top is where a sigil's
 * centred on the card would be, under the zZz and the target pointer; it
 * grows down from there.
 */
export function stripPlace(
  n: number,
  h: number,
  shown = 1,
): { left: number; top: number; size: number; clears: boolean } {
  const size = n === 1 ? emblemSize(h, shown) : h;
  const top = 0.5 - h / 2;
  const w = n * size + Math.max(0, n - 1) * STRIP_GAP;
  const at = stripAt(w, h);
  if (at.left + w <= CARD_W * shown) return { ...at, top, size };
  return { left: Math.max(0, (CARD_W * shown - w) / 2), top, size, clears: false };
}

/** The attacking sword's and blocking shield's share of the card's height (48 px on a 190 px card). */
export const EMBLEM_H = 0.25;

/**
 * The owner's choice: the combat emblem is larger than a sigil [h]. Where a
 * small card's sigils are at their least size it gives way, so it still stands
 * between the left column and the pick gem, and inside the share that shows.
 */
function emblemSize(h: number, shown: number): number {
  const room = GEM_LEFT - STRIP_CLEAR - (COLUMN_LEFT + h + STRIP_CLEAR);
  return Math.max(h, Math.min((h * EMBLEM_H) / SIGIL_H, room, CARD_W * shown));
}

/** The strip's place on a card nothing covers. */
function stripAt(w: number, h: number): { left: number; clears: boolean } {
  const centred = CARD_W / 2 - w / 2;
  const want = COLUMN_LEFT + h + STRIP_CLEAR;
  if (centred >= want - 1e-9) return { left: centred, clears: true };
  if (want + w <= CARD_W - COLUMN_LEFT + 1e-9) return { left: want, clears: true };
  return { left: centred, clears: false };
}

/**
 * The owner's choice: the ONE tap mark: the grey
 * tapped sigil on the card's top-left corner (was the middle strip), however
 * the card was tapped. The owner's condition: it never covers another sigil
 * or icon, nor the card's name. So it stands inside the name bar's band (its
 * foot on the bar's foot, poking at most TAP_POKE above the card), its left
 * edge on the left column's; the name starts after it (`nameClear`). Every
 * box here is in card heights from the card's top-left corner, the numbers
 * the style sheets use (battlefield.css `.bf-tap`, `.bf-bar`; game.css
 * `.bf-gem`), held by tapMark.test.tsx.
 */
/** The name bar's height (battlefield.css .bf-bar). */
export const NAME_BAR_H = 0.132;
/**
 * The pick gem's box (game.css .bf-gem): its side, and its left and top.
 * The owner's choice: on the picture, at its right, under the target
 * pointer and its share, right of the middle strip and the left column (was
 * 0.34 over the top-left corner and the name).
 */
export const GEM_SIZE = 0.19;
export const GEM_LEFT = 0.51;
export const GEM_TOP = 0.37;
/** Between the tap mark and what it stands beside (the name after it). */
export const TAP_GAP = 0.02;
/**
 * The most the tap mark rises above the card: clear of the target pointer
 * (its foot 0.078 of the card above it, at most 160 px of card) and, tilted,
 * of the size on the bottom bar of a card in the line above. On a card under
 * 116 px the 20 px sigil is taller than the bar and this much above it: on
 * the smallest card drawn (90 px, 1920x947 Compact) its foot stays above the
 * zZz, the pile's count and the column (tapMark.test.tsx ).
 */
export const TAP_POKE = 0.068;

/** Where the tap mark stands on a card whose sigils are [h] of its height. */
export function tapPlace(h: number): {
  left: number;
  top: number;
  size: number;
  nameClear: number;
} {
  const left = COLUMN_LEFT;
  const top = Math.max(NAME_BAR_H - h, -TAP_POKE);
  return { left, top, size: h, nameClear: left + h + TAP_GAP };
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
 * One sigil: its tile (the owner's choice: the card tile, the emblem 80%
 * of it), with an optional body over the face in place of its emblem (a
 * prepared spell's art). (fix 4) drawn again only when its mark
 * says something else (`Sigil`, below).
 */
function SigilView({
  mark,
  leaving,
  markOf,
  children,
}: {
  mark: CardMark;
  leaving?: boolean | undefined;
  /** The prepared spell's id (its picture rises from here). */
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
        holds={mark.holds}
        bare={children !== undefined && children !== null}
      />
      {children}
      {mark.n !== undefined && <b className="bf-sigil-n">{mark.n}</b>}
    </span>
  );
}
export const Sigil = memo(SigilView, sameProps);

/** What a note says: one sigil's title and line, or the "+N" list. */
export interface NoteText {
  title: string;
  line?: string | undefined;
  /** The sigil drawn big in the note (none for "+N"). */
  mark?: CardMark | undefined;
  /** "+N": what folded, one per line. */
  list?: readonly string[] | undefined;
  /**
   * The owner's choice: the one mark a card has room for: the
   * marks that did not fit, named ("Also on this card: Lifelink and Ward").
   */
  also?: readonly string[] | undefined;
}

/**
 * [text] with the other player's name in it drawn in
 * their words' colour (`bf-said-theirs`); plain text otherwise.
 */
export function SaidWords({ text, theirs }: { text: string; theirs?: string | undefined }) {
  const at = theirs ? text.indexOf(theirs) : -1;
  if (!theirs || at < 0) return <ManaText text={text} />;
  return (
    <>
      <ManaText text={text.slice(0, at)} />
      <span className="bf-said-theirs">{theirs}</span>
      <ManaText text={text.slice(at + theirs.length)} />
    </>
  );
}

/** The pointing note of [mark]: its name and one line (the approved sheet's words). */
export function noteOf(mark: CardMark): NoteText {
  // A given one says where it came from, under its line.
  return mark.given
    ? { title: mark.words, line: mark.meaning, mark, list: [mark.given.line] }
    : { title: mark.words, line: mark.meaning, mark };
}

/**
 * The owner's choice: light (or stop lighting) the cards that give
 * a sigil: each source's tab when it is attached here or anywhere (an Aura,
 * an Equipment), else the card itself on the battlefield. Only ids the game
 * named; nothing is lit for "given by an effect".
 */
function lightSources(doc: Document, ids: readonly string[], on: boolean): void {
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
 * Pointing at a tab (Rancor on the Bears) lights everything it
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
  /** The note of the sigil pointed at, as that sigil is drawn now; after the sigils in the page. */
  noteNow: () => ReactNode;
  on: (
    note: NoteText,
    key?: string,
  ) => {
    onPointerEnter: (event: PointerEvent<HTMLElement>) => void;
    onPointerLeave: (event: PointerEvent<HTMLElement>) => void;
  };
} {
  const [pointed, setPointed] = useState<{ el: HTMLElement; key: string; note: NoteText } | null>(
    null,
  );
  // A sigil that goes (or changes) while pointed at leaves nothing lit.
  useEffect(
    () => () => {
      const by = pointed?.note.mark?.given?.by ?? [];
      if (pointed && by.length) lightSources(pointed.el.ownerDocument, by, false);
    },
    [pointed],
  );
  // Its note goes with it: a browser says nothing when what
  // is under the pointer is taken away. After every drawing of its card.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- after EVERY drawing; it ends at null
  useEffect(() => {
    if (pointed && !pointed.el.isConnected) setPointed(null);
  });
  // The notes of this drawing: a count changing under the pointer changes its note.
  const drawn = new Map<string, NoteText>();
  return {
    noteNow: () =>
      pointed && <SigilNote anchor={pointed.el} note={drawn.get(pointed.key) ?? pointed.note} />,
    on: (note, key = note.mark?.key ?? note.title) => {
      drawn.set(key, note);
      return {
        onPointerEnter: (event) => {
          if (event.pointerType === "touch") return;
          setPointed({ el: event.currentTarget, key, note });
          const by = note.mark?.given?.by ?? [];
          if (by.length) lightSources(event.currentTarget.ownerDocument, by, true);
        },
        onPointerLeave: (event) => {
          const el = event.currentTarget;
          setPointed((was) => (was && was.el === el ? null : was));
          const by = note.mark?.given?.by ?? [];
          if (by.length) lightSources(el.ownerDocument, by, false);
        },
      };
    },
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
  const scale = uiScaleFor(layer.height);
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
  const self = useRef<HTMLDivElement | null>(null);
  useClearOfEdge(self);
  const holder = popOutHolder(anchor);
  useLayoutEffect(() => {
    if (!holder) return undefined;
    // In the screen's own units (its zoom undone).
    const place = () => {
      const z = screenZoom(holder);
      const next = notePlace(
        unzoomRect(anchor.getBoundingClientRect(), z),
        unzoomRect(holder.getBoundingClientRect(), z),
      );
      setStyle((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
    };
    place();
    // The owner's choice: it moves with its card while the
    // card slides (a row closing up), never left where the card was.
    let frame = requestAnimationFrame(function follow() {
      place();
      frame = requestAnimationFrame(follow);
    });
    return () => cancelAnimationFrame(frame);
  }, [anchor, holder, note]);
  if (!holder || !style) return null;
  return createPortal(
    <div
      ref={self}
      className="bf-sigil-note"
      data-sigil-note={note.mark?.sigil ?? "more"}
      style={style}
    >
      {note.mark && (
        <span className={`${sigilClass(note.mark)} bf-sigil-big`}>
          {/* Drawn large: the full tile, bevel and rim light. */}
          <SigilTile
            mode="full"
            id={note.mark.sigil}
            colours={note.mark.colours}
            letter={note.mark.letter}
            holds={note.mark.holds}
          />
        </span>
      )}
      <span className="bf-sigil-note-words">
        <b>
          <SaidWords text={note.title} theirs={note.mark?.theirs} />
        </b>
        {note.line && (
          <span>
            <ManaText text={note.line} />
          </span>
        )}
        {note.list?.map((l) => (
          <span key={l}>
            <ManaText text={l} />
          </span>
        ))}
        {note.also && note.also.length > 0 && <span>Also on this card: {andList(note.also)}</span>}
      </span>
    </div>,
    holder,
  );
}

/**
 * The middle strip: attacking or blocking, where the words were (tapped is the
 * corner's tap mark). [h] is the sigils' share of the card's height (`sigilH`).
 */
export function StateStrip({
  marks,
  h,
  shown = 1,
}: {
  marks: readonly CardMark[];
  h: number;
  /** How much of its card shows, from its left (effects.ts shownShare). */
  shown?: number;
}) {
  const { noteNow, on } = useSigilPointing();
  if (marks.length === 0) return null;
  const at = stripPlace(marks.length, h, shown);
  return (
    <span
      className="bf-strip"
      data-strip={marks.map((m) => m.sigil).join(" ")}
      style={{
        ["--sigil-h" as string]: at.size.toFixed(4),
        // Centred, or moved right to clear the left column (stripPlace).
        ["--strip-left" as string]: at.left.toFixed(4),
        ["--strip-top" as string]: at.top.toFixed(4),
      }}
    >
      {marks.map((m) => (
        <span key={m.key} className="bf-strip-at" {...on(noteOf(m))}>
          <Sigil mark={m} />
        </span>
      ))}
      {noteNow()}
    </span>
  );
}

/** The tapped sigil, as the tap mark wears it. */
const TAPPED_MARK: CardMark = {
  key: "tapped",
  sigil: "tapped",
  words: SIGILS.tapped.name,
  meaning: SIGILS.tapped.meaning,
};

/** What the tap mark's clicks are made of: the card's (actHandlers). */
interface TapPick {
  id: string;
  ids: readonly string[];
  onPick: OnPick | undefined;
  onInspect: OnInspect | undefined;
}

/**
 * The owner's choice: the tap mark on a tapped card's top-left corner
 * (tapPlace). It stands beside the
 * card (the card clips its edge, as the gem's), so a click or a right click
 * on it is the card's own (taking back a tapped land works through it);
 * pointing at it shows its note. It makes its clicks from [pick], so a card
 * drawn again with the same size, gem and pick keeps it as it was (`TapMark`,
 * below).
 */
function TapMarkView({ h, pick }: { h: number; pick?: TapPick | undefined }) {
  const { noteNow, on } = useSigilPointing();
  const at = tapPlace(h);
  const { onClick, onContextMenu } = pick
    ? actHandlers(pick.id, pick.ids, pick.onPick, pick.onInspect)
    : { onClick: undefined, onContextMenu: undefined };
  return (
    <span
      className="bf-tap"
      style={{
        ["--sigil-h" as string]: h.toFixed(4),
        ["--tap-left" as string]: at.left.toFixed(4),
        ["--tap-top" as string]: at.top.toFixed(4),
      }}
      onClick={onClick}
      onContextMenu={onContextMenu}
      {...on(noteOf(TAPPED_MARK))}
    >
      <Sigil mark={TAPPED_MARK} />
      {noteNow()}
    </span>
  );
}
export const TapMark = memo(TapMarkView, sameProps);

/** The "seen" sigil, as the seen mark wears it. */
const SEEN_MARK: CardMark = {
  key: "seen",
  sigil: "seen",
  words: SIGILS.seen.name,
  meaning: SIGILS.seen.meaning,
};

/**
 * The hand's pick gem (game.css `.bf-gem-top`: left 50%, its margin half
 * the gem): its left edge, in card heights from the card's left.
 */
export const HAND_GEM_LEFT = CARD_W / 2 - GEM_SIZE / 2;

/**
 * The owner's choice: where the "seen" eye
 * stands on a hand or reading card whose sigils are [h] of its height: the
 * top-left corner in your hand (inside the name bar's band, as the tap mark,
 * poking at most TAP_POKE out), the bottom-left in theirs (its top is off
 * the screen), mirrored. Its right edge stays TAP_GAP short of the hand's pick
 * gem (top middle), so with a gem it moves left, never under the gem. A hand
 * card is never tapped and never wears the target pointer; the pay signs
 * take this corner only instead of it. The bar it sits in starts after it
 * (`clear`). Card heights from the card's corner.
 */
export function seenPlace(h: number): { left: number; edge: number; clear: number } {
  const left = Math.min(COLUMN_LEFT, HAND_GEM_LEFT - TAP_GAP - h);
  return { left, edge: Math.max(NAME_BAR_H - h, -TAP_POKE), clear: left + h + TAP_GAP };
}

/**
 * The eye on a hand card the other player has seen, and on its
 * reading card: the mark tile (bone rim, no ring), at `seenPlace`. Not
 * pointable: the card's own words say who has seen it.
 */
export function SeenMark({ h, corner }: { h: number; corner: "top-left" | "bottom-left" }) {
  const at = seenPlace(h);
  return (
    <span
      className={`bf-seen bf-seen-${corner}`}
      data-sign="seen"
      style={{
        ["--sigil-h" as string]: h.toFixed(4),
        ["--seen-left" as string]: at.left.toFixed(4),
        ["--seen-edge" as string]: at.edge.toFixed(4),
      }}
    >
      <Sigil mark={SEEN_MARK} />
    </span>
  );
}

/** The pile fan's three marks, as the fan card wears them. */
const FAN_MARKS: Record<"foretold" | "plotted" | "ability", CardMark> = {
  foretold: {
    key: "foretold",
    sigil: "foretold",
    words: SIGILS.foretold.name,
    meaning: SIGILS.foretold.meaning,
  },
  plotted: {
    key: "plotted",
    sigil: "plotted",
    words: SIGILS.plotted.name,
    meaning: SIGILS.plotted.meaning,
  },
  ability: {
    key: "usable",
    sigil: "usable",
    words: SIGILS.usable.name,
    meaning: SIGILS.usable.meaning,
  },
};

/**
 * The owner's choice: a pile-fan card's mark
 * (foretold an eye, plotted a clock, an ability usable from there a bolt):
 * the mark tile with the bone rim, the seen eye's size (`sigilH` of the fan
 * card; battlefield.css `.bf-fan-mark`). Not pointable: the card's own words
 * say it.
 */
export function FanMark({ kind, h }: { kind: keyof typeof FAN_MARKS; h: number }) {
  return (
    <span
      className="bf-fan-mark"
      data-square={kind}
      style={{ ["--sigil-h" as string]: h.toFixed(4) }}
    >
      <Sigil mark={FAN_MARKS[kind]} />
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
  const { noteNow, on } = useSigilPointing();
  return (
    <span
      className="bf-haste"
      style={{ ["--sigil-h" as string]: h.toFixed(4) }}
      {...on(noteOf(HASTE_MARK))}
    >
      <Sigil mark={HASTE_MARK} />
      {noteNow()}
    </span>
  );
}
