// Spec 0233 (owner 2026-12-18) -- words when a picture fails, outside the
// game too. A card picture on a page (the Deck Depot's cards, its tokens and
// its close-up) that fails to load shows the card's words in its place, as a
// picture-less card does in the game (spec 0220, spec 0230): its name, its
// rules text line by line with mana drawn as symbols, cut with "…" where the
// space is short (spec 0227), and its type line. The failure is the game's
// own record (battlefield/artFailures.ts): a picture that fails once is
// words on every card that wears it, for the page's life, and the game and
// the pages agree. While a picture is still loading it is the picture, never
// the words. The words are the card's own, as Forge answered them at import
// (`typeLine`, `rulesText` on the deck's lines), never rewritten (UI-011).

import { useReducer } from "react";
import { notePictureError, usePictureFailed } from "./battlefield/artFailures";
import { RulesWords } from "./battlefield/RulesWords";

export interface CardWordsProps {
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
 * A card picture that becomes the card's words when it fails to load.
 * [src] is the picture's table copy (`/api/pictures/<sha>`).
 */
export function CardPicture({
  src,
  alt,
  lazy = false,
  ...words
}: CardWordsProps & {
  src: string;
  alt: string;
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
  if (failed) return <CardWords {...words} />;
  return (
    <img
      src={src}
      alt={alt}
      loading={lazy ? "lazy" : undefined}
      onError={(event) => {
        notePictureError(event.currentTarget);
        redraw();
      }}
    />
  );
}
