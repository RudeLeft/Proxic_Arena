# 0163 — Lands never move in combat: the noncreatures keep the front line's right end

**Status:** **Approved by the owner 2026-12-07 (by prompt)**, option B "Nothing moves", on the
canvas `local/canvases/lands-in-combat.html`. Not part of a phase.
**Built:** 2026-12-07, on branch `p0163-lands-still` (from main b7468572); not pushed, not released. *(2026-12-07, a documentation check: released in 1.89.0; tag v1.89.0, cb262acc.)*
**Follows:** spec 0150 (`0150-battlefield-placement-regions.md`, "lands never move": the land
guards) and the layout contract §7b (combat's front lines) and §7f (the noncreature region).
**Replaces:** the rejected option A (commit `0f2100b9` on branch `tidy-lands-b`: the side went
Compact 75% for that combat; the owner saw every land rearranged and six tapped lands piled).

## What the player sees

You have 26 lands on two lines, three creatures, and Sylvan Library, Mind Stone and Blood Moon at
the right end of your creatures' line. You attack with all three creatures. Before this spec,
the three noncreatures were pushed onto your land line, and 16 of your 26 lands slid along or up a
line (Temple Garden about 1,245 px left and 145 px up), then jumped back after combat. Now
nothing on your side changes size, no land moves, and Sylvan Library, Mind Stone and Blood Moon
stay exactly where they were, at the right end of the front line beside your attackers. Only the
attackers step forward, as before.

## The case

A side **in combat at Normal size**, whose **lands take two lines** and whose **every creature is on
the front line** (all of them attacking, or all of them blocking), has no middle line: the band
holds three lines at Normal, and the front line and two land lines take all three. Its
noncreatures that do not fit at the land row's end (the land guards) had nowhere to go, and
`planRegionSide` squeezed them into the land row, moving lands.

## Rules (owner 2026-12-07, option B)

- The side **keeps Normal size**.
- **No land moves**: both land lines stay exactly as before combat, during it and after it.
- The noncreatures that stood on the middle line (the creatures' line) **stay at the right end of
  the front line**, right-aligned to the line's right end, where they were before combat. Those at
  the land row's end stay there.
- **Attacking creatures behave as today**: centred on the line while they stay `SHARE_GAP` clear of
  the noncreatures; when they would not, centred in the stretch left of the noncreatures; when the
  two do not fit side by side, both squeeze alike (`planShared`), as the creatures' line does before
  combat.
- A defending side in the same case: its blockers stand facing their attackers within the front
  line's stretch left of its noncreatures (`faceBlockers`), so a blocker never stands on them.
- Nothing overlaps: noncreatures, attackers or blockers, lands, the other side.

## As built (2026-12-07) -- what was built, not a change to the spec

**Code.** `frontend/src/battlefield/layout.ts` `planRegionSide`: the "no middle line" branch now
applies only to a side with no front line (lands on every line, no creatures: unchanged). With a
front line (`besideFront`), `build` lays the front line as a shared line (kind `front`, its rect
ending `SHARE_GAP` before the noncreatures, or at `planShared`'s split) and the overflow on line
`other-2` at its right end, the same row id, line and places it had on the creatures' line before
combat, so Board's glides see no move. The overflow still counts as `Layout.overflow` (stickiness,
spec 0150). Nothing else changed.

**Measured** (RUN, 2026-12-07, `/dev/board` with the injected recipe board: 26 lands each named
differently, every third tapped; Goblin Guide, Hill Giant, Gray Ogre attacking and tapped; Sylvan
Library, Mind Stone, Blood Moon; opponent 2 creatures and 4 lands; 1920×1080, Chromium, local
Vite from this branch with sign-in answered by the script):

| | lands moved when the attack starts | Temple Garden | size during combat | lands moved after |
|---|---|---|---|---|
| main (b7468572) | 16 of 26 | -1,244 px x, -145 px y (land-1 to land-2) | Normal | 0 (all back) |
| this build | **0 of 26** | 0 | Normal | 0 |

With six noncreatures (Icy Manipulator, Glorious Anthem, Sol Ring added): 0 of 26 lands move; the
attackers stand centred left of the six. Screenshots (owner's `local/notes/p0163/`):
`p0163-fix-{1-before-combat,2-during-combat,3-after-combat}{,-full}.png` and
`p0163-fix-6other-*.png`, Temple Garden outlined in yellow. The noncreatures stand at the same
pixels before, during and after.

**Tests.** `layout.test.ts` "lands never move in combat (spec 0163)", three tests:
1. the attacking side at 1920×1080, 2560×1440 and 1920×947, with 1, 3 and 6 noncreatures (the
   previous builder's six cases plus 1920×947): Normal before, during and after; every land and
   every noncreature on the same line at the same box all three times; the noncreatures on the
   attackers' line, the last ending at the line's right end; no noncreature, attacker, land or
   opponent card covers another kind (tapped leans included);
2. the defending side (opponent blocks with both its creatures; 3 attackers at two screens, and 12
   attackers with the two rightmost blocked): lands and noncreatures unmoved, Normal, blockers
   facing their attackers (3 attackers), nothing covering anything;
3. a crowded front line (8, 11, 14, 18 attackers beside 6 noncreatures): nothing of one kind
   covers the other, and at an unchanged size no land moves.

All three fail on main (`1920x1080, 1 other land 0: expected { x: 676.43 } to deeply equal
{ x: 571.78 }`; defender `x: 872.04` vs `571.78`; crowded `x: 1165.45` vs `571.78`). Bite checks:
attackers always centred on the whole line fails test 3 (`other 0 / creature 5`); the front line's
rect running to the rail fails test 2's 12-attacker case (`other 0 / creature 0`). A temporary probe
showed each branch reached (before the 12-attacker case was added): centred as today 9 times,
centred in the stretch 3, `planShared` 3.

**Browser and checks** (RUN, 2026-12-07, stack C rebuilt from this branch): `battlefield.spec.ts`
6/6 (including "the drawn battlefield is exactly layout()'s, and keeps Amendment 4 and spec
0040", the 0087 fans and the 0094 reading box); `match-big-combat`, `match-lands-stay-put`,
`match-board-motion` 3/3. Frontend tsc (app and e2e), eslint, prettier, vitest 186 files / 2424
tests; every script step of CI's checks job (check-questions-asked excepted). Not run: the other
game specs the touch map selects for `layout.ts` (85 in all) and the Phase 11 measures; CI and
`ci/preflight.mjs` run them before a push. The owner has not seen it yet (TEST-006).

**Not covered by the owner's decision (reported, not changed):** a side that keeps a creature at
home while the rest attack. Before combat its lands are on two lines; in combat the front line, the
creatures' line and the lands need three lines, so the lands drop to one line and move (on the
recipe board with one creature staying home, 24 of 29 lands and noncreatures move, up to 1,146 px,
the same on main and on this build). That is spec 0040/§7b's "a crowded kind takes a spare line",
not the noncreature squeeze; it needs its own owner decision. **Trigger:** the owner sees it in a
game or asks for it.

**Note 2026-12-07 (spec 0164, owner by prompt, "B for both sides"):** the case above is now built.
The creatures that stay home stand at the right end of the front line, `SHARE_GAP` left of the
noncreatures this spec keeps there, and the lands keep the lines they have out of combat, on the
attacking and the defending side (`docs/features/0164-stay-home-creatures-step-aside.md`;
`layout.ts` `planSide`, `planRegionSide`, `planFrontShared`, which this spec's front line now uses
with the same results).
