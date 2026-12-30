// Deck Depot client. UI-free, like status.ts. Decks are made in the Deck
// Builder, which puts them here, so there is no upload.

import { pathPart } from "../base/pathPart";
import { apiFetch, heard } from "../account/auth";
import { primedFetch } from "../early/firstReads";
import { learnAvatars } from "../ui/knownAvatars";

export interface DeckSummary {
  deckId: string;
  displayName: string;
  totalCards: number;
  distinctCards: number;
  importedAt: string;
  /** Who owns it. "Shared by Pat" needs a name. */
  ownerDisplayName: string;
  /** The deck's colours in WUBRG order ("" colourless); absent until Forge has said. */
  colors?: string | null;
  /** The owner's chosen icon; absent shows the suggestion from [colors]. */
  icon?: string | null;
  /**
   * Your wins and losses with this deck, from the games already
   * saved (concessions count, a draw is neither); absent from an older server.
   */
  wins?: number;
  losses?: number;
  /** The same against the computer, which counts nowhere else. */
  computerWins?: number;
  computerLosses?: number;
  /** Who leads it, in a Commander deck; empty in any other. */
  commanders?: string[];
}

/**
 * The Deck Depot library
 *
 * Two named lists rather than one array with a flag, because
 * nobody may assume they can manage a deck merely shared with
 * them. A shape that cannot express "mixed" enforces that better
 * than a field the page has to remember to read.
 */
export interface DeckLibrary {
  mine: DeckSummary[];
  sharedWithMe: DeckSummary[];
}

export const EMPTY_LIBRARY: DeckLibrary = { mine: [], sharedWithMe: [] };

export interface DeckEntryView {
  lineNumber: number;
  quantity: number;
  cardName: string;
  setCode?: string;
  collectorNumber?: string;
  resolutionStatus: string;
  artUrl?: string;
  /** Forge's answer; absent until an older deck is sorted. */
  category?: CardCategory;
  /** The face it turns over to, when the deck has its picture. */
  backFaceName?: string;
  backArtUrl?: string;
  /** A card of the deck's sideboard (the owner's choice), not of the deck. */
  sideboard?: boolean;
  /** It leads the deck, a Commander deck. */
  commander?: boolean;
  /**
   * The printed card's type line and rules text, as Forge
   * answered them at import: shown in the picture's place when it fails to
   * load. Null or absent while the server has not asked (an older deck).
   */
  typeLine?: string | null;
  rulesText?: string | null;
  /**
   * The Lobby's last deck check could not build this card:
   * marked "Not playable yet" in its name line and named under the deck's name.
   */
  notPlayable?: boolean;
}

export type CardCategory = "LAND" | "CREATURE" | "SPELL";

export interface CardBand {
  label: string;
  /** Cards, not lines: four Mountains count four. */
  count: number;
  entries: DeckEntryView[];
}

/** A token card a deck brought, for its picture in play. */
interface DeckTokenView {
  quantity: number;
  name: string;
  setCode?: string | null;
  collectorNumber?: string | null;
  artUrl?: string | null;
}

const BANDS: { category: CardCategory; label: string }[] = [
  { category: "LAND", label: "Lands" },
  { category: "CREATURE", label: "Creatures" },
  { category: "SPELL", label: "Spells" },
];

/** The deck page's band for the sideboard, shown last. */
export const SIDEBOARD_BAND = "Sideboard";

/** The deck page's band for who leads a Commander deck, shown first. */
export const COMMANDER_BAND = "Commander";

/** Deck Depot's own order of the bands. */
const DEPOT_ORDER: CardCategory[] = ["LAND", "CREATURE", "SPELL"];

/**
 * An open deck in the bands a player reads it in. Forge decided each card's
 * category; this only groups. A card with no category yet goes in a band of
 * its own rather than being guessed into one. Empty bands are left out, and
 * each band keeps decklist order. The Deck Builder's deck column uses the
 * same bands in its own [order].
 */
export function bandsOf(
  entries: DeckEntryView[],
  order: readonly CardCategory[] = DEPOT_ORDER,
): CardBand[] {
  const band = (label: string, of: DeckEntryView[]): CardBand => ({
    label,
    count: of.reduce((sum, entry) => sum + entry.quantity, 0),
    entries: of,
  });
  // The sideboard's cards are a band of their own, never the deck's.
  const deck = entries.filter((entry) => !entry.sideboard && !entry.commander);
  const bands = order
    .map((category) => BANDS.find((b) => b.category === category)!)
    .map(({ category, label }) =>
      band(
        label,
        deck.filter((entry) => entry.category === category),
      ),
    );
  bands.push(
    band(
      "Not sorted yet",
      deck.filter((entry) => !BANDS.some(({ category }) => category === entry.category)),
    ),
  );
  bands.unshift(
    band(
      COMMANDER_BAND,
      entries.filter((entry) => entry.commander),
    ),
  );
  bands.push(
    band(
      SIDEBOARD_BAND,
      entries.filter((entry) => entry.sideboard),
    ),
  );
  return bands.filter((b) => b.entries.length > 0);
}

export interface DeckDetail {
  /** OWNER or SHARED, decided by the server. */
  access?: "OWNER" | "SHARED";
  ownerDisplayName?: string;
  deckId: string;
  displayName: string;
  totalCards: number;
  distinctCards: number;
  importedAt: string;
  entries: DeckEntryView[];
  /** The token pictures it brought, outside the card count. */
  tokens?: DeckTokenView[];
}

/**
 * Your library; null when it could not be read. Not an empty library:
 * "No decks yet" would be untrue when the server did not answer.
 */
