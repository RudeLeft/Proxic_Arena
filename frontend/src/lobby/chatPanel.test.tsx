// @vitest-environment jsdom

// The chat follows its newest line however many it holds, an emoji that does
// not fit is not added, and an edit that cannot be sent keeps its words.

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ChatPanel } from "./LobbyChat";
import { EMPTY_LOBBY, type LobbyState } from "./state";
import { LOBBY_CHAT_LINES, MAX_CHAT_LENGTH } from "./chat";
import { reduceLobby } from "./reduce";

const line = (n: number) => ({
  type: "CHAT",
  messageId: `l-${n}`,
  from: { userId: "u-pat", displayName: "Pat" },
  text: `line ${n}`,
  sentAt: "2026-12-06T21:10:00Z",
});
const panel = (lobby: LobbyState) => (
  <ChatPanel lobby={lobby} me="u-me" onSay={() => {}} onReact={() => {}} />
);

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(4_000);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(400);
});
afterEach(() => vi.restoreAllMocks());

it("a full chat scrolls to a new line, and stays put for somebody reading further up", () => {
  let lobby: LobbyState = { ...EMPTY_LOBBY, connection: "open" };
  for (let n = 1; n <= LOBBY_CHAT_LINES; n++) lobby = reduceLobby(lobby, line(n));
  const view = render(panel(lobby));
  const log = document.querySelector<HTMLElement>(".pa-chat-log")!;
  log.scrollTop = 3_600;
  lobby = reduceLobby(lobby, line(101));
  view.rerender(panel(lobby));
  expect(log.scrollTop).toBe(4_000);

  log.scrollTop = 1_000;
  fireEvent.scroll(log);
  view.rerender(panel(reduceLobby(lobby, line(102))));
  expect(log.scrollTop).toBe(1_000);
});

it("a letter typed does not draw the messages again", () => {
  let read = 0;
  const lobby = reduceLobby({ ...EMPTY_LOBBY, connection: "open" }, line(1));
  const chat = lobby.chat.map((l) => ({
    ...l,
    get text() {
      read += 1;
      return "Good game";
    },
  }));
  render(panel({ ...lobby, chat }));
  expect(screen.getByText("Good game")).toBeTruthy();
  const before = read;
  const box = screen.getByPlaceholderText<HTMLInputElement>("Type a message…");
  fireEvent.change(box, { target: { value: "w" } });
  fireEvent.change(box, { target: { value: "we" } });
  expect(box.value).toBe("we");
  expect(read).toBe(before);
});

it("an emoji past the longest message is not added, whole or in half", () => {
  render(panel({ ...EMPTY_LOBBY, connection: "open" }));
  const box = screen.getByPlaceholderText<HTMLInputElement>("Type a message…");
  const full = "a".repeat(MAX_CHAT_LENGTH - 1);
  fireEvent.change(box, { target: { value: full } });
  box.setSelectionRange(full.length, full.length);
  fireEvent.click(document.querySelector(".pa-emoji-toggle")!);
  fireEvent.click(document.querySelector(".pa-emoji")!);
  expect(box.value).toBe(full);
});

it("an edit made while the connection is down keeps its words until they can be sent", () => {
  const onEdit = vi.fn();
  const mine = { ...line(1), from: { userId: "u-me", displayName: "RudeLeft" } };
  const draw = (connection: LobbyState["connection"]) => (
    <ChatPanel
      lobby={reduceLobby({ ...EMPTY_LOBBY, connection }, mine)}
      me="u-me"
      onSay={() => {}}
      onReact={() => {}}
      onEdit={onEdit}
    />
  );
  const editor = () => document.querySelector<HTMLInputElement>(".pa-chat-edit");
  const view = render(draw("open"));
  fireEvent.click(document.querySelectorAll(".pa-chat-tool")[1]!);
  fireEvent.change(editor()!, { target: { value: "new words" } });
  view.rerender(draw("reconnecting"));
  fireEvent.keyDown(editor()!, { key: "Enter" });
  expect(editor()?.value).toBe("new words");
  expect(onEdit).not.toHaveBeenCalled();
  view.rerender(draw("open"));
  fireEvent.keyDown(editor()!, { key: "Enter" });
  expect(onEdit).toHaveBeenCalledWith("l-1", "new words");
  expect(editor()).toBeNull();
});
