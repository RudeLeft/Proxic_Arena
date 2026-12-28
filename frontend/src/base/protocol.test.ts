import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { otherProtocol, PROTOCOL_VERSION } from "./protocol";

describe("protocol version", () => {
  it("the page speaks the version the server and its workers are built with", () => {
    const pin = readFileSync(join(__dirname, "../../../forge-pin.properties"), "utf8");
    expect(/^protocol\.version=(\d+)\s*$/m.exec(pin)?.[1]).toBe(String(PROTOCOL_VERSION));
  });

  it("a frame of the next version is another protocol; one that names none is not judged", () => {
    expect(otherProtocol({ protocolVersion: PROTOCOL_VERSION + 1, type: "ROOMS" })).toBe(true);
    expect(otherProtocol({ type: "PONG" })).toBe(false);
  });
});
