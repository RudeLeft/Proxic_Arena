# 0145 — Page fixes 2026-12-04: Hall tips and lines, Deck Depot words and steps, Account season, Admin accounts

**Status:** **Approved by the owner 2026-12-04 (by prompt, "Yes, all as shown"; item 7 "A: place in a
ring")**: canvas `local/canvases/fixes-1204.html` (items 1-11, before/after on the real pages from
stack B; build script `scratchpad b12-canvas.cjs`). Bound by spec 0132's **Phase 11 limits** (no
new request; no extra avatars on the Hall; no PixiJS check in Admin). Item 12 of the same canvas is
spec 0146. *(2026-12-22, a documentation check: released in 1.83.0.)*

## The eleven changes (canvas section numbers)

1. **Hall, badge wall:** remove each tier's one line (`TIER_LINES`, "The rarest feats: …") and the
   wall's bottom note ("Earned badges first, then badges you're close to, then the rest. Hover a
   face …"). Each tier keeps its name and count.
2. **Deck Depot:** card size **Large** by default (`savedSize()` falls back to "large"); a saved pick
   on that computer still wins.
3. **Deck Depot, a deck's header:** remove the words "Three colors · Open Format" / "Black and red ·
   Open Format"; the mana symbols stay.
4. **Deck Depot, My decks rows:** remove "· shared with one player"; the card count stays.
5. **Deck Depot, Shared with me rows:** "from RudeLeft · 60 cards" becomes "60 cards · shared by
   RudeLeft" (count first, like My decks).
6. **Deck Depot, the Deck Builder box:** two numbered, full-width buttons one under the other:
   **1 Get the newest Deck Builder ↗**, **2 How to upload decks ▾** (was "How", beside it). Opened,
   it shows three numbered steps and a **Link a computer** button:
   1. **Install the Deck Builder** on your computer with button 1.
   2. **Link your computer, once.** On your Account page press *Link a computer*, then type the code
      it shows into the Deck Builder's *Proxic Arena Export* window.
   3. **Send a deck.** In the Deck Builder press *Proxic Arena*. The deck lands here, card pictures
      and tokens included. *(2026-12-06, a documentation check: the Deck Builder has no button named "Proxic Arena"; its toolbar button reads "Proxic Arena Export" (Deck Builder `mtgdb/ui/app.py`, since 2026-10-27), and it opens the same "Proxic Arena Export" window as step 2. The Deck Depot's step (`DecksPage.tsx` `HowToUpload`) said "press Proxic Arena" until the owner's fix below.)* *(2026-12-06, owner, by prompt, a maintenance fix: "press *Proxic Arena Export*", the Deck Builder's button as it reads; the empty library's "the Deck Builder's Proxic Arena Export button" too.)*
7. **Account → Your season (Option A):** *(2026-12-06, a documentation check: the panel's title reads "Your Season" since spec 0151, 5fa363e6, `AccountPage.tsx` `SeasonPanel`.)* the place in a ring (gold 1st, silver 2nd, bronze 3rd,
   plain after), "3rd of 6", "23 points behind 2nd" / "Top of the leaderboard", the rating beside
   it ("Everyone starts at 1,000"), and the player's badges as the Hall's mini medallions (hover
   names them) under both. Before the fifth game: "Playing **your** way in · 2 of 5" (was "their"),
   and the line is no longer clipped (the 32 px box with `overflow: hidden` cut the tails of y and
   g). Counts from the Hall data the panel already reads (no new request).
8. **Hall leaderboard badge tips (bug):** clicking a badge left its tip shown (`:focus`) while other
   badges' tips also showed on hover, overlapping. Only the badge under the mouse shows its tip; a
   badge reached by keyboard (`:focus-visible`) still shows its own.
9. **Admin → Accounts:** Sessions and **Computers** in separate columns (a grey 0 when none); the
   "1 computer" words leave the Sessions cell. Column widths keep CI Linux's spare width rule
   (numbers in Barlow 700).
10. **Admin → Accounts, Manage menu:** no "…" on any item; grouped under **Profile** (Change display
    name, Add/Change email address), **Sign-in** (Send password reset — "EMAIL" hint, Linked
    computers — count on the right, Sign out everywhere) and **Role** (Make admin / Make player,
    **Disable account** in red; Enable for a disabled one), each with a small line icon; the
    actions and their confirmations are unchanged.
11. **Admin, health at the top right:** three chips — **Healthy** with a green dot (amber/red with
    the same words as today when not), **Version 1.82.1**, **Up 1 hour**.

## Checks

Unit tests for each wording and default; the e2e specs that touch the Hall, Deck Depot, Account and
Admin pass on stack B; screenshots of each item on the real app before handover.

## As built (2026-12-04)

Built as scoped, one change per item:

