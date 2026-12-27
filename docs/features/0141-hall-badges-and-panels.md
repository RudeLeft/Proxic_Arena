# 0141 — The Hall, round two: 48 badges in four tiers, every badge and every holder shown, the panels as cards

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvases
`local/canvases/redesign-1203-7-hall2.html` (items 1-4) and `local/canvases/redesign-1203-8-badges48.html`
(the 48 badges). Follows specs 0134-0136 and 0140 and is bound by spec 0132's **Phase 11 limits**. The
Belt's clock and the season length are spec 0142. *(2026-12-22, a documentation check: released in 1.82.0.)*

**Owner decisions** (2026-12-03, by prompt):

1. The brief: "Can we organize the badges under Common, rare, epic, legendary and make sure the match the
   level they are in. Lets make sure there are two rows per type." Then "deep dive mtg and see if you can
   come up with more badges for each tier", answered **"Yes, all 48"**: 12 badges per tier, 17 of them new.
2. Overkill reworded (canvas item 2): **"Won with your opponent at −10 life or below."**
3. **"3A Mini medallions"**: a leaderboard row shows every badge the player has as a small medallion,
   Legendary first, slightly overlapped. No "+N".
4. The same for the wall's faces: every holder's face shown, overlapping more as holders grow so they
   always fit. No "+N".
5. "The window that has records, rivalries, etc. can we improve how each tab content is displayed. I
   like the cards in records. also lets remove the show all 11 records and just show them all so people
   can scroll through them." Canvas item 4: Records, Rivalries, Latest and Past seasons as cards, with
   all records shown and the panel scrolling inside itself.

## What the player sees

Pat scrolls to Badges and sees four sections: **Legendary**, **Epic**, **Rare** and **Common**, each
with a title, a one-line description and two rows of six medallions. Each medallion's ring matches its
section. Under Night Owl he sees all seven of its holders' faces, overlapped to fit. On the leaderboard,
his row shows all 13 of his badges as little medallions, gold first, then violet, silver and bronze.

