# 0164 — Creatures that stay home step aside: lands never move in combat, on either side

**Status:** **Approved by the owner 2026-12-07 (by prompt)**, "B for both sides", on the canvas
`local/canvases/lands-stay-home.html` (screenshots and rects in `local/stayhome-shots/`). Not part
of a phase.
**Built:** 2026-12-07, on branch `p0164-stay-home` (from main cb262acc, 1.89.0); not pushed, not
released. *(2026-12-07, a documentation check: released in 1.89.1; tag v1.89.1, 14ba8813.)*
**Follows:** spec 0163 (`0163-lands-never-move-in-combat.md`; its "Not covered" note is this case),
spec 0150 (`0150-battlefield-placement-regions.md`, "lands never move"), and the layout contract
§7b (combat's front lines) and §7f (the noncreature region).
**Rejected:** option A (attackers attack where they stand; the canvas's recommendation for the
attacking side) and option C (the side at Compact 75% for the combat, as 0163's rejected option A).

## What the player sees

You have 26 lands on two lines, four creatures, and Sylvan Library, Mind Stone and Blood Moon at the
right end of your creatures' line. Goblin Guide, Hill Giant and Gray Ogre attack; Llanowar Elves
stays home. Before this spec the Elves were pushed onto a line of their own, the lands dropped to
one line, and 24 of your 29 lands and other cards moved (Stomping Ground about 1,150 px), then moved
back after combat. Now the attackers step forward as before, the Elves slide along the same line to
its right end, a gap's width left of Sylvan Library, and no land or other card moves before, during
or after the combat. The same when you defend: Goblin Guide steps across to face the creature it
blocks; Hill Giant, Gray Ogre and the Elves slide to the right end; no land moves.

## The case

A side **in combat at Normal size** whose **lands take two lines** out of combat and some of whose
creatures **stay home** (attacking side: not attacking; defending side: not blocking). The band holds
three lines at Normal; the front line, a line for the stay-home creatures and two land lines need
four, so the lands dropped to one line.

## Rules (owner 2026-12-07, "B for both sides")

- The side **keeps Normal size** (no Compact switch for this).
- **No land moves**: both land lines stay exactly as before combat, during it and after it, on the
  attacking and on the defending side.
- The creatures that stay home stand at the **right end of the front line**, `SHARE_GAP` left of the
  noncreatures spec 0163 keeps there (at the line's right end when there are none). They are on
  their own line id (`creature-2`), so the board glides them sideways along their line.
- **Attackers step forward as today**; a defender's blockers face their attackers within the front
  line's stretch left of the stay-home creatures.
- When the line is crowded, every group (attackers or blockers, stay-home creatures, noncreatures)
  squeezes alike, as 0163's shared line does. Nothing overlaps: creatures, noncreatures, lands, the
  other side.

## As built (2026-12-07) -- what was built, not a change to the spec

**Code.** `frontend/src/battlefield/layout.ts`:

- `planSide`: a side with a front line, stay-home creatures and lands first works out the lands'
  lines **out of combat** -- the same side with every creature on the creatures' lines (front-line
  cards as they are now, tapped included: the board after the combat) -- and holds the land row at
  that many lines during the combat. The stay-home creatures get a line of their own only from the
  lines left; with none left they stand at the front line's right end (`besideFront`).
- `planRegionSide` (a side with noncreatures): with no middle line, the stay-home creatures
  (`homeBeside`) and 0163's overflow share the front line, from the left: front, stay-home creatures,
  noncreatures.
- `planFrontShared` (new): one front line shared with groups at its right end. Each group's natural
  width, `SHARE_GAP` between each two, the last ending at the line's right end; the front centred on
  the whole line while it clears them by `SHARE_GAP`, else centred in its stretch; crowded, every
  group squeezes by one share (planShared's rule for two, for any number). 0163's branch now uses it
  too, with the same results (its three tests unchanged and passing).

**Decided while building (not in the owner's words):** when to step aside. The rule is "the lands
keep the lines they have out of combat": a stay-home creature line is taken only when that costs the
lands no line. So a side whose lands are on one line out of combat (because its creatures need two
lines) keeps today's layout in combat -- the stay-home creatures on their own line, no land moving.
The out-of-combat board is taken as the board after the combat (attackers tapped), which differs from
the board before it only in the attackers' tapping; a blocked attacker's blocker room is counted as
it is drawn.

**Measured** (RUN, 2026-12-07, `/dev/board` with the injected canvas board -- 26 lands each named
differently, every third tapped; Goblin Guide, Hill Giant, Gray Ogre, Llanowar Elves; Sylvan Library,
Mind Stone, Blood Moon; opponent Serra Angel, White Knight and 4 lands; 1920×1080, Chromium, local
Vite from this branch, sign-in answered by the script):

| | lands and noncreatures moved when combat starts | Stomping Ground | size | moved after |
|---|---|---|---|---|
| main (cb262acc), attacking (3 attack, Elves home) | 24 of 29 | +1,137 px x, +145 px y | Normal | 0 |
| this build, attacking | **0 of 29** | 0 | Normal | 0 |
| main, defending (Goblin Guide blocks, 3 home) | 24 of 29 | +1,137 px x, +145 px y | Normal | 0 |
| this build, defending | **0 of 29** | 0 | Normal | 0 |

On this build the Elves glide 439 px right along their line and end at x 1,283, 50.6 px
(`SHARE_GAP`) left of Sylvan Library (1,334); the attackers move 209-232 px right as they step
forward (as on main). Defending, Goblin Guide stands facing Serra Angel; Hill Giant, Gray Ogre and
the Elves glide 439 px right. Screenshots (owner's `local/notes/p0164/`):
`p0164-{attack,defend}-{1-before-combat,2-during-combat,3-after-combat}{,-full}.png`, and main's as
`p0164-main-*`; Stomping Ground outlined in yellow, its place before combat dashed red.

**Tests.** `layout.test.ts` "creatures that stay home step aside (spec 0164)", three tests:
1. the attacking side at 1920×1080, 2560×1440 and 1920×947, with 0, 1, 3 and 6 noncreatures and 1 or
   2 creatures staying home (24 cases): Normal before, during and after; every land and noncreature on
   the same line at the same box all three times; the stay-home creatures on the front line, on
   `creature-2`, right of every attacker, ending `SHARE_GAP` left of the front line's noncreatures (or
   at the line's right end); nothing of one kind covers another (tapped leans included), the
   opponent's side too;
2. the defending side (one of four creatures blocks; 2 attackers at three screens, 12 attackers with
   the rightmost blocked; with and without noncreatures): lands and noncreatures unmoved, Normal, the
   blocker facing its attacker (2 attackers), the three others at the front line's right end, nothing
   covering anything;
3. a crowded front line (8, 11, 14, 18 attackers beside 2 stay-home creatures and 6 noncreatures):
   nothing of one kind covers another; at an unchanged size no land moves.

All three fail on main (`1920x1080, 0 other, 1 home land 0: expected 'viewer:land-1' to be
'viewer:land-2'`; defender `expected 'opponent:land-1' to be 'opponent:land-2'`; crowded
`x: 1268.25` vs `571.78`). Bite checks, each failing a test: the front line's rect running to the
rail (test 2's 12-attacker cases: `other 0 / creature 0`, `creature 0 / other 0`); attackers always
centred on the whole line (tests 1 and 3); no `SHARE_GAP` between the groups (tests 1 and 2, off by
50.6 px); lands not held at their out-of-combat lines (all three). A temporary probe showed every
branch of `planFrontShared` reached by these tests: one and two groups, centred on the whole line,
centred in the stretch, and crowded.

**Browser and checks** (RUN, 2026-12-07, stack C rebuilt from this branch): `battlefield.spec.ts`
5/5 (including "the drawn battlefield is exactly layout()'s, and keeps Amendment 4 and spec 0040",
the 0087 fans and the 0094 reading box); `match-big-combat`, `match-lands-stay-put`,
`match-board-motion` 3/3 (plus the warm-up). Frontend tsc (app and e2e), eslint, prettier, vitest
186 files / 2427 tests; every script step of CI's checks job (check-questions-asked excepted). Not
run: the other game specs the touch map selects for `layout.ts` and the Phase 11 measures; CI and
`ci/preflight.mjs` run them before a push. The owner has not seen it yet (TEST-006).

**Not covered by the owner's decision (reported, not changed):** a side whose stay-home creatures
need more than the front line's right end (many creatures staying home on a crowded front line)
squeezes them there with everything else; past half a card the side goes Compact as any side does,
and its lands then move (spec 0150's size rule, unchanged). **Trigger:** the owner sees it in a game
or asks for it.
