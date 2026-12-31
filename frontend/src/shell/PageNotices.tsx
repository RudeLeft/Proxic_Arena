// Every notice on a signed-in page, as one list.
//
// Built from the live lobby connection: the questions (an invitation, a
// request to join) and the problems stay while they are true; news (a
// decline, a closed room, an abandoned match) is taken off the lobby state
// as it arrives and queued, so a second one waits under the first instead
// of replacing it. The shell draws the list top right of every page; the
// game screen draws it on the table with the game's own notices.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocation, useNavigate } from "react-router";
import { useAuth } from "../account/AuthContext";
import { NETWORK_FAILURE } from "../account/auth";
import { buildTagOf, isNewBuild } from "../lobby/status";
import { useSettled } from "../ui/useSettled";
import { pageAddress } from "./address";
import { useLobbyConnection } from "./LobbyConnection";
import type { LobbyState } from "../lobby/state";
import {
  LOBBY_PATH,
  NEWS_MS,
  goneOf,
  inArrival,
  invitationPopUpOn,
  lobbyNoticeOf,
  newsOf,
  setupProblemLine,
  questionArrived,
  questionKey,
  updateNoticeFor,
  versionWaits,
  type NewsItem,
  type Notice,
} from "./notices";
import { playChime, soundsOn } from "../base/sounds";
import { setTitleCount } from "./tabTitle";
import { everyWhileShown } from "../base/shownTimer";
import { onServerNewer } from "./updateReload";

/** How often an open page asks whether the server has been updated. */
const VERSION_CHECK_MS = 60_000;
/** News waiting to be read: three show, and each is gone in 8 s. */
const MOST_NEWS = 20;

async function buildIdNow(): Promise<string | null> {
  try {
    const response = await fetch("/api/version", { cache: "no-store" });
    if (!response.ok) return null;
    const body = (await response.json()) as { buildId?: unknown };
    return typeof body.buildId === "string" ? body.buildId : null;
  } catch {
    return null;
  }
}

/** The build tag the server wrote into this page, when it can be compared. */
function pageBuildTag(): string | null {
  const tag = document.querySelector('meta[name="proxic-build"]')?.getAttribute("content");
  return tag && typeof crypto !== "undefined" && crypto.subtle ? tag : null;
}

/**
 * A page loaded before an update keeps running the old screens until it
 * is reloaded (seen 2026-10-21: the joining player had the pre-Phase-7
 * match view while the host had the new one).
 */
function useNewVersion(): boolean {
  const loadedWith = useRef<string | null>(null);
  const [stale, setStale] = useState(false);
  useEffect(() => {
    let alive = true;
    // The page says which build served it (the server's
    // `<meta name="proxic-build">`, a hash of the build id), so opening a
    // page asks nothing; the check runs on the minute and on focus. Without
    // it (Vite, a build with no id, no Web Crypto) the page asks on opening,
    // as before, and compares build ids.
    const servedBy = pageBuildTag();
    const check = async () => {
      const id = await buildIdNow();
      const now = servedBy === null ? id : await buildTagOf(id);
      if (!alive) return;
      if (servedBy !== null) {
        if (isNewBuild(servedBy, now)) setStale(true);
      } else if (loadedWith.current === null) loadedWith.current = now;
      else if (isNewBuild(loadedWith.current, now)) setStale(true);
    };
    if (servedBy === null) void check();
    // Not while the tab is hidden (nobody sees the notice); on
    // coming back, at once. The timer itself rests while hidden.
    const stop = everyWhileShown(() => void check(), VERSION_CHECK_MS);
    const onFocus = () => void check();
    window.addEventListener("focus", onFocus);
    return () => {
      alive = false;
      stop();
      window.removeEventListener("focus", onFocus);
    };
  }, []);
  return stale;
}

/** The deck check's code for cards Deck Depot marks (room/MatchPreflight.kt). */
const NOT_PLAYABLE_YET = "NOT_PLAYABLE_YET";

/** The deck you chose in your room, if any: only your own seat carries one. */
function deckIdOf(room: LobbyState["room"], computer: boolean): string | null {
  const seat = room?.members.find(
    (member) => member.selectedDeckId && (member.computer != null) === computer,
  );
  return seat?.selectedDeckId ?? null;
}

const PageNoticesContext = createContext<Notice[]>([]);

/** The page's notices, for the game screen to draw on the table. */
export function usePageNotices(): Notice[] {
  return useContext(PageNoticesContext);
}

/** Is this the game screen, where a game is being played or watched? */
export function isGameRoute(pathname: string): boolean {
  return pageAddress(pathname) === "/game" || pathname.startsWith("/watch/");
}

