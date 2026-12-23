# 0181 — Phase 12 Standard 5, step 3: the readable pile, theirs magenta, the plaque

**Status:** **Approved by the owner 2026-12-11 (by prompt)**, Phase 12 Gate 7a, Canvas 11 and
Canvas 11 v2 (`local/notes/phase-12/canvases/canvas-11-v2-casting-stack.html`, section E4 a is the
target look), Decisions 45-48 (`docs/history/phases/phase-12/PHASE_12_DECISIONS.md`):
- Decision 46 (E3 A, "a readable cascade"; its side question, "magenta" for the other player's items);
- Decision 47 (E4 a, "a framed plaque");
- Decision 48 (Standard 5 approved, built in steps: "... then the readable stack and plaque ...").

The approved standard is `docs/standards/PHASE_12_APPROVED_STANDARDS.md` Standard 5, items 5 and 6.
The research is `docs/history/phases/phase-12/standards/GATE_7A_CASTING_STACK_PROPOSAL.md` sections B1, B2, E3, E4
and G1 row 3.
**Built:** on branch `p12-stackread` (from main at 2fc13a06); not pushed, not released. *(2026-12-17, a documentation check: released in 1.97.0.)*
*(2026-12-21, a documentation check: much of this look was changed later. The other player's colour is dark red, not magenta (spec 0192, Decision 64). No arrow leaves a stack card any more; a pointer stands above the target (spec 0190, Decision 62), so the faint arrows and one stud per item are gone. "+N" is gone: arrow marks say "8 more" and roll the pile (spec 0245). The plaque was reworked by specs 0181b and 0202 and removed by spec 0256 (the Next label under the act button; `moveSaid` and Board's `stackMove` are gone), and a second target now reads "2 targets" (spec 0256).)*
**Follows:** spec 0028 (the cascade), 0066 (the stud, the caption's place), 0069 and 0100 (the
beams), 0043 (×N), 0086 Amendment 3 (the line tells only landed items), 0113 (W1-100 wording),
0174 and 0179 (steps 1 and 2: all kept).

## What the player sees (plain English)

Example: you cast Shock at Pat. Pat answers with Shock at you. You Counterspell Pat's Shock. Pat
Counterspells your Counterspell. That makes four spells, from both players.

1. **Every strip says whose it is and what it aims at.** Under each card's name, a dark band reads
   "Pat's → your Counterspell", "yours → Pat's Shock", "Pat's → you", "yours → Pat". Your words are
   gold and Pat's are magenta. You can read the whole pile without pointing at anything.
2. **Pat's cards have a magenta edge, and yours a gold one.** Pat's cards used to have a red edge.
   Now the edge matches Pat's arrows, so magenta always means Pat (Standard 2: crimson means
   something you lose).
3. **Every arrow is drawn.** The front card's arrow (the next to resolve) is bright. The others are
   faint, each leaving from its own card. Pointing at a lower card makes its arrow the bright one.
   No card moves, comes forward or fades.
4. **When the pile is too tall, the extra cards are counted.** Up to about eight cards fit, drawn
   down to their name bars. Any more are counted as "+N" on the last card drawn. Before, the line
   under the stack said "two not shown".
5. **A framed plaque under the stack.** It is in the game's green window style, with a thin gold
   inner line.
   - First line: "Next: Pat's Counterspell, at your Counterspell", with each name in its owner's
     colour.
   - Second line: "Your turn to respond · 4" with a small white countdown ring (white, not gold,
     because the plaque is not clickable). When it is Pat's move, it says "Pat may respond" with no
     ring.
   - The plaque does not count the items. The numbered badges (1 to 4) and "+N" do that.
6. **Kept from 0174 and 0179:**
   - the stack is one size for both players;
   - nothing fades over the stack;
   - your answer waits beside the stack;
   - the countdown starts once the card has landed;
   - nothing jumps.

## Technical plan

- **`stackRead.ts` (new, pure):**
  - `stripSaid`: whose and what at, for a strip;
  - `nextSaid`: the plaque's first line;
  - `moveSaid`: the plaque's second line.
  - The words come in coloured parts (`Said`, tone "mine" or "theirs"). A spectator gets names,
    never "you" (as `stackCaption` did). A name starting with "The" takes no "whose" (stops.ts
    `owned`). A second target reads "(and one more)" (spec 0113 W1-034).
