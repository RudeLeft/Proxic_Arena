// The Admin page's client — PHASE_07 §7.67, Amendment 9.
//
// UI-free, like decks.ts and lobby.ts. The server decides who may do
// any of this, every time (§3.19); these functions only ask, and turn
// each answer into words a person can act on.

import { gameDate, minutesLeft } from "../base/dates";
import { adminAct, adminRead, str, type Answer } from "./adminCall";
import { primedFetch } from "../early/early";
import { adminOverviewAddress, dayStart } from "../early/earlyPages";
import { learnAvatars } from "../ui/knownAvatars";
import type { DirectoryRoom } from "../lobby/lobby";
import { agoText } from "../lobby/lobbyView";
import { andList, counted, countWords, lowerFirst, shortTime } from "../base/words";

export interface AdminAccount {
  userId: string;
  displayName: string;
  role: "ADMIN" | "PLAYER";
  status: "ACTIVE" | "DISABLED";
  sessions: number;
  lastSignInAt: string | null;
  /** The only active administrator: the page offers no Disable and no Make player. */
  lastAdmin: boolean;
  /**
   * Spec 0026 — where a password reset goes; spec 0154 — what the account
   * signs in with.
   */
  email: string;
  /** P11-E2 — an active account's avatar name; absent for the default (and for a disabled one). */
  avatar?: string | null;
  /** Spec 0143 — the last time they were on the site (latest session activity or sign-in). */
  lastSeenAt?: string | null;
}

export interface AdminRoom {
  room: DirectoryRoom;
  lastActivityAt: string;
}

export interface ServerState {
  version: string;
  database: string;
  forgeWorker: string;
  gamesRunning: number;
  uptimeSeconds: number;
  /** Spec 0155 — the Discord line; absent from an older server. */
  discord?: DiscordStatus;
}

/** Spec 0155 — Discord's voice channels: connected, not set up, or the problem, and the last error. */
interface DiscordStatus {
  state: "NOT_SET_UP" | "CONNECTING" | "CONNECTED" | "PROBLEM";
  detail?: string | null;
  lastError?: string | null;
  lastErrorAt?: string | null;
}

/** How a state is drawn: green, amber, red, or plain. */
export type Tone = "ok" | "warn" | "bad" | "plain";

export const toneClass = (tone: Tone) =>
  tone === "plain" ? "pa-status-word" : `pa-status-word pa-status-word-${tone}`;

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

/** PHASE_07 §7.56 — a recent match, and its game record if one is kept. */
export interface AdminMatch {
  matchId: string;
  status: string;
  createdAt: string;
  endedAt: string | null;
  players: string;
  recordBytes: number | null;
  /** How it ended: Forge's result, or why it stopped (owner 2026-10-22). */
  ending: string | null;
  /** Spec 0139 (review #14) — the turns a finished game lasted; absent or null when unknown. */
  turns?: number | null;
  /**
   * Spec 0172 (Decision 33) — for a game that stopped while it was played,
   * the worker's record of why: the engine question, the card, the turn, the
   * step and the stack. Admin only.
   */
  failureDetail?: string | null;
}

export interface AdminMatches {
  matches: AdminMatch[];
  keepDays: number;
}

export interface SignInEvent {
  at: string;
  kind: "SIGNED_IN" | "FAILED" | "THROTTLED";
  /** Spec 0154 — the email used or tried. */
  email: string;
  known: boolean;
  address: string | null;
  /** Spec 0139 (review #19) — the account's own name when the name matched one. */
  displayName?: string | null;
}

/** Several attempts in a row, read as one line ("3 attempts"). */
interface SignInLine extends SignInEvent {
  count: number;
}

/** A press of the Accounts and Rooms lists: "Done.", or why not. */
export type AdminOutcome = Answer<string>;

