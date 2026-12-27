// @vitest-environment jsdom

// Spec 0157 (owner, by prompt, 2026-12-06; canvas
// lobby-voice-chat-words-hourglass) -- the Voice Chat box's headset badge in
// front of its title and a button with no icon, JOIN LOBBY VOICE CHAT /
// "Opens in Discord", "No players connected."; the lobby Chat's gold bubble
// badge (the game's chat without it) and "No messages posted."; a room's
// JOIN ROOM VOICE CHAT; hourglass B with gradients of its own in every copy.
// Every label on one line is the browser's to measure (e2e/oneLine.ts, from
// match-voice.spec.ts and pages0140.spec.ts).

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EMPTY_LOBBY, type VoiceInfo } from "./lobby";
import { JoinVoice, LobbyVoice } from "./LobbyVoice";
import { ChatPanel } from "./LobbyChat";
import { Hourglass } from "../ui/Hourglass";

afterEach(cleanup);

const LOBBY_URL = "https://discord.com/channels/100000000000000001/200000000000000002";
const voice: VoiceInfo = {
  available: true,
  lobbyUrl: LOBBY_URL,
  inviteUrl: null,
  live: true,
  people: [],
  tables: {},
};

describe("spec 0157 -- the Voice Chat box", () => {
  it("has the blue headset badge before its title, and the button no icon", () => {
    render(<LobbyVoice voice={voice} />);
    const box = screen.getByRole("heading", { name: "Voice Chat" }).closest("section")!;
    const title = box.querySelector("h2")!;
    const badge = title.firstElementChild!;
    expect(badge.className).toBe("pa-title-badge pa-title-badge-voice");
    expect(badge.querySelector("svg path")!.getAttribute("fill")).toBe("#ffffff");
    expect(title.textContent).toBe("Voice Chat");
    expect(box.querySelector(".pa-voice-speaker")).toBeNull();
    const join = within(box).getByRole("link", { name: /Join Lobby Voice Chat/ });
    expect(join.querySelector("svg")).toBeNull();
    expect(join.querySelector(".pa-voice-join-title")!.textContent).toBe("Join Lobby Voice Chat");
    expect(join.querySelector(".pa-voice-join-sub")!.textContent).toBe("Opens in Discord");
    expect(within(box).getByText("No players connected.")).toBeTruthy();
  });

  it("a room's button says Join Room Voice Chat", () => {
    render(<JoinVoice url="https://discord.com/channels/1/9" />);
    const link = screen.getByRole("link", { name: "Join Room Voice Chat" });
    expect(link.textContent).toBe("Join Room Voice Chat");
  });
});

describe("spec 0157 -- the lobby Chat", () => {
  const panel = (look: "page" | "game") =>
    render(
      <ChatPanel
        lobby={EMPTY_LOBBY}
        me={null}
        onSay={() => {}}
        onReact={() => {}}
        lines={[]}
        look={look}
      />,
    );

  it("on a page: the gold bubble badge before Chat, and No messages posted.", () => {
    panel("page");
    const chat = screen.getByRole("heading", { name: "Chat" }).closest("section")!;
    const badge = chat.querySelector("h2")!.firstElementChild!;
    expect(badge.className).toBe("pa-title-badge pa-title-badge-chat");
    expect(badge.querySelector("svg path")!.getAttribute("fill")).toBe("#f0c477");
    expect(within(chat).getByText("No messages posted.")).toBeTruthy();
  });

  it("the game's chat window is unchanged: no badge", () => {
    panel("game");
    const chat = screen.getByRole("heading", { name: "Chat" }).closest("section")!;
    expect(chat.querySelector(".pa-title-badge")).toBeNull();
    expect(chat.querySelector("h2")!.children).toHaveLength(0);
  });
});

describe("spec 0157 -- hourglass B", () => {
  it("every copy's fills point at its own gradients, never another copy's", () => {
    const { container } = render(
      <>
        <Hourglass size={17} />
        <Hourglass />
        <Hourglass />
      </>,
    );
    const svgs = [...container.querySelectorAll("svg")];
    expect(svgs).toHaveLength(3);
    const ids = svgs.flatMap((svg) => [...svg.querySelectorAll("linearGradient")].map((g) => g.id));
    expect(ids).toHaveLength(9);
    expect(new Set(ids).size).toBe(9);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9]+$/);
    for (const svg of svgs) {
      const own = new Set([...svg.querySelectorAll("linearGradient")].map((g) => g.id));
      const used = [...svg.querySelectorAll("path")]
        .flatMap((p) => [p.getAttribute("fill"), p.getAttribute("stroke")])
        .filter((v): v is string => !!v && v.startsWith("url("))
        .map((v) => v.slice(5, -1));
      expect(new Set(used)).toEqual(own);
    }
    expect(svgs[0]!.getAttribute("width")).toBe("17");
  });
});
