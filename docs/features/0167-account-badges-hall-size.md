# 0167 — Account's badges at the Hall's size, so the page always fits

**Status:** **Approved by the owner 2026-12-07 (by prompt)**, "B: Hall-size badges", on the canvas
`local/canvases/account-badges-fit.html` (the real Account page of the test administrator, 25
badges, with options A to D drawn on it; B recommended). Not part of a phase.
**Built:** 2026-12-07, on branch `p0167-account-badges` (from main aac829ea); not pushed, not
released. *(2026-12-07, a documentation check: released in 1.90.0; tag v1.90.0, 231d8033.)*
**Follows:** spec 0138 (`0138-account-redesign.md`: Account fits 1920x1080, F-0138-B), spec 0145
(`0145-page-fixes-1204.md` item 7: the badges on Account as the Hall's mini medallions) and spec 0141
(every badge shown, never "+N").

## What the player sees

Pat has 25 badges. On Account at 1920x1080 they took two lines of big medallions (30 px, 17 a line)
and the page scrolled 12 px; a player with all 48 would have needed three lines and scrolled 48 px.
Now the badges in Your Season are exactly the medallions Pat sees beside names on the Hall of
Champions leaderboard: 22 px, slightly overlapping, 36 to a line. 25 badges are one line, all 48 are
two, and the whole page fits the screen. Every badge is still there; hovering one (or reaching it with
the keyboard) still names it and its tier.

## Owner decision (2026-12-07, by prompt)

"B: Hall-size badges": on Account, the badges use the Hall's small size, every badge still shown (no
"+N", specs 0141 and 0145). Only the Your Season panel changes.

**Decided here (not by the owner).**

- **The Hall's own CSS, not a copy.** Account's override of the size (30 px, 6 px apart, 16 px
  symbol) is removed, so `.pa-hp-badges` / `.pa-hp-chip` (22 px, `margin-left: -5px` with the line's
  `padding-left: 5px`, `row-gap: 3px`, 11 px symbol) apply as on the Hall; a later change to the
  Hall's chips changes both.
- **Tips still open to the right** from the medallion's left edge on Account (spec 0145's rule, so
  the first one never runs off the panel). A medallion at the far right of a line opens its tip over
  the right column's panel; it is drawn on top and read whole (F-0167-A checks it).

## Scope

In: `frontend/src/shell/app.css`, the `.pa-season-badges` rules. Out: the Hall (unchanged), every
other panel, the server.

## Acceptance tests