export const fetchAccounts = (fetchFn: typeof fetch = primedFetch) =>
  adminRead(
    "/api/admin/accounts",
    (b) => {
      const accounts = (b["accounts"] as AdminAccount[]) ?? [];
      // P11-E2 — their faces before the lobby's list; only the accounts it lists.
      learnAvatars(
        accounts.filter((a) => a.status === "ACTIVE").map((a) => [a.userId, a.avatar] as const),
      );
      return accounts;
    },
    fetchFn,
  );

export const fetchAdminRooms = (fetchFn: typeof fetch = primedFetch) =>
  adminRead("/api/admin/rooms", (b) => (b["rooms"] as AdminRoom[]) ?? [], fetchFn);

/**
 * P11-E7 — the five tiles' and the tab counts' numbers, counted by the
 * server by the same rules as `signInsByPerson` (server `AdminOverview.kt`), with the server's state.
 */
export interface AdminOverview {
  accounts: number;
  disabled: number;
  rooms: number;
  playing: number;
  games: number;
  gamesToday: number;
  didNotStart: number;
  signInNames: number;
  signedInToday: number;
  failedToday: number;
  reports: number;
  newReports: number;
  keepDays: number;
  server: ServerState;
  /** Spec 0139 — the listed games that started (the Games section's count). */
  gamesStarted?: number;
  /** Spec 0139 — invitations waiting for an answer ("1 invite waiting" beside Accounts). */
  invitesWaiting?: number;
}

/** The overview for the day that began at [since] (the viewer's midnight). */
export const fetchOverview = (since = dayStart(), fetchFn: typeof fetch = primedFetch) =>
  adminRead(adminOverviewAddress(since), (b) => b as unknown as AdminOverview, fetchFn);

export const fetchAdminMatches = (fetchFn: typeof fetch = primedFetch) =>
  adminRead(
    "/api/admin/matches",
    (b) => ({
      matches: (b["matches"] as AdminMatch[]) ?? [],
      keepDays: typeof b["keepDays"] === "number" ? b["keepDays"] : 0,
    }),
    fetchFn,
  );

/** Where a match's game record downloads from (an administrator's session only). */
export const recordUrl = (matchId: string) =>
  `/api/admin/matches/${encodeURIComponent(matchId)}/record`;

