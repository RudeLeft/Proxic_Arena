// @vitest-environment jsdom
// Spec 0292 (Phase 13 step 15, Decision 169, Canvas 92) -- the Deck Builder's
// filters as a player uses them: typed numbers, a backwards range, Colorless
// beside a color, the name list by the arrow keys, what to take off when
// nothing fits, a pick its list no longer has; the search kept for the next
// visit; which printing a + adds; the close-up's Turn Over and Rotate. On the
// test card file, with the real search.

import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BuilderFilters } from "./BuilderFilters";
import { CompareBar } from "./BuilderCompare";
import { CardZoom } from "../cards/CardZoom";
import { printingToAdd, type WindowPrinting } from "./printingPick";
import type { SearchClient } from "../search/client";
import { fitting, keepSearch, keptSearch, withContent } from "../search/picks";
import { testIndex } from "../search/testdata";
import { DEFAULT_CRITERIA, type Criteria } from "../search/types";

const index = testIndex();
const client = {
  suggest: (text: string) => Promise.resolve(index.suggestions(text)),
  counts: (all: Criteria[], cards: boolean) =>
    Promise.resolve(all.map((q) => index.count(q, cards))),
} as unknown as SearchClient;

let now: Criteria;
let searches = 0;
function Filters({ start }: { start: Partial<Criteria> }) {
  const [q, setQ] = useState<Criteria>({ ...DEFAULT_CRITERIA, ...start });
  now = q;
  return (
    <BuilderFilters
      client={client}
      criteria={q}
      context={index.context(q)}
      widest={null}
      vocabulary={index.vocabulary(q)}
      onChange={setQ}
      onSearch={() => (searches += 1)}
      onClear={() => setQ(DEFAULT_CRITERIA)}
      cards
      loading={null}
      formats={index.formats}
      deckFormat={null}
    />
  );
}
const show = (start: Partial<Criteria> = {}) => render(<Filters start={start} />).container;
const button = (c: HTMLElement, words: string | RegExp) =>
  [...c.querySelectorAll("button")].find((b) =>
    typeof words === "string" ? b.textContent === words : words.test(b.textContent ?? ""),
  )!;
/** The two boxes of Power. */
const power = (c: HTMLElement) => [...c.querySelectorAll<HTMLInputElement>(".pa-db-pair input")];
/** Typed a key at a time, as a player does. */
function type(box: HTMLInputElement, text: string) {
  for (let i = 1; i <= text.length; i += 1)
    fireEvent.change(box, { target: { value: text.slice(0, i) } });
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  searches = 0;
});
afterEach(cleanup);

