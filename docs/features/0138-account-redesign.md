# 0138 — Account in two columns: you on the left, keeping your account safe on the right

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas
`local/canvases/redesign-1203-4-account.html`. Built on spec 0132's style, and bound by its
**Phase 11 limits** section. It includes review #10. *(2026-12-22, a documentation check: released in 1.81.0.)*

**Owner decisions** (2026-12-03, by prompt):

1. The brief, verbatim: "I like account overall but we should make sure it matches the style of the
   other pages … the MTG font needs to get involved in this page just like the others."
2. **"Your season"** is kept (question G).
3. **"Yes, as shown"** for the layout.

## What the player sees

Pat opens Account and sees everything without scrolling at 1920×1080.

**Left column:**
- **Profile**: his avatar large, "Pat" in the card-title font, a Player tag, "username: Pat (doesn't change)",
  Change avatar, and the display name box with the hint "Up to 12 letters. Shown in the lobby, at
  the table and in chat."
- **Your season**: place, rating and badges, with "Open the Hall →".
- **Sounds**.

**Right column:** Email, Password (the two new-password boxes side by side, and the "!" warning),
Deck Builder computers, and Sign out everywhere (red).

## Scope

In:
1. Title row: "Account", with "Signed in as Pat · Player".
2. Two columns as above. Every section keeps exactly today's behaviour; only its place and look change.
3. The display-name hint changes to "Up to 12 letters…", replacing "Needed, up to 12 characters"
   with a green tick.
4. Your season: place (or "Playing their way in · 3 of 5"), rating and badge count, from `/api/hall`.

Out: nothing about sign-in, sessions or linking changes.

## Phase 11 limits (from 0132), and what this spec adds

- **Avatars (P11-E2):**
  - one avatar fetched on arrival, as today;
  - the picker loads its pictures only when opened, on-screen first, ≤ 40 up front;
  - on-screen avatars ≤ 500 ms.
- **Your season's read:** `/api/hall` is read once, through the Hall's own kept entry (`useKept`), so
  a player who has been to the Hall this tab reads nothing new. It is not added to Account's early
  reads (`earlyPages.ts`), so it never delays Account being usable. It is drawn when it lands, in a
  space kept for it, so nothing jumps.
- Account usable time stays inside the baseline's band.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0138-A | Every section works as before: display name, avatar, email, password, link, sounds, sign out everywhere (the existing Account tests pass unchanged, except for wording) | e2e |
| F-0138-B | At 1920×1080 the page's content fits without scrolling | browser |
| F-0138-C | Your season reads `/api/hall` once, not at all after a Hall visit in the same tab, and nothing moves when it lands | network log, layout check |
| F-0138-D | Avatar measures (P11-E2) and loading compare against the baseline | `ci/measure.mjs compare` |
| F-0138-E | Screenshots beside canvas 4 | owner |

## Amendments

None.

## As built (2026-12-03, branch p0138)

Built on branch `p0138` from `af101773` (0132-0137), rebased onto `78d03e81` (main, with 0137); the full local gate set (worker both orders, server ktlint/detekt/tests, npm ci, tsc, eslint, prettier, vitest, vite build, doc refs, check-deltas, as-sent-traces, test-switch) passed after the rebase, 0 FAIL; `check-wording.py --source` 0 hits. "RUN" = run here on this tree; "SOURCE" = read from
the code; "INFERENCE" = not proven (EVID-001). Evidence pictures and numbers are in the owner's git-ignored
`local/notes/p0138/`.

### What changed, by scope item

