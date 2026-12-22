// @vitest-environment jsdom
// Spec 0050 — the Sounds switch (the tab title's count: tabTitle.test.ts).

import { afterEach, describe, expect, it } from "vitest";
import { setSoundsOn, soundsOn } from "./sounds";

afterEach(() => {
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
});