describe("spec 0292: the filters", () => {
  it("takes -1 and 0.5 typed a key at a time", () => {
    const c = show();
    const [least, most] = power(c);
    type(least!, "-1");
    expect(least!.value).toBe("-1");
    expect(now.powerMin).toBe(-1);
    type(most!, "0.5");
    expect(most!.value).toBe("0.5");
    expect(now.powerMax).toBe(0.5);
    // Left with only a minus in it, the box is empty again.
    fireEvent.change(least!, { target: { value: "-" } });
    fireEvent.blur(least!);
    expect(least!.value).toBe("");
  });

  it("says when a range is the wrong way round", () => {
    const c = show({ powerMin: 5, powerMax: 5 });
    expect(c.textContent).not.toContain("The first number is above the second.");
    type(power(c)[1]!, "2");
    expect(c.textContent).toContain("The first number is above the second.");
  });

  it("turns Colorless off for a color, and keeps it off", () => {
    const c = show({ colors: ["C"] });
    const pip = (name: string) => c.querySelector<HTMLButtonElement>(`button[title="${name}"]`)!;
    fireEvent.click(pip("Red"));
    expect(now.colors).toEqual(["R"]);
    expect(pip("Colorless").disabled).toBe(true);
    fireEvent.click(pip("Red"));
    expect(pip("Colorless").disabled).toBe(false);
  });

  it("goes back to Cards when the last Search Scope is taken off", () => {
    expect(withContent(["card"], "card")).toEqual(["card"]);
    expect(withContent(["token"], "token")).toEqual(["card"]);
    expect(withContent(["card", "token"], "card")).toEqual(["token"]);
  });

  it("picks a name with the arrow keys and Enter, and Escape puts the list away", async () => {
    const c = show();
    const box = c.querySelector<HTMLInputElement>(".pa-db-name input")!;
    fireEvent.focus(box);
    type(box, "isl");
    const names = () => [...c.querySelectorAll(".pa-db-suggestion")].map((b) => b.textContent);
    await waitFor(() => expect(names().length).toBeGreaterThan(0));
    const wanted = names()[0]!;
    fireEvent.keyDown(box, { key: "Escape" });
    expect(names()).toEqual([]);
    type(box, "island");
    await waitFor(() => expect(names()[0]).toBe(wanted));
    fireEvent.keyDown(box, { key: "ArrowDown" });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(now.names).toEqual([wanted]);
    expect(searches).toBe(0);
    // With nothing picked in the list, Enter searches for what is typed.
    type(box, "isl");
    await waitFor(() => expect(names().length).toBeGreaterThan(0));
    fireEvent.keyDown(box, { key: "Enter" });
    expect(searches).toBe(1);
  });

  it("says how many cards fit, and at none which pick to take off", async () => {
    const c = show({ cardTypes: ["Instant"] });
    const fits = (q: Partial<Criteria>) =>
      index.results({ ...DEFAULT_CRITERIA, ...q }, true).length;
    const instants = fits({ cardTypes: ["Instant"] });
    expect(button(c, /^Search/).textContent).toBe(`Search · ${instants} Cards`);
    type(power(c)[0]!, "99");
    expect(button(c, /^Search/).textContent).toBe("Search · 0 Cards");
    const says = () => c.querySelector(".pa-db-loosen p")!.textContent;
    await waitFor(() =>
      expect(says()).toBe(`No card fits these filters. Without Power: 99 or more, ${instants} do.`),
    );
    fireEvent.click(button(c, "Take It Off"));
    expect(now.powerMin).toBeNull();
    expect(c.querySelector(".pa-db-loosen")).toBeNull();
  });

  it("drops a pick its list no longer has, and leaves the others", () => {
    const [subtype] = index.vocabulary(DEFAULT_CRITERIA).subtypes[0]!;
    const q = { ...DEFAULT_CRITERIA, subtypes: [subtype], text: ["draw"] };
    expect(fitting(q, index.vocabulary(q))).toBe(q);
    const emblems = { ...q, contentTypes: ["emblem"] };
    expect(fitting(emblems, index.vocabulary(emblems))).toEqual({ ...emblems, subtypes: [] });
  });

  it("drops a Set Type the new Search Scope does not have", () => {
    const cards = { ...DEFAULT_CRITERIA, lang: "" };
    const tokens = { ...cards, contentTypes: ["token"] };
    const types = (q: Criteria) => index.vocabulary(q).setTypes.map(([t]) => t);
    const tokensOnly = types(tokens).find((t) => !types(cards).includes(t))!;
    const both = types(tokens).find((t) => types(cards).includes(t))!;
    const picked = { ...tokens, setTypes: [both, tokensOnly] };
    expect(fitting(picked, index.vocabulary(picked))).toBe(picked);
    const back = { ...picked, contentTypes: ["card"] };
    expect(fitting(back, index.vocabulary(back))).toEqual({ ...back, setTypes: [both] });
    const alone = { ...back, setTypes: [tokensOnly] };
    const left = fitting(alone, index.vocabulary(alone));
    expect(left).toEqual(cards);
    expect(index.count(left, true)).toBeGreaterThan(0);
  });

  it("explains the filter pointed at, and stops at a press", async () => {
    const c = show();
    const within = button(c, "Within");
    const note = () => c.querySelector(".pa-db-filter-note")?.textContent ?? null;
    fireEvent.pointerOver(within);
    await waitFor(() => expect(note()).toMatch(/^WithinOnly these colors, or fewer\./));
    fireEvent.pointerDown(within);
    expect(note()).toBeNull();
    fireEvent.pointerOver(c.querySelector(".pa-db-name")!);
    await waitFor(() => expect(note()).toMatch(/^Card Name/));
  });
});

