// @vitest-environment jsdom
// Spec 0198 (Decision 68) -- the component catalog: the page mounts every
// family in the standards' order, draws every entry with the game's own
// component without one failing, and every entry and family has its row in
// the compliance matrix (and no row names a piece the page doesn't draw).

import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeAll, describe, expect, it, vi } from "vitest";
import DevCatalogPage from "./DevCatalogPage";
import { COLOUR_ENTRY_NAMES, FAMILIES } from "./entries";
import { ENTRY_ROWS, FAMILY_ROWS } from "./matrix";
import { COLOUR, type ColourName } from "../look/colours";
import { LAYER } from "../look/layers";
import { SIGILS } from "../sigils/sigils";
import source from "./entries.tsx?raw";

const ORDER = [
  "colours",
  "layers",
  "sigils",
  "card-marks",
  "arrows",
  "windows",
  "stack",
  "player-plate",
  "buttons",
  "words",
];

const ids = FAMILIES.flatMap((f) => f.entries.map((e) => e.id));

beforeAll(() => {
  // jsdom has no layout: the stages' observers and the version fetch are stood in.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("fetch", () => Promise.resolve({ ok: false }));
  // The table measures its box (Board's viewport): a 1920 x 1080 screen.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1920);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(1080);
});

describe("spec 0198: the catalog's families and entries", () => {
  it("the ten families, in the standards' order", () => {
    expect(FAMILIES.map((f) => f.fid)).toEqual(ORDER);
  });

  it("every entry id is unique and an address (#id)", () => {
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
    expect(new Set([...ids, ...ORDER]).size).toBe(ids.length + ORDER.length);
  });

  it("every entry has its row in the matrix, and every row a piece on the page", () => {
    expect(ids.filter((id) => !ENTRY_ROWS.has(id))).toEqual([]);
    expect([...ENTRY_ROWS.keys()].filter((id) => !ids.includes(id))).toEqual([]);
    expect(ORDER.filter((f) => !FAMILY_ROWS.has(f))).toEqual([]);
    for (const f of FAMILIES)
      for (const e of f.entries) expect(ENTRY_ROWS.get(e.id)?.family).toBe(f.fid);
  });

  it("a 'yes' names the tests that prove it", () => {
    for (const row of ENTRY_ROWS.values())
      if (row.meets === "yes") expect(row.tests.length, row.id).toBeGreaterThan(0);
  });

  it("the ids the matrix script reads are exactly the page's", () => {
    const written = new Set([...source.matchAll(/\bid: "([a-z0-9-]+)"/g)].map((m) => m[1]));
    expect([...written].sort()).toEqual([...ids].sort());
  });

  it("every sigil, every layer and every colour name is in the catalog", () => {
    for (const id of Object.keys(SIGILS)) expect(ids).toContain(`sigil-${id}`);
    for (const name of Object.keys(LAYER))
      expect(ids).toContain(`layer-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`);
    const shown = [...COLOUR_ENTRY_NAMES.values()].flat();
    const names = Object.keys(COLOUR) as ColourName[];
    expect(names.filter((n) => !shown.includes(n))).toEqual([]);
    expect(shown.length).toBe(names.length);
  });
});

describe("spec 0198: the page", () => {
  it("mounts every family and draws every entry, none failing", async () => {
    const c = render(
      <MemoryRouter initialEntries={["/dev/catalog?all=1"]}>
        <DevCatalogPage />
      </MemoryRouter>,
    ).container;
    await new Promise((r) => setTimeout(r, 0));
    expect(
      [...c.querySelectorAll("[data-family]")].map((s) => s.getAttribute("data-family")),
    ).toEqual(ORDER);
    expect(
      [...c.querySelectorAll("[data-entry]")].map((e) => e.getAttribute("data-entry")),
    ).toEqual(ids);
    expect(c.querySelectorAll('[data-drawn="false"]')).toHaveLength(0);
    const failed = [...c.querySelectorAll("[data-draw-failed]")].map(
      (f) => `${f.getAttribute("data-draw-failed")}: ${f.textContent}`,
    );
    expect(failed).toEqual([]);
    expect(c.querySelectorAll('[data-meets="missing"]')).toHaveLength(0);
    expect(c.textContent).toContain("Not a game");
  }, 30_000);
});
