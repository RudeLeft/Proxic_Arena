// The signed-in shell — PHASE_07 §7.62 and the canvas's header.
//
// One header on every signed-in page: the logo (back to the Lobby),
// Lobby, Hall of Champions, Deck Depot, Account, Admin only for an
// administrator, the connection's state, the report button, and Sign
// out (this session only; "Sign out
// everywhere" is on the Account page). Showing Admin to administrators
// alone is the courtesy: the server re-reads the role from the session
// on every request (Phase 3 §3.19).

import { ReportButton } from "../report/ReportDialog";
import { logLine } from "../report/reportLog";
import { useEffect, useRef, useState, type RefObject } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { useAuth } from "../account/AuthContext";
import { startVisit } from "../early/early";
import { preloadGame, preloadPages } from "../early/filesAhead";
import { pageAddress } from "./address";
import { NoticeStack } from "./NoticeStack";
import { SIGN_OUT_FAILED } from "./notices";
import type { ConnectionState } from "../lobby/state";
import { useSettled } from "../ui/useSettled";
import { LobbyConnectionProvider, useLobbyConnection } from "./LobbyConnection";
import { PageNoticesProvider, isGameRoute, usePageNotices } from "./PageNotices";
import { useCardListAlert } from "../admin/cardList";
import { alertWords, usePictureAlert } from "../admin/pictureCopy";
import logo from "../assets/logo-header.webp";
import "./base.css";
import "./app.css";

/** How long after the page's load the header pages' code is fetched ahead. */
const PRELOAD_AFTER_MS = 1_000;
/**
 * P11-E6 -- how long after the page's load (and after sitting down) the
 * game's code is fetched ahead: later than the header pages', so a page
 * reloaded or left in its first seconds is not sharing a slow link with it
 * (measured: with one second, a slow-4G reload of the room 1-2 s after
 * arriving took 384 -> 751 ms in Chromium, 609 -> 1,451 in WebKit). Players
 * sit in a room far longer while they choose decks; once Start match is
 * pressed nothing more is fetched ahead (filesAhead.ts `gameStarting`).
 */
const GAME_AHEAD_AFTER_MS = 3_000;

function ConnectionState() {
  const { lobby } = useLobbyConnection();
  // Owner 2026-10-24: "Connecting…" for the moment a refresh takes, or
  // "Reconnecting…" for a blip, flashed too fast to read. A state that
  // lasts a second is shown; until then the pill keeps its last word
  // (and on a fresh page holds its place, empty).
  const passing = lobby.connection === "connecting" || lobby.connection === "reconnecting";
  const settled = useSettled(passing, 1000);
  const [shown, setShown] = useState<ConnectionState | null>(null);
  useEffect(() => {
    if (!passing || settled) setShown(lobby.connection);
  }, [lobby.connection, passing, settled]);
  const state = shown ?? lobby.connection;
  const label =
    state === "open"
      ? "Connected"
      : state === "connecting"
        ? "Connecting…"
        : state === "reconnecting"
          ? "Reconnecting…"
          : "Signed out";
  return (
    <span
      className={`pa-connection pa-connection-${state}${shown === null ? " pa-connection-quiet" : ""}`}
    >
      <span className="pa-connection-dot" />
      {label}
    </span>
  );
}

/** Spec 0050 — the page's notices, top right; the game screen draws its own on the table. */
function PageStack() {
  const notices = usePageNotices();
  const { pathname } = useLocation();
  if (isGameRoute(pathname)) return null;
  return <NoticeStack notices={notices} place="page" />;
}

/**
 * P11-E6 -- while the player sits in a room (on any page), the game's code
 * and the common mana pictures are fetched ahead, one file at a time, a few
 * seconds after the page's load, so "Start match" opens the game on what
 * the browser already has. Once per page (filesAhead.ts `preloadGame`).
 */
export function useGameAhead(inRoom: boolean): void {
  useEffect(() => {
    if (!inRoom) return undefined;
    let timer = 0;
    const ahead = () => {
      timer = window.setTimeout(() => void preloadGame(), GAME_AHEAD_AFTER_MS);
    };
    if (document.readyState === "complete") ahead();
    else window.addEventListener("load", ahead, { once: true });
    return () => {
      window.removeEventListener("load", ahead);
      window.clearTimeout(timer);
    };
  }, [inRoom]);
}

/**
 * P11-E6 -- its own component, so the header is not drawn again on every
 * lobby change. Not on the game's own pages: they have the code already.
 */
function GameAhead() {
  const { lobby } = useLobbyConnection();
  const { pathname } = useLocation();
  useGameAhead(lobby.room !== null && !isGameRoute(pathname));
  return null;
}

/**
 * Spec 0166 -- the page bar stays locked at the top of the five framed pages
 * (base.css). True while the page under it is scrolled (the window, or the
 * app itself on the Hall of Champions), for the soft shadow under the bar;
 * and the bar's height, kept in --pa-bar-height so a scrolled-to or focused
 * element stops below the bar, not under it. Only the page's own scroll is
 * listened to: a list scrolling inside its box changes nothing.
 */
function useBarScrolled(bar: RefObject<HTMLElement | null>, pathname: string): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const header = bar.current;
    const app = header?.parentElement;
    if (!header || !app) return;
    const check = () => setScrolled(window.scrollY > 0 || app.scrollTop > 0);
    const onScroll = (event: Event) => {
      if (event.target === document || event.target === app) check();
    };
    check();
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    const root = document.documentElement;
    const size =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() =>
            root.style.setProperty("--pa-bar-height", `${header.offsetHeight}px`),
          );
    size?.observe(header);
    return () => {
      document.removeEventListener("scroll", onScroll, { capture: true });
      size?.disconnect();
    };
    // A new page starts where the browser puts it: look again.
  }, [bar, pathname]);
  return scrolled;
}