describe("spec 0292: the search when the player comes back", () => {
  it("is as it was left, and a search this browser can't read is empty", () => {
    expect(keptSearch().criteria).toEqual(DEFAULT_CRITERIA);
    const criteria = { ...DEFAULT_CRITERIA, colors: ["R"], cmcMax: 3 };
    const left = {
      criteria,
      searched: criteria,
      view: "list" as const,
      sort: { column: "cmc" as const, descending: true },
      filters: {},
    };
    keepSearch(left);
    expect(keptSearch()).toEqual(left);
    // A filter added since is as it starts; one that is gone is dropped.
    const older: Partial<Criteria> = { ...criteria };
    delete older.lang;
    localStorage.setItem(
      "proxic.deckBuilder.search",
      JSON.stringify({ criteria: { ...older, gone: 1 }, searched: null }),
    );
    expect(keptSearch().criteria).toEqual(criteria);
    localStorage.setItem("proxic.deckBuilder.search", "{");
    expect(keptSearch().criteria).toEqual(DEFAULT_CRITERIA);
  });
});

describe("spec 0292: what a + adds", () => {
  const printing = (id: string, more: Partial<WindowPrinting> = {}): WindowPrinting => ({
    id,
    set: id,
    setName: id,
    number: "1",
    released: "2020-01-01",
    artist: "Someone",
    lang: "en",
    paper: true,
    hasPicture: true,
    backFace: false,
    layout: "normal",
    ...more,
  });
  const card = (...printings: WindowPrinting[]) => ({
    name: "Goblin Guide",
    printings,
    formats: [],
  });

  it("is the printing on show, a digital one too; the newest paper one when that has no picture", () => {
    const newest = printing("2x2", { released: "2022-01-01" });
    const old = printing("zen", { released: "2009-01-01" });
    const digital = printing("prm", { paper: false });
    const bare = printing("astx", { hasPicture: false });
    const all = card(newest, digital, bare, old);
    expect(printingToAdd(all, "zen")?.setCode).toBe("ZEN");
    expect(printingToAdd(all, "prm")?.setCode).toBe("PRM");
    expect(printingToAdd(all, "astx")?.setCode).toBe("2X2");
    expect(printingToAdd(card(bare), "astx")).toBeNull();
  });

  it("is 1 of each picked card from the compare bar, to the deck or the sideboard", () => {
    const added: boolean[] = [];
    const picked = [
      {
        id: "a",
        line: { quantity: 1, cardName: "Goblin Guide" },
        typeLine: "Creature",
        foldedRules: "",
      },
    ];
    const c = render(
      <CompareBar
        picked={picked}
        refused={0}
        onAdd={(sideboard) => added.push(sideboard)}
        onTakeOut={() => {}}
        onCompare={() => {}}
        onClear={() => {}}
      />,
    ).container;
    fireEvent.click(button(c, "Add 1 of Each"));
    fireEvent.click(button(c, "To Sideboard"));
    expect(added).toEqual([false, true]);
  });
});

describe("spec 0292: the close-up", () => {
  const card = (name: string, backArtUrl?: string) => ({
    lineNumber: 0,
    quantity: 1,
    cardName: name,
    resolutionStatus: "RESOLVED" as const,
    artUrl: "/api/card-pictures/x",
    ...(backArtUrl ? { backArtUrl } : {}),
  });
  const turn = (c: HTMLElement) => c.querySelector<HTMLElement>(".pa-zoom-card")!.style.transform;

  it("shows a two-faced card's back, and turns any card; a split card starts on its side", () => {
    const c = render(
      <CardZoom
        cards={[card("Delver of Secrets", "/api/card-pictures/x?face=1"), card("Fire // Ice")]}
        index={1}
        onIndex={() => {}}
        onClose={() => {}}
        turnOf={(i) => (i === 1 ? 90 : 0)}
      />,
    ).container;
    expect(turn(c)).toContain("rotate(90deg)");
    expect(button(c, "Turn Over")).toBeUndefined();
    act(() => void fireEvent.click(button(c, "Rotate")));
    expect(turn(c)).toContain("rotate(180deg)");
    cleanup();
    const two = render(
      <CardZoom
        cards={[card("Delver of Secrets", "/api/card-pictures/x?face=1")]}
        index={0}
        onIndex={() => {}}
        onClose={() => {}}
        turnOf={() => 0}
      />,
    ).container;
    expect(turn(two)).toBe("");
    act(() => void fireEvent.click(button(two, "Turn Over")));
    expect(two.querySelector(".pa-zoom-art img")!.getAttribute("src")).toContain("face=1");
  });
});
