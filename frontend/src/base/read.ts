// The small readers for what a server message holds: a value of the kind
// asked for, or nothing. Never a throw.

/** Any text, an empty one too; null for anything else. */
export function asText(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** A text with something in it: an id, a name, a code; null for an empty one or anything else. */
export function asFilled(value: unknown): string | null {
  return asText(value) || null;
}

/** The texts of a list, in order; none when it is not a list. */
export function asTexts(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry) => typeof entry === "string") : [];
}
