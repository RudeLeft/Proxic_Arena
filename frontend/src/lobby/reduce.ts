// How each server message changes the lobby, and the one way a room reaches it.

import { asFilled } from "../base/read";
import { MAX_CHAT_LINES, LOBBY_CHAT_LINES, react, chatHistory, chatChanged } from "./chat";
import {
  asPresenceList,
  asPresenceUser,
  sortPresence,
  asTime,
  asChatLine,
  asRoom,
  asNamed,
  asDirectory,
  asStanding,
  asGameResult,
  asMatchSeats,
  asOutcome,
  asVoice,
  asVoiceYou,
} from "./readMessages";
import type { LobbyState, Standing, GameResult, RoomView, Notice } from "./state";
import {
  closedBecause,
  requestEnded,
  terminatedWords,
  matchFailed,
  REQUEST_TAKEN_BACK,
} from "./words";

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
      // user's FIRST connection, but a reconnect race can
      // still deliver two, and a duplicated name in a list people
      // click on is worse than a missed animation.
      const without = state.presence.filter((p) => p.userId !== user.userId);
      return { ...state, presence: sortPresence([...without, user]) };
    }

    case "PRESENCE_LEFT": {
      const userId = asFilled(message["userId"]);
      if (!userId) return state;
      // "last seen" starts from the moment they left.
      const lastSeenAt = asTime(message["lastSeenAt"]);
      const players = lastSeenAt
        ? state.players.map((p) => (p.userId === userId ? { ...p, lastSeenAt } : p))
        : state.players;
      return { ...state, players, presence: state.presence.filter((p) => p.userId !== userId) };
    }

    // A player went idle, or came back.
    case "PRESENCE_AWAY": {
      const userId = asFilled(message["userId"]);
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
      // somebody leaves open all week. The lobby's 100, as kept.
      // A game line goes to the game's chat, never the lobby's.
      if (message["scope"] === "game") {
        return { ...state, gameChat: [...state.gameChat, line].slice(-MAX_CHAT_LINES) };
      }
      const chat = [...state.chat, line].slice(-LOBBY_CHAT_LINES);
      return { ...state, chat };
    }

    case "REACTION":
      return react(state, message);

    // The kept chat, on connect; an edit; a delete.
    case "CHAT_HISTORY":
      return chatHistory(state, message);

    case "CHAT_EDITED":
    case "CHAT_DELETED":
      return chatChanged(state, message);

    case "ROOM": {
      const room = asRoom(message["room"]);
      return room ? adoptRoom(state, room) : state;
    }

    case "ROOM_CLOSED":
    case "ROOM_REMOVED": {
      const roomId = asFilled(message["roomId"]);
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
          detail: closedBecause(asFilled(message["reason"])),
        },
      };
    }

    case "INVITED": {
      const roomId = asFilled(message["roomId"]);
      const from = asPresenceUser(message["from"]);
      if (!roomId || !from) return state;
      // Ignored while you are already in a room: you
      // would have to leave to accept, and a dialog you cannot say
      // yes to is a dialog that should not appear.
      if (state.room) return state;
      const roomName = asFilled(message["roomName"]) ?? `${from.displayName}'s room`;
      return { ...state, invitation: { roomId, roomName, from } };
    }

    case "INVITATION_SENT": {
      // The Players list shows it on the row ("Invited"),
      // so there is no notice; and a new invitation clears the last
      // decline, which is what that note was waiting for.
      const to = asPresenceUser(message["to"]);
      const roomId = asFilled(message["roomId"]);
      if (!to || !roomId) return state;
      const others = state.outgoing.filter((sent) => sent.to.userId !== to.userId);
      return { ...state, outgoing: [...others, { roomId, to }], declinedBy: null };
    }

    case "JOIN_ASKED": {
      const roomId = asFilled(message["roomId"]);
      const from = asNamed(message["from"]);
      if (!roomId || !from) return state;
      const others = state.askedBy.filter((asked) => asked.from.userId !== from.userId);
      return { ...state, askedBy: [...others, { roomId, from }] };
    }

    case "JOIN_ASK_SENT": {
      const roomId = asFilled(message["roomId"]);
      const host = asNamed(message["host"]);
      if (!roomId || !host) return state;
      const roomName = asFilled(message["roomName"]) ?? `${host.displayName}'s room`;
      return { ...state, asking: { roomId, roomName, host } };
    }

    case "INVITATION_ENDED": {
      const reason = asFilled(message["reason"]);
      const direction = asFilled(message["direction"]);
      const other = message["other"] as Record<string, unknown> | undefined;
      if (!reason || !direction) return state;
      const otherName = asFilled(other?.["displayName"]);
      const otherId = asFilled(other?.["userId"]);
      // A request to join, from either side.
      if (message["asked"] === true) {
        if (direction === "FROM_YOU") {
          const ended = requestEnded(reason, otherName);
          return {
            ...state,
            asking: null,
            news: ended ? [...state.news, { kind: "requestEnded", text: ended }] : state.news,
          };
        }
        return { ...state, askedBy: state.askedBy.filter((a) => a.from.userId !== otherId) };
      }
      if (direction === "FROM_YOU") {
        return {
          ...state,
          outgoing: state.outgoing.filter((sent) => sent.to.userId !== otherId),
          declinedBy: reason === "DECLINED" ? otherId : state.declinedBy,
          // The host hears a decline, not just a note on the row.
          news:
            reason === "DECLINED"
              ? [
                  ...state.news,
                  { kind: "declined", text: `${otherName ?? "They"} declined your invitation` },
                ]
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
              // The last few: the notices above it are gone in seconds.
              ...state.invitationGone.slice(-9),
              { fromDisplayName: asFilled(other?.["displayName"]), reason },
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
          belt: asFilled(message["belt"]),
          beltDefendBy: asFilled(message["beltDefendBy"]),
          beltDefences: typeof message["beltDefences"] === "number" ? message["beltDefences"] : 0,
          results: (Array.isArray(message["results"]) ? message["results"] : [])
            .map(asGameResult)
            .filter((r): r is GameResult => r !== null)
            .slice(0, 3),
        },
      };

    case "ROOM_CHECKING": {
      // The host's Start is checking both decks; both players see it.
      const roomId = asFilled(message["roomId"]);
      if (!roomId || state.room?.roomId !== roomId) return state;
      return { ...state, checking: message["checking"] === true ? roomId : null };
    }

    case "SETUP_PROBLEM": {
      const roomId = asFilled(message["roomId"]);
      const errorCode = asFilled(message["errorCode"]);
      const detail = asFilled(message["detail"]);
      if (!roomId || !errorCode || !detail) return state;
      return {
        ...state,
        setupProblem: { roomId, errorCode, detail, computer: message["computer"] === true },
      };
    }

    case "MATCH": {
      const matchId = asFilled(message["matchId"]);
      const status = asFilled(message["status"]);
      if (!matchId || !status) return state;
      const participants = asMatchSeats(message["participants"]);
      const failureCode = asFilled(message["failureCode"]);

      if (status === "ENDED" || status === "FAILED_RUNTIME") {
        // The game is over. The match STAYS on screen,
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
        // Somebody ended it on purpose. Not a failure
        // and not a result: nobody won, and the wording has to
        // say that rather than implying something went wrong.
        // Or "End the game" ended it before the first turn:
        // the same ending, told from this player's side of it. That one may
        // come late (on the next connect of a page that was closed): it
        // never takes away a different game this page is in.
        const late =
          failureCode !== null && state.match !== null && state.match.matchId !== matchId;
        return {
          ...state,
          match: late ? state.match : null,
          // The game's chat goes with it, as on leaving it.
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
      const chatOf = state.gameChatOf ?? state.match?.matchId ?? matchId;
      return {
        ...state,
        match: { matchId, status, failureCode, participants, outcome: null },
        // Another game: never the last one's lines. A page
        // just opened may have been sent this game's before it, or the last
        // game's: those are kept for its end screen (GameChat.kt).
        gameChat: chatOf === matchId ? state.gameChat : [],
        gameChatOf: matchId,
        notice: null,
      };
    }

    // An administrator changed your display name:
    // a notice, once, and your own name follows.
    case "RENAMED": {
      const name = typeof message["displayName"] === "string" ? message["displayName"] : null;
      if (!name) return state;
      return {
        ...state,
        renamedTo: name,
        news: [
          ...state.news,
          { kind: "renamed", text: `An administrator changed your display name to ${name}.` },
        ],
      };
    }

    // "Update waiting" switched on or off, to every page; said
    // on every connect, on or off.
    case "UPDATE_WAITING":
      return typeof message["on"] === "boolean"
        ? { ...state, updateWaiting: message["on"] }
        : state;

    // Discord voice: on connect, and whenever it changes.
    case "VOICE":
      return { ...state, voice: asVoice(message["voice"]) };

    // Where you are in Discord voice: to you alone, on connect and on every change.
    case "VOICE_YOU":
      return { ...state, voiceYou: asVoiceYou(message["you"]) };

    case "SESSION_ENDED":
      // The session was ended (signed out elsewhere,
      // or by an administrator). Said, rather than going quietly dead.
      return { ...state, connection: "ended" };

    case "ERROR": {
      const errorCode = asFilled(message["errorCode"]);
      const detail = asFilled(message["detail"]);
      if (!errorCode || !detail) return state;
      // Answering a request that has just ended.
      // The host did not ask, so the server's "That
      // request is no longer open." is the wrong reader's sentence.
      if (errorCode === "INVITATION_GONE" && state.askedBy.length > 0 && !state.invitation) {
        return {
          ...state,
          // Of several, the one that ended is taken off by its own message.
          askedBy: state.askedBy.length > 1 ? state.askedBy : [],
          news: [...state.news, { kind: "takenBack", text: REQUEST_TAKEN_BACK }],
        };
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

/**
 * Your room as the server sent it, on the socket or as the answer to a
 * request: the one way a room reaches the page. The two can land either way
 * round, so an older one never replaces a newer one, nor brings back a room
 * this page has left since.
 */
export function adoptRoom(state: LobbyState, room: RoomView): LobbyState {
  if (state.room?.roomId === room.roomId && room.revision < state.room.revision) return state;
  if (state.left?.roomId === room.roomId && room.revision <= state.left.revision) return state;
  return {
    ...state,
    room,
    invitation: null,
    // Seated: whatever you asked for is settled.
    asking: null,
    // A room that moved on (prepared, reopened) is not checking.
    checking: null,
    notice: gameNews(state.notice),
  };
}

/**
 * What stays of [notice] once a room or a request has moved on: only why a
 * game ended or did not start. The room comes back because of it, right
 * after. Anything else was about something that has happened since.
 */
export function gameNews(notice: Notice | null): Notice | null {
  return notice?.aboutMatch ? notice : null;
}
