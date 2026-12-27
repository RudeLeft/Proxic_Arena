// @vitest-environment jsdom
// Spec 0050 — the Sounds switch (the tab title's count: tabTitle.test.ts).

import { afterEach, describe, expect, it, vi } from "vitest";
import { setSoundsOn, soundsOn } from "./sounds";

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("sounds", () => {
  it("are on until switched off, and the switch is kept", () => {
    expect(soundsOn()).toBe(true);
    setSoundsOn(false);
    expect(soundsOn()).toBe(false);
    setSoundsOn(true);
    expect(soundsOn()).toBe(true);
  });

  it("the switch works for this page where the browser keeps nothing", () => {
    const refuse = () => {
      throw new Error("refused");
    };
    vi.stubGlobal("localStorage", { getItem: refuse, setItem: refuse, clear: () => {} });
    setSoundsOn(false);
    expect(soundsOn()).toBe(false);
    setSoundsOn(true);
    expect(soundsOn()).toBe(true);
  });
});
