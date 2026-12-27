// @vitest-environment jsdom

// Spec 0155 -- the Voice Chat box and the Join voice buttons, from a VOICE
// message: hidden when Discord is not set up or down, "Voice list
// unavailable" with the button still there when only the live list is down,
// "No players connected." when empty, in the order they came in, three listed
// and then the faces strip ("See all 11", spec 0257), opened into the whole
// list and folded again, every face the Players box's Avatar at ICON, and the
// big Discord-blue button opening the Lobby channel. The browser spec
// (e2e/match-voice.spec.ts) drives the same against a stand-in Discord.

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { discordLine } from "../admin/discordSettings";
import { EMPTY_LOBBY, type VoiceInfo } from "./state";
import { asVoice } from "./readMessages";
import { reduceLobby } from "./reduce";
import { ICON } from "../ui/pictureSizes";
import { JoinVoice, LobbyVoice } from "./LobbyVoice";
import { SHOWN, tableVoiceUrl, voiceCount, voiceFold } from "./voice";

afterEach(cleanup);

const LOBBY_URL = "https://discord.com/channels/100000000000000001/200000000000000002";

function person(n: number) {
  return {
    id: `3000000000000000${n}`,
    name: `Person ${n}`,
    face: `/api/voice/faces/3000000000000000${n}?v=1`,
  };
}

function voice(people = 0, extra: Partial<VoiceInfo> = {}): VoiceInfo {
  return {
    available: true,
    lobbyUrl: LOBBY_URL,
    inviteUrl: null,
    live: true,
    people: Array.from({ length: people }, (_, i) => person(i + 10)),
    tables: {},
    ...extra,
  };
}

describe("the VOICE message", () => {
  it("is read into the lobby state, and only Discord links and this server's pictures are kept", () => {
    const state = reduceLobby(EMPTY_LOBBY, {
      type: "VOICE",
      voice: {
        available: true,
        lobbyUrl: LOBBY_URL,
        inviteUrl: "https://discord.gg/proxic",
        live: true,
        people: [
          { id: "1", name: "cory_mtg", face: "/api/voice/faces/1?v=a" },
          { id: "2", name: "evil", face: "https://elsewhere.example/x.png" },
        ],
        tables: [
          { roomId: "room-1", url: "https://discord.com/channels/1/2" },
          { roomId: "room-2", url: "javascript:alert(1)" },
        ],
      },
    });
    expect(state.voice?.available).toBe(true);
    expect(state.voice?.inviteUrl).toBe("https://discord.gg/proxic");
    expect(state.voice?.people.map((p) => p.name)).toEqual(["cory_mtg"]);
    expect(state.voice?.tables).toEqual({ "room-1": "https://discord.com/channels/1/2" });
  });

  it("is not available without a Lobby link", () => {
    expect(asVoice({ available: true, lobbyUrl: "http://discord.com/x" })?.available).toBe(false);
    expect(asVoice(null)).toBeNull();
  });
});

describe("the list's order and fold", () => {
  it("keeps the order they came in", () => {
    const four = [person(4), person(1), person(3), person(2)];
    expect(voiceFold(four, true).listed.map((p) => p.name)).toEqual([
      "Person 4",
      "Person 1",
      "Person 3",
      "Person 2",
    ]);
  });

  it("lists three, then folds the rest into the strip; opened, everybody", () => {
    const eleven = voice(11).people;
    const folded = voiceFold(eleven, false);
    expect(folded.listed).toHaveLength(SHOWN);
    expect(folded.folded).toHaveLength(8);
    expect(voiceFold(eleven, true).listed).toHaveLength(11);
    expect(voiceFold(eleven.slice(0, 3), false).folded).toHaveLength(0);
    expect(voiceCount([])).toBe("empty");
    expect(voiceCount(eleven)).toBe("11 in voice");
  });
});

