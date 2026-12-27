// @vitest-environment jsdom

// Spec 0279 (Phase 13 step 9, Decision 155, Canvas 81) -- the print window
// against a stand-in server with the canvas's Rakdos Goblins: the red block
// for Mogg Fanatic's printing with no picture and its pictured printings
// (Q4 A), Make the PDF off until it is picked, the ticks recounting the pages
// (Q2 A), the tokens filling the last page (Q3 B), the progress's two steps
// and the finished PDF (Q5 A), closing the window stopping the job, and a
// Deck Depot pick by someone not the owner used for this PDF only. The sheet
// itself is counted and made on the server (ProxyPdfTest, ProxyPrintsTest).

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PrintProxies } from "./PrintProxies";
import type { PrintJob, PrintPlan, SheetLayout } from "./proxyPrint";

const full = (n: number) => Array.from({ length: n }, () => [9, 0, 0] as [number, number, number]);
const layout = (
  main: boolean,
  side: boolean,
  brought: boolean,
  pages: [number, number, number][],
  tokens: number[],
): SheetLayout => ({ main, side, brought, pages, tokens });

const MOGG = {
  cardName: "Mogg Fanatic",
  setCode: "PMEI",
  collectorNumber: "1",
  copies: 4,
  canPick: true,
};

const rakdos = (noPicture = [MOGG]): PrintPlan => ({
  deckName: "Rakdos Goblins",
  mainCards: 60,
  mainProxies: 62,
  twoFaced: [{ name: "Fell the Profane // Fell Mire", copies: 2 }],
  sideProxies: 3,
  sideCards: [
    { name: "Smash to Smithereens", copies: 2 },
    { name: "Goblin Rabblemaster", copies: 1 },
  ],
  brought: [
    { name: "Goblin", makers: "Krenko, Mob Boss", faces: 1 },
    { name: "Goblin", makers: "Goblin Rabblemaster", faces: 1 },
  ],
  noPicture,
  leftOut: [],
  layouts: [
    layout(true, true, true, [...full(6), [8, 1, 0], [0, 2, 7]], [4, 3]),
    layout(true, true, false, [...full(6), [8, 1, 0], [0, 2, 0]], [0, 0]),
    layout(true, false, true, [...full(6), [8, 0, 1], [0, 0, 1]], [1, 1]),
    layout(true, false, false, [...full(6), [8, 0, 0]], [0, 0]),
  ],
});

const job = (stage: PrintJob["stage"], done: number, total: number, current: string | null) => ({
  jobId: "j1",
  stage,
  done,
  total,
  current,
  pictures: 21,
  pages: 8,
  cards: 72,
  main: 62,
  side: 3,
  brought: 7,
  notFetched: [],
  fileName: "Rakdos Goblins proxies.pdf",
  problem: null,
});

const reply = (body: unknown, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
  );
const settle = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
const wait = async (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
  await settle();
};

let calls: { url: string; method: string; body: unknown }[];
let plan: PrintPlan;
let jobs: PrintJob[];
let reprintStatus: number;
/** Until then the start of a job is not answered. */
let starting: Promise<void>;
let noPrintings: boolean;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout"] });
  calls = [];
  plan = rakdos();
  jobs = [];
  reprintStatus = 200;
  starting = Promise.resolve();
  noPrintings = false;
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      const body = init?.body ? (JSON.parse(init.body as string) as unknown) : null;
      calls.push({ url, method, body });
      if (url === "/api/print/plan") return reply(plan);
      if (url.startsWith("/api/cards/printings") && noPrintings) return reply({}, 500);
      if (url.startsWith("/api/cards/printings"))
        return reply({
          name: "Mogg Fanatic",
          printings: [
            { id: "p1", set: "pmei", number: "1", hasPicture: false, released: "2025-01-01" },
            { id: "p2", set: "tpr", number: "137", hasPicture: true, released: "2015-01-01" },
            { id: "p3", set: "tmp", number: "190", hasPicture: true, released: "1997-10-14" },
          ].map((p) => ({
            setName: null,
            artist: "",
            lang: "en",
            paper: true,
            backFace: false,
            layout: "normal",
            ...p,
          })),
        });
      if (url === "/api/print/jobs" && method === "POST")
        return starting.then(() => reply(jobs.shift(), 202));
      if (url === "/api/print/jobs/j1" && method === "GET")
        return jobs.length > 0 ? reply(jobs.shift()) : reply({}, 404);
      if (url.endsWith("/printing")) return reply({}, reprintStatus);
      if (method === "DELETE") return Promise.resolve(new Response(null, { status: 204 }));
      return reply({}, 404);
    }),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const make = () => screen.getByRole<HTMLButtonElement>("button", { name: "Make the PDF" });
const pagesLine = () => document.querySelector(".pa-print-pages-line")?.textContent;
const tick = (title: string) => screen.getByRole("button", { name: new RegExp(`^.?${title}`) });
const working = { workingDeckId: "w1", lines: [] };

