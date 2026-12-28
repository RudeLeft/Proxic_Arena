// The end of a game: who won and why.

import type { Snapshot } from "../../match/board";
import type { MatchView } from "../../lobby/state";
import { SERVER_UPDATE_LINE, SERVER_UPDATE_TITLE } from "../../match/resultWords";
import { WindowButton, WindowShell } from "./GameWindow";
import { gameOverWords } from "../plate/stops";
import { Titled } from "./Titled";

/**
 * W-24 — the banner's words for a finished game. Spec 0056: a game the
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
 * Phase 9 W-24 (owner 2026-11-02, option B) — the result across the
 * table, said once; Look at the battlefield (spec 0221) puts it away and the column's
 * button leaves instead. `onAside` null: no table to look at.
 */
export function ResultBanner({
  over,
  onLeave,
  onAside,
}: {
  over: GameOver;
  onLeave: () => void;
  onAside: (() => void) | null;
}) {
  return (
    <WindowShell
      frame="over"
      className={`${over.won ? "gs-over-won" : ""}${onAside ? "" : " gs-over-alone"}`.trim()}
      peek={false}
    >
      <h2 className="gs-over-title">
        <Titled>{over.word}</Titled>
      </h2>
      <p className="gs-over-why">{overWhy(over.sub, over.turn)}</p>
      <div className="gs-over-buttons">
        <WindowButton look="main" onClick={onLeave}>
          {over.leaveWord}
        </WindowButton>
        {onAside && (
          <WindowButton className="gs-over-aside" onClick={onAside}>
            Look at the battlefield
          </WindowButton>
        )}
      </div>
    </WindowShell>
  );
}

/** W-24 — the end of the game, as the banner and the column say it. */
export interface GameOver {
  word: string;
  sub: string;
  turn: string;
  /** You won: the banner is gold. */
  won: boolean;
  /** The banner is put away; the column's button leaves. */
  aside: boolean;
  leaveWord: string;
  onShow: () => void;
}

/**
 * Spec 0172 (Decision 29) -- the Game over banner's line under the result:
 * why, then the turn, as sentences ("Bob conceded. Turn 7."); no middle dot
 * (that is WHO · CARD's alone).
 */
export function overWhy(sub: string, turn: string): string {
  const said = sub && !/[.!?]$/.test(sub) ? `${sub}.` : sub;
  return [said, turn ? `${turn}.` : ""].filter(Boolean).join(" ");
}
