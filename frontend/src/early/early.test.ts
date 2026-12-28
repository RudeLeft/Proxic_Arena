// @vitest-environment jsdom

// PHASE_11 P11-E5 -- the start-up chain, started together. With a session
// hint a signed-in page's data, code and lobby connection start beside "who
// am I"; without one nothing more is asked than before (owner 2026-10-24: a
// stranger gets the sign-in files and nothing else).

import { readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { endEarly, startEarly, startVisit, whoAnswered } from "./early";
import { forgetAhead, preloadGame, gameNotStarted, gameStarting, preloadPages } from "./filesAhead";
import { FRESH_MS, WHO_AM_I, primedFetch } from "./firstReads";
import { lobbyUrl, takeEarlySocket } from "./lobbySocket";
import { TAKE_WITHIN_MS } from "./replay";
import {
  EARLY_PAGES,
  adminOverviewAddress,
  earlyFilesOf,
  earlyPageFor,
  type BuiltChunk,
} from "./earlyPages";
import { COMMON_SYMBOLS, commonPictures, symbolUrl } from "../battlefield/card/manaPictures";
import { EMPTY_LOBBY, type LobbyState, type RoomView } from "../lobby/state";
import { connectLobby } from "../lobby/connection";
import { reduceLobby } from "../lobby/reduce";
import { avatarOf } from "../lobby/lobbyView";
import type { AuthUser } from "../account/auth";

class FakeSocket extends EventTarget {
  static made: FakeSocket[] = [];
  readyState = 0;
  closed = false;
  sent: string[] = [];
  constructor(readonly url: string) {
    super();
    FakeSocket.made.push(this);
  }
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.closed = true;
  }
  opened() {
    this.readyState = 1;
    this.dispatchEvent(new Event("open"));
  }
  says(message: Record<string, unknown>) {
    this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(message) }));
  }
}

const asked: string[] = [];
const hint = (on: boolean) => {
  document.cookie = on
    ? "proxicarena_csrf=token; path=/"
    : "proxicarena_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
};
const user = (role: string): AuthUser => ({
  userId: "u-1",
  displayName: "Pat",
  role,
});

beforeEach(() => {
  asked.length = 0;
  FakeSocket.made = [];
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubGlobal(
    "fetch",
    vi.fn((input: string) => {
      asked.push(input);
      return Promise.resolve(new Response(JSON.stringify({ asked: input })));
    }),
  );
  document.head.innerHTML = `<script type="application/json" id="pa-early">${JSON.stringify({
    files: ["assets/shell.js", "assets/shell.css", "assets/lobby.js", "assets/hall.js"],
    pages: { "/play": [0, 1, 2], "/hall": [0, 1, 3] },
  })}</script>`;
});

afterEach(() => {
  endEarly();
  forgetAhead();
  hint(false);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a stranger", () => {
  it("asks who they are and nothing else, on every page", () => {
    hint(false);
    for (const path of ["/play", "/hall", "/admin", "/game", "/login", "/"]) {
      startEarly(path, { who: true });
    }
    expect(asked).toEqual([WHO_AM_I]);
    expect(FakeSocket.made).toHaveLength(0);
  });

  it("whose session ended elsewhere drops everything the hint started", async () => {
    hint(true);
    startEarly("/play", { who: true });
    expect(FakeSocket.made).toHaveLength(1);
    whoAnswered(null, "/play");
    expect(FakeSocket.made[0]!.closed).toBe(true);
    expect(takeEarlySocket(lobbyUrl())).toBeNull();
    // A primed answer is gone: the next reader asks afresh.
    await primedFetch("/api/decks");
    expect(asked.filter((a) => a === "/api/decks")).toHaveLength(2);
  });
});

