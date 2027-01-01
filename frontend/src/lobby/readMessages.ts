// Reading what the server sent, on the socket or as an answer.
//
// Defensively, and without throwing. A frame that does not look the
// way this client expects is dropped, never half-applied: a page
// showing a member with no name is harder to diagnose than a page
// showing no member.

import { REACTIONS } from "./chatEmoji";
import { AVATAR_NAME } from "../ui/knownAvatars";
import { asFilled } from "../base/read";
import type {
  VoiceYou,
  VoiceInfo,
  VoicePerson,
  MatchOutcome,
  MatchSeatView,
  PresenceUser,
  Standing,
  GameResult,
  ChatLine,
  DirectoryRoom,
  DirectorySeat,
  RoomHold,
  RoomView,
  RoomMemberView,
  MatchView,
} from "./state";

/** A VOICE_YOU message's body; anything unknown reads as "not in voice". */
export function asVoiceYou(raw: unknown): VoiceYou | null {
  if (!raw || typeof raw !== "object") return null;
  const body = raw as Record<string, unknown>;
  const where = body["where"];
  return {
    linked: body["linked"] === true,
    where: where === "LOBBY" || where === "TABLE" || where === "OTHER" ? where : "NONE",
    roomId: asFilled(body["roomId"]),
  };
}

/** A VOICE message's body; links only to Discord, and only https. */
export function asVoice(raw: unknown): VoiceInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const body = raw as Record<string, unknown>;
  const discord = (value: unknown): string | null =>
    typeof value === "string" && /^https:\/\/(discord\.com|discord\.gg)\//.test(value)
      ? value
      : null;
  const people = (Array.isArray(body["people"]) ? body["people"] : [])
    .map((entry): VoicePerson | null => {
      const person = (entry ?? {}) as Record<string, unknown>;
      const id = asFilled(person["id"]);
      const name = asFilled(person["name"]);
      const face = asFilled(person["face"]);
      if (!id || !name || !face || !face.startsWith("/api/voice/faces/")) return null;
      return { id, name, face };
    })
    .filter((person): person is VoicePerson => person !== null);
  const tables: Record<string, string> = {};
  for (const entry of Array.isArray(body["tables"]) ? body["tables"] : []) {
    const table = (entry ?? {}) as Record<string, unknown>;
    const roomId = asFilled(table["roomId"]);
    const url = discord(table["url"]);
    if (roomId && url) tables[roomId] = url;
  }
  const lobbyUrl = discord(body["lobbyUrl"]);
  return {
    available: body["available"] === true && lobbyUrl !== null,
    lobbyUrl,
    inviteUrl: discord(body["inviteUrl"]),
    live: body["live"] === true,
    people,
    tables,
  };
}

/** `{ userId, displayName }`, or null when either is missing. */
export function asNamed(value: unknown): { userId: string; displayName: string } | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const userId = asFilled(v["userId"]);
  const displayName = asFilled(v["displayName"]);
  return userId && displayName ? { userId, displayName } : null;
}

/** A match message's result (MATCH, and MATCH_ENDED for spectators). */
export function asOutcome(message: Record<string, unknown>): MatchOutcome | null {
  const kind = asFilled(message["outcome"]);
  if (!kind) return null;
  const seat = message["winningSeat"];
  const turn = message["endedOnTurn"];
  return {
    kind,
    // Absent for a draw and for a failure. Absent is not seat zero.
    winningSeat: typeof seat === "number" ? seat : null,
    endedOnTurn: typeof turn === "number" ? turn : 0,
    reason: asFilled(message["reason"]),
    concededSeat: typeof message["concededSeat"] === "number" ? message["concededSeat"] : null,
    lossReason: typeof message["lossReason"] === "string" ? message["lossReason"] : null,
    ...(typeof message["losingSeat"] === "number" ? { losingSeat: message["losingSeat"] } : {}),
  };
}