- **F-0167-A** (browser, `e2e/account.spec.ts`, "N badges still fit 1920x1080 at the Hall's size",
  for 25 and 48 badges, as the player and as the administrator): the Hall's answer is changed in the
  test so the viewer is on the leaderboard holding the first N of the 48 badges, and the Discord
  panel is shown (Discord set up, not linked; `/api/voice/link` answered in the test, since spec
  0156's panel is in the same column). Every badge is drawn with its own accessible name ("Belt
  Holder, Legendary"), each 22 x 22, 17 px apart, on one line for 25 and two for 48; the page's
  height and width are within 1920x1080; hovering the first line's last badge and the very last badge
  shows its name, all of it on screen, with nothing drawn over its middle or corners.
- F-0138-B and F-0138-C (same file) still pass.

## As built (2026-12-07, branch p0167-account-badges)

"RUN" = run here on this tree; "SOURCE" = read from the code (EVID-001). Screenshots in the owner's
git-ignored `local/notes/p0167/` (25 and 48 badges, player and administrator, each also with a tip
shown).

**Where (SOURCE).** `frontend/src/shell/app.css`, after `.pa-season-badges`: the size rules for
`.pa-season-badges .pa-hp-badges`, `.pa-hp-chip` and its `svg` are gone; the tip's `left: 0` stays.
`.pa-season-badges` keeps its 30 px `min-height`, so one line of badges or "No badges yet" keeps the
panel's height (F-0138-C).

**Numbers (RUN, stack B, Edge, 1920x1080, the Discord panel shown).** Left column's bottom, page
height:

| Badges | Before (30 px) | After (22 px) |
| --- | --- | --- |
| 25 | 1,075.9 px, page 1,092 (scrolls 12) | 1,039.9 px, page 1,080 |
| 48 | 1,111.9 px, page 1,128 (scrolls 48) | 1,056.9 px, page 1,080 |

The right column ends at 1,021.5 px either way. The canvas's 25-badge "after" (1,032) was a drawing
on the page; the built page keeps the line's 30 px minimum height, hence 1,040.

**Bite (TEST-004, RUN).** The test run with the old rules put back on the page (a style tag, in a
scratch copy of the spec, removed): all four F-0167-A tests fail (22 px expected, 30 drawn), and the
measured pages are 1,092 and 1,128 px tall, past the window.

**Browser specs (RUN, stack B, Edge, rebuilt from this branch, no retries).** `account`,
`page-frame`, `pages0140`, `belt-records`, `kept-data`, `auth`: 39 passed.

### Not done, or open

- Firefox and WebKit not run (CI's other-engines job runs neither Account spec).
- As 0138 says, the page still scrolls when a linked computer adds a row to the right column or the
  password's "still missing" list shows; the badges no longer can.

## As built: CI's Linux fonts (2026-12-07, branch acct-fit-linux, from main 7ee8cf44)

**What failed (RUN, CI run 47897323476, "Browser tests (other 2/2)").** All four F-0167-A tests:
page 1,096 px tall with 25 badges and 1,113 with 48, the window 1,080. CI's Linux has no Segoe UI, so
the reading face falls back to DejaVu Sans, about 14% wider; two lines of words in the left column
wrapped one line more than on Windows. Measured here (RUN, stack B, Edge, 1920x1080) with DejaVu Sans
(copied from the stack's own runtime image) put in for "Segoe UI" in the test browser, which gives
CI's 1,096 and 1,113 px exactly:

| Words | Width they had | Segoe UI, one line | DejaVu Sans, one line | Lines (Segoe / DejaVu) |
| --- | --- | --- | --- | --- |
| Discord, not linked ("Link your Discord and ...") | 496 px, beside LINK DISCORD | 941 px | 1,075 px | 2 / 3 |
| Sounds ("A soft chime when ...") | 548 px, beside the switch | 545 px | 621 px | 1 / 2 |

Each extra line is 20.3 px: the Discord panel 114.7 -> 135 px and Sounds 117.6 -> 137.9 px, the left
column's bottom 1,056.9 -> 1,097.5 px with 48 badges. Nothing in the right column wraps differently.

**The fix (SOURCE).** The words get the panel's whole width (646 px), so neither wraps more with
DejaVu than with Segoe UI:

- `AccountDiscord.tsx`: when not linked, **Link Discord** (small, Discord's blue) is in the panel's
  top, at the right, as Link a computer and Open Hall of Champions are on the same page; the words are
  under it at full width. Linked is unchanged (Unlink beside the name).
- `AccountPage.tsx` `SoundsSection` and `app.css` `.pa-sound-line`: the switch ("On"/"Off" beside it,
  spec 0138) is on the "Chime for invitations" line, the words under both at full width; the switch's
  24 px does not add to its line's height.
- `app.css`: the panel top with a button is 9 px taller than without, so the Account columns' panels
  are 12 px apart (were 14) and the page's foot is 12 px (was 16).

**Numbers (RUN, stack B, Edge, 1920x1080, Discord panel shown).** Left column's bottom; the page's
height is that plus the 12 px foot, at least the window:

| Badges | Segoe UI before | DejaVu before | Segoe UI after | DejaVu after |
| --- | --- | --- | --- | --- |
| 0 or 25 | 1,039.9 (page 1,080) | 1,080.5 (page 1,096) | 1,042.8 (page 1,080) | 1,042.8 (page 1,080) |
| 48 | 1,056.9 (page 1,080) | 1,097.5 (page 1,113) | 1,059.8 (page 1,080) | 1,059.8 (page 1,080) |

Both fonts now give the same heights, 8 px to spare with 48 badges (it was 7 on Windows). The right
column ends at 1,015.5 px (was 1,021.5). The tightest line left is Sounds with DejaVu: 621 of 646 px.

**Tests (RUN).** `account`, `page-frame`, `pages0140` on stack B rebuilt from this branch: 18 passed
(F-0167-A and F-0138-B unchanged, as strict as before). The same `account` spec with DejaVu Sans put in
for Segoe UI (a scratch copy, removed): 8 passed, every page 1,080 x 1,905. Screenshots (48 badges, the
administrator, both fonts, and CI's failing one) in the owner's git-ignored `local/notes/acct-fit/`.
