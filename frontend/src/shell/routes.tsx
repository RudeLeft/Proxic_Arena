// Client-side routes — PHASE_01 §1.109 ("Add React routing").
//
// Every page is behind Sign in except Sign in itself and the pages its
// emailed links open (Join, Reset, Confirm email). An address that
// is not a page goes where "/" goes -- Sign in, or the Lobby when signed
// in -- and shows nothing of its own (owner 2026-10-24: no developer
// placeholder for a stranger to read).

import { useLayoutEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { LoginPage } from "../account/LoginPage";
// Spec 0014 — loaded with Sign in: a stranger with an invitation link must
// be able to open it, and the build serves strangers only Sign in's files.
import { JoinPage } from "../account/JoinPage";
// Spec 0026 — the same, for a password reset link.
import { ResetPage } from "../account/ResetPage";
import { ConfirmEmailPage } from "../account/ConfirmEmailPage";
import { RequireAuth, useAuth } from "../account/AuthContext";
import { RequireAdmin } from "../admin/AdminOnly";
import { lazyPage } from "../early/lazyPage";
import { pageTitleOf, setTitlePage } from "./tabTitle";

// Every signed-in page is its own download, fetched after signing in
// and refused by the server to anybody without a session (owner
// 2026-10-24: a stranger gets the sign-in screen and nothing else).
const AdminPage = lazyPage(() => import("../admin/AdminPage"));
const DecksPage = lazyPage(() => import("../depot/DecksPage"));
const DeckBuilderPage = lazyPage(() => import("../builder/DeckBuilderPage"));
const LobbyPage = lazyPage(() => import("../lobby/LobbyPage"));
const HallPage = lazyPage(() => import("../hall/HallPage"));
const GamePage = lazyPage(() => import("../match/GamePage"));
const WatchPage = lazyPage(() => import("../match/WatchPage"));
const AccountPage = lazyPage(() =>
  import("../account/AccountPage").then((m) => ({ default: m.AccountPage })),
);
const Shell = lazyPage(() => import("./Shell").then((m) => ({ default: m.Shell })));

// BATTLEFIELD_RENDERING.md §6: a synthetic board for development. Loaded
// on demand so the board's code and fonts are not in every page's bundle.
const DevBoardPage = lazyPage(() => import("../battlefield/dev/DevBoardPage"));
const DevBenchPage = lazyPage(() => import("../battlefield/dev/DevBenchPage"));
// Spec 0198 -- the component catalog: every battlefield piece, drawn by the game's own code.
const DevCatalogPage = lazyPage(() => import("../battlefield/catalog/DevCatalogPage"));
// Spec 0273 -- the card search, measured (a developer page: administrators only).
const DevSearchPage = lazyPage(() => import("../search/DevSearchPage"));

/**
 * The address everyone types (the canvas's note f1): the Lobby when
 * signed in, Sign in when not. Nothing in between flashes: while the
 * session check is out, it waits.
 */
function Home() {
  const { state } = useAuth();
  // A blank page for the moment the session check takes: the page then
  // appears as it is, not after a line of text (owner 2026-10-24).
  if (state.status === "loading") return null;
  return <Navigate to={state.status === "authenticated" ? "/play" : "/login"} replace />;
}

export function AppRoutes() {
  // Spec 0244: the browser tab names the open page first, then the app.
  const { pathname } = useLocation();
  useLayoutEffect(() => setTitlePage(pageTitleOf(pathname)), [pathname]);
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/join" element={<JoinPage />} />
      <Route path="/reset" element={<ResetPage />} />
      {/* Spec 0154 — the link that confirms a player's new email. */}
      <Route path="/confirm-email" element={<ConfirmEmailPage />} />
      {/* Every signed-in page, inside the shared header and the one
          live connection (PHASE_07 §7.62). Protected because every API
          behind them requires a session: an anonymous visitor would
          otherwise meet a page of 401s rather than a login form
          (PHASE_03 §3.67, PHASE_05 AMENDMENT 4). */}
      <Route
        element={
          <RequireAuth>
            <Shell />
          </RequireAuth>
        }
      >
        <Route path="/play" element={<LobbyPage />} />
        {/* Spec 0018 — the Hall of Champions. */}
        <Route path="/hall" element={<HallPage />} />
        {/* Spec 0013 — the game on its own page: a refresh draws the game,
            never the lobby first. */}
        <Route path="/game" element={<GamePage />} />
        <Route path="/watch/:roomId" element={<WatchPage />} />
        <Route path="/decks" element={<DecksPage />} />
        <Route path="/account" element={<AccountPage />} />
        {/* Administrators only (spec 0244, Decision 107 S3): anybody else
            lands in the Lobby, with nothing of Admin fetched or shown; the
            API refuses them whatever they do (PHASE_07 §7.67). */}
        <Route
          path="/admin"
          element={
            <RequireAdmin>
              <AdminPage />
            </RequireAdmin>
          }
        />
        {/* Spec 0272 (Phase 13) -- the Deck Builder, every signed-in
            player since Gate A (spec 0282, Decision 158). */}
        <Route path="/deck-builder" element={<DeckBuilderPage />} />
      </Route>
      {/* Unlinked, signed-in only, and labelled synthetic on screen
          (BATTLEFIELD_RENDERING.md §6). Not a game: no match, no
          server traffic beyond the session check. */}
      <Route
        path="/dev/bench"
        element={
          <RequireAuth>
            <DevBenchPage />
          </RequireAuth>
        }
      />
      <Route
        path="/dev/board"
        element={
          <RequireAuth>
            <DevBoardPage />
          </RequireAuth>
        }
      />
      {/* Spec 0198 (Phase 12 Decision 68) -- the component catalog, beside
          the two above: unlinked, signed-in only, labelled "not a game". */}
      <Route
        path="/dev/catalog"
        element={
          <RequireAuth>
            <DevCatalogPage />
          </RequireAuth>
        }
      />
      {/* Spec 0273 -- the card search's measuring page: unlinked, administrators only, labelled "not a game". */}
      <Route
        path="/dev/search"
        element={
          <RequireAuth>
            <RequireAdmin>
              <DevSearchPage />
            </RequireAdmin>
          </RequireAuth>
        }
      />
      {/* Any other address. The SERVER serves index.html for every
          page-like path, so this is where an unknown one is answered:
          by going home, never by a page of its own. */}
      <Route path="*" element={<Home />} />
    </Routes>
  );
}
