// The chat's lines, the lobby's and the game's: how many are kept, and what the
// kept history, an edit, a delete and a reaction do to them.

import { REACTIONS } from "./chatEmoji";
import { asFilled } from "../base/read";
import { asChatLine, asPresenceUser } from "./readMessages";
import type { LobbyState, ChatLine } from "./state";

/** A game's chat in the page (and, spec 0158, the most of it a page is sent again). */
export const MAX_CHAT_LINES = 200;
/** Spec 0158 — the lobby keeps its last 100 messages: the server, and the page alike. */
export const LOBBY_CHAT_LINES = 100;
export const MAX_CHAT_LENGTH = 500;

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
export function chatHistory(state: LobbyState, message: Record<string, unknown>): LobbyState {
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
  if (game) return { ...state, gameChat: kept, gameChatOf: asFilled(message["matchId"]) };
  return { ...state, chat: kept, chatModerator: message["moderator"] === true };
}

/** Spec 0158 — a line's new words, or its deletion, on the list the server names. */
export function chatChanged(state: LobbyState, message: Record<string, unknown>): LobbyState {
  const lineId = asFilled(message["lineId"]);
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
    const text = asFilled(message["text"]);
    if (!text || line.deleted) return state;
    changed = {
      ...line,
      text,
      editedAt: asFilled(message["editedAt"]) ?? new Date().toISOString(),
    };
  }
  const next = lines.slice();
  next[index] = changed;
  return { ...state, [key]: next };
}

/** Spec 0007 — put a reaction on a line, or take it back. */
export function react(state: LobbyState, message: Record<string, unknown>): LobbyState {
  const lineId = asFilled(message["lineId"]);
  const emoji = asFilled(message["emoji"]);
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
