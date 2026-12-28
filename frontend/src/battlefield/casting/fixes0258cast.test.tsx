// @vitest-environment jsdom

// Spec 0258 item 9 (Phase 12 Decision 125, Canvas 57 S16 A) -- a spell's paid
// plain circle shows the paying land's symbol, as an ability's has since
// spec 0254. Reads the pictures drawn.

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { SnapshotCard } from "../../match/board";
import { CastingCard } from "./CastingCard";
import type { Geometry } from "../board/layoutTypes";

const castAt = { x: 800, y: 300, w: 240, h: 336, scale: 2.5, rotation: 0, z: 0 };
const geometry = {
  play: { x: 0, y: 0, w: 1600, h: 1000 },
  inset: 12,
  width: 1685,
  height: 1080,
  cardW: 100,
  cardH: 140,
} as unknown as Geometry;

const hillGiant = {
  id: "card:41",
  art: null,
  seat: 1,
  name: "Hill Giant",
  tapped: false,
  faceDown: false,
  known: true,
  kind: "creature",
  types: "Creature — Giant",
  manaCost: "{3}{R}",
} as unknown as SnapshotCard;

/** The symbol each circle shows: its picture's symbol, or "" for a plain circle. */
const shown = (c: HTMLElement) =>
  [...c.querySelectorAll<HTMLElement>(".gs-cast-cost .gs-cast-pip")].map(
    (p) => /sym_([^./]+)\.png/.exec(p.getAttribute("src") ?? "")?.[1] ?? "",
  );

describe("F-0258-J · item 9: a spell's paid plain circles show the land", () => {
  it("Hill Giant paid with a Mountain and a Forest: the two paid circles show the red and the green symbols", () => {
    const c = render(
      <CastingCard
        card={hillGiant}
        geometry={geometry}
        box={castAt}
        from={null}
        owing={["1", "R"]}
        cost={["3", "R"]}
        paid={[
          { n: 10, k: 0, seat: 1, colour: "R", shard: "1", from: "card:5" },
          { n: 11, k: 0, seat: 1, colour: "G", shard: "1", from: "card:6" },
        ]}
        artUrl={(a) => a}
      />,
    ).container;
    expect(shown(c)).toEqual(["R", "G", "", "R"]);
  });
});
