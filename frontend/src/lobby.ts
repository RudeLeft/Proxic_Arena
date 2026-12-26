// The lobby, as DATA — PHASE_05 §5.66–§5.70, AMENDMENTS 1–4.
//
// UI-free on purpose, like status.ts and decks.ts. Everything that
// could be WRONG about a lobby lives here — which message changes
// what, what a client is allowed to believe, when a stale view must
// be dropped — and none of it should need a browser to test.
//
// One rule runs through the whole file and is worth stating before
// any of the types: THE SERVER IS THE ROOM. This module never
// computes a room, never edits one locally and never predicts what
// a click will do (§5.73). It sends a request, and it renders the
// ROOM message that comes back. Optimistic local updates are how a
// lobby ends up showing two different truths to two players.

import { NETWORK_FAILURE, apiFetch } from "./auth";
import { primedFetch } from "./early";
import { REACTIONS } from "./chatEmoji";
import { onPageBack, pageIsLeaving } from "./pageLife";
import { otherProtocol } from "./protocol";
import { serverIsNewer } from "./updateReload";
import { minutesLeft } from "./dates";
import { countWords } from "./words";

/** A game's chat in the page (and, spec 0158, the most of it a page is sent again). */
const MAX_CHAT_LINES = 200;
/** Spec 0158 — the lobby keeps its last 100 messages: the server, and the page alike. */
export const LOBBY_CHAT_LINES = 100;
export const MAX_CHAT_LENGTH = 500;

export interface PresenceUser {
  userId: string;
  displayName: string;
  /** Spec 0006 — "avatar-07", or absent for the default picture. */
  avatar?: string | null;
  /** Spec 0009 — since when they have been away; absent while active. */
  awaySince?: string;
  /** Spec 0009 — their last activity, for "last seen" while offline. */
  lastSeenAt?: string;
}

export interface ChatLine {
  /** The envelope's messageId: already unique, already server-made. */
  id: string;
  fromUserId: string;
  displayName: string;
  text: string;
  sentAt: string;
  /**
   * Spec 0007 — reactions: emoji to the user ids who put it there.
   * Kept with the line (spec 0158); absent until somebody reacts.
   */
  reactions?: Record<string, string[]>;
  /** Spec 0158 — when its author last changed the words; absent if never. */
  editedAt?: string;
  /** Spec 0158 — deleted: "Message deleted" under the name; [text] is empty. */
  deleted?: boolean;
  /**
   * Spec 0158 — came with the kept history when the page connected, from
   * before this page was here: never "new", never counted unread.
   */
  old?: boolean;
}

interface RoomMemberView {
  userId: string;
  displayName: string;
  seatNumber: number;
  ready: boolean;
  isHost: boolean;
  /**
   * §5.46 — what the table knows: that this seat has chosen.
   *
   * The two below are present only on YOUR OWN seat (§5.47). An
   * opponent's deck name is not the lobby's to show, and the
   * server does not send it.
   */
  deckSelected: boolean;
  selectedDeckId: string | null;
  selectedDeckName: string | null;
  /**
   * P11-E5 -- the seat's avatar, as the room data says it: a name, or null
   * for the default face (also a disabled account's); absent when the
   * server did not say (lobbyView.ts `avatarOf` then asks elsewhere).
   */
  avatar?: string | null;
}

export interface RoomView {
  roomId: string;
  /** PHASE_07 Amendment 9 — the host's name for it, or "<host>'s room". */
  name: string;
  hostUserId: string;
  presetId: string;
  desiredPlayerCount: number;
  status: string;
  revision: number;
  everyoneReady: boolean;
  members: RoomMemberView[];
}

export interface Invitation {
  roomId: string;
  /** PHASE_07 Amendment 9 — which room, by the name the list shows. */
  roomName: string;
  from: PresenceUser;
}

/** One seat on the room list — PHASE_07 §7.64: who and ready, never a deck. */
export interface DirectorySeat {
  seatNumber: number;
  userId: string;
  displayName: string;
  ready: boolean;
  isHost: boolean;
}

/** One room on the list everybody sees — PHASE_07 §7.64. */
export interface DirectoryRoom {
  roomId: string;
  name: string;
  hostUserId: string;
  /** OPEN, READY_FOR_MATCH (starting) or IN_MATCH. */
  status: string;
  desiredPlayerCount: number;
  seats: DirectorySeat[];
  /** When it closes if nothing happens (spec 0054); null during a match. */
  clearsAt: string | null;
  /** Spec 0054 — from when its members are warned "This room closes in 5 minutes". */
  warnsAt?: string | null;
  /** Spec 0016 R2 — who the open seat is held for; null when nobody. */
  held: RoomHold | null;
  /**
   * Spec 0067 — its game can be spectated now (running, past the opening
   * hands). An IN_MATCH room without it is still starting ("Starting...").
   */
  spectatable?: boolean;
  /**
   * Spec 0146 — an update is coming: when this room (with no game) closes
   * for it. Null or absent otherwise.
   */
  updateClosesAt?: string | null;
}

/** Spec 0016 R2 — an open seat held for somebody: invited, or asking to join. */
interface RoomHold {
  userId: string;
  displayName: string;
  /** They asked to join (the host answers); false when the host invited them. */
  asked: boolean;
}

/** Spec 0016 R3 — your request to join somebody's room, waiting on the host. */
interface JoinAsk {
  roomId: string;
  roomName: string;
  host: { userId: string; displayName: string };
}

/** Spec 0016 R3 — somebody asks to join your room; you answer. */
interface JoinAsked {
  roomId: string;
  from: { userId: string; displayName: string };
}

/** The invitation this host has out — PHASE_07 Amendment 11. */
interface OutgoingInvitation {
  roomId: string;
  to: PresenceUser;
}

/**
 * Why an invitation to YOU stopped, when that needs saying: the host
 * withdrew it, the room closed or filled, the host went away, or you
 * accepted a moment too late. Your own accept or decline needs no
 * telling and does not set this.
 */
interface InvitationGone {
  fromDisplayName: string | null;
  reason: string;
}

/** §5.100 — about YOUR deck. Never about anybody else's. */
interface SetupProblem {
  roomId: string;
  errorCode: string;
  detail: string;
}

export interface Notice {
  kind: "error" | "info";
  errorCode: string;
  detail: string;
  /**
   * Why the room came back: a match ended or failed. Such a notice
   * survives the ROOM message that follows it -- that room is the
   * consequence it explains, not news that makes it stale.
   */
  aboutMatch?: true;
}

/**
 * The match this socket says you are in — PHASE_06 §6.17.
 *
 * Carried on the lobby state rather than fetched, because the
 * status changes behind a JVM spawn: LAUNCHING is the answer to the
 * launch request, and RUNNING arrives some seconds later with
 * nobody asking. A page that only learned this from HTTP would need
 * a refresh to find out the game had started, which is the exact
 * class of bug this sweep is clearing.
 */
interface MatchSeatView {
  userId: string;
  seatNumber: number;
  /** §5.47 again: your own deck by name, nobody else's. */
  deckName: string | null;
}

/**
 * How a game finished — PHASE_06 §6.149.
 *
 * FORGE's result, by SEAT. The page turns a seat into a name
 * using the participant list it already holds; the server never
 * sends "Pat won", because a display name is not an identity and
 * two players may share one.
 */
export interface MatchOutcome {
  kind: string;
  winningSeat: number | null;
  endedOnTurn: number;
  /**
   * P6-AP — why the winner won, in Forge's words ("has won due to
   * effect of 'Laboratory Maniac'"). Shown, never composed.
   */
  reason: string | null;
  /** PHASE_07 §7.55 — the seat that conceded, as Forge recorded it; null when nobody did. */
  concededSeat: number | null;
  /** Spec 0045 — why the loser lost, Forge's reason by name ("Milled"); null when not known. */
  lossReason?: string | null;
}

export interface MatchView {
  matchId: string;
  status: string;
  failureCode: string | null;
  participants: MatchSeatView[];
  outcome: MatchOutcome | null;
}

/**
 * The live connection. "reconnecting" is a dropped connection being
 * retried on its own (a server update, a Wi-Fi blip); "ended" is a
 * session that is over, which no retry can fix -- sign in again.
 */
export type ConnectionState = "connecting" | "open" | "reconnecting" | "ended";

/** A room this page has left, and how it stood then (late news about it is ignored). */
interface LeftRoom {
  roomId: string;
  revision: number;
}

