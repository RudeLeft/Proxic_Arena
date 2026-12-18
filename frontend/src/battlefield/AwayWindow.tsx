// Phase 9 W-26 (Amendment 20, owner 2026-11-05) -- the other player has
// been gone the away time (spec 0054): a game window like every other,
// beside their plate and pointing at it, with their picture, Keep waiting
// and End the game, and Peek. (It used to be a centred card of its own
// look, never reviewed in Phase 9 -- found by the Phase 9 audit.)

import type { ReactNode } from "react";
import { WindowActions, WindowButton, WindowHead, WindowShell } from "./GameWindow";
import { countWords } from "../words";

export function AwayWindow({
  name,
  face,
  minutes,
  note,
  sent,
  started = true,
  onWait,
  onEnd,
}: {
  name: string;
  /** Their picture. */
  face: ReactNode;
  /** The away time they have been gone (the game's setting). */
  minutes: number;
  /** The server's answer to End the game, when it refused. */
  note: string | null;
  /** End the game was sent; waiting for the server. */
  sent: boolean;
  /**
   * Spec 0128 (owner 2026-11-29, Option B) -- the first turn has begun. Before
   * it, End the game ends the game with no winner (as Abandon match), so the
   * window does not promise a win.
   */
  started?: boolean;
  onWait: () => void;
  onEnd: () => void;
}) {
  const title = `${name} has been gone ${countWords(minutes, "minute")}`;
  return (
    // Spec 0222 (F-LAY-12) -- in front of every window, it holds the keyboard.
    <WindowShell frame="away" alert label={title} holds="closeUp" pointer="gs-away-pointer">
      <WindowHead
        picture={face}
        pictureClass="gs-away-face"
        from={`${name} · away`}
        title={title}
      />
      <p className="gs-win-prompt">
        {started
          ? `Ending the game counts as ${name} conceding: you win.`
          : "The game hasn't started, so ending it now means nobody wins."}
      </p>
      {note && (
        <p className="gs-win-prompt gs-win-notice" role="alert">
          {note}
        </p>
      )}
      <WindowActions>
        <WindowButton look="quiet" onClick={onWait}>
          Keep waiting
        </WindowButton>
        <WindowButton look="main" disabled={sent} onClick={onEnd}>
          {started ? "End the game. You win." : "End the game"}
        </WindowButton>
      </WindowActions>
    </WindowShell>
  );
}
