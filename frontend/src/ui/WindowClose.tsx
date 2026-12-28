// The boxed x of every window outside the game -- spec 0298 (Canvas 94
// section 6): the Deck Builder's windows, Report a Problem and Admin's
// invitation all close with this one.

import { CloseMark } from "../battlefield/windows/CloseMark";

export function WindowClose({
  onClose,
  game = false,
}: {
  /** None: the window is working, and cannot be closed. */
  onClose: (() => void) | undefined;
  /** Over the game, which draws its own hover notes (UI-017). */
  game?: boolean;
}) {
  return (
    <button
      type="button"
      className="pa-window-close"
      disabled={!onClose}
      onClick={onClose}
      title={game ? undefined : "Close"}
      data-hover-note={game ? "Close" : undefined}
    >
      <CloseMark />
    </button>
  );
}
