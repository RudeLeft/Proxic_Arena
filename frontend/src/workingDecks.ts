// Working decks and Put in Deck Depot -- spec 0272 (Phase 13 step 3).
//
// UI-free, like decks.ts. A working deck is kept on the server and saved
// whole; Put in Deck Depot runs the import's own checks there.

import { apiFetch } from "./auth";

export interface WorkingLine {
  quantity: number;
  cardName: string;
  setCode?: string | null;
  collectorNumber?: string | null;
  sideboard?: boolean;
}

export interface WorkingSummary {
  workingDeckId: string;
  displayName: string;
  cards: number;
  updatedAt: string;
  /** Spec 0284 -- its place among the open tabs; absent while it is put away. */
  tab?: number | null;
  /** It came from a Deck Depot deck, or was put there. */
  inDepot?: boolean;
  /** Cards changed since, for an open tab. */
  changed?: number;
}

export interface WorkingOrigin {
  deckId: string;
  displayName: string;
  wins: number;
  losses: number;
}

export interface WorkingDeck {
  workingDeckId: string;
  displayName: string;
  revision: number;
  lines: WorkingLine[];
  origin: WorkingOrigin | null;
  changed: number;
  waits: string[];
  /** Spec 0287 -- the format it is built for, to play elsewhere; null for any. */
  format?: DeckFormat | null;
  /** Spec 0294 -- the pictures picked for the tokens it brings, a line for each. */
  tokens?: WorkingLine[];
}

/** A format by Scryfall's key, and its name. */
export interface DeckFormat {
  key: string;
  name: string;
}

export type SaveOutcome =
  | { kind: "saved"; revision: number; changed: number; waits: string[] }
  | { kind: "stale" }
  | { kind: "failed" };

export type NameOutcome =
  | { kind: "named"; displayName: string }
  | { kind: "taken"; message: string; suggestion: string }
  | { kind: "refused"; message: string };

export type PutOutcome =
  | {
      kind: "put";
      deckId: string;
      displayName: string;
      updated: boolean;
      recordRestarted: boolean;
      notes: string[];
    }
  | { kind: "refused"; problems: string[]; waits: string[] }
  | { kind: "taken"; message: string; suggestion: string }
  | { kind: "failed"; message: string };

const JSON_HEADERS = { "Content-Type": "application/json" };

async function body<T>(response: Response): Promise<T | null> {
  return (await response.json().catch(() => null)) as T | null;
}

export async function listWorkingDecks(
  fetchFn: typeof fetch = fetch,
): Promise<WorkingSummary[] | null> {
  try {
    const response = await apiFetch("/api/working-decks", {}, fetchFn);
    if (!response.ok) return null;
    return (await body<{ decks: WorkingSummary[] }>(response))?.decks ?? null;
  } catch {
    return null;
  }
}

export async function getWorkingDeck(
  id: string,
  fetchFn: typeof fetch = fetch,
): Promise<WorkingDeck | null> {
  try {
    const response = await apiFetch(`/api/working-decks/${id}`, {}, fetchFn);
    return response.ok ? await body<WorkingDeck>(response) : null;
  } catch {
    return null;
  }
}

export async function newWorkingDeck(fetchFn: typeof fetch = fetch): Promise<WorkingDeck | null> {
  try {
    const response = await apiFetch("/api/working-decks", { method: "POST" }, fetchFn);
    return response.ok ? await body<WorkingDeck>(response) : null;
  } catch {
    return null;
  }
}

/** Spec 0284 -- Make a copy: the new working deck. */
export async function copyWorkingDeck(
  id: string,
  fetchFn: typeof fetch = fetch,
): Promise<WorkingDeck | null> {
  try {
    const response = await apiFetch(`/api/working-decks/${id}/copy`, { method: "POST" }, fetchFn);
    return response.ok ? await body<WorkingDeck>(response) : null;
  } catch {
    return null;
  }
}

