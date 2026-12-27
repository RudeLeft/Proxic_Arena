// The Deck Builder's one window -- spec 0298 (Canvas 94): From a List, the
// printings, Compare, Deck Stats, Print Proxies and Put in Deck Depot. A
// veil over the page, the title with a line under it, and the x. Escape
// (wherever the focus is) and a click outside close it too (pageWindow.ts).

import { useRef, type ReactNode, type RefObject } from "react";
import { usePageWindow } from "../ui/pageWindow";
import { WindowClose } from "../ui/WindowClose";

export function BuilderWindow({
  title,
  beside,
  look = "",
  first,
  onClose,
  children,
}: {
  title: string;
  /** Beside the title: a count, a message, buttons. */
  beside?: ReactNode;
  /** The class with its size. */
  look?: string;
  /** What has the focus at first; the window itself without it. */
  first?: RefObject<HTMLElement | null>;
  /** None while the window is working: then nothing closes it. */
  onClose: (() => void) | undefined;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement | null>(null);
  usePageWindow(box, onClose, first ?? box);
  return (
    <div
      className="pa-db-veil"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div className={`pa-db-window ${look}`} tabIndex={-1} ref={box}>
        <div className="pa-db-window-head">
          <h2 className="pa-db-window-title">{title}</h2>
          {beside}
          <WindowClose onClose={onClose} />
        </div>
        {children}
      </div>
    </div>
  );
}
