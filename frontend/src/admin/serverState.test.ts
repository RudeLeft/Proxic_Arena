// PHASE_07 §7.67 — the Admin page: the server's state, in words, without a browser.

import { describe, expect, it } from "vitest";
import { versionParts, workerText } from "./serverState";

describe("the words the page shows", () => {
  it("names the worker's state and the games it is running", () => {
    const state = { version: "v", database: "PostgreSQL 16.4", uptimeSeconds: 0 };
    expect(workerText({ ...state, forgeWorker: "ok", gamesRunning: 0 })).toBe("Ready");
    expect(workerText({ ...state, forgeWorker: "ok", gamesRunning: 2 })).toBe("Ready · 2 games");
    expect(workerText({ ...state, forgeWorker: "unconfigured", gamesRunning: 0 })).toBe(
      "Not configured",
    );
  });
});

describe("the overview (spec 0010)", () => {
  it("shows the version, and the build id short", () => {
    expect(versionParts("1.2.0 (512116e5405fb9c0b49ada0854cfc9d1bdce399c)")).toEqual({
      number: "1.2.0",
      build: "512116e",
      full: "1.2.0 (512116e5405fb9c0b49ada0854cfc9d1bdce399c)",
    });
    expect(versionParts("1.2.0 (dev)").build).toBe("dev");
    expect(versionParts("1.2.0")).toEqual({ number: "1.2.0", build: null, full: "1.2.0" });
  });
});
