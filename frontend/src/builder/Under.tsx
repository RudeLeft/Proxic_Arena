import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** A menu or note under a tab or button; in the page's right half it opens leftwards. */
export function Under({ className, children }: { className: string; children: ReactNode }) {
  const at = useRef<HTMLDivElement | null>(null);
  const [leftwards, setLeftwards] = useState(false);
  useLayoutEffect(() => {
    const over = at.current?.parentElement?.getBoundingClientRect();
    if (over) setLeftwards(over.left > window.innerWidth / 2);
  }, []);
  return (
    <div ref={at} className={`${className}${leftwards ? " pa-db-under-left" : ""}`}>
      {children}
    </div>
  );
}
