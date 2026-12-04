# 0141 — The Hall, round two: 48 badges in four tiers, every badge and every holder shown, the panels as cards

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvases
`local/canvases/redesign-1203-7-hall2.html` (items 1-4) and `local/canvases/redesign-1203-8-badges48.html`
(the 48 badges). Follows specs 0134-0136 and 0140 and is bound by spec 0132's **Phase 11 limits**. The
Belt's clock and the season length are spec 0142.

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
