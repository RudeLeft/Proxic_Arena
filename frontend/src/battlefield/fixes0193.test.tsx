// @vitest-environment jsdom

// Spec 0193 (Phase 12 Decision 65; Canvas 20 v2) -- the sigils in the owner's
// tile style.
//
// F-0193-A  every sigil is a cut-corner tile whose rim light is its group's
//           token: ice (group 2), the lose token (group 3), orange or bone
//           (group 4), bone (groups 5 and 6); attacking orange, blocking
//           blue, tapped grey.
// F-0193-B  nothing in the tile is gold or the other player's colour.
// F-0193-C  hexproof (H1, a hexagon with a crossed-out aim mark) and ward
//           (W1, a dome barrier with a coin) are new, and neither is the
//           protection shield.
// F-0193-D  on a card the emblem fills at least 75% of the sigil (80%); in
//           the full tile, 70% of the face.
// F-0193-E  no ring: no round in the tile, none behind the emblem.
// F-0193-F  drawn large -- the close-up's "Sigils on this card" and a
//           sigil's note -- the full tile, bevel and rim light; protection
//           holds the game's own mana symbol.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Snapshot, SnapshotCard } from "../match";
import { CardBadges } from "./CardBadges";
import { COLOUR } from "./colours";
import { Inspect } from "./GameScreen";
import { Sigil } from "./SigilParts";
import { SHIELD, SigilPicture, SIGILS, type SigilId } from "./sigils";
import {
  EMBLEM,
  ensureSigilDefs,
  SIGIL_DEFS_ID,
  sigilDefsMarkup,
  SigilTile,
  TILE,
} from "./SigilTile";

const css = readFileSync(join(__dirname, "battlefield.css"), "utf8").replace(/\r\n/g, "\n");
const gameCss = readFileSync(join(__dirname, "game.css"), "utf8").replace(/\r\n/g, "\n");
const IDS = Object.keys(SIGILS) as SigilId[];

/** The token a rim class sets: `.bf-rim-ice { --rim: var(--c-ice); }` -> "ice". */
function rimToken(rim: string): string | undefined {
  return new RegExp(`\\.bf-rim-${rim} \\{\\n  --rim: var\\(--c-([a-z0-9-]+)\\);`).exec(css)?.[1];
}

