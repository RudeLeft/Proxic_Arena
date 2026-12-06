// Owner, 2026-12-06: "App first, then browser". The Discord buttons try the
// Discord desktop app's own link, and open the channel in a browser tab only
// when the app did not take the click within FALLBACK_MS.

import { describe, expect, it } from "vitest";
import { FALLBACK_MS, discordAppUrl, openInDiscord, type DiscordWindow } from "./discordApp";

const WEB = "https://discord.com/channels/100000000000000001/200000000000000002";

function page() {
  const went: string[] = [];
  const tabs: string[] = [];
  let leave: (() => void) | null = null;
  let stopped = false;
  let timer: { callback: () => void; ms: number } | null = null;
  const win: DiscordWindow = {
    goTo: (url) => went.push(url),
    openTab: (url) => tabs.push(url),
    onLeave: (callback) => {
      leave = callback;
      return () => {
        stopped = true;
      };
    },
    later: (callback, ms) => {
      timer = { callback, ms };
    },
  };
  return {
    win,
    went,
    tabs,
    leave: () => leave?.(),
    fire: () => timer?.callback(),
    wait: () => timer?.ms,
    stopped: () => stopped,
  };
}

describe("the Discord app first, then the browser", () => {
  it("turns a channel address into the app's own link, and nothing else", () => {
    expect(discordAppUrl(WEB)).toBe("discord://-/channels/100000000000000001/200000000000000002");
    expect(discordAppUrl("https://discord.gg/AbCdEf")).toBeNull();
    expect(discordAppUrl("https://evil.example/channels/1/2")).toBeNull();
    expect(discordAppUrl(`${WEB}/extra`)).toBeNull();
  });

  it("opens the app, and no browser tab when the app takes the click", () => {
    const p = page();
    openInDiscord(WEB, p.win);
    expect(p.went).toEqual(["discord://-/channels/100000000000000001/200000000000000002"]);
    p.leave();
    p.fire();
    expect(p.tabs).toEqual([]);
    expect(p.stopped()).toBe(true);
  });

  it("opens the channel in a browser tab when the app did not answer in time", () => {
    const p = page();
    openInDiscord(WEB, p.win);
    expect(p.wait()).toBe(FALLBACK_MS);
    expect(p.tabs).toEqual([]);
    p.fire();
    expect(p.tabs).toEqual([WEB]);
  });

  it("opens anything that is not a channel straight in the browser", () => {
    const p = page();
    openInDiscord("https://discord.gg/AbCdEf", p.win);
    expect(p.went).toEqual([]);
    expect(p.tabs).toEqual(["https://discord.gg/AbCdEf"]);
  });
});
