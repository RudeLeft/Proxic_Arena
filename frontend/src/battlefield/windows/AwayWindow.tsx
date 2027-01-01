// The owner's choice: the other player has
// been gone the away time: a game window like every other,
// beside their plate and pointing at it, with their picture, Keep waiting
// and End the game, and Peek.

import type { ReactNode } from "react";
import { ESCAPE_ORDER } from "../look/layers";
import { WindowActions, WindowButton, WindowHead, WindowShell } from "./GameWindow";
import { andList, countWords } from "../../base/words";

export function AwayWindow({
  name,
  face,
  minutes,
  note,
  sent,
  started = true,
  playOn = null,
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
   * The owner's choice: the first turn has begun. Before
   * it, End the game ends the game with no winner (as Abandon match), so the
   * window does not promise a win.
   */
  started?: boolean;
  /**
   * In a game for 3 or 4 the others play on without them, once everyone still here agrees:
   * who has agreed ("You" first) and who is still to. Null in a game for 2, or once only
   * you are left to play them.
   */
  playOn?: { agreed: readonly string[]; waiting: readonly string[] } | null;
  onWait: () => void;
  onEnd: () => void;
}) {
  const title = `${name} has been gone ${countWords(minutes, "minute")}`;
  return (
    // In front of every window, it holds the keyboard.
    <WindowShell
      frame="away"
      holds="closeUp"
      pointer="gs-away-pointer"
      escape={{ rank: ESCAPE_ORDER.gameMenu, on: onWait }}
    >
      <WindowHead
        picture={face}
        pictureClass="gs-away-face"
        from={`${name} · away`}
        title={title}
      />
      <p className="gs-win-prompt">
        {!started
          ? "The game hasn't started, so ending it now means nobody wins."
          : playOn
            ? `Playing on without ${name} counts as ${name} conceding.`
            : `Ending the game counts as ${name} conceding: you win.`}
        {playOn &&
          playOn.agreed.length + playOn.waiting.length > 1 &&
          " Everyone here has to agree."}
      </p>
      {playOn && playOn.agreed.length > 0 && playOn.waiting.length > 0 && (
        <p className="gs-win-prompt">
          {andList([...playOn.agreed])} agreed. Waiting for {andList([...playOn.waiting])}.
        </p>
      )}
      {note && <p className="gs-win-prompt gs-win-notice">{note}</p>}
      <WindowActions>
        <WindowButton look="second" onClick={onWait}>
          Keep waiting
        </WindowButton>
        <WindowButton look="main" disabled={sent} onClick={onEnd}>
          {!started ? "End the game" : playOn ? "Play on without them" : "End the game. You win."}
        </WindowButton>
      </WindowActions>
    </WindowShell>
  );
}
