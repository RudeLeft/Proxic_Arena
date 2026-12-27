// The page's first reads, asked beside "who am I": each asked once and handed
// to the first reader of its address (early.ts "How each start is safe").

import { heard } from "../account/auth";

/** How long a primed answer may wait for its reader. */
export const FRESH_MS = 10_000;

const primed = new Map<string, { at: number; answer: Promise<Response> }>();

/** "Who am I" (auth.ts `fetchAuthState`). */
export const WHO_AM_I = "/api/auth/me";

let watching = false;

export function prime(path: string): void {
  const already = primed.get(path);
  if (already && Date.now() - already.at <= FRESH_MS) return;
  if (!watching) {
    watching = true;
    // The player's first act ends every primed answer (above).
    const acted = () => {
      primed.clear();
      watching = false;
      removeEventListener("pointerdown", acted, true);
      removeEventListener("keydown", acted, true);
    };
    addEventListener("pointerdown", acted, true);
    addEventListener("keydown", acted, true);
  }
  const answer = fetch(path, { credentials: "same-origin" });
  // A failed ask is the reader's to see; until then it is nobody's.
  answer.catch(() => undefined);
  primed.set(path, { at: Date.now(), answer });
}

/** Every primed answer is forgotten: signed out, or nobody to read them. */
export function dropFirstReads(): void {
  primed.clear();
}

/** A `fetch` that hands a primed GET answer to its first reader, and asks afresh otherwise. */
export const primedFetch: typeof fetch = (input, init) => {
  const method = (init?.method ?? "GET").toUpperCase();
  if (typeof input === "string" && method === "GET") {
    const kept = primed.get(input);
    if (kept) {
      primed.delete(input);
      if (Date.now() - kept.at <= FRESH_MS) return kept.answer.then(heard);
    }
  }
  return fetch(input, init).then(heard);
};
