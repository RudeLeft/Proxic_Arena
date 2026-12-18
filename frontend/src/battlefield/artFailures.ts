// Spec 0230 (Phase 12 Decision 100) -- words when a picture fails.
//
// The server sends every card's rules text (`rulesText`), pictured or not.
// A card picture that does not load (an <img> at /api/pictures/<sha> that
// fires `error`) is remembered here for the rest of the page's life, and the
// board drops that picture from every card that wears it (`withoutFailed`),
// so each place that draws a card with no picture -- the table, the hand, the
// stack, the casting card, the close-up, a report's card -- draws its words
// instead. Nothing changes while a picture is still loading: only a failure
// counts. A close-up's sharp copy (`?size=full`) failing is not a failure of
// the picture: the table copy stays (closeUp.tsx).

import { useSyncExternalStore } from "react";

const failed = new Set<string>();
let version = 0;
const listeners = new Set<() => void>();

/** A table copy's address, `/api/pictures/<sha>` with no `size`: its sha. */
export function failedSha(src: string): string | null {
  let url: URL;
  try {
    url = new URL(src, "http://page.invalid/");
  } catch {
    return null;
  }
  const match = /^\/api\/pictures\/([0-9a-f]{8,128})$/i.exec(url.pathname);
  if (!match || url.searchParams.has("size")) return null;
  return match[1]!;
}

/** Remember [sha] as a picture that would not load; every subscriber redraws. */
export function pictureFailed(sha: string): void {
  if (failed.has(sha)) return;
  failed.add(sha);
  version++;
  for (const listener of [...listeners]) listener();
}

/** The pictures that would not load, this page's life. */
export function failedPictures(): ReadonlySet<string> {
  return failed;
}

/** TEST ONLY -- forget every failure. */
export function forgetFailures(): void {
  failed.clear();
  version++;
  for (const listener of [...listeners]) listener();
}

/** An <img> anywhere on the page that failed to load (error does not bubble: caught going down). */
function onError(event: Event): void {
  const target = event.target;
  if (!(target instanceof HTMLImageElement)) return;
  const sha = failedSha(target.getAttribute("src") ?? "");
  if (sha) pictureFailed(sha);
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) document.addEventListener("error", onError, true);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) document.removeEventListener("error", onError, true);
  };
}

/** Listens for pictures that fail; the number changes each time one does. */
export function usePictureFailures(): number {
  return useSyncExternalStore(
    subscribe,
    () => version,
    () => version,
  );
}

const PICTURE_KEYS = new Set(["art", "crop", "backArt"]);

function plain(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value) as unknown;
  return proto === Object.prototype || proto === null;
}

function strip(value: unknown, gone: ReadonlySet<string>): unknown {
  if (Array.isArray(value)) {
    let changed = false;
    const out = value.map((item) => {
      const next = strip(item, gone);
      if (next !== item) changed = true;
      return next;
    });
    return changed ? out : value;
  }
  if (!plain(value)) return value;
  let out: Record<string, unknown> | null = null;
  for (const key of Object.keys(value)) {
    const item = value[key];
    const next =
      PICTURE_KEYS.has(key) && typeof item === "string" && gone.has(item)
        ? null
        : strip(item, gone);
    if (next !== item) {
      out ??= { ...value };
      out[key] = next;
    }
  }
  return out ?? value;
}

/**
 * [value] (a board) with every picture in [gone] taken off the cards that
 * wear it (`art`, `crop`, `backArt` set to null), copying only what changes:
 * the same object back when nothing does, so nothing else redraws.
 */
export function withoutFailed<T>(value: T, gone: ReadonlySet<string> = failed): T {
  if (gone.size === 0 || value === null || value === undefined) return value;
  return strip(value, gone) as T;
}
