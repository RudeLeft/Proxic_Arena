// The tone a state is drawn in on the Admin page, and its style name.

/** How a state is drawn: green, amber, red, or plain. */
export type Tone = "ok" | "warn" | "bad" | "plain";

export const toneClass = (tone: Tone) =>
  tone === "plain" ? "pa-status-word" : `pa-status-word pa-status-word-${tone}`;
