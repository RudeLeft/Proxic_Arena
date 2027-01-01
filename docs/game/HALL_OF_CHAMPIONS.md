# The Hall of Champions

The Hall's rules today: the rating, seasons, the Belt, badges, records, and the page. **(owner)** marks a choice the
owner made; it changes only on the owner's word.

Code: the server in `server/src/main/kotlin/net/barnflix/proxic/hall/`, with `lobby/Standings.kt` and
`lobby/StandingsDesk.kt`; the page in `frontend/src/hall/`, `hall.ts`, `hallBadges.ts`, `hallChips.tsx` and
`hallSymbols.tsx`. Message fields: `docs/architecture/LOBBY_PROTOCOL.md`.

## Which games count

- A game counts when Forge ended it with a result: a game for 2, or Commander for 3 or 4. Arena never decides a winner.
- An abandoned, failed or administrator-closed game counts for nobody.
- **A conceded game counts** for the rating, wins and losses, the last five, seasons, the Belt, Latest, rivalries and a
  deck's record. **It earns no game badge and sets no record (owner).** Season badges come from the season's table, so
  conceded games count there. For Clean Sweep, only a played-out win over each player counts.
- In a run of wins (On Fire, Longest win streak, Nemesis), a win by concession is passed over: it neither adds nor ends
  the run. Losing by concession ends it.
- **Commander for 3 or 4:** everybody but the winner lost, whoever went out first **(owner)**. Somebody who conceded while
  the others played on has a loss and a concession, and earns no badge or record from that game; the others do. The game
  is "ended by a concession" only when the last one out conceded. Nemesis and rivalries count it between the winner and
  each player they beat. The Belt goes to whoever wins a game its holder played in **(owner)**.
