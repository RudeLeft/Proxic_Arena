# Phase 12 — Gate 2: the inventory

*A snapshot of 2026-12-09 (Gate 2, 1.91.1), kept as it was written. How each finding ended is `register/FINDINGS_CLOSURE.md`; where things stand now is `PHASE_12_CONTEXT.md`. (2026-12-22, a documentation check.)*

What the game screen does today, found by reading every piece of its code and by looking at it
on the test server. Written 2026-12-09 for the owner's Gate 2 review. Nothing in the game has
been changed. Labels follow AGENTS EVID-001: RUN = ran it, SOURCE = read it in the code, THINK =
my reading, not proven.

## 1. What was inventoried

| Inventory | What it covers | Where |
|---|---|---|
| Windows and messages | 80 things that ask or tell the player, the 88 kinds of question the game can ask and which piece draws each, 1,413 player-facing text rows | `inventory/windows-and-messages.md` |
| Layers and input | 131 places that set what sits on top of what, 17 stacking boxes, the effective bottom-to-top order, 167 click-through rules, 8 arrow cases | `inventory/layers-and-input.md` |
| Card and player state | 67 fields the game sends about cards and players, where each shows (card, close-up, plate, nowhere), 30 card states, 32 visual pieces, every meaning a colour carries | `inventory/card-and-player-state.md` |
| The card register | every one of the 34,465 cards and 864 tokens mapped to 389 behaviour groups; unknown, unsupported and excluded lists; the status backlog traced into the engine | `inventory/card-coverage.md`, `register/` |
| On screen | real screenshots of the arrow cases, the windows, crowded cards and the turn header on stack B | `inventory/on-screen.md` (see section 5) |

Each inventory ends with what already works and should be kept (Decision 7).

## 2. The findings, by weight

66 findings from the code (F-WIN 27, F-LAY 15, F-CARD 24), 11 of them high. In plain words:

**Layers (the owner's arrow report).** The game screen is one flat list in which about 130
separate numbers decide what is drawn on top. The settled arrows sit at one fixed place in that
list: above the battlefield cards, below the stack, the hand and the big casting card. The aiming
beam, while you are still choosing a target, is a second drawing much higher up. So an arrow is
above one thing and below another depending only on which family the other thing belongs to, and
the same beam changes level the moment you click. Pop-outs opened from the player plates (status
list, this-turn list, known cards) can never rise above cards, stack or arrows at all. RUN on a
skeleton page with the real stylesheets; the real-screen check is section 5.

**Windows and words.** Nine different frames for things that ask or tell. Twelve different words
for "no" (Pass, No, Skip, Cancel, Done, "Find nothing", ...). Five verbs for choosing, four words
for the play area, six names for the other player. Engine text still reaches the player in a few
places (a refused block's reason, some yes/no prompts, mode texts, unusual wins). The page decides
yes/no and builds some titles by reading English labels and card text, which is fragile. The old
centre-screen question bar is still a live fallback for a few question kinds.

**Card information.** Printed combat abilities (deathtouch, first strike, trample, menace,
lifelink) are invisible on the card while the attack is being decided, although the data is sent
(the owner's own example, Decision 5). The close-up lists current keywords on one line but never
says what was gained, from which card, or until when; source and duration are not sent at all.
There is no mark key. On a busy card the marks fold into "··· 7" so the one that matters can
vanish. Gold carries about ten meanings; TARGET and ATTACKING are the same colour; several
meanings rest on colour alone. Icons come in three unrelated style families; the game screen's
colours are almost all raw values (727 raw against 8 named in one stylesheet).

**Checked and clean.** No "Forge" in player text on the game screen. No message found going to
the wrong seat. Arrows and effects already let clicks through to the cards beneath. Arrows are
drawn from game state, not timers.

## 3. The card register (Decision 8, label 1: accounted for)

| Status | Cards | Faces | Tokens |
|---|---|---|---|
| Accounted (mapped to behaviour groups) | 33,942 | 34,931 | 864 |
| Unknown (the mapper could not place a line; each named) | 24 | 24 | 0 |
| Unsupported (Unfinity stickers; Arena refuses them today; in scope by Decision 2) | 93 | 93 | 0 |
| Excluded (planes, phenomena, schemes, vanguards, conspiracies: variant cards Arena never offers) | 406 | 406 | 0 |
| **Total** | **34,465** | **35,454** | **864** |

389 behaviour groups, all with cards. Checked by machine: 0. Seen on screen: 0. "Accounted" is
the thin label: the reader knows the kind of each ability and some of its parameters, not every
card's full meaning. The scripts re-run in about 7 seconds and give the same counts (RUN).

The nine rule-book keywords with no same-named engine entry (Boast, Cleave, Daybound and
Nightbound, Exhaust, Forecast, Max speed, Power-up, Solved, Visit) are all built by the engine
another way; none is missing.

**The status backlog.** Of the 26 states on the list, almost all can be read from the engine's
public game state without a patch, and none is sent to the screen today (soulbond and plotted are
partly shown). Three need a small experiment first: cards that leave at end of turn (dash, blitz
and other delayed effects) and "can't attack or block for a time". Table with card counts in
`inventory/card-coverage.md`.

## 4. Protections and baselines

| Protected | State at Gate 2 |
|---|---|
| Forge files | Pinned 583714b8 (forge-2.0.16); the local source tree is at that commit, clean (RUN 2026-12-08). One approved patch, 0001. The project's integrity check cannot run from a fresh worktree (Finding 3); fix proposed in the first bug batch. |
| Official rules | Comprehensive Rules effective 2026-11-06, on disk. |
| Phase 10, nothing jumps | Targeted jump checks per build (Decision 10). |
| Phase 11, speed | The measuring kit is `ci/measure.mjs` (redraw, repaint, loading, timeline; `touched` runs only what a change needs). Budgets: bench scenes p95 100 ms / worst 250 ms per frame at 4x slowdown; the game's redraw and wire numbers; page loads. A fresh baseline on this build (1.91.1, stack B) is taken before the first Phase 12 build and kept in `local/notes/phase-12/baseline/`. |
| Screens and browsers | 1920×1080 and up; Chrome, Firefox, Safari. |
| Picture sizes | UI-008: 28 / 40 / 56 / 80 / 120, edges outside. |

## 5. On screen (RUN, stack B, 1.91.1, Chromium 1920×1080)

188 screenshots (94 frames and their crops) in `local/notes/phase-12/shots/`, from the dev
board (all 14 steps of its scripted combat and eight scenario boards) and one real two-seat game
played by a script with a throw-away red deck. 63 code-only claims were checked: 49 confirmed,
1 contradicted, 13 could not be reached and stay THINK. Details and eleven new findings
(F-SCR-01..11) are in `inventory/on-screen.md`.

**The arrow report, seen for real.** A beam or blade is drawn over the battlefield cards and
under the big casting card; while you are still aiming, the beam is above your hand cards and
the enlarged card, and the moment you click the settled beam is under them (AC-02, measured with
`elementsFromPoint`). The fight numbers and slashes are above a blade while the dimmed card
under them is below it. The dungeon, pile-fan, status-list and replay cases could not be reached
with this deck and stay THINK.

**New on screen:**
- An attack at a player draws no blade at all in a real game; the blade exists only while the
  attacker is pointed at. Attacks at a planeswalker or battle always draw one (F-SCR-01).
- The report window stays open across turns and is drawn over the "You won" banner, covering its
  buttons (F-SCR-02).
- Equipping asks twice: "Attach to a creature you control", then a second bubble headed "Choose
  one / Choose / Only these can be chosen. The line above says why." with no option and no button
  (F-SCR-04).
- The mode bubble says "If you can pass, passing means no more modes." when passing is not
  possible (F-SCR-05).
- The turn header clip is confirmed: "TURN 2 YOUR OPPONENT'S T" (F-SCR-06).
- One trigger shows three "no" words at once: a Cancel pill, "Don't deal 1 damage" and "No",
  under an engine-worded title (F-SCR-08).

**Not reached, so still owed:** a card with five or more marks, the gained-keyword square and the
close-up's keyword line (no scenario board carries counters or granted keywords), the away window,
the trays and dice windows, the ability menu with several rows, the status list, the zone viewer.
Each needs a purpose-built deck or a filming pass; they are the first Gate 3 and Gate 7 evidence.

## 6. The first bug batch (Decision 13: bugs first)

Plain bugs with one answer each (Decision 4). Each is drawn on Canvas 3 (today and the fix, real
screenshots where the screen shows it) and approved on its own. Proposed members:

| # | Bug | Today | The fix (one answer) |
|---|---|---|---|
| B1 | Turn header clipped: "YOUR OPPONENT'S T" (F-SCR-06, real) | The code writes "Your opponent's turn"; the approved words (specs 0030 and 0034, owner 2026-10-29) are "Opponent's turn". The longer words do not fit the line and are cut with no sign. | Use the approved words. |
| B2 | Play log: a countered spell's line can go missing (backlog) | `PlayLog.countered` reads the top of the stack while a spell resolves; with an empty stack it throws, about twice a game, and the line is lost. | Guard the empty stack, so the countered line is written. |
| B3 | Cast button shows no mana cost on about 215 spells with an extra cost (backlog; Deadly Dispute, Village Rites) | `MatchController.costOf` takes the engine's cost text, which for such a spell is only the "As an additional cost" sentence; `describe` then drops the rest as a duplicate. | For a spell, the cost is its mana cost; the extra cost stays in the words after it. Checked on a flashback and an escape card first. |
| B4 | The report window covers the "You won" banner's buttons (F-SCR-02, real) | A report left open stays through later turns and is drawn above the result window. | The result window closes any open report and sits above everything but the close-ups. |
| B5 | Equip asks a second, empty question (F-SCR-04, real) | After "Attach to a creature you control", a second bubble with fallback words and no option or button appears while the engine's second ask is answered by the board click. | One ask: the second question is answered from the first click, or the bubble is not drawn when it has nothing to offer. |
| B6 | Mode bubble's wrong hint (F-SCR-05, real) | "If you can pass, passing means no more modes." is shown even when the player cannot pass. | Show the hint only when passing is possible. |
| B7 | The Forge integrity check cannot run from a fresh worktree (Finding 3; tool only) | It looks for a Forge clone under `spikes/` that only the main checkout has, and hashes working-copy bytes that differ by line endings. | Point it at the pinned source tree and hash the committed bytes. |

Left for the standards, not bugs: the three "no" words at once (words, Gate 5); the attack blade
that only shows while pointing (arrows, Gate 4); the pause window and "nothing to do" note layer
numbers (Gate 4, not seen on screen).

## 7. Priorities for the standards (Gates 3 to 7)

1. **Layers (Gate 4):** one named list of layers, two arrow drawings made one, the plate pop-outs
   freed. Everything else draws on top of this.
2. **Card information (Gate 7):** combat abilities visible when it matters, the close-up saying
   what was gained from where and until when, a mark key, the folded marks. Needs small new data
   (source and duration) measured against Phase 11 first.
3. **Words (Gate 5):** one word for "no", one verb for choosing, one name for the play area and
   for the other player; engine text out of the player's sight; yes/no decided by data, not
   English.
4. **Look (Gate 3):** one frame family, named colours with one meaning each, one icon style.
5. **Clicks (Gate 6):** mostly already on the board; the remaining acknowledge-only windows and
   the two places the page passes priority for the player are the owner's calls.

## 8. Decisions for the owner at Gate 2

Asked by prompt with their canvases:

- Gate 2 itself: is the inventory complete enough to move on, with discovery continuing?
- The first bug batch (section 6, Canvas 3): which of B1 to B7 to fix now.
- Two earlier decisions the inventory bears on, recorded for Gate 5, not asked now: every pill
  into the report window (owner 2026-11-12) against the least-intrusive channel; the target
  window repeating the card's rules text (spec 0055).
