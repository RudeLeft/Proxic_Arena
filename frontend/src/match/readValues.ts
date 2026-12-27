// The small readers only a game's messages need: a number the server may write
// as text, and a picture's hash. The rest are in base/read.ts.

import { asText } from "../base/read";

/** A 64-character content hash, or nothing. */
export function asHash(value: unknown): string | null {
  const text = asText(value);
  return text && /^[0-9a-f]{64}$/.test(text) ? text : null;
}

export function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  // The server writes ids as JSON numbers, but Kotlin's Long and
  // JavaScript's number disagree about size, so a string form is
  // accepted too rather than becoming NaN silently.
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}