/** Spec 0011 — one player's place in the Hall of Champions. */
export interface Standing {
  userId: string;
  wins: number;
  /** Finished games: a result from the rules engine, win, loss or draw. */
  games: number;
}

/** Spec 0011 — the top three by wins (in order) and dead last, if anybody qualifies. */
export interface Standings {
  podium: Standing[];
  last: Standing | null;
  /** Spec 0019 F1 — who holds the Champion's Belt; null when nobody. */
  belt: string | null;
  /** Spec 0048 — when the holder must finish a game by; null when nobody holds it. */
  beltDefendBy?: string | null;
  /** Spec 0133 — how many times the holder has defended the Belt (0 with no holder). */
  beltDefences?: number;
  /** Spec 0133 — the last finished games, newest first (at most three). */
  results?: GameResult[];
}

/**
 * Spec 0133 — one finished game for "Around the Arena": a win (with the
 * loser, and whether they conceded) or a draw (the two players). Results are
 * public; names and faces come from PLAYERS.
 */
export interface GameResult {
  winner: string;
  loser: string;
  turn: number | null;
  draw: boolean;
  conceded: boolean;
}

/** Spec 0155 — somebody in the Lobby voice channel: their Discord name and this server's copy of their picture. */
export interface VoicePerson {
  id: string;
  name: string;
  face: string;
}

/**
 * Spec 0155 — Discord voice: the Voice Chat box and every Join voice button.
 * Null, or [available] false, when Discord is not set up or is down: then
 * neither shows.
 */
export interface VoiceInfo {
  available: boolean;
  lobbyUrl: string | null;
  /** The link into the owner's Discord server, for a first visit; null when not set. */
  inviteUrl: string | null;
  /** The live list is up; false shows "Voice list unavailable" (the button still works). */
  live: boolean;
  people: VoicePerson[];
  /** Each open room's own channel. */
  tables: Record<string, string>;
}

/**
 * Spec 0156 — where YOU are in the owner's Discord voice, told to you alone
 * once your Discord is linked: Lobby, a table's channel (the open room's id),
 * another channel, or none. Your own room's Join voice reads it before the
 * click: in Lobby or a table, the bot moves you; otherwise Discord opens.
 */
export interface VoiceYou {
  linked: boolean;
  where: "LOBBY" | "TABLE" | "OTHER" | "NONE";
  roomId: string | null;
}

export interface LobbyState {
  connection: ConnectionState;
  presence: PresenceUser[];
  chat: ChatLine[];
  /** Spec 0013 — the game's own chat, apart from the lobby's; emptied on leaving the game. */
  gameChat: ChatLine[];
  /**
   * Spec 0158 — you may delete anybody's line (an administrator). What to
   * draw only: the server checks again on every delete.
   */
  chatModerator: boolean;
  room: RoomView | null;
  /** At most one: a player holds one invitation at a time (Amendment 11). */
  invitation: Invitation | null;
  /** PHASE_07 §7.64 — every open room, for everybody. */
  rooms: DirectoryRoom[];
  /** PHASE_07 Amendment 11 — every active account, online or not. */
  players: PresenceUser[];
  /** The one invitation this player has out, as host. */
  outgoing: OutgoingInvitation | null;
  /**
   * Who last declined this host's invitation. It stays on their row
   * until the host invites somebody, rather than flashing past.
   */
  declinedBy: string | null;
  /**
   * Invitations to you that ended without your say, oldest first. Spec
   * 0050 — queued, never replaced; the page takes them off as it shows them.
   */
  invitationGone: InvitationGone[];
  /** Spec 0016 R3 — your request to join a room, until the host answers. */
  asking: JoinAsk | null;
  /** Spec 0016 R3 — a request to join your room, until you answer. */
  askedBy: JoinAsked | null;
  /**
   * Spec 0016 — news: "Pat declined your invitation", "RudeLeft declined
   * your request to join". Spec 0050 — queued oldest first, never replaced;
   * the page takes each off as it shows it as a card.
   */
  news: string[];
  setupProblem: SetupProblem | null;
  /**
   * Owner report 2026-10-21: a ROOM message sent just before you left
   * could arrive just after, and put the room you had left back on
   * screen -- one you could no longer leave. Remembered so it cannot.
   */
  left: LeftRoom | null;
  notice: Notice | null;
  /** Null until a match exists, and null again once one cannot. */
  match: MatchView | null;
  /** Spec 0011 — null until the server has sent them. */
  standings: Standings | null;
  /** Spec 0019 — the room whose decks are being checked for a Start, if any. */
  checking: string | null;
  /**
   * Spec 0041 Amendment 3 — the name an administrator just gave you, until
   * the page has put it into your own account; null otherwise.
   */
  renamedTo: string | null;
  /**
   * Spec 0056 — the owner has switched on "Update waiting": no new game
   * starts (the room says why) and a game being played shows a notice.
   */
  updateWaiting: boolean;
  /** Spec 0155 — Discord voice; null until the server says (and when Discord is not set up). */
  voice: VoiceInfo | null;
  /** Spec 0156 — where you are in Discord voice; null until told (not linked). */
  voiceYou: VoiceYou | null;
}

export const EMPTY_LOBBY: LobbyState = {
  connection: "connecting",
  presence: [],
  chat: [],
  gameChat: [],
  chatModerator: false,
  room: null,
  invitation: null,
  rooms: [],
  players: [],
  outgoing: null,
  declinedBy: null,
  invitationGone: [],
  asking: null,
  askedBy: null,
  news: [],
  setupProblem: null,
  left: null,
  notice: null,
  match: null,
  standings: null,
  checking: null,
  renamedTo: null,
  updateWaiting: false,
  voice: null,
  voiceYou: null,
};

/**
 * Spec 0056 — why a room cannot start a game while an update waits; spec
 * 0146 — and why no room can open. The owner's words ("An update is coming
 * — new games start again in a few minutes."), the dash made a full stop
 * (docs/architecture/PLAYER_WORDS.md); the server refuses with the same.
 */
export const UPDATE_WAITING_ROOM = "An update is coming. New games start again in a few minutes.";

/** Spec 0240 — "in 5 minutes", "in one minute", "now": a room's closing time, in its sentences. */
export function closesIn(at: string, now: number): string {
  const left = minutesLeft(at, now);
  return left === 0 ? "now" : `in ${countWords(left, "minute")}`;
}

/**
 * Spec 0146 — what a room with no game says once the update hold has given
 * it a closing time: the minutes left, as the idle warning counts them.
 */
export function updateClosesText(closesAt: string | null | undefined, now: number): string | null {
  if (!closesAt) return null;
  return `This room closes ${closesIn(closesAt, now)} for the update.`;
}

/** Spec 0056 — what a room waiting in the lobby says while an update waits; null otherwise. */
export function updateReason(state: LobbyState, room: RoomView): string | null {
  return state.updateWaiting && room.status !== "IN_MATCH" ? UPDATE_WAITING_ROOM : null;
}

/** Spec 0128 -- the codes of a game "End the game" ended before its first turn, per side. */
export const AWAY_BEFORE_START = "AWAY_BEFORE_START";
export const ENDED_WHILE_AWAY = "ENDED_WHILE_AWAY";

/**
 * The words for a TERMINATED game: abandoned (§6.17), or (spec 0128, owner
 * 2026-11-29, Option B) ended with no winner before the first turn because
 * the other player was away (the player left waiting), or while this player
 * was away (the away player). By the code, never by words (PROTO-006).
 */
function terminatedWords(
  state: LobbyState,
  failureCode: string | null,
  participants: MatchSeatView[],
  awaySeat: unknown,
): string {
  if (failureCode === ENDED_WHILE_AWAY)
    return "The game was ended while you were away. It hadn't started, so nobody won, and the room is open again.";
  if (failureCode === AWAY_BEFORE_START) {
    const away = participants.find((seat) => seat.seatNumber === awaySeat)?.userId;
    const name = state.players.find((p) => p.userId === away)?.displayName ?? "The other player";
    return `The game ended with no winner. ${name} left before it started, and the room is open again.`;
  }
  return "The game was abandoned. Nobody won it, and the room is open again.";
}