1. `HallPage.tsx`: the tier line and the wall's bottom note are gone (`TIER_LINES` removed from
   `hallBadges.ts`, and their CSS).
2. `DecksPage.tsx` `savedSize()`: Large when nothing (or something unknown) is saved, or storage
   cannot be read; a saved Small or Medium wins.
3. The open deck's header keeps only `ColorPips` (its words stay the symbols' screen-reader label).
4. and 5. `rowLine`: "60 cards" for yours; "60 cards · shared by RudeLeft" for one shared with you.
6. `AddLine`: the sentence, then an ordered list of two full-width buttons with brass number
   discs, **1 Get the newest Deck Builder ↗** and **2 How to upload decks ▾/▴**; opened, the three
   steps (`HowToUpload`) and **Link a computer**. The empty library keeps its own explanation.
7. `AccountPage.tsx` `SeasonStanding` (Option A): ring (gold, silver, bronze, plain), "3rd of 6",
   "23 points behind 2nd" (one to ten in words) or "Top of the leaderboard", the rating with
   "Everyone starts at 1,000", and "Badges · N" with the Hall's mini medallions. `seasonFacts` adds
   `of` (the board's ranked rows), `behind` (to the lowest place above) and `held`, all from the
   Hall answer the panel already reads (no new request). The medallions moved to `hallChips.tsx`,
   shared by the Hall and Account; Account draws `HallSymbols` once for them. Before the fifth game
   the tiles are as before but say "your", and that line has its own height (no clipping).
   `ordinalNumber` in `words.ts` gives "1st", "2nd", "23rd".
8. The chip tip shows on `:hover` and `:focus-visible` (never plain `:focus`), and while the mouse
   is over a badge row only the badge under it shows its tip.
9. Admin Accounts: a **Computers** column after Sessions (grid
   `2.4fr 110 130 1.4fr 100 110 140`), the count in Barlow 700, grey when 0.
10. The Manage menu: **Profile**, **Sign-in** and **Role** groups (`role="group"`, a small title,
   a line between), a line icon per item, no "…", the "EMAIL" hint and the computers count on the
   right, **Disable account** in red, **Enable** for a disabled account. The accessible names,
   actions and confirmations are unchanged.
11. The health: three chips, the state (green dot "HEALTHY"; amber while the rules engine is "Not
   checked"; red for any other problem, in the same words as before), "Version 1.82.1" and "Up 1
   hour".

Judgement calls: before the fifth game Account keeps the canvas's two tiles (the place line and a
badge count), as the approved picture shows, rather than medallions; a ranked player with no badges
reads "No badges yet: win a game for your first." (the Hall's own words); on Account a medallion's
tip opens to the right of it, so the first one never runs off the panel.

Checks (2026-12-04): the gates (worker both orders, server ktlint/detekt/tests, tsc, eslint,
prettier, vite build, doc refs, deltas, traces, test switch) all passed; vitest 2,287 of 2,287 in
a full run (in the gates run one unrelated test, `pauseScreen.test.tsx` "the plate says Dropped for a minute, then Away · N min", timed out
once under load and passed 3 of 3 alone: recorded in ROADMAP's flake list). `check-wording.py
--source` 0 hits, `--self-test` passed. Stack B rebuilt from this change; e2e `lobby`, `decks`,
`sharing`, `admin`, `account`, `pages0140`, `belt-records`, `device-link`, `kept-data`: 50 passed,
6 skipped for want of a deck package in the worktree, then those three files again with the
packages copied in: 26 of 26. Unit tests: `pages0145.test.ts` (Large default,
saved pick, storage blocked; row lines; ordinals; the points behind; the tip rules read from the
stylesheet) and new cases in `account0138.test.tsx` (rings, "3rd of 6", words, medallions, one
Hall read), `admin0139.test.tsx` (Computers column, grey 0, menu groups, icons, no "…", Enable,
amber and red health), `hall0141.test.tsx` and `depot0137.test.tsx`; changed wording updated in
`wording0114pages.test.tsx` and e2e `decks.spec.ts` (Large default; Small survives a reload),
`sharing.spec.ts` and `admin.spec.ts`. Mutation: ten of the changes reverted one at a time, each
failed at least one test. Screenshots of every item on stack B are in `local/notes/p0145/`
(Account's "3rd of 6" and "Playing your way in" shapes drawn by changing the Hall answer in the
browser, since stack B has two ranked players).

**After CI (2026-12-04):** CI's fresh database caught the Account panel changing height: drawn
empty at a ranked player's size, it shrank for a player still playing their way in, and the page
below moved (F-0138-C). A player before the fifth game now gets the same two rows: the ring shows
"2/5", "2 of 5 games · Playing your way in", Rating "—" ("Shown after five games"), and the badges
as medallions. Proven on stack B with `account.spec.ts` signed in as a player with no ranked
games (4 of 4) and as a ranked one (4 of 4).