- **`Board.tsx`:**
  - Each landed slot draws `.bf-stack-aim` with the strip words. It sits at 11.5–18.5% of the
    card, inside the 20% that a strip shows.
  - The last drawn slot's tag carries `.bf-stack-more` ("+N") when items do not fit.
  - The target-beam loop now runs over every drawn item:
    - the faint items are added first;
    - the item in focus is added last, so it is drawn on top;
    - each beam is marked `faint` unless it is in focus;
    - each item with an arrow gets its stud (`studs` set, which was one `studAt`).
  - The old caption text (`stackCaption`, removed) becomes the plaque: `.bf-stack-next` and
    `.bf-stack-move`, with names drawn by `SaidParts`.
  - Peeks (pile targets) and the target corners stay on the item in focus only (spec 0100 item 5,
    spec 0088).
- **`GameScreen.tsx`:** one new prop, `stackMove`.
  - `mine`: a priority question is on this screen, and the viewer is not a spectator.
  - `name`: the player with priority; for a player, only the other player; for a spectator, either.
  - `countdown`: the existing seconds count.
- **`battlefield.css`:**
  - `.bf-stack-theirs` uses `--c-theirs`.
  - The plaque uses the window colours (`--c-window`, `--c-window-edge`, a thin `--c-gold-line`
    inner line), 12 px corners, and the type scale. The ring is `--c-white`.
  - `.bf-line-faint` is opacity 0.35, with no transition.
- Page only: no worker, server or protocol change, and no new data per board.

## Decisions this overturns

- **Spec 0028 as built, the oldest items "not shown":** they are now counted as "+N" on the last
  drawn strip. The caption's ", two not shown" is gone.
- **Spec 0028 / spec 0100 item 9 / spec 0066 item 1, "one entry's arrows" (the pointed one, else
  the front):** now every drawn item's arrows show, the one in focus bright and the rest faint. Spec
  0066 item 2's single stud becomes one stud per item.
  - `Board.test.tsx`, `fixes0066.test.tsx`, `fixes0069.test.tsx` and `fixes0100.test.tsx` were
    changed to say so.
- **Spec 0028's red edge for the other player's items:** now magenta (`--c-theirs`).
- **Phase 9 Amendment 13 item 12 / spec 0124 row 22, "one line under the stack, one style"**, and
  **spec 0113 W1-100's** "Next: Pat's trigger. Three on the stack, one not shown.":
  - the line is now the two-line plaque;
  - the count leaves it (the numbered badges and "+N" carry it);
  - the first line adds what the item aims at.
  - `Board.test.tsx`, `wording0113b.test.tsx` and `fixes0086.test.tsx` were changed to say so.
- **Spec 0028's gold countdown ring round the front card** (kept by spec 0174 F-0174-B): gone (owner,
  2026-12-11: "One countdown, the plaque's white ring, is enough"). `fixes0174screen.test.tsx` and
  `e2e/match-stack-hand-off.spec.ts` now read the plaque's ring.

## Scope

In: Standard 5 items 5 and 6. Out (later steps of Decision 48): leaving the stack (item 7), and
abilities and triggers paid like a spell (item 9).

## Rules and boundaries

- Hidden information (HID): only what each viewer's board already carries. A face-down card in a
  pile is called "a face-down card".
- No "Forge" in player text.
- Transform and opacity only.
- Nothing jumps (Phase 10): pointing changes one beam's class, and no box moves.
- Standard 2 colours: gold for yours and magenta for theirs. Nothing on the plaque is clickable, so
  its ring is white.
- Type scale (spec 0171) and corner list (F-0171-F) kept.

## Acceptance tests