/** Spec 0156 — a VOICE_YOU message's body; anything unknown reads as "not in voice". */
function asVoiceYou(raw: unknown): VoiceYou | null {
  if (!raw || typeof raw !== "object") return null;
  const body = raw as Record<string, unknown>;
  const where = body["where"];
  return {
    linked: body["linked"] === true,
    where: where === "LOBBY" || where === "TABLE" || where === "OTHER" ? where : "NONE",
    roomId: asString(body["roomId"]),
  };
}

/** Spec 0155 — a VOICE message's body; links only to Discord, and only https. */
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
      const id = asString(person["id"]);
      const name = asString(person["name"]);
      const face = asString(person["face"]);
      if (!id || !name || !face || !face.startsWith("/api/voice/faces/")) return null;
      return { id, name, face };
    })
    .filter((person): person is VoicePerson => person !== null);
  const tables: Record<string, string> = {};
  for (const entry of Array.isArray(body["tables"]) ? body["tables"] : []) {
    const table = (entry ?? {}) as Record<string, unknown>;
    const roomId = asString(table["roomId"]);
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

/**
 * Apply one server message.
 *
 * Pure, and exhaustive by design: an UNKNOWN type returns the state
 * unchanged rather than throwing. A newer server that invents a
 * message must not blank an older client's page — the same reason
 * the HTTP clients ignore unknown fields.
 */
export function reduceLobby(state: LobbyState, message: Record<string, unknown>): LobbyState {
  const type = typeof message["type"] === "string" ? message["type"] : "";

  switch (type) {
    case "PRESENCE":
      return { ...state, presence: asPresenceList(message["users"]) };

    case "PRESENCE_JOINED": {
      const user = asPresenceUser(message);
      if (!user) return state;
      // Replace rather than append: the server sends this only on a
      // user's FIRST connection (§5.6), but a reconnect race can
      // still deliver two, and a duplicated name in a list people
      // click on is worse than a missed animation.
      const without = state.presence.filter((p) => p.userId !== user.userId);
      return { ...state, presence: sortPresence([...without, user]) };
    }

    case "PRESENCE_LEFT": {
      const userId = asString(message["userId"]);
      if (!userId) return state;
      // Spec 0009 — "last seen" starts from the moment they left.
      const lastSeenAt = asTime(message["lastSeenAt"]);
      const players = lastSeenAt
        ? state.players.map((p) => (p.userId === userId ? { ...p, lastSeenAt } : p))
        : state.players;
      return { ...state, players, presence: state.presence.filter((p) => p.userId !== userId) };
    }

    // Spec 0009 — a player went idle, or came back.
    case "PRESENCE_AWAY": {
      const userId = asString(message["userId"]);
      if (!userId) return state;
      const awaySince = asTime(message["awaySince"]);
      const presence = state.presence.map((p) => {
        if (p.userId !== userId) return p;
        const next = { ...p };
        if (awaySince) next.awaySince = awaySince;
        else delete next.awaySince;
        return next;
      });
      return { ...state, presence };
    }

    case "CHAT": {
      const line = asChatLine(message);
      if (!line) return state;
      // Bounded in the page too: not a list that grows forever in a tab
      // somebody leaves open all week. Spec 0158: the lobby's 100, as kept.
      // Spec 0013 — a game line goes to the game's chat, never the lobby's.
      if (message["scope"] === "game") {
        return { ...state, gameChat: [...state.gameChat, line].slice(-MAX_CHAT_LINES) };
      }
      const chat = [...state.chat, line].slice(-LOBBY_CHAT_LINES);
      return { ...state, chat };
    }

    case "REACTION":
      return react(state, message);

    // Spec 0158 — the kept chat, on connect; an edit; a delete.
    case "CHAT_HISTORY":
      return chatHistory(state, message);

    case "CHAT_EDITED":
    case "CHAT_DELETED":
      return chatChanged(state, message);

    case "ROOM": {
      const room = asRoom(message["room"]);
      if (!room) return state;
      // A stale ROOM must not overwrite a newer one. Frames arrive
      // in order on one socket, but a refresh fetches over HTTP at
      // the same time, and those two can land either way round.
      if (state.room && state.room.roomId === room.roomId && room.revision < state.room.revision) {
        return state;
      }
      // News about a room you have since left, from before you left.
      if (state.left && state.left.roomId === room.roomId && room.revision <= state.left.revision) {
        return state;
      }
      // The notice goes too. Every notice here is about something
      // that was ABOUT to change the room — "Invited Pat", a
      // refusal — so once the room itself arrives, the notice is
      // describing the past. Seen on screen: "Invited Pat." sat
      // above a room Pat had already joined.
      // Except why a match ended or failed: the room arrives BECAUSE
      // of it, right after, and wiping it left both players looking
      // at their room with no word of what happened to the game.
      return {
        ...state,
        room,
        invitation: null,
        // Spec 0016 — seated: whatever you asked for is settled.
        asking: null,
        // Spec 0019 — a room that moved on (prepared, reopened) is not checking.
        checking: null,
        notice: state.notice?.aboutMatch ? state.notice : null,
      };
    }

    case "ROOM_CLOSED":
    case "ROOM_REMOVED": {
      const roomId = asString(message["roomId"]);
      // Only if it is the room we are actually in. A message about
      // some other room is not a reason to empty this page.
      if (!roomId || state.room?.roomId !== roomId) return state;
      return {
        ...state,
        room: null,
        left: { roomId, revision: state.room.revision },
        setupProblem: null,
        match: null,
        notice: {
          kind: "info",
          errorCode: type,
          detail: closedBecause(asString(message["reason"])),
        },
      };
    }

    case "INVITED": {
      const roomId = asString(message["roomId"]);
      const from = asPresenceUser(message["from"]);
      if (!roomId || !from) return state;
      // Ignored while you are already in a room: §5.5 means you
      // would have to leave to accept, and a dialog you cannot say
      // yes to is a dialog that should not appear.
      if (state.room) return state;
      const roomName = asString(message["roomName"]) ?? `${from.displayName}'s room`;
      return { ...state, invitation: { roomId, roomName, from } };
    }

    case "INVITATION_SENT": {
      // Amendment 11 — the Players list shows it on the row ("Invited"),
      // so there is no notice; and a new invitation clears the last
      // decline, which is what that note was waiting for.
      const to = asPresenceUser(message["to"]);
      const roomId = asString(message["roomId"]);
      if (!to || !roomId) return state;
      return { ...state, outgoing: { roomId, to }, declinedBy: null };
    }

    case "JOIN_ASKED": {
      const roomId = asString(message["roomId"]);
      const from = asNamed(message["from"]);
      if (!roomId || !from) return state;
      return { ...state, askedBy: { roomId, from } };
    }

    case "JOIN_ASK_SENT": {
      const roomId = asString(message["roomId"]);
      const host = asNamed(message["host"]);
      if (!roomId || !host) return state;
      const roomName = asString(message["roomName"]) ?? `${host.displayName}'s room`;
      return { ...state, asking: { roomId, roomName, host } };
    }

    case "INVITATION_ENDED": {
      const reason = asString(message["reason"]);
      const direction = asString(message["direction"]);
      const other = message["other"] as Record<string, unknown> | undefined;
      if (!reason || !direction) return state;
      const otherName = asString(other?.["displayName"]);
      // Spec 0016 R3 — a request to join, from either side.
      if (message["asked"] === true) {
        if (direction === "FROM_YOU") {
          const ended = requestEnded(reason, otherName);
          return { ...state, asking: null, news: ended ? [...state.news, ended] : state.news };
        }
        return { ...state, askedBy: null };
      }
      if (direction === "FROM_YOU") {
        return {
          ...state,
          outgoing: null,
          declinedBy: reason === "DECLINED" ? asString(other?.["userId"]) : state.declinedBy,
          // Spec 0016 (16) — the host hears a decline, not just a note on the row.
          news:
            reason === "DECLINED"
              ? [...state.news, `${otherName ?? "They"} declined your invitation`]
              : state.news,
        };
      }
      // TO_YOU. Your own accept or decline needs no telling.
      const quiet = reason === "ACCEPTED" || reason === "DECLINED";
      return {
        ...state,
        invitation: null,
        invitationGone: quiet
          ? state.invitationGone
          : [
              ...state.invitationGone,
              { fromDisplayName: asString(other?.["displayName"]), reason },
            ],
      };
    }

    case "ROOMS":
      return { ...state, rooms: asDirectory(message["rooms"]) };

    case "PLAYERS":
      return { ...state, players: asPresenceList(message["players"]) };

    case "STANDINGS":
      return {
        ...state,
        standings: {
          podium: (Array.isArray(message["podium"]) ? message["podium"] : [])
            .map(asStanding)
            .filter((s): s is Standing => s !== null)
            .slice(0, 3),
          last: asStanding(message["last"]),
          belt: asString(message["belt"]),
          beltDefendBy: asString(message["beltDefendBy"]),
          beltDefences: typeof message["beltDefences"] === "number" ? message["beltDefences"] : 0,
          results: (Array.isArray(message["results"]) ? message["results"] : [])
            .map(asGameResult)
            .filter((r): r is GameResult => r !== null)
            .slice(0, 3),
        },
      };

    case "ROOM_CHECKING": {
      // Spec 0019 — the host's Start is checking both decks; both players see it.
      const roomId = asString(message["roomId"]);
      if (!roomId || state.room?.roomId !== roomId) return state;
      return { ...state, checking: message["checking"] === true ? roomId : null };
    }

    case "SETUP_PROBLEM": {
      const roomId = asString(message["roomId"]);
      const errorCode = asString(message["errorCode"]);
      const detail = asString(message["detail"]);
      if (!roomId || !errorCode || !detail) return state;
      return { ...state, setupProblem: { roomId, errorCode, detail } };
    }

    case "MATCH": {
      const matchId = asString(message["matchId"]);
      const status = asString(message["status"]);
      if (!matchId || !status) return state;
      const participants = asMatchSeats(message["participants"]);
      const failureCode = asString(message["failureCode"]);

      if (status === "ENDED" || status === "FAILED_RUNTIME") {
        // §6.151 — the game is over. The match STAYS on screen,
        // because the result is the thing the players most want
        // to see and a panel that vanished at the final turn
        // would be the worst possible moment to disappear. The
        // room comes back on its own ROOM message.
        return {
          ...state,
          match: {
            matchId,
            status,
            failureCode,
            participants,
            outcome: asOutcome(message),
          },
          notice: null,
        };
      }

      if (status === "TERMINATED") {
        // §6.17 — somebody ended it on purpose. Not a failure
        // and not a result: nobody won, and the wording has to
        // say that rather than implying something went wrong.
        // Spec 0128 -- or "End the game" ended it before the first turn:
        // the same ending, told from this player's side of it. That one may
        // come late (on the next connect of a page that was closed): it
        // never takes away a different game this page is in.
        const late =
          failureCode !== null && state.match !== null && state.match.matchId !== matchId;
        return {
          ...state,
          match: late ? state.match : null,
          // Spec 0239 (G20) -- the game's chat goes with it, as on leaving it.
          gameChat: late ? state.gameChat : [],
          notice: {
            kind: "info",
            errorCode: failureCode ?? status,
            detail: terminatedWords(state, failureCode, participants, message["awaySeat"]),
            aboutMatch: true,
          },
        };
      }

      if (status === "FAILED_STARTUP") {
        // No match to be in. The room comes back on its own ROOM
        // message; all this has to do is stop claiming a game is
        // starting and say why it is not.
        return {
          ...state,
          match: null,
          gameChat: [],
          notice: {
            kind: "error",
            errorCode: failureCode ?? status,
            detail: matchFailed(failureCode),
            aboutMatch: true,
          },
        };
      }
      return {
        ...state,
        match: { matchId, status, failureCode, participants, outcome: null },
        // Spec 0239 (G20) -- another game: never the last one's lines. (A page
        // just opened has no match yet, and its kept lines may have come first.)
        gameChat: state.match && state.match.matchId !== matchId ? [] : state.gameChat,
        notice: null,
      };
    }

    // Spec 0041 Amendment 3 — an administrator changed your display name:
    // a notice, once, and your own name follows.
    case "RENAMED": {
      const name = typeof message["displayName"] === "string" ? message["displayName"] : null;
      if (!name) return state;
      return {
        ...state,
        renamedTo: name,
        news: [...state.news, `An administrator changed your display name to ${name}.`],
      };
    }

    // Spec 0056 — "Update waiting" switched on or off, to every page; said
    // again on connect while it is on.
    case "UPDATE_WAITING":
      return typeof message["on"] === "boolean"
        ? { ...state, updateWaiting: message["on"] }
        : state;

    // Spec 0155 — Discord voice: on connect, and whenever it changes.
    case "VOICE":
      return { ...state, voice: asVoice(message["voice"]) };

    // Spec 0156 — where you are in Discord voice: to you alone, on connect and on every change.
    case "VOICE_YOU":
      return { ...state, voiceYou: asVoiceYou(message["you"]) };

    case "SESSION_ENDED":
      // Phase 3 §3.81 -- the session was ended (signed out elsewhere,
      // or by an administrator). Said, rather than going quietly dead.
      return { ...state, connection: "ended" };

    case "ERROR": {
      const errorCode = asString(message["errorCode"]);
      const detail = asString(message["detail"]);
      if (!errorCode || !detail) return state;
      // Spec 0016 — answering a request that has just ended.
      // Spec 0114 W2-156: the host did not ask, so the server's "That
      // request is no longer open." is the wrong reader's sentence.
      if (errorCode === "INVITATION_GONE" && state.askedBy && !state.invitation) {
        return { ...state, askedBy: null, news: [...state.news, REQUEST_TAKEN_BACK] };
      }
      // Accepting a moment too late: said the way a withdrawal is,
      // because to the player it is one (canvas note on WITHDRAWN).
      if (errorCode === "INVITATION_GONE") {
        return {
          ...state,
          invitation: null,
          invitationGone: [
            ...state.invitationGone,
            { fromDisplayName: state.invitation?.from.displayName ?? null, reason: "GONE" },
          ],
        };
      }
      return { ...state, notice: { kind: "error", errorCode, detail } };
    }

    default:
      return state;
  }
}

/** Spec 0114 W2-156 — what the host hears when a request ended before they answered it. */
export const REQUEST_TAKEN_BACK = "The player took back their request to join.";

/** Spec 0016 R3 — why your request to join ended, when that needs saying; null when it does not. */
function requestEnded(reason: string, host: string | null): string | null {
  const who = host ?? "The host";
  switch (reason) {
    case "DECLINED":
      return `${who} declined your request to join`;
    case "ROOM_CLOSED":
      return `${who}'s room closed, so your request ended`;
    case "SEAT_FILLED":
      return "The seat was taken, so your request ended";
    case "OFFLINE":
      return `${who} left, so your request ended`;
    default:
      // Accepted (you are seated) or taken back by you: nothing to say.
      return null;
  }
}

/** `{ userId, displayName }`, or null when either is missing. */
function asNamed(value: unknown): { userId: string; displayName: string } | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const userId = asString(v["userId"]);
  const displayName = asString(v["displayName"]);
  return userId && displayName ? { userId, displayName } : null;
}