describe("with the hint", () => {
  it("starts the page's data, its code and the lobby connection beside who am I", () => {
    hint(true);
    startEarly("/play", { who: true });
    expect(asked).toEqual([WHO_AM_I, "/api/rooms/current", "/api/matches/current", "/api/decks"]);
    expect(FakeSocket.made.map((s) => s.url)).toEqual([lobbyUrl()]);
    const links = () =>
      [...document.head.querySelectorAll("link")].map((l) => `${l.rel} ${l.getAttribute("href")}`);
    // Scripts at once, as modulepreloads; never fetched into the cache.
    expect(links()).toEqual(["modulepreload /assets/shell.js", "modulepreload /assets/lobby.js"]);
    // Styles once who am I says signed in: a refused style preload is remembered (WebKit).
    whoAnswered(user("PLAYER"), "/play");
    expect(links()).toEqual([
      "modulepreload /assets/shell.js",
      "modulepreload /assets/lobby.js",
      "preload /assets/shell.css",
    ]);
  });

  it("P11-E7/E8: the header pages' code is fetched ahead as preloads, each file once, no data", () => {
    preloadPages(["/play", "/hall"]);
    preloadPages(["/hall"]);
    const links = [...document.head.querySelectorAll("link")].map(
      (l) => `${l.rel} ${l.getAttribute("href")}`,
    );
    expect(links).toEqual([
      "modulepreload /assets/shell.js",
      "preload /assets/shell.css",
      "modulepreload /assets/lobby.js",
      "modulepreload /assets/hall.js",
    ]);
    expect(asked).toEqual([]);
    // Each link leaves once its file is in (WebKit measured slower on later
    // clicks while they stayed: PHASE_11 "As built: P11-E7 and P11-E8").
    for (const link of document.head.querySelectorAll("link"))
      link.dispatchEvent(new Event("load"));
    expect(document.head.querySelectorAll("link")).toHaveLength(0);
  });

  it("P11-E6: sitting in a room, the game's code then the common mana pictures go ahead one at a time, each once", async () => {
    document.head.innerHTML = `<script type="application/json" id="pa-early">${JSON.stringify({
      files: ["assets/shell.js", "assets/shell.css", "assets/game.js", "assets/board.css"],
      pages: { "/game": [0, 1, 2, 3] },
    })}</script>`;
    const links = () => [...document.head.querySelectorAll("link")];
    const said = (l: HTMLLinkElement) =>
      `${l.rel}${l.as ? ` ${l.as}` : ""} ${l.getAttribute("href")}`;
    const settle = () => new Promise((ok) => setTimeout(ok, 0));
    const done = preloadGame();
    const seen: string[] = [];
    // One link at a time: the next is asked once the one before is in.
    for (let step = 0; step < 4 + COMMON_SYMBOLS.length; step++) {
      await settle();
      expect(links(), `step ${step}: one file under way`).toHaveLength(1);
      const link = links()[0]!;
      seen.push(said(link));
      if (link.as === "image") {
        // A plain <img> asks with no crossorigin; a preload saying one
        // would not be the one it uses (a second download).
        expect(link.crossOrigin).toBeNull();
        expect(link.getAttribute("href")).toMatch(/sym_[0-9A-Z]+\.png$/);
      } else expect(link.crossOrigin).toBe("anonymous");
      link.dispatchEvent(new Event("load"));
      expect(links(), "taken out once in").toHaveLength(0);
    }
    await done;
    expect(seen).toEqual([
      "modulepreload /assets/shell.js",
      "preload style /assets/shell.css",
      "modulepreload /assets/game.js",
      "preload style /assets/board.css",
      ...COMMON_SYMBOLS.map((symbol) => `preload image ${symbolUrl(symbol)}`),
    ]);
    // Nothing is read: no data, only files.
    expect(asked).toEqual([]);
    // Once per page, and no file twice: sitting again, or the game's files
    // asked again another way, asks for nothing more.
    await preloadGame();
    preloadPages(["/game"]);
    expect(links()).toHaveLength(0);
  });

  it("P11-E6: once Start match is pressed nothing more is fetched ahead, mid-way or later", async () => {
    document.head.innerHTML = `<script type="application/json" id="pa-early">${JSON.stringify({
      files: ["assets/game.js", "assets/board.css", "assets/more.js"],
      pages: { "/game": [0, 1, 2] },
    })}</script>`;
    const hrefs = () =>
      [...document.head.querySelectorAll("link")].map((l) => l.getAttribute("href"));
    const done = preloadGame();
    await new Promise((ok) => setTimeout(ok, 0));
    expect(hrefs()).toEqual(["/assets/game.js"]);
    // Pressed while the first file is under way: it finishes; nothing follows
    // it, neither the rest of the code nor the pictures (they would share a
    // slow link with the start's own requests).
    gameStarting();
    document.head.querySelector("link")!.dispatchEvent(new Event("load"));
    await done;
    await new Promise((ok) => setTimeout(ok, 0));
    expect(hrefs()).toEqual([]);
    expect(asked).toEqual([]);
  });

  it("P11-E6: pressed before sitting long enough, nothing is fetched ahead at all", async () => {
    gameStarting();
    await preloadGame();
    expect(document.head.querySelectorAll("link")).toHaveLength(0);
  });

  it("P11-E6: a file that fails does not stop the rest", async () => {
    document.head.innerHTML = `<script type="application/json" id="pa-early">${JSON.stringify({
      files: ["assets/game.js", "assets/more.js"],
      pages: { "/game": [0, 1] },
    })}</script>`;
    const done = preloadGame();
    await new Promise((ok) => setTimeout(ok, 0));
    document.head.querySelector("link")!.dispatchEvent(new Event("error"));
    await vi.waitFor(() =>
      expect(document.head.querySelector('link[href="/assets/more.js"]')).not.toBeNull(),
    );
    document.head.querySelector('link[href="/assets/more.js"]')!.dispatchEvent(new Event("load"));
    for (let step = 0; step < COMMON_SYMBOLS.length; step++) {
      await vi.waitFor(() =>
        expect(document.head.querySelectorAll('link[href$=".png"]')).toHaveLength(1),
      );
      document.head.querySelector('link[href$=".png"]')!.dispatchEvent(new Event("load"));
    }
    await done;
  });

  it("a start the server refused: the rest is fetched ahead after all", async () => {
    document.head.innerHTML = `<script type="application/json" id="pa-early">${JSON.stringify({
      files: ["assets/game.js", "assets/more.js"],
      pages: { "/game": [0, 1] },
    })}</script>`;
    const link = () => document.head.querySelector("link");
    void preloadGame();
    await vi.waitFor(() => expect(link()?.getAttribute("href")).toBe("/assets/game.js"));
    gameStarting();
    link()!.dispatchEvent(new Event("load"));
    await new Promise((ok) => setTimeout(ok, 0));
    expect(link()).toBeNull();
    gameNotStarted();
    await vi.waitFor(() => expect(link()?.getAttribute("href")).toBe("/assets/more.js"));
  });

  it("a page's file that failed is asked for again the next time", () => {
    document.head.innerHTML = `<script type="application/json" id="pa-early">${JSON.stringify({
      files: ["assets/hall.js"],
      pages: { "/hall": [0] },
    })}</script>`;
    const links = () => document.head.querySelectorAll("link").length;
    preloadPages(["/hall"]);
    expect(links()).toBe(1);
    document.head.querySelector("link")!.dispatchEvent(new Event("error"));
    expect(links()).toBe(0);
    preloadPages(["/hall"]);
    expect(links()).toBe(1);
  });

  it("P11-E6: every common symbol has a picture file", () => {
    for (const symbol of COMMON_SYMBOLS) expect(commonPictures()).toContain(symbolUrl(symbol));
    expect(commonPictures()).toHaveLength(COMMON_SYMBOLS.length);
  });

  it("asks for no style when who am I says nobody", () => {
    hint(true);
    startEarly("/play", { who: true });
    whoAnswered(null, "/play");
    expect(document.head.querySelectorAll('link[rel="preload"]')).toHaveLength(0);
  });

  it("hands a primed answer to its first reader once, and never a stale one", async () => {
    vi.useFakeTimers();
    hint(true);
    startEarly("/hall");
    expect(asked.filter((a) => a === "/api/hall")).toHaveLength(1);
    await primedFetch("/api/hall");
    expect(asked.filter((a) => a === "/api/hall")).toHaveLength(1);
    await primedFetch("/api/hall");
    expect(asked.filter((a) => a === "/api/hall")).toHaveLength(2);

    endEarly();
    startEarly("/hall");
    vi.advanceTimersByTime(FRESH_MS + 1);
    await primedFetch("/api/hall");
    expect(asked.filter((a) => a === "/api/hall")).toHaveLength(4);
    // Only a GET is ever handed over.
    startEarly("/decks");
    await primedFetch("/api/decks", { method: "POST" });
    await primedFetch("/api/decks");
    expect(asked.filter((a) => a === "/api/decks")).toHaveLength(2);
  });

  it("hands nothing primed over once the player has clicked or typed", async () => {
    hint(true);
    startEarly("/play");
    window.dispatchEvent(new Event("pointerdown"));
    await primedFetch("/api/rooms/current");
    expect(asked.filter((a) => a === "/api/rooms/current")).toHaveLength(2);
    startEarly("/hall");
    window.dispatchEvent(new Event("keydown"));
    await primedFetch("/api/hall");
    expect(asked.filter((a) => a === "/api/hall")).toHaveLength(2);
  });

  it("asks an administrator's lists only once who am I says administrator", () => {
    hint(true);
    startEarly("/admin", { who: true });
    expect(asked.some((a) => a.startsWith("/api/admin/"))).toBe(false);
    whoAnswered(user("PLAYER"), "/admin");
    expect(asked.some((a) => a.startsWith("/api/admin/"))).toBe(false);
    whoAnswered(user("ADMIN"), "/admin");
    // P11-E7: the open tab's lists and the overview, not all seven.
    expect(asked.filter((a) => a.startsWith("/api/admin/"))).toEqual([
      "/api/admin/accounts",
      "/api/admin/invites",
      adminOverviewAddress(),
    ]);
  });

  it("P11-E7: an Admin tab by its address asks that tab's list and the overview", () => {
    hint(true);
    whoAnswered(user("ADMIN"), "/admin", "?tab=games");
    expect(asked.filter((a) => a.startsWith("/api/admin/"))).toEqual([
      "/api/admin/matches",
      adminOverviewAddress(),
    ]);
  });

  it("spec 0139: Server and checks by its address asks the overview and the checks, no list", () => {
    hint(true);
    whoAnswered(user("ADMIN"), "/admin", "?tab=server");
    expect(asked.filter((a) => a.startsWith("/api/admin/"))).toEqual([adminOverviewAddress()]);
    expect(asked.filter((a) => a === "/api/version" || a === "/api/system/status")).toEqual([
      "/api/version",
      "/api/system/status",
    ]);
  });

  it("spec 0139: Accounts reads neither the version nor the server's checks early", () => {
    hint(true);
    whoAnswered(user("ADMIN"), "/admin");
    expect(asked.filter((a) => a === "/api/version" || a === "/api/system/status")).toEqual([]);
  });

  it("P11-E7/E8: a header link asks its page's data with the click, an administrator's only for one", () => {
    hint(true);
    window.dispatchEvent(new Event("pointerdown"));
    startVisit("/hall", "", user("PLAYER"));
    startVisit("/admin", "", user("PLAYER"));
    expect(asked).toEqual(["/api/hall"]);
    startVisit("/admin", "", user("ADMIN"));
    expect(asked.filter((a) => a.startsWith("/api/admin/"))).toHaveLength(3);
  });

  it("a page outside the shell holds no lobby connection", () => {
    hint(true);
    startEarly("/status");
    startEarly("/join");
    startEarly("/login");
    expect(FakeSocket.made).toHaveLength(0);
  });

  it("lets an early connection nobody takes go", () => {
    vi.useFakeTimers();
    hint(true);
    startEarly("/play");
    vi.advanceTimersByTime(TAKE_WITHIN_MS);
    expect(FakeSocket.made[0]!.closed).toBe(true);
    expect(takeEarlySocket(lobbyUrl())).toBeNull();
  });
});

