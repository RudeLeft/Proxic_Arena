// A window with typing in it is never lost to one key: Escape asks first once something is typed
// (the owner's choice). Its Cancel button still leaves at once.

import { useRef, useState, type ReactNode } from "react";
import { Ask } from "./Ask";

export function useKeepsTyping(
  typed: boolean,
  /** What would be lost: "List". */
  what: string,
  leave: () => void,
): { escape: () => void; question: ReactNode } {
  const [asking, setAsking] = useState(false);
  const back = useRef<HTMLElement | null>(null);
  return {
    escape: () => {
      if (!typed) leave();
      else {
        back.current = document.activeElement as HTMLElement | null;
        setAsking(true);
      }
    },
    question: asking && (
      <Ask
        ask={`Throw Away Your ${what}?`}
        no={`Keep ${what}`}
        yes="Throw It Away"
        back={back}
        onNo={() => setAsking(false)}
        onYes={leave}
      />
    ),
  };
}
