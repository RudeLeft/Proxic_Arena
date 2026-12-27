// The Admin page's Discord box (spec 0155): its settings, and the line that says how Discord is.

import { counted } from "../base/words";
import { adminAct, adminRead } from "./adminCall";
import type { Tone } from "./tone";

/** Spec 0155 — Discord's voice channels: connected, not set up, or the problem, and the last error. */
export interface DiscordStatus {
  state: "NOT_SET_UP" | "CONNECTING" | "CONNECTED" | "PROBLEM";
  detail?: string | null;
  lastError?: string | null;
  lastErrorAt?: string | null;
}

/** Spec 0155 — the Discord line's words: what it says, and its state word with its tone. */
export function discordLine(
  status: DiscordStatus | undefined,
  now: number = Date.now(),
): { value: string; state: [string, Tone] } {
  const last =
    status?.lastError && status.lastErrorAt
      ? ` Last error ${agoWords(status.lastErrorAt, now)}: ${status.lastError}`
      : "";
  switch (status?.state) {
    case "CONNECTED":
      return {
        value: `Lobby voice and table channels are working.${last}`,
        state: ["Connected", "ok"],
      };
    case "CONNECTING":
      return { value: `Connecting to the Discord server.${last}`, state: ["Connecting…", "plain"] };
    case "PROBLEM":
      return {
        value: status.detail ?? status.lastError ?? "Discord is not working.",
        state: ["Problem", "bad"],
      };
    default:
      return {
        // Spec 0155 Amendment 1 — the box beside it is where they go now.
        value:
          "Voice channels for each table. Follow the steps in the Discord setup guide, then paste the 4 things here.",
        state: ["Not set up", "plain"],
      };
  }
}

/** "5 minutes ago", "just now"; unlike `agoText`, in hours up to 2 days. */
function agoWords(at: string, now: number): string {
  const minutes = Math.max(0, Math.round((now - Date.parse(at)) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${counted(minutes, "minute")} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${counted(hours, "hour")} ago`;
  return `${Math.round(hours / 24)} days ago`;
}

/** Everything but the bot's key, which is only "saved" or not; with the Discord line. */
export interface DiscordSettingsView {
  keySaved: boolean;
  serverId: string;
  inviteUrl: string;
  /** ADMIN (this box), SERVER (the settings file on Unraid, the box never saved) or NONE. */
  source: "ADMIN" | "SERVER" | "NONE";
  status: DiscordStatus;
  /** Spec 0156 — the app's Client Secret is saved (never the secret); absent from an older server. */
  secretSaved?: boolean;
  /** Spec 0156 — the address for the Developer Portal's OAuth2 Redirects. */
  redirectUrl?: string;
}

/** A null key keeps the saved one. */
interface DiscordSettingsInput {
  key: string | null;
  serverId: string;
  inviteUrl: string;
  /** Spec 0156 — a null secret keeps the saved one. */
  clientSecret: string | null;
}

export const fetchDiscordSettings = (fetchFn: typeof fetch = fetch) =>
  adminRead("/api/admin/discord", (b) => b as unknown as DiscordSettingsView, fetchFn);

const asDiscord = (b: object) => b as DiscordSettingsView;

export const saveDiscordSettings = (input: DiscordSettingsInput, fetchFn: typeof fetch = fetch) =>
  adminAct("/api/admin/discord", "PUT", input, asDiscord, fetchFn);

export const turnDiscordOff = (fetchFn: typeof fetch = fetch) =>
  adminAct("/api/admin/discord", "DELETE", undefined, asDiscord, fetchFn);
