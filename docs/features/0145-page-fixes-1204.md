# 0145 — Page fixes 2026-12-04: Hall tips and lines, Deck Depot words and steps, Account season, Admin accounts

**Status:** **Approved by the owner 2026-12-04 (by prompt, "Yes, all as shown"; item 7 "A: place in a
ring")**: canvas `local/canvases/fixes-1204.html` (items 1-11, before/after on the real pages from
stack B; build script `scratchpad b12-canvas.cjs`). Bound by spec 0132's **Phase 11 limits** (no
new request; no extra avatars on the Hall; no PixiJS check in Admin). Item 12 of the same canvas is
spec 0146.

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
      and tokens included.
7. **Account → Your season (Option A):** the place in a ring (gold 1st, silver 2nd, bronze 3rd,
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
