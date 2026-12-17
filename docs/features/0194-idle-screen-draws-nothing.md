# 0194 — An idle game screen draws nothing

**Status:** A fix for a regression reported by Phase 12 Gate 9's speed comparison (1.99.0 against
1.91.1), under Phase 11's binding efficiency rules and Decision 66's Gate 9 evidence. No new look.
**Built (on main), not released.** *(2026-12-17, a documentation check: released in 1.100.0.)*
**Follows:** Phase 11 P11-C5 (the repaint measure) and P11-B2 (the busy board), spec 0119 (P11-D6,
the beat and the silence check), Phase 9 W-25 and spec 0095 (the waiting player's plate glow).

## What the player sees

Nothing changes on screen. A game where nobody is acting -- nothing on the stack, nothing asked
of you, no attackers picked -- runs no looping animation, so the browser draws nothing. While you
wait for the other player, their plate glows softly (Phase 9 W-25), as it has since 1.45.0. The
loops the owner approved for a moment still play only in that moment: the life shield's glow
while you choose a player (spec 0189), the target pointer while a stack item has targets (spec
0190), the flyers' flight.

## What the speed comparison saw, and what it really was

Gate 9's comparison (`local/notes/phase-12/gate-9/speed/SPEED_1.99.0_vs_1.91.1.md`) found two
things on 1.99.0: the repaint measure's idle rows drew 20-28 layers (0 on 1.91.1), and the busy
board's step failed twice ("the stretch's start mark is not in the trace"). Measured again on
stack B, 2026-12-13, each with 1.91.1 (990f4de2) and 1.99.0 (main, 90ad9b71) built in turn:

1. **The idle layers were a coin flip, the same on both versions.** The measure plays a real game
   and takes the page over once it runs (`tools/measure/bench.ts`). Whoever the game lets go first
   is the one asked when the take-over happens. When the host page is asked, its idle screen runs
   no animation and draws nothing (0 layers, both versions). When the guest is asked, the host's
   page shows the guest's plate glowing (W-25: `gs-deciding-strong` / `gs-deciding-soft`, an
   opacity loop on two composited layers, unchanged since 1.91.1), and every frame of the
   stretch is drawn: about 40 layers, on **1.91.1 as well** (4 probe runs on 1.91.1: host first
   0 layers, guest first 44). The 1.91.1 control and baseline runs happened to start host first;
   1.99.0's first run started guest first. None of the Phase 12 suspects (0189's shield glow and
   ring, 0190's pointer, 0173's waiting ring, 0181's plaque) runs on an idle screen: in every
   probe `document.getAnimations()` held nothing but the W-25 glow.
2. **The busy board's idle stretch was not idle.** The busy board follows the 100-a-side table.
   Swapping 207 cards for 87 sends about 120 cards off, with 1,694 leaving motes (spec 0074).
   `still()` looked once: on a big table the page draws the new board a few hundred ms after it
   is sent, so its first look saw nothing moving and it returned after 186 ms. The "idle" stretch
   then traced the whole departure (1,874 paints in 5 s, 1,604 `animationend` events, 3,566 mote
   invalidations), and that heavy stretch is what lost the trace's start mark. **1.91.1 lost the
   same race**: its control runs' "b2 idle" row shows 1,823 paints in the stretch; its trace
   happened to keep the mark. On 1.99.0 the stretch failed in 3 of 4 full runs before the fix
   (the comparison's 2 and 1 of 2 on 2026-12-13); the run that passed showed `still()` returning
   after 186 ms with 1,694 motes still running.
3. **A stall notice could land in an idle stretch.** The bench drops the real game's beat
   (`MATCH_BEAT`, spec 0119), so the page heard nothing for as long as the bench sent nothing.
   After 5 s of silence plus its settle (about 6.5 s) the page says "Reconnecting to the game…",
   a full-screen repaint. A 5 s idle stretch after `still()` sat just under that; any slower
   `still()` put the notice inside it.

## What was changed

All in the measuring kit; no game code changes.

- **The host is the one asked** (`takeOver`, `bigTable`): every replayed board is the host's turn
  with the host to act, and if the real game asked the guest first the bench tells the host's page
  it is the host who is asked (`MATCH_ASKING` with the host's seat), so the W-25 glow is not on.
  A host-first game is unchanged (the "Your move" window stays, as in every baseline); a
  guest-first game now shows "One moment" with nothing asked. The idle rows measure the same
  screen every run.
- **`still()` waits for the quiet to hold** for 1 s (`QUIET_MS`), polling every 100 ms, instead of
  one quiet look, then the 500 ms it waited before.
- **The bench beats** as the server does, every 2 s, naming the board it sent last (the page asks
  for nothing), so no stall notice falls in a stretch.
- **The bench can say a frame** (`say`) as the server would, for a question or an "asking".
- **A guard in the measure:** before each idle stretch the repaint measure fails if any looping
  animation runs (`loops()`), except the flyers' on the busy board.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0194-A | In a real game, once the first player is asked and nothing moves: the asked page runs no looping animation; the waiting page runs only the W-25 glow on the other player's plate; nothing loops on anything hidden (`e2e/match-idle.spec.ts`, `document.getAnimations()`). The asked page may run only the breath on the cards it can play. Mutation-checked: the life-shield pointer always drawn, and the asked player's own plate "deciding", each fail it. | browser, real game |
| F-0194-B | The repaint measure's idle rows (10, 40, 100 a side) draw 0 layers in every run, whoever goes first, and the busy board's step finishes (`node ci/measure.mjs repaint`, 3 runs). | measure |
| F-0194-C | The measure's own guard: an idle stretch with a looping animation fails the measure. | measure |
| F-0194-D | The approved loops still play when they are meant to: the life shield's glow while a player can be chosen and the target pointer while a stack item has targets (`match-stack-read`, `match-choosing`, `match-interaction`), screenshots at 1920 x 1080. | browser, eyes |

## Decisions for the owner

None. Nothing on screen changed.

## As built (2026-12-13) -- what was built, not a change to the spec

- `node ci/measure.mjs repaint --runs 3` on stack B (2cc9455f, 2026-12-13): both tests passed in all
  three runs. Idle rows 10 / 40 / 100 a side: 0 layers, 0 painted, in every run (1.99.0 before:
  20 / 23 / 28, the median of 0 and about 40). b2 idle: 27 paints in the stretch (1.91.1's control:
  1,823; 1.99.0: lost the trace). Every other repaint row's median is within ±10% of 1.91.1's
  except layer memory (+6 to +17%, the extra Phase 12 layers). 40 combat: 107.9 kpx a board
  (1.91.1 107.2); the comparison's +12% (120) was one run of two at 132.9, as here one run of
  three. Runs and compare: `local/notes/phase-12/0194/` (`repaint/`, `vs-1.91.1/summary.md`).
- `e2e/match-idle.spec.ts` passes on stack B (4 runs). In a real game the asked player's playable
  cards breathe gold (spec 0090's breath, the choice they have), so the asked page allows that
  breath and nothing else. Mutation-checked, each built into stack B: the life-shield pointer
  always drawn (fails: `bf-tpointer-bob`); the asked player's own plate always "deciding" (fails:
  `gs-deciding-*` on `gs-seat-viewer`).
- Screenshots of the approved loops while they show (target pointer, life-shield glow), at 1920 x
  1080: `local/notes/phase-12/shots/0194/`. No game code changed, so 1.99.0's look is the look.