/** "1.4 MB", "820 KB". */
export function sizeText(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

export const fetchSignIns = (fetchFn: typeof fetch = primedFetch) =>
  adminRead("/api/admin/sign-ins", (b) => (b["events"] as SignInEvent[]) ?? [], fetchFn);

const act = (
  path: string,
  method: "POST" | "PUT",
  body: unknown,
  fetchFn: typeof fetch,
): Promise<AdminOutcome> =>
  adminAct(path, method, body, (b) => str(b["detail"]) ?? "Done.", fetchFn, "Done.");

// --- update waiting (spec 0056) ------------------------------------------------------

/** Spec 0056 — a game being played now: who, and the turn once the board has said. */
interface RunningGame {
  matchId: string;
  players: string;
  turn?: number | null;
}

/** Spec 0146 — a room open with no game in it, which the hold waits for. */
interface WaitingRoom {
  roomId: string;
  name: string;
  /** "RudeLeft, Pat". */
  players: string;
  /** When the hold closes it; null while the hold is off. */
  closesAt: string | null;
}

export interface UpdateWaitingState {
  on: boolean;
  games: RunningGame[];
  /** Spec 0146 — the switch is on by hand. */
  manual: boolean;
  /** Spec 0146 — a published release newer than the server ("1.83.0"); null when none. */
  release: string | null;
  /** Spec 0146 — the administrator switched the automatic hold off for [release]. */
  cancelled: boolean;
  /** Spec 0146 — the server is stopping and waits for its games. */
  stopping: boolean;
  /** Spec 0146 — rooms open with no game in them. */
  rooms: WaitingRoom[];
  /** Spec 0146 — no games and no rooms: the update can go now. */
  safe: boolean;
  /** Spec 0146 — whether the server asks GitHub for new releases at all. */
  releaseCheck: boolean;
}

/** Spec 0056, 0146 — no game and no room (the owner's words, 0146 section 12). */
export const SAFE_TO_UPDATE = "Safe to update now: no games, no rooms";

/**
 * Spec 0146 — the panel's first line: "Update 1.83.0 is ready — safe to
 * update now: no games, no rooms", or what it is still waiting for.
 */
export function updateHeadline(state: UpdateWaitingState): { text: string; safe: boolean } {
  const waiting = [
    state.games.length > 0 ? countWords(state.games.length, "game") : null,
    state.rooms.length > 0 ? countWords(state.rooms.length, "room") : null,
  ]
    .filter((part): part is string => part !== null)
    .join(" and ");
  const still = waiting ? `waiting for ${waiting} to finish` : "waiting for a room to close";
  if (state.release && state.cancelled) {
    return {
      text: `Update ${state.release} is ready — not held: new rooms and games can start`,
      safe: false,
    };
  }
  if (state.release) {
    return {
      text: `Update ${state.release} is ready — ${state.safe ? lowerFirst(SAFE_TO_UPDATE) : still}`,
      safe: state.safe,
    };
  }
  if (state.safe) return { text: SAFE_TO_UPDATE, safe: true };
  return { text: `Not safe yet: ${waiting || "a room is open"}`, safe: false };
}

/** Spec 0146 — "Late game · RudeLeft, Pat · closes in 7 minutes", for a room the hold waits for. */
export function waitingRoomText(room: WaitingRoom, now: number): string {
  const who = room.players ? `${room.name} · ${room.players}` : room.name;
  if (!room.closesAt) return who;
  const left = minutesLeft(room.closesAt, now);
  return left === 0 ? `${who} · closing now` : `${who} · closes in ${countWords(left, "minute")}`;
}

/** "RudeLeft vs Pat · turn 9", or without the turn before the board has said. */
export function runningGameText(game: RunningGame): string {
  return typeof game.turn === "number" && game.turn > 0
    ? `${game.players} · turn ${game.turn}`
    : game.players;
}

function asUpdateWaiting(body: Record<string, unknown>): UpdateWaitingState {
  const games = Array.isArray(body["games"]) ? (body["games"] as RunningGame[]) : [];
  const rooms = Array.isArray(body["rooms"])
    ? (body["rooms"] as Record<string, unknown>[]).map((room) => ({
        roomId: str(room["roomId"]) ?? "",
        name: str(room["name"]) ?? "A room",
        players: str(room["players"]) ?? "",
        closesAt: str(room["closesAt"]),
      }))
    : [];
  return {
    on: body["on"] === true,
    games,
    manual: body["manual"] === true,
    release: str(body["release"]),
    cancelled: body["cancelled"] === true,
    stopping: body["stopping"] === true,
    rooms,
    // An older server says nothing of rooms: safe is then no games.
    safe:
      typeof body["safe"] === "boolean"
        ? body["safe"]
        : games.length === 0 && rooms.length === 0 && !body["roomsOpen"],
    releaseCheck: body["releaseCheck"] === true,
  };
}

export const fetchUpdateWaiting = (fetchFn: typeof fetch = fetch) =>
  adminRead("/api/admin/update-waiting", asUpdateWaiting, fetchFn);

/** Switch "Update waiting" on or off; the new state, or why not. */
export const setUpdateWaiting = (on: boolean, fetchFn: typeof fetch = fetch) =>
  adminAct("/api/admin/update-waiting", "POST", { on }, asUpdateWaiting, fetchFn);

// --- invitations (spec 0014) -------------------------------------------------------

export interface Invite {
  inviteId: string;
  email: string;
  role: "ADMIN" | "PLAYER";
  invitedBy: string;
  createdAt: string;
  expiresAt: string;
  state: "WAITING" | "JOINED" | "CANCELLED" | "EXPIRED";
}

/** An invitation just made: its link this once, and whether it was emailed. */
export interface InviteSent {
  email: string;
  link: string;
  emailed: boolean;
  expiresAt: string;
  /** Why the email did not go, when it was tried and failed. */
  emailProblem?: string | null;
}

export type InviteOutcome = Answer<InviteSent>;

export const fetchInvites = (fetchFn: typeof fetch = primedFetch) =>
  adminRead(
    "/api/admin/invites",
    (b) => ({ invites: (b["invites"] as Invite[]) ?? [], emailReady: b["emailReady"] === true }),
    fetchFn,
  );

const inviteCall = (path: string, body: unknown, fetchFn: typeof fetch): Promise<InviteOutcome> =>
  adminAct(path, "POST", body, (b) => (b["link"] ? (b as unknown as InviteSent) : null), fetchFn);

export const sendInvite = (
  email: string,
  role: "ADMIN" | "PLAYER",
  fetchFn: typeof fetch = fetch,
) => inviteCall("/api/admin/invites", { email, role }, fetchFn);

export const resendInvite = (inviteId: string, fetchFn: typeof fetch = fetch) =>
  inviteCall(`/api/admin/invites/${encodeURIComponent(inviteId)}/resend`, undefined, fetchFn);

export const cancelInvite = (inviteId: string, fetchFn: typeof fetch = fetch) =>
  act(`/api/admin/invites/${encodeURIComponent(inviteId)}/cancel`, "POST", undefined, fetchFn);

export const setStatus = (
  userId: string,
  status: "ACTIVE" | "DISABLED",
  fetchFn: typeof fetch = fetch,
) => act(`/api/admin/accounts/${userId}/status`, "PUT", { status }, fetchFn);

export const setRole = (userId: string, role: "ADMIN" | "PLAYER", fetchFn: typeof fetch = fetch) =>
  act(`/api/admin/accounts/${userId}/role`, "PUT", { role }, fetchFn);

/** Spec 0026 — Arena emails the player a link; nobody here sees it or a password. */
export const sendPasswordReset = (userId: string, fetchFn: typeof fetch = fetch) =>
  act(`/api/admin/accounts/${userId}/password-reset`, "POST", undefined, fetchFn);

export const setAccountEmail = (userId: string, email: string, fetchFn: typeof fetch = fetch) =>
  act(`/api/admin/accounts/${userId}/email`, "PUT", { email }, fetchFn);

/** Spec 0041 Amendment 3 — a player's display name. */
export const setDisplayName = (
  userId: string,
  displayName: string,
  fetchFn: typeof fetch = fetch,
) => act(`/api/admin/accounts/${userId}/display-name`, "PUT", { displayName }, fetchFn);

export const signOutEverywhere = (userId: string, fetchFn: typeof fetch = fetch) =>
  act(`/api/admin/accounts/${userId}/sign-out`, "POST", undefined, fetchFn);

export const forceClose = (roomId: string, fetchFn: typeof fetch = fetch) =>
  act(`/api/admin/rooms/${roomId}/close`, "POST", undefined, fetchFn);

/**
 * Consecutive attempts of the same kind, on the same name, from the
 * same address read as one line with a count — a brute-force run is
 * one fact, not forty rows. Newest first, as the server sends them.
 */
export function groupSignIns(events: SignInEvent[]): SignInLine[] {
  const lines: SignInLine[] = [];
  for (const event of events) {
    const last = lines[lines.length - 1];
    if (
      last &&
      last.kind === event.kind &&
      last.email === event.email &&
      last.address === event.address
    ) {
      last.count += 1;
    } else {
      lines.push({ ...event, count: 1 });
    }
  }
  return lines;
}

/** Spec 0139 — "up 3 days", "up 5 hours", "up 12 min": the title row's health line. */
export function upText(seconds: number): string {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor(seconds / 3_600);
  const minutes = Math.floor(seconds / 60);
  if (days >= 1) return days === 1 ? "up 1 day" : `up ${days} days`;
  if (hours >= 1) return hours === 1 ? "up 1 hour" : `up ${hours} hours`;
  return minutes >= 1 ? `up ${minutes} min` : "up less than 1 minute";
}

/**
 * Spec 0143, 0144 — the Accounts list's Last seen column: "Online", "Away for
 * 7 minutes", "Last seen yesterday", "Last seen 18 days ago", or "Never
 * signed in". Offline, it is the last time they were on the site, never
 * just their last password sign-in (that read "Signed in 450h ago").
 */
export function lastSeenText(
  account: Pick<AdminAccount, "lastSeenAt" | "lastSignInAt">,
  presence: { kind: "online" | "away" | "offline"; label: string },
  now: number,
): string {
  if (presence.kind === "online") return "Online";
  if (presence.kind === "away") return presence.label;
  const seen = account.lastSeenAt ?? account.lastSignInAt;
  return seen ? `Last seen ${agoText(seen, now)}` : "Never signed in";
}

/** "3 hours", "15 min", "now" — how long since anybody did anything in a room. */
export function idleText(lastActivityAt: string, now: number): string {
  const ms = now - Date.parse(lastActivityAt);
  if (Number.isNaN(ms) || ms < 60_000) return "now";
  return shortTime(Math.floor(ms / 60_000));
}

/**
 * Spec 0054, 0115 (W3-035) — when an idle room closes on its own: "closes
 * in 2 hours", "closes in 15 min", and "closes now", never "closes in now".
 */
export function closesText(now: number, clearsAt: string): string {
  const left = minutesLeft(clearsAt, now);
  if (left === 0) return "closes now";
  return `closes in ${shortTime(left)}`;
}

/**
 * Spec 0115 (W3-009, W3-017) — after Force Close, the page's own sentence;
 * the server's `detail` is never pasted in. A room in a game says so, and
 * who was told: the [players] who were in it.
 */
export function forceClosedText(roomName: string, inGame: boolean, players: string[]): string {
  const told = players.length === 2 ? "Both players were" : players[0] ? `${players[0]} was` : null;
  return (
    `${roomName} is closed.` +
    (inGame ? " The game in it ended with no winner." : "") +
    (told ? ` ${told} told an administrator closed it.` : "")
  );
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
    // Spec 0115 (W3-002): words, never the raw state.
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

// --- spec 0010: the overview, and plain words ---------------------------------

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

/**
 * Why a game stopped or never started, in words; the code itself stays in
 * the tooltip. Spec 0115 (W3-022): every code the server can store in a
 * match's `failure_code` -- its own (`MatchWorker`, `MatchRuntime`,
 * `MatchRecords`, `MatchRecovery`) and the worker's start errors
 * (`WorkerMain`'s `error(...)` codes), so no code reaches the page raw.
 */
export const REASON_WORDS: Record<string, string> = {
  WORKER_UNREACHABLE: "couldn't reach the rules engine",
  WORKER_STOPPED: "the rules engine stopped",
  WORKER_INCOMPATIBLE: "the rules engine is the wrong version",
  WORKER_UNCONFIGURED: "the rules engine isn't set up",
  WORKER_MISSING: "the rules engine isn't installed",
  GAME_START_FAILED: "the game could not be set up",
  GAME_START_TIMEOUT: "the game took too long to start",
  DECK_UNAVAILABLE: "a deck was no longer available",
  SERVER_RESTARTED: "the server restarted",
  // The worker's own start errors.
  DECK_UNRESOLVED: "a deck's cards could not be found",
  BUILD_FAILED: "a deck could not be built",
  RESOLVE_FAILED: "the cards could not be checked",
  CARD_POOL_FAILED: "the rules engine's cards could not be loaded",
  LAB_DEAL_REFUSED: "the test deal was refused",
  MALFORMED_MESSAGE: "the rules engine couldn't read the server's message",
  UNKNOWN_TYPE: "the rules engine couldn't read the server's message",
  NO_GAME: "the rules engine had no game running",
  SEARCH_REFUSED: "the rules engine refused a search",
  GAME_RESULT_FAILED: "the game's result could not be read",
};

/**
 * How a game ended, in a few words: "Finished · RudeLeft won", "Didn't
 * start · couldn't reach the rules engine", "Stopped · the server
 * restarted", "Abandoned". [code] is the tooltip: the raw reason, when
 * there was one, and "Problem (CODE)" for a code with no words yet
 * (spec 0115, W3-004: the text then says "reason not known").
 */
export function outcomeText(match: AdminMatch): {
  text: string;
  tone: Tone;
  code: string | null;
} {
  const reason = (prefix: string) => {
    const raw = match.ending?.startsWith(prefix) ? match.ending.slice(prefix.length).trim() : null;
    const words = raw ? REASON_WORDS[raw] : undefined;
    return {
      words,
      code: raw ? (words ? raw : `Problem (${raw})`) : null,
      unknown: !!raw && !words,
    };
  };
  switch (match.status) {
    case "ENDED":
      return {
        text: match.ending ? `Finished · ${match.ending}` : "Finished",
        tone: "ok",
        code: null,
      };
    case "FAILED_STARTUP": {
      const { words, code, unknown } = reason("Did not start:");
      const text = words
        ? `Didn't start · ${words}`
        : unknown
          ? "Didn't start (reason not known)"
          : "Didn't start";
      return { text, tone: "warn", code };
    }
    case "FAILED_RUNTIME": {
      const { words, code, unknown } = reason("Stopped:");
      const text = words
        ? `Stopped · ${words}`
        : unknown
          ? "Stopped (reason not known)"
          : "Stopped by a fault";
      return { text, tone: "bad", code };
    }
    case "TERMINATED":
      return { text: "Abandoned", tone: "plain", code: null };
    case "RUNNING":
      return { text: "Being played", tone: "ok", code: null };
    case "LAUNCHING":
      return { text: "Starting", tone: "plain", code: null };
    default:
      // Spec 0115 (W3-003): never the raw status; it stays in the tooltip.
      return { text: "Unknown state", tone: "plain", code: match.status };
  }
}

/**
 * Spec 0139 (review #14) — a game's result for the Games list: who won, and a
 * concession ("Ash won · Cole conceded", "Draw"); the turn moves to the
 * Lasted column, so "on turn N" leaves the words. Every other state reads as
 * `outcomeText` says it.
 */
export function gameResult(match: AdminMatch): ReturnType<typeof outcomeText> {
  const said = outcomeText(match);
  if (match.status !== "ENDED" || !match.ending) return said;
  const text = match.ending.replace(/ on turn \d+/, "");
  return { ...said, text, tone: text.startsWith("Draw") ? "plain" : "ok" };
}

/** Spec 0139 (review #14) — "12 turns · 18 min", "1 turn · less than 1 minute", "1 hour 5 min"; "" when not known. */
export function lastedText(match: AdminMatch): string {
  const turns =
    typeof match.turns === "number" && match.turns > 0 ? counted(match.turns, "turn") : null;
  const ms = match.endedAt ? Date.parse(match.endedAt) - Date.parse(match.createdAt) : NaN;
  let time: string | null = null;
  if (!Number.isNaN(ms) && ms >= 0) {
    const minutes = Math.floor(ms / 60_000);
    // Spec 0262 (B-09) -- the game's time words (words.ts shortTime): "2 hours 5 min", "1 hour".
    const hours = shortTime(minutes - (minutes % 60));
    time =
      minutes < 1
        ? "less than 1 minute"
        : minutes < 60 || minutes % 60 === 0
          ? shortTime(minutes)
          : `${hours} ${minutes % 60} min`;
  }
  return [turns, time].filter(Boolean).join(" · ");
}

/** One person's sign-ins in the last day, newest first. */
interface SignInPerson {
  /** Spec 0154 — the email tried (where the username was). */
  email: string;
  /** Spec 0139 — the account's own name, when the name tried matched one. */
  displayName: string | null;
  known: boolean;
  signedIn: number;
  failed: number;
  throttled: number;
  last: string;
  addresses: string[];
  lines: SignInLine[];
}

/** Sign-ins grouped by the name tried (spec 0010): a person, not forty rows. */
export function signInsByPerson(events: SignInEvent[]): SignInPerson[] {
  const people = new Map<string, SignInPerson>();
  for (const event of events) {
    const key = event.email.toLowerCase();
    let person = people.get(key);
    if (!person) {
      person = {
        email: event.email,
        displayName: event.displayName ?? null,
        known: event.known,
        signedIn: 0,
        failed: 0,
        throttled: 0,
        last: event.at,
        addresses: [],
        lines: [],
      };
      people.set(key, person);
    }
    if (event.kind === "SIGNED_IN") person.signedIn += 1;
    else if (event.kind === "FAILED") person.failed += 1;
    else person.throttled += 1;
    if (Date.parse(event.at) > Date.parse(person.last)) person.last = event.at;
    if (event.address && !person.addresses.includes(event.address))
      person.addresses.push(event.address);
  }
  for (const person of people.values()) {
    person.lines = groupSignIns(
      events.filter((e) => e.email.toLowerCase() === person.email.toLowerCase()),
    );
  }
  // Names that never got in first (someone guessing), then the most recent.
  return [...people.values()].sort(
    (a, b) =>
      Number(b.signedIn === 0) - Number(a.signedIn === 0) ||
      Date.parse(b.last) - Date.parse(a.last),
  );
}

/**
 * P11-E7 — the five tiles' numbers from the server's overview (none yet: all
 * nought, as the page drew them before its lists arrived).
 */
export function overviewNumbers(counted: AdminOverview | undefined, online: number, away: number) {
  return {
    online,
    away,
    active: counted?.accounts ?? 0,
    disabled: counted?.disabled ?? 0,
    rooms: counted?.rooms ?? 0,
    playing: counted?.playing ?? 0,
    gamesToday: counted?.gamesToday ?? 0,
    didNotStart: counted?.didNotStart ?? 0,
    signedIn: counted?.signedInToday ?? 0,
    failed: counted?.failedToday ?? 0,
  };
}

// --- the Discord box (spec 0155 Amendment 1) ---------------------------------------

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

// --- the Email account tab (spec 0014 amendment 1) ---------------------------------

/** Everything but the password, which is only "saved" or not. */
export interface MailSettingsView {
  host: string;
  port: number;
  security: "starttls" | "ssl";
  username: string;
  from: string;
  passwordSaved: boolean;
  /** ADMIN (this tab), SERVER (the settings file on Unraid) or NONE. */
  source: "ADMIN" | "SERVER" | "NONE";
  updatedAt?: string | null;
}

/** A null password keeps the saved one; "" removes it. */
interface MailSettingsInput {
  host: string;
  port: number;
  security: "starttls" | "ssl";
  username: string;
  from: string;
  password: string | null;
}

export const fetchMailSettings = (fetchFn: typeof fetch = fetch) =>
  adminRead("/api/admin/email", (b) => b as unknown as MailSettingsView, fetchFn);

const asMail = (b: object) => b as MailSettingsView;

export const saveMailSettings = (input: MailSettingsInput, fetchFn: typeof fetch = fetch) =>
  adminAct("/api/admin/email", "PUT", input, asMail, fetchFn);

export const removeMailSettings = (fetchFn: typeof fetch = fetch) =>
  adminAct("/api/admin/email", "DELETE", undefined, asMail, fetchFn);

/** Sends a test email; says whether it went and, if not, why. */
export async function testMail(
  to: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ sent: boolean; detail: string }> {
  const answer = await adminAct(
    "/api/admin/email/test",
    "POST",
    { to },
    (b) => ({ sent: b["sent"] === true, detail: str(b["detail"]) ?? "That did not work." }),
    fetchFn,
  );
  return answer.ok ? answer.value : { sent: false, detail: answer.message };
}

// --- the Belt and the purge (spec 0048) -----------------------------------------

/** The Belt as it stands, for the Belt and records tab. */
export interface AdminBelt {
  holder: string | null;
  since: string | null;
  defences: number;
  defendBy: string | null;
}

/** What a purge deletes: shown before, returned after. */
export interface PurgeCounts {
  games: number;
  /** A player purge: their games against each opponent, by name. */
  against: Record<string, number>;
  decks: number;
  rooms: number;
  reports: number;
  signIns: number;
  accountsKept: number;
  /** Why it cannot be done now; null when it can. */
  refused: string | null;
}

export type PurgeScope =
  | { scope: "player"; userId: string }
  | { scope: "before"; before: string }
  | { scope: "everything" };

export const fetchAdminBelt = (fetchFn: typeof fetch = fetch) =>
  adminRead("/api/admin/belt", (b) => b as unknown as AdminBelt, fetchFn);

/** Reset the Belt: nobody holds it; the next game's winner takes it. */
export const resetBelt = (confirm: string, fetchFn: typeof fetch = fetch) =>
  adminAct(
    "/api/admin/belt/reset",
    "POST",
    { scope: "belt", confirm },
    (b) => b as unknown as AdminBelt,
    fetchFn,
  );

/** The server leaves out what is zero or empty: fill it in. */
const countsOf = (v: Partial<PurgeCounts>): PurgeCounts => ({
  games: v.games ?? 0,
  against: v.against ?? {},
  decks: v.decks ?? 0,
  rooms: v.rooms ?? 0,
  reports: v.reports ?? 0,
  signIns: v.signIns ?? 0,
  accountsKept: v.accountsKept ?? 0,
  refused: v.refused ?? null,
});

export const previewPurge = (scope: PurgeScope, fetchFn: typeof fetch = fetch) =>
  adminAct("/api/admin/purge/preview", "POST", scope, countsOf, fetchFn);

export const purge = (scope: PurgeScope, confirm: string, fetchFn: typeof fetch = fetch) =>
  adminAct("/api/admin/purge", "POST", { ...scope, confirm }, countsOf, fetchFn);

/** "Nov 1" from "2026-11-01" (spec 0232: the game's one date style, month first). */
export const dayText = (date: string) => gameDate(`${date}T12:00:00Z`, { utc: true });

/** Spec 0048 — what a purge will delete, in one sentence. */
export function purgeText(scope: PurgeScope, counts: PurgeCounts, who = "This player"): string {
  switch (scope.scope) {
    case "player": {
      if (counts.games === 0) return `${who} has no finished games to delete.`;
      const against = andList(
        Object.entries(counts.against).map(
          ([name, games], i) =>
            `${games} ${i === 0 ? (games === 1 ? "was" : "were") + " " : ""}against ${name}`,
        ),
      );
      return `Delete ${counted(counts.games, "game")} (${who} played them all${against ? `; ${against}` : ""}) and their recordings.`;
    }
    case "before":
      return counts.games === 0
        ? `No finished games ended before ${dayText(scope.before)}.`
        : `Delete ${counted(counts.games, "game")} that ended before ${dayText(scope.before)} and their recordings.`;
    default:
      return (
        `Delete ${counted(counts.games, "game")} and their recordings, ${counted(counts.decks, "deck")} and their ` +
        `pictures, ${counted(counts.rooms, "room")}, ${counted(counts.reports, "report")}, ` +
        `${counted(counts.signIns, "sign-in")}, and every chat message. ${counted(counts.accountsKept, "account")} ${counts.accountsKept === 1 ? "stays" : "stay"}.`
      );
  }
}