| Item | Where |
|---|---|
| 1 Title row | `AccountPage.tsx` `AccountPage`: `.pa-page-head` with "Account" (`.pa-page-title`, now visible) and "Signed in as Pat · Player" (the display name and the role in words). *(2026-12-06, a documentation check: the "Signed in as" line was removed by spec 0140, 7dd6d673.)* |
| 2 Two columns | `.pa-account-columns` (two equal columns, one below 1,100 px). Left: `ProfilePanel`, `SeasonPanel`, `SoundsSection`; right: `AccountEmail`, `PasswordPanel`, `DeckBuilderLink`, `SignOutEverywhere`. Every panel is `.pa-panel` with the shared `.pa-panel-head` / `.pa-panel-title` / `.pa-panel-note` / `.pa-panel-actions`, buttons from the `.pa-btn` family, notices with their symbols. **Profile** (gold hero, `.pa-account-hero`): the avatar at 120 px in a brass ring (border, no filter), the display name in the card-title face (`.pa-name`, 32 px), the role as a `.pa-tag`, "username: Pat (doesn't change)", **Change avatar** (`.pa-btn-second`, opens the same picker below it; "Close" when open), the display-name box and Save. **Sounds**: the same checkbox (`role="switch"`), drawn as a slider, "On"/"Off" beside it. **Email**: "Email address" box and Save side by side (the button is named "Save email address" for screen readers). **Password**: current password, then the two new boxes side by side with their rules, the "!" warning before the button. **Deck Builder computers**: Link a computer (main, small) in the panel top, the count as its note ("none linked", "one linked"), the linked computers as rows with Remove (danger, small). **Sign out everywhere**: the words and the red button on one line. Behaviour is unchanged: the same requests, checks, messages and sign-outs (SOURCE; F-0138-A below). *(2026-12-06, a documentation check: since spec 0154, 4f3df308, Profile shows "Email: <address>" where the username line was and the Email panel's button is **Change** (named "Change email"), `AccountEmail.tsx`; the Deck Builder panel's count note was removed by spec 0140, 7dd6d673.)* |
| 3 Display-name hint | `DISPLAY_NAME_HINT` = "Up to 12 letters. Shown in the lobby, at the table and in chat." (12 from `MAX_DISPLAY_NAME`), in place of the "Needed, up to 12 characters" rule line and the help paragraph. The box keeps its green tick inside (spec 0041's `CheckedInput`); Save stays off for an empty name. |
| 4 Your season | `SeasonPanel`: `useKept(me, HALL_KEY, fetchHall, { onlyIfMissing: true })`. `kept.ts`: `HALL_KEY` (the Hall's own key, now used by `HallPage.tsx` too) and `useKept`'s new `onlyIfMissing` option: a visit reads only when nothing is kept for that person and key (`refresh` still reads). `hall.ts` `seasonFacts`: on the board, place, rating and the row's badge count (as the Hall's title row counts them); otherwise "Playing their way in · N of 5" (the place tile spans two, no rating) and the wall's badges the player holds. Three tiles whose value line keeps its 32 px while the Hall is read (`aria-busy`), so nothing moves when it lands; a failed read says "the Hall could not be read just now" in the panel's note. "Open the Hall →" is a link in the quiet small button look. Not in `earlyPages.ts` (Account's early reads are still none). *(2026-12-06, a documentation check: since spec 0140, 7dd6d673, the failed read is a body line, "The Hall could not be read just now.", and Open the Hall a small second button with no arrow; the place tile says "Playing your way in" since spec 0145, f903484f, `AccountPage.tsx` `SeasonPanel`.)* *(2026-12-06, a documentation check: since spec 0145, f903484f, a ranked player's badges are the Hall's mini medallions under the place and rating (`SeasonStanding`), not a count tile; the link reads "Open Hall of Champions" since spec 0157, 99e0cab8; the panel titles are in title case ("Your Season", "Deck Builder Computers", "Sign Out Everywhere") since spec 0151, 5fa363e6.)* |

Also: `shell/app.css` (the Account block replaces the old avatar, Sounds and Deck Builder rules; tags and
tile labels Barlow **700**, the preloaded weight), the loading measure's Account check now waits for
`#profile-head` (it waited for the avatar's own heading, now part of Profile), and the e2e wording:
`auth.spec.ts` (the "Profile" region and "Change avatar"; the role read exactly, as the title row says it
too), `admin.spec.ts` (the "Email" region; the address box read exactly, as the Save button's name has
"Email address" in it). Unit: `DeckBuilderLink.test.tsx` ("none linked"/"one linked" where "No computers
are linked." was), `wording0114pages.test.tsx` (the new hint, "Change avatar").

**Departures from canvas 4.**
- Spacing is a little tighter than the canvas (panel tops 12/10 px, bodies 12/14 px, gaps 14 px, the
  title row 16 px above the columns): the canvas's right column, drawn at our header's height, ends at
  1,152 px, and F-0138-B needs it inside 1,080. Measured: the right column ends at 1,037 px.
- Sizes on the spec 0017 scale: the name 32 px (canvas 30), the season numbers 32 px (canvas 30), buttons
  16 px as spec 0132 set them.
- The tags and the tiles' labels are Barlow 700, not 600 (no second Barlow file, as 0132 and 0137).
- The display-name box keeps spec 0041's tick inside it (not drawn on the canvas).
- "Playing their way in · 3 of 5" is drawn as the spec words it: the words in the reading face, "3 of 5"
  in Barlow; the tile spans the Place and Rating columns (no rating off the board).
- The Deck Builder words are the canvas's, without "and follows this Arena's deck rules"; the warning,
  Sounds and Sign out everywhere words are the canvas's too (shorter than before; nothing they said about
  what happens is lost except "Nothing else makes a sound").

### Acceptance tests (RUN, this tree, stack B, Edge, no retries)

- **F-0138-A**: the existing Account tests pass with only wording changed (above): `auth` (avatar fold,
  open, pick, saved, folded; sign out; sign out everywhere across two browsers; who you are), `admin`
  (the player changes their email on Account), `device-link` (a code links a computer, Remove unlinks
  it), `decks` (the Depot's Link a computer leads to the Deck Builder panel), `lobby`, `kept-data`,
  `notices`, `foundation`. Unit: `account0138.test.tsx` (the panels in their columns, the hint, the
  username line), `DeckBuilderLink.test.tsx`, `wording0114pages.test.tsx`.
- **F-0138-B**: `e2e/account.spec.ts` "Account fits 1920x1080 without scrolling" as the player and as
  the administrator: page height 1,080 = the window, two columns side by side. With the reading face
  forced to DejaVu Sans / Verdana (wider, as CI's Linux has no Segoe UI) the right column still ends at
  1,037 px and nothing wraps to a new line there (`local/notes/p0138`, measured by script). It fits on
  arrival; a linked computer adds a row (about 50 px) and the password's "still missing" list appears
  while typing, so either can make the page scroll.
  *(2026-12-07, spec 0160: Account sits in the shared page frame -- its 1,400 px from the frame's left
  edge, 32 px, instead of a centred 1,464 px column, 24 px from the top (was 20), and the title row's
  shared spacing (16 px under the title, 24 to the panels; was 14 and 16) -- so its panels start 14 px
  lower: the columns end at 1,021.5 px in Edge (was 1,007.5) and the test above still passes.
  `docs/features/0160-one-page-frame.md`.)*
  *(2026-12-07, spec 0160 Amendment 1: Account's 1,400 px is centred again, equal space left and
  right (252.5 px each at 1920, inside the scrollbar's place); its height is unchanged.)*
  *(2026-12-07, spec 0167: many badges made the page scroll -- 25 badges were two lines of 30 px
  medallions and the page 1,092 px tall, all 48 would be three lines and 1,128 px. Your Season's
  badges are now the Hall's 22 px medallions (36 a line), so 48 take two lines and the left column ends
  at 1,056.9 px with the Discord panel shown; `account.spec.ts` F-0167-A holds it for 25 and 48 badges,
  as the player and the administrator. `docs/features/0167-account-badges-hall-size.md`.)*
  *(2026-12-07, spec 0167's CI fix: CI's Linux fonts wrapped the Discord and Sounds words one line more
  each, so the page was 1,096 and 1,113 px there. Link Discord moved to its panel's top and the Sounds
  switch to its title's line, the words at full width; the columns' panels are 12 px apart (were 14)
  and the page's foot 12 px (was 16). The left column ends at 1,059.8 px with 48 badges with Segoe UI
  and with DejaVu Sans alike, the right at 1,015.5. `docs/features/0167-account-badges-hall-size.md`.)*
- **F-0138-C**: unit (`account0138.test.tsx`): one `/api/hall` read on the first visit, none on a
  revisit, none when the Hall's entry is already kept; the tiles and labels are drawn before the answer;
  a player playing their way in; a failed read. Browser (`account.spec.ts`): with `/api/hall` held back,
  every panel's box is the same before and after it lands; one read on arrival, none on a revisit in the
  tab, and after a fresh visit to the Hall (its own read), none on Account.
- **F-0138-D**: see "Loading" below. Avatars: on arrival 0 picker pictures and one face (`avatarFetches`
  0, `avatarSwaps` 0 in every Account row; the measure's player has the default face). Opening the picker
  in Edge at 1920×1080 fetched 130 pictures (Chromium's lazy-loading distance reaches the whole 440 px
  box, as Phase 11 recorded); unchanged by this spec (the picker's code is the same), not re-measured
  against the old layout (INFERENCE).
- **F-0138-E**: `local/notes/p0138/00-canvas-4-rendered-1920.png` beside `01`-`05` at 1920×1080 and
  2560×1440 (player ranked, administrator, picker open, password while typing, Ash playing their way in
  with no games).
- **Bites (TEST-004), RUN**: `onlyIfMissing` removed from the season's read → 2 of the 8 Account unit
  tests fail (one read per visit, and a read after the Hall's).

### Loading (F-0138-D; `ci/measure.mjs loading`, 3 runs, Chromium, local and slow 4G, stack B, compared with 0137's run, `local/notes/p0138/loading-run/summary.md`)

- **Account usable inside ±10%** where it counts: local cold 397 ms (0137: 384, +3%), reload 335 (330),
  in-app first 65 (61); slow 4G cold 2,222 (2,222), reload 687 (691), in-app first 55 (73), in-app again
  43 (47). Local in-app again 52 against 44 (+8 ms, one frame of the measure's step).
- **Bytes, Account cold**: 244.4 KB against 203.3, +41.1 KB and +3 requests: the card-title font for the
  page's headings (about 35.7 KB, once per browser, allowed by 0132), `/api/hall` (one API call more: 4
  against 3, about 2 KB), and `hall.ts` now a shared chunk (jsKb 144.5 against 141.5, 13 chunks against
  12); CSS +0.7 KB. Reload: +2 KB (`/api/hall` again: a reload keeps nothing). In-app visits after the
  Hall: no new request (apiCalls 2, as before).
- **WebKit** (one run, local, `local/notes/p0138/loading-webkit/`, against 0137's): Account cold usable
  470 ms (478), reload 453 (458), in-app first 228 (257), in-app again 128 (205); cold 243.3 KB (202.4),
  24 requests (21), 4 API calls (3), 0 avatar fetches. No filter or backdrop-filter anywhere on Account
  (SOURCE).

### Browser specs (stack B, Edge, no retries)

`account` (new), `auth`, `device-link`, `admin`, `notices`, `kept-data`, `lobby`, `decks`, `foundation`:
72 passed, 2 failed on the first run, both this spec's wording (`auth` read "Administrator" loosely, now
also in the title row; `admin`'s `getByLabel("Email address")` also matched the Save button's name);
fixed, then both passed. `match-game-ahead` (the chunk graph changed), `sharing`, `hidden-tab`: 6 passed.

### Not done, or open

- Fits 1920×1080 on arrival only; a player with linked computers, or the open picker, scrolls.
- Firefox not measured; WebKit once.