describe("the shell takes the early connection", () => {
  it("replays what it said before the shell's code came, in order, then passes the rest on", async () => {
    hint(true);
    startEarly("/play");
    const early = FakeSocket.made[0]!;
    // Said while the shell's code was still on its way.
    early.opened();
    early.says({ type: "HELLO", userId: "u-1" });
    early.says({ type: "PLAYERS", players: [{ userId: "u-2", displayName: "Sam" }] });

    let state: LobbyState = EMPTY_LOBBY;
    const socket = connectLobby(
      lobbyUrl(),
      (next) => {
        state = next(state);
      },
      FakeSocket as unknown as typeof WebSocket,
      { first: takeEarlySocket },
    );
    // One connection only: the early one.
    expect(FakeSocket.made).toHaveLength(1);
    await Promise.resolve();
    expect(state.connection).toBe("open");
    expect(state.players.map((p) => p.userId)).toEqual(["u-2"]);

    early.says({ type: "PLAYERS", players: [{ userId: "u-3", displayName: "Lee" }] });
    expect(state.players.map((p) => p.userId)).toEqual(["u-3"]);
    socket.send({ type: "ACTIVITY", away: false });
    expect(early.sent).toEqual([JSON.stringify({ type: "ACTIVITY", away: false })]);
    socket.close();
    expect(early.closed).toBe(true);
  });

  it("opens its own when there is none", () => {
    hint(false);
    startEarly("/play");
    connectLobby(lobbyUrl(), () => {}, FakeSocket as unknown as typeof WebSocket, {
      first: takeEarlySocket,
    });
    expect(FakeSocket.made).toHaveLength(1);
  });
});