export function PageNoticesProvider({ children }: { children: ReactNode }) {
  const { lobby, setLobby, send } = useLobbyConnection();
  const { signOut, state: auth, setUser } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const stale = useNewVersion();
  // A live connection heard a newer protocol, so even a game
  // cannot go on in this page: the notice shows at once, a game included.
  const [newer, setNewer] = useState(false);
  useEffect(() => onServerNewer(() => setNewer(true)), []);
  const [versionClosed, setVersionClosed] = useState(false);
  // Shown only when it lasts: a refresh or a blip is not news (the owner's choice).
  const reconnecting = useSettled(lobby.connection === "reconnecting", 1500);
  // Questions put aside with ×: still answerable from the Lobby.
  const [asideInvite, setAsideInvite] = useState<string | null>(null);
  const [asideAsks, setAsideAsks] = useState<readonly string[]>([]);
  const [news, setNews] = useState<(NewsItem & { key: string })[]>([]);
  const newsCount = useRef(0);
  const order = useRef(new Map<string, number>());

  // News is taken off the lobby state as it arrives: queued, not replaced.
  useEffect(() => {
    const roomNews = lobby.notice !== null && !lobbyNoticeOf(lobby.notice).problem;
    const arrived: NewsItem[] = [
      ...lobby.news.map(newsOf),
      ...lobby.invitationGone.map(goneOf),
      ...(roomNews && lobby.notice ? [lobbyNoticeOf(lobby.notice)] : []),
    ];
    if (arrived.length === 0) return;
    setNews((list) =>
      [
        ...list,
        ...arrived.map((item) => ({ ...item, key: `news-${(newsCount.current += 1)}` })),
      ].slice(-MOST_NEWS),
    );
    setLobby((previous) => ({
      ...previous,
      news: previous.news.slice(lobby.news.length),
      invitationGone: previous.invitationGone.slice(lobby.invitationGone.length),
      notice: roomNews ? null : previous.notice,
    }));
  }, [lobby.news, lobby.invitationGone, lobby.notice, setLobby]);

  // Renamed by an administrator: your own account
  // shows the new name at once (the notice itself came as news, above).
  useEffect(() => {
    if (lobby.renamedTo === null) return;
    if (auth.status === "authenticated") setUser({ ...auth.user, displayName: lobby.renamedTo });
    setLobby((previous) => ({ ...previous, renamedTo: null }));
  }, [lobby.renamedTo, auth, setUser, setLobby]);

  // (B-N3) "The server could not be reached" from a click
  // made while the connection was down goes once it is back.
  const wasDown = useRef(false);
  useEffect(() => {
    if (lobby.connection === "reconnecting") wasDown.current = true;
    if (lobby.connection !== "open" || !wasDown.current) return;
    wasDown.current = false;
    setLobby((previous) =>
      previous.notice?.errorCode === NETWORK_FAILURE.errorCode
        ? { ...previous, notice: null }
        : previous,
    );
  }, [lobby.connection, setLobby]);

  const toLobby = useCallback(() => {
    if (pageAddress(pathname) !== LOBBY_PATH) void navigate(LOBBY_PATH);
  }, [navigate, pathname]);

  const inGame = versionWaits(pathname, lobby.match?.status ?? null);

  const notices = useMemo(() => {
    const list: Notice[] = [];
    if (lobby.connection === "ended") {
      list.push({
        key: "ended",
        tone: "red",
        label: "Signed Out",
        title: "Your Session Ended",
        line: "You were signed out, perhaps from another tab or device.",
        actions: [
          {
            label: "Sign In Again",
            primary: true,
            // Sign in then says the session ended.
            run: () => void signOut("expired").then(() => navigate("/login", { replace: true })),
          },
        ],
      });
    } else if (reconnecting) {
      // A page that stopped being told must say so. It
      // reconnects on its own (owner report 2026-10-21).
      list.push({
        key: "reconnecting",
        tone: "blue",
        label: "Connection",
        title: "Reconnecting…",
        line: "The connection dropped. This page catches up by itself as soon as it's back.",
        actions: [],
      });
    }
    const invitation = lobby.invitation;
    // On the Lobby the invitation is its gold room card only.
    if (invitation && asideInvite !== invitation.roomId && invitationPopUpOn(pathname)) {
      list.push({
        key: `invited-${invitation.roomId}`,
        tone: "gold",
        label: "Invitation",
        title: `${invitation.from.displayName} invited you to ${invitation.roomName}`,
        line: "One seat is held for you. Close this and you can still accept from the room list in the Lobby.",
        actions: [
          { label: "Decline", run: () => send({ type: "INVITE_DECLINE" }) },
          {
            label: "Accept",
            primary: true,
            run: () => {
              send({ type: "INVITE_ACCEPT", roomId: invitation.roomId });
              toLobby();
            },
          },
        ],
        close: () => setAsideInvite(invitation.roomId),
      });
    }
    for (const askedBy of lobby.askedBy) {
      const askKey = `${askedBy.roomId}:${askedBy.from.userId}`;
      if (asideAsks.includes(askKey)) continue;
      list.push({
        key: `asked-${askKey}`,
        tone: "gold",
        label: "Request to Join",
        title: `${askedBy.from.displayName} would like to join your room`,
        line: "Their seat is held until you answer. You can also answer from the seat in your room.",
        actions: [
          {
            label: "Decline",
            run: () => send({ type: "JOIN_DECLINE", userId: askedBy.from.userId }),
          },
          {
            label: "Accept",
            primary: true,
            run: () => {
              send({ type: "JOIN_ACCEPT", userId: askedBy.from.userId });
              toLobby();
            },
          },
        ],
        close: () => setAsideAsks((aside) => [...aside, askKey]),
      });
    }
    if (lobby.setupProblem) {
      // About YOUR deck, sent only to you; goes when the room changes.
      // Cards that can't be played yet are marked in Deck
      // Depot, and the button opens it on your deck.
      const { computer } = lobby.setupProblem;
      const deckId = deckIdOf(lobby.room, computer);
      const marked = lobby.setupProblem.errorCode === NOT_PLAYABLE_YET && deckId !== null;
      list.push({
        key: "setup",
        tone: "red",
        label: computer ? "The Computer's Deck" : "Your Deck",
        title: computer ? "The Computer's Deck Needs Attention" : "Your Deck Needs Attention",
        line: setupProblemLine(lobby.setupProblem),
        actions: marked
          ? [
              {
                label: "Open in Deck Depot",
                // The card goes, so it never covers the deck it opened.
                run: () => {
                  setLobby((previous) => ({ ...previous, setupProblem: null }));
                  void navigate(`/decks?deck=${encodeURIComponent(deckId)}`);
                },
              },
            ]
          : [],
        close: () => setLobby((previous) => ({ ...previous, setupProblem: null })),
      });
    }
    if (lobby.notice && lobbyNoticeOf(lobby.notice).problem) {
      const problem = lobbyNoticeOf(lobby.notice);
      list.push({
        key: `problem-${lobby.notice.errorCode}`,
        tone: "red",
        label: problem.label,
        title: problem.title,
        line: problem.line,
        actions: [],
        close: () => setLobby((previous) => ({ ...previous, notice: null })),
      });
    }
    for (const item of news) {
      list.push({
        key: item.key,
        tone: "gold",
        label: item.label,
        title: item.title,
        line: item.line,
        actions: [],
        close: () => setNews((all) => all.filter((n) => n.key !== item.key)),
        fadeMs: NEWS_MS,
      });
    }
    // While the owner waits to update: said on every page, and kept.
    const update = updateNoticeFor(lobby.updateWaiting);
    if (update) list.push(update);
    // A new version during a game waits until the game is over.
    if (((stale && !inGame) || newer) && !versionClosed) {
      list.push({
        key: "version",
        tone: "blue",
        label: "New Version",
        title: "Proxic Arena Has Been Updated",
        line: "Reload to get the new version. Nothing you're doing is lost.",
        actions: [{ label: "Reload", primary: true, run: () => window.location.reload() }],
        close: () => setVersionClosed(true),
      });
    }
    return inArrival(list, order.current);
  }, [
    lobby.connection,
    lobby.invitation,
    lobby.askedBy,
    lobby.setupProblem,
    lobby.room,
    lobby.notice,
    lobby.updateWaiting,
    reconnecting,
    asideInvite,
    asideAsks,
    news,
    stale,
    newer,
    versionClosed,
    inGame,
    pathname,
    send,
    setLobby,
    signOut,
    navigate,
    toLobby,
  ]);

  // A question waiting chimes once and counts in the tab's title.
  const questions = (lobby.invitation ? 1 : 0) + lobby.askedBy.length;
  const waiting = questionKey(
    lobby.invitation?.roomId ?? null,
    lobby.askedBy.map((asked) => asked.from.userId),
  );
  const heard = useRef(questionKey(null, []));
  useEffect(() => {
    const fresh = questionArrived(heard.current, waiting);
    heard.current = waiting;
    if (fresh && soundsOn()) playChime();
  }, [waiting]);
  useEffect(() => setTitleCount("questions", questions), [questions]);
  useEffect(() => () => setTitleCount("questions", 0), []);

  return <PageNoticesContext.Provider value={notices}>{children}</PageNoticesContext.Provider>;
}
