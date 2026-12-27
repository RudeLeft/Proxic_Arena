// @vitest-environment jsdom

// Spec 0156 -- Link Discord and the move on Join voice (owner, by prompt,
// 2026-12-06): VOICE_YOU is read into the lobby state; your own room's Join
// voice moves you (no Discord window) only when linked and in Lobby or a
// table's channel, says "In voice" once there, opens Discord otherwise
// (not linked, not in voice, another channel), and after a failed move the
// next click opens Discord; a Ctrl+click never moves. The Account page's
// Discord panel: hidden until Discord is set up with its secret, Link
// Discord goes to Discord's page, linked shows your Discord name and
// picture and Unlink, and the return's word is said. Admin's box: the
// Client Secret (blank keeps it) and the redirect address.
// The browser spec (e2e/match-voice.spec.ts) drives the same for real.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountDiscord } from "../account/AccountDiscord";
import { DiscordPanel } from "../admin/AdminDiscord";
import { EMPTY_LOBBY, type LobbyState, type VoiceYou } from "./state";
import { reduceLobby } from "./reduce";
import { OwnRoomVoice, useOwnVoice } from "./LobbyVoice";
import { ownVoice, ownVoiceLine } from "./voice";

const ROOM = "room-1";
const URL = "https://discord.com/channels/100000000000000001/200000000000000009";

function lobbyWith(
  you: VoiceYou | null,
  tables: Record<string, string> = { [ROOM]: URL },
): LobbyState {
  return {
    ...EMPTY_LOBBY,
    voice: {
      available: true,
      lobbyUrl: "https://discord.com/channels/100000000000000001/200000000000000002",
      inviteUrl: null,
      live: true,
      people: [],
      tables,
    },
    voiceYou: you,
  };
}

const linked = (where: VoiceYou["where"], roomId: string | null = null): VoiceYou => ({
  linked: true,
  where,
  roomId,
});

let calls: { url: string; method: string; body?: unknown }[] = [];
let moveAnswer = "MOVED";

