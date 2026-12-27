// Spec 0245 (Phase 12 Decision 107 S10) -- MTG Arena's rebalanced cards. A deck
// lists one as "A-Cauldron Familiar", which tells it from the printed card; a
// player reads its real name, and the card's window says that it differs. The
// game's cards arrive by their real name already, marked `rebalanced`.

const MARK = /^A-(?=\p{Lu})/u;

/** Whether a deck's card is MTG Arena's rebalanced version. */
export const isRebalanced = (listed: string): boolean => MARK.test(listed);

/** A deck's card, by its real name ("A-Budoka Gardener" is "Budoka Gardener"). */
export const realName = (listed: string): string => listed.replace(MARK, "");

/** The name a deck (and a "name a card" window) lists a card of the game by. */
export const listedName = (card: { name: string; rebalanced?: true | undefined }): string =>
  card.rebalanced ? `A-${card.name}` : card.name;

/** What the card's window says of one. */
export const REBALANCED_LINE = "MTG Arena's rebalanced version of this card";

/** Its rules text, which names it as the deck does. */
export const realWords = (text: string): string =>
  text.replace(/(?<![\p{L}\p{N}_-])A-(?=\p{Lu})/gu, "");
