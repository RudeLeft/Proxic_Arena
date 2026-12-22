# 0239 — Game screen bugs found by reading the code

**Status:** **Approved by the owner 2026-12-18 (in chat; Phase 12 Decision 103, "Fix all of the
issue found for gate 9 provide a canvas if needed").** **Built (on main), released in 1.111.0.**
**Follows:** the third deep dive's game code part (`local/notes/phase-12/deep-dive-3/G-game-code.md`,
on the owner's PC), items G1-G22; spec 0238 (the same screen's motion, keyboard and words, G23).
Those findings came from reading the code: here each one was first made to fail in a test, then fixed.

## What the player sees

- **After a lost connection** (G1, G9): a question that comes back can be answered again, and no
  answer is sent twice for a question the game took. The table never goes back to an older one, and a
  page that has just been refreshed reconnects too.
- **Clicks and keys** (G4, G8): a second quick click never answers the next question, and Enter never
  presses a button of the window about an away player ("End the game. You win.").
- **Concede and End the game** (G10) say so when they can't be sent.
- **"Yes to all"** (G5) is for your own copies of a trigger, and for that batch only.
- **Choosing nothing** (G6): Done is there, and lit, where the game allows no choice at all.
- **Your own Siege** (G3) is attacked by clicking a creature, then it. One you protect never glows.
- **Known cards on top of your library** (G2) are shown whole, by keyboard too; the library's own note
  ("39 cards.") no longer opens over them (a warning about a nearly empty library still does).
- **Two piles** (G12) are told in the card's own words (Liliana of the Veil's are sacrificed), and the
  button reads "Choose this pile". **A search of the other player's library** (G13) whose card gives no
  words of its own reads "Search Bob's library", never "your library".
- **Damage** (G14, G18): a second deal starts empty; trample past a planeswalker's blockers shows on
  the planeswalker, not on its player.
- **An attachment on an attachment** (G7) is on the table. **A refresh** (G11) replays no fight, life
  change or saved creature. **The opening hand** (G16) asks "Any more?" once.
- **Words** (G17): "an indestructible counter", "art sticker"; a creature the other player cast on
  their own turn is not said to have come in "this turn"; a card that can't be named is "that card";
  the Ring's words don't say "your" on the other player's card.
- **The last game's chat** (G20) never shows in the next game, and **a bug report** (G21) never carries
  what the person who signed out before did.
- **Keyboard and screen readers** (G22): the white ring stays on a card picked for combat or a
  discard; what happens in a fight is read out; Esc is "No to both"; tabs go by the arrow keys; each
  "Change split" button names its attacker.

## What changed behind the scenes

- **The game says what can be attacked.** The worker sends `arrange.attack` with the attack question
  (`CombatChoices.attackLayout`: each defender Forge allows at least one offered creature to attack);
  `combatPlan.ts` read it off the type line before. CR 310.5, 310.9b, 310.12a, 508.1b.