/** §6.99 — what went wrong, in words, without Forge's internals. */
function matchFailed(code: string | null): string {
  switch (code) {
    case "DECK_UNAVAILABLE":
      return "A deck could not be read, so the game did not start. The room is open again.";
    case "WORKER_INCOMPATIBLE":
    case "WORKER_UNCONFIGURED":
    case "WORKER_MISSING":
      return "This server can't run games right now. The room is open again.";
    case "GAME_START_TIMEOUT":
      return "The game took too long to start. The room is open again, so try once more.";
    default:
      return "The game did not start. The room is open again.";
  }
}

/** A match message's result (MATCH, and spec 0067's MATCH_ENDED for spectators). */
export function asOutcome(message: Record<string, unknown>): MatchOutcome | null {
  const kind = asString(message["outcome"]);
  if (!kind) return null;
  const seat = message["winningSeat"];
  const turn = message["endedOnTurn"];
  return {
    kind,
    // Absent for a draw and for a failure. Absent is not seat zero.
    winningSeat: typeof seat === "number" ? seat : null,
    endedOnTurn: typeof turn === "number" ? turn : 0,
    reason: asString(message["reason"]),
    concededSeat: typeof message["concededSeat"] === "number" ? message["concededSeat"] : null,
    lossReason: typeof message["lossReason"] === "string" ? message["lossReason"] : null,
  };
}

