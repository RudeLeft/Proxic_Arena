# 0267 — Deep dive 8 fixes: the stack strip's note, ring and Tab order, the gold button on hover, Fireball's chosen targets, one look, and the code tidy-up

**Status:** **Approved by the owner 2026-12-23 (Decision 138 Q1, Q3, Q4, Q6, Q7 and Q8, by prompt on Canvas 68; items
18 to 20 added by Decision 139, Canvas 69 Q1 to Q3).**
Built and released in 1.122.0; see the As-built note at the end.

The drawing is the target: `local/notes/canvases/canvas-68-deep-dive-8/index.html` (real screenshots in `shots/`). The
findings, with steps, evidence and the smallest fix: `local/notes/deep-dive-8/A-live.md` (A-01 to A-12, the live
games) and `B-tidy.md` (B-01 to B-22, the code read). Item letters below name those findings.

Not in this spec: the stack's "▼ 2 more" mark stays as it is (Decision 138 Q2, Decision 128 stands: a click rolls the
stack, so nothing stays hidden); the four small taste items (Q5: A-09 to A-12) went to Canvas 69, one question each:
A-09 to A-11 are items 18 to 20 below (Decision 139), and the X coin (A-12) stays on its corner.
Q8's third part (bringing the main `Proxic_Arena` checkout up to date) is housekeeping done when no builder works
there, not code.

## What a player sees change

### 1. A stack strip: its note level with it, its ring round it only, Tab down the strips in order (Q1; A-02, A-04, A-05)

**Game example:** twelve spells on the stack. You point at strip 8, your Lightning Bolt: its note "Your Lightning Bolt"
stands level with strip 8, left of the caster pictures, its pointer on strip 8 (today it sits level with strips 5 and
4, over Pat's pictures and the "2 more" mark). You press Tab onto strip 9: the white ring goes round the part of strip 9
you can see, and strip 10's "Brainstorm" above is no longer cut by it. Tab goes 12, 11, 10 … 1 in one run, then on to
the table (today it jumps from strip 5 to your lands and back to strips 4 and 1).

**How it is built:** one fact shared by the three: a strip's visible band, from its top to the top of the card in front
of it (`effects.ts` `stackPlaces` gives each entry its `band`, the share of its card that shows: 1 for the front card).
The stack slot carries it (`--stack-band`).
- **Note (A-02):** `CardNote` (`ControlNote.tsx`) places a stack card's note from its band, not the whole card box, and
  stands it off the strip's badges (`.bf-stack-tag`, the number and the caster's picture) so it never covers them.
- **Ring (A-04):** a stack card's keyboard ring is drawn round its band only, inside it (`battlefield.css`), so it
  reaches over no other strip; the card does not move.
- **Tab (A-05):** `tabOrder.ts` reads a stack card by its band and takes the stack's strips as one run, top to bottom,
  placed in reading order where the top strip is.

**Acceptance checks (fail today):** vitest on the real board (`Board` with a twelve-entry stack): each strip slot's band
is its visible share; `cardNotePlace` with a strip's band puts the note's middle level with the band's middle;
`screenOrder` over twelve strips and two land rows gives the strips in one run 12 → 1. In the real browser (the one real
game, below): pointing at a strip shows its note level with it; Tab walks the strips in order.

### 2. The gold main button keeps its gold when you point at it (Q1; A-03)

**Game example:** you open Concede and point at "Keep playing": it stays gold, a little brighter (today it goes flat
slate blue). The outlined second button keeps its see-through face, and Collective Brutality's hand pictures stay as
they are when pointed at.

**How it is built:** the pages' `button:hover` rule (`styles.css`) no longer reaches the game's window buttons and
tiles (`.gs-win-btn`, `.gs-win-tile`), whose own hover rules (`game.css`) then apply: the main button brightens, the
second button's edge lights.

**Acceptance check (fails today):** a browser test (`frontend/e2e/button-hover.spec.ts`) points at a gold main button,
a second button and a window tile on the component catalog and reads their computed colours: the main button keeps its
gradient and no slate fill, the second button and the tile stay see-through.

### 3. The discard cost shows one count (Q1; A-06)

**Game example:** Collective Brutality with all three modes asks you to discard 2 cards: the line reads "Collective
Brutality: discard 2 cards to pay its cost." over "0 of 2" (today "… to pay its cost. (1 of 2)" sits above "0 of 2").

