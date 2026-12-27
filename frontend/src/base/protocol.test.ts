import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { otherProtocol, PROTOCOL_VERSION } from "./protocol";

const FIXTURES = join(__dirname, "..", "..", "..", "protocol", "fixtures");

describe("protocol version", () => {
  // PHASE_01 1.33 -- the SAME files the Kotlin suite parses.
  it("every canonical fixture speaks this page's version", () => {
    const files = readdirSync(FIXTURES).filter((f) => f.endsWith(".json"));
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const message = JSON.parse(readFileSync(join(FIXTURES, f), "utf8")) as Record<
        string,
        unknown
      >;
      expect(message["protocolVersion"], f).toBe(PROTOCOL_VERSION);
      expect(otherProtocol(message), f).toBe(false);
    }
  });

  it("a frame of the next version is another protocol; one that names none is not judged", () => {
    expect(otherProtocol({ protocolVersion: PROTOCOL_VERSION + 1, type: "ROOMS" })).toBe(true);
    expect(otherProtocol({ type: "PONG" })).toBe(false);
  });
});
