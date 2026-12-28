// Spec 0221 (Phase 12 Decision 95 S5, F-WIN-22 and F-WIN-23) -- an option
// the game sent with no words of its own.
//
// NO_LABEL is the last resort (written once in windowParts.tsx, spec 0222),
// shown only through labelOf here; every time it is shown the page's own log
// (spec 0039, reportLog.ts) records the question kind and the option, so each case can be
// found in a player's report and given its own words. Never the option's id:
// that is a protocol key, not a word (spec 0113, W1-298).

import type { DecisionOption } from "../../match/decision";
import { logLine } from "../../report/reportLog";
import { NO_LABEL } from "./windowParts";

/** The words of an option with none of its own (written once, in windowParts.tsx, spec 0222). */
export { NO_LABEL };

/** Each kind and option logged once per page, however often it is drawn. */
const logged = new Set<string>();

/** [option]'s words, or {@link NO_LABEL} -- recorded in the page's log -- when it has none. */
export function labelOf(option: Pick<DecisionOption, "actionId" | "label">, kind: string): string {
  if (option.label) return option.label;
  const key = `${kind} ${option.actionId}`;
  if (!logged.has(key)) {
    logged.add(key);
    logLine("no-label", `${kind}: ${option.actionId} shown as "${NO_LABEL}"`);
  }
  return NO_LABEL;
}

/** For tests: forget what was logged. */
export function forgetLogged(): void {
  logged.clear();
}