function asMatchSeats(value: unknown): MatchSeatView[] {
  if (!Array.isArray(value)) return [];
  const seats: MatchSeatView[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const row = entry as Record<string, unknown>;
    const userId = asString(row["userId"]);
    const seatNumber = row["seatNumber"];
    if (!userId || typeof seatNumber !== "number") continue;
    seats.push({ userId, seatNumber, deckName: asString(row["deckName"]) });
  }
  return seats;
}

function closedBecause(reason: string | null): string {
  switch (reason) {
    case "HOST_LEFT":
      return "The host left, so the room closed.";
    case "CLOSED_BY_ADMIN":
      // PHASE_07 §7.67 — said plainly (owner wording 2026-10-25). Sent
      // only to the room's members: the host and whoever had the other
      // seat; anyone merely invited hears that the invitation ended.
      return "An administrator closed this room.";
    case "CLOSED_BY_HOST":
      return "The host closed the room.";
    // Spec 0054 (it replaced the 24-hour EXPIRED, which nothing sends).
    case "HOST_AWAY":
      return "The host went offline, so the room closed.";
    case "AWAY":
      return "You were away for 10 minutes, so you left the room.";
    case "REMOVED_BY_HOST":
      return "The host removed you from the room.";
    // Spec 0146 — closed 10 minutes into an update hold.
    case "UPDATE_COMING":
      return "The room closed for an update. New games start again in a few minutes.";
    default:
      // Spec 0054 — "IDLE_30": closed after that many minutes of nothing.
      if (reason?.startsWith("IDLE_")) {
        return `This room closed after ${idleWords(Number(reason.slice(5)))} with nothing happening.`;
      }
      // A reason this client has never heard of is still a real
      // departure. Saying something true and vague beats saying
      // the code.
      return "You are no longer in that room.";
  }
}

// --- reading what the server sent ----------------------------------------
//
// Defensively, and without throwing. A frame that does not look the
// way this client expects is dropped, never half-applied: a page
// showing a member with no name is harder to diagnose than a page
// showing no member.

function asString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function asPresenceUser(value: unknown): PresenceUser | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const userId = asString(v["userId"]);
  const displayName = asString(v["displayName"]);
  if (!userId || !displayName) return null;
  const avatar = asString(v["avatar"]);
  const awaySince = asTime(v["awaySince"]);
  const lastSeenAt = asTime(v["lastSeenAt"]);
  return {
    userId,
    displayName,
    // Only a name of the owner's set; anything else is the default picture.
    // "avatar-07" .. "avatar-132" (owner 2026-10-28: three digits past 99).
    ...(avatar && /^avatar-\d{2,3}$/.test(avatar) ? { avatar } : {}),
    ...(awaySince ? { awaySince } : {}),
    ...(lastSeenAt ? { lastSeenAt } : {}),
  };
}

/** A moment the server named, or null when it is not one. */
function asTime(value: unknown): string | null {
  const text = asString(value);
  return text && !Number.isNaN(Date.parse(text)) ? text : null;
}

function asStanding(value: unknown): Standing | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const userId = asString(row["userId"]);
  const wins = row["wins"];
  const games = row["games"];
  if (!userId || typeof wins !== "number" || typeof games !== "number") return null;
  return { userId, wins, games };
}

function asGameResult(value: unknown): GameResult | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const winner = asString(row["winner"]);
  const loser = asString(row["loser"]);
  if (!winner || !loser) return null;
  const turn = row["turn"];
  return {
    winner,
    loser,
    turn: typeof turn === "number" ? turn : null,
    draw: row["draw"] === true,
    conceded: row["conceded"] === true,
  };
}

function asPresenceList(value: unknown): PresenceUser[] {
  if (!Array.isArray(value)) return [];
  return sortPresence(value.map(asPresenceUser).filter((u): u is PresenceUser => u !== null));
}

function sortPresence(users: PresenceUser[]): PresenceUser[] {
  return [...users].sort((a, b) => a.displayName.localeCompare(b.displayName));
}

function asChatLine(message: Record<string, unknown>): ChatLine | null {
  const from = asPresenceUser(message["from"]);
  const text = asString(message["text"]);
  const id = asString(message["messageId"]);
  // Spec 0158 — a deleted line has no words, only its place.
  const deleted = message["deleted"] === true;
  if (!from || !id || (!text && !deleted)) return null;
  const line: ChatLine = {
    id,
    fromUserId: from.userId,
    displayName: from.displayName,
    text: deleted ? "" : (text ?? ""),
    sentAt: asString(message["sentAt"]) ?? "",
  };
  const editedAt = asString(message["editedAt"]);
  if (editedAt && !deleted) line.editedAt = editedAt;
  if (deleted) line.deleted = true;
  const reactions = asReactions(message["reactions"]);
  if (reactions && !deleted) line.reactions = reactions;
  return line;
}

/** Spec 0158 — a kept line's reactions: the six only, to user ids. */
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

/** An ISO time as a number; 0 when it is not one. */
const timeOf = (iso: string) => {
  const at = Date.parse(iso);
  return Number.isNaN(at) ? 0 : at;
};

/**
 * Spec 0158 — the kept chat, sent when the page connects: the lobby's or
 * the game's lines, replacing what the page had (the server's are the true
 * ones: edits and deletes made while it was away are in them).
 *
 * What is "new" after a refresh: nothing. A page that had no lines marks
 * every kept line old, so the New divider, the unread count and the tab's
 * title count only what arrives from now on. A page that reconnects keeps
 * each line's mark as it was, and a kept line it never had that is later
 * than its last one came in while it was cut off: that one is new.
 */
function chatHistory(state: LobbyState, message: Record<string, unknown>): LobbyState {
  const game = message["scope"] === "game";
  const key = game ? "gameChat" : "chat";
  const raw = Array.isArray(message["lines"]) ? (message["lines"] as unknown[]) : [];
  const before = state[key];
  const had = new Map(before.map((line) => [line.id, line]));
  const last = before[before.length - 1];
  const lastAt = last ? timeOf(last.sentAt) : null;
  const lines: ChatLine[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const line = asChatLine(entry as Record<string, unknown>);
    if (!line) continue;
    const previous = had.get(line.id);
    const old = previous ? previous.old === true : lastAt === null || timeOf(line.sentAt) <= lastAt;
    lines.push(old ? { ...line, old: true } : line);
  }
  const kept = lines.slice(-(game ? MAX_CHAT_LINES : LOBBY_CHAT_LINES));
  if (game) return { ...state, gameChat: kept };
  return { ...state, chat: kept, chatModerator: message["moderator"] === true };
}

/** Spec 0158 — a line's new words, or its deletion, on the list the server names. */
function chatChanged(state: LobbyState, message: Record<string, unknown>): LobbyState {
  const lineId = asString(message["lineId"]);
  if (!lineId) return state;
  const key = message["scope"] === "game" ? "gameChat" : "chat";
  const lines = state[key];
  const index = lines.findIndex((line) => line.id === lineId);
  const line = lines[index];
  if (!line) return state;
  let changed: ChatLine;
  if (message["type"] === "CHAT_DELETED") {
    changed = { ...line, text: "", deleted: true };
    delete changed.reactions;
    delete changed.editedAt;
  } else {
    const text = asString(message["text"]);
    if (!text || line.deleted) return state;
    changed = {
      ...line,
      text,
      editedAt: asString(message["editedAt"]) ?? new Date().toISOString(),
    };
  }
  const next = lines.slice();
  next[index] = changed;
  return { ...state, [key]: next };
}

/** Spec 0007 — put a reaction on a line, or take it back. */
function react(state: LobbyState, message: Record<string, unknown>): LobbyState {
  const lineId = asString(message["lineId"]);
  const emoji = asString(message["emoji"]);
  const from = asPresenceUser(message["from"]);
  if (!lineId || !emoji || !from || !REACTIONS.includes(emoji)) return state;
  const on = message["on"] !== false;
  // Spec 0013 — the game's chat or the lobby's, as the server says.
  const key = message["scope"] === "game" ? "gameChat" : "chat";
  const lines = state[key];
  const index = lines.findIndex((line) => line.id === lineId);
  const line = lines[index];
  // A line this page never saw: nothing to put it on (spec 0007); nor on a deleted one (0158).
  if (!line || line.deleted) return state;
  const who = (line.reactions?.[emoji] ?? []).filter((id) => id !== from.userId);
  if (on) who.push(from.userId);
  const reactions = { ...line.reactions, [emoji]: who };
  if (who.length === 0) delete reactions[emoji];
  const next = lines.slice();
  next[index] = { ...line, reactions };
  return { ...state, [key]: next };
}

