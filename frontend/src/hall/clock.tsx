import { agoText } from "../lobby/lobbyView";
import { useMinute } from "../ui/useMinute";
import { timeLeft } from "./beltWords";

/** "12 min ago", kept true by the clock. */
export function Ago({ at }: { at: string }) {
  return <>{agoText(at, useMinute())}</>;
}

/** "12 days", kept true by the clock. */
export function TimeLeft({ until }: { until: string }) {
  return <>{timeLeft(until, useMinute())}</>;
}
