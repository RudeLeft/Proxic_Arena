// Spec 0050 — one look for every notice.
//
// Every notice is the same card, top right: a coloured edge, a label, a
// title, one line saying what can be done next, and its buttons. Gold for
// invitations and rooms, red for problems, blue for the connection and new
// versions (grey was the game's own messages, removed with spec 0124's
// Q4; its tone went 2026-12-06). Newest on top, three at a
// time, the rest named under them ("Waiting: A · B"); nothing replaces anything. News
// fades; questions and problems stay until answered or closed.

import type { ReactNode } from "react";
import { goneTitle } from "../lobby/lobbyView";
import type { LobbyNews, LobbyState } from "../lobby/state";
import { pageAddress } from "./address";

type NoticeTone = "gold" | "red" | "blue";

interface NoticeAction {
  label: string;
  primary?: boolean;
  run: () => void;
}

export interface Notice {
  /** Stable while the notice is the same notice: it keeps its place. */
  key: string;
  tone: NoticeTone;
  label: string;
  title: string;
  /** The title drawn some other way (mana symbols); `title` still names it. */
  titleNode?: ReactNode;
  line?: string | undefined;
  actions: NoticeAction[];
  /** The ×. Absent for one that goes on its own (Reconnecting) or never. */
  close?: () => void;
  /** Fades after this long, unless the pointer is over the stack. */
  fadeMs?: number;
}

export const NEWS_MS = 8000;
const MAX_SHOWN = 3;

/** Newest on top, three at most; the ones waiting below, the next to come up first. */
export function arrange<T>(
  oldestFirst: readonly T[],
  max = MAX_SHOWN,
): { shown: T[]; waiting: T[] } {
  const shown = oldestFirst.slice(-max).reverse();
  return { shown, waiting: oldestFirst.slice(0, -max).reverse() };
}

/** A title ends without a full stop. */
export function asTitle(text: string): string {
  return text.trim().replace(/\.$/, "");
}

/** One sentence of news, always with its full stop (spec 0244). */
export function asSentence(text: string): string {
  return `${asTitle(text)}.`;
}

/** "A, so the game did not start. The room is open again." → its two halves. */
export function splitSentence(text: string): { title: string; line?: string } {
  const at = text.indexOf(". ");
  if (at < 0) return { title: asSentence(text) };
  return { title: text.slice(0, at + 1), line: text.slice(at + 2).trim() };
}

/**
 * Orders notices by when each first appeared, so one that stays keeps its
 * place and a new one goes on top. `seen` lives as long as the page.
 */
export function inArrival(list: readonly Notice[], seen: Map<string, number>): Notice[] {
  for (const notice of list) {
    if (!seen.has(notice.key))
      seen.set(notice.key, seen.size === 0 ? 1 : Math.max(...seen.values()) + 1);
  }
  const live = new Set(list.map((n) => n.key));
  for (const key of [...seen.keys()]) if (!live.has(key)) seen.delete(key);
  return [...list].sort((a, b) => (seen.get(a.key) ?? 0) - (seen.get(b.key) ?? 0));
}

// --- the words (spec 0050's table) ---------------------------------------------------

/** A lobby event that is news: said once, then fading. */
export interface NewsItem {
  label: string;
  title: string;
  line?: string | undefined;
}

/** "Pat declined your invitation" and the other endings the host or asker hears. */
export function newsOf({ kind, text }: LobbyNews): NewsItem {
  const title = asSentence(text);
  switch (kind) {
    case "declined":
      return {
        label: "Invitation",
        title,
        line: "Your room is still open. Invite someone else from Players.",
      };
    case "requestEnded":
      return {
        label: "Request to Join",
        title,
        line: "You can ask again, or open your own room.",
      };
    // Spec 0114 W2-156: told to the host, who did not ask -- nothing to ask again.
    case "takenBack":
      return { label: "Request to Join", title };
    // Spec 0041 Amendment 3 — renamed by an administrator: the one sentence.
    case "renamed":
      return { label: "Account", title };
  }
}

/** Sign Out did not work (Shell.tsx). */
export const SIGN_OUT_FAILED: NonNullable<LobbyState["notice"]> = {
  kind: "error",
  errorCode: "SIGN_OUT_FAILED",
  detail: "Try again in a moment.",
};