describe("the build's list of each page's files", () => {
  const chunk = (fileName: string, more: Partial<BuiltChunk> = {}): BuiltChunk => ({
    fileName,
    isEntry: false,
    imports: [],
    moduleIds: [],
    css: [],
    ...more,
  });

  it("names each page's chunks and styles once, without the entry's", () => {
    const pages = EARLY_PAGES.flatMap((p) => p.modules);
    const chunks = [
      chunk("entry.js", { isEntry: true, imports: ["shared.js"], css: ["entry.css"] }),
      chunk("shared.js"),
      chunk("deep.js"),
      ...[...new Set(pages)].map((m) =>
        chunk(`${m}.js`, {
          moduleIds: [`C:\\app\\src\\${m.replace(/\//g, "\\")}`],
          imports: ["shared.js", "deep.js"],
          css: m === "shell/Shell.tsx" ? ["shell.css"] : [],
        }),
      ),
    ];
    const built = earlyFilesOf(chunks);
    const of = (path: string) => (built.pages[path] ?? []).map((i) => built.files[i]);
    expect(of("/play")).toEqual([
      "shell/Shell.tsx.js",
      "shell.css",
      "deep.js",
      "lobby/LobbyPage.tsx.js",
    ]);
    expect(of("/status")).toEqual([]);
    expect(new Set(built.files).size).toBe(built.files.length);
    expect(built.files).not.toContain("entry.js");
    expect(built.files).not.toContain("shared.js");
  });

  it("covers every page routes.tsx loads lazily", () => {
    const routes = readFileSync(join(__dirname, "..", "shell/routes.tsx"), "utf8");
    const lazy = [...routes.matchAll(/lazyPage\(\(\) => import\("(\.\.?\/[\w/]+)"\)/g)]
      .map((m) => `${posix.join("shell", m[1]!)}.tsx`)
      // The dev pages (/dev/board, /dev/bench, spec 0198's /dev/catalog, spec 0273's /dev/search) load nothing early.
      .filter(
        (m) =>
          !m.startsWith("battlefield/dev/") &&
          !m.startsWith("battlefield/catalog/Dev") &&
          !m.startsWith("search/Dev"),
      );
    const listed = new Set(EARLY_PAGES.flatMap((p) => p.modules));
    expect(lazy.length).toBeGreaterThan(5);
    for (const module of lazy) expect(listed, module).toContain(module);
    for (const path of ["/play", "/hall", "/decks", "/account", "/admin", "/game"])
      expect(routes, path).toContain(`path="${path}"`);
    expect(earlyPageFor("/")?.path).toBe("/play");
    expect(earlyPageFor("/watch/r-1")?.data("/watch/r-1")).toEqual(["/api/matches/watch/r-1"]);
    expect(earlyPageFor("/login")).toBeNull();
    expect(routes).not.toContain("/status");
    expect(earlyPageFor("/status")).toBeNull();
  });
});

describe("a room's seats say their faces (owner 2026-11-22)", () => {
  const room = (avatar: string | null | undefined): RoomView => ({
    roomId: "r-1",
    name: "Pat's room",
    hostUserId: "u-1",
    presetId: "OPEN_FORMAT_1V1",
    desiredPlayerCount: 2,
    status: "OPEN",
    revision: 1,
    everyoneReady: false,
    members: [
      {
        userId: "u-2",
        displayName: "Sam",
        seatNumber: 2,
        ready: false,
        isHost: false,
        deckSelected: false,
        selectedDeckId: null,
        selectedDeckName: null,
        ...(avatar === undefined ? {} : { avatar }),
      },
    ],
  });

  it("draws the other seat's own face before the players list lands, and the list wins after", () => {
    expect(avatarOf({ ...EMPTY_LOBBY, room: room("avatar-07") }, "u-2")).toBe("avatar-07");
    expect(avatarOf({ ...EMPTY_LOBBY, room: room(null) }, "u-2")).toBeNull();
    const listed = {
      ...EMPTY_LOBBY,
      room: room("avatar-07"),
      players: [{ userId: "u-2", displayName: "Sam", avatar: "avatar-09" }],
    };
    expect(avatarOf(listed, "u-2")).toBe("avatar-09");
  });

  it("reads a seat's face as the room data says it: a name, the default (null), or not said", () => {
    const seat = (userId: string, more: Record<string, unknown>) => ({
      userId,
      displayName: userId,
      ...more,
    });
    const next = reduceLobby(EMPTY_LOBBY, {
      type: "ROOM",
      room: {
        roomId: "r-1",
        hostUserId: "a",
        members: [
          seat("a", { avatar: "avatar-07" }),
          seat("b", { avatar: null }),
          seat("c", {}),
          seat("d", { avatar: "not-one-of-ours" }),
        ],
      },
    });
    const faces = next.room?.members.map((m) => ("avatar" in m ? m.avatar : "unsaid"));
    expect(faces).toEqual(["avatar-07", null, "unsaid", null]);
  });
});