| ID | What | Where |
|----|------|-------|
| F-0181-A | Theirs magenta (`--c-theirs`), yours gold, on the stack cards | `fixes0181.test.tsx` |
| F-0181-B | Each strip's words, in its owner's colours, inside the strip; pure cases: no target, two targets, a spectator | `fixes0181.test.tsx` |
| F-0181-C | Every item with a target: its stud and arrow, only the front's bright and drawn last; pointing at a lower strip brightens its arrow while no slot's transform, level or opacity changes | `fixes0181.test.tsx` |
| F-0181-D | The plaque: "Next: Bree's Counterspell, at your Shock" with coloured names; "Your turn to respond · 4" with the white ring; "Bree may respond" with no ring; the first line alone when no one is known; the window frame | `fixes0181.test.tsx` |
| F-0181-E | 12 items: "+N" on the last drawn strip, N = those not drawn; none when all fit | `fixes0181.test.tsx` |
| F-0181-F | Real-click game (TEST-012), four spells from both players: both pages, at two moments (the guest to move, then the host): four numbered items, edges by owner, each strip's words, one bright and three faint arrows with four studs, the plaque's two lines, one size on both pages | `e2e/match-stack-read.spec.ts`, deck `protocol/fixtures/stack-hand-off-deck` |

## As built

Built on `p12-stackread` (2026-12-11), on main `ac41e541`.

- **New:** `frontend/src/battlefield/stackRead.ts` -- the words: each strip's ("yours → Pat",
  "Pat's → your Shock", "Pat's trigger" when it aims at nothing, "(and one more)"), the plaque's
  "Next: …, at …" and its move line ("Your turn to respond · 4" / "Pat may respond").
- **Board.tsx:** a `stackMove` prop (GameScreen passes who may act and the countdown); every drawn
  item's arrows, the front's bright and drawn last, the rest at 35% (`bf-line-faint`), one stud
  each; the strip words in their own run inside the strip (a flex box dropped the spaces round "→",
  seen on the first shots and fixed, with a test); "+N" on the last drawn strip; the plaque.
- **The one countdown:** the gold ring round the front card is removed (owner 2026-12-11); the
  plaque's white ring shows only on the viewer's own move, while the front item is not waiting.
- **"+N" accepted as is** (owner 2026-12-11): items past the room are counted on the last drawn
  strip, not drawn.
- **The plaque's height and the arrows (open, small):** `stackCaptionBottom` now counts three text
  heights (was 1.9). The framed plaque really reaches about 3.65; counting all of it makes an arrow
  at a life circle cross a player's plate on the 8-attacker board (F-0066-B fails at 3.4 and
  above), so the last ~7 px of the plaque's frame are not kept clear of such an arrow.
- **Plaque text size** stays the caption's (`max(11 px, 0.085 card heights)`, about 11 px at
  1920x1080) for the same reason: a larger plaque pushes the arrow route into the plate.

**Unit tests:** `fixes0181.test.tsx`, 9 tests (F-0181-A..E). Full frontend suite, eslint,
prettier, both typechecks, check-layers, check-doc-refs, check-wording and the ci.yml python
self-tests pass.

**Mutations, 14 of 14 caught:** theirs edge red again; strip words not drawn; only the focused
item's arrows; the rest not faint; the bright arrow drawn first; the countdown left off the move
line; no "+N"; a strip without its target; the plaque without "at"; the ring on their move too;
pointing moves a strip forward; names not coloured; the front card's gold ring back; the strip words
back as loose flex children.

**Real game (F-0181-F), stack B built from `p12-stackread`:** `e2e/match-stack-read.spec.ts`
passed 3 runs in a row (about 1.5 min each). Building the check found: a player with every land tapped is auto-passed and gets no
"may respond" line, so the deal carries a spare Mountain and Shock for each player and the guest's
capture waits for its priority.

**Shots** (`local/notes/phase-12/shots/0181/`, looked at): `0181-pile-guest-to-move-{guest,host}.png`
and `0181-pile-host-to-move-{guest,host}.png` -- four items numbered 1-4, gold edges on one's own
and magenta on the other's, each strip "whose → what", the front's arrow bright and three faint,
the plaque "Next: your Counterspell, at RudeLeft's Counterspell" / "Your turn to respond · 4" with
the white ring on the mover's page, "<name> may respond" and no ring on the other. A long strip ends in
"…" inside its frame ("yours → RudeLeft's Cou…"). Seen and left open: the plaque's words are small
(about 11 px, above); the second item's number badge sits half behind its caster's picture.