describe("the Voice Chat box", () => {
  it("is not there when Discord is not set up, or is down", () => {
    const { container, rerender } = render(<LobbyVoice voice={null} />);
    expect(container.innerHTML).toBe("");
    rerender(<LobbyVoice voice={voice(3, { available: false })} />);
    expect(container.innerHTML).toBe("");
  });

  it("with nobody in voice says so, and the button opens the Lobby channel in Discord", () => {
    render(<LobbyVoice voice={voice(0)} />);
    const box = screen.getByRole("heading", { name: "Voice Chat" }).closest("section")!;
    expect(within(box).getByText("empty")).toBeTruthy();
    expect(within(box).getByText("No players connected.")).toBeTruthy();
    const join = within(box).getByRole("link", { name: /Join Lobby Voice Chat/ });
    expect(join.getAttribute("href")).toBe(LOBBY_URL);
    expect(join.getAttribute("target")).toBe("_blank");
    expect(join.getAttribute("rel")).toContain("noopener");
    expect(within(box).getByText("Opens in Discord")).toBeTruthy();
  });

  it("lists three people with their faces at the Players box's size", () => {
    render(<LobbyVoice voice={voice(3)} />);
    const box = screen.getByRole("heading", { name: "Voice Chat" }).closest("section")!;
    expect(within(box).getByText("3 in voice")).toBeTruthy();
    const rows = within(box).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual(["Person 10", "Person 11", "Person 12"]);
    for (const row of rows) {
      const face = row.querySelector("img")!;
      expect(face.getAttribute("width")).toBe(String(ICON));
      expect(face.getAttribute("src")).toMatch(/^\/api\/voice\/faces\//);
      expect(face.className).toBe("pa-avatar");
    }
    expect(within(box).queryByRole("button")).toBeNull();
  });

  it("folds eleven into three and a faces strip, opens to all eleven, and folds again", () => {
    render(<LobbyVoice voice={voice(11)} />);
    const box = screen.getByRole("heading", { name: "Voice Chat" }).closest("section")!;
    expect(within(box).getAllByRole("listitem")).toHaveLength(3);
    // Spec 0257 (F-0257-F): the whole count, never "more".
    const strip = within(box).getByRole("button", { name: "See All 11" });
    expect(strip.textContent).toBe("See All 11");
    const faces = strip.querySelectorAll("img");
    expect(faces).toHaveLength(4);
    for (const face of faces) expect(face.getAttribute("width")).toBe(String(ICON));

    fireEvent.click(strip);
    expect(within(box).getAllByRole("listitem")).toHaveLength(11);
    expect(box.querySelector(".pa-voice-list-open")).not.toBeNull();
    const fewer = within(box).getByRole("button", { name: "Show Fewer" });
    fireEvent.click(fewer);
    expect(within(box).getAllByRole("listitem")).toHaveLength(3);
  });

  it("says Voice list unavailable when the live list is down, and the button still works", () => {
    render(<LobbyVoice voice={voice(3, { live: false })} />);
    const box = screen.getByRole("heading", { name: "Voice Chat" }).closest("section")!;
    expect(within(box).getByText("Voice list unavailable")).toBeTruthy();
    expect(within(box).queryAllByRole("listitem")).toHaveLength(0);
    expect(
      within(box)
        .getByRole("link", { name: /Join Lobby Voice Chat/ })
        .getAttribute("href"),
    ).toBe(LOBBY_URL);
  });

  it("offers the invitation into the server when there is one", () => {
    render(<LobbyVoice voice={voice(0, { inviteUrl: "https://discord.gg/proxic" })} />);
    const invite = screen.getByRole("link", { name: "Join the Proxic Discord Server" });
    expect(invite.getAttribute("href")).toBe("https://discord.gg/proxic");
  });
});

describe("Join voice", () => {
  it("opens the room's own channel, and is not there without one", () => {
    const lobby = reduceLobby(EMPTY_LOBBY, {
      type: "VOICE",
      voice: {
        available: true,
        lobbyUrl: LOBBY_URL,
        live: true,
        people: [],
        tables: [{ roomId: "r1", url: "https://discord.com/channels/1/9" }],
      },
    });
    expect(tableVoiceUrl(lobby, "r1")).toBe("https://discord.com/channels/1/9");
    expect(tableVoiceUrl(lobby, "r2")).toBeNull();
    expect(
      tableVoiceUrl({ ...lobby, voice: { ...lobby.voice!, available: false } }, "r1"),
    ).toBeNull();

    const { container, rerender } = render(<JoinVoice url={tableVoiceUrl(lobby, "r1")} />);
    const link = screen.getByRole("link", { name: "Join Room Voice Chat" });
    expect(link.getAttribute("href")).toBe("https://discord.com/channels/1/9");
    expect(link.textContent).toBe("Join Room Voice Chat");
    rerender(<JoinVoice url={tableVoiceUrl(lobby, "r2")} />);
    expect(container.innerHTML).toBe("");
  });
});

describe("Admin's Discord line", () => {
  it("says connected, not set up, or the problem, and keeps the last error", () => {
    expect(discordLine(undefined).state[0]).toBe("Not set up");
    expect(discordLine({ state: "NOT_SET_UP" }).state).toEqual(["Not set up", "plain"]);
    const now = Date.parse("2026-12-05T20:10:00Z");
    const connected = discordLine(
      {
        state: "CONNECTED",
        lastError: "Discord answered 503.",
        lastErrorAt: "2026-12-05T20:05:00Z",
      },
      now,
    );
    expect(connected.state).toEqual(["Connected", "ok"]);
    expect(connected.value).toBe(
      "Lobby voice and table channels are working. Last error 5 minutes ago: Discord answered 503.",
    );
    const problem = discordLine({
      state: "PROBLEM",
      detail: "Discord refused the bot's key (PROXIC_DISCORD_BOT_TOKEN).",
    });
    expect(problem.state).toEqual(["Problem", "bad"]);
    expect(problem.value).toContain("refused the bot's key");
  });
});
