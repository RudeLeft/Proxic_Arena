# 0257 — No "+N more": name what is folded away

**Status:** **Approved by the owner 2026-12-21 (Decision 124, by prompt on Canvas 56).** Built, released in 1.117.0 (2026-12-21).

The drawing is the target: `local/notes/phase-12/canvases/canvas-56-n-more/` (index.html, section-1..7.png, ANSWERS.md).

## What changes

1. **Plate marks** (`PlateRows.tsx`): "+3 more · See all" becomes "See all" with the folded marks named under it, wrapping.
   *(2026-12-21, a documentation check: as built, the names stop at two lines, cut with "…", so a plate with very many marks
   never grows past its room; the list "See all" opens names every one. Commit 26886ca8, `.gs-mark-more span` in `game.css`.)*
2. **A card's folded marks** (`CardBadges.tsx`): the "+3" circle becomes a "…" mark; its note is "Also on this card" and names each.
3. **The other-abilities mark** (`marks.tsx`): its note title is "Other abilities"; the list under it is unchanged.
4. **The pile fan's last place** (`FanCards.tsx`, `pileFan.ts`): an "Open pile" card; its note is "Also playable" and names each card
   behind it. A click still opens the pile.
5. **Notices** (`NoticeStack`): past the three shown, one small line "Waiting: ..." names the others, joined by " · ".
6. **Voice Chat box** (`voice.ts`, `LobbyVoice.tsx`): "+8 more in voice" becomes "See all 11", the whole count; a click opens the list
   as now.
7. **Unchanged:** the long stack's "8 more" arrows (spec 0245), "Choose N more" instructions, the administrators' report email.

Hidden information stays hidden: a face-down or hidden card is named as the player may know it, never by its name.

## Proof

A test for each of 1-6 that fails on 1.116.0's code, checking the words a player sees; the screen catalog's entries show each.