**How it is built:** the worker's cost questions that already send the window its own count (`MatchCostDecision`
`askCards`, `pickByRule`, the reveal and tap "that share" costs) stop adding "(1 of 2)" to their line. A question that
sends no count (a name not yet discarded) keeps its own.

**Acceptance check (fails today):** a worker test asks a two-card discard cost and reads the question's words: no
"(1 of 2)", and the window's count is sent.

### 4. A card with no picture shows its whole name when enlarged (Q1; A-08)

**Game example:** you point at Grizzly Bears in your hand (no picture): the big card reads "Grizzly Bears" and "2/2
Creature — Bear", wrapping onto a second line where needed, never "Grizzly Be…".

**How it is built:** the reading card's face (`.bf-read-face`, the enlarged hand card when there is no picture) lets its
name and type bars wrap and grow, as spec 0266 item 12 does for a window's small picture. The table's small face keeps
its one line.

**Acceptance check (fails today):** a browser test on the developer board points at a picture-less hand card and reads
the reading card's name and type: whole words, not cut (no text cut off its box).

### 5. Fireball's chosen targets: whose each is, one per line, and what each extra target costs (Q4 B; A-07)

**Game example:** you cast Fireball with X = 2 and choose two of RudeLeft's creatures. The window reads, under the
card's sentence, "Each target after the first costs 1 more mana.", then "2 chosen", then

> Chosen so far:
> RudeLeft's Grizzly Bears
> RudeLeft's Benalish Hero

one per line (owner: "Page break the targets that would make it a clear list and easier to read"). Your own card reads
"your Grizzly Bears", a player "RudeLeft" or "you", as the Next label names them. Officious Interrogation says "Each
target after the first costs {W}{U} more." (as mana symbols); a strive card the same with its strive cost.

**How it is built:**
- **Whose:** "Chosen so far" names each target with the Next label's words (`stackRead.ts` `targetSaid`), each on its own
  line, for every target window (not only Fireball's).
- **The cost line comes from the game, not the card's words:** the worker reads the spell's own cost-raising rule
  (Forge's `RaiseCost` static on the card itself, `Amount$ Strive` or an amount counting its targets beyond the first,
  `TargetedObjects$Amount/Minus.1`) and sends its per-target cost with the target window (`arrange.targets.perTarget`,
  a mana cost, e.g. `{1}`). The page writes "Each target after the first costs 1 more mana." for a plain number and
  "Each target after the first costs {W}{U} more." otherwise. No card is named in code.
- The count still offers every legal target (option C was not chosen).

**Acceptance checks (fail today):** a worker test: Fireball's and Officious Interrogation's target windows send
`perTarget` `{1}` and `{W}{U}`; Lightning Bolt's sends none. Vitest on the target window: the line, and "Chosen so far:"
with each target on its own line with whose it is.

### 6. The true minus sign in the game's own words (Q6; B-09)

**Game example:** a card made perpetually smaller says "Perpetually +1/−1" with the true minus, as the close-up's
"+1/−1" already does (today "+1/-1", a short hyphen).

**How it is built:** one `signed()` in `words.ts` writing "−", used by `states.ts`, `closeUpLines.ts` and `sizeTicks.ts`
(their three copies go). A card's own words keep the game's hyphen (spec 0266 As built item 4).

**Acceptance check (fails today):** vitest: the state line of a perpetual -1/-1 reads "Perpetually −1/−1".

### 7. The pages: the game's close mark, and two questions asked in place (Q6; B-10, B-19)

**Game example:** in a room, you choose to remove Pat: "Remove Pat from the room?" opens in place in your room, "Keep
them" first and "Remove" last, as "Close this room?" does (today a floating box with a typed ×). Inviting a player when
you have no room asks "You need a room before you can invite anyone." in place under that player. Admin's "Invite
someone" and the link it makes show in place under the Invitations title. Card Zoom closes with the game's close mark.

**How it is built:** the Lobby's and Admin's own floating `Dialog` (and its `.pa-dialog` styles) go: the Lobby's two
questions use `Ask.tsx`; Admin's invite form and link sit in an in-place box (`.pa-admin-new`). Card Zoom's own close
drawing gives way to `CloseMark`. One drop-down arrow component (`DropArrow`) replaces the three inline copies
(Admin records, Deck Depot, Lobby); nothing on screen changes there.

**Acceptance checks (fail today):** vitest on the Lobby's player row and Admin's invites: the question shows in place
with "Keep them" before "Remove", and no floating box; a scan that no page draws its own close mark or drop-down arrow.

### 8. The play log's overflow line (Q3 A; B-04)

**Game example:** a storm turn makes more than 300 lines in one round: the log's last line reads "Lots more happened
this round, too much to list here." (today "And 12 more things happened").

**Acceptance check (fails today):** a worker test overfills one round of the play log and reads its last line.

## What changes only in the code (nothing on screen)

### 9. Tests read what players see (Q1; B-01)
`stickerLabel` (StickerWindows), `pileWords` (GameScreen), `wonText` and `latestText` (hall.ts) are deleted, with the
test cases that checked their words (`fixes0218`, `wording0113b`, `wording0114`, `hall.test`). Where a case stood for a
real look, it reads what is drawn instead.

### 10. Leftover screen-reader ids removed (Q1; B-02)
The `useId()` ids only an `aria-labelledby` read (AdminDiscord, AdminEmail, AdminInvites, AdminRecords) and the Lobby's
`headingId` (and its prop) and `deckId` go. Ids that tie a `<label>` to its field stay.

### 11. Speed curves from the shared list (Q1; B-05)
The hand-typed `easeIO` / `easeOut` / quadratic curves in `alive.ts`, `flights.tsx`, `markMotion.ts`, `opening.ts`,
`umbra.ts`, `copies.ts`, `piles.ts`, `SizeFigure.tsx`, `manaBalls.tsx` and `stepAside.ts` read `curveOf(EASE.…)` from
`lookValues.ts`, as `graves.ts` does. In `look-tokens.css` the quadratic's name says what it is (`--ease-quad-in-out`,
which was `--ease-step-aside`: one value, one name) and the rising loading ring's curve gets `--ease-cubic-in`. Each swap is measured: the
curve sampled before and after differs by less than a hundredth at every step (Standard 2 item 10). `check-look-tokens.mjs`
fails a local `ease…` curve function in battlefield code from now on.