In the side panel, Rivalries shows each pairing as a card ("Pat 11 – 2 RudeLeft, 13 games, last: Pat
won on turn 9"). Latest shows each result as a card with its rating change. Past seasons shows each
season as a card with its three trophy holders. Records shows all 18 record cards, and the panel
scrolls.

## Scope

In:

1. **Tiers re-set by difficulty** (canvas `redesign-1203-8-badges48.html`), 12 each:
   - **Legendary:** Belt Holder, Season Champion, Flawless, Nemesis, Iron Wall, Against the Odds, Back
     from the Brink, and new: Perfect Season, Grand Slam, Dynasty, Clean Sweep, Infinite.
   - **Epic:** Speed Demon, Giant Slayer, Loyal, Library Burner, Haymaker, Spellslinger, Deck Master,
     Alternate Ending, and new: By a Thread, Pacifist ✦, Board Wipe ✦, Mana Screwed ✦.
   - **Rare:** On Fire, Podium, Upset, Fountain of Youth, Overkill, Usurper, Peacemaker, Venomous, and
     new: Domain ✦, Hat-trick, Old Rivals, Blackjack.
   - **Common:** First Blood, Regular (levels up to Veteran and Centurion), Night Owl, Iron Man,
     Wooden Spoon, Never Conceded, Marathon, Swarm, and new: Mono Mage, Life to Spare, Generous,
     Mana Flooded ✦.

   The wording of each is the canvas's. The tier is still written in words, never colour alone.
2. **The 17 new badges.** Twelve use data already saved, so they count past games at once:
   - Perfect Season: unbeaten in a finished season of five games or more.
   - Grand Slam: won with a one-colour deck of each of the five colours.
   - Dynasty: won two seasons.
   - Clean Sweep: beat every other ranked player in one season.
   - Infinite: 100+ damage dealt or 100+ life gained in one game.
   - By a Thread: won with `life_at_end` = 1.
   - Hat-trick: three wins in one day, in the server's zone.
   - Old Rivals: 25 games against the same player.
   - Blackjack: exactly 21 damage dealt in a game.
   - Mono Mage: won with a one-colour deck.
   - Life to Spare: won with `life_at_end` ≥ 30.
   - Generous: shared a deck with another player.

   Five (✦) need one more public count per player per game, kept like spec 0136's numbers. They start
   empty:
   - Pacifist: won without attacking once.
   - Board Wipe: five or more creatures died at the same time.
   - Mana Screwed: won with two lands or fewer on the battlefield.
   - Domain: all five basic land types on the battlefield at once.
   - Mana Flooded: won with twelve or more lands on the battlefield.

   Colour badges read the deck's colours from the Deck Depot. A deck deleted later no longer counts.
   Concession games earn none (spec 0134).
3. **The wall in four tier sections:** title, count and one line each, then two rows of six; the
   filters work within each section. Order inside a section: earned (newest first), then closest to
   earned, then the rest.
4. **All holders' faces** under each medallion, overlapped to fit (canvas item 3). Hovering a face
   gives the name and the date earned.
5. **Leaderboard badge column, 3A:** every badge the player holds as a mini medallion, ordered by tier
   (Legendary first), slightly overlapped. Hovering or focusing one names it. No "+N".
6. **The side panel's tabs as cards** (canvas item 4):
   - **Records:** every record card, no "Show all N records"; the panel scrolls inside itself.
   - **Rivalries:** both faces, the score and the number of games, plus the last result.
   - **Latest:** one card per result: W or D, the winner's face, the line, turn, when, a Belt change,
     and the rating change.
   - **Past seasons:** the month or months, the number of games, and the three trophy holders with
     their trophies.
7. **Overkill's wording** (decision 2).

Out: the Belt's clock and the season length (spec 0142).

## Rules and boundaries

- **Hidden information (HID):** the five new counts read only what both players can see: attacks,
  creatures dying, lands on the battlefield and their basic types. No hand, library or face-down card
  is read or stored. This is checked with a test like F-0136-D.
- **New counts:** a new Flyway migration only (no applied migration edited), adding columns to
  `match_player_numbers` or a sibling table.

## Phase 11 limits (from 0132), and what this spec adds

- The Hall is still one read. Badges and records are worked out once per finished game and kept
  (spec 0136's `HallKept`), and per-request time stays within 10% of today's (`HallMeasure`).
- **Faces:** every face drawn belongs to a player the Hall already names. Each picture is fetched at
  most once per page, and the browser reuses it in every place it appears. The avatar timings in the
  loading compare must stay within the 1.81.0 band.
- Medallions stay inline SVG with no CSS filter (`hallNoFilter.test.ts`). Numbers in fixed-width spots
  use Barlow 700.
- Server time per board (spec 0136's `BoardMeasure`) stays within today's spread with the five new counts.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0141-A | Each of the 17 new badges: earned and just missed (unit); concession games earn none | unit |
| F-0141-B | The five new counts from recorded boards, each counted once; nothing hidden kept | unit |
| F-0141-C | The wall's four sections, 12 badges each in the canvas's tiers and words; filters within sections | unit, screenshot |
| F-0141-D | A row with 13+ badges shows every one, ordered by tier, with no "+N"; the same for a badge with many holders | unit, browser |
| F-0141-E | The four tabs as cards; all records shown and the panel scrolls; no "Show all" | unit, browser |
| F-0141-F | Loading and HallMeasure inside the bands; BoardMeasure inside today's spread | measures |
| F-0141-G | Screenshots beside both canvases, including Linux WebKit through CI's engines job | owner, CI |

## Amendments

None.

## As built (2026-12-03, branch p0141)

Built on branch `p0141` from `8efa622a` (1.81.0, spec 0140 built, and the 0141/0142 spec docs). "RUN" = run
here on this tree; "SOURCE" = read from the code; "INFERENCE" = not proven (EVID-001). Evidence pictures,
logs and numbers are in the owner's git-ignored `local/notes/p0141/`.

### Server (SOURCE, RUN)

- `hall/Badges.kt` `BadgeKind`: 48 badges, 12 per tier, re-tiered as the spec lists (Regular is Common at
  every level). The 17 new ones are earned in the Hall's one walk, kept in `HallKept` with the rest (never a
  pass per player):
  - `BadgeLedger.numbers` (each played-out game's numbers): Infinite (damage dealt or life gained 100+, anyone),
    Blackjack (damage dealt exactly 21, anyone), By a Thread (winner's `life_at_end` 1), Life to Spare (winner
    30+), and from the new board counts Board Wipe (5+ died at once: both players of the game), Domain (all five
    basic types at once, anyone), Pacifist (the winner attacked in no turn), Mana Screwed (winner 2 or fewer
    lands at the end), Mana Flooded (winner 12+). Overkill is now the winner's, as its new words say ("Won
    with").
  - `HallWalk.kt` `PlayerCounts`: Hat-trick (third played-out win in one day, the seasons' zone), Old Rivals
    (the 25th played-out game between the same two players, both earn it), Mono Mage (a played-out win with a
    deck whose Deck Depot colours are one letter), Grand Slam (the fifth such colour).
  - `HallWalk.seasonBadges` (finished seasons, at the season's end): Dynasty (the second Season Champion),
    Perfect Season (five games or more and no loss in the season's table), Clean Sweep (a played-out win over
    every other player ranked in that season).
  - Generous: `HallGameSource.shares()` (first `deck_share.created_at` per sharer, to another player), passed
    into `Hall` and earned in `HallKept` (only shares made by the moment asked). A new share reads the Hall
    again (`DeckShareRoutes` invalidates `HallCache`).
  - Progress (the wall's "N of M"): Grand Slam, Old Rivals, Dynasty added.
- Concession games earn none of the game badges (the walk counts played-out games only; Clean Sweep's
  "beaten" list too). Perfect Season and Dynasty follow the season's table, as Season Champion does (0135's
  rule: a season's place is not one game).
- `match/records/GameNumbers.kt` (the 0136 tally, same stream): four new public counts per player -- turns with an
  attack (`combat.attackers`, the attacker's seat on the battlefield), the most creatures that died at once (a
  board's moves battlefield -> graveyard carrying `last`, which only a creature's move has; the game's figure,
  both rows), lands on the battlefield at the end and the most basic land types at once (a card's `types`
  line; a face-down card is passed over). The readings are `BoardCounts` (no state, no id kept); the
  battlefield is read only on a board whose moves touch the battlefield, or at a turn's start (BoardMeasure,
  below). Builder's choices: Board Wipe goes to both players (the badge's words name nobody; the game's
  public record does not say whose spell or attack it was); "lands at the end" is the last board read.
- Migration `V041__match_player_board_numbers.sql` (new; none edited): four nullable columns on
  `match_player_numbers` (`attack_turns`, `most_died_at_once`, `lands_at_end`, `most_basic_types`). NULL for
  every older row, never read as zero (a zero would give old games Pacifist). Written with the row
  (`MatchRecords`); read by the Hall's one query as a second packed column (`HallBoard`).
- `/api/hall`: rivalries gain `lastWinner`, `lastTurn`, `lastAt`; seasons gain `games`. A row's badge is now
  `{key}` with `label`/`tier` only where they differ from the catalogue (`@EncodeDefault(NEVER)`), and a
  holder's `level` is left out when null: rows carry every badge now, and the answer would otherwise grow
  ~40% (see HallMeasure). `docs/architecture/LOBBY_PROTOCOL.md` and `MATCH_RUNTIME.md` say so.

### Page (SOURCE)

- `hallBadges.ts`: the 48 in the canvas's order and words (`TIER_ORDER`, `TIER_LINES`), *(2026-12-06, a documentation check: `TIER_LINES` and the sections' line were removed by spec 0145, f903484f.)* `wallSections` (the
  wall's order -- earned newest first, closest, the rest -- kept inside each tier; the filter applied within
  each section, a section it empties not drawn), `rowBadges` (every badge, Legendary first; no "+N"). Regular,
  Veteran and Centurion are all Common. `hallSymbols.tsx`: 17 new drawn symbols (check, five, dynasty, broom,
  infinity, needle, branch, wave, screw, pentagon, hat, swords, spade, orb, plus, gift, flood): every badge
  still has its own.
- `HallPage.tsx`: the wall as four sections (dot in the tier's ring, the name in the card-title face, "12
  badges" in Barlow 700 capitals, the line), six columns at every desktop width (two rows each). Every
  holder's face, overlapped more as holders grow so they always fit: `--n` and
  `margin-left: min(-8px, (100cqw - n * 44px) / (n - 1))` in a size container (`.pa-hp-medal-by`). A holder the
  Hall names nowhere else (not in `avatars`) is drawn with the default face, never their own picture.
  Leaderboard: every badge as a 22 px mini medallion, overlapped 5 px, wrapping; each focusable, its tooltip
  (hover or focus) "Name, Tier: how". Tabs as cards: Records all cards (no "Show all"; the panel scrolls), Rivalries
  (both faces and names, "11 to 2", "13 games", "Last: Pat won on turn nine · Dec 3"), Latest (W / D / the
  Belt's crown, the face, "Pat beat Ash", "turn nine · takes the Belt · 12 minutes ago", "+16" / "±0" in Barlow
  700), Past seasons (the month, "42 games", the three trophies with face and name). Faces at the app's 40 px
  (F-0020-A). No new font, weight, timer or dependency; type sizes from the 0017 scale; medallions inline SVG
  with no CSS filter (`hallNoFilter.test.ts` now also reads the tier dots, the mini tooltips and the faces).

### Phase 11 limits (RUN)

- **HallMeasure**, interleaved before (HEAD's server) / after, three pairs, `-PmeasureHall=2000,10000`, every
  game numbered and (after) given board counts (`HallSeed`), `local/notes/p0141/hallmeasure-interleaved-2.txt`.
  At 10,000 games, ms: `view()` 1.32 / 0.97 / 1.16 before, 1.03 / 1.35 / 0.99 after; `GET /api/hall` 5.48 /
  5.68 / 5.30 before, 5.54 / 5.45 / 5.01 after: **inside 10%**. At 2,000: `GET` 7.71 / 7.23 / 7.29 against 6.89 /
  6.57 / 6.84. Once per game end: first `view()` 13.3-14.6 -> 16.5-18.4 (the 17 badges' counts), the load
  41.6-44.2 -> 45.7-49.3 (one more packed column, and the shares read). The answer at 10,000 games: 53,537 bytes
  -> 51,816 (gzipped 4,900 -> 5,480). A first after-run without slimming the row badges read `GET` 5.51-5.72
  (74,364 bytes, every badge with its label and tier on every row): that is why rows now send only the key
  (above). An earlier interleaved run (`hallmeasure-interleaved.txt`) overlapped a vitest run and is not used.
- **BoardMeasure** (µs per board, `handle()` median, three runs each, the 0136 traces): before 37.6 / 41.4 /
  38.6 (blocks-menace), 29.1 / 28.1 / 29.6 (trample), 33.3 / 31.4 / 33.3 (krenko), 30.8 / 30.4 / 30.9 (scute);
  after (final code) 38.5 / 39.1 / 38.8, 28.1 / 28.0 / 28.1, 31.5 / 30.7 / 29.9, 28.2 / 28.6 / 29.7: **inside or
  below today's spread**. The tally alone 0.37-0.46 -> 0.55-0.72 µs per board it reads. The first version read
  the battlefield on every board (tally 1.0-1.8 µs; scute 31.1-32.5, above the spread): now only when a move
  touches the battlefield or a turn starts.
- **Loading** (`ci/measure.mjs loading`, 3 runs, Chromium, local and slow 4G, stack B, `PROXIC_LOAD_GAME=0`,
  compared against `local/notes/p0140/loading-run`; `local/notes/p0141/loading-run/summary.md`): every page's
  cold and reload "usable" inside ±10% (Hall local cold 409 against 404, reload 338 / 335; slow 4G cold 2,285 /
  2,321, reload 693 / 707). Hall `jsKb` 156.0 (153.9: +2.1 KB, the catalogue, symbols and cards); Lobby, Admin,
  Account +0.1 KB or less. Same requests (31 local, 40 slow 4G), same image bytes, one avatar fetch.
  **Outside the band:** local Hall *in-app first* 84 ms against 65 (three runs 84 / 84 / 83: drawing 48
  medallion cards and every holder, INFERENCE) and slow 4G in-app again 52 / 44; and **slow 4G Hall cold
  `avatarAfterUsableMs` 857 against 217** (runs 972 / 857 / 842). A probe of that load
  (`zz-avatar-probe.spec.ts.txt`) shows the first screen asking for the same seven pictures as before (the Belt,
  four trophies, Pat's face, the logo) at the same moment, sharing the slow link; Pat's 6 KB face lands ~980 ms
  after it is drawn. This number has read 217-1,288 across 0134-0140 on changing data (0136: 490 / 848 / 841);
  not proven to be this spec's (stack B's data changed between the two runs: the real games the e2e runs
  played). **Not settled: the owner should treat this as open.**
- **WebKit** (`playwright.measure.config.ts --project=webkit`, local link, `PROXIC_LOAD_GAME=0`): Hall cold
  usable 574 ms, reload 537, in-app 341 / 280 (`local/notes/p0141/webkit-loading/`): the Hall's rows complete at
  once, no stall (the 0135 filter lesson holds).

### Acceptance tests (RUN, this tree)

- **F-0141-A** (server unit, `hall/HallBadges0141Test`, 21 tests): each new badge earned and just missed
  (Perfect Season 5-0 / a loss / four games / this season; Grand Slam five colours / a two-colour fifth /
  a conceded fifth; Dynasty two / one; Clean Sweep both ranked rivals / one / one by concession; Infinite 100 /
  99 damage and gained; By a Thread 1 / 2 and not the loser; Hat-trick one day / across midnight; Old Rivals 25 /
  24 + a concession, both earn it; Blackjack 21 / 22 / 20; Mono Mage one colour / two / colourless / a deleted
  deck; Life to Spare 30 / 29; Generous a share / none / a share after the moment; Pacifist 0 / 1 / an old game
  with no counts / the loser; Board Wipe 5 / 4, both players; Mana Screwed 2 / 3; Domain 5 / 4, the loser too;
  Mana Flooded 12 / 11; Overkill the winner's); a concession earns none; the 12 per tier; the rivalries' last
  game and the seasons' games.
- **F-0141-B** (server unit, `match/GameNumbers0141Test`): three recorded Lab games cut into
  `protocol/fixtures/numbers/board-*.jsonl` (from the Lab's `wipes-wrath`, `combat-choices` trample-two-blockers
  and `player-state` traces of 2026-11-29, Forge 2.0.16, worker 1.77.0; only the fields the tally reads), both
  seats through the real routing: Wrath of God, 15 creatures died at once, nobody attacked, six and five lands;
  the trampler, Alice attacked in one turn, Bob none; three and two basic land types. Each counted once (either
  seat's boards alone give the same). Domain and Mana Flooded on a constructed board (no Lab trace holds five
  basic types or twelve lands: INFERENCE that the shape is the real one, copied from the recorded boards); a
  land creature counts as a land; Board Wipe counts creatures only. **Hidden:** Alice's own face-down land with
  every basic type, a hand, a library, an exile and an "attacker" that is a hand card give exactly the counts of
  the board as Bob sees it, and the tally keeps no id. `GameNumbersSavedTest` checks the counts are saved and read
  back by the Hall's one query.
- **F-0141-C/D/E** (page unit, `hall0141.test.tsx`, 9 tests): the catalogue is the canvas's 48 (checked against the
  canvas source too: only "colour" -> "color" differs); four sections in order with title, "12 badges" and line,
  12 cards each in its tier's ring with the canvas's words; the filters inside sections; a 13-badge row shows 13
  by tier, no "+N", focusable, tooltips; 14 holders all drawn with `--n` 14, unnamed ones on the default face;
  Rivalries, Latest and Past seasons cards; 18 records with no "Show all". Browser: `lobby.spec.ts` "the Hall,
  round two" (stack B, Edge): four sections of 12, rings by tier, two rows of six at 1920, every face inside its
  card, no "+N", each row's chips = the server's badges, a chip's tooltip on focus, every record a card in a
  scrolling panel, the tabs' cards counted against `/api/hall`.
- **F-0141-F**: above. **F-0141-G**: screenshots below; CI's engines job (Linux WebKit) runs on push.
- **Bites (TEST-004), RUN** (`local/notes/p0141/bites-*.txt`). Server, each caught: a face-down card read (the
  HID guard), deaths without `last` (caught after adding the creatures-only test: not caught at first), Pacifist at
  one attack, old games' missing counts read as zero, Board Wipe at four, Mana Flooded at eleven, Blackjack at 21
  or more, Hat-trick at two, Old Rivals at 24, Grand Slam at four, Mono Mage from any deck, Clean Sweep counting
  a conceded win, Perfect Season with a loss, Dynasty at one, Generous from a later share, Infinite without life
  gained, By a Thread for a loser. Page, each caught: the leaderboard back to three, not by tier, sections
  ignoring the filter, a badge in the wrong section, an unnamed holder's own picture, faces not told how many,
  records cut to eight, the rivalry's last line, Last place in Past seasons, a draw's change shown as a win's, a
  CSS filter on the tier dot, Veteran silver again.

### Other tests changed (none deleted)

`HallBadgesTest` (48 badges; Nemesis Legendary; a row's badge carries its tier only where it differs),
`HallNumbersTest` (the re-tiered four), `HallConcessionTest` (`counted =` named: `Hall` gained `shares`),
`GameNumbersSavedTest` (the saved row now has board counts), `HallSeed` (board counts for the measure);
`hall0134` (badge column: every badge; records: all, no "Show all"), `hall0135` (sections; 48; Veteran
bronze; every face, the default face for the unnamed), `hall0136` (four re-tiered), `hallNoFilter` (new
classes); e2e `lobby.spec.ts` (hover the last, uncovered face; the new test), `match-concede.spec.ts` (Latest is
a card).

### E2E on stack B (Edge, one worker, no retries; RUN)

`lobby`, `belt-records`, `kept-data`, `account`, `pages0140`, `match-concede`, `match-game-numbers`: first run
30 passed, 2 failed (`e2e-run-1.txt`): the wall test found five regions named like "Badges" (the tier
sections were labelled "Legendary badges"...: now labelled by their heading), and "a host invites somebody"
timed out in its own clean-up GET while a page-bite run was loading the machine (not this spec's code; it passed
in the rerun). After the fix and a rebuild, `lobby` 20 of 20 (`e2e-run-2-lobby.txt`). Final run, all seven on
the final build (`e2e-run-final.txt`): 31 passed, 1 failed -- "a host invites somebody" again, and for a reason
now seen in its picture: the host's room had already picked the deck `match-game-numbers` (run first, in the
same run) left remembered, so "I'm ready" was enabled where the test expects it disabled. An order dependency
between those specs in one local run, not this spec's code (no Lobby or
room file changed); `lobby` alone passes.

### Screenshots (`local/notes/p0141/`, 1920×1080 and 2560×1440, Edge, stack B, Pat)

A populated season written into stack B's own database (61 games marked `forge_commit = 'seed-0141'` and 10
decks `source_filename = 'seed-0141'`: Oct and Nov finished, Pat their champion; Pat's feats in December;
`seed0141.py.txt`), deleted afterwards (61 and 10 rows) and the server restarted. `1-hall-top` (Pat's row: 32
badges in four short lines), `1b-leaderboard`, `1c-leaderboard-hover` ("Back from the Brink, Legendary: …"),
`2-records-*`, `3-rivalries`, `4-latest`, `5-past-seasons`, `6-wall-{legendary,epic,rare,common}`,
`7-wall-night-owl-many-holders` (seven holders, a face's hover), `7b-night-owl-card`; `facts-*.json` (one
`/api/hall` read, no `<img>` in a medallion, 12 per section). Canvases pinned as `canvas-7-hall2.png` and
`canvas-8-badges48.png`, read beside them.

### Departures from the canvases

- "one-color", "colors" (PLAYER_WORDS: `check-wording.py` refuses "colour").
- Rivalry scores "11 to 2", not "11 – 2" (spec 0114 W2-067: no dashes in player words; the same as before).
- Faces in Latest and Past seasons at the app's 40 px, not 32 / 24 (F-0020-A: two face sizes only).
- No "New" or ✦ tags (as 0135/0136). Medallions keep 0135's 76 px; the card's words, tier word and faces as
  before. Each new badge has its own symbol (the canvas reuses older ones).
- A Latest line for the Belt passing on with no game shows the crown in the W/D spot and no rating change.
- The wall's tier sections hide when a filter empties them (the canvas shows no filtered state).

### Not done, or open

- The slow 4G Hall avatar number above (open, not explained).
- Domain and Mana Flooded are proven on constructed boards, not a recorded game (no Lab scenario reaches five
  basic types or twelve lands); no browser game plays a wipe or a land count to the end.
- Generous counts shares still standing: a share taken back takes the badge with it on the next read.
- CI's Linux fonts and WebKit engines job not seen here (counts in Barlow 700; the wall's sentences wrap).

