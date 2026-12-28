// @vitest-environment jsdom

// Spec 0239 (Phase 12 Decision 103) -- what outlives its game or its player:
// the last game's chat (G20) and the last person's bug-report log (G21); and a
// sigil's note that outlived its sigil (G18), tabs by the arrow keys (G22).

import { act, fireEvent, render } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../account/auth", async (real) => ({
  ...(await real<typeof import("../account/auth")>()),
  fetchAuthState: () => Promise.resolve({ status: "authenticated", user: { userId: "u-1" } }),
  login: () => Promise.resolve({ ok: true, user: { userId: "u-2" } }),
  logout: () => Promise.resolve(true),
}));

const { AuthProvider, useAuth } = await import("../account/AuthContext");
const { clearLog, logLine, recentLines } = await import("../report/reportLog");
const { EMPTY_LOBBY } = await import("../lobby/state");
const { reduceLobby } = await import("../lobby/reduce");
const { useSigilPointing } = await import("../battlefield/sigils/SigilParts");
const { arrowKeys } = await import("../ui/arrowKeys");

describe("F-0239-V · G20: the last game's chat goes with its game", () => {
  const line = { id: "l-1", from: { userId: "u-2", displayName: "Bob" }, text: "gg", sentAt: "" };
  const playing = {
    ...EMPTY_LOBBY,
    match: {
      matchId: "m-1",
      status: "RUNNING",
      failureCode: null,
      participants: [],
      outcome: null,
    },
    gameChat: [line],
  } as unknown as typeof EMPTY_LOBBY;
  const says = (state: typeof EMPTY_LOBBY, matchId: string, status: string) =>
    reduceLobby(state, { type: "MATCH", matchId, status, participants: [] });

  it("abandoned, or never started: its lines go", () => {
    expect(says(playing, "m-1", "TERMINATED").gameChat).toEqual([]);
    expect(says(playing, "m-1", "FAILED_STARTUP").gameChat).toEqual([]);
  });
  it("another game starting: the last one's lines go", () => {
    expect(says(playing, "m-2", "RUNNING").gameChat).toEqual([]);
  });
  it("this game's own news keeps them, and so does a page that has just come back", () => {
    expect(says(playing, "m-1", "RUNNING").gameChat).toEqual([line]);
    expect(says({ ...playing, match: null }, "m-1", "RUNNING").gameChat).toEqual([line]);
  });
  it("a page opened after a game, sent that game's lines: the next game starts without them", () => {
    const opened = (matchId: string) =>
      reduceLobby(EMPTY_LOBBY, {
        type: "CHAT_HISTORY",
        scope: "game",
        matchId,
        lines: [{ messageId: "l-1", from: line.from, text: "gg", sentAt: "2026-12-27T20:00:00Z" }],
      });
    expect(says(opened("m-1"), "m-2", "LAUNCHING").gameChat).toEqual([]);
    expect(says(opened("m-2"), "m-2", "RUNNING").gameChat.map((l) => l.text)).toEqual(["gg"]);
  });
});

describe("F-0239-W · G21: the bug-report log goes with its person", () => {
  afterEach(() => clearLog());
  function Buttons() {
    const auth = useAuth();
    return (
      <>
        <button onClick={() => void auth.signOut()}>out</button>
        <button onClick={() => auth.sessionExpired()}>expired</button>
        <button onClick={() => void auth.signIn("b", "b")}>in</button>
      </>
    );
  }
  const mount = async () => {
    const view = render(
      <AuthProvider>
        <Buttons />
      </AuthProvider>,
    );
    await act(async () => {});
    logLine("click", "the first person's click");
    return async (name: string) => {
      fireEvent.click(view.getByText(name));
      await act(async () => {});
    };
  };
  it("signing out empties it", async () => {
    const press = await mount();
    await press("out");
    expect(recentLines()).toEqual([]);
  });
  it("signed out by the server, then somebody else signs in: empty for them", async () => {
    const press = await mount();
    await press("expired");
    await press("in");
    expect(recentLines()).toEqual([]);
  });
});

describe("F-0239-X · G18: a sigil's note goes with its sigil", () => {
  function Card() {
    const [there, setThere] = useState(true);
    const { pointed, on } = useSigilPointing();
    return (
      <div>
        {there && <i data-testid="sigil" {...on({} as never)} />}
        <button onClick={() => setThere(false)}>goes</button>
        <output>{pointed ? "note" : "none"}</output>
      </div>
    );
  }
  it("the sigil under the pointer goes: no note is left", () => {
    const view = render(<Card />);
    fireEvent.pointerEnter(view.getByTestId("sigil"), { pointerType: "mouse" });
    expect(view.container.querySelector("output")!.textContent).toBe("note");
    fireEvent.click(view.getByText("goes"));
    expect(view.container.querySelector("output")!.textContent).toBe("none");
  });
});

describe("F-0239-Y · G22: tabs by the arrow keys", () => {
  it("in the chat's own window too: the keyboard is that document's", () => {
    const frame = document.body.appendChild(document.createElement("iframe"));
    const own = frame.contentDocument!;
    const chosen: string[] = [];
    const view = render(
      <div onKeyDown={arrowKeys("across")}>
        {["a", "b", "c"].map((t) => (
          <button key={t} onClick={() => chosen.push(t)}>
            {t}
          </button>
        ))}
      </div>,
      { container: own.body.appendChild(own.createElement("div")) },
    );
    view.container.querySelector("button")!.focus();
    for (const key of ["ArrowRight", "ArrowLeft", "End"])
      fireEvent.keyDown(own.activeElement!, { key });
    expect(chosen).toEqual(["b", "a", "c"]);
    frame.remove();
  });
});
