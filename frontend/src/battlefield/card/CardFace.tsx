// A card's face when it has no picture yet, and with one.

import { sameProps } from "../board/sameProps";
import { memo, useRef } from "react";
import { useFit } from "../../ui/FitName";
import { ManaCost, manaSymbols } from "./ManaCost";
import { RulesWords } from "./RulesWords";
import { orList, pictureSymbol, symbolWords } from "../../base/words";
import { TokenPlate } from "./TokenPlate";
import { type Figure, SizeFigure } from "./SizeFigure";
import type { StackView } from "../board/boardTypes";

/** The canvas's palette, by what a card is (the type also shows
 * as a glyph and words, never colour alone). */
export type Look = "land" | "creature" | "artifact" | "walker";
/** The face colour of a table card with no picture. */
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

/** The stack object whose line shows: the pointed one, else the front. */
export function stackFocus(
  stack: readonly StackView[] | undefined,
  pointed: string | null | undefined,
) {
  if (!stack || stack.length === 0) return null;
  return pointed && stack.some((s) => s.id === pointed) ? pointed : stack[0]!.id;
}

/** A note's line starts with a capital. */
export const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** What a land makes, said: "green or blue mana". */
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

/**
 * The owner's choice: a card's kind in 1 word, the last of its kinds ("Human Knight" is a Knight,
 * a plain "Enchantment" an Enchantment), or the one that tells more ("Aura Curse" is an Aura).
 */
export function shortType(types: string): string {
  const [head = "", kinds = ""] = types.trim().split(/\s+[—-]\s+/);
  const useful = /\b(?:Vehicle|Equipment|Aura|Saga|Class|Case)\b/.exec(kinds)?.[0];
  return useful ?? (kinds || head).split(/\s+/).pop() ?? "";
}

/** The side a tall picture stands on, on cards whose words fill the other half; null: across the top. */
function artSide(type: string): "left" | "right" | null {
  if (type === "Saga") return "right";
  return type === "Class" || type === "Case" ? "left" : null;
}

/** Current power/toughness, or a planeswalker's loyalty, from Forge
 * -- never printed values. */
export function figure(card: {
  power: number | null;
  toughness: number | null;
  counters?: readonly { name: string; count: number }[];
}): string {
  if (card.power !== null && card.toughness !== null) return `${card.power}/${card.toughness}`;
  // The owner's choice: a battle's defense, in its bottom bar as loyalty is.
  const loyalty =
    card.counters?.find((c) => c.name === "LOYALTY") ??
    card.counters?.find((c) => c.name === "DEFENSE");
  return loyalty ? String(loyalty.count) : "";
}

/**
 * The owner's choice: power and toughness (or a battle's defense) on a dark plaque with a gold
 * rim, a planeswalker's loyalty in a violet shield, at the right of the bottom bar and a little
 * over the card's edge; at the left when the next card covers the right.
 */
function Corner({
  pt,
  look,
  figure,
  covered,
}: {
  pt: string;
  look: Look;
  figure: Figure | undefined;
  covered: boolean;
}) {
  if (!pt) return null;
  const loyal = look === "walker" && !pt.includes("/");
  return (
    <span className={loyal ? "bf-loyalty" : "bf-plaque"} data-at={covered ? "left" : "right"}>
      {figure ? <SizeFigure figure={figure} /> : <span className="bf-pt">{pt}</span>}
    </span>
  );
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
  engraved = false,
  flipped = false,
  covered = false,
}: {
  name: string;
  /**
   * The owner's choice: a table card with no picture: its
   * name across the window in the card-title letters, on a face of its
   * colour ("none": several colours or none, the look's own face). Set, it
   * replaces `text` and the look's mark.
   */
  hue?: Hue | undefined;
  /** A token with no picture: an engraved plate of its colour in the window. */
  engraved?: boolean | undefined;
  /**
   * The owner's choice: a flipped Kamigawa card: the
   * picture's window turned upside down, as the printed card is (CR 710.2).
   * Words drawn in its place stay upright.
   */
  flipped?: boolean | undefined;
  /**
   * The owner's choice: its rules text, drawn in the picture's
   * place when it has no picture (the game sends it only then).
   */
  text?: string | null | undefined;
  /**
   * The owner's choice: the words name stickers put in its
   * name, each drawn as a little sticker on the name bar.
   */
  nameStickers?: readonly string[] | undefined;
  look: Look;
  type: string;
  pt: string;
  /** The next card covers its right side: its number stands at the left. */
  covered?: boolean | undefined;
  /** A permanent's number, drawn so a change counts and tints. */
  figure?: Figure | undefined;
  art: string | null;
  crop?: string | null;
  faceDown: boolean;
  /** Whether this viewer may know what a face-down card is. */
  known?: boolean;
  cost?: string | null;
  costChange?: "down" | "up" | null;
  costFirst?: boolean;
  /** A stack card's name: smaller until it fits its bar (FitName's rule), then cut. */
  fit?: boolean;
}) {
  if (faceDown) {
    // The back, to both players; what the rules make public (a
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
          <span className="bf-type">Face down</span>
          <Corner pt={pt} look="creature" figure={figure} covered={covered} />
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
            {/* (fix 2) plain text unless a sticker is in the name. */}
            {nameStickers?.length ? <NameWords name={name} stickers={nameStickers} /> : name}
          </span>
        )}
        {cost && !costFirst && <ManaCost cost={cost} change={costChange ?? null} />}
      </span>
      <span className={`bf-window${flipped ? " bf-flipped" : ""}`}>
        {crop ? (
          // The card's own art, as Scryfall cut it: filling
          // the window, with no frame or text box of any layout caught in
          // it, as the fixed zoom below catches on old frames and sagas.
          <img className="bf-crop" src={crop} alt="" decoding="async" draggable={false} />
        ) : art ? (
          // The scan's art box, cropped (the owner's choice): the
          // whole card is for inspect, not for the table.
          <img
            className="bf-art"
            data-art-side={artSide(type) ?? undefined}
            src={art}
            alt=""
            decoding="async"
            draggable={false}
          />
        ) : hue && engraved ? (
          <TokenPlate name={name} hue={hue} />
        ) : hue ? (
          <span className={`bf-window-name bf-hue-${hue}`}>{name}</span>
        ) : text ? (
          // The owner's choice: no picture: its words in its place.
          <RulesWords text={text} className="bf-window-words" fit />
        ) : (
          <Glyph look={look} className="bf-glyph" />
        )}
      </span>
      <span className="bf-bar bf-bar-bottom">
        <span className="bf-type">{type}</span>
        <Corner pt={pt} look={look} figure={figure} covered={covered} />
      </span>
    </>
  );
}

export const CardFace = memo(CardFaceView, sameProps);

/**
 * A stack card's name in its top bar: 5% smaller at a time
 * until it fits, never below 60% (FitName's rule), and only then cut with "…"
 * by the bar's own CSS.
 */
function BarName({ name, stickers }: { name: string; stickers?: readonly string[] | undefined }) {
  const ref = useRef<HTMLSpanElement>(null);
  useFit(ref, name);
  return (
    <span ref={ref} className="bf-name" data-fit="true">
      {/* (fix 2) plain text unless a sticker is in the name. */}
      {stickers?.length ? <NameWords name={name} stickers={stickers} /> : name}
    </span>
  );
}

/**
 * The owner's choice: a name with each word a name sticker put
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
