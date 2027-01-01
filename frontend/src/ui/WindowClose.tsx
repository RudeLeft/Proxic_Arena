// The one × that puts something away (the owner's choice): a square with round corners and its cross in
// the middle. 36 in the top right corner of a window you only look at, 28 (`small`) on a notice, the chat
// and a deck's tab. A window that asks you to do something has a word beside its gold button instead.

import type { ButtonHTMLAttributes, Ref } from "react";
import { CloseMark } from "../battlefield/windows/CloseMark";

export function WindowClose({
  onClose,
  small = false,
  game = false,
  className,
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "onClick"> & {
  /** None: the window is working, and cannot be closed. */
  onClose: (() => void) | undefined;
  small?: boolean;
  /** Over the game, which draws its own hover notes (UI-017). */
  game?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <button
      type="button"
      className={`pa-window-close${small ? " pa-window-close-small" : ""}${className ? ` ${className}` : ""}`}
      disabled={!onClose}
      onClick={onClose}
      title={game ? undefined : "Close"}
      data-hover-note={game ? "Close" : undefined}
      {...rest}
    >
      <CloseMark />
    </button>
  );
}