describe("spec 0279: the print window", () => {
  it("holds Make the PDF until Mogg Fanatic's printing is picked, from its pictured printings", async () => {
    const reprint = vi.fn();
    const { rerender } = render(
      <PrintProxies
        source={working}
        deckName="Rakdos Goblins"
        onReprint={reprint}
        onClose={() => {}}
      />,
    );
    await settle();
    expect(screen.getByText("Print Proxies: Rakdos Goblins")).toBeTruthy();
    expect(
      screen.getByText("Mogg Fanatic (PMEI 1) has no picture: pick a printing that has one"),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "4 copies in the deck. The printing you click goes into Rakdos Goblins for all 4, and the PDF can be made.",
      ),
    ).toBeTruthy();
    // Only the printings with a picture, newest first.
    expect([...document.querySelectorAll(".pa-print-tile")].map((t) => t.textContent)).toEqual([
      "TPR 1372015",
      "TMP 1901997",
    ]);
    expect(make().disabled).toBe(true);
    expect(screen.getByText("Pick a printing for Mogg Fanatic first.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /TPR 137/ }));
    expect(reprint).toHaveBeenCalledWith(MOGG, { setCode: "TPR", collectorNumber: "137" });

    // The deck saved with it: the plan read again has no block.
    plan = rakdos([]);
    rerender(
      <PrintProxies
        source={{
          ...working,
          lines: [
            { quantity: 4, cardName: "Mogg Fanatic", setCode: "TPR", collectorNumber: "137" },
          ],
        }}
        deckName="Rakdos Goblins"
        onReprint={reprint}
        onClose={() => {}}
      />,
    );
    await settle();
    expect(document.querySelector(".pa-print-block")).toBeNull();
    expect(make().disabled).toBe(false);
  });

  it("counts each tick's proxies and recounts the pages on every tick", async () => {
    plan = rakdos([]);
    render(<PrintProxies source={working} deckName="Rakdos Goblins" onClose={() => {}} />);
    await settle();
    expect(
      screen.getByText(
        "60 cards. Fell the Profane // Fell Mire has 2 faces, so its 2 copies print 4.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("2 Smash to Smithereens, 1 Goblin Rabblemaster.")).toBeTruthy();
    expect(
      screen.getByText(
        "4 Goblin from Krenko, Mob Boss and 3 Goblin from Goblin Rabblemaster: one of each, then they fill the last page.",
      ),
    ).toBeTruthy();
    expect([...document.querySelectorAll(".pa-print-count")].map((c) => c.textContent)).toEqual([
      "62proxies",
      "3proxies",
      "7proxies",
    ]);
    expect(pagesLine()).toBe("8pages · 72 cards · no empty places");
    expect(document.querySelectorAll(".pa-print-sheet")).toHaveLength(8);
    const last = [...document.querySelectorAll(".pa-print-sheet")].at(-1)!;
    expect(last.querySelectorAll(".pa-print-brought")).toHaveLength(7);
    expect(last.querySelectorAll(".pa-print-side")).toHaveLength(2);

    fireEvent.click(tick("Sideboard"));
    fireEvent.click(tick("Brought with the Deck"));
    expect(pagesLine()).toBe("7pages · 62 cards · 1 empty place");
    fireEvent.click(tick("Brought with the Deck"));
    // With the sideboard out, the main deck fills its page: one Goblin of each, on a page of its own.
    expect(pagesLine()).toBe("8pages · 64 cards · 8 empty places");
    expect(
      screen.getByText("1 Goblin from Krenko, Mob Boss and 1 Goblin from Goblin Rabblemaster."),
    ).toBeTruthy();
  });

  it("makes the PDF through its two steps, then offers it to download or open", async () => {
    plan = rakdos([]);
    jobs = [
      job("PICTURES", 0, 21, null),
      job("PICTURES", 12, 21, "Goblin Warchief"),
      job("LAYOUT", 40, 72, null),
      job("READY", 72, 72, null),
    ];
    render(<PrintProxies source={working} deckName="Rakdos Goblins" onClose={() => {}} />);
    await settle();
    fireEvent.click(tick("Sideboard"));
    fireEvent.click(tick("Sideboard"));
    fireEvent.click(make());
    await settle();
    expect(calls.find((c) => c.url === "/api/print/jobs")?.body).toEqual({
      workingDeckId: "w1",
      lines: [],
      main: true,
      side: true,
      brought: true,
    });
    expect(screen.getByText("Getting the card pictures")).toBeTruthy();
    await wait(400);
    expect(screen.getByText("12 of 21 pictures · Goblin Warchief")).toBeTruthy();
    expect(screen.getByText("57%")).toBeTruthy();
    expect(screen.getByText("Get the 21 card pictures from Scryfall")).toBeTruthy();
    expect(screen.getByText("Lay out 8 pages, 72 cards")).toBeTruthy();
    expect(screen.getByText("Closing the window stops it too.")).toBeTruthy();
    await wait(400);
    expect(screen.getByText("Laying out the pages")).toBeTruthy();
    expect(screen.getByText("40 of 72 cards placed · page 5 of 8")).toBeTruthy();
    await wait(400);
    expect(screen.getByText("Rakdos Goblins proxies.pdf is ready")).toBeTruthy();
    expect(
      screen.getByText(
        "8 pages, 72 cards: 62 main deck, 3 sideboard, 7 tokens. Kept until tomorrow's clean-up.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Download PDF" }).getAttribute("href")).toBe(
      "/api/print/jobs/j1/pdf",
    );
    expect(screen.getByRole("link", { name: "Open in a New Tab" }).getAttribute("href")).toBe(
      "/api/print/jobs/j1/pdf?inline=1",
    );
    // Nothing happens to the file until Pat picks one; polling has stopped.
    const asked = calls.length;
    await wait(2000);
    expect(calls.length).toBe(asked);
  });

  it("stops the job when the window is closed mid-way", async () => {
    plan = rakdos([]);
    jobs = [job("PICTURES", 3, 21, "Goblin Guide")];
    const closed = vi.fn();
    render(<PrintProxies source={working} deckName="Rakdos Goblins" onClose={closed} />);
    await settle();
    fireEvent.click(make());
    await settle();
    fireEvent.keyDown(document.querySelector(".pa-print-window")!, { key: "Escape" });
    await settle();
    expect(closed).toHaveBeenCalled();
    expect(calls.some((c) => c.method === "DELETE" && c.url === "/api/print/jobs/j1")).toBe(true);
  });

  it("from Deck Depot, a pick by someone not the owner is used for this PDF only and says so", async () => {
    reprintStatus = 409;
    render(
      <PrintProxies
        source={{ deckId: "d1", swaps: [] }}
        deckName="Rakdos Goblins"
        onClose={() => {}}
      />,
    );
    await settle();
    plan = rakdos([]);
    fireEvent.click(screen.getByRole("button", { name: /TMP 190/ }));
    await settle();
    expect(calls.find((c) => c.url === "/api/decks/d1/printing")?.body).toEqual({
      cardName: "Mogg Fanatic",
      fromSet: "PMEI",
      fromNumber: "1",
      setCode: "TMP",
      collectorNumber: "190",
    });
    expect(
      screen.getByText(
        "Mogg Fanatic: used for this PDF only. Only the deck's owner can change its printing.",
      ),
    ).toBeTruthy();
    const plans = calls.filter((c) => c.url === "/api/print/plan");
    expect(plans.at(-1)?.body).toEqual({
      deckId: "d1",
      swaps: [
        {
          cardName: "Mogg Fanatic",
          fromSet: "PMEI",
          fromNumber: "1",
          setCode: "TMP",
          collectorNumber: "190",
        },
      ],
    });
    expect(make().disabled).toBe(false);
  });

  it("a job the server no longer has ends, and says the PDF could not be made", async () => {
    plan = rakdos([]);
    jobs = [job("PICTURES", 3, 21, null)];
    render(<PrintProxies source={working} deckName="Rakdos Goblins" onClose={() => {}} />);
    await settle();
    fireEvent.click(make());
    await settle();
    await wait(400);
    expect(screen.getByText("The PDF could not be made. Try again.")).toBeTruthy();
    expect(make().disabled).toBe(false);
  });

  it("two presses start one job, and closing before it has started stops it", async () => {
    plan = rakdos([]);
    jobs = [job("PICTURES", 0, 21, null)];
    let answer = () => {};
    starting = new Promise((done) => (answer = done));
    const { unmount } = render(
      <PrintProxies source={working} deckName="Rakdos Goblins" onClose={() => {}} />,
    );
    await settle();
    fireEvent.click(make());
    fireEvent.click(make());
    await settle();
    expect(calls.filter((c) => c.url === "/api/print/jobs")).toHaveLength(1);
    unmount();
    answer();
    await settle();
    expect(calls.at(-1)).toMatchObject({ method: "DELETE", url: "/api/print/jobs/j1" });
  });

  it("printings that could not be read say so, and are read again", async () => {
    noPrintings = true;
    render(<PrintProxies source={working} deckName="Rakdos Goblins" onClose={() => {}} />);
    await settle();
    expect(screen.getByText("The printings could not be loaded.")).toBeTruthy();
    noPrintings = false;
    fireEvent.click(screen.getByText("Try Again"));
    await settle();
    expect(document.querySelectorAll(".pa-print-tile")).toHaveLength(2);
  });

  it("an earlier refusal goes when another printing is picked", async () => {
    reprintStatus = 500;
    render(
      <PrintProxies
        source={{ deckId: "d1", swaps: [] }}
        deckName="Rakdos Goblins"
        onClose={() => {}}
      />,
    );
    await settle();
    plan = rakdos([]);
    fireEvent.click(screen.getByRole("button", { name: /TMP 190/ }));
    await settle();
    reprintStatus = 200;
    fireEvent.click(screen.getByRole("button", { name: /TPR 137/ }));
    await settle();
    expect(screen.queryByText("The server did not answer. Try again.")).toBeNull();
    expect(make().disabled).toBe(false);
  });
});