### 12. Two icons on the icon sizes (Q1; B-06)
The sticker window's ticket goes from 14 to 16 px, the Hall's trophy cups from 30 to 28 px. The icon gate (F-0262-I,
`avatarSizes.test.ts`) also reads a square rule of 40 px or less on a picture's own class (`-ticket`, `-cup`, …) and an
`<img>` sized in code.

### 13. The catalog's tapped card (Q1; B-08)
`catalog/entries.tsx` `marks-tapped` reads "Turned sideways, the grey tap mark on its top-left corner."

### 14. The library search's hidden sentence is not sent (Q3 A; B-03)
A reveal longer than the worker shows (a library search: `REVEAL_LIMIT`, 12) sends no "You are looking at …" sentence
at all (it ended "… and 44 more", and the page threw it away). A short reveal ("look at the top seven") still names
every card. `scripts/check-search-words.py` and `check-wording.py`'s cases are read to the new words.

### 15. Two button looks, two names (Q6; B-07)
`WindowButton`'s looks are `main` and `second` (the outlined button), matching the two looks drawn; `decline` stays only
as a flag that marks the window's decline button (Escape's), drawn as the second button. "Cast with no target" and the
opening hand's second button use `second` like every other.

### 16. Code tidy-up (Q7 A; B-11 to B-14, B-16 to B-18, B-20)
- **Unused (B-11):** `PHASED` (CardBadges), `PULSE_MS` (motion.ts) and its test-table key, `plain` (stackRead),
  `cornersOf` (effects), `manaSymbols` (words.ts).
- **Only tests reach (B-12):** each is checked; logic the game stopped calling is deleted with its test, a hook a test
  needs to measure or reset stays. (As built: every one is such a hook, `arcHeight`, `tipGap` and `SigilPicture`
  included, each measuring what the game draws; all stay.)
- **Server and worker (B-13):** `PlayerWords.capital`, `Hall.beltHolder`, `ForgeRuntime.cardCount`; the generator stops
  writing `printReachedStubs`. `DeckList.isMultiFace` is kept (its tests prove the deck reader).
- **Exports used only in their own file (B-14):** the `export` goes where it is clearly safe (nothing outside, test or
  script, names it), so `noUnusedLocals` can find what is truly dead; what it then finds dead is deleted.
