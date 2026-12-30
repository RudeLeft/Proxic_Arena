// Working decks and Put in Deck Depot.
//
// UI-free, like decks.ts. A working deck is kept on the server and saved
// whole; Put in Deck Depot runs the import's own checks there.

import { pathPart } from "../base/pathPart";
import { apiFetch } from "../account/auth";
import { counted } from "../base/words";

export interface WorkingLine {
  quantity: number;
  cardName: string;
  setCode?: string | null;
  collectorNumber?: string | null;
  sideboard?: boolean;
  /** It leads the deck, which makes the deck a Commander deck. */
  commander?: boolean;
}

export interface WorkingSummary {
  workingDeckId: string;
  displayName: string;
  cards: number;
  updatedAt: string;
  /** Its place among the open tabs; absent while it is put away. */
  tab?: number | null;
  /** It came from a Deck Depot deck, or was put there. */
  inDepot?: boolean;
  /** Cards changed since, for an open tab. */
  changed?: number;
}

interface WorkingOrigin {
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
  /** The format it is built for, to play elsewhere; null for any. */
  format?: DeckFormat | null;
  /** The pictures picked for the tokens it brings, a line for each. */
  tokens?: WorkingLine[];
}

/** A format by Scryfall's key, and its name. */
export interface DeckFormat {
  key: string;
  name: string;
}

type SaveOutcome =
  | { kind: "saved"; revision: number; changed: number; waits: string[] }
  /** Another tab saved a later list, or deleted the deck: to be read again. */
  | { kind: "stale" }
  | { kind: "refused" }
  | { kind: "failed" };

type NameOutcome =
  | { kind: "named"; displayName: string }
  | { kind: "taken"; message: string; suggestion: string }
  | { kind: "refused"; message: string };

export type PutOutcome =
  | {
      kind: "put";
      deckId: string;
      displayName: string;
    }
  | { kind: "refused"; problems: string[] }
  | { kind: "taken"; message: string; suggestion: string }
  | { kind: "failed"; message: string };

/** A request that sends [body] as JSON. */
export const asJson = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

async function body<T>(response: Response): Promise<T | null> {
  return (await response.json().catch(() => null)) as T | null;
}

/** The answer to a request; null when it was refused or did not arrive. */
async function answerOf<T>(
  path: string,
  init: RequestInit,
  fetchFn: typeof fetch,
): Promise<T | null> {
  try {
    const response = await apiFetch(path, init, fetchFn);
    return response.ok ? await body<T>(response) : null;
  } catch {
    return null;
  }
}

/** Whether a request was done. */
async function done(path: string, init: RequestInit, fetchFn: typeof fetch): Promise<boolean> {
  try {
    return (await apiFetch(path, init, fetchFn)).ok;
  } catch {
    return false;
  }
}

export async function listWorkingDecks(
  fetchFn: typeof fetch = fetch,
): Promise<WorkingSummary[] | null> {
  const answer = await answerOf<{ decks: WorkingSummary[] }>("/api/working-decks", {}, fetchFn);
  return answer?.decks ?? null;
}

/** One deck; "gone" when there is no such deck, null when the server did not answer. */
export async function getWorkingDeck(
  id: string,
  fetchFn: typeof fetch = fetch,
): Promise<WorkingDeck | "gone" | null> {
  try {
    const response = await apiFetch(`/api/working-decks/${pathPart(id)}`, {}, fetchFn);
    if (response.status === 404) return "gone";
    return response.ok ? await body<WorkingDeck>(response) : null;
  } catch {
    return null;
  }
}

export const newWorkingDeck = (fetchFn: typeof fetch = fetch) =>
  answerOf<WorkingDeck>("/api/working-decks", { method: "POST" }, fetchFn);

/** Make a Copy: the new working deck. */
export const copyWorkingDeck = (id: string, fetchFn: typeof fetch = fetch) =>
  answerOf<WorkingDeck>(`/api/working-decks/${pathPart(id)}/copy`, { method: "POST" }, fetchFn);

/** The open tabs, in order. A failure costs only the next visit's tabs. */
export async function saveTabs(decks: string[], fetchFn: typeof fetch = fetch): Promise<void> {
  await done("/api/working-decks/tabs", asJson("PUT", { decks }), fetchFn);
}

export const deleteWorkingDeck = (id: string, fetchFn: typeof fetch = fetch) =>
  done(`/api/working-decks/${pathPart(id)}`, { method: "DELETE" }, fetchFn);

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
      `/api/working-decks/${pathPart(id)}/lines`,
      { ...asJson("PUT", { revision, lines }), keepalive },
      fetchFn,
    );
    if (response.status === 409 || response.status === 404) return { kind: "stale" };
    // A 400 means the list itself was refused; retrying the same list can't help.
    if (response.status === 400) return { kind: "refused" };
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
      `/api/working-decks/${pathPart(id)}/name`,
      asJson("PUT", { displayName }),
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

