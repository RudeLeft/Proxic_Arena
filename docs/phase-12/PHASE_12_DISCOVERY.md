# Phase 12 — discovery

Findings, numbered, never renumbered. Each has what was seen, the evidence, who it affects and its
status. Labels follow AGENTS EVID-001: RUN = I ran it here; SOURCE = I read it in the code;
THINK = my reading, not yet proven. Nothing here is approved for change.

## Finding 1 — Layer order is set in about 90 separate places

- **Seen (RUN, 2026-12-08, main 76621859):** the stylesheets under `frontend/src` set `z-index`
  with 38 different numbers (from -2 up to 100000; one with `!important`), and the screen code sets
  `zIndex` in 50 more places. There is no one list that says what sits above what.
- **Why it matters:** this is the likely cause of the owner's report that combat arrows are
  sometimes above a piece and sometimes below it (master prompt section 4). THINK until the arrow
  case itself is reproduced.
- **Affects:** every overlay on the game screen.
- **Status:** open. Belongs to Gate 4 (layers). No change proposed yet.

## Finding 2 — Granted abilities are already sent; the question is where they show

- **Seen (SOURCE):** `forge-worker/.../game/Marks.java` (spec 0085) already sends what a permanent
  has gained (keywords its face doesn't print), "can't be blocked", "lost all abilities", and held
  cards. Keywords are sent too.
- **Why it matters:** "a creature with haste must be recognizable as having haste" may need little
  or no new data, which protects Phase 11. What is missing is likely the on-card display and the
  choice of which abilities show up front (Decision 5). THINK until checked on screen.
- **Status:** open. Belongs to Gate 7 (inspection).

## Finding 3 — The Forge integrity check does not run from a fresh worktree

- **Seen (RUN):** `python -I scripts/check-integrity.py` in `.worktrees/p12` reports "WRONG" for
  the Forge HEAD and the Test Deck hashes, because a fresh worktree has no Forge checkout under
  `spikes/` and the test-deck files differ by line endings. The Forge tree itself is fine: checked
  directly, `local/forge-2.0.16-src` is at the pinned commit 583714b8 with no changes.
- **Why it matters:** master prompt 1A asks for the Forge baseline to be verified before every
  handover and release. The check must be runnable where the work happens.
- **Status:** open. A plain fix (Decision 4): canvas at Gate 2.

## Finding 4 — Nine rule-book keyword abilities have no same-named entry in Forge's keyword list

- **Seen (RUN):** the Comprehensive Rules (effective 2026-11-06) list 194 keyword abilities (rule
  702) and 71 keyword actions (rule 701). Forge's keyword list has 203 entries. Matching by name,
  nine rule-book abilities are not found: Boast, Cleave, Daybound and Nightbound, Exhaust,
  Forecast, Max Speed, Power-up, Solved, Visit.
- **What it means:** THINK: most are built another way in Forge (Daybound and Nightbound are two
  entries; Boast and Exhaust are ability flags), not missing. Each must be traced before it is
  called supported or unsupported.
- **Evidence:** `register/keywords-rules-vs-forge.json`.
- **Status:** open. Gate 2.

## Finding 5 — The population reader's known limits

- **Seen (RUN):** `scripts/phase12/population.py` reads every card and token file. Lines it does not
  classify are comments and deck-building notes (list in `register/population-summary.json`,
  `unparsedLineKeys`). Known weakness: some static-ability kinds inside named sub-abilities are
  counted under triggers (for example "Continuous", "CantBlockBy").
- **Status:** to fix before the behaviour groups are built (Gate 2). Tool only; no game code.

## Finding 6 — Gate 2 code inventories (2026-12-09): 66 findings in four files

Four read-only inventories were written from the code, each with its own numbered findings,
evidence labels and a "keep as is" list. They are the detail; this record points at them.

| Inventory | File | Findings | Of them high |
|---|---|---|---|
| Windows, prompts and every player-facing string | `inventory/windows-and-messages.md` (80 components, 88 question kinds, 1,413 text rows) | F-WIN-01..27 | 4 |
| Layers and input (what sits above what, who takes the click) | `inventory/layers-and-input.md` (81 style rules + 50 inline layer numbers, 17 stacking contexts, 8 arrow cases AC-01..08) | F-LAY-01..15 | 4 |
| Card and player state and the visual pieces | `inventory/card-and-player-state.md` (67 sent fields, 30 card states, 32 visual pieces) | F-CARD-01..24 | 3 |
| The card register (every card mapped to behaviour groups) | `inventory/card-coverage.md`, `register/coverage-summary.json`, `register/behaviour-groups.json` | see Finding 7 | — |

**The eleven high findings, in plain words (SOURCE unless marked):**

- F-LAY-02 / F-LAY-03 / F-LAY-01: the game screen is one flat list where ~130 separate numbers
  decide what is on top; the settled arrows sit at one fixed place in it (above battlefield cards,
  below stack, hand and casting card), and the aiming beam is a second drawing at a much higher
  place. That is the owner's "arrows above one thing and below another" report. RUN on a skeleton
  page with the real stylesheets; real-screen proof is Finding 8.
- F-LAY-04: pop-outs opened from the player plates (status list, watching list, this-turn list,
  known cards) can never rise above cards, stack or arrows, because the plate column is a sealed
  box at the bottom of the order.
- F-WIN-01: things that ask or tell the player use at least nine different frames.
- F-WIN-02: the "no" button has at least twelve different words (Pass, No, Skip, Cancel, Done, ...).
- F-WIN-03: engine text still reaches the player in several places (refused-block reasons, some
  yes/no prompts, mode texts, stack descriptions, unusual wins).
- F-WIN-04: the page decides yes/no and builds titles by reading English labels and card text.
- F-CARD-01: printed combat abilities (deathtouch, first strike, trample, menace, lifelink) are
  invisible on the card while the attack is being decided; the data is already sent. This is the
  owner's deathtouch example (Decision 5).
- F-CARD-02: the close-up never says what was gained, from which card, or until when; source and
  duration are not sent at all.
- F-CARD-03: there is no mark key; about 30 mark pictures are explained only by a browser tooltip.

**Checked and clean:** no "Forge" in player text on the game screen (F-WIN-26); no message found
going to the wrong audience; all arrow and effect overlays already let clicks through; arrows are
derived from state, not timers.

## Finding 7 — The card register, first real version (RUN, 2026-12-09)

Every one of the 34,465 card scripts and 864 token scripts appears exactly once:

| Status | Card scripts | Faces | Tokens |
|---|---|---|---|
| Accounted (mapped to behaviour groups) | 33,942 | 34,931 | 864 |
| Unknown (the mapper could not place a line) | 24 | 24 | 0 |
| Unsupported (Arena refuses: Unfinity stickers, spec 0129) | 93 | 93 | 0 |
| Excluded (planes, phenomena, schemes, vanguards, conspiracies: Forge variant cards Arena never offers) | 406 | 406 | 0 |

109,195 behaviour lines map into **389 groups** (`register/behaviour-groups.json`). "Accounted"
is the thin label from Decision 8: the mapper reads the kind of each ability and a chosen set of
its parameters; 834 ability parameters are not read yet, so the low unknown count means the
tables cover Forge's kinds, not that each card is understood. Checked by machine: 0. Seen on
screen: 0. The Mechanics Lab's 62 register matches are noted but not yet counted as machine checks.

The nine rule-book keywords of Finding 4 are all built by Forge another way (ability flags, a
second spell ability, two keyword entries, a static condition, a card state, a script line turned
into a trigger); none is missing. Counts and mechanisms are in `inventory/card-coverage.md`.

**Status backlog, the headline (SOURCE):** of the 26 states on the Phase 12 list, almost every one
is readable from Forge's public game state without a patch (`Card.isGoaded`, `Card.isMonstrous`,
`Player.cantLose`, ...), and none is sent to the screen today; soulbond and plotted are the only
ones partly shown. Three rows are "unsure" and need a small experiment: cards that leave at end of
turn (dash, blitz, other delayed effects) and "can't attack or block for a time". The full table
with card counts is in `inventory/card-coverage.md`.