export async function listDecks(fetchFn: typeof fetch = primedFetch): Promise<DeckLibrary | null> {
  try {
    const response = await fetchFn("/api/decks", { credentials: "same-origin" });
    if (!response.ok) return null;
    return (await response.json()) as DeckLibrary;
  } catch {
    return null;
  }
}

export async function getDeck(
  deckId: string,
  fetchFn: typeof fetch = fetch,
): Promise<DeckDetail | null> {
  try {
    // A 401 here tells the page you were signed out.
    const response = heard(
      await fetchFn(`/api/decks/${pathPart(deckId)}`, { credentials: "same-origin" }),
    );
    if (!response.ok) return null;
    return (await response.json()) as DeckDetail;
  } catch {
    return null;
  }
}

interface ShareRecipient {
  userId: string;
  displayName: string;
  sharedAt: string;
  /** Their avatar name, while their account is active; absent for the default. */
  avatar?: string | null;
}

/** A recipient's face is known before the lobby's list (not a disabled one's). */
function learnRecipients(shares: ShareRecipient[]): void {
  learnAvatars(shares.filter((r) => "avatar" in r).map((r) => [r.userId, r.avatar] as const));
}

/**
 * Somebody the owner could share with.
 * An id and a display name (unique), never an email or a username.
 */
interface ShareCandidate {
  userId: string;
  displayName: string;
}

export interface ShareList {
  shares: ShareRecipient[];
  /** Every active player except you and the current holders. */
  candidates: ShareCandidate[];
}

/**
 * The share list, and
 * the players it could still go to.
 *
 * Only the owner may read this; a recipient gets 403 and the page
 * simply does not show the panel. `null` means "not yours to see",
 * which is a different thing from an empty list.
 */
export async function listShares(
  deckId: string,
  fetchFn: typeof fetch = fetch,
): Promise<ShareList | null> {
  try {
    const response = heard(
      await fetchFn(`/api/decks/${pathPart(deckId)}/shares`, { credentials: "same-origin" }),
    );
    if (!response.ok) return null;
    const body = (await response.json()) as Partial<ShareList>;
    learnRecipients(body.shares ?? []);
    return { shares: body.shares ?? [], candidates: body.candidates ?? [] };
  } catch {
    return null;
  }
}

/** The outcome of a rename, in words a person can act on. */
type RenameOutcome = { ok: true; displayName: string } | { ok: false; message: string };

/**
 * Rename a deck you own. The server trims, checks the name is one
 * line of 1 to 80 characters and not one of your others, and says
 * which when it refuses; its words are shown as they come.
 */
export async function renameDeck(
  deckId: string,
  displayName: string,
  fetchFn: typeof fetch = fetch,
): Promise<RenameOutcome> {
  let response: Response;
  try {
    response = await apiFetch(
      `/api/decks/${pathPart(deckId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName }),
      },
      fetchFn,
    );
  } catch {
    return { ok: false, message: "The rename could not be sent. Try again." };
  }
  if (response.ok) {
    const body = (await response.json()) as { displayName: string };
    return { ok: true, displayName: body.displayName };
  }
  const body = (await response.json().catch(() => null)) as { detail?: string } | null;
  return { ok: false, message: body?.detail ?? "That deck could not be renamed." };
}

/**
 * Set a deck's icon (one of the 100 names), or null to go
 * back to the suggestion. The owner only; the server refuses anybody else.
 */
export async function setDeckIcon(
  deckId: string,
  icon: string | null,
  fetchFn: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const response = await apiFetch(
      `/api/decks/${pathPart(deckId)}/icon`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ icon }),
      },
      fetchFn,
    );
    return response.ok;
  } catch {
    return false;
  }
}

/** Every outcome the owner needs to be told about. */
type ShareOutcome =
  { ok: true; created: boolean; recipient: ShareRecipient } | { ok: false; message: string };

/**
 * Share a deck with a player picked from the list, by id.
 *
 * The server decides; this turns its answer into something a person
 * can read, and never guesses when the server said nothing useful.
 */
export async function shareDeck(
  deckId: string,
  userId: string,
  fetchFn: typeof fetch = fetch,
): Promise<ShareOutcome> {
  let response: Response;
  try {
    response = await apiFetch(
      `/api/decks/${pathPart(deckId)}/shares`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      },
      fetchFn,
    );
  } catch {
    return { ok: false, message: "The deck could not be shared. Try again." };
  }

  if (response.ok) {
    const recipient = (await response.json()) as ShareRecipient;
    learnRecipients([recipient]);
    // 201 created it; 200 means it was already shared.
    return { ok: true, created: response.status === 201, recipient };
  }

  const body = (await response.json().catch(() => null)) as { detail?: string } | null;
  // The server's own wording, because it knows which of the
  // cases happened. A message invented here would eventually
  // contradict it.
  return { ok: false, message: body?.detail ?? "The deck could not be shared." };
}

/** Revoke by recipient. Idempotent server-side. */
export async function revokeShare(
  deckId: string,
  userId: string,
  fetchFn: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const response = await apiFetch(
      `/api/decks/${pathPart(deckId)}/shares/${pathPart(userId)}`,
      { method: "DELETE" },
      fetchFn,
    );
    return response.status === 204;
  } catch {
    return false;
  }
}

export async function deleteDeck(deckId: string, fetchFn: typeof fetch = fetch): Promise<boolean> {
  try {
    const response = await apiFetch(
      `/api/decks/${pathPart(deckId)}`,
      { method: "DELETE" },
      fetchFn,
    );
    return response.status === 204;
  } catch {
    return false;
  }
}