- **The game says whose library and what the piles are for:** `arrange.owner` on a library search,
  `arrange.says` (the card's own ability) on a split and on the choice of a pile.
- **An answer on its way** is remembered by its question (`lostAnswer`, `untaken` in `match.ts`): asked
  again by the same id, the page drops the rest of what it still meant to answer and shows it. The
  server asks an unanswered question again on every new connection, and after a full board.
- **One style name, one thing** (AGENTS UI-019): `.gs-popout` was the plate's pop-outs and the chat's
  own window, `.gs-roll` the dice and the turn's words. The second of each has its own name now
  (`gs-chat-own`, `gs-turnword`). `ci/check-style-names.mjs` fails a name with rules of its own in two
  places that two files use; run on 1.110.0 it reports exactly those two.

## Rules and boundaries

- No game choice, timing or legality is decided on the page: where it guessed (what can be attacked,
  whose library, what becomes of a pile, why a name is refused) it now says what the game sent, or
  no more than it knows. No engine patch.
- `triggers.ts` has one added condition (the trigger is yours); the rest of that file is spec 0236's.

## Not built

- **G19**, stack cards beyond what fits: where to list them is a visible choice, the owner's.
- **G22**, the damage points in a card's spoken name: new words with no approved pattern.
- **G18**, not seen to fail, so not changed: a flipped card's picture as it leaves the stack, the
  badges' numbers on quick changes, a blocker of 2 attackers.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0239-A | G1: the line drops between two steps of one answer; a refused step; the same id never answered twice | `fixes0239screen.test.tsx`; the real game |
| F-0239-B, C | G8, G10 | `fixes0239screen.test.tsx`, `LiveMatchTest.kt`, `MatchDecisionsTest.kt` |
| F-0239-D, E, F | G9 | `connection0239.test.ts` |
| F-0239-G, H, I | G4, G5, G6 | `fixes0239screen.test.tsx`; G4 in the real game |
| F-0239-J | G3: the targets are the game's | `fixes0239screen.test.tsx`, `combatPlan.test.ts`; `check-shapes.py battle` (the worker's answer); the real game |
| F-0239-K, L, M, O | G11, G7, G18 | `fixes0239board.test.tsx` |
| F-0239-N, P, Y, Z | G22 | `fixes0239board.test.tsx`, `fixes0239screen.test.tsx`, `fixes0239.test.tsx` |
| F-0239-Q, R, S | G14, G16, G12, G13, G17 | `fixes0239screen.test.tsx`; G12 and G13 in the real game |
| F-0239-T, U | G17, G18 (trample) | `fixes0239words.test.ts` |
| F-0239-V, W, X | G20, G21, G18 (a sigil's note) | `fixes0239.test.tsx` |
| The real game | `frontend/e2e/match-gate9-screen.spec.ts` (deck `gate9-screen-deck`) | G1, G2, G3, G4, G12, G13 by real clicks and keys |
| Check | `node ci/check-style-names.mjs`, self-tested | CI's checks job |

## As built (2026-12-18)

- **Checks**, on main with specs 0237, 0238, 0240 and 0241 in: `tsc`, `eslint`, `prettier`, the full
  `vitest` (255 files, 3,266 tests), the server's `ktlint`, `detekt` and match tests, the worker's unit
  tests, every `ci/check-*.mjs` with its self-test, `check-wording --source`, `check-doc-refs`,
  `check-rules-fidelity`, and (before that merge) `check-shapes.py battle` against the packed worker.
- **Tabs** use the pages' one arrow-key piece (spec 0240's `arrowKeys.ts`), which now reads its own
  document, so it works in the chat's own window too.
- **The real game** (stack D, two browsers): the line was cut as Ponder's second answer left; the same
  question was asked again, shown and answered, and no question reached the server answered twice. The
  2 known cards stood whole. Grizzly Bears attacked the host's own Invasion of Zendikar by two clicks
  (3 defense counters, then 1). With the guest gone and the away window up over Ponder's window, Enter
  pressed nothing.
- **Before and after** (the tree of spec 0238 against this one, two page servers): 228 catalog
  entries, each drawn alone: 224 identical. The four others: the Ring's shorter words; a corner of 2
  entries (2 by 3 px of a page frame); and the casting card's sparks, which are random. `/dev/board`:
  identical but for the five pages caught in a fight, whose sparks differ between two loads of the
  same tree too, with two hairlines one px high and at most 16 of 255 apart on some.
- **Found in the real game and fixed here:** the library's own note opened over the known cards.

## For the owner

- The split window shows the card's own words to the player who splits, so "your hand" there is the
  caster's. The line above it names the caster.
- "Take this pile" became "Choose this pile": the card may sacrifice the pile, and UI-011 says Choose.
- G19 and the damage points' spoken words (above) need a choice.

*(2026-12-21, a documentation check: all three were answered, released in 1.111.0. G19 by spec
0245 (Decision 107 S8: the long stack rolls, an arrow mark counts what is out of sight); the split
window by spec 0245 (S10: "Pat puts one pile into their hand ..."); the spoken words by Decision 109,
which adds no new screen reader words, so a card's spoken name stays its size and its damage. Under
the same decision spec 0247 took out the fight words this spec had a screen reader read out (G22).)*

*(2026-12-22, a documentation check: a card's spoken name and the keyboard's spoken words (the white ring stays) went with every other screen-reader piece in spec 0260 item 4 (Decision 125, AGENTS TEST-014); nothing on the screen changed.)*
