// Watching a game: the chip, the seats and the end.

import type { Snapshot } from "../../match/board";
import { paced } from "../motion/motion";
import { WindowButton, WindowShell } from "./GameWindow";
import { EYE_PATH } from "../look/iconPaths";
import { T } from "../look/lookValues";
import { Titled } from "./Titled";
import { type GameOver, overWhy } from "./ResultBanner";

// --- spectating (spec 0067) -----------------------------------------------------------

/** What the one loading screen says while a spectator's game comes (WatchPage too). */
export const SPECTATE_LOADING_WORDS = "Finding the game…";

/** How long the table and the plates take to turn round (Switch sides): fade out, turn, fade in. */
export const SWITCH_SIDES_MS = paced(T[700]);

/**
 * Spec 0067 (checklist 7) -- the public view from the other player's side:
 * the same board, drawn with the other seat at the bottom. Nothing is
 * added or uncovered (a spectator is only ever sent public cards).
 */
export function turnedRound(board: Snapshot | null, flip: boolean): Snapshot | null {
  if (!board || !flip || !board.spectator) return board;
  const other = board.players.find((p) => p.seat !== board.seat);
  return other ? { ...board, seat: other.seat } : board;
}

const EYE = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d={EYE_PATH} />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

/** Spec 0067 (item 10, B) -- top left: "Spectating Alice vs Bob · Stop". */
export function SpectatingChip({ names, onStop }: { names: string[]; onStop: () => void }) {
  return (
    <span className="gs-spectating" data-testid="spectating-chip">
      <span className="gs-spectating-eye">{EYE}</span>
      <span>
        Spectating <b>{names.join(" vs ")}</b>
      </span>
      <WindowButton look="second" className="gs-btn-chip" onClick={onStop}>
        Stop
      </WindowButton>
    </span>
  );
}

/** Spec 0067 (checklist 7) -- bottom left: which side you look from, and the switch. */
export function SwitchSides({ from, onSwitch }: { from: string | null; onSwitch: () => void }) {
  return (
    <span className="gs-spectating gs-switch-sides">
      <span>
        {from ? (
          <>
            From <b>{from}</b>'s side
          </>
        ) : (
          "From this side"
        )}
      </span>
      <WindowButton look="second" className="gs-btn-chip" onClick={onSwitch}>
        Switch Sides
      </WindowButton>
    </span>
  );
}

/**
 * Spec 0067 (item 9, B) -- the game is over, for a spectator: one slim card
 * over the final board -- who won and why, Back to the lobby, and Spectate
 * another game when one is running.
 */
export function SpectatorOver({
  over,
  onLeave,
  onAnother,
}: {
  over: GameOver;
  onLeave: () => void;
  onAnother: (() => void) | null;
}) {
  return (
    <WindowShell frame="spectatorOver" data={{ "data-testid": "spectator-over" }} peek={false}>
      <h2 className="gs-spectator-over-title">
        <Titled>{over.word}</Titled>
      </h2>
      <p className="gs-spectator-over-why">{overWhy(over.sub, over.turn)}</p>
      <div className="gs-spectator-over-buttons">
        <WindowButton look="main" onClick={onLeave}>
          Back to the lobby
        </WindowButton>
        {onAnother && (
          <WindowButton className="gs-spectate-another" onClick={onAnother}>
            {EYE}
            Spectate another game
          </WindowButton>
        )}
      </div>
    </WindowShell>
  );
}
