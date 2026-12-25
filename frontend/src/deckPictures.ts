// Spec 0289 (P13-02a; Canvas 90, Decision 167) -- Admin's Deck Pictures
// panel: every Deck Depot deck's pictures replaced once by the sharp ones.
// The state the server gives, and the panel's words in each.

import { apiFetch, heard } from "./auth";
import type { Tone } from "./cardList";
import { gameDate, gameTime } from "./dates";
import { gigabytes } from "./pictureCopy";
import { andList } from "./words";

export interface DeckPictureLine {
  name: string;
  player: string;
  pictures: number;
  replaced: number;
  notes: string[];
  done: boolean;
}

export interface DeckPicturesState {
  /** Every card picture is copied: the decks can be checked. */
  ready: boolean;
  state: "NEW" | "CHECKED" | "WORKING" | "STOPPED" | "DONE";
  at: string | null;
  depotDecks: number;
  decks: DeckPictureLine[];
  swapped: number;
  now: string | null;
  waiting: string[];
  problem: string | null;
  /** The old pictures' size; null when there are none to put back. */
  oldBytes: number | null;
}

/** The panel's presses, as the server names them. */
export type DeckPicturePress = "check" | "start" | "stop" | "put-back" | "delete-old";

export interface DeckPictureWords {
  word: string;
  tone: Tone;
  line: string;
  notes: string[];
  /** How far the replacing has got, 0-100; null for no bar. */
  percent: number | null;
}

const ADDRESS = "/api/admin/deck-pictures";

export async function fetchDeckPictures(): Promise<DeckPicturesState | null> {
  try {
    const response = heard(await fetch(ADDRESS, { credentials: "same-origin" }));
    return response.ok ? ((await response.json()) as DeckPicturesState) : null;
  } catch {
    return null;
  }
}

/** One press: the panel after it, or why not. */
export async function pressDeckPictures(
  what: DeckPicturePress,
): Promise<{ ok: true; state: DeckPicturesState } | { ok: false; message: string }> {
  try {
    const response = await apiFetch(`${ADDRESS}/${what}`, { method: "POST" });
    const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (response.ok && body) return { ok: true, state: body as unknown as DeckPicturesState };
    const detail = body?.["detail"];
    return { ok: false, message: typeof detail === "string" ? detail : "That did not work." };
  } catch {
    return { ok: false, message: "The server could not be reached." };
  }
}

const counted = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** "Checked today, 4:07 PM", "Checked Dec 26, 4:07 PM". */
function when(at: string, now: Date): string {
  const today = new Date(at).toDateString() === now.toDateString();
  return `${today ? "today" : gameDate(at, { now })}, ${gameTime(at)}`;
}

export function deckPictureWords(state: DeckPicturesState, now: Date): DeckPictureWords {
  const { decks, swapped } = state;
  const all = counted(decks.length, "deck");
  const done = decks.filter((d) => d.done);
  const replaced = (of: DeckPictureLine[]) => of.reduce((n, d) => n + d.replaced, 0);
  if (state.state === "CHECKED") {
    const pictures = decks.reduce((n, d) => n + d.pictures, 0);
    const changes =
      swapped === 0
        ? "No card would change printing."
        : `${counted(swapped, "card")} would change printing.`;
    return {
      word: `Checked ${when(state.at!, now)}`,
      tone: "warn",
      line: `${all} checked. ${replaced(decks).toLocaleString("en-US")} of ${counted(pictures, "picture")} would be replaced.`,
      notes: [`Nothing has changed yet. ${changes}`],
      percent: null,
    };
  }
  if (state.state === "WORKING" || state.state === "STOPPED") {
    const working = state.state === "WORKING";
    const waits =
      state.waiting.length === 0
        ? null
        : state.waiting.length === 1
          ? `${state.waiting[0]} waits for its game to end.`
          : `${andList(state.waiting)} wait for their games to end.`;
    const doing = working ? [state.now && `Now: ${state.now}.`, waits].filter(Boolean) : [];
    return {
      word: working ? "Working" : "Stopped",
      tone: working ? "warn" : "plain",
      line: `${done.length} of ${all} done`,
      notes: working
        ? doing.length > 0
          ? [doing.join(" ")]
          : []
        : [state.problem ?? "The decks already done keep their new pictures."],
      percent: decks.length === 0 ? 100 : (100 * done.length) / decks.length,
    };
  }
  if (state.state === "DONE") {
    const changed =
      swapped === 0 ? "no card changed printing" : `${counted(swapped, "card")} changed printing`;
    return {
      word: "Done",
      tone: "ok",
      line: `${all} ${decks.length === 1 ? "has" : "have"} the sharp pictures.`,
      notes: [
        `Finished ${when(state.at!, now)}. ${counted(replaced(decks), "picture")} replaced, ${changed}.`,
        state.oldBytes === null
          ? "The old pictures are deleted."
          : `The old pictures take ${gigabytes(state.oldBytes)}. They stay until you delete them.`,
      ],
      percent: null,
    };
  }
  return {
    word: "Not checked yet",
    tone: "plain",
    line: `${counted(state.depotDecks, "deck")} ${state.depotDecks === 1 ? "is" : "are"} in Deck Depot.`,
    notes: [
      state.ready
        ? "Checking changes nothing. You read what would change first, then decide."
        : "The decks can be checked when every card picture is copied.",
    ],
    percent: null,
  };
}
