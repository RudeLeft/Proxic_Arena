// @vitest-environment jsdom

// Spec 0158 (owner, by prompt, 2026-12-06) -- the chat is kept, and you can
// edit or delete your own messages, in look A (compact rows).
//
// F-0158-A: the kept history a page is sent on connect fills the lobby's or
// the game's chat, and none of it is "new" after a refresh; a reconnect's
// missed line is.
// F-0158-B: edits and deletes land on the list the server names; a deleted
// line has no words and no reactions.
// F-0158-C: the toolbar: edit and delete on your own lines only, delete on
// anybody's for an administrator; editing in place (Enter saves, Esc
// cancels); delete asks once; "(edited)" and "Message deleted".

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatPanel } from "./LobbyChat";
import { EMPTY_LOBBY, reduceLobby, type LobbyState } from "./lobby";
import { unreadAfter } from "./lobbyView";

const me = { userId: "u-me", displayName: "RudeLeft" };
const pat = { userId: "u-pat", displayName: "Pat" };

const kept = (id: string, who = pat, text = `line ${id}`, extra: Record<string, unknown> = {}) => ({
  messageId: id,
  from: who,
  text,
  sentAt: `2026-12-06T21:1${id.length}:00Z`,
  ...extra,
});
const history = (lines: unknown[], extra: Record<string, unknown> = {}) => ({
  type: "CHAT_HISTORY",
  lines,
  ...extra,
});

afterEach(() => {
  cleanup();
  Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
});

describe("F-0158-A: the kept history", () => {
  it("fills the lobby's chat on a new page, all of it seen already, and says whether you moderate", () => {
    const state = reduceLobby(
      EMPTY_LOBBY,
      history(
        [
          kept("a", pat, "anyone up?", { reactions: { "👍": ["u-me"], "🍕": ["u-pat"] } }),
          kept("b", me, "me!", { editedAt: "2026-12-06T21:20:00Z" }),
          { messageId: "c", from: pat, sentAt: "2026-12-06T21:21:00Z", deleted: true },
        ],
        { moderator: true },
      ),
    );
    expect(state.chat.map((l) => [l.id, l.text, l.old])).toEqual([
      ["a", "anyone up?", true],
      ["b", "me!", true],
      ["c", "", true],
    ]);
    expect(state.chat[0]!.reactions).toEqual({ "👍": ["u-me"] }); // only the six
    expect(state.chat[1]!.editedAt).toBe("2026-12-06T21:20:00Z");
    expect(state.chat[2]!.deleted).toBe(true);
    expect(state.chatModerator).toBe(true);
    // Nothing kept is unread: not the history, not even from nobody-seen.
    expect(unreadAfter(state.chat, null, me.userId)).toEqual([]);
    expect(reduceLobby(state, history([])).chatModerator).toBe(false);
  });

  it("a reconnect keeps what the page had; a line it missed while cut off is new", () => {
    let state = reduceLobby(EMPTY_LOBBY, history([kept("a")]));
    state = reduceLobby(state, { type: "CHAT", ...kept("bb", pat, "live") });
    expect(state.chat.map((l) => l.old ?? false)).toEqual([true, false]);
    state = reduceLobby(
      state,
      history([kept("a"), kept("bb", pat, "live"), kept("ccc", pat, "while you were away")]),
    );
    expect(state.chat.map((l) => [l.id, l.old ?? false])).toEqual([
      ["a", true],
      ["bb", false],
      ["ccc", false],
    ]);
    expect(unreadAfter(state.chat, "a", me.userId).map((l) => l.id)).toEqual(["bb", "ccc"]);
  });

  it("a game's history goes to the game's chat, and an empty one empties it", () => {
    let state = reduceLobby(EMPTY_LOBBY, history([kept("g", pat, "gl hf")], { scope: "game" }));
    expect(state.gameChat.map((l) => l.text)).toEqual(["gl hf"]);
    expect(state.chat).toEqual([]);
    state = reduceLobby(state, history([], { scope: "game" }));
    expect(state.gameChat).toEqual([]);
  });
});

describe("F-0158-B: edits and deletes", () => {
  const start = (scope?: string) =>
    reduceLobby(
      EMPTY_LOBBY,
      history([kept("a", me, "hi", { reactions: { "😂": ["u-pat"] } })], scope ? { scope } : {}),
    );

  it("new words, marked edited, on the list the server names", () => {
    const state = reduceLobby(start(), {
      type: "CHAT_EDITED",
      lineId: "a",
      text: "hi all",
      editedAt: "2026-12-06T21:30:00Z",
    });
    expect(state.chat[0]).toMatchObject({ text: "hi all", editedAt: "2026-12-06T21:30:00Z" });
    // A game's edit never touches the lobby's line with that id.
    expect(
      reduceLobby(start(), { type: "CHAT_EDITED", lineId: "a", text: "x", scope: "game" }),
    ).toEqual(start());
  });

  it("a deleted line keeps its place, with no words and no reactions, and takes none after", () => {
    let state = reduceLobby(start("game"), { type: "CHAT_DELETED", lineId: "a", scope: "game" });
    expect(state.gameChat[0]).toMatchObject({ id: "a", text: "", deleted: true });
    expect(state.gameChat[0]!.reactions).toBeUndefined();
    const after = reduceLobby(state, {
      type: "REACTION",
      lineId: "a",
      emoji: "👍",
      on: true,
      from: pat,
      scope: "game",
    });
    expect(after).toBe(state);
    state = reduceLobby(state, { type: "CHAT_EDITED", lineId: "a", text: "back", scope: "game" });
    expect(state.gameChat[0]!.deleted).toBe(true);
  });
});

