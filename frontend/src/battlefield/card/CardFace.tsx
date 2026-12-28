// A card's face when it has no picture yet, and with one.

import { sameProps } from "../board/sameProps";
import { memo, useRef } from "react";
import { useFit } from "../../ui/FitName";
import { ManaCost, manaSymbols } from "./ManaCost";
import { RulesWords } from "./RulesWords";
import { orList, pictureSymbol, symbolWords } from "../../base/words";
import { type Figure, SizeFigure } from "./SizeFigure";
import type { StackView } from "../board/boardTypes";

/** The canvas's palette, by what a card is (§7.40: the type also shows
 * as a glyph and words, never colour alone). */
export type Look = "land" | "creature" | "artifact" | "walker";
/** Spec 0266 item 9 -- the face colour of a table card with no picture. */
export type Hue = "white" | "blue" | "black" | "red" | "green" | "none";
const HUES: Record<string, Hue> = { W: "white", U: "blue", B: "black", R: "red", G: "green" };
/** Its one colour by its printed cost; "none" for several or none. */
export function hueOf(manaCost: string | null | undefined): Hue {
  const found = new Set(
    manaSymbols(manaCost ?? null)
      .flatMap((s) => s.split(""))
      .filter((c) => c in HUES),
  );
  return found.size === 1 ? HUES[[...found][0]!]! : "none";
}
export function lookOf(kind: string, types: string): Look {
  if (kind === "creature") return "creature";
  if (kind === "land") return "land";
  if (/\bPlaneswalker\b/.test(types)) return "walker";
  return "artifact";
}
const GLYPH: Record<Look, string> = {
  land: "M12 20 V7 M12 7 L7 12 M12 7 L17 12",
  creature: "M4 18 L10 8 L14 14 L17 10 L20 18 Z",
  artifact: "M12 4 V20 M4 12 H20 M6.5 6.5 L17.5 17.5 M17.5 6.5 L6.5 17.5",
  walker: "M12 3 L19 9 V17 L12 21 L5 17 V9 Z",
};

/** Spec 0028 — the stack object whose line shows: the pointed one, else the front. */
export function stackFocus(
  stack: readonly StackView[] | undefined,
  pointed: string | null | undefined,
) {
  if (!stack || stack.length === 0) return null;
  return pointed && stack.some((s) => s.id === pointed) ? pointed : stack[0]!.id;
}

/** Spec 0113 (W1-277, W1-278) -- what a land makes, said: "green or blue mana". */
/** Spec 0234 -- a note's line starts with a capital. */
export const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function makesWords(makes: readonly string[]): string {
  return `${orList(makes.map((m) => symbolWords(pictureSymbol(m))))} mana`;
}

/** A stack object's kind, on its card's bottom bar. */
export const STACK_KIND: Record<string, string> = {
  spell: "Spell",
  ability: "Ability",
  trigger: "Trigger",
};

export function Glyph({ look, className }: { look: Look; className: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24">
      <path d={GLYPH[look]} />
    </svg>
  );
}

/** The type line's first part, as the canvas's bottom bar shows it:
 * "Creature — Angel" reads "Creature". */
export function shortType(types: string): string {
  const head = types.split(/\s+—\s+/)[0] ?? "";
  return head.replace(/\bBasic\s+/, "");
}

/** Current power/toughness, or a planeswalker's loyalty, from Forge
 * (§7.20) -- never printed values. */
export function figure(card: {
  power: number | null;
  toughness: number | null;
  counters?: readonly { name: string; count: number }[];
}): string {
  if (card.power !== null && card.toughness !== null) return `${card.power}/${card.toughness}`;
  // Spec 0182 (Decision 50 D4) -- a battle's defense, in its bottom bar as loyalty is.
  const loyalty =
    card.counters?.find((c) => c.name === "LOYALTY") ??
    card.counters?.find((c) => c.name === "DEFENSE");
  return loyalty ? String(loyalty.count) : "";
}

