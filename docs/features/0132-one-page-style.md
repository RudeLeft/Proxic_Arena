# 0132 — One style for every page: the card-title font for headings, one button family, one panel top

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas
`local/canvases/redesign-1203-0-style.html` ("Headings and names", "Yes, as shown").
First of the page work 0132-0139, which builds the 2026-12-03 redesign of the
pages outside the game (Lobby, Hall of Champions, Deck Depot, Account, Admin).
**Owner decisions** (2026-12-03, by prompt):

1. The brief, verbatim: "standardize the use of the custom MTG font for headers … a more
   cohesive style. proper titles/headers. standard use of the MTG font. A thoughtful
   organization of the windows and buttons … This needs to look polished and well thought out."
2. **"Headings and names"**: page and panel titles, and the names of things (rooms, decks,
   records, badges), are in the card-title font. Player names stay in the reading font.
3. **"Yes, as shown"**: the five page layouts on canvases 1-5 are approved.
4. Added while the specs were written: "make sure when building these we respect the work
   done in phase 11". This is the **Phase 11 limits** section below, which binds 0132-0139.

## What the player sees

Pat opens the Deck Depot. The page starts with **"Deck Depot"** in the card-title font
(Beleren, as on a card's name line), a grey line under it ("3 decks of yours · 1 shared with you")
and a short gold rule. Every panel starts the same way: its title in the card-title font, a grey
note beside it and its own buttons on the right. Every button on every page is one of four kinds
(gold "main", gold-outlined "second", grey "plain", red "danger"), in the same condensed
capitals. Every notice starts with a real symbol: "×" for an error, "!" for a warning, "✓" for done.
Status words such as "Active" or "Choosing decks" are a dot plus a word, never in a box.

## Scope

In (the shared pieces only; each page's own layout is its own spec):

1. **Type roles** (`styles.css` tokens; canvas 0, section B):
   - page title (card-title font, 34 px);
   - panel title (card-title font, 21 px);
   - names of things (card-title font, 17-30 px);
   - group label (Barlow capitals, 13 px);
   - numbers (Barlow bold, tabular digits);
   - reading text (Segoe UI).

   Player names stay in Segoe semibold. Every size is on the spec 0017 type scale
   (`typeScale.test.ts`). A new step is added only if the canvas needs one, and the test is told
   about it in the same commit.
2. **The page title row** (`.pa-page-head`): title, sub-line, the page's own actions on the right,
   and a short gold rule under it. This spec only builds the piece; 0133-0139 put it on each page.
3. **The panel top** (`.pa-panel-head`): title, note and actions, then a hair line. It replaces the
   small spaced-capital panel labels ("PLAYERS", "DECK LIBRARY") as each page adopts it.
4. **One button family** (review #15): main, second, plain, quiet and danger, in two sizes
   (40 px and 32 px), all Barlow capitals with 6 px corners. Every button outside the game screen
   moves to it, including the report window's. A main button is never beside a danger one.
5. **Status words and tags**: a dot plus a word for a state, and a flat square tag for a role.
   Neither looks pressable.
6. **Notices with a symbol** (review #17): "×", "!" and "✓", drawn in CSS. No icon font, no picture.
7. **The top bar**: the tabs in Barlow capitals with a gold underline on the page you are on.
   Report and Sign out use the small button family.
8. **Sign in** (review #18):
   - the title "Sign in" in the card-title font;
   - the error line keeps its space, so the form doesn't move;
   - a closing line: "Forgot your password? Ask the person who runs this Arena to send you a reset link."
9. **The report window** (review #16):
   - its title in the card-title font, not today's third, serif font;
   - the example dim, in italics and starting "For example:";
   - "Which cards?" asked only when "In a game" is chosen.
10. **The card-title font, trimmed** (canvas 0, "Phase 11 cost"):
    - `card-title.woff2` cut to Basic Latin, Latin-1, Latin Extended-A, general punctuation, "€" and "™";
    - `fontTools.subset`, keeping every layout feature;
    - measured 2026-12-03: 35,724 → 25,248 bytes, −29%.

    The canvas said "about half"; the measurement is the number to use. The trim is kept **only if**
    every card name in the vendored Forge card list is still drawn wholly in it (F-0132-B). If even
    one name needs a dropped letter, the full file stays.

Out (and why):

- Each page's layout (0133-0139).
- The game screen, the battlefield and its windows (Phase 9 and 10 work, unchanged). The
  battlefield keeps using `--pa-card` exactly as today.
- The `/status` page's look (0139).

## Phase 11 limits (binding on every spec 0132-0139)

Phase 11 was accepted on 2026-11-29 (`docs/history/phases/phase-11/`). This work must not undo it.
Each builder gets these as hard limits, and each spec's acceptance tests measure them.

| Phase 11 item | The limit for this page work |
|---|---|
| P11-E1 (loading measure) and the 2026-12-02 baseline (`local/notes/page-review-2026-12/BASELINE.md`, 1.80.0) | After each spec, the loading measure (`ci/measure.mjs loading`, 3 runs, Chromium, local and slow 4G) is compared against the baseline. **"Usable" times may not get slower than the baseline's ±10% band.** First-visit bytes may grow only by what the spec names (this spec: the trimmed card-title font, about 25 KB, once per browser). |
| P11-E14 (one set of fonts, two preloaded) | No new font family or weight. The card-title font is **not preloaded** and never blocks a page (`font-display: swap`). Headings keep a fixed line height, so the swap from the fallback moves nothing below them. |
| P11-E2 (avatars) | No page draws more faces than today, or draws them earlier than today. 0 avatar swaps for a player with an avatar. The Account picker still loads only on open. |
| P11-E5 / E16 (start-up chain, one fetch each) | The early reads in `earlyPages.ts` stay one per address. No page adds a read before it is usable. |
| P11-E7 (Admin) | Admin reads only the section open, nothing while the page is hidden. Section clicks ≤ 50 ms, first click ≤ 300 ms. PixiJS never loads into Admin. |
| P11-E8 (pages keep their data) | Pages still draw kept data at once on a revisit (`useKept`), then refresh it. |
| P11-E10 (lobby lists) | STANDINGS is still worked out once per Hall generation (`Standings.kt` `kept`). Anything added to it is part of that one result, not worked out per connection. |
| P11-E13 / E15 (hidden tabs, long sessions) | No new timer that runs while hidden. A 30-minute lobby session shows no heap growth after the first minutes. |
| Hall speed (`HallMeasure.kt`) | New badges and records are worked out in the same pass over the games as today's, never one pass per player. The measure at 10,000 games stays within 10% of today's. |
| Deck Depot | Never opens a deck by itself, because that would load its card pictures on arrival. |

## Rules and boundaries

- UI-004 (no dead ends), UI-006 (1920×1080 and up supported, smaller is best effort), and the spec
  0017 type scale.
- No "Forge" in player text.
- The card-title font is the owner's own file (spec 0032). The trimmed file replaces it in the
  repository, the battlefield included.
- No new dependency. `fontTools` is run once on the dev PC (it is already installed there, 4.68.0)
  to make the file, and the command is written in `frontend/src/assets/fonts/README` so it can be
  run again.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0132-A | Every heading role, button kind, status word and notice symbol matches canvas 0 | screenshots of sign-in, the report window and each page's top bar, beside the canvas |
| F-0132-B | Every card name in the vendored Forge card list uses only letters in the trimmed font (a script over the card files; the list of any name that doesn't) | unit / script output |
| F-0132-C | The battlefield's card names look the same before and after the trim | screenshot compare of a Lab board |
| F-0132-D | Loading: every page's usable time is inside the baseline's ±10% band. First-visit bytes grow by no more than the trimmed font. The card-title font is never preloaded. | `ci/measure.mjs compare` against BASELINE.md |
| F-0132-E | Sign-in: a wrong password moves nothing (the form's position is measured before and after) | browser |
| F-0132-F | The report window: the example is dim and starts "For example:"; "Which cards?" appears only for "In a game" | browser |
| F-0132-G | No button outside the game screen is left in the old styles (a CSS check over the page files) | unit |
| F-0132-H | Type scale: `typeScale.test.ts` passes, with any new step named | unit |

## Decisions for the owner

None open. All were answered on the canvas (2026-12-03).

## Amendments

None.