describe("F-0158-C: the toolbar, editing and deleting", () => {
  const line = (id: string, who: typeof me, extra: Record<string, unknown> = {}) => ({
    id,
    fromUserId: who.userId,
    displayName: who.displayName,
    text: `words ${id}`,
    sentAt: "2026-12-06T21:17:00Z",
    ...extra,
  });
  const panel = (lobby: Partial<LobbyState> = {}, lines = [line("1", pat), line("2", me)]) => {
    const calls = { edit: vi.fn(), del: vi.fn(), react: vi.fn() };
    render(
      <ChatPanel
        lobby={{ ...EMPTY_LOBBY, presence: [me, pat], connection: "open", ...lobby }}
        me={me.userId}
        onSay={() => {}}
        onReact={calls.react}
        onEdit={calls.edit}
        onDelete={calls.del}
        lines={lines}
      />,
    );
    const row = (text: string) => screen.getByText(text).closest(".pa-chat-msg") as HTMLElement;
    return { calls, row };
  };

  it("react on every line; edit and delete on your own only", () => {
    const { row } = panel();
    const theirs = within(row("words 1"));
    const mine = within(row("words 2"));
    expect(theirs.getByRole("button", { name: "React to this line" })).toBeTruthy();
    expect(theirs.queryByRole("button", { name: "Edit your message" })).toBeNull();
    expect(theirs.queryByRole("button", { name: "Delete this message" })).toBeNull();
    expect(mine.getByRole("button", { name: "Edit your message" })).toBeTruthy();
    expect(mine.getByRole("button", { name: "Delete this message" })).toBeTruthy();
    // Look A: your own run is marked (the gold edge), theirs is not.
    expect(row("words 2").closest(".pa-chat-line")!.classList.contains("pa-chat-mine")).toBe(true);
    expect(row("words 1").closest(".pa-chat-line")!.classList.contains("pa-chat-mine")).toBe(false);
  });

  it("an administrator may delete anybody's line, and edit nobody's", () => {
    const { row } = panel({ chatModerator: true });
    const theirs = within(row("words 1"));
    expect(theirs.getByRole("button", { name: "Delete this message" })).toBeTruthy();
    expect(theirs.queryByRole("button", { name: "Edit your message" })).toBeNull();
  });

  it("edits in place: Enter saves the new words, Esc cancels", () => {
    const { calls, row } = panel();
    fireEvent.click(within(row("words 2")).getByRole("button", { name: "Edit your message" }));
    const box = screen.getByRole("textbox", { name: "Edit your message" });
    expect((box as HTMLInputElement).value).toBe("words 2");
    expect(screen.getByText("to save", { exact: false }).textContent).toContain("Enter");
    fireEvent.change(box, { target: { value: "  better words  " } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(calls.edit).toHaveBeenCalledWith("2", "better words");
    expect(screen.queryByRole("textbox", { name: "Edit your message" })).toBeNull();

    fireEvent.click(within(row("words 2")).getByRole("button", { name: "Edit your message" }));
    const again = screen.getByRole("textbox", { name: "Edit your message" });
    fireEvent.change(again, { target: { value: "never mind" } });
    fireEvent.keyDown(again, { key: "Escape" });
    expect(calls.edit).toHaveBeenCalledTimes(1);
    expect(screen.getByText("words 2")).toBeTruthy();
  });

  it("delete asks once, in place; Keep it keeps it, Delete sends it", () => {
    const { calls, row } = panel();
    fireEvent.click(within(row("words 2")).getByRole("button", { name: "Delete this message" }));
    const ask = screen.getByRole("group", { name: "Delete this message?" });
    fireEvent.click(within(ask).getByRole("button", { name: "Keep it" }));
    expect(screen.queryByRole("group", { name: "Delete this message?" })).toBeNull();
    expect(calls.del).not.toHaveBeenCalled();
    fireEvent.click(within(row("words 2")).getByRole("button", { name: "Delete this message" }));
    fireEvent.click(
      within(screen.getByRole("group", { name: "Delete this message?" })).getByRole("button", {
        name: "Delete",
      }),
    );
    expect(calls.del).toHaveBeenCalledWith("2");
  });

  it("shows (edited), and 'Message deleted' under the name with no tools and no reactions", () => {
    panel({}, [
      line("1", pat, { editedAt: "2026-12-06T21:18:00Z" }),
      line("2", me, { text: "", deleted: true, reactions: { "👍": ["u-pat"] } }),
    ]);
    expect(screen.getByText("(edited)")).toBeTruthy();
    const gone = screen.getByText("Message deleted").closest(".pa-chat-msg") as HTMLElement;
    expect(within(gone).getByText("RudeLeft")).toBeTruthy();
    expect(within(gone).queryAllByRole("button")).toEqual([]);
  });

  it("a refreshed page's history is not new: no count, no New divider, even in a hidden tab", () => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    const old = (id: string) => ({ ...line(id, pat), old: true });
    const view = render(
      <ChatPanel
        lobby={{ ...EMPTY_LOBBY, presence: [me, pat] }}
        me={me.userId}
        onSay={() => {}}
        onReact={() => {}}
        lines={[]}
      />,
    );
    const props = {
      lobby: { ...EMPTY_LOBBY, presence: [me, pat] },
      me: me.userId,
      onSay: () => {},
      onReact: () => {},
    };
    view.rerender(<ChatPanel {...props} lines={[old("1"), old("2"), old("3")]} />);
    expect(screen.queryByText(/ new$/)).toBeNull();
    expect(screen.queryByRole("separator", { name: "New messages" })).toBeNull();
    // ...and a live line after it still is.
    view.rerender(<ChatPanel {...props} lines={[old("1"), old("2"), old("3"), line("4", pat)]} />);
    expect(screen.getByText("One new")).toBeTruthy();
  });
});
