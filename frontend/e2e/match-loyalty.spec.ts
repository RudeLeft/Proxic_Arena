// A planeswalker, activated in a browser — PHASE_06 §6.91, §6.105,
// AGENTS TEST-011, FORGE-RULE.
//
// WHY A SECOND MATCH SPEC. match.spec.ts asserts what is Arena's:
// one player asked at a time, the other told it is not theirs, an
// answer reaching Forge. It does that with whatever deck is to
// hand, and on CI that deck is 65 basic lands — a game which can
// never cast anything and so can never reach a decision that only
// a spell asks for.
//
// This one exists for one decision in particular. Elspeth
// Resplendent's +1 is the only shape in the pinned Forge pool that
// asks which KIND of counter to put on a creature, and her loyalty
// cost is what proved no planeswalker ability could be activated at
// all. Both were implemented from a survey rather than from a bug
// report; TEST-011 says that is not finished until it has been
// looked at.
//
// It is slow, it plays hundreds of real decisions through a real
// worker, and that is the point: the alternative is believing a
// unit test about a branch no game ever takes.

import { test, expect, type Locator, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { basename, extname, join } from "node:path";
import {
  importPackage,
  secondPassword,
  secondUser,
  shareOpenDeckWith,
  signIn,
  signInAs,
} from "./helpers";
import {
  answer,
  askedWords,
  choices,
  everyChoice,
  orLookAgain,
  clearEverything,
  gameResult,
  isAsked,
  matchPanel,
  passes,
  startAMatch,
  wordsOf,
} from "./match-helpers";
import { driveGame } from "./game-driver";

// Built by scripts/decks/make-ci-deck.mjs from
// protocol/fixtures/planeswalker-deck/. Skipped rather than failed
// when absent, like every other spec that needs a package: a
// missing fixture is a setup gap, not a defect in the code.
const loyaltyPackage = join(process.cwd(), "..", "Test Deck", "loyalty-deck.zip");

test("a planeswalker ability is paid for, and modal cards ask which mode", async ({ browser }) => {
  test.skip(!existsSync(loyaltyPackage), "no loyalty deck package built");

  const hostContext = await browser.newContext();
  const host = await hostContext.newPage();
  await signIn(host);
  await clearEverything(host);

  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  try {
    // --- the deck, imported for real -----------------------------
    //
    // Through the page, not the API: the import pipeline is what
    // turns a decklist into cards Forge can be given, and a deck
    // inserted behind it would not prove these cards resolve.
    await host.goto("/decks");

    // The display name is the PACKAGE FILENAME, not the decklist
    // inside it -- derived rather than written out again, because
    // the first version of this test hard-coded the decklist's
    // name and polled for sixty seconds for a deck that had
    // imported perfectly well under another one.
    const deckName = basename(loyaltyPackage, extname(loyaltyPackage));
    const mine = async () =>
      (
        (await (await host.request.get("/api/decks")).json()) as {
          mine: { displayName: string }[];
        }
      ).mine;

    if (!(await mine()).some((deck) => deck.displayName === deckName)) {
      // Forge resolves every card in the list; on a cold stack
      // that is minutes, not seconds.
      await importPackage(host, loyaltyPackage);
      await expect
        .poll(async () => (await mine()).some((d) => d.displayName === deckName), {
          timeout: 60_000,
        })
        .toBe(true);
    }

    // Shared with the guest, checked through the API rather than
    // the panel's wording — what matters is that the guest can
    // select it.
    const guestCanSee = async () =>
      (
        (await (await guest.request.get("/api/decks")).json()) as {
          sharedWithMe: { displayName: string }[];
        }
      ).sharedWithMe.some((deck) => deck.displayName === deckName);

    if (!(await guestCanSee())) {
      // THIS deck's row, the whole of it a button (spec 0137).
      await host
        .locator(".pa-deck-group")
        .filter({ has: host.locator("h3.pa-group", { hasText: "My Decks" }) })
        .locator("button.pa-deck-row")
        .filter({ hasText: deckName })
        .first()
        .click();
      await shareOpenDeckWith(host, secondUser);
      await expect.poll(guestCanSee, { timeout: 30_000 }).toBe(true);
    }

    // --- a room, two seats, a running game -----------------------
    //
    // startAMatch, not a second copy of it: the version this file
    // started with guessed a "Launch" button and hung for a quarter
    // of an hour on a button that is called "Start game".
    //
    // settle: false -- the pregame is answered below.
    //
    // DEALT (spec 0098). In about one game in forty neither seat drew
    // Elspeth in 36 turns and nothing under test was ever asked
    // (TEST-013.4, ROADMAP's flakes, 2026-11-16); a mulligan for her
    // made that rarer, not impossible. Now both seats open with her, a
    // creature for her +1, the modal spell, the Top and the X spell --
    // whoever goes first, every question is reachable.
    const dealt = {
      // The Top and the X spell too: Elspeth's -3 puts the top seven on the bottom, so a card
      // waiting there to be drawn is lost once she is used.
      hand: [
        "Elspeth Resplendent",
        "Perimeter Captain",
        "Alley Evasion",
        "Sensei's Divining Top",
        "Secure the Wastes",
        "Plains",
        "Plains",
      ],
      // Three in play from the start: she comes down on the second land, not after five turns.
      battlefield: ["Plains", "Plains", "Plains"],
      top: ["Plains", "Plains", "Plains", "Plains", "Plains"],
    };
    await startAMatch(host, guest, deckName, {
      settle: false,
      deal: { host: dealt, guest: dealt },
    });

    // --- PLAY, until the decision under test appears -------------
    //
    // Played the way a person does, for the reason
    // scripts/engine/play-a-game.py explains at length: a strategy that
    // always takes the first option taps every land for mana it
    // never spends, and then cannot pay for anything. Lands
    // first, then any action that is NOT a mana ability.
    //
    // Elspeth costs {3}{W}{W} and her +1 needs a creature in
    // play, so this takes a while. Bounded, and the bound is
    // generous because the alternative to waiting is a test that
    // asserts nothing.
    // FIVE QUESTIONS, ONE MATCH. All only exist in a game with
    // spells in it, and an end-to-end match is the slowest thing
    // in this suite, so the loop below answers each the first time
    // it appears rather than starting another game for the
    // others.
    const questions = [
      {
        name: "the counter-type choice",
        heading: /Choose a kind of counter/i,
        shot: "test-results/seen/counter-type.png",
        check: async (panel: Locator) => {
          // FORGE's four candidates, named — not a number, not an
          // index (§6.50). If this ever shows two, the adapter has
          // started deciding something that is the player's.
          const offered = await panel.getByRole("listitem").getByRole("button").allTextContents();
          // Spec 0113 (W1-186): each kind said as a counter, in lower case.
          expect(offered.sort()).toEqual([
            "first strike counter",
            "flying counter",
            "lifelink counter",
            "vigilance counter",
          ]);

          // Forge's own wording, passed through rather than
          // rewritten — it is the only thing that says which card
          // this is about.
          // Spec 0113 (W1-313): Forge's question in our words.
          await expect(panel.getByText(/Choose a kind of counter to put on/i)).toBeVisible();

          // Mandatory: there is no "neither", so no Pass.
          await expect(panel.getByRole("button", { name: "Pass" })).toHaveCount(0);
        },
      },
      {
        name: "the modal choice",
        // Spec 0169 Amendment 1 (Decision 23): the title is the card's own words.
        heading: /^Choose one$/i,
        shot: "test-results/seen/choose-mode.png",
        check: async (panel: Locator) => {
          // Alley Evasion is "choose one —", and the two modes do
          // different things to the same creature. Both must be on
          // offer: an adapter that quietly took the first would
          // show one, and the card would still appear to work.
          const offered = await panel.getByRole("listitem").getByRole("button").allTextContents();
          expect(offered).toHaveLength(2);
          expect(offered.some((label) => /\+1\/\+2/.test(label))).toBe(true);
          expect(offered.some((label) => /owner's hand/i.test(label))).toBe(true);

          // "Choose one" is exactly one, so no Pass.
          await expect(panel.getByRole("button", { name: "Pass" })).toHaveCount(0);
        },
      },
      {
        name: "the library dig",
        // Spec 0221 (Decision 95 S7) -- a few cards take the game's own question as the
        // title, but only a first sentence under 90 characters (questionWords ASKED_MOST).
        // Elspeth's is "You may choose a permanent card with mana value 3 or less to
        // put on the battlefield (up to one, or pass)", 103 (CI 50113861484: the spec
        // looked for the question as the title and played on for ten minutes). Spec
        // 0227 (Decision 98 S7 B): too long for a title, it gets a short one from its
        // own words, "Choose a permanent card", the rest under it.
        heading: /^Choose a Permanent Card$/,
        shot: "test-results/seen/library-search.png",
        check: async (panel: Locator) => {
          // Elspeth's -3. The options are cards out of a hidden
          // zone, named — the most sensitive list in the game, and
          // safe only because a decision goes to ONE seat. PHASE_09
          // W-09: as pictures in the tray, each named.
          const offered = await panel
            .locator("button.gs-win-tile .gs-win-tile-name")
            .allTextContents();
          expect(offered.length).toBeGreaterThan(0);
          expect(offered.every((label) => label.length > 0 && !/\(\d+\)/.test(label))).toBe(true);

          // Spec 0227 (S7 B) -- the short title, and the rest of Elspeth's question
          // under it with the card said as "one".
          await expect(panel.locator(".gs-win .gs-win-title")).toHaveText(
            "Choose a Permanent Card",
          );
          await expect(panel.locator(".gs-win .gs-win-prompt")).toHaveText(
            /^You may choose one with mana value 3 or less to put on the battlefield \(up to one, or pass\)\.$/,
          );
          await panel
            .locator(".gs-win")
            .first()
            .screenshot({ path: "test-results/seen/0227-elspeth-title.png" });

          // Forge's own wording for what the dig is FOR, and the
          // count this adds to it. Elspeth's -3 is "you may put a
          // permanent card with mana value 3 or less onto the
          // battlefield", chosen from the top seven.
          await expect(panel.getByText(/put on the battlefield/i)).toBeVisible();
          await expect(panel.getByText(/or pass/)).toBeVisible();

          // "You MAY put" — declining is a real answer.
          await expect(panel.getByRole("button", { name: "Pass" })).toBeVisible();
          // The tray has no list; "List choices" (choices()) answers it below.
        },
      },
      {
        name: "the library ordering",
        heading: /Put Them Back in Order/,
        shot: "test-results/seen/order-library.png",
        check: async (panel: Locator) => {
          // Sensei's Divining Top: look at the top three, put them
          // back in any order. PHASE_09 W-07: the cards as pictures in
          // the tray, clicked in the order they will be drawn.
          const offered = await panel.locator("button.gs-win-tile").count();
          expect(offered).toBeGreaterThan(1);

          // WHICH END. Without it the list reads as "choose one"
          // and the player sorts their library backwards.
          await expect(panel.getByText(/order you'll draw them: 1 is the top card/)).toBeVisible();

          // They are all going back, in SOME order; the only
          // question is which, so there is nothing to decline.
          await expect(panel.getByRole("button", { name: "Pass" })).toHaveCount(0);
        },
      },
      {
        name: "the X announcement",
        heading: /^Choose X$/,
        shot: "test-results/seen/announce-x.png",
        check: async (panel: Locator) => {
          // Phase 9 W-11 (Amendment 14): Secure the Wastes is {X}{W}, and
          // X is a dial -- the number, what can be made, and one button
          // that casts with it.
          await expect(panel.locator(".gs-dial-n")).toHaveText(/^\d+$/);
          await expect(panel.locator("button.gs-dial-go")).toHaveText(
            /^Cast Secure the Wastes with X = \d+$/,
          );
          // Spec 0258 item 10: the mana you have, under the dial.
          await expect(panel.getByText(/^You have \d+ mana$/i)).toBeVisible();

          // Every value is still an option, in "List choices": consecutive,
          // starting at the minimum, so the player is not quietly offered
          // a subset. HOW MANY is a property of the board, not of the
          // code: Forge offers a spell whether or not it can be paid for
          // (CostPartMana.canPay is unconditionally true), so X can be
          // announced with nothing untapped, and then nought is the only
          // value. The worker-level checks measure the range itself.
          const offered = await (await choices(panel.page())).allTextContents();
          // The list names the card first ("Secure the Wastes · X = 2") and
          // marks what can't be paid now ("X = 13 (not enough mana right now)").
          const said = offered.map((label) =>
            label
              .trim()
              .replace(/^.* · /, "")
              .replace(/ \(.*\)$/, ""),
          );
          expect(
            said.every((label) => /^X = \d+$/.test(label)),
            said.join(", "),
          ).toBe(true);
          const values = said.map((label) => Number(label.slice(4)));
          expect(values.length).toBeGreaterThan(0);
          expect(values).toEqual(values.map((_, i) => values[0]! + i));

          // Unlike the counter, mode and ordering questions, this one CAN be declined: a
          // player part-way into casting something may change
          // their mind, and Forge unwinds the cast.
          await expect(panel.getByRole("button", { name: "Pass" })).toBeVisible();
        },
      },
    ];
    const seen = new Set<string>();
    // The dealt hand is in front of each seat before it is asked to keep it.
    const checkedDeal = new Set<Page>();

    // Bounded by the CLOCK, not by a loop counter. The first
    // version counted every pass of the loop, including the ones
    // that only waited 200ms because nobody held priority, and so
    // spent its whole budget waiting while a perfectly healthy game
    // played on behind it: 1,200 "steps", four minutes, eleven
    // actual decisions answered.
    let answered = 0;
    // Every title a question was asked under, for a failure that has to explain itself.
    const titles = new Set<string>();
    // A step bound (CI 50113861484): Elspeth's -3, once activated, asks its dig at
    // once -- a heading that never matches fails here in 90 s, naming the titles
    // shown, instead of playing on for the rest of the ten minutes.
    let digAt: number | null = null;

    const watch = driveGame([host, guest], {
      budgetMs: 240_000,
      everyMs: 100,
      stepMs: 120_000,
      seen: () => [...seen],
    });
    while (watch.running() && seen.size < questions.length) {
      await watch.check();
      // --- is one of the questions under test on screen? --------
      let handled = false;
      for (const question of questions) {
        if (seen.has(question.name)) {
          continue;
        }
        const on = (await matchPanel(host).getByRole("heading", { name: question.heading }).count())
          ? host
          : (await matchPanel(guest).getByRole("heading", { name: question.heading }).count())
            ? guest
            : null;
        if (!on) {
          continue;
        }
        const panel = matchPanel(on);

        await question.check(panel);

        // AGENTS TEST-011 — leave something to LOOK AT, on success,
        // because the screenshots Playwright writes by default only
        // exist once something is already known to be wrong.
        await on.screenshot({ path: question.shot, fullPage: true });

        // And it is answerable: the answer reaches Forge and the
        // game moves on, which is the half a screenshot cannot
        // show.
        //
        // "The question went away" is NOT the post-condition. A
        // sort asks again with one fewer card and the same
        // heading, and so does picking several of something: three
        // cards to order is two questions, and waiting sixty
        // seconds for the heading to vanish failed all five runs
        // on a game that was working perfectly. What has to be
        // true is that the game MOVED -- this question is gone, or
        // it is a shorter one.
        const before = await (await choices(on)).count();
        // Bounded (P11 test sweep, habit 4, as afde9d61): the question can be
        // answered or gone between the heading's count and this click, and an
        // unbounded click then waits for the rest of the test. Look again.
        const clicked = await (
          await choices(on)
        )
          .first()
          .click({ timeout: 5_000 })
          .then(
            () => true,
            () => false,
          );
        if (!clicked) {
          handled = true;
          break;
        }
        await expect
          .poll(
            async () =>
              (await panel.getByRole("heading", { name: question.heading }).count()) === 0 ||
              (await (await choices(on)).count()) !== before,
            { timeout: 60_000 },
          )
          .toBe(true);

        seen.add(question.name);
        answered += 1;
        handled = true;
        break;
      }
      if (handled) {
        continue;
      }

      // A game that has FINISHED will never ask anything again, so
      // waiting for it is waiting for ever. Say that, rather than
      // timing out with "no counter-type decision was ever asked",
      // which is true and points at the wrong thing.
      // The result window's title, not words that sound final: the first
      // version matched /draw/i and so declared every game over during its
      // first draw STEP.
      const over = await gameResult(host).count();
      if (over > 0) {
        break;
      }

      // WHO IS BEING ASKED -- by whether there is a question, not
      // by whether it can be declined.
      //
      // The first version looked for a Pass button, and a MANDATORY
      // decision has none: the gate refuses a pass, so the page
      // correctly does not offer one. The loop therefore sat
      // waiting for priority that had already been given, for the
      // whole ten-minute budget, while the game waited for it. Two
      // runs in four, 87 and 155 decisions in, both on a game that
      // was still perfectly healthy.
      const asking = async (page: Page) =>
        (await isAsked(page)) || (await passes(page).count()) > 0;

      const live = (await asking(host)) ? host : (await asking(guest)) ? guest : null;

      // Nobody holds priority this instant. Normal between
      // decisions; waiting is the correct response, not clicking.
      if (!live) continue;

      const options = await choices(live);
      const labels = await wordsOf(options);

      // --- the pregame: keep the dealt hand, never put her back --
      const heading = await askedWords(live);
      // As a player reads them: a mana picture as its symbol ("Pay {1} for ..."), not nothing.
      const shown = (await wordsOf(matchPanel(live).getByRole("heading"))).map((t) => t.trim());
      for (const title of shown) if (title) titles.add(title);
      // A question under test that came since the look above is checked there, not answered here.
      // The list opened above lies over its card pictures: closed first, by its cross.
      if (questions.some((q) => !seen.has(q.name) && shown.some((t) => q.heading.test(t)))) {
        if ((await everyChoice(live).count()) > 0) {
          const cross = everyChoice(live).locator("> .gs-ztray-close");
          await orLookAgain(() => cross.click({ timeout: 2_000 }));
        }
        continue;
      }
      if (digAt !== null && !seen.has("the library dig") && Date.now() - digAt > 90_000) {
        throw new Error(
          `Elspeth's -3 was activated 90 s ago and no title matched the library dig; titles shown: ${JSON.stringify([...titles].slice(-25))}`,
        );
      }
      if (
        /Keep this hand|Play first or draw first|Put \w+ cards? back|Your opening hand/i.test(
          heading,
        )
      ) {
        const find = (pattern: RegExp) => labels.findIndex((label) => pattern.test(label));
        let pregame = 0;
        if (/Keep this hand/i.test(heading)) {
          if (!checkedDeal.has(live)) {
            // F-0098-A: the deal reached the game -- the three dealt
            // spells are in the opening hand this seat is asked about
            // (an undealt seven holds all three about one hand in twenty).
            const hand = matchPanel(live).locator('[data-zone="viewer:hand"], .gs-opening');
            for (const card of ["Elspeth Resplendent", "Perimeter Captain", "Alley Evasion"]) {
              await expect
                .poll(async () => (await hand.allTextContents()).join(" "), { timeout: 30_000 })
                .toContain(card);
            }
            checkedDeal.add(live);
          }
          pregame = find(/Keep/);
        } else if (/Put \w+ cards? back/i.test(heading)) {
          // Never put her back.
          pregame = labels.findIndex((label) => !label.includes("Elspeth"));
        }
        if (labels.length === 0) continue;
        if (await answer(options.nth(Math.max(pregame, 0)))) answered += 1;
        continue;
      }

      // PLAY TOWARDS THE DECISIONS, deliberately. This is not a
      // test of how well anything plays; it is a test that these
      // decisions can be reached, answered and seen. So Elspeth
      // comes first whenever she is on offer -- which casts her,
      // and on later turns activates her -- and her ability is once
      // a turn, so the rest of the turn still falls through to
      // creatures.
      //
      // Creatures matter because the +1 targets one: "up to one
      // target creature" asks nothing at all when there is none.
      // Elspeth's -3 FIRST when it is on offer: it looks at the
      // top seven and puts a permanent onto the battlefield, which
      // is the library search, and it carries the delayed reveal
      // that search prompts are supposed to show. Her ability is
      // once a turn and -3 is only affordable some turns, so the
      // +1 — and with it the counter-type question — still
      // happens on all the others.
      //
      // Never what cannot be paid for (an unpaid cast rolls back to
      // the same question), and never Sensei's Divining Top once its
      // ordering has been seen: its "look at the top three" was taken
      // again and again, spending the turns Elspeth needed
      // (2026-11-16).
      const worth = (label: string) =>
        !label.includes("(not enough mana right now)") &&
        !(seen.has("the library ordering") && label.trim().startsWith("Sensei's Divining Top"));
      // "The top seven": the Top's "the top three" also started her clock (digAt), and on a slow
      // machine it ran out before she was ever cast.
      const dig = labels.findIndex((label) => /Look at the top seven/i.test(label) && worth(label));
      const elspeth =
        dig >= 0 ? dig : labels.findIndex((label) => label.includes("Elspeth") && worth(label));
      const land = labels.findIndex((label) => label.includes("Play land"));
      const action = labels.findIndex(
        (label) => !label.includes("Play land") && !label.includes("Add {") && worth(label),
      );
      // The guest only passes: the host's cards reach all five questions, and a second copy of
      // the same turns was a third of this game.
      const pick = live === guest ? -1 : elspeth >= 0 ? elspeth : land >= 0 ? land : action;

      if (pick >= 0) {
        if (await answer(options.nth(pick))) {
          answered += 1;
          if (pick === dig && digAt === null) digAt = Date.now();
        }
      } else {
        const pass = passes(live);
        if ((await pass.count()) === 0) {
          // Mandatory, and nothing above wanted any of it: Forge's first. Nothing
          // to click and no Pass is no question yet: between two (the act button
          // held or gone a moment, a report window still up), so look again. CI
          // 51157187797 ended the game here, 30 decisions in, while the host's own
          // Sensei's Divining Top abilities were about to resolve. driveGame's step
          // bound still fails a game that stops asking.
          if (labels.length === 0) continue;
          if (await answer(options.first())) answered += 1;
        } else if (await answer(pass)) answered += 1;
      }
    }

    // The whole reason this file exists. A planeswalker ability was
    // activated, which means its loyalty cost was PAID (§6.91 —
    // nothing else can activate it), it resolved, and Forge asked a
    // question the adapter can now answer; and a modal card asked
    // which of its two things to do.
    const missing = questions.filter((q) => !seen.has(q.name)).map((q) => q.name);
    expect(
      missing,
      `never asked in ${answered} answered decisions; titles shown: ${JSON.stringify([...titles].slice(-25))}`,
    ).toEqual([]);

    // --- P6-X: the artwork actually arrived -------------------
    //
    // Asserted end to end rather than at any one layer, because
    // every layer of this chain was correct the first time and the
    // artwork still did not appear: the server annotated the
    // snapshot, the page knew how to draw it, and the PARSER in
    // between copied named fields and quietly dropped `art`.
    // Nothing failed; there was simply no picture.
    //
    //     Forge object → visible identity → asset reference
    //                  → authorised fetch → pixels on screen
    //
    // A 200 on the response is the only step that proves the last
    // two, so the response is what is waited for.
    const art = matchPanel(host).locator("img.bf-art");
    await expect(art.first()).toBeVisible({ timeout: 60_000 });

    const src = await art.first().getAttribute("src");
    // Spec 0052: a picture's one address, its content hash -- opaque
    // still (§6.123), no longer match-scoped (owner D1).
    expect(src, "the reference is the picture's own opaque address").toMatch(
      /^\/api\/pictures\/[0-9a-f]{64}$/,
    );

    const fetched = await host.request.get(src!);
    expect(fetched.status(), "an authorised viewer gets the image").toBe(200);
    expect(fetched.headers()["content-type"] ?? "").toContain("image");

    // --- P6-Z: and cannot walk the rest of the deck -----------
    //
    // A well-formed reference this viewer was never shown. Through the
    // match's own route (kept for open pages), §4.65's rule says it
    // answers the same way a nonexistent one does. Since spec 0052 the
    // deck's other pictures stay unknown because their addresses are
    // never named to this viewer, not because the route refuses them.
    const unseen = "b".repeat(64);
    const current = (await (await host.request.get("/api/matches/current")).json()) as {
      match: { matchId: string };
    };
    const refused = await host.request.get(
      `/api/matches/${current.match.matchId}/assets/${unseen}`,
    );
    expect(refused.status(), "§6.129 — one visible card is not the package").toBe(404);
  } finally {
    await clearEverything(host).catch(() => undefined);
    await hostContext.close();
    await guestContext.close();
  }
});
