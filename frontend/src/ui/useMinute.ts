// The clock for "Away 7 min" and "last seen"; every 15 s so
// spec 0054's "closes in 5 minutes" warning is on time. Resting
// while the tab is hidden, and read again the moment it is shown.
// Shared by the lobby, its chat and the Hall: a label worked
// out from the clock moves with this clock, not only when something else
// happens to redraw it.

import { useEffect, useState } from "react";
import { everyWhileShown } from "../base/shownTimer";

/** The time now, as of the last 15 s tick (and the moment the tab is shown again). */
export function useMinute(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => everyWhileShown(() => setNow(Date.now()), 15_000), []);
  return now;
}
