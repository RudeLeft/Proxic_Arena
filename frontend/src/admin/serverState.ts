// The server's state as the Admin page says it: its version, its uptime and the rules engine.

import { counted } from "../base/words";
import type { DiscordStatus } from "./discordSettings";

/** The Web Address box: the address links name now, and whether it is a saved https one. */
export interface WebAddress {
  origin: string;
  saved: boolean;
}

export interface ServerState {
  version: string;
  database: string;
  forgeWorker: string;
  gamesRunning: number;
  uptimeSeconds: number;
  /** The Discord line; absent from an older server. */
  discord?: DiscordStatus;
  /** Only a server started from install/ has the box. */
  webAddress?: WebAddress | null;
}

/** "up 3 days", "up 5 hours", "up 12 min": the title row's health line. */
export function upText(seconds: number): string {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor(seconds / 3_600);
  const minutes = Math.floor(seconds / 60);
  if (days >= 1) return days === 1 ? "up 1 day" : `up ${days} days`;
  if (hours >= 1) return hours === 1 ? "up 1 hour" : `up ${hours} hours`;
  return minutes >= 1 ? `up ${minutes} min` : "up less than 1 minute";
}

/** The worker's state, in words. */
export function workerText(state: ServerState): string {
  const running = state.gamesRunning;
  const games = running === 0 ? "" : ` · ${counted(running, "game")}`;
  switch (state.forgeWorker) {
    case "ok":
      return `Ready${games}`;
    case "unconfigured":
      return "Not configured";
    case "missing":
      return "Missing";
    case "unprobed":
      return `Not checked${games}`;
    // Words, never the raw state.
    case "unreachable":
      return `Unreachable${games}`;
    case "incompatible":
      return `Version mismatch${games}`;
    case "resources-missing":
      return `Data files missing${games}`;
    default:
      return `Problem${games}`;
  }
}

/** "1.2.0 (512116e5405f…)" -> { number: "1.2.0", build: "512116e" }; "(dev)" stays "dev". */
export function versionParts(version: string): {
  number: string;
  build: string | null;
  full: string;
} {
  const match = /^(\S+)\s*\(([^)]+)\)\s*$/.exec(version.trim());
  if (!match) return { number: version.trim(), build: null, full: version };
  const build = match[2]!;
  return {
    number: match[1]!,
    build: /^[0-9a-f]{8,}$/i.test(build) ? build.slice(0, 7) : build,
    full: version,
  };
}