export function asMatchSeats(value: unknown): MatchSeatView[] {
  if (!Array.isArray(value)) return [];
  const seats: MatchSeatView[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const row = entry as Record<string, unknown>;
    const userId = asFilled(row["userId"]);
    const seatNumber = row["seatNumber"];
    if (!userId || typeof seatNumber !== "number") continue;
    seats.push({ userId, seatNumber, deckName: asFilled(row["deckName"]) });
  }
  return seats;
}

export function asPresenceUser(value: unknown): PresenceUser | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const userId = asFilled(v["userId"]);
  const displayName = asFilled(v["displayName"]);
  if (!userId || !displayName) return null;
  const avatar = asFilled(v["avatar"]);
  const awaySince = asTime(v["awaySince"]);
  const lastSeenAt = asTime(v["lastSeenAt"]);
  return {
    userId,
    displayName,
    // Only a name of the owner's set; anything else is the default picture.
    ...(avatar && AVATAR_NAME.test(avatar) ? { avatar } : {}),
    ...(awaySince ? { awaySince } : {}),
    ...(lastSeenAt ? { lastSeenAt } : {}),
  };
}

/** A moment the server named, or null when it is not one. */
export function asTime(value: unknown): string | null {
  const text = asFilled(value);
  return text && !Number.isNaN(Date.parse(text)) ? text : null;
}

export function asStanding(value: unknown): Standing | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const userId = asFilled(row["userId"]);
  const wins = row["wins"];
  const games = row["games"];
  if (!userId || typeof wins !== "number" || typeof games !== "number") return null;
  return { userId, wins, games };
}

export function asGameResult(value: unknown): GameResult | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const winner = asFilled(row["winner"]);
  const losers = (Array.isArray(row["losers"]) ? row["losers"] : [])
    .map(asFilled)
    .filter((id): id is string => !!id);
  if (!winner || losers.length === 0) return null;
  const turn = row["turn"];
  return {
    winner,
    losers,
    turn: typeof turn === "number" ? turn : null,
    draw: row["draw"] === true,
    conceded: row["conceded"] === true,
  };
}

export function asPresenceList(value: unknown): PresenceUser[] {
  if (!Array.isArray(value)) return [];
  return sortPresence(value.map(asPresenceUser).filter((u): u is PresenceUser => u !== null));
}

export function sortPresence(users: PresenceUser[]): PresenceUser[] {
  return [...users].sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export function asChatLine(message: Record<string, unknown>): ChatLine | null {
  const from = asPresenceUser(message["from"]);
  const text = asFilled(message["text"]);
  const id = asFilled(message["messageId"]);
  // A deleted line has no words, only its place.
  const deleted = message["deleted"] === true;
  if (!from || !id || (!text && !deleted)) return null;
  const line: ChatLine = {
    id,
    fromUserId: from.userId,
    displayName: from.displayName,
    text: deleted ? "" : (text ?? ""),
    sentAt: asFilled(message["sentAt"]) ?? "",
  };
  const editedAt = asFilled(message["editedAt"]);
  if (editedAt && !deleted) line.editedAt = editedAt;
  if (deleted) line.deleted = true;
  const reactions = asReactions(message["reactions"]);
  if (reactions && !deleted) line.reactions = reactions;
  return line;
}

/** A kept line's reactions: the six only, to user ids. */
function asReactions(value: unknown): Record<string, string[]> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const reactions: Record<string, string[]> = {};
  for (const [emoji, who] of Object.entries(value as Record<string, unknown>)) {
    if (!REACTIONS.includes(emoji) || !Array.isArray(who)) continue;
    const ids = who.filter((id): id is string => typeof id === "string");
    if (ids.length > 0) reactions[emoji] = ids;
  }
  return Object.keys(reactions).length > 0 ? reactions : null;
}