function Header() {
  const { state, signOut } = useAuth();
  const { setLobby } = useLobbyConnection();
  const navigate = useNavigate();
  const admin = state.status === "authenticated" && state.user.role === "ADMIN";
  const { pathname } = useLocation();
  // Never in a game: the header is covered there, and nothing is read for it.
  // Spec 0268 / 0270: the card list's check, or the picture copy's floor.
  const outsideGame = admin && !isGameRoute(pathname);
  const cardsAlert = alertWords(
    useCardListAlert(outsideGame, true),
    usePictureAlert(outsideGame, true),
  );
  const tab = ({ isActive }: { isActive: boolean }) => `pa-tab${isActive ? " pa-tab-active" : ""}`;
  // Spec 0006: on a phone the pages and Sign out fold behind a menu
  // button; following a link closes it.
  const [menuOpen, setMenuOpen] = useState(false);
  // Spec 0131 -- closed while the new page is drawn, not by an effect a
  // render later (the open menu was painted over the new page once).
  const [menuPage, setMenuPage] = useState(pathname);
  if (menuPage !== pathname) {
    setMenuPage(pathname);
    setMenuOpen(false);
  }
  // P11-E7/E8 — a header link starts its page's data with the click, beside
  // its code (early.ts `startVisit`); not for the page already open.
  const visit = (to: string) => () => {
    if (state.status === "authenticated" && to !== pageAddress(pathname))
      startVisit(to, "", state.user);
  };
  // P11-E7/E8 — once this page has loaded, the header pages' code is
  // fetched ahead (a second after the browser's load event), so a first
  // click on one waits only for its data, which the click starts.
  useEffect(() => {
    let timer = 0;
    const ahead = () => {
      timer = window.setTimeout(
        () => preloadPages(["/play", "/hall", "/decks", "/account", ...(admin ? ["/admin"] : [])]),
        PRELOAD_AFTER_MS,
      );
    };
    if (document.readyState === "complete") ahead();
    else window.addEventListener("load", ahead, { once: true });
    return () => {
      window.removeEventListener("load", ahead);
      window.clearTimeout(timer);
    };
  }, [admin]);
  // Spec 0039 — a page change is a line in the page's log.
  useEffect(() => logLine("page", `went to ${pathname}`), [pathname]);
  const bar = useRef<HTMLElement | null>(null);
  const scrolled = useBarScrolled(bar, pathname);
  return (
    <header
      ref={bar}
      className={`pa-header${menuOpen ? " pa-header-open" : ""}${scrolled ? " pa-header-scrolled" : ""}`}
      // Spec 0259 item 3: under a game the header is covered, so Tab never
      // reaches it (Sign out was one of eight stops under the battlefield).
      inert={isGameRoute(pathname)}
    >
      {/* Spec 0259 item 4: the logo is never a Tab stop; a click still opens
          the Lobby (LOBBY is the first stop). */}
      <NavLink to="/play" className="pa-logo" tabIndex={-1} onClick={visit("/play")}>
        <img src={logo} alt="" width={156} height={52} />
      </NavLink>
      <button
        type="button"
        className="pa-menu-toggle"
        onClick={() => setMenuOpen((open) => !open)}
        title="Menu"
      >
        <svg width="20" height="20" viewBox="0 0 20 20">
          <path d="M3 5h14M3 10h14M3 15h14" />
        </svg>
      </button>
      <nav className="pa-nav">
        <NavLink to="/play" className={tab} onClick={visit("/play")}>
          Lobby
        </NavLink>
        {/* Spec 0018 — the trophies' own page. */}
        <NavLink to="/hall" className={tab} onClick={visit("/hall")}>
          Hall of Champions
        </NavLink>
        <NavLink to="/decks" className={tab} onClick={visit("/decks")}>
          Deck Depot
        </NavLink>
        {/* Spec 0274; every player since Gate A (spec 0282, Decision 158). */}
        <NavLink to="/deck-builder" className={tab} onClick={visit("/deck-builder")}>
          Deck Builder
        </NavLink>
        <NavLink to="/account" className={tab} onClick={visit("/account")}>
          Account
        </NavLink>
        {admin && (
          <NavLink
            to={cardsAlert ? "/admin?tab=cards" : "/admin"}
            className={tab}
            onClick={visit("/admin")}
          >
            Admin
            {/* Spec 0268 (Canvas 73 q4 B) — the card list check failed three days running. */}
            {cardsAlert && <span className="pa-tab-alert" title={cardsAlert} />}
          </NavLink>
        )}
      </nav>
      <ConnectionState />
      {/* Spec 0039 — a problem or an idea, from any page. */}
      <ReportButton place="header" />
      <button
        type="button"
        className="pa-btn pa-btn-sm pa-sign-out"
        onClick={() => {
          void signOut().then((worked) => {
            if (worked) void navigate("/login", { replace: true });
            else setLobby((previous) => ({ ...previous, notice: SIGN_OUT_FAILED }));
          });
        }}
      >
        Sign Out
      </button>
    </header>
  );
}

/** Every signed-in page, inside the header and the live connection. */
export function Shell() {
  return (
    <LobbyConnectionProvider>
      <PageNoticesProvider>
        <div className="pa-app">
          <Header />
          <GameAhead />
          <PageStack />
          <Outlet />
        </div>
      </PageNoticesProvider>
    </LobbyConnectionProvider>
  );
}