function json(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

beforeEach(() => {
  calls = [];
  moveAnswer = "MOVED";
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? "GET" });
      if (url === "/api/voice/move") return json({ result: moveAnswer });
      return json({ detail: "no" }, 404);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function settle() {
  for (let i = 0; i < 5; i += 1) await act(async () => Promise.resolve());
}

function Room({ lobby }: { lobby: LobbyState }) {
  const voice = useOwnVoice(lobby, ROOM, "Table 3");
  return (
    <div>
      <OwnRoomVoice voice={voice} />
      {voice.line && <p>{voice.line}</p>}
      {voice.failed && <p>failed</p>}
    </div>
  );
}

describe("VOICE_YOU", () => {
  it("is read into the lobby state; anything unknown reads as not in voice", () => {
    const state = reduceLobby(EMPTY_LOBBY, {
      type: "VOICE_YOU",
      you: { linked: true, where: "TABLE", roomId: ROOM },
    });
    expect(state.voiceYou).toEqual({ linked: true, where: "TABLE", roomId: ROOM });
    const odd = reduceLobby(EMPTY_LOBBY, { type: "VOICE_YOU", you: { linked: true, where: "x" } });
    expect(odd.voiceYou).toEqual({ linked: true, where: "NONE", roomId: null });
  });
});

describe("what your own room's Join voice does", () => {
  it("moves only a linked player in Lobby or a table's channel; opens Discord otherwise", () => {
    expect(ownVoice(lobbyWith(null), ROOM)?.mode).toBe("open");
    expect(ownVoice(lobbyWith({ linked: false, where: "NONE", roomId: null }), ROOM)?.mode).toBe(
      "open",
    );
    expect(ownVoice(lobbyWith(linked("NONE")), ROOM)?.mode).toBe("open");
    expect(ownVoice(lobbyWith(linked("OTHER")), ROOM)?.mode).toBe("open");
    expect(ownVoice(lobbyWith(linked("LOBBY")), ROOM)?.mode).toBe("move");
    expect(ownVoice(lobbyWith(linked("TABLE", "room-2")), ROOM)?.mode).toBe("move");
    expect(ownVoice(lobbyWith(linked("TABLE", null)), ROOM)?.mode).toBe("move");
    expect(ownVoice(lobbyWith(linked("TABLE", ROOM)), ROOM)?.mode).toBe("in");
    expect(ownVoice(lobbyWith(linked("LOBBY"), {}), ROOM)).toBeNull();
  });

  it("the line under the title says where you are, to a linked player only", () => {
    expect(ownVoiceLine(lobbyWith(linked("LOBBY")), ROOM, "Table 3", false)).toBe(
      "You're still in Lobby voice.",
    );
    expect(ownVoiceLine(lobbyWith(linked("TABLE", ROOM)), ROOM, "Table 3", false)).toBe(
      "You're in the voice chat for Table 3.",
    );
    expect(ownVoiceLine(lobbyWith(linked("OTHER")), ROOM, "Table 3", false)).toBeNull();
    expect(ownVoiceLine(lobbyWith(null), ROOM, "Table 3", false)).toBeNull();
  });

  it("in Lobby, a click asks the bot and opens no Discord window; then In voice", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    render(<Room lobby={lobbyWith(linked("LOBBY"))} />);
    expect(screen.getByText("You're still in Lobby voice.")).toBeTruthy();
    const link = screen.getByRole("link", { name: "Join Room Voice Chat" });
    expect(link.getAttribute("data-voice")).toBe("move");
    expect(link.getAttribute("href")).toBe(URL);
    // The link's own way (a new tab with the channel) is stopped: false means preventDefault ran.
    expect(fireEvent.click(link)).toBe(false);
    await settle();
    expect(calls).toEqual([{ url: "/api/voice/move", method: "POST" }]);
    expect(open).not.toHaveBeenCalled();
    expect(link.textContent).toContain("In Voice");
    expect(screen.getByText("You're in the voice chat for Table 3.")).toBeTruthy();
  });

  it("nothing is asked of the bot without a click", async () => {
    render(<Room lobby={lobbyWith(linked("LOBBY"))} />);
    await settle();
    expect(calls).toEqual([]);
  });

  it("a Ctrl+click keeps the link's own way and moves nobody", async () => {
    render(<Room lobby={lobbyWith(linked("LOBBY"))} />);
    fireEvent.click(screen.getByRole("link"), { ctrlKey: true });
    await settle();
    expect(calls).toEqual([]);
  });

  it("in another channel (or not linked), the click opens Discord as before and asks nothing", () => {
    vi.useFakeTimers();
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    render(<Room lobby={lobbyWith(linked("OTHER"))} />);
    const link = screen.getByRole("link");
    expect(link.getAttribute("data-voice")).toBe("open");
    fireEvent.click(link);
    vi.advanceTimersByTime(2_500);
    vi.useRealTimers();
    expect(calls).toEqual([]);
    expect(open).toHaveBeenCalledWith(URL, "_blank", "noopener,noreferrer");
  });

  it("a move that did not work says so, and the next click opens Discord", async () => {
    moveAnswer = "FAILED";
    render(<Room lobby={lobbyWith(linked("LOBBY"))} />);
    fireEvent.click(screen.getByRole("link"));
    await settle();
    expect(screen.getByText("failed")).toBeTruthy();
    expect(screen.getByRole("link").getAttribute("data-voice")).toBe("open");
    vi.useFakeTimers();
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    fireEvent.click(screen.getByRole("link"));
    vi.advanceTimersByTime(2_500);
    vi.useRealTimers();
    expect(calls.filter((c) => c.url === "/api/voice/move")).toHaveLength(1);
    expect(open).toHaveBeenCalled();
  });

  it("in the table's channel already: In voice, green", () => {
    render(<Room lobby={lobbyWith(linked("TABLE", ROOM))} />);
    const link = screen.getByRole("link");
    expect(link.textContent).toContain("In Voice");
    expect(link.className).toContain("pa-voice-btn-in");
    expect(link.getAttribute("data-voice")).toBe("in");
  });
});

