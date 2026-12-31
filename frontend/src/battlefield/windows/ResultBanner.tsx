// The end of a game: who won and why.

import type { ReactNode } from "react";
import type { Snapshot } from "../../match/board";
import type { PlayAgain } from "../../match/playAgain";
import type { MatchView } from "../../lobby/state";
import { SERVER_UPDATE_LINE, SERVER_UPDATE_TITLE } from "../../match/resultWords";
import { WindowButton, WindowShell } from "./GameWindow";
import { gameOverWords } from "../plate/stops";
import { Titled } from "./Titled";

/**
 * The banner's words for a finished game. A game the
 * server stopped under says so plainly, never a result and never "Game
 * over"; otherwise Forge's result, from the board when there is one.
 */
export function endingWords(
  match: MatchView,
  board: Snapshot | null,
  updated: boolean,
  sentence: string,
): { word: string; sub: string; turn: string } {
  if (updated) return { word: SERVER_UPDATE_TITLE, sub: SERVER_UPDATE_LINE, turn: "" };
  if (!board) return { word: "Game over", sub: sentence, turn: "" };
  return gameOverWords(
    board,
    board.spectator ? -1 : board.seat,
    match.outcome,
    match.status === "FAILED_RUNTIME",
  );
}

/**
 * The owner's choice: the winner's picture, large, with the result beside it and
 * said once: gold when you won, silver when you lost. Look at the battlefield
 * puts it away and the column's button leaves instead. `onAside` null: no table
 * to look at.
 */
export function ResultBanner({
  over,
  onLeave,
  onAside,
  again = null,
}: {
  over: GameOver;
  onLeave: () => void;
  onAside: (() => void) | null;
  again?: PlayAgain | null;
}) {
  return (
    <WindowShell
      frame="over"
      className={`${over.won ? "gs-over-won" : ""}${onAside ? "" : " gs-over-alone"}`.trim()}
      peek={false}
    >
      {over.face && <div className="gs-over-face">{over.face}</div>}
      <div className="gs-over-words">
        <h2 className="gs-over-title">
          <Titled>{over.won ? "Victory" : over.word}</Titled>
        </h2>
        <p className="gs-over-why">{overWhy(over.sub, over.turn)}</p>
        <div className="gs-over-buttons">
          {again && (
            <WindowButton look="main" onClick={() => again.run?.()} disabled={!again.run}>
              {again.word}
            </WindowButton>
          )}
          <WindowButton look={again ? "second" : "main"} onClick={onLeave}>
            {over.leaveWord}
          </WindowButton>
          {onAside && (
            <WindowButton className="gs-over-aside" onClick={onAside}>
              Look at the battlefield
            </WindowButton>
          )}
        </div>
        {/* Its place is kept, so nothing moves when it is said. */}
        {again && <p className="gs-over-again">{again.line && <Titled>{again.line}</Titled>}</p>}
      </div>
    </WindowShell>
  );
}

/** The end of the game, as the banner and the column say it. */
export interface GameOver {
  word: string;
  sub: string;
  turn: string;
  /** You won: the banner is gold. */
  won: boolean;
  /** The banner is put away; the column's button leaves. */
  aside: boolean;
  leaveWord: string;
  /** The winner's picture; none when nobody won. */
  face?: ReactNode;
  onShow: () => void;
}

/**
 * The owner's choice: the line under the result: why, and the turn, as one
 * sentence ("Bob conceded on turn 7."). A reason that is a sentence of its own,
 * or says "because", keeps the turn apart.
 */
export function overWhy(sub: string, turn: string): string {
  if (sub && turn && !/[.!?]$|\bbecause\b/.test(sub)) return `${sub} on ${turn.toLowerCase()}.`;
  const said = sub && !/[.!?]$/.test(sub) ? `${sub}.` : sub;
  return [said, turn ? `${turn}.` : ""].filter(Boolean).join(" ");
}
