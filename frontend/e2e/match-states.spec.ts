// Spec 0186 (Phase 12 Standard 6 step e; Decisions 49-52) -- the states the
// game now sends, and (spec 0188, Decision 56) the blue block tether, in a
// real game page on the real server (TEST-003):
//
//  - a permanent's `states` as sigils in its left column: can't attack or
//    block, goaded (naming who), borrowed (violet, naming the owner and how
//    long), Class level with its number, leaves at end of turn;
//  - pointing at the borrowed sigil (a real mouse move): its note says whose
//    it is and for how long, on each page in that page's own words;
//  - a blue tether ties each blocked attacker to its blockers: a line from
//    each blocker's foot to one small blue shield just above the attacker,
//    never over a card's name, on both pages (each sees the fight from its
//    own side); pointing at an attacker brightens its tether and dims the
//    other; no clasp, no shield-and-swords mark anywhere;
//  - spec 0196: a permanent that named a card (Pithing Needle) wears the bone
//    "chosen" sigil; pointing at it says the name on both pages, and the
//    close-up's "Sigils on this card" lists it (a real right-click);
//  - spec 0197 (Decision 69, Canvas 23): a solved Case, a harnessed card, a
//    used exhaust ability and a battle's protector wear their bone sigils on
//    both pages; each note says it (the protector "Protected by you" on its
//    protector's page, the other's name in their colour on the other), and
//    the close-ups list them.
//
// What the worker sends was proven by its own tests (States0186Test) and the
// Mechanics Lab (check-states.py: Pacifism, Act of Treason, a goad and its
// refusal, Ball Lightning, against the real worker). Here a real game is
// started and the board is said to both pages as the worker says it
// (routeWebSocket), with the guest's own cards on the table.

import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, sharedDeck, startAMatch } from "./match-helpers";
import { WholeBoards } from "../src/delta";

type Frame = Record<string, unknown>;
const SHOTS = join(process.cwd(), "test-results", "seen", "0186");
const SHOTS_0196 = join(process.cwd(), "test-results", "seen", "0196");
const SHOTS_0197 = join(process.cwd(), "test-results", "seen", "0197");
const QUICK = { timeout: 5_000 };

async function still(page: Page) {
  await page
    .waitForFunction(
      () => document.getAnimations().filter((a) => a.playState === "running").length === 0,
      undefined,
      { timeout: 8_000 },
    )
    .catch(() => undefined);
  await page.waitForTimeout(400);
}

async function shot(page: Page, name: string) {
  await still(page);
  await page.screenshot({ path: join(SHOTS, name) });
}

