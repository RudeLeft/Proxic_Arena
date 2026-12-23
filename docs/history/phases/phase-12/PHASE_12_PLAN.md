# Phase 12 — plan and Gate 1 package

*A snapshot of 2026-12-08 (Gate 1), kept as it was written: "nothing has been changed" was true then. Where things stand now is `PHASE_12_CONTEXT.md`. (2026-12-22, a documentation check.)*

The "first response" the master prompt asks for (section 13). Written 2026-12-08. Plain English.
Nothing in the game has been changed.

## 1. What I checked the prompt against

- **AGENTS.md (the project's rules).** No conflict found. Its Forge rules (VEND-001 to 005: never
  edit Forge, ask before any patch, never update Forge silently) already say what the prompt's
  section 1A says; the prompt adds the baseline check and the Magic-rules standard. Its "ask by
  prompt" rule (ESC-001), "verify by code and by eye" (TEST-011) and the picture sizes (UI-008)
  all fit.
- **One thing to update:** AGENTS.md still calls Phase 12 "card statuses". It gets the new name
  when Gate 1 is approved.
- **Project custom:** an active phase's paper sits at the top level of the project, then moves to
  history when the phase closes. That is why Canvas 2 asks where the records live.
- **Your decisions 1 to 12** (`PHASE_12_DECISIONS.md`). All applied here.

## 2. Scope

The game screen only: cards, marks, arrows, windows, prompts, notices, stack, play log, close-up,
player plates, trays, turn header, animations. One approved exception: Unfinity sticker decks,
including letting them in (Decision 2). Not in scope: other pages, sound (Phase 13), the full
audit and security work (Phase 14), new game features, rewriting the engine.

## 3. What is protected, and how I check it

| Protected | How it is checked |
|---|---|
| Forge's files | Pinned at commit 583714b8 (forge-2.0.16). Checked today: clean, unchanged. One approved patch exists (0001, Leyline) in the patch folder. I re-check before every handover and release. |
| Official Magic rules | Comprehensive Rules effective 2026-11-06, downloaded today. Cited whenever a change could touch rules meaning. |
| Nothing jumps (Phase 10) | Targeted jump checks on anything that moves cards or adds marks (Decision 10). |
| Speed (Phase 11) | Before/after measurements for every build, against the Phase 11 numbers. Baseline taken at Gate 2. |
| Hidden information | Every new mark, message and window checked from both players' seats. |
| Screens, browsers, picture sizes | 1920×1080 and up; Chrome, Firefox, Safari; the five picture sizes. |

## 4. The whole card population

Counted today from the pinned Forge source by a script (read-only):

- **34,465 card files** (35,454 faces, 913 cards with more than one face) and **864 token files**.
- On those cards: 255 different keyword lines, 194 kinds of effect, 186 kinds of trigger, 82 kinds
  of standing effect, 34 kinds of replacement.
- The rule book lists 194 keyword abilities; Forge's list has 203 entries. Nine rule-book names
  have no same-named Forge entry and must be traced (Finding 4).

**Not yet done:** which of these cards Arena itself accepts; grouping every card by what the
screen has to do; the lists of unknown and unsupported cards. That is Gate 2.

The method is the one you approved (Decision 8): accounted for, checked by machine, seen on screen
— three separate counts, nothing dropped from the total.

## 5. What I will look at in the real game (Gate 2 inventory)

Every component family, from real screenshots on the test server: card states (can act, legal
target, chosen, attacking, blocking, unavailable, and combinations); marks and counters; arrows;
every window and prompt; notices and pills; the stack and "cast by" faces; the played-card
preview; trays; turn header and priority; play log; close-up; player plates; zones and piles;
animations; error and waiting states. Each from both seats. Plus the crowded cases: long stack,
many arrows, many marks, several windows at once.

Scenarios come from the Mechanics Lab (275 cards, 48 required scenarios) and real two-player games.

## 6. Where I already disagree with, or would test, the prompt's ideas

- **The nine-layer list (its figure 04)** is a sensible starting idea, but the real cause has to
  be found first. Today the layer order is set in about 90 separate places (Finding 1); the fix
  may be one shared list, and the right number of layers comes from the inventory, not the figure.
- **Granted abilities (its figure 09):** the game already sends them (Finding 2). The work is
  mostly choosing what shows on the card, not new data. That is good news for speed.
- **"Before" pictures in the guide are not Arena's windows.** Arena already selects on the board in
  many cases (Amendment 12). I will show real before pictures, and where today's behaviour already
  meets the idea, say so and change nothing.
- **A component catalog page:** worth having, but I will propose building it from the dev board
  page that already exists, not a new page.

## 7. The gates

As the master prompt lists them, with the order of building decided by Canvas 1:

1. Scope, method, protections, baseline, conflicts, plan. **← you are here**
2. Inventory: real screenshots, the card register with behaviour groups, gaps and priorities.
3. Look (design system).
4. Layers.
5. Communication and words.
6. Clicks and choices (interaction).
7. Card information: abilities, statuses, mark key, close-up.
8. Build plan and specs.
9. Evidence: screenshots, tests, speed numbers, coverage counts.
10. Your play-through and acceptance.

Discovery continues through all of them.

## 8. What I need from you for Gate 1

- **Canvas 1** — the order the work reaches the game (I recommend B).
- **Canvas 2** — where the records live (I recommend A).
- **Gate 1 itself** — approve this plan so the Gate 2 inventory can start. Gate 2 is still
  read-only: no game code changes.

Later gates, not now: the word-pill conflict (Gate 5), which abilities show on the card (Gate 7),
the list of earlier decisions a standard would overturn (as each standard is proposed).
