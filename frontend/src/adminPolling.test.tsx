// @vitest-environment jsdom

// The Admin page's panels that read themselves again: a read under way when a
// button is pressed never puts the old state back, nothing is read behind a
// hidden browser tab, and coming back to it reads at once.

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CardsPanel, PicturesPanel } from "./AdminCards";
import { DiscordPanel } from "./AdminDiscord";
import { UpdateWaitingPanel } from "./AdminUpdate";

const copy = (stopped: boolean) => ({
  on: true,
  listReady: true,
  running: !stopped,
  stoppedBy: stopped ? "ADMIN" : null,
  done: 10,
  total: 100,
});
const list = (updating: boolean) => ({
  on: true,
  listDate: "2026-12-26T00:00:00Z",
  printings: 1000,
  updating,
  step: updating ? "ASKING" : null,
});
const discord = (state: string, serverId = "123") => ({
  keySaved: true,
  serverId,
  inviteUrl: "",
  source: "ADMIN",
  status: { state },
});

let hold = false;
let heldBack: (() => void)[] = [];
let reads = 0;
let get: unknown;
let press: unknown;
let hidden = false;

const settle = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
const wait = async (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
  await settle();
};
/** The read under way answers; any read begun after it does not yet. */
const letGo = async () => {
  hold = false;
  heldBack.shift()?.();
  await settle();
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
  hold = false;
  heldBack = [];
  reads = 0;
  hidden = false;
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  vi.stubGlobal(
    "fetch",
    vi.fn((_: string, init?: RequestInit) => {
      const isRead = (init?.method ?? "GET") === "GET";
      const body = JSON.stringify(isRead ? get : press);
      if (!isRead) return Promise.resolve(new Response(body));
      reads += 1;
      if (!hold) return Promise.resolve(new Response(body));
      return new Promise<Response>((resolve) => heldBack.push(() => resolve(new Response(body))));
    }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("a read under way when a button is pressed", () => {
  it("Card Pictures: Stop stays", async () => {
    get = copy(false);
    press = copy(true);
    render(<PicturesPanel />);
    await settle();
    hold = true;
    await wait(5_000);
    get = copy(true);
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    await settle();
    await letGo();
    expect(screen.getByRole("button", { name: "Resume" })).toBeTruthy();
  });

  it("Card List: Check Now stays", async () => {
    get = list(false);
    press = list(true);
    render(<CardsPanel />);
    await settle();
    hold = true;
    await wait(30_000);
    get = list(true);
    fireEvent.click(screen.getByRole("button", { name: "Check Now" }));
    await settle();
    await letGo();
    expect(screen.getByText("Checking")).toBeTruthy();
  });

  it("Before an Update: the switch stays", async () => {
    get = { on: false, games: [], rooms: [], safe: true, releaseCheck: true };
    press = { on: true, games: [], rooms: [], safe: true, releaseCheck: true };
    render(<UpdateWaitingPanel />);
    await settle();
    hold = true;
    await wait(30_000);
    get = press;
    fireEvent.click(screen.getByRole("checkbox"));
    await settle();
    await letGo();
    expect(screen.getByRole<HTMLInputElement>("checkbox").checked).toBe(true);
  });

  it("Discord: the saved state stays", async () => {
    get = discord("PROBLEM");
    press = discord("CONNECTED");
    render(<DiscordPanel />);
    await settle();
    hold = true;
    await wait(30_000);
    get = press;
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await settle();
    await letGo();
    expect(screen.getByTestId("discord-state").textContent).toBe("Connected");
  });
});

describe("when a panel reads itself again", () => {
  it("a press is not followed by a read of what it just answered", async () => {
    get = copy(false);
    press = copy(true);
    render(<PicturesPanel />);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    await settle();
    expect(reads).toBe(1);
  });

  it("not behind a hidden browser tab, and at once on coming back", async () => {
    get = copy(false);
    render(<PicturesPanel />);
    await settle();
    hidden = true;
    await wait(60_000);
    expect(reads).toBe(1);
    hidden = false;
    document.dispatchEvent(new Event("visibilitychange"));
    await settle();
    expect(reads).toBe(2);
  });

  it("a slow answer is waited for, not asked for again and again", async () => {
    get = discord("CONNECTING");
    render(<DiscordPanel />);
    await settle();
    hold = true;
    await wait(1_500);
    get = discord("CONNECTED");
    await wait(1_500);
    expect(reads).toBe(2);
    await letGo();
    await wait(1_500);
    expect(screen.getByTestId("discord-state").textContent).toBe("Connected");
  });

  it("Discord: what is typed stays as typed", async () => {
    get = discord("CONNECTED");
    render(<DiscordPanel />);
    await settle();
    fireEvent.change(screen.getByLabelText("Server ID"), { target: { value: "456" } });
    await wait(30_000);
    expect(reads).toBe(2);
    expect(screen.getByLabelText<HTMLInputElement>("Server ID").value).toBe("456");
  });
});
