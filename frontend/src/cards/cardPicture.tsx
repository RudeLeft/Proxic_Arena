// Spec 0233 (owner 2026-12-18) -- words when a picture fails, outside the
// game too. A card picture on a page (the Deck Depot's cards, its tokens and
// its close-up) that fails to load shows the card's words in its place, as a
// picture-less card does in the game (spec 0220, spec 0230): its name, its
// rules text line by line with mana drawn as symbols, cut with "…" where the
// space is short (spec 0227), and its type line. The failure is the game's
// own record (battlefield/card/artFailures.ts): a picture that fails once is
// words on every card that wears it, for the page's life, and the game and
// the pages agree. While a picture is still loading it is the picture, never
// the words. The words are the card's own, as Forge answered them at import
// (`typeLine`, `rulesText` on the deck's lines), never rewritten (UI-011).

import { useReducer, useState } from "react";
import { notePictureError, usePictureFailed } from "../battlefield/card/artFailures";
import { RulesWords } from "../battlefield/card/RulesWords";

interface CardWordsProps {
  name: string;
  /** The printed type line ("Creature - Giant"); absent when not known (a token, an unfilled deck). */
  typeLine?: string | null | undefined;
  /** The printed rules text, one paragraph a line; absent for a card with none. */
  rulesText?: string | null | undefined;
}

/**
 * A card's words in its picture's place: name at the top, rules text, type
 * line at the foot. [fit] cuts the rules text to the space with "…" (a
 * card in a grid); without it every word shows (the close-up).
 */
export function CardWords({
  name,
  typeLine,
  rulesText,
  fit = true,
}: CardWordsProps & { fit?: boolean }) {
  return (
    <span className="pa-card-words" data-card-words="">
      <b className="pa-card-words-name">{name}</b>
      {rulesText ? (
        <RulesWords text={rulesText} className="pa-card-words-text" fit={fit} />
      ) : (
        <span className="pa-card-words-text" />
      )}
      {typeLine && <i className="pa-card-words-type">{typeLine}</i>}
    </span>
  );
}

/**
 * Spec 0270 (Decision 147 q3 B) -- a printing Arena has not copied yet is
 * fetched from Scryfall the first time someone looks (a second or two):
 * meanwhile its frame stays empty with a small spinning ring.
 */
const firstLook = (src: string) => src.startsWith("/api/card-pictures/");

/**
 * A card picture that becomes the card's words when it fails to load.
 * [src] is the picture's table copy (`/api/pictures/<sha>`), or a printing's
 * picture from Arena's copy (`/api/card-pictures/<printing>`).
 */
export function CardPicture({
  src,
  lazy = false,
  ...words
}: CardWordsProps & {
  src: string;
  lazy?: boolean;
}) {
  const failed = usePictureFailed(src);
  // The picture's own error redraws this card at once. Listening to the
  // record starts in React's after-draw step, which can still be waiting
  // when the error comes (a busy device, a picture that fails at once):
  // the failure was recorded but nothing redrew, and the broken picture
  // stayed until React got round to it. This redraw also makes React
  // finish that waiting step first, so every card listens from then on.
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  // Spec 0274: a printing's picture from Arena's copy is no table copy, so
  // the record above does not hold it; its own failure is words here.
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  if (failed || brokenSrc === src) return <CardWords {...words} />;
  const waiting = firstLook(src) && loadedSrc !== src;
  return (
    <>
      <img
        src={src}
        alt=""
        loading={lazy ? "lazy" : undefined}
        className={waiting ? "pa-card-waiting" : undefined}
        onLoad={() => setLoadedSrc(src)}
        onError={(event) => {
          notePictureError(event.currentTarget);
          if (firstLook(src)) setBrokenSrc(src);
          redraw();
        }}
      />
      {waiting && (
        <span className="pa-card-wait" data-card-wait="">
          <span className="pa-card-wait-ring" />
        </span>
      )}
    </>
  );
}