- The Hall is worked out from the saved games, so removing games (Admin's purge) changes it.

## Disabled accounts

- A disabled account is left off the current boards, the podium, the records, the badge wall and rivalries. Its games
  still count for its opponents.
- **What is finished is kept for good (owner):** a finished season's places and badges, and the Belt's history, count
  every account. Disabling one moves no trophy to anybody else.
- Where a disabled account is still named (the Belt's holder, Latest, a record's opponent, a past season's place), the
  page says "a former player".

## Rating and places

- Everyone starts at 1,000 **(owner)**. A win moves up to 32 points from loser to winner: 16 between equals, more for
  beating a higher-rated player, less for a lower-rated one (Elo, K = 32). A draw changes nothing **(owner)**.
- In a game for 3 or 4 the winner gains what a game for 2 against the losers' average rating gives, and the losers share
  that cost evenly **(owner)**; an odd point is the best rated loser's.
- 5 finished games in the season to be ranked **(owner)**.
- Order: rating, then wins, then who got there first. "There" is a player's last change of rating, so a draw never
  loses a tie.
- First, Second and Third get trophies. Last place **(owner)** is the lowest-rated ranked player outside the top three,
  so it needs four ranked players.
- **All Time** is the same rating, never reset. **This Season** restarts each season.
- Win % counts a draw as a game played.
- Favorite deck: the one played most in that table; on a tie, the one played latest **(owner)**.
- A deck's name and icon may be seen by others; its cards never, except by those it is shared with **(owner)**.
- The rings on faces across the app mark this season's places.

## Seasons

- Two calendar months **(owner)**: Dec-Jan, Feb-Mar, Apr-May, Jun-Jul, Aug-Sep, Oct-Nov, by the server's clock (`TZ`,
  see `docs/operations/UNRAID_INSTALL.md`). Every month up to November 2026 is a season of its own and stays so.
- Numbered from the first season with a finished game. The page says "Season 3 Standings" **(owner)**; Past Seasons
  names the months with their years ("December 2026 and January 2027").
- At the end the places are kept for good **(owner)** and everyone starts again at 1,000.

## The Champion's Belt

- It began on 27 October 2026 with the player who had the most wins before then. Beat the holder and you take it. A win
  by the holder is a defense. A draw moves nothing.
- The holder must finish a game every **3 days (owner)**, counted from taking the Belt or their last finished game.
- When they have not, it passes to the best rated other player who finished a game in the 3 days before that moment
  **(owner)**. One game this season is enough to receive it.
- If nobody did, the holder keeps it, still due, until others finish a game. Then it passes to the best rated of those
  active in the last 3 days.
- An overdue holder who still has it when they next play is playing for it: a win is a defense, a loss hands it to the
  winner.
- Earlier history stays as it was made **(owner)**. Before 28 December 2026, 07:00 UTC (`Belt.PLAYING_FROM`) it went to
  the season's best rated other player, however long ago they had played. For a holder last active before 4 December
  2026 (UTC) the limit is 7 days, and never later than 7 December.
- The holder's small Belt picture shows beside their name in the Players list, rooms, chat and the game **(owner)**.
- The Lobby reminds the holder from one day before it is due.
- An administrator can reset the Belt (RESET must be typed): from then nobody holds it, and the next game's winner takes
  it. The reset is saved as a dated row and no game is removed, so the Hall still works out the same past from the saved
  games **(owner)**.

## Badges

48 badges, 12 in each tier **(owner)**. Each is a symbol drawn in the page; the ring is gold for Legendary, violet for
Epic, silver for Rare, bronze for Common, and the tier is also written in words **(owner)**.

| Legendary | How |
|---|---|
| Belt Holder | holds the Belt now |
| Season Champion | finished a season first |
| Flawless | won without losing a life |
| Nemesis | beat the same player 5 times in a row |
| Iron Wall | 3 defenses in one reign |
| Against the Odds | won after two or more mulligans (5 cards) |
| Back from the Brink | won after falling to 3 life or less |
| Perfect Season | no loss in a finished season of 5 games or more |
| Grand Slam | won with a one-color deck of each of the 5 colors |
| Dynasty | won 2 seasons |
| Clean Sweep | beat every other ranked player in one finished season |
| Infinite | 100 damage dealt or 100 life gained in one game |

| Epic | How |
|---|---|
| Speed Demon | won by turn 5, this season |
| Giant Slayer | beat the season's leader, as the board shows them, this season |
| Loyal | 10 wins with one deck |
| Library Burner | won by emptying the opponent's library |
| Haymaker | 15 damage in one turn |
| Spellslinger | 5 spells in one turn |
| Deck Master | won with 5 decks |
| Alternate Ending | won through a card that says you win the game |
| By a Thread | won with exactly 1 life |
| Pacifist | won without attacking |
| Board Wipe | 5 creatures died at once (everybody in the game earns it) |
| Mana Screwed | won with 2 lands or fewer |

| Rare | How |
|---|---|
| On Fire | 3 wins in a row, now |
| Podium | finished a season in the top 3 |
| Upset | beat a player rated 100 or more above you at the time |
| Fountain of Youth | reached 40 life, or 60 in Commander |
| Overkill | won with an opponent at -10 or below |
| Usurper | took the Belt from its holder |
| Peacemaker | drew a game |
| Venomous | won with poison counters |
| Domain | all 5 basic land types on the battlefield at once |
| Hat-Trick | 3 wins in one day |
| Old Rivals | 25 games against the same player |
| Blackjack | exactly 21 damage dealt in a game |

| Common | How |
|---|---|
| First Blood | first win |
| Regular, Veteran, Centurion | 10, 25, 100 games: one badge that levels up |
| Night Owl | finished a game between midnight and 5 a.m., server time |
| Iron Man | 5 games in one day |
| Wooden Spoon | finished a season in Last place |
| Never Conceded | 10 games and no concession |
| Marathon | won a game that reached turn 20 |
| Swarm | 10 tokens in one game |
| Mono Mage | won with a one-color deck, as it was played |
| Life to Spare | won with 30 life or more, or 50 in Commander |
| Generous | shared a deck with another player |
| Mana Flooded | won with 12 lands or more |

- **Come and go:** Belt Holder and On Fire are "right now". Speed Demon and Giant Slayer last the season. Never
  Conceded goes with the first concession, and Generous when the only share is taken back. All others are kept once
  earned **(owner)**.
- **A game keeps its deck (owner):** the deck's id and colors, as played, are saved with each seat as the game starts.
  Renaming, updating or deleting the deck later changes no badge. Games from before this was saved (V063) got the id of the deck
  they still pointed at; their colors are read from the deck as it is now.
- Badges from a game's numbers (life, damage, lands and so on) use only what both players could see. Games saved before
  those numbers existed do not count for them.

## Records

18, all time, from played-out games only: fastest win, longest win streak, longest game (turns), longest game (time), most
decks won with, most games played, most wins in a season, highest rating ever, biggest upset, longest Belt reign, most
Belt defenses, most damage in a game, most damage in a turn, highest life, closest call, most life gained, most spells in
one turn, biggest army. A tie stays with whoever set it first, except in Longest win streak and Most decks won with,
where it is settled by account. A reign's length counts conceded games, as the Belt does.

**Commander games count for everything, and keep their own best for 5 records (owner):** fastest win, longest game (turns
and time), most damage in a game and highest life. Commander starts at 40 life, so neither kind of game could fairly hold
the other's. Those 5 stand in a group of their own, headed Commander, once a Commander game has been played out.

## When it is worked out

- The server reads the finished games once and keeps them until something they are counted from changes. `HallCache`
  lists what does. A game's result drops them before anybody is told; a new name or picture does not.
- One look a minute (`StandingsDesk`) tells open lobbies when a season ended, the Belt fell due, or `arena-admin`
  switched an account.

## The page, top to bottom

1. Title, with your place on the right. Then the Belt beside the season's podium: Second, First (tallest), Third, Last.
   Under it, when trophies are handed out.
2. **Leaderboard**, full width: five players show, headings and empty lines not counted, and the rest scroll under a
   fixed header **(owner)**. Players with under 5 games have full rows under "Playing Their Way In". Up and down marks
   compare with a day ago. "How Rating Works" explains it.
3. **Records box**, short, scrolling inside **(owner)**: Records, Rivalries (the 5 most played), Latest (8), Past Seasons,
   all as cards, every record shown **(owner)**, Commander's own 5 under the others. Below, Your Rival as one small pill.
4. **Badges** in four sections. Filters: Everyone's, Mine, Still to Earn. In a section: yours, newest first; then the
   closest to earned; then the rest.

- Every badge and every holder's face is shown, overlapping to fit, never "+3" **(owner)**. A holder the Hall names
  nowhere else has the default face.
- A row's badges are one Tab stop; the arrow keys move between them, each showing its note **(owner)**.
- Account shows your badges at the Hall's size, so all 48 fit the page **(owner)**.
- The Hall is one read, kept for the tab, and read again when a finished game changes the standings.
- Medallions use no CSS filter: WebKit on Linux stalled on it (`hallNoFilter.test.ts`).
