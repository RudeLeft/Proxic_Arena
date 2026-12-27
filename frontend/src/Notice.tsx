// A note in a box, good or bad: how an action went, or what is wrong now.

import type { ReactNode } from "react";

export function Notice({
  ok = false,
  className = "",
  text,
  children,
}: {
  ok?: boolean;
  className?: string;
  text: string;
  /** What stands after the words (a Dismiss button). */
  children?: ReactNode;
}) {
  return (
    <div className={`pa-notice ${ok ? "pa-notice-ok" : "pa-notice-bad"} ${className}`.trimEnd()}>
      <span className="pa-notice-mark" />
      <span className="pa-notice-text">{text}</span>
      {children}
    </div>
  );
}