- **The screen's scale (B-16):** `uiScaleFor` / `UI_BASE_HEIGHT` replace the hand-written `Math.max(1, h / 1080)` and the
  bare `/1080`s; `SpellMarks.xmedRight` uses `NOTCH_GAP` and reads the coin's overhang from one place.
- **Helpers written twice (B-17):** `plural`, `capital`, `lowerFirst`, `overlaps`, the date pass-throughs and the two
  `dayText`s become one each (`words.ts`, `dates.ts`, `chatPlace.ts`). The date pass-throughs (both `shortDate`s,
  `clockTime`, the Hall's `dayText`, the lobby chat's `timeOf`) go: pages call `dates.ts` (`gameDate`, `gameDay`,
  `gameTime`) by name; the admin's count-with-commas is `countText`.
- **The e2e relay (B-18):** one `relay()` in `frontend/e2e/match-helpers.ts` (`holding`; `catching`, which also keeps
  the page's answers; a board watcher for the replay driver), used by the 13 files that pasted it. `match-halves`
  keeps its own: it counts bytes, it does not relay. One `shot()` in `game-kit.ts` (still, then a picture) replaces
  the six identical copies; the other specs' `shot`s do different things and stay.
- **Comments (B-20):** examples that show number words the code now writes as digits are corrected ("seven cards" →
  "7 cards"); quoted card text stays.

### 18. A row of ways to play leaves out bracketed reminders (Decision 139, Canvas 69 Q1 B; A-09)

**Game example:** on your turn 4 you open List choices: Rift Bolt's suspend row reads "Suspend 1—{R}" (today it prints
the whole bracketed reminder, 13 lines). The card's close-up still shows its full text. A reason in brackets, like
"(No spell to counter)", stays.

**How it is built:** `abilities.ts` `withoutReminder()` drops a bracketed run that ends a sentence (". " inside), used
by the ability rows and List choices' rows. No card is named.

### 19. All picked: only Done (Decision 139, Canvas 69 Q2 B; A-10)