## Finding 8 — Real-screen check (RUN, 2026-12-09)

188 screenshots on stack B (1.91.1): 63 code-only claims checked, 49 confirmed, 1 contradicted
(the result window does not block an open report), 13 not reachable with the deck used. The arrow
report is seen for real (a beam over battlefield cards and under the casting card; the aiming
beam above the hand, the settled one below it). Eleven new findings F-SCR-01..11 in
`inventory/on-screen.md`, among them: no blade is drawn for an attack at a player; a report window
left open covers the "You won" banner; equipping asks a second empty question; the mode bubble's
passing hint shows when passing is impossible; the turn header clip confirmed.

## Finding 9 — Ideas from another open-source Forge client (MTGClownfish), for Gates 6 and 7

- **What was read (SOURCE, 2026-12-10):** github.com/misterbojinglez/MTGClownfish at 8f9c398, a
  3D desktop Commander client on Forge (GPL-2.0; not ours). Ideas only: no code, art, sound or
  wording is to be copied, and its `docs/arena-interactions.md` is not a source for us (it is built
  from the MTG Arena client's internal names and interface text). Proxic was checked by reading
  main at 1.95.0 (a23364a5); nothing was run.
- **Already ours or level (SOURCE):** buttons that say what they do ("Attack with two", "No
  blocks", the act button naming where a pass lands); PEEK (theirs is "View Battlefield"); one tray
  for the cards only you see (theirs: one "place the cards" dialog). They have no equivalent of
  Standards 1-3.

Each item below needs a numbered canvas and owner approval before any change (Decision 1). None
is proposed yet.

### 9a — A look for each card state (Gate 7)

- **Seen (SOURCE):** `client/src/scene/cardStatus.ts` draws each state on the card itself, not as
  a word: goad (chevrons pointing away from whoever goaded it, with a label naming them); one
  "frost" look for every stuck state (detained, stunned, doesn't untap); hexproof as a dome that
  flashes only when someone tries to target it; ward; suspected; phasing; shield counters; a
  face-down emblem; a tab marking a copy. Their rule: state looks sit under the power/toughness
  and counter badge, and labels stay out of that corner.
- **Ours (SOURCE):** three states have squares (spec 0080: phased out, regeneration shield,
  indestructible); the rest are word tags, kept until Gate 7 (Standard 3 item 8).
- **Why it matters (THINK):** grouping the stuck states under one look, and showing a protection
  only at the moment it matters, are ideas Gate 7 can weigh against Standard 2's colour meanings
  (ice = protection).
- **Status:** open. Gate 7. Canvas owed.

### 9b — Asking before a likely mistake (Gate 6)

- **Seen (SOURCE):** `client/src/ui/hud.ts` `confirmChoice` asks before three picks: a destroy or
  damage effect aimed at your own permanent, a target with ward, and a second copy of a legendary
  you already control. Their notes: start with those three, add a setting to turn warnings off,
  and "wrong warnings are worse than none".
- **Ours (SOURCE):** no such question found (searched the frontend for confirmations, ward and the
  legend rule).
- **Why it matters (THINK):** it adds a click and makes no choice for the player, so it should sit
  with "the screen never invents, skips or automates a choice" and spec 0104. It is new behaviour,
  not a standard, so it would be its own spec.
- **Status:** open. Gate 6 (clicks and choices). Canvas owed.

### 9c — Where a creature's power and toughness come from (Gate 7)

- **Seen (SOURCE):** their card close-up lists each source that changes printed power and
  toughness, when it differs from the card.
- **Ours (SOURCE):** the close-up says more since 1.34.0. A breakdown by source was not found.
- **Status:** open. Gate 7 (card information). Canvas owed.

### 9d — Splitting damage or counters on the table (Gate 6)

- **Seen (SOURCE):** `hud.ts` `distributeOnTable` puts the +/− on the target cards themselves, so
  no window covers the board being aimed at.
- **Ours (SOURCE):** one split window (1.40.0, `CardTrays.tsx`), with PEEK.
- **Status:** open. Gate 6, beside "where question windows point". Canvas owed with real-screen
  cases.

### 9e — Four bugs they found from Forge's own wording, checked against ours

1. "Closest to top" on a bottom-of-library order (Impulse's rest went to the wrong end). **Ours:
   already handled** (SOURCE): `MatchController.orderPrompt` asks "Which goes at the very bottom
   of your library?" (Phase 9 W-07).
2. Trample over a planeswalker counted with toughness, not loyalty. **Ours: already handled**
   (SOURCE): `CombatChoices.lethal` returns the planeswalker's current loyalty.
3. A blocker that already has lethal damage marked still took one point (a minimum of 1).
   **Ours: already handled** (SOURCE): `CombatChoices.lethal` uses Forge's `getLethalDamage`, at
   least 0.
4. Claiming a target dies while ignoring prevention, protection or damage doubling. **Ours: not
   known.** The split window shows "needs N ✓" from the worker's lethal number; whether that number
   allows for prevention, protection or doubling was not checked. THINK until RUN with, for
   example, a protection-from-red creature split with Arc Lightning.

### Not taken: things they do that our decisions already rule out

Choosing where the game stops and full control (spec 0035 removed stop options); remembered
answers and "always pass on this ability" (spec 0104); repeating a loop for the player (it
automates); spells kept only in a Stack panel (spec 0110 floats the casting card).

## Not yet looked at (so nobody assumes it was)

Animations and motion as a family (Phase 10's work) beyond what the layer inventory touched;
zones and piles in depth (hand, graveyard fans, library tiles); the play log's own lines as a
family; Firefox and WebKit differences; the Phase 11 baseline numbers for this build; Unfinity
stickers in detail; the Mechanics Lab tied to behaviour groups; the ~26 cards Forge has no script
for (not visible from Forge's files).