function asDirectory(value: unknown): DirectoryRoom[] {
  if (!Array.isArray(value)) return [];
  const rooms: DirectoryRoom[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const v = entry as Record<string, unknown>;
    const roomId = asString(v["roomId"]);
    const hostUserId = asString(v["hostUserId"]);
    if (!roomId || !hostUserId) continue;
    const seats: DirectorySeat[] = [];
    for (const seat of Array.isArray(v["seats"]) ? (v["seats"] as unknown[]) : []) {
      if (typeof seat !== "object" || seat === null) continue;
      const s = seat as Record<string, unknown>;
      const userId = asString(s["userId"]);
      const displayName = asString(s["displayName"]);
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
      name: asString(v["name"]) ?? "A room",
      hostUserId,
      status: asString(v["status"]) ?? "OPEN",
      desiredPlayerCount: typeof v["desiredPlayerCount"] === "number" ? v["desiredPlayerCount"] : 2,
      seats: seats.sort((a, b) => a.seatNumber - b.seatNumber),
      clearsAt: asString(v["clearsAt"]),
      warnsAt: asString(v["warnsAt"]),
      held: asHold(v["held"]),
      spectatable: v["spectatable"] === true,
      updateClosesAt: asString(v["updateClosesAt"]),
    });
  }
  return rooms;
}

function asHold(value: unknown): RoomHold | null {
  const named = asNamed(value);
  if (!named) return null;
  return { ...named, asked: (value as Record<string, unknown>)["asked"] === true };
}

function asRoom(value: unknown): RoomView | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const roomId = asString(v["roomId"]);
  const hostUserId = asString(v["hostUserId"]);
  if (!roomId || !hostUserId) return null;
  const members = Array.isArray(v["members"])
    ? (v["members"] as unknown[]).map(asMember).filter((m): m is RoomMemberView => m !== null)
    : [];
  return {
    roomId,
    name: asString(v["name"]) ?? "Your room",
    hostUserId,
    presetId: asString(v["presetId"]) ?? "",
    desiredPlayerCount: typeof v["desiredPlayerCount"] === "number" ? v["desiredPlayerCount"] : 0,
    status: asString(v["status"]) ?? "OPEN",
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
    selectedDeckId: asString(v["selectedDeckId"]),
    selectedDeckName: asString(v["selectedDeckName"]),
    // P11-E5 -- said by the room data: a name of the set, or the default face.
    ...("avatar" in v ? { avatar: user.avatar ?? null } : {}),
  };
}

// --- the socket ------------------------------------------------------------

export interface LobbySocket {
  send: (message: Record<string, unknown>) => void;
  close: () => void;
}

/** Waits before each try to reconnect, in milliseconds; the last one repeats. */
const RECONNECT_DELAYS: readonly number[] = [500, 1000, 2000, 4000, 8000, 15000];

/**
 * How often an open connection says PING, and how long it may hear
 * nothing at all before it counts as lost (2026-10-24). A network that
 * vanishes without closing the connection -- Wi-Fi off, a laptop asleep
 * -- gives the browser no "close" for minutes; the header said
 * "Connected" all that time. The server answers PING with PONG.
 */
export const PING_MS = 20_000;
export const QUIET_MS = 45_000;

/**
 * P11-E13 — hidden tabs. A browser slows a hidden tab's timers (Chromium:
 * at most once a minute after 5 minutes hidden) or freezes the tab
 * outright (Edge's sleeping tabs, Chrome's savers, Safari), while the
 * connection itself stays open and the browser keeps answering the
 * server's own pings. "Nothing heard for 45 s" then only meant "this
 * page's clock didn't look for a minute": the check dropped a healthy
 * connection and reconnected, once a minute, all the while the tab was
 * hidden. So silence is judged by what a hidden tab can still do: answer a
 * PING it has just sent.
 *
 * - A beat on time (visible tab) judges as before: a PING unanswered for
 *   [REPLY_MS], nothing heard for QUIET_MS -- the same moment as ever.
 * - A beat later than [LATE_BEAT_MS] means this page was slowed or asleep,
 *   and an answer may be waiting unread behind it: it judges nothing, sends
 *   a fresh PING, and checks that one [WAKE_REPLY_MS] later. So a dead
 *   connection is still found in a slowed tab (at its next wake-up) and on
 *   waking from a freeze (5 s on).
 * - That check fires late too in a frozen tab; one more than [ASLEEP_MS]
 *   after its PING judges nothing (the next beat, late, asks again).
 */
const REPLY_MS = QUIET_MS - PING_MS;
const LATE_BEAT_MS = 30_000;
export const WAKE_REPLY_MS = 5_000;
const ASLEEP_MS = 90_000;

/** The server's close for "not signed in" (§3.80): reconnecting cannot fix it. */
const POLICY_CLOSE = 1008;

/**
 * Open /ws/user and reduce it into lobby state -- and keep it open.
 *
 * The same socket the server authenticates and revalidates
 * (carry-forward C3). There is no second connection and no token in
 * the URL: the session cookie authenticates the upgrade (§3.78),
 * which is also why this takes no credentials.
 *
 * A dropped connection is retried on its own (owner report
 * 2026-10-21: after a server update every page went quietly deaf
 * until each player reloaded, so players saw each other offline).
 * The server re-sends who is online, the players, the rooms and
 * your room on every connection; [onReopen] catches up on what a
 * socket cannot re-send -- a room you were removed from, a match
 * that ended -- while this one was away.
 */
export function connectLobby(
  url: string,
  onState: (next: (previous: LobbyState) => LobbyState) => void,
  WebSocketImpl: typeof WebSocket = WebSocket,
  options: {
    onReopen?: () => void;
    delays?: readonly number[];
    /**
     * P11-E5 -- a connection already opened for [url] (early.ts
     * `takeEarlySocket`), used as the first instead of a new one; its
     * earlier events arrive once the listeners are on. Never for a reconnect.
     */
    first?: (url: string) => WebSocket | null;
  } = {},
): LobbySocket {
  const delays = options.delays ?? RECONNECT_DELAYS;
  let firstOpen = true;
  let closedByUs = false;
  let ended = false;
  let everOpened = false;
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let ws: WebSocket | null = null;

  const open = () => {
    const given = firstOpen ? (options.first?.(url) ?? null) : null;
    firstOpen = false;
    const socket = given ?? new WebSocketImpl(url);
    ws = socket;
    let dropped = false;
    let heard = Date.now();
    let beat: ReturnType<typeof setInterval> | null = null;
    // P11-E13 — the first PING since anything was last heard, and the last beat.
    let asked: number | null = null;
    let beatAt = Date.now();

    // Silence: lost, and the connection let go.
    const silent = () => {
      lost(1006);
      try {
        socket.close();
      } catch {
        /* already gone */
      }
    };
    // Lost: by the browser's "close", or by silence.
    const lost = (code: number) => {
      // Spec 0260 item 10: nor a connection another has already taken over from.
      if (dropped || closedByUs || socket !== ws) return;
      dropped = true;
      if (beat !== null) clearInterval(beat);
      if (ended || code === POLICY_CLOSE) {
        ended = true;
        onState((previous) => ({ ...previous, connection: "ended" }));
        return;
      }
      // A page that is not being told must say so; it also
      // says it is putting that right.
      onState((previous) => ({ ...previous, connection: "reconnecting" }));
      const wait = delays[Math.min(attempt, delays.length - 1)] ?? 0;
      attempt += 1;
      timer = setTimeout(() => {
        timer = null;
        if (!closedByUs) open();
      }, wait);
    };

    socket.addEventListener("open", () => {
      attempt = 0;
      const again = everOpened;
      everOpened = true;
      heard = Date.now();
      beatAt = heard;
      onState((previous) => ({ ...previous, connection: "open" }));
      if (again) options.onReopen?.();
      beat = setInterval(() => {
        if (closedByUs) {
          if (beat !== null) clearInterval(beat);
          return;
        }
        const now = Date.now();
        const late = now - beatAt > LATE_BEAT_MS;
        beatAt = now;
        // Asleep: an answer may be waiting unread; ask afresh instead.
        if (late) asked = null;
        else if (asked !== null && now - asked >= REPLY_MS && now - heard > QUIET_MS) {
          silent();
          return;
        }
        try {
          socket.send(JSON.stringify({ type: "PING" }));
        } catch {
          // The silence check catches a socket that cannot send.
        }
        asked ??= now;
        if (late) {
          const woke = asked;
          setTimeout(() => {
            if (dropped || closedByUs || asked !== woke) return; // answered, or gone
            if (Date.now() - woke <= ASLEEP_MS) silent();
          }, WAKE_REPLY_MS);
        }
      }, PING_MS);
    });

    socket.addEventListener("message", (event: MessageEvent) => {
      // Spec 0260 item 10: an older connection's late messages are not this page's.
      if (socket !== ws) return;
      heard = Date.now();
      asked = null;
      let parsed: unknown;
      try {
        parsed = JSON.parse(String(event.data));
      } catch {
        // §1.34 — a malformed frame is dropped, never interpreted.
        return;
      }
      if (typeof parsed !== "object" || parsed === null) return;
      const message = parsed as Record<string, unknown>;
      // Spec 0260 item 9: a newer server's frame is not acted on; the page asks for a reload.
      if (otherProtocol(message)) return serverIsNewer();
      if (message["type"] === "SESSION_ENDED") ended = true;
      onState((previous) => reduceLobby(previous, message));
    });

    // A browser fires "close" after every failed or lost connection,
    // "error" or not, and only "close" carries the server's reason.
    socket.addEventListener("close", (event: CloseEvent) => {
      if (beat !== null) clearInterval(beat);
      // A refresh closes it on the way out: that is not a lost
      // connection, and the page says nothing (owner 2026-10-24).
      if (pageIsLeaving()) {
        dropped = true;
        return;
      }
      lost(event.code);
    });
  };

  open();
  // Back from the browser's back/forward cache with the connection gone.
  const stopBack = onPageBack(() => {
    if (closedByUs || ended || (ws !== null && ws.readyState < 2)) return;
    // Spec 0260 item 10 (as connectMatch): the retry that was waiting is this one.
    if (timer !== null) clearTimeout(timer);
    timer = null;
    open();
  });

  return {
    send: (message) => {
      try {
        ws?.send(JSON.stringify(message));
      } catch {
        // A send on a dying socket is not worth an exception in a
        // click handler; the close event is about to arrive.
      }
    },
    close: () => {
      closedByUs = true;
      stopBack();
      if (timer !== null) clearTimeout(timer);
      try {
        ws?.close();
      } catch {
        /* already closed */
      }
    },
  };
}