/** An invitation to you that ended without your answer. */
export function goneOf(gone: LobbyState["invitationGone"][number]): NewsItem {
  return {
    label: "Invitation",
    title: asSentence(goneTitle(gone.reason, gone.fromDisplayName)),
    line: "The seat is no longer held for you.",
  };
}

/** The lobby's own notice: a closed room or an abandoned match is news; the rest are problems. */
export function lobbyNoticeOf(
  notice: NonNullable<LobbyState["notice"]>,
): NewsItem & { problem: boolean } {
  if (notice.kind === "info") {
    if (notice.aboutMatch)
      return { label: "Game", ...splitSentence(notice.detail), problem: false };
    return {
      label: "Room",
      title: asSentence(notice.detail),
      line: "You can open your own room or ask to join another.",
      problem: false,
    };
  }
  if (notice.aboutMatch) {
    return { label: "Game", title: "The Game Did Not Start", line: notice.detail, problem: true };
  }
  return {
    label: notice.errorCode === SIGN_OUT_FAILED.errorCode ? "Account" : "Room",
    title: "That Didn't Work",
    line: notice.detail,
    problem: true,
  };
}

/**
 * Spec 0114 W2-081 -- the line under "Your Deck Needs Attention", from the
 * problem's code (the server's codes, room/MatchSetupService.kt and
 * room/MatchPreflight.kt's DeckVerdict). A deck's own rule problem (too
 * few cards, too many copies, a card that can't be played) names the
 * card or the count, so the server's sentence is kept for those, and as
 * the last resort for a code this page has never heard of.
 */
const SETUP_WORDS: Record<string, string> = {
  DECK_REQUIRED: "Choose a deck.",
  NOT_READY: "Mark yourself ready.",
  NOT_CONNECTED: "You are not connected. Reload the lobby.",
  ACCESS_REVOKED: "That deck is no longer available to you. Choose another.",
};

export function setupProblemLine(problem: { errorCode: string; detail: string }): string {
  const words = SETUP_WORDS[problem.errorCode];
  if (words) return words;
  return problem.detail.trim() || "Your deck can't be used for this game. Choose another.";
}

/** The Lobby's address. */
export const LOBBY_PATH = "/play";

/**
 * Spec 0133 (owner, question A: "Lobby card, pop-up elsewhere") — on the
 * Lobby an invitation is only the gold card at the top of Open rooms, so the
 * pop-up shows on every page but that one. It is the invited player's way in
 * from anywhere else (UI-004), and its Accept goes to the Lobby.
 */
export function invitationPopUpOn(pathname: string): boolean {
  return pageAddress(pathname) !== LOBBY_PATH;
}

/** Spec 0050 — a new version during a game waits until the game is over. */
export function versionWaits(pathname: string, matchStatus: string | null): boolean {
  return (
    pageAddress(pathname) === "/game" &&
    matchStatus !== null &&
    !["ENDED", "FAILED_RUNTIME", "TERMINATED"].includes(matchStatus)
  );
}

/**
 * Spec 0056 — the owner is waiting to update, and the card stays (no ×, no
 * fade) until the update stops waiting. Spec 0153 — on every page, not only
 * in a game, with the owner-approved words as a title and its line.
 */
export function updateWaitingNotice(): Notice {
  return {
    key: "update-waiting",
    tone: "blue",
    label: "Update",
    // Spec 0146 — the owner's words, "An update is coming — new games start
    // again in a few minutes.", as a title and its line (no dash).
    title: "An Update Is Coming",
    // Spec 0153 — one line for every page, a game included.
    line: "New games start again in a few minutes. A game already being played finishes as usual.",
    actions: [],
  };
}

/**
 * Spec 0153 — the card, on every page while the update waits (spec 0056
 * showed it only in a game). It goes when the hold ends: the server says
 * UPDATE_WAITING off, or a restarted server says it on connect.
 */
export function updateNoticeFor(updateWaiting: boolean): Notice | null {
  return updateWaiting ? updateWaitingNotice() : null;
}

/** The questions waiting, as a key: an invitation's room, a request's asker. */
export function questionKey(inviteRoom: string | null, askedBy: string | null): string {
  return `${inviteRoom ?? ""}|${askedBy ?? ""}`;
}

/** A question arrived that was not there before: chime. */
export function questionArrived(before: string, now: string): boolean {
  const [inviteNow, askNow] = now.split("|");
  const [inviteBefore, askBefore] = before.split("|");
  return Boolean((inviteNow && inviteNow !== inviteBefore) || (askNow && askNow !== askBefore));
}