/** The rules whose selector names one of [prefixes], as "selector { body }" text. */
function rulesOf(sheet: string, prefixes: readonly string[]): string[] {
  const out: string[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (let m = re.exec(sheet); m; m = re.exec(sheet)) {
    const sel = m[1]!.replace(/\/\*[\s\S]*?\*\//g, "").trim();
    if (prefixes.some((p) => (p.endsWith(" {") ? sel === p.slice(0, -2) : sel.includes(p))))
      out.push(`${sel} {${m[2]}}`);
  }
  return out;
}

const markOf = (id: SigilId) => ({
  key: id,
  sigil: id,
  words: SIGILS[id].name,
  meaning: SIGILS[id].meaning,
});

describe("F-0193-A · every sigil is a tile rimmed by its group's token", () => {
  it("the card tile, with its rim light in --rim, the group's token", () => {
    expect(rulesOf(css, [".bf-tile-rim {"]).join()).toContain("stroke: var(--rim)");
    expect(rulesOf(css, [".bf-tile-glow {"]).join()).toContain("stroke: var(--rim)");
    for (const id of IDS) {
      const { container, unmount } = render(<Sigil mark={markOf(id)} />);
      const sigil = container.querySelector<HTMLElement>(".bf-mark")!;
      const rim = SIGILS[id].rim;
      expect(sigil.classList.contains(`bf-rim-${rim}`), id).toBe(true);
      const tile = sigil.querySelector(":scope > svg.bf-tile[data-tile='card']");
      expect(tile, id).not.toBeNull();
      expect(tile!.getAttribute("viewBox"), id).toBe("0 0 120 120");
      for (const part of ["glow", "metal", "face", "rim"])
        expect(tile!.querySelector(`:scope > .bf-tile-${part}`), `${id} ${part}`).not.toBeNull();
      const token = rimToken(rim);
      const group = SIGILS[id].group;
      if (group === 2) expect(token, id).toBe("ice");
      if (group === 3) expect(token, id).toBe("lose");
      if (group === 4) expect(["attack", "bone"], id).toContain(token);
      if (group === 5 || group === 6) expect(token, id).toBe("bone");
      unmount();
    }
    expect(rimToken(SIGILS.attacking.rim)).toBe("attack");
    expect(rimToken(SIGILS.blocking.rim)).toBe("block");
    expect(rimToken(SIGILS.tapped.rim)).toBe("grey-62");
  });
});

describe("F-0193-B · nothing gold, nothing theirs", () => {
  it("the tile's rules and the defs' colours", () => {
    const rules = [
      ...rulesOf(css, [".bf-tile", ".bf-gl", ".bf-rim-", ".bf-mark {", ".bf-mark-pair"]),
      ...rulesOf(gameCss, [".gs-cu-sigil-pic"]),
    ].join("\n");
    expect(rules.length).toBeGreaterThan(500);
    expect(rules).not.toMatch(/--c-(gold|theirs|main)/);
    const banned = Object.entries(COLOUR)
      .filter(([n]) => /^(gold|theirs|main)/.test(n))
      .map(([, v]) => v.toLowerCase());
    const used = sigilDefsMarkup().match(/#[0-9a-f]{6}/gi) ?? [];
    expect(used.length).toBeGreaterThan(10);
    for (const c of used) expect(banned, c).not.toContain(c.toLowerCase());
  });
});

describe("F-0193-C · hexproof H1 and ward W1, never the protection shield", () => {
  const html = (id: SigilId, colours?: string[]) =>
    render(<SigilPicture id={id} colours={colours} />).container.innerHTML;
  it("hexproof is a hexagon with a crossed-out aim mark; ward a dome with a coin", () => {
    const hex = html("hexproof");
    const ward = html("ward");
    const pro = html("protection", ["R"]);
    expect(hex).toContain('d="M12 2L20.66 7V17L12 22L3.34 17V7Z"');
    expect(hex).toMatch(/class="k kx" d="M6\.2 17\.8L17\.8 6\.2"/);
    expect(ward).toContain('d="M1.8 20.5a10.2 10.2 0 0 1 20.4 0"');
    expect(ward).toMatch(/<circle class="f" cx="12" cy="17.6" r="2.5"/);
    expect(pro).toContain(`d="${SHIELD}"`);
    for (const h of [hex, ward]) expect(h).not.toContain(SHIELD);
    expect(new Set([hex, ward, pro]).size).toBe(3);
  });
});

describe("F-0193-D · the emblem's share of the tile", () => {
  const share = (mode: "card" | "full") => {
    const { container, unmount } = render(<SigilTile mode={mode} id="flying" />);
    const t = container.querySelector(".bf-emblem")!.getAttribute("transform")!;
    unmount();
    const [, at, scale] = /translate\(([\d.]+) [\d.]+\) scale\(([\d.]+)\)/.exec(t)!.map(Number);
    return { at: at!, size: 24 * scale! };
  };
  it("on a card: at least 75% of the sigil (80%), centred", () => {
    const { at, size } = share("card");
    expect(size / TILE).toBeGreaterThanOrEqual(0.75);
    expect(size / TILE).toBeCloseTo(0.8, 2);
    expect(at * 2 + size).toBeCloseTo(TILE, 5);
  });
  it("full: about 70% of the face (the face is inset 12)", () => {
    const { at, size } = share("full");
    expect(size / (TILE - 24)).toBeCloseTo(0.7, 2);
    expect(at * 2 + size).toBeCloseTo(TILE, 5);
    expect(EMBLEM.full.scale).toBeLessThan(EMBLEM.card.scale);
  });
});

describe("F-0193-E · no ring", () => {
  it("no round in either tile, and none behind any emblem", () => {
    for (const mode of ["card", "full"] as const)
      for (const id of IDS) {
        const { container, unmount } = render(<SigilTile mode={mode} id={id} />);
        const tile = container.querySelector("svg.bf-tile")!;
        expect(tile.querySelector(":scope > circle, :scope > ellipse"), `${mode} ${id}`).toBeNull();
        expect(tile.querySelector("[class*='ring']"), `${mode} ${id}`).toBeNull();
        expect(tile.innerHTML, `${mode} ${id}`).not.toMatch(/ringG|embR/);
        unmount();
      }
  });
});

describe("F-0193-F · drawn large: the full tile", () => {
  it("a sigil's note draws the full tile; the defs are written once", () => {
    const holder = document.body.appendChild(document.createElement("div"));
    holder.className = "gs-popouts";
    const view = render(
      <CardBadges
        card={{ keywords: ["Deathtouch"] }}
        pile={false}
        room={{ pile: false, mana: false, state: false, zzz: false }}
      />,
    );
    fireEvent.pointerEnter(view.container.querySelector<HTMLElement>(".bf-badge-at")!);
    const big = holder.querySelector(".bf-sigil-note .bf-sigil-big")!;
    expect(big.querySelector("svg.bf-tile[data-tile='full'] .bf-tile-bevel")).not.toBeNull();
    expect(big.querySelector(".bf-tile-texture")).not.toBeNull();
    ensureSigilDefs();
    expect(document.querySelectorAll(`#${SIGIL_DEFS_ID}`)).toHaveLength(1);
    expect(document.getElementById("bf-sg-iv")).not.toBeNull();
    holder.remove();
  });

  it("the close-up's Sigils on this card: full tiles at 40 px; protection holds its mana", () => {
    const c: SnapshotCard = {
      id: "card:1",
      art: null,
      seat: 1,
      name: "Elvish Guardian",
      tapped: false,
      faceDown: false,
      known: true,
      kind: "creature",
      types: "Creature — Elf Warrior",
      power: 3,
      toughness: 3,
      basePower: 3,
      baseToughness: 3,
      manaCost: "{2}{G}",
      damage: 0,
      sick: false,
      attacking: false,
      blocking: false,
      counters: [],
      keywords: ["Hexproof", "Protection from red", "Ward {2}"],
      attachedTo: null,
      ringBearer: false,
      sector: null,
      sprocket: null,
      enteredAt: null,
      token: false,
    };
    const board = {
      seat: 1,
      battlefield: [c],
      hand: [],
      graveyard: [],
      exile: [],
      otherHands: [],
      stack: [],
      casting: [],
      players: [
        { seat: 1, name: "Alice" },
        { seat: 2, name: "Pat" },
      ],
    } as unknown as Snapshot;
    const view = render(
      <Inspect
        card={c}
        name={c.name}
        costNow={null}
        artUrl={(a) => `/p/${a}`}
        board={board}
        mySeat={1}
        onClose={vi.fn()}
      />,
    ).container;
    const pics = [...view.querySelectorAll<HTMLElement>(".gs-cu-sigil-pic")];
    expect(pics.map((p) => p.dataset["rim"])).toEqual(["ice", "ice", "ice"]);
    for (const p of pics) {
      expect(p.className).toContain("bf-rim-ice");
      expect(p.querySelector("svg.bf-tile[data-tile='full']")).not.toBeNull();
    }
    expect(view.querySelector('.gs-cu-sigil-pic .bf-pro-mana[data-mana="R"]')).not.toBeNull();
    expect(gameCss).toMatch(/\.gs-cu-sigil-pic \{[^}]*width: 40px;[^}]*height: 40px;/);
  });
});