/**
 * After a reconnect: what the socket cannot re-send.
 *
 * The server re-sends your room when you are in one, but says nothing
 * when you are not -- so a room you were removed from while away, or
 * one that closed, would stay on screen. And a match that ended while
 * the page was away would still look like it was running.
 */
export async function catchUp(
  apply: (next: (previous: LobbyState) => LobbyState) => void,
  current: () => LobbyState,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const room = await currentRoomAnswer(fetchFn);
  if (room.ok) apply((previous) => adoptCurrentRoom(previous, room.room));

  const match = await matchAnswer("/api/matches/current", fetchFn);
  if (match) {
    apply((previous) => reduceLobby(previous, { ...match, type: "MATCH" }));
    return;
  }
  const shown = current().match;
  if (!shown || shown.status === "ENDED" || shown.status === "FAILED_RUNTIME") return;
  const ended = await matchAnswer(`/api/matches/${encodeURIComponent(shown.matchId)}`, fetchFn);
  if (ended) apply((previous) => reduceLobby(previous, { ...ended, type: "MATCH" }));
}

/** The room the server says you are in now; null when none. */
export function adoptCurrentRoom(state: LobbyState, room: RoomView | null): LobbyState {
  if (room) {
    if (state.room && state.room.roomId === room.roomId && state.room.revision >= room.revision) {
      return state;
    }
    return { ...state, room };
  }
  if (!state.room) return state;
  return {
    ...state,
    room: null,
    left: { roomId: state.room.roomId, revision: state.room.revision },
    setupProblem: null,
  };
}

async function currentRoomAnswer(
  fetchFn: typeof fetch,
): Promise<{ ok: true; room: RoomView | null } | { ok: false }> {
  try {
    const response = await apiFetch("/api/rooms/current", {}, fetchFn);
    if (!response.ok) return { ok: false };
    const body = (await response.json()) as Record<string, unknown>;
    return { ok: true, room: asRoom(body["room"]) };
  } catch {
    return { ok: false };
  }
}

async function matchAnswer(
  path: string,
  fetchFn: typeof fetch,
): Promise<Record<string, unknown> | null> {
  try {
    const response = await apiFetch(path, {}, fetchFn);
    if (!response.ok) return null;
    const body = (await response.json()) as Record<string, unknown>;
    const match = body["match"];
    return typeof match === "object" && match !== null ? (match as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

// --- the room API ------------------------------------------------------------
//
// Every mutation carries `expectedRoomRevision` where the server
// accepts one (§5.136). That is the point of the field: a second
// click on a view that has moved is refused with 409 instead of
// overwriting a change this page never saw.

export interface RoomFailure {
  errorCode: string;
  detail: string;
  /** §5.101 — present on SETUP_NOT_READY. Who, never why. */
  seats?: { userId: string; needsAttention: boolean }[];
}

export type RoomResult = { ok: true; room: RoomView } | { ok: false; failure: RoomFailure };

async function roomCall(
  path: string,
  init: RequestInit,
  fetchFn: typeof fetch = fetch,
): Promise<RoomResult> {
  let response: Response;
  try {
    response = await apiFetch(path, init, fetchFn);
  } catch {
    return {
      ok: false,
      failure: NETWORK_FAILURE,
    };
  }

  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    return {
      ok: false,
      failure: {
        errorCode: asString(body["errorCode"]) ?? "REQUEST_FAILED",
        detail: asString(body["detail"]) ?? "That did not work.",
        ...(Array.isArray(body["seats"])
          ? { seats: body["seats"] as { userId: string; needsAttention: boolean }[] }
          : {}),
      },
    };
  }

  const room = asRoom(body["room"]);
  if (!room) {
    return {
      ok: false,
      failure: { errorCode: "MALFORMED_RESPONSE", detail: "The server's answer made no sense." },
    };
  }
  return { ok: true, room };
}

const JSON_HEADERS = { "Content-Type": "application/json" };

/**
 * PHASE_07 Amendment 9 — open a room, optionally named; blank is "<you>'s
 * room". Spec 0067 — every game can be spectated: nothing to choose.
 */
export function createRoom(fetchFn: typeof fetch = fetch, name?: string): Promise<RoomResult> {
  const trimmed = name?.trim();
  return roomCall(
    "/api/rooms",
    {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(trimmed ? { name: trimmed } : {}),
    },
    fetchFn,
  );
}

/**
 * Spec 0047 — the game a room is playing, to watch; spec 0067 — with "the
 * server did not answer" kept apart from "no", so a spectator's page rides
 * out a network hiccup instead of ending the game for them (the plain
 * yes-or-no form had no caller left and went in spec 0226). `match` when
 * there is a game to spectate; `none` when the server says there is none;
 * `notFound` when the address names no room at all (400, spec 0259 item 6:
 * it was taken as "no answer" and the page looked for ever); `unknown` on no
 * answer.
 */
export async function watchRoomAnswer(
  roomId: string,
  fetchFn: typeof fetch = primedFetch,
): Promise<
  | { kind: "match"; match: MatchView }
  | { kind: "none" }
  | { kind: "notFound" }
  | { kind: "unknown" }
> {
  try {
    const response = await apiFetch(
      `/api/matches/watch/${encodeURIComponent(roomId)}`,
      {},
      fetchFn,
    );
    if (response.status === 404 || response.status === 409) return { kind: "none" };
    if (response.status === 400) return { kind: "notFound" };
    if (!response.ok) return { kind: "unknown" };
    const body = (await response.json()) as Record<string, unknown>;
    const match = asMatch(body["match"]);
    return match ? { kind: "match", match } : { kind: "unknown" };
  } catch {
    return { kind: "unknown" };
  }
}

export function leaveRoom(roomId: string, fetchFn: typeof fetch = fetch): Promise<RoomResult> {
  return roomCall(`/api/rooms/${roomId}/leave`, { method: "POST" }, fetchFn);
}

export function closeRoom(roomId: string, fetchFn: typeof fetch = fetch): Promise<RoomResult> {
  return roomCall(`/api/rooms/${roomId}/close`, { method: "POST" }, fetchFn);
}

/** Spec 0054 — Keep it open: the room's clock starts again for everybody in it. */
export function keepRoomOpen(roomId: string, fetchFn: typeof fetch = fetch): Promise<RoomResult> {
  return roomCall(`/api/rooms/${roomId}/keep-open`, { method: "POST" }, fetchFn);
}

/** Spec 0054 — "30 minutes", "2 hours", "90 minutes". */
export function idleWords(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return "a while";
  // Spec 0114 W2-031: counted as the word list says ("2 hours", "30 minutes").
  if (minutes % 60 === 0) return countWords(minutes / 60, "hour");
  return countWords(minutes, "minute");
}

export function removeMember(
  roomId: string,
  userId: string,
  revision: number,
  fetchFn: typeof fetch = fetch,
): Promise<RoomResult> {
  return roomCall(
    `/api/rooms/${roomId}/members/${userId}?expectedRoomRevision=${revision}`,
    { method: "DELETE" },
    fetchFn,
  );
}

export function selectDeck(
  roomId: string,
  deckId: string | null,
  revision: number,
  fetchFn: typeof fetch = fetch,
): Promise<RoomResult> {
  return roomCall(
    `/api/rooms/${roomId}/my-deck`,
    {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ deckId, expectedRoomRevision: revision }),
    },
    fetchFn,
  );
}

