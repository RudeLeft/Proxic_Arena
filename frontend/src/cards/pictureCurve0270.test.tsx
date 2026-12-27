// @vitest-environment jsdom

// Spec 0270 (Decision 147 q1 E, q3 B) -- every frame holding a card picture
// on a page rounds to the card's own curve; a printing being copied on first
// look shows its empty frame with a spinning ring until its picture is in.

import { fireEvent, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { appCss } from "../testing/test-css";
import { CardPicture } from "./cardPicture";

const sheet = (name: string) => readFileSync(join(__dirname, "..", "shell", name), "utf8");
const rule = (css: string, selector: string) => {
  const at = css.indexOf(`\n${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf("}", at));
};

describe("the card's curve", () => {
  it("is 4.3% of the width by 3.1% of the height, on the tiles and the close-up", () => {
    expect(sheet("base.css")).toContain("--pa-card-curve: 4.3% / 3.1%;");
    const app = appCss();
    expect(rule(app, ".pa-card-art")).toContain("border-radius: var(--pa-card-curve);");
    expect(rule(app, ".pa-zoom-art")).toContain("border-radius: var(--pa-card-curve);");
    // Deck Depot's tiles no longer round by a fixed 8 pixels.
    expect(rule(app, ".pa-depot .pa-card-art")).not.toContain("border-radius");
  });
});

describe("a picture copied on first look", () => {
  it("shows the spinning ring until it loads, then the picture", () => {
    const { container } = render(
      <CardPicture src="/api/card-pictures/abc" name="Lightning Bolt" />,
    );
    const img = container.querySelector("img")!;
    expect(container.querySelector(".pa-card-wait-ring")).not.toBeNull();
    expect(img.className).toBe("pa-card-waiting");
    fireEvent.load(img);
    expect(container.querySelector(".pa-card-wait-ring")).toBeNull();
    expect(img.className).toBe("");
  });

  it("never for a picture the deck or the copy already has", () => {
    const { container } = render(<CardPicture src="/api/pictures/abc" name="Lightning Bolt" />);
    expect(container.querySelector(".pa-card-wait-ring")).toBeNull();
  });
});