export function asDirectory(value: unknown): DirectoryRoom[] {
  if (!Array.isArray(value)) return [];
  const rooms: DirectoryRoom[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const v = entry as Record<string, unknown>;
    const roomId = asFilled(v["roomId"]);
    const hostUserId = asFilled(v["hostUserId"]);
    if (!roomId || !hostUserId) continue;
    const seats: DirectorySeat[] = [];
    for (const seat of Array.isArray(v["seats"]) ? (v["seats"] as unknown[]) : []) {
      if (typeof seat !== "object" || seat === null) continue;
      const s = seat as Record<string, unknown>;
      const userId = asFilled(s["userId"]);
      const displayName = asFilled(s["displayName"]);
      if (!userId || !displayName) continue;
      seats.push({
        seatNumber: typeof s["seatNumber"] === "number" ? s["seatNumber"] : 0,
        userId,
        displayName,
        ready: s["ready"] === true,
        isHost: s["isHost"] === true,
      });
    }
    rooms.push({
      roomId,
      name: asFilled(v["name"]) ?? "A room",
      hostUserId,
      status: asFilled(v["status"]) ?? "OPEN",
      desiredPlayerCount: typeof v["desiredPlayerCount"] === "number" ? v["desiredPlayerCount"] : 2,
      presetId: asFilled(v["presetId"]) ?? "",
      seats: seats.sort((a, b) => a.seatNumber - b.seatNumber),
      clearsAt: asFilled(v["clearsAt"]),
      warnsAt: asFilled(v["warnsAt"]),
      held: Array.isArray(v["held"])
        ? (v["held"] as unknown[]).map(asHold).filter((hold) => hold !== null)
        : [],
      spectatable: v["spectatable"] === true,
      updateClosesAt: asFilled(v["updateClosesAt"]),
    });
  }
  return rooms;
}

function asHold(value: unknown): RoomHold | null {
  const named = asNamed(value);
  if (!named) return null;
  return { ...named, asked: (value as Record<string, unknown>)["asked"] === true };
}

export function asRoom(value: unknown): RoomView | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const roomId = asFilled(v["roomId"]);
  const hostUserId = asFilled(v["hostUserId"]);
  if (!roomId || !hostUserId) return null;
  const members = Array.isArray(v["members"])
    ? (v["members"] as unknown[]).map(asMember).filter((m): m is RoomMemberView => m !== null)
    : [];
  return {
    roomId,
    name: asFilled(v["name"]) ?? "Your room",
    hostUserId,
    presetId: asFilled(v["presetId"]) ?? "",
    desiredPlayerCount: typeof v["desiredPlayerCount"] === "number" ? v["desiredPlayerCount"] : 0,
    status: asFilled(v["status"]) ?? "OPEN",
    revision: typeof v["revision"] === "number" ? v["revision"] : 0,
    everyoneReady: v["everyoneReady"] === true,
    members: members.sort((a, b) => a.seatNumber - b.seatNumber),
  };
}

function asMember(value: unknown): RoomMemberView | null {
  const user = asPresenceUser(value);
  if (!user) return null;
  const v = value as Record<string, unknown>;
  return {
    ...user,
    seatNumber: typeof v["seatNumber"] === "number" ? v["seatNumber"] : 0,
    ready: v["ready"] === true,
    isHost: v["isHost"] === true,
    deckSelected: v["deckSelected"] === true,
    selectedDeckId: asFilled(v["selectedDeckId"]),
    selectedDeckName: asFilled(v["selectedDeckName"]),
    computer: v["computer"] === "EASY" || v["computer"] === "HARD" ? v["computer"] : null,
    computerAvoids: Array.isArray(v["computerAvoids"])
      ? (v["computerAvoids"] as unknown[]).filter((n) => typeof n === "string")
      : [],
    // Said by the room data: a name of the set, or the default face.
    ...("avatar" in v ? { avatar: user.avatar ?? null } : {}),
  };
}

export function asMatch(value: unknown): MatchView | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const matchId = asFilled(row["matchId"]);
  const status = asFilled(row["status"]);
  if (!matchId || !status) return null;
  return {
    matchId,
    status,
    failureCode: asFilled(row["failureCode"]),
    participants: asMatchSeats(row["participants"]),
    outcome: asOutcome(row),
  };
}