/** A page's socket, said again: its boards kept whole, its own boards held while [holding]. */
function relay(page: Page) {
  const r = {
    client: null as WebSocketRoute | null,
    lastSnap: "",
    seat: 0,
    holding: false,
    send: (frame: Frame) => r.client?.send(JSON.stringify(frame)),
  };
  const whole = new WholeBoards();
  return page
    .routeWebSocket("**/ws/matches/**", (ws) => {
      r.client = ws;
      const server = ws.connectToServer();
      server.onMessage((m) => {
        if (typeof m !== "string") return ws.send(m);
        if (/"MATCH_(SNAPSHOT|DELTA)"/.test(m)) {
          r.lastSnap = whole.take(m);
          r.seat = (JSON.parse(r.lastSnap) as { state: { seat: number } }).state.seat;
          if (!r.holding) ws.send(r.lastSnap);
          return;
        }
        if (r.holding && /"(DECISION_|MATCH_ASKING)/.test(m)) return;
        ws.send(m);
      });
      ws.onMessage((m) => server.send(m));
    })
    .then(() => r);
}

test("0186: states as sigils with their notes; 0188: the blue block tether; 0196: a chosen name; 0197: five statuses", async ({
  browser,
}) => {
  test.setTimeout(420_000);
  const hostContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const host = await hostContext.newPage();
  await signIn(host);
  await clearEverything(host);
  const guestContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const guest = await guestContext.newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  const h = await relay(host);
  const g = await relay(guest);

  try {
    const deck = await sharedDeck(
      host,
      guest,
      join(process.cwd(), "..", "Test Deck", "ci-deck.zip"),
    );
    await startAMatch(host, guest, deck);
    await expect.poll(() => g.seat > 0 && h.seat > 0, { timeout: 120_000 }).toBe(true);
    g.holding = true;
    h.holding = true;

    const gSnap = JSON.parse(g.lastSnap) as { state: Record<string, unknown> };
    const hand = gSnap.state["hand"] as Frame[];
    const players = gSnap.state["players"] as { seat: number; name: string }[];
    const base = (i: number) => hand[i % hand.length]!;
    const creature = (i: number, id: string, seat: number, over: Frame): Frame => ({
      ...base(i),
      id,
      seat,
      owner: seat,
      known: true,
      faceDown: false,
      kind: "creature",
      types: "Creature — Test",
      power: 3,
      toughness: 3,
      damage: 0,
      tapped: false,
      attacking: false,
      blocking: false,
      sick: false,
      counters: [],
      keywords: [],
      ...over,
    });
    const you = g.seat;
    const them = h.seat;
    const theirName = players.find((p) => p.seat === them)!.name;
    const yourName = players.find((p) => p.seat === you)!.name;
    const A1 = "card:9601"; // blocked by two: two lines into one shield
    const A2 = "card:9602"; // blocked by one
    const B1 = "card:9701";
    const B2 = "card:9702";
    const B3 = "card:9703";
    const BORROWED = "card:9610";
    const PACIFIED = "card:9611";
    const CLASS = "card:9612";
    const GOADED = "card:9710";
    const NEEDLE = "card:9711"; // spec 0196: theirs, naming a card
    const CASE = "card:9620"; // spec 0197: yours, solved
    const STONE = "card:9621"; // spec 0197: yours, harnessed
    const GOBLIN = "card:9720"; // spec 0197: theirs, its exhaust used
    const BATTLE = "card:9622"; // spec 0197: yours, protected by them
    // The five in the fight each have a name of their own. They are made
    // from the dealt hand's cards, and two of the same name (two Plains)
    // are identical once the fight is over and stack (spec 0036): A2, or
    // B3, then has no card of its own and the gap after combat cannot be
    // read (CI 2026-12-17, A1 and A2 both Plains). The deal is random.
    const own = (name: string) => ({ name });
    const table: Frame[] = [
      creature(0, A1, you, { attacking: true, tapped: true, ...own("Test Attacker One") }),
      creature(1, A2, you, { attacking: true, tapped: true, ...own("Test Attacker Two") }),
      // Theirs, borrowed by you until end of turn (Act of Treason).
      creature(2, BORROWED, you, {
        owner: them,
        states: { borrowed: { until: ["EOT"], from: "Act of Treason" } },
      }),
      creature(3, PACIFIED, you, {
        states: { cantAttack: true, cantBlock: true, leaves: { at: "end", to: "sacrifice" } },
      }),
      creature(4, CLASS, you, {
        kind: "enchantment",
        types: "Enchantment — Class",
        states: { classLevel: 2 },
      }),
      creature(5, B1, them, { blocking: true, blocks: A1, ...own("Test Blocker One") }),
      creature(6, B2, them, { blocking: true, blocks: A1, ...own("Test Blocker Two") }),
      creature(7, B3, them, { blocking: true, blocks: A2, ...own("Test Blocker Three") }),
      creature(8, GOADED, them, { states: { goadedBy: [you] } }),
      creature(9, NEEDLE, them, {
        kind: "artifact",
        types: "Artifact",
        power: null,
        toughness: null,
        states: { chosenNames: ["Grim Lavamancer"] },
      }),
      creature(10, CASE, you, {
        kind: "enchantment",
        types: "Enchantment — Case",
        power: null,
        toughness: null,
        states: { solved: true },
      }),
      creature(11, STONE, you, {
        kind: "artifact",
        types: "Legendary Artifact — Infinity Stone",
        power: null,
        toughness: null,
        states: { harnessed: true },
      }),
      creature(12, GOBLIN, them, {
        states: {
          onceOnly: [
            {
              kind: "exhaust",
              text: "{2}{R}: Discard up to two cards, then draw that many cards. Put a +1/+1 counter on this creature.",
              used: true,
            },
          ],
        },
      }),
      creature(13, BATTLE, you, {
        kind: "battle",
        types: "Battle — Siege",
        power: null,
        toughness: null,
        counters: [{ name: "DEFENSE", count: 5 }],
        states: { protector: them },
      }),
    ];
    let revision = 3_000_000;
    const board = (r: typeof g, calm = false) => {
      const snap = JSON.parse(r.lastSnap) as { state: Record<string, unknown> };
      snap.state["stateRevision"] = ++revision;
      snap.state["battlefield"] = calm
        ? table.map((c) => ({
            ...c,
            attacking: false,
            tapped: false,
            blocking: false,
            blocks: undefined,
          }))
        : table;
      snap.state["phase"] = calm ? "MAIN2" : "COMBAT_DECLARE_BLOCKERS";
      snap.state["activeSeat"] = you;
      snap.state["priority"] = you;
      snap.state["combat"] = calm
        ? null
        : {
            attackers: [
              { id: A1, target: { player: them } },
              { id: A2, target: { player: them } },
            ],
            blocks: [
              { blocker: B1, attacker: A1 },
              { blocker: B2, attacker: A1 },
              { blocker: B3, attacker: A2 },
            ],
          };
      r.send(snap);
    };
    const card = (page: Page, id: string) => page.locator(`button.bf-card[data-object-id="${id}"]`);
    /** The empty run between two cards straight down (or up) the line x. */
    const gapAt = (page: Page, x: number, one: string, other: string) =>
      page.evaluate(
        ([x, one, other]) => {
          const ids: (string | null)[] = [];
          for (let y = 150; y < 950; y += 0.5)
            ids.push(
              document
                .elementsFromPoint(x, y)
                .map((e) => e.closest<HTMLElement>("button.bf-card")?.dataset.objectId ?? null)
                .find((id) => id === one || id === other) ?? null,
            );
          const lastOf = (id: string) => ids.lastIndexOf(id);
          const firstOf = (id: string) => ids.indexOf(id);
          const [hi, lo] = firstOf(one) < firstOf(other) ? [one, other] : [other, one];
          return (firstOf(lo) - lastOf(hi) - 1) * 0.5;
        },
        [x, one, other] as const,
      );
    // Said again until both pages show it (a page may still be settling its
    // socket when the first one goes).
    await expect
      .poll(
        async () => {
          if ((await card(guest, A1).count()) === 0) board(g);
          if ((await card(host, A1).count()) === 0) board(h);
          return (await card(guest, A1).count()) + (await card(host, A1).count());
        },
        { timeout: 30_000, intervals: [500, 1_000, 2_000] },
      )
      .toBe(2);
    await expect(card(guest, A1)).toBeVisible(QUICK);
    await expect(card(host, A1)).toBeVisible(QUICK);
    const sigils = (page: Page, id: string) =>
      card(page, id)
        .locator(".bf-badges [data-sigil]")
        .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.sigil));

    // The states, as sigils, on both pages.
    for (const page of [guest, host]) {
      expect(await sigils(page, BORROWED)).toContain("borrowed");
      expect(await sigils(page, PACIFIED)).toEqual(expect.arrayContaining(["noboth", "leaves"]));
      expect(await sigils(page, CLASS)).toContain("classlevel");
      expect(await sigils(page, GOADED)).toContain("goaded");
      expect(await sigils(page, NEEDLE)).toContain("chosen");
      expect(await sigils(page, CASE)).toContain("casesolved");
      expect(await sigils(page, STONE)).toContain("harnessed");
      expect(await sigils(page, GOBLIN)).toContain("used");
      expect(await sigils(page, BATTLE)).toContain("protector");
      for (const [id, sigil] of [
        [CASE, "casesolved"],
        [STONE, "harnessed"],
        [GOBLIN, "used"],
        [BATTLE, "protector"],
      ] as const)
        await expect(card(page, id).locator(`[data-sigil="${sigil}"]`)).toHaveAttribute(
          "data-rim",
          "bone",
        );
      await expect(card(page, NEEDLE).locator('[data-sigil="chosen"]')).toHaveAttribute(
        "data-rim",
        "bone",
      );
      await expect(card(page, BORROWED).locator('[data-sigil="borrowed"]')).toHaveAttribute(
        "data-rim",
        "violet",
      );
    }
    await expect(card(guest, CLASS).locator(".bf-sigil-n")).toHaveText("2");

    // The tethers (spec 0188): one per blocked attacker, a line per blocker
    // into one blue shield, clear of every card's name; no clasp, no swords.
    for (const page of [guest, host]) {
      const who = page === guest ? "guest" : "host";
      await expect(page.locator("[data-block-tether]")).toHaveCount(2);
      await expect(page.locator("[data-clasp], [data-swords], .bf-swords-mark")).toHaveCount(0);
      const one = page.locator(`[data-block-tether][data-attacker="${A1}"]`);
      expect(await one.getAttribute("data-blockers").then((b) => b!.split(" ").sort())).toEqual([
        B1,
        B2,
      ]);
      await expect(one.locator(".bf-block-tether-line")).toHaveCount(2);
      await expect(
        page.locator(`[data-block-tether][data-attacker="${A2}"] .bf-block-tether-line`),
      ).toHaveCount(1);
      // Measured once the cards have glided into line. Drawn and arrived
      // (not held at nothing).
      await still(page);
      await expect
        .poll(() =>
          page
            .locator(".bf-block-tether-in")
            .evaluateAll((els) => els.map((e) => Number(getComputedStyle(e).opacity))),
        )
        .toEqual([1, 1]);
      for (const [attacker, blockers] of [
        [A1, [B1, B2]],
        [A2, [B3]],
      ] as const) {
        const shield = (await page
          .locator(
            `[data-block-tether][data-attacker="${attacker}"] .bf-block-tether-shield circle`,
          )
          .first()
          .boundingBox())!;
        const sc = { x: shield.x + shield.width / 2, y: shield.y + shield.height / 2 };
        const rad = shield.width / 2;
        // Canvas 14: about 9 px (11 with its dark ring) at 1920x1080.
        expect(rad, `${who}: ${attacker} shield size`).toBeGreaterThan(8);
        expect(rad, `${who}: ${attacker} shield size`).toBeLessThan(14);
        // In the gap by its attacker: between the attacker and its blockers.
        const a = (await card(page, attacker).boundingBox())!;
        expect(sc.x, `${who}: over ${attacker}`).toBeGreaterThan(a.x);
        expect(sc.x, `${who}: over ${attacker}`).toBeLessThan(a.x + a.width);
        const bTop = Math.min(
          ...(await Promise.all(blockers.map((b) => card(page, b).boundingBox()))).map((b) => b!.y),
        );
        const attackerBelow = a.y > bTop;
        expect(
          Math.abs(sc.y - (attackerBelow ? a.y : a.y + a.height)),
          `${who}: ${attacker}'s shield at its edge facing the blockers`,
        ).toBeLessThan(rad + 10);
        // Owner 2026-12-11: while blocks are set the gap is wide (28 px),
        // measured down the shield's line between the two cards.
        for (const b of blockers)
          expect(
            await gapAt(page, sc.x, b, attacker),
            `${who}: ${b} to ${attacker} gap`,
          ).toBeGreaterThanOrEqual(26);
        // Touching no text: every name and bottom line of the fight clear of it.
        for (const id of [attacker, ...blockers]) {
          for (const bar of await card(page, id).locator(".bf-bar").all()) {
            const r = (await bar.boundingBox())!;
            const nx = Math.max(r.x, Math.min(sc.x, r.x + r.width));
            const ny = Math.max(r.y, Math.min(sc.y, r.y + r.height));
            expect(
              Math.hypot(sc.x - nx, sc.y - ny),
              `${who}: ${attacker}'s shield clear of ${id}'s words`,
            ).toBeGreaterThanOrEqual(rad - 0.5);
          }
        }
        // Each line visibly curves down to the shield (at least 10 px).
        for (const h of await page
          .locator(`[data-block-tether][data-attacker="${attacker}"] .bf-block-tether-line`)
          .evaluateAll((els) => els.map((e) => (e as SVGGraphicsElement).getBBox().height)))
          expect(h, `${who}: ${attacker}'s line drops`).toBeGreaterThanOrEqual(10);
      }
    }
    await shot(guest, "1-guest-states-and-tethers.png");
    await shot(host, "2-host-states-and-tethers.png");

    // Pointing at the attacker with two blockers: its tether brightens, the other dims.
    const a1 = (await card(guest, A1).boundingBox())!;
    await guest.mouse.move(a1.x + a1.width * 0.2, a1.y + a1.height / 2);
    await expect(guest.locator(`[data-block-tether][data-attacker="${A1}"]`)).toHaveClass(
      /bf-block-tether-hot/,
      QUICK,
    );
    await expect(guest.locator(`[data-block-tether][data-attacker="${A2}"]`)).toHaveClass(
      /bf-block-tether-dim/,
    );
    await shot(guest, "3-guest-tether-pointed.png");
    await guest.mouse.move(5, 5);

    // Pointing at the borrowed sigil: whose it is, and for how long.
    const note = (page: Page) => page.locator(".bf-sigil-note");
    const point = async (page: Page, id: string, sigil: string) => {
      const box = (await card(page, id).locator(`[data-sigil="${sigil}"]`).boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    };
    await point(guest, BORROWED, "borrowed");
    await expect(note(guest)).toContainText(`Owned by ${theirName}`, QUICK);
    await expect(note(guest)).toContainText("Yours until end of turn (Act of Treason).");
    await shot(guest, "4-guest-borrowed-note.png");
    await point(host, BORROWED, "borrowed");
    await expect(note(host)).toContainText("Owned by you", QUICK);
    await expect(note(host)).toContainText(`${yourName} controls it until end of turn`);
    await shot(host, "5-host-borrowed-note.png");
    await point(host, GOADED, "goaded");
    await expect(note(host)).toContainText(`Goaded by ${yourName}`, QUICK);
    await guest.mouse.move(5, 5);
    await host.mouse.move(5, 5);

    // Spec 0196: the name the Needle named, pointed at on both pages, then
    // in each page's close-up (a real right-click), under "Sigils on this card".
    for (const [page, who] of [
      [guest, "guest"],
      [host, "host"],
    ] as const) {
      await point(page, NEEDLE, "chosen");
      await expect(note(page)).toContainText("Chosen: Grim Lavamancer", QUICK);
      await expect(note(page)).toContainText("The choice made for it.");
      await still(page);
      await page.screenshot({ path: join(SHOTS_0196, `1-${who}-chosen-name-note.png`) });
      await page.mouse.move(5, 5);
      const closeUp = page.locator(".gs-inspect");
      await card(page, NEEDLE).click({ button: "right" });
      await expect(closeUp).toBeVisible(QUICK);
      const line = closeUp.locator(
        '.gs-cu-section[aria-label="Sigils on this card"] [data-sigil-key="state:chosen"]',
      );
      await expect(line).toContainText("Chosen: Grim Lavamancer", QUICK);
      await expect(line.locator('[data-sigil="chosen"]')).toHaveAttribute("data-rim", "bone");
      await still(page);
      await page.screenshot({ path: join(SHOTS_0196, `2-${who}-chosen-name-closeup.png`) });
      await page.keyboard.press("Escape");
      await expect(closeUp).toHaveCount(0, QUICK);
    }

    // Spec 0197: each of the five pointed at on both pages, and in the close-up.
    const theirsColour = (page: Page) =>
      note(page)
        .locator(".bf-said-theirs")
        .evaluateAll((els) => els.map((e) => getComputedStyle(e).color));
    for (const [page, who] of [
      [guest, "guest"],
      [host, "host"],
    ] as const) {
      const said: [string, string, string[]][] = [
        [
          CASE,
          "casesolved",
          ["Case solved", 'Its "Solved" ability works for the rest of the game.'],
        ],
        [STONE, "harnessed", ["Harnessed", "Its ∞ ability works for the rest of the game."]],
        [
          GOBLIN,
          "used",
          ["Exhaust used", "{2}{R}: Discard up to two cards", "It can't be used again."],
        ],
        [
          BATTLE,
          "protector",
          page === host
            ? ["Protected by you", "You defend it."]
            : [`Protected by ${theirName}`, `${theirName} defends it.`],
        ],
      ];
      for (const [id, sigil, words] of said) {
        await point(page, id, sigil);
        for (const w of words) await expect(note(page)).toContainText(w, QUICK);
        if (sigil === "protector")
          // The other player's name in their words' colour (spec 0192), only on the other page.
          expect(await theirsColour(page)).toEqual(page === guest ? ["rgb(244, 120, 112)"] : []);
        await still(page);
        await page.screenshot({ path: join(SHOTS_0197, `1-${who}-${sigil}-note.png`) });
        await page.mouse.move(5, 5);
      }
      const closeUp = page.locator(".gs-inspect");
      for (const [id, sigil, words] of said) {
        await card(page, id).click({ button: "right" });
        await expect(closeUp).toBeVisible(QUICK);
        const line = closeUp.locator(
          `.gs-cu-section[aria-label="Sigils on this card"] [data-sigil-key="state:${sigil}"]`,
        );
        for (const w of words) await expect(line).toContainText(w, QUICK);
        await still(page);
        await page.screenshot({ path: join(SHOTS_0197, `2-${who}-${sigil}-closeup.png`) });
        await page.keyboard.press("Escape");
        await expect(closeUp).toHaveCount(0, QUICK);
      }
    }

    // After combat (spec 0188): the tethers fade and the fight glides back
    // together -- the gap is the table's own again.
    board(g, true);
    board(h, true);
    for (const page of [guest, host]) {
      await expect(page.locator("[data-block-tether]")).toHaveCount(0, QUICK);
      await still(page);
      const a = (await card(page, A2).boundingBox())!;
      const b = (await card(page, B3).boundingBox())!;
      const gap = Math.max(a.y - (b.y + b.height), b.y - (a.y + a.height));
      expect(gap, "the gap after combat").toBeLessThan(16);
      expect(gap, "the gap after combat").toBeGreaterThan(4);
    }
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
});
