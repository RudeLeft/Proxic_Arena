// Spec 0156 (owner, by prompt, 2026-12-06) -- Join voice in YOUR OWN room
// and the game menu's: the click, and only the click, asks the bot to move
// you into the table's voice when your Discord is linked and you are in
// Lobby or a table's channel; anything else opens Discord as before.

import { useState, type MouseEvent } from "react";
import { discordClick } from "../account/discordApp";
import { moveIntoTable, type OwnVoiceMode } from "./voice";

/**
 * Spec 0156 — Join voice in YOUR OWN room (and the game menu's): linked and
 * in Lobby or a table's channel, a plain click asks the bot to move you, and
 * no Discord window opens; otherwise it opens Discord exactly as before
 * (discordClick). A move that did not work says so, and the next click opens
 * Discord. Any other click (Ctrl, middle, "Copy link") keeps the link's own way.
 */
export function useVoiceClick(
  own: { url: string; mode: OwnVoiceMode } | null,
  /** Whose click this is (the room): a move asked for in one room says nothing about the next. */
  key: string | null | undefined,
) {
  const [asked, setAsked] = useState<{
    key: string | null | undefined;
    moving: boolean;
    moved: boolean;
    failed: boolean;
  }>({ key, moving: false, moved: false, failed: false });
  const mine = asked.key === key ? asked : { key, moving: false, moved: false, failed: false };
  // "Moved" holds only until the server's word comes: once it says you are in
  // the table it is dropped, so leaving that channel later reads true again.
  if (mine.moved && own?.mode === "in") setAsked({ ...mine, moved: false });
  const moved = mine.moved && own?.mode === "move";
  const inVoice = own?.mode === "in" || moved;
  const moves = own?.mode === "move" && !mine.failed && !moved;

  const onClick =
    (then?: () => void) =>
    (event: MouseEvent<HTMLAnchorElement>): void => {
      if (!own) return;
      if (!moves) {
        discordClick(own.url, then)(event);
        return;
      }
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      event.preventDefault();
      if (mine.moving) return;
      setAsked({ key, moving: true, moved: false, failed: false });
      void moveIntoTable().then((answer) => {
        const ok = answer === "MOVED" || answer === "ALREADY";
        setAsked({ key, moving: false, moved: ok, failed: !ok });
      });
      then?.();
    };

  const plan: OwnVoiceMode | null = !own ? null : inVoice ? "in" : moves ? "move" : "open";
  return {
    url: own?.url ?? null,
    inVoice,
    moved,
    moving: mine.moving,
    failed: mine.failed && !inVoice,
    /** What this click does: "in" (already there), "move" (the bot moves you) or "open" (Discord opens). */
    plan,
    onClick,
  };
}
