// The Deck Builder's search is kept in this browser as it was left, for the
// player who left it: somebody else signing in here starts with an empty one.

export const SEARCH_KEY = "proxic.deckBuilder.search";
const OF_KEY = "proxic.deckBuilder.searchOf";

/** [userId] is signed in: a search another player left is forgotten. */
export function searchIsOf(userId: string) {
  try {
    const of = window.localStorage.getItem(OF_KEY);
    if (of !== null && of !== userId) window.localStorage.removeItem(SEARCH_KEY);
    window.localStorage.setItem(OF_KEY, userId);
  } catch {
    // A private window: nothing is kept.
  }
}