/** Spec 0284 -- the open tabs, in order. A failure costs only the next visit's tabs. */
export async function saveTabs(decks: string[], fetchFn: typeof fetch = fetch): Promise<void> {
  try {
    await apiFetch(
      "/api/working-decks/tabs",
      { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify({ decks }) },
      fetchFn,
    );
  } catch {
    // Nothing on this page depends on it.
  }
}

export async function deleteWorkingDeck(
  id: string,
  fetchFn: typeof fetch = fetch,
): Promise<boolean> {
  try {
    return (await apiFetch(`/api/working-decks/${id}`, { method: "DELETE" }, fetchFn)).ok;
  } catch {
    return false;
  }
}

/** Save the whole list. [keepalive] for the save made as the page goes. */
export async function saveLines(
  id: string,
  revision: number,
  lines: WorkingLine[],
  keepalive = false,
  fetchFn: typeof fetch = fetch,
): Promise<SaveOutcome> {
  try {
    const response = await apiFetch(
      `/api/working-decks/${id}/lines`,
      {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify({ revision, lines }),
        keepalive,
      },
      fetchFn,
    );
    if (response.status === 409) return { kind: "stale" };
    const saved = response.ok
      ? await body<{ revision: number; changed: number; waits: string[] }>(response)
      : null;
    return saved ? { kind: "saved", ...saved } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

export async function renameWorkingDeck(
  id: string,
  displayName: string,
  fetchFn: typeof fetch = fetch,
): Promise<NameOutcome> {
  try {
    const response = await apiFetch(
      `/api/working-decks/${id}/name`,
      { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify({ displayName }) },
      fetchFn,
    );
    const answer = await body<{ displayName?: string; detail?: string; suggestion?: string }>(
      response,
    );
    if (response.ok && answer?.displayName)
      return { kind: "named", displayName: answer.displayName };
    if (answer?.suggestion)
      return { kind: "taken", message: answer.detail ?? "", suggestion: answer.suggestion };
    return {
      kind: "refused",
      message: answer?.detail ?? "That name could not be saved. Try again.",
    };
  } catch {
    return { kind: "refused", message: "That name could not be saved. Try again." };
  }
}

/** The default printing of the card with exactly this name, as a line of one; null when there is none. */
export async function printingOf(
  name: string,
  fetchFn: typeof fetch = fetch,
): Promise<WorkingLine | null> {
  try {
    const response = await apiFetch(
      `/api/working-decks/printing?name=${encodeURIComponent(name)}`,
      {},
      fetchFn,
    );
    return response.ok ? await body<WorkingLine>(response) : null;
  } catch {
    return null;
  }
}

export async function putInDepot(
  id: string,
  update: boolean,
  displayName: string | null,
  fetchFn: typeof fetch = fetch,
): Promise<PutOutcome> {
  try {
    const response = await apiFetch(
      `/api/working-decks/${id}/put`,
      { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ update, displayName }) },
      fetchFn,
    );
    const answer = await body<{
      deckId?: string;
      displayName?: string;
      updated?: boolean;
      recordRestarted?: boolean;
      notes?: string[];
      detail?: string;
      problems?: string[];
      waits?: string[];
      suggestion?: string;
    }>(response);
    if (response.ok && answer?.deckId)
      return {
        kind: "put",
        deckId: answer.deckId,
        displayName: answer.displayName ?? "",
        updated: answer.updated ?? false,
        recordRestarted: answer.recordRestarted ?? false,
        notes: answer.notes ?? [],
      };
    if (answer?.suggestion)
      return { kind: "taken", message: answer.detail ?? "", suggestion: answer.suggestion };
    if (response.status === 422 && answer?.problems?.length)
      return { kind: "refused", problems: answer.problems, waits: answer.waits ?? [] };
    return {
      kind: "failed",
      message: answer?.detail ?? "The deck could not be checked just now. Try again.",
    };
  } catch {
    return { kind: "failed", message: "The deck could not be checked just now. Try again." };
  }
}