**Game example:** after you pick both cards for Brainstorm (or all five for Treasure Cruise's delve), the tray drops
"Choose them one at a time." and Pass, and shows only "Done with 2 cards".

**How it is built:** `choosing.ts` `allPicked()` (every option left is Done); `QuestionWindows` then shows no Pass and
no hint.

### 20. Every row in a card's pop-up starts at the left (Decision 139, Canvas 69 Q3 B; A-11)

**Game example:** click Force of Will in your hand: its free-cast row starts at the left, like its first row; both of
Fire // Ice's rows do too (today each row keeps an empty space for a cost it does not have).

**How it is built:** a row with no cost (`GameScreen` `ActionPopup`) gets `gs-ab-bare`, one column (`game.css`).

**Acceptance checks for 18 to 20 (fail today):** vitest (`fixes0267.test.tsx`): Rift Bolt's List choices row and pop-up
row without the reminder; Brainstorm's put-back tray with both picked shows Done only; Fire // Ice's rows with no empty
cost column.

### 17. Kept, and said why (Q8 A; B-15, B-22)
`GET /api/match-presets` and `PUT /api/rooms/{id}/player-count` stay, each commented "for a later format; no page
reads it yet" (the presets comment that said a browser reads it is corrected). `scripts/measure-next-verbs.py` and
`scripts/phase12/backlog.py` say "kept as evidence" at the top.

## Rules (ARCH-007)

- **Item 5 touches what a player is told, not a rule.** 601.2c and 601.2f: targets are chosen, then the total cost is
  locked in, cost increases included; 115.1: targets are what the spell will affect. The cost line repeats the card's
  own cost increase as the game holds it (Forge's `RaiseCost` static); the game still works out and charges the cost
  when it is paid. Nothing is chosen for the player.
- **Item 3** changes only the words of a cost question; the cost (CR 118, 601.2h) is untouched.
- Nothing else here touches a rule.

## Hidden information (HID-001, HID-005)

- **Item 5:** the chosen targets are the caster's own choices on their own screen; the cost rule is the caster's own
  spell's. Nothing new reaches the other seat.
- **Item 14** sends less: a search's card list no longer goes into the question at all.
- **Item 1** places a note and a ring; nothing new is sent.

## Checks

Per the lean testing brief (2026-11-15): each item's narrowest test above, failing first on today's code (TEST-004);
one real-click game (TEST-012) covering items 1 and 5 (a long stack pointed at and tabbed through; Fireball with two
targets), read from both seats; the browser specs that read words or looks this spec changes (every one found by a
search of `frontend/e2e`, `scripts/` and `ci/`), run on a local stack; vitest, tsc (both configs), lint, prettier,
the `ci/check-*.mjs` checks, `check-wording.py --source`, `check-doc-refs.py`, `ci/preflight.mjs --self-test`; the
worker's and server's tests and detekt. Screenshots at 1920 x 1080 of every player-visible item, looked at before the
owner is told (TEST-011), in `local/notes/p0267-shots/`. Tests read what a player sees (TEST-014); no screen-reader
words; no "Forge" in player text; no "N more" wording.

**The standards edits, made with the build** (each a dated note in `docs/standards/PHASE_12_APPROVED_STANDARDS.md`
marked Decision 138 and this spec):
- Standard 2 item 13 (one button set): the two looks have two names, `main` and `second` (item 15).
- Standard 2 item 17 (the pages): Remove a player and the Admin invite are asked in place with `Ask.tsx`; one close mark
  (`CloseMark`) and one drop-down arrow on every page (item 7).
- Standard 3 (the word list): a minus in our own words is the true minus "−" (item 6).
- Standard 3 item 4 (target windows): "Chosen so far" lists each target on its own line with whose it is; a spell
  whose extra targets cost more says so (item 5).

AGENTS UI-016 names the button looks: it is amended with item 15.

## As built

Built on branch `p0267`, 2026-12-23. Every item above is built as written, with these notes:

- **Item 1:** a strip rolled out of sight under the "▲ 2 more" mark (hidden) is no Tab stop. In the real browser Tab
  had stuck on the top strip, because the rolled strips, drawn hidden behind it, still counted as stops.
- **Item 7:** Admin's "Invite someone" box scrolls into sight when opened, because the Accounts title it opens from can
  leave it below the fold. Newer Chrome returns a promise from `scrollIntoView`; the effect takes no cleanup from
  it (the first build's did, and "Make the link" broke the page; admin.spec caught it). The jsdom stub returns a
  promise too.
- **Item 16:** B-12's names that only tests reach are all hooks a test measures or resets with; all stay.
  `match-halves` keeps its own socket counter. The generator keeps the file's hand-kept top, so dropping
  `printReachedStubs` needed no generator change. `isManaPicture` stays exported (vite.config reads it).
- **Item 17 / Q8:** bringing the main `Proxic_Arena` checkout up to date is housekeeping for whoever merges, not part of
  this branch.

**Tests (each failed on the old code first):** `frontend/src/battlefield/fixes0267.test.tsx` F-0267-A to E (items 1,
5, 3/8/14 words, 18 to 20, and the rolled strip); `frontend/src/pages0267.test.ts` F-0267-F (no page draws its own close
mark or arrow); `wording0114pages` W2-040 and `pages0240` rewritten for the in-place questions (pages0240's invite test
also fails on the promise cleanup); `dates.test.ts` (no page wraps a date call in its own one-line function); the
worker's `DeepDive0267Test` (no "(1 of 2)", the per-target cost, no revealed list over the limit); new browser specs
`e2e/button-hover.spec.ts` (item 2) and `e2e/match-deep-dive-8.spec.ts` (one real-click game: Fireball with two
targets, items 1 to 4 and 18 to 20 on a relayed board).

**Checks run:** tsc (both configs), lint, prettier on the changed files, full vitest (290 files); the server's ktlint,
detekt and tests; the worker's full test suite (576); every python and node check in `ci.yml` that runs without CI
artifacts, `check-doc-refs.py`, `ci/preflight.mjs --self-test`. On stack E: the browser specs that read the changed
words and looks (button-hover, lobby, admin, match-numbers, match-card-trays, match-deep-dive-7, match-clicks,
match-many-triggers, match-sigils, match-choosing, fixes0258, match-given, match-deep-dive-8).

**Screenshots** (1920 x 1080, looked at): `local/notes/p0267-shots/`: `0267-1-strip-note`, `0267-1-strip-ring`,
`0267-2-gold-hover`, `0267-3-discard-count`, `0267-4-whole-name`, `0267-5-fireball-targets`, `0267-7-remove-in-place`,
`0267-7-admin-invite-in-place`, `0267-7-card-zoom-close`, `0267-18-list-choices`, `0267-18-popup-row`,
`0267-19-brainstorm-done`, `0267-20-popup-rows`.
