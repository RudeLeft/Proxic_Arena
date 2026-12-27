// The start-up chain, started together -- PHASE_11 P11-E5.
//
// With a session hint, a signed-in page's code, its data and the lobby
// connection start beside "who am I" (`/api/auth/me`) instead of after it,
// one after another (earlyPages.ts has the chain as it was).
//
// The hint is the CSRF cookie, the one cookie the page can read
// (AUTHENTICATION.md "Cookies"): the server sets it with the session and
// clears it at sign-out. It is only a hint. The page still draws nothing
// until "who am I" answers (AuthContext.tsx `RequireAuth`), so no wrong page
// flashes. And a stranger gets the sign-in files and nothing else (owner
// 2026-10-24): one who never signed in has no hint and asks for nothing
// more; one whose session ended elsewhere (the cookie outlives it) is
// refused each thing -- a 404 for a signed-in file, a 401 for the data,
// the lobby connection closed with "authentication required" -- and each
// costs a refusal's few bytes, kept by nobody.
//
// How each start is safe with a wrong hint:
// - Code: each script is asked with `<link rel="modulepreload">`, each
//   style with `<link rel="preload" as="style">` -- the browser's own
//   preloads, which the lazy import in routes.tsx and Vite's style link then
//   use, one download each. Chosen by measuring each way in both engines
//   (RUN, 2026-11-22; PHASE_11 "As built: P11-E5"): a `fetch()` into the
//   cache is downloaded twice by WebKit and fetched again on its reloads; a
//   failed `preload as=script` is remembered by Chromium and a failed
//   `preload as=style` by WebKit, so after signing in the shell would never
//   load or never be styled; a failed modulepreload is remembered by
//   neither. So scripts start on the hint, and styles once "who am I" says
//   signed in (`whoAnswered`), when no refusal can be remembered.
// - Data is asked once and handed to the first reader of that address
//   within FRESH_MS (firstReads.ts `primedFetch`), and only before the player's first
//   click or key: after that, a read may follow something they did (a room
//   made, a deck deleted), and must be asked afresh. Unread, it is dropped.
// - The lobby connection's messages are kept until the shell takes it
//   (lobbySocket.ts `takeEarlySocket`), then replayed to it in order, so nothing said
//   before the shell's code arrived is lost.
// - Spec 0122 (P11-E12): on /game and /watch/<room> the game's own
//   connection starts here too, at an address where the server says which
//   game (`/ws/matches/current`, `/ws/matches/watch/<room>`). Its events are
//   kept with the times they arrived, handed to the game screen once
//   (gameSocket.ts `takeEarlyGame`), and applied only once its hello names the page's game;
//   otherwise the page opens its own connection, as before.

import { csrfToken, type AuthUser } from "../account/auth";
import { earlyPageFor } from "./earlyPages";
import { dropStyles, startPageFiles, startStyles } from "./filesAhead";
import { dropFirstReads, prime, WHO_AM_I } from "./firstReads";
import { endEarlyGame, openEarlyGame } from "./gameSocket";
import { endEarlySocket, openEarlySocket } from "./lobbySocket";

/**
 * Start what the page at [path] needs, beside "who am I". Nothing without
 * the hint. Called by main.tsx before the first draw (`who`: "who am I"
 * itself is asked first, for everybody -- the one question every page asks
 * anyway, so a stranger asks nothing more -- ahead of the files, which on a
 * link of six connections at a time would otherwise queue in front of it),
 * and by signing in (the session is then certain).
 */
export function startEarly(
  path: string,
  opts: { who?: boolean; socket?: boolean; certain?: boolean } = {},
): void {
  if (opts.who) prime(WHO_AM_I);
  if (!csrfToken()) return;
  const page = earlyPageFor(path);
  if (!page) return;
  for (const address of page.data(path)) prime(address);
  // Spec 0122 -- the game's connection FIRST, then the lobby's. A browser
  // opens one WebSocket to a host at a time (RFC 6455 4.1: a second waits
  // until the first is open; RUN 2026-11-27, Chromium, not Playwright's
  // WebKit): with the lobby's first, the game's waited for it and a reload
  // gained nothing. On the game page the table is what the player waits for.
  const game = page.game?.(path);
  if (game && opts.socket !== false) openEarlyGame(game.path, game.watching);
  if (page.shell && opts.socket !== false) openEarlySocket(endEarly);
  startPageFiles(page.path);
  if (opts.certain) startStyles();
}

/**
 * "Who am I" answered: an administrator's page asks for its own lists now
 * (they are refused to a player, so never on the hint alone); somebody not
 * signed in drops everything started.
 */
export function whoAnswered(user: AuthUser | null, path: string, search = ""): void {
  if (!user) {
    endEarly();
    return;
  }
  startStyles();
  const page = earlyPageFor(path);
  if (user.role === "ADMIN") for (const address of page?.adminData?.(search) ?? []) prime(address);
}

/**
 * P11-E7/E8 -- a move inside the app (a header link): the page's data is
 * asked now, beside its code, not after the code has arrived. The click
 * that made the move came before this, so the answers follow it (the rule
 * above: never one read before the player's last act), and the page takes
 * them as it opens (`primedFetch`). [user] is the one signed in.
 */
export function startVisit(path: string, search: string, user: AuthUser): void {
  const page = earlyPageFor(path);
  if (!page) return;
  for (const address of page.data(path)) prime(address);
  if (user.role === "ADMIN") for (const address of page.adminData?.(search) ?? []) prime(address);
}

/** Drop every early start: signed out, or nobody to take it. */
export function endEarly(): void {
  dropFirstReads();
  dropStyles();
  endEarlyGame();
  endEarlySocket();
}