export async function putInDepot(
  id: string,
  update: boolean,
  displayName: string | null,
  fetchFn: typeof fetch = fetch,
): Promise<PutOutcome> {
  try {
    const response = await apiFetch(
      `/api/working-decks/${pathPart(id)}/put`,
      asJson("POST", { update, displayName }),
      fetchFn,
    );
    const answer = await body<{
      deckId?: string;
      displayName?: string;
      detail?: string;
      problems?: string[];
      suggestion?: string;
    }>(response);
    if (response.ok && answer?.deckId)
      return {
        kind: "put",
        deckId: answer.deckId,
        displayName: answer.displayName ?? "",
      };
    if (answer?.suggestion)
      return { kind: "taken", message: answer.detail ?? "", suggestion: answer.suggestion };
    if (response.status === 422 && answer?.problems?.length)
      return { kind: "refused", problems: answer.problems };
    return {
      kind: "failed",
      message: answer?.detail ?? "The deck could not be checked just now. Try again.",
    };
  } catch {
    return { kind: "failed", message: "The deck could not be checked just now. Try again." };
  }
}

/** Edit (your own deck) or Edit a Copy (one shared with you): the working deck to open. */
export async function editDepotDeck(
  deckId: string,
  fetchFn: typeof fetch = fetch,
): Promise<string | null> {
  const path = `/api/decks/${pathPart(deckId)}/edit`;
  const answer = await answerOf<{ workingDeckId: string }>(path, { method: "POST" }, fetchFn);
  return answer?.workingDeckId ?? null;
}

/** "2 cards changed since it was put in Deck Depot"; null when nothing differs. */
export function changedLine(changed: number): string | null {
  if (changed <= 0) return null;
  return `${counted(changed, "card")} changed since it was put in Deck Depot`;
}

// The deck column's check: its warnings (each
// stopping the deck or only warning, and the lines it is about), each line's
// card (cost, group, picture), and what the deck brings. The server runs the
// same check again on Put in Deck Depot, so its words are the refusal's.

interface CheckReason {
  text: string;
  stops: boolean;
  /** Indexes into the deck's lines. */
  lines: number[];
  /** The size the deck missed (60 or 100), when that is the reason. */
  limit?: number | null;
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
  /** In a Commander deck: its colors ("WUB"), and whether it can lead this deck. */
  commander?: {
    colors: string;
    leads: boolean;
    /** It can lead beside the 1 commander the deck has. */
    beside: boolean;
    /** It can have a second commander beside it. */
    pairs: boolean;
  } | null;
}

/** Commander's key among the formats. */
export const COMMANDER = "commander";

export interface BroughtCard {
  name: string;
  why: string;
  printingId: string | null;
  /** A token, whose picture a player can pick. */
  token?: boolean;
}

export interface DeckCheck {
  checked: boolean;
  reasons: CheckReason[];
  /** By line; null for a card the card list does not hold. */
  cards: (LineCard | null)[];
  sideboardLeftOut: boolean;
  brought: BroughtCard[];
  /** The check of the deck's own format, when it was asked for. It stops nothing. */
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
export const checkDeck = (
  lines: WorkingLine[],
  format: string | null = null,
  tokens: WorkingLine[] = [],
  fetchFn: typeof fetch = fetch,
) =>
  answerOf<DeckCheck>(
    "/api/working-decks/check",
    asJson("POST", { lines, format, tokens }),
    fetchFn,
  );

/** The format a deck is built for; null for any. */
export const saveFormat = (id: string, format: string | null, fetchFn: typeof fetch = fetch) =>
  done(`/api/working-decks/${pathPart(id)}/format`, asJson("PUT", { format }), fetchFn);

/** The picture of a token the deck brings: a line naming it and its printing. */
export const saveToken = (id: string, token: WorkingLine, fetchFn: typeof fetch = fetch) =>
  done(`/api/working-decks/${pathPart(id)}/token`, asJson("PUT", token), fetchFn);

/** Everything the card list keeps of a card, by its columns. */
export type CardDetails = Record<string, unknown>;

/** Each line's card in full (null: not in the card list), for the .json download. */
export async function cardDetails(
  lines: WorkingLine[],
  fetchFn: typeof fetch = fetch,
): Promise<(CardDetails | null)[] | null> {
  const path = "/api/working-decks/details";
  const answer = await answerOf<{ cards: (CardDetails | null)[] }>(
    path,
    asJson("POST", { lines }),
    fetchFn,
  );
  return answer?.cards ?? null;
}