function CardFaceView({
  name,
  look,
  type,
  pt,
  art,
  crop,
  faceDown,
  known,
  cost,
  costChange,
  costFirst,
  figure,
  fit = false,
  nameStickers,
  text,
  hue,
  flipped = false,
}: {
  name: string;
  /**
   * Spec 0266 item 9 (Decision 134 Q9) -- a table card with no picture: its
   * name across the window in the card-title letters, on a face of its
   * colour ("none": several colours or none, the look's own face). Set, it
   * replaces `text` and the look's mark.
   */
  hue?: Hue | undefined;
  /**
   * Spec 0230 (Phase 12 Decision 100) -- a flipped Kamigawa card: the
   * picture's window turned upside down, as the printed card is (CR 710.2).
   * Words drawn in its place stay upright.
   */
  flipped?: boolean | undefined;
  /**
   * Spec 0220 (Decision 95 S4 A) -- its rules text, drawn in the picture's
   * place when it has no picture (the game sends it only then).
   */
  text?: string | null | undefined;
  /**
   * Spec 0218 (Decision 92, Q5 A) -- the words name stickers put in its
   * name, each drawn as a little sticker on the name bar.
   */
  nameStickers?: readonly string[] | undefined;
  look: Look;
  type: string;
  pt: string;
  /** Spec 0078 -- a permanent's number, drawn so a change counts and tints. */
  figure?: Figure | undefined;
  art: string | null;
  crop?: string | null;
  faceDown: boolean;
  /** Whether this viewer may know what a face-down card is (§7.18). */
  known?: boolean;
  cost?: string | null;
  costChange?: "down" | "up" | null;
  costFirst?: boolean;
  /** Spec 0089 (Q6 A) -- a stack card's name: smaller until it fits its bar (FitName's rule), then cut. */
  fit?: boolean;
}) {
  if (faceDown) {
    // §7.18: the back, to both players; what the rules make public (a
    // face-down 2/2) on its bar; the card's name only to the player the
    // server told (the snapshot carries no name for anybody else).
    return (
      <>
        <span className="bf-card-back" />
        {known && (
          <span className="bf-bar bf-bar-top bf-bar-secret">
            <span className="bf-name">{name}</span>
          </span>
        )}
        <span className="bf-bar bf-bar-bottom">
          {pt && (figure ? <SizeFigure figure={figure} /> : <span className="bf-pt">{pt}</span>)}
          <span className="bf-type">Face down</span>
        </span>
      </>
    );
  }
  return (
    <>
      <span className={`bf-bar bf-bar-top${cost && costFirst ? " bf-cost-first" : ""}`}>
        {cost && costFirst && <ManaCost cost={cost} change={costChange ?? null} />}
        {fit ? (
          <BarName name={name} stickers={nameStickers} />
        ) : (
          <span className="bf-name">
            {/* Spec 0225 (fix 2): plain text unless a sticker is in the name. */}
            {nameStickers?.length ? <NameWords name={name} stickers={nameStickers} /> : name}
          </span>
        )}
        {cost && !costFirst && <ManaCost cost={cost} change={costChange ?? null} />}
      </span>
      <span className={`bf-window${flipped ? " bf-flipped" : ""}`}>
        {crop ? (
          // Spec 0051 -- the card's own art, as Scryfall cut it: filling
          // the window, with no frame or text box of any layout caught in
          // it, as the fixed zoom below catches on old frames and sagas.
          <img className="bf-crop" src={crop} alt="" decoding="async" draggable={false} />
        ) : art ? (
          // The scan's art box, cropped (owner decision 2026-10-20): the
          // whole card is for inspect, not for the table.
          <img className="bf-art" src={art} alt="" decoding="async" draggable={false} />
        ) : hue ? (
          <span className={`bf-window-name bf-hue-${hue}`}>{name}</span>
        ) : text ? (
          // Spec 0220 (Decision 95 S4 A) -- no picture: its words in its place.
          <RulesWords text={text} className="bf-window-words" fit />
        ) : (
          <Glyph look={look} className="bf-glyph" />
        )}
      </span>
      {/* Power/toughness on the LEFT (PHASE 7 AMENDMENT 4): a squeezed
          row shows each card's left third, and that must include it. */}
      <span className="bf-bar bf-bar-bottom">
        {pt && (figure ? <SizeFigure figure={figure} /> : <span className="bf-pt">{pt}</span>)}
        <span className="bf-type">{type}</span>
      </span>
    </>
  );
}

export const CardFace = memo(CardFaceView, sameProps);

/**
 * Spec 0089 (Q6 A) -- a stack card's name in its top bar: 5% smaller at a time
 * until it fits, never below 60% (spec 0041's FitName rule), and only then
 * cut with "…" by the bar's own CSS.
 */
function BarName({ name, stickers }: { name: string; stickers?: readonly string[] | undefined }) {
  const ref = useRef<HTMLSpanElement>(null);
  useFit(ref, name);
  return (
    <span ref={ref} className="bf-name" data-fit="true">
      {/* Spec 0225 (fix 2): plain text unless a sticker is in the name. */}
      {stickers?.length ? <NameWords name={name} stickers={stickers} /> : name}
    </span>
  );
}

/**
 * Spec 0218 (Decision 92, Q5 A) -- a name with each word a name sticker put
 * there drawn as a little sticker ("[Minotaur] Goblin"). The words are the
 * game's (the card's stickers); each marks one whole word of the name, left
 * to right, once. With none, the name as it is.
 */
export function NameWords({
  name,
  stickers,
}: {
  name: string;
  stickers?: readonly string[] | undefined;
}) {
  if (!stickers?.length) return <>{name}</>;
  const words = name.split(" ");
  const left = [...stickers];
  return (
    <>
      {words.map((word, i) => {
        const at = left.indexOf(word);
        const gap = i < words.length - 1 ? " " : "";
        if (at < 0) return word + gap;
        left.splice(at, 1);
        return (
          <span key={i}>
            <span className="bf-name-sticker" data-name-sticker="">
              {word}
            </span>
            {gap}
          </span>
        );
      })}
    </>
  );
}