export function setReady(
  roomId: string,
  ready: boolean,
  revision: number,
  fetchFn: typeof fetch = fetch,
): Promise<RoomResult> {
  return roomCall(
    `/api/rooms/${roomId}/ready`,
    {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ ready, expectedRoomRevision: revision }),
    },
    fetchFn,
  );
}

export function cancelPreparation(
  roomId: string,
  fetchFn: typeof fetch = fetch,
): Promise<RoomResult> {
  return roomCall(`/api/rooms/${roomId}/cancel-preparation`, { method: "POST" }, fetchFn);
}

/**
 * §5.91 — prepare the match.
 *
 * Answers with the ROOM on success, because the room's status
 * changes to READY_FOR_MATCH and that is what the page renders. The
 * setup itself is Phase 6's to launch; a lobby does not need its
 * contents.
 */
export async function prepareMatch(
  roomId: string,
  revision: number,
  fetchFn: typeof fetch = fetch,
): Promise<RoomResult> {
  // Checking two decks can outlast the connection on a busy server, which drops
  // a request unanswered for 30 s. Asked again from the same revision, it joins
  // the check already running, so the room is never left locked with nobody
  // waiting for it.
  let response: Response | null = null;
  for (let asked = 0; asked < 3 && !response; asked += 1) {
    response = await apiFetch(
      `/api/rooms/${roomId}/prepare-match?expectedRoomRevision=${revision}`,
      { method: "POST" },
      fetchFn,
    ).catch(() => null);
  }
  if (!response) return { ok: false, failure: NETWORK_FAILURE };

  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    return {
      ok: false,
      failure: {
        errorCode: asString(body["errorCode"]) ?? "REQUEST_FAILED",
        detail: asString(body["detail"]) ?? "The game could not be prepared.",
        ...(Array.isArray(body["seats"])
          ? { seats: body["seats"] as { userId: string; needsAttention: boolean }[] }
          : {}),
      },
    };
  }

  const room = asRoom(body["room"]);
  if (!room) {
    return {
      ok: false,
      failure: { errorCode: "MALFORMED_RESPONSE", detail: "The server's answer made no sense." },
    };
  }
  return { ok: true, room };
}

/**
 * PHASE_06 §6.10 — the setup id the launch needs.
 *
 * Fetched rather than remembered. The host may have prepared the
 * match in a previous page load, or on another device, and a
 * "Start match" button that only works when THIS tab did the
 * preparing is a button that mysteriously does nothing.
 */
export async function fetchMatchSetupId(
  roomId: string,
  fetchFn: typeof fetch = fetch,
): Promise<string | null> {
  try {
    const response = await apiFetch(`/api/rooms/${roomId}/match-setup`, {}, fetchFn);
    if (!response.ok) return null;
    const body = (await response.json()) as Record<string, unknown>;
    const setup = body["setup"];
    if (typeof setup !== "object" || setup === null) return null;
    return asString((setup as Record<string, unknown>)["setupId"]);
  } catch {
    return null;
  }
}

type MatchResult = { ok: true; match: MatchView } | { ok: false; failure: RoomFailure };

/**
 * §6.10, §6.17 — start it. The answer is LAUNCHING, not RUNNING.
 *
 * The body carries ONLY the setup id: not seats, not decks, not
 * the preset. §6.10 is explicit about it, and the reason is that a
 * client which can name its own seat can name somebody else's.
 */
export async function launchMatch(
  setupId: string,
  fetchFn: typeof fetch = fetch,
): Promise<MatchResult> {
  let response: Response;
  try {
    response = await apiFetch(
      "/api/matches",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setupId }),
      },
      fetchFn,
    );
  } catch {
    return {
      ok: false,
      failure: NETWORK_FAILURE,
    };
  }

  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    return {
      ok: false,
      failure: {
        errorCode: asString(body["errorCode"]) ?? "REQUEST_FAILED",
        detail: asString(body["detail"]) ?? "The game could not be started.",
      },
    };
  }
  const match = asMatch(body["match"]);
  if (!match) {
    return {
      ok: false,
      failure: { errorCode: "MALFORMED_RESPONSE", detail: "The server's answer made no sense." },
    };
  }
  return { ok: true, match };
}

/**
 * §6.17 — end a match that has stopped responding.
 *
 * The browser names a MATCH it is in, and nothing else: §6.164
 * forbids it controlling a worker, so there is no pid, path or
 * handle here and the server decides what ending it means.
 */
export async function abandonMatch(
  matchId: string,
  fetchFn: typeof fetch = fetch,
): Promise<MatchResult> {
  let response: Response;
  try {
    response = await apiFetch(`/api/matches/${matchId}/abandon`, { method: "POST" }, fetchFn);
  } catch {
    return {
      ok: false,
      failure: NETWORK_FAILURE,
    };
  }

  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    return {
      ok: false,
      failure: {
        errorCode: asString(body["errorCode"]) ?? "REQUEST_FAILED",
        detail: asString(body["detail"]) ?? "The game could not be abandoned.",
      },
    };
  }
  const match = asMatch(body["match"]);
  return match
    ? { ok: true, match }
    : {
        ok: false,
        failure: { errorCode: "MALFORMED_RESPONSE", detail: "The server's answer made no sense." },
      };
}

/**
 * Spec 0122 -- whether the signed-in player is still in game [matchId], asked
 * afresh (never a primed answer): true or false, or null when it could not be
 * asked (a network error: no conclusion).
 */
export async function stillInGame(matchId: string): Promise<boolean | null> {
  try {
    const response = await apiFetch("/api/matches/current", {}, fetch);
    if (!response.ok) return null;
    const body = (await response.json()) as Record<string, unknown>;
    return asMatch(body["match"])?.matchId === matchId;
  } catch {
    return null;
  }
}

/** §6.114 — asked on load, so a refresh lands you back in the match. */
export async function fetchCurrentMatch(
  fetchFn: typeof fetch = primedFetch,
): Promise<MatchView | null> {
  try {
    const response = await apiFetch("/api/matches/current", {}, fetchFn);
    if (!response.ok) return null;
    const body = (await response.json()) as Record<string, unknown>;
    return asMatch(body["match"]);
  } catch {
    return null;
  }
}

function asMatch(value: unknown): MatchView | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const matchId = asString(row["matchId"]);
  const status = asString(row["status"]);
  if (!matchId || !status) return null;
  return {
    matchId,
    status,
    failureCode: asString(row["failureCode"]),
    participants: asMatchSeats(row["participants"]),
    outcome: asOutcome(row),
  };
}

/** §5.139 — asked on load, so a refresh lands you back in the room. */
export async function fetchCurrentRoom(
  fetchFn: typeof fetch = primedFetch,
): Promise<RoomView | null> {
  try {
    const response = await apiFetch("/api/rooms/current", {}, fetchFn);
    if (!response.ok) return null;
    const body = (await response.json()) as Record<string, unknown>;
    return asRoom(body["room"]);
  } catch {
    return null;
  }
}
