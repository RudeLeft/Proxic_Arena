# 0192 — Their colour is dark red; "something you lose" is dark violet

**Status:** **Approved by the owner 2026-12-11 (by prompt)**, Phase 12 Decision 64 (Canvas 21 and
Canvas 21 v2: "I like option A. lets darken the purple a little more"). **Released in 1.99.0.**
**Follows:** spec 0171 (Standard 2, Decisions 25-26: one colour, one meaning), spec 0181 (theirs on the
stack), spec 0178 (sigil rims), spec 0189 (the ring while they choose, the lit source).
**Canvas:** `local/notes/phase-12/canvases/canvas-21-v2-their-colour.html`.
*(2026-12-21, a documentation check: `loseInk` is gone: spec 0254 item 9 (Decision 121) gave the act button a dark coin holding the owner's pictures, so no figure sits on a `lose` fill. The plaque named above was removed by spec 0256; `theirsText` now colours the Next label under the act button and the stack strip.)*

## What changes

Two meanings in `frontend/src/battlefield/colours.ts` change colour. Everything that names them
follows, with no other code change.

| Name | Was | Now | Used for |
|---|---|---|---|
| `theirs` | `#ff4fb3` magenta | `#a81c1c` dark red (the canvas) | Their stack card's edge, their beams and aim, the target pointer above what their stack item aims at (spec 0190), the ring while they choose, their source lit on the table, spectators by spec 0181's rule |
| `theirsText` | (new) | `#f47870` lighter red | Every word in their colour: the plaque ("Next: RudeLeft's trigger"), the stack strip's "→ ..." line |
| `theirsCore` | `#ffe3f3` | `#ffd9d4` | The light core flowing along their beam |
| `theirsRing` | `#ff9fd4` | `#e8605a` (the canvas's word red) | The ring at their beam's end |
| `lose` | `#b8283c` crimson | `#6a2aa8` dark violet (Canvas 21 v2's A `#8a3fd1`, darkened) | A card picked to discard or sacrifice, the Discard act button's edge and coin, an empty library, the can't / must sigil rims |
| `loseText` | `#e0566c` | `#b48ae6` | Words and pay signs in the lose colour |
| `loseInk` | (new) | `#ffffff` | A figure on a `lose` fill (the Discard coin's arrow) |

- **Words in their colour.** Before, the names in the plaque and strips used `theirs` itself. Dark
  red words are too dark to read on a dark window (2.4:1), so they now use `theirsText`. The canvas's
  word red, `#e8605a`, reads at 5.3:1 on the window. The stack strip's aim band is see-through, though:
  the window at 88% over the card. On a white card the canvas red fell to 3.7:1, so `theirsText` is a
  little lighter, `#f47870`: 6.5:1 on the window and 4.6:1 at worst on the band.
- **The Discard act button.** Its fill was a dark red gradient (`red12` to `rose7`). With violet edges
  that would read as theirs, so it is now a dark violet gradient (`violet12` to `mauve7`). An empty
  library's fill likewise changes to `violet12` to `mauve3`.
- **Sigil rims.** The can't / must group's rim name is now `violet` (it was `crimson`). The class is
  `.bf-rim-violet`. The rim reads `lose`, as before.
- Unchanged: gold, orange, blue, green, ice, and the life shield's own red picture.

## Contrast (WCAG 2 ratio)

| Words / figure | On | Ratio | Needed |
|---|---|---|---|
| `theirsText` `#f47870` | `window` `#121a17` | 6.55:1 | 4.5:1 |
| `theirsText` | the aim band (window 88%) over white | 4.61:1 | 4.5:1 |
| `loseText` `#b48ae6` | `window` | 6.51:1 | 4.8:1 (the old comment's rule) |
| `loseText` | the Discard choice's `lose` 22% / 34% over the window | at least 4.5:1 | 4.5:1 |
| `loseText` | the Discard button's fill, `violet12` / `mauve7` | 6.00:1 / 6.72:1 | 4.5:1 |
| `loseInk` `#ffffff` | `lose` `#6a2aa8` (the coin) | 8.37:1 | 4.5:1 |

## Player words

No player text named "magenta" or "crimson": the grep of `matchText`, `closeUpLines`, the sigil key
and the help found the words only in code comments, test titles and the rim's code name. All of those
changed. `check-words` passes.

## Checks

- `look.test.ts` F-0171-B checks the new values. F-0192 checks: `theirsText` and `loseText` on the
  window and on the aim band; `.bf-said-theirs` uses `theirsText` and no word uses `theirs` itself;
  the Discard button's words on both ends of its fill and its coin's figure; theirs, lose and attack
  far apart.
- Mutation checks, each caught: `loseText` darkened to `#7a5aa6` (3 tests fail); `.bf-said-theirs`
  back to `var(--c-theirs)` (1 fails).
- Updated: `fixes0074`, `fixes0100` (the beam and strike stroke), `fixes0178`, `fixes0186` (rim
  name), and e2e `match-choosing` (the waiting ring `rgb(168, 28, 28)`), `match-stack-read` (their
  edge), `match-states` (the rim class).
- e2e on stack B, all passing: `match-choosing` (the waiting ring is `rgb(168, 28, 28)` in the real
  page), `match-stack-read` (their edge, and spec 0190's pointer, in dark red), `match-states` (the
  violet rim).
- Shots in `local/notes/phase-12/shots/0192/` at 1920 x 1080: `1-their-trigger-on-stack.png`,
  `2-plaque-words-2x.png`, `2b-stack-aim-words-2x.png`, `3-ring-while-they-choose.png` (with a 3x
  crop), `4-sacrifice-pick.png` (with a 3x crop of the violet sign), `5a-discard-idle.png`,
  `5b-discard-picked.png`, `5c-discard-button.png`.
