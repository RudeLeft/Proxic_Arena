// A new token is not asked about before it has landed on the table (amass: which Army).

import { useEffect, useRef, useState } from "react";
import type { Snapshot } from "../../match/board";
import type { Decision } from "../../match/decision";
import { TOKEN_BEAT_MS, TOKEN_MS, tokenStart } from "../board/piles";
import { reducedMotion } from "../motion/reducedMotion";

/** True while a card [decision] asks about is a token still on its way to its place. */
export function useTokenLanding(decision: Decision | null, board: Snapshot | null): boolean {
  const last = useRef<Snapshot | null>(null);
  const lands = useRef(new Map<string, number>());
  const [, redraw] = useState(0);
  const now = performance.now();
  const before = last.current;
  if (board && board !== before) {
    last.current = board;
    if (!before || before.gameEpoch !== board.gameEpoch || reducedMotion()) lands.current.clear();
    else {
      const there = new Set(before.battlefield.map((card) => card.id));
      const made = board.battlefield.filter((card) => card.token && !there.has(card.id));
      made.forEach((card, i) =>
        lands.current.set(card.id, now + tokenStart(i, made.length, TOKEN_BEAT_MS) + TOKEN_MS),
      );
    }
  }
  const asked = decision && decision.kind !== "chooseSpellAbilityToPlay" ? decision.options : [];
  const left = Math.max(0, ...asked.map((o) => lands.current.get(o.objectId ?? "") ?? 0)) - now;
  const waiting = left > 0;
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = window.setTimeout(() => redraw((n) => n + 1), left + 1);
    return () => window.clearTimeout(timer);
  });
  return waiting;
}