/** Edit (your own deck) or Edit a copy (one shared with you): the working deck to open. */
export async function editDepotDeck(
  deckId: string,
  fetchFn: typeof fetch = fetch,
): Promise<string | null> {
  try {
    const response = await apiFetch(`/api/decks/${deckId}/edit`, { method: "POST" }, fetchFn);
    return response.ok
      ? ((await body<{ workingDeckId: string }>(response))?.workingDeckId ?? null)
      : null;
  } catch {
    return null;
  }
}

/** "2 cards changed since it was put in Deck Depot"; null when nothing differs. */
export function changedLine(changed: number): string | null {
  if (changed <= 0) return null;
  return `${changed === 1 ? "1 card" : `${changed} cards`} changed since it was put in Deck Depot`;
}

// Spec 0275 (Phase 13 step 6) -- the deck column's check: its warnings (each
// stopping the deck or only warning, and the lines it is about), each line's
// card (cost, group, picture), and what the deck brings. The server runs the
// same check again on Put in Deck Depot, so its words are the refusal's.

export interface CheckReason {
  text: string;
  stops: boolean;
  /** Indexes into the deck's lines. */
  lines: number[];
}

export interface LineCard {
  printingId: string;
  manaCost: string;
  cmc: number;
  category: "LAND" | "CREATURE" | "SPELL";
  typeLine: string;
  layout: string | null;
  foldedRules: string;
  /** CONTRAPTIONS or ATTRACTIONS: the line goes to that side deck. */
  section: string | null;
}

export interface BroughtCard {
  name: string;
  why: string;
  printingId: string | null;
  /** Spec 0294 -- a token, whose picture a player can pick. */
  token?: boolean;
}

export interface DeckCheck {
  checked: boolean;
  reasons: CheckReason[];
  /** By line; null for a card the card list does not hold. */
  cards: (LineCard | null)[];
  sideboardLeftOut: boolean;
  brought: BroughtCard[];
  /** Spec 0287 -- the check of the deck's own format, when it was asked for. It stops nothing. */
  format?: FormatCheck | null;
}

export interface FormatCheck {
  /** The format's. */
  name: string;
  problems: string[];
  /** What could not be checked. */
  notes: string[];
  /** Commander's, in this deck. */
  gameChangers: string[];
}

/** The check of [lines] as they are now, of [format] (a key), its tokens in the pictures of [tokens]; null when the server did not answer. */
export async function checkDeck(
  lines: WorkingLine[],
  format: string | null = null,
  tokens: WorkingLine[] = [],
  fetchFn: typeof fetch = fetch,
): Promise<DeckCheck | null> {
  try {
    const response = await apiFetch(
      "/api/working-decks/check",
      { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ lines, format, tokens }) },
      fetchFn,
    );
    return response.ok ? await body<DeckCheck>(response) : null;
  } catch {
    return null;
  }
}

/** Spec 0287 -- the format a deck is built for; null for any. */
export async function saveFormat(
  id: string,
  format: string | null,
  fetchFn: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const response = await apiFetch(
      `/api/working-decks/${id}/format`,
      { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify({ format }) },
      fetchFn,
    );
    return response.ok;
  } catch {
    return false;
  }
}

/** Spec 0294 -- the picture of a token the deck brings: a line naming it and its printing. */
export async function saveToken(
  id: string,
  token: WorkingLine,
  fetchFn: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const response = await apiFetch(
      `/api/working-decks/${id}/token`,
      { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify(token) },
      fetchFn,
    );
    return response.ok;
  } catch {
    return false;
  }
}

/** Spec 0287 -- everything the card list keeps of a card, by its columns. */
export type CardDetails = Record<string, unknown>;

/** Each line's card in full (null: not in the card list), for the .json download. */
export async function cardDetails(
  lines: WorkingLine[],
  fetchFn: typeof fetch = fetch,
): Promise<(CardDetails | null)[] | null> {
  try {
    const response = await apiFetch(
      "/api/working-decks/details",
      { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ lines }) },
      fetchFn,
    );
    return response.ok
      ? ((await body<{ cards: (CardDetails | null)[] }>(response))?.cards ?? null)
      : null;
  } catch {
    return null;
  }
}