describe("the Account page's Discord panel", () => {
  function account(view: unknown, path = "/account") {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string, init?: RequestInit) => {
        const method = init?.method ?? "GET";
        calls.push({ url, method });
        if (url === "/api/voice/link" && method === "GET") return json(view);
        if (url === "/api/voice/link" && method === "POST")
          return json({ url: "https://discord.com/oauth2/authorize?scope=identify&state=s" });
        if (url === "/api/voice/link" && method === "DELETE")
          return json({ available: true, linked: false });
        return json({}, 404);
      }),
    );
    render(
      <MemoryRouter initialEntries={[path]}>
        <AccountDiscord />
      </MemoryRouter>,
    );
  }

  it("is not there until Discord is set up with its Client Secret", async () => {
    account({ available: false, linked: false });
    await settle();
    expect(screen.queryByRole("heading", { name: "Discord" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Link Discord" })).toBeNull();
  });

  it("not linked: Link Discord goes to Discord's own page", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    account({ available: true, linked: false });
    await settle();
    expect(screen.getByTestId("discord-link-state").textContent).toBe("Not linked");
    fireEvent.click(screen.getByRole("button", { name: "Link Discord" }));
    await settle();
    expect(calls.at(-1)).toEqual({ url: "/api/voice/link", method: "POST" });
    expect(assign).toHaveBeenCalledWith(
      "https://discord.com/oauth2/authorize?scope=identify&state=s",
    );
  });

  it("linked: your Discord name and picture, and Unlink", async () => {
    account({ available: true, linked: true, name: "sam_plays", face: "/api/voice/link/face?v=1" });
    await settle();
    expect(screen.getByTestId("discord-link-state").textContent).toBe("Linked");
    expect(screen.getByText("sam_plays")).toBeTruthy();
    expect(document.querySelector("img")?.getAttribute("src")).toBe("/api/voice/link/face?v=1");
    fireEvent.click(screen.getByRole("button", { name: "Unlink" }));
    await settle();
    expect(calls.at(-1)).toEqual({ url: "/api/voice/link", method: "DELETE" });
    expect(screen.getByTestId("discord-link-state").textContent).toBe("Not linked");
  });

  it("a picture from anywhere but this server is not shown", async () => {
    account({ available: true, linked: true, name: "x", face: "https://cdn.discordapp.com/x.png" });
    await settle();
    expect(document.querySelector("img")).toBeNull();
  });

  it("Discord's return is said in words", async () => {
    account({ available: true, linked: false }, "/account?discord=taken");
    await settle();
    expect(document.querySelector(".pa-notice-bad")!.textContent).toContain(
      "already linked to another player",
    );
  });
});

describe("Admin's Discord box (spec 0156)", () => {
  it("the Client Secret: sent when typed, none when blank; the redirect address shown", async () => {
    const sent: unknown[] = [];
    const view = {
      keySaved: true,
      serverId: "1234567890123456789",
      inviteUrl: "",
      source: "ADMIN",
      status: { state: "CONNECTED" },
      secretSaved: false,
      redirectUrl: "https://proxic.example/api/voice/link/back",
    };
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: RequestInit) => {
        if (init?.method === "PUT") {
          sent.push(JSON.parse(init.body as string));
          return json({ ...view, secretSaved: true });
        }
        return json(view);
      }),
    );
    render(<DiscordPanel />);
    await settle();
    expect(screen.getByTestId("discord-redirect").textContent).toBe(
      "https://proxic.example/api/voice/link/back",
    );
    const secret = screen.getByLabelText<HTMLInputElement>("Client Secret");
    expect(secret.type).toBe("password");
    fireEvent.change(secret, { target: { value: " test-only-secret " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await settle();
    expect((sent.at(-1) as { clientSecret: string }).clientSecret).toBe("test-only-secret");
    expect(secret.value).toBe("");
    expect(secret.placeholder).toBe("Saved ✓ (hidden)");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await settle();
    expect((sent.at(-1) as { clientSecret: string | null }).clientSecret).toBeNull();
  });
});
