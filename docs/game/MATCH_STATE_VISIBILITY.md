# Match state visibility

What each player is sent, and why. **Forge decides what a player may see; nothing here substitutes a simplified rule**
("hand hidden, battlefield visible" is the version AGENTS HID-002 forbids). The two exceptions, where the worker remembers
what a player already saw, are named below.

Code: `ViewerSnapshot.java`, `MatchController.java` and the worker's `game/hidden/` folder
(`forge-worker/src/main/java/net/barnflix/proxic/worker/`). Every field is in `protocol/README.md`.

## Where visibility is decided

In the **worker**, per viewer, from Forge's own view layer (`CardView`/`PlayerView`, the layer Forge's own clients use). The
server never re-filters a player's snapshot; it only adds picture addresses for the cards sent. A card a viewer may not see
is **never sent**, not even blanked.

Two Forge checks are asked for every card, for every viewer, and a name or picture is read only when both pass:

```text
canBeShownTo          zone-level -- true for everything on the battlefield
canFaceDownBeShownTo  identity-level -- the only thing that governs a
                      face-down permanent
```

Neither is enough alone: the zone check alone leaks a face-down creature's identity, and trusting the name alone blanks a
face-down card for its own controller. The one exception is a face-up card the worker passes as shown to that viewer (a
reveal tray, an action report; below), which is named without them.

A card that fails is sent as `known: false`, name "Face-down", kind "unknown" or the rules-public face-down
characteristics, and no `art`, `face`, `faces` or `printing`.

## Hands

- **Your hand:** every card, with identity and picture.
- **Another player's hand:** a count only (`handCount`), **unless Forge lets you see it:** you control that player
  (Mindslaver), or an effect plays with hands revealed. Those cards arrive in `otherHands` with the owner's seat, and only
  those.
- **A hand you were shown once** (Peek, Duress): its cards stay face up in `otherHands` (`seen: true`) while every card that
  left was one everybody saw leave. The first that leaves in a way the viewer can't be sure of (played face down, foretold,
  put back, a card played after an unseen draw) closes it: `otherHands` is empty of that look, and `seenHands` carries the
  list as it was seen and, in `since`, what everybody at the table saw. Closing does not depend on which card it was. Never
  in the public view. The worker keeps this (`SeenHands`), because Forge does not remember a look once it ends.
- A player's sideboard stays theirs while somebody else answers for them (Mindslaver, Opposition Agent). Its cards are never
  offered, named or shown to the player in control, although that player does see the hand.
- A hidden card that leaves the other player's hand is always drawn leaving from the middle of their fan, worked out from
  the hand count alone. The page is never told, and never shows, which of the hidden cards it was.

`scripts/traces/check-hidden-hands.py` checks every Mechanics Lab game round by round: every string that is a card id, under
any key. `scripts/lab/check-seen-worlds.py` plays the same game with another hidden card and compares, line by line,
everything sent to the player who looked and to the spectators.

## A card's id

In the game a card keeps one id for the whole match, across zones, so an id is a handle on the card wherever it goes. Two
steps keep that from telling a viewer too much.

**1. A hidden card's id is never sent** (`HiddenIds`). No snapshot carries the id of a card now in a zone hidden from its
viewer, under any key: every library, and every hand and sideboard but the viewer's own, less what Forge shows in
`otherHands` or `libraryTop`. The board's lists never hold one; the history sent with them could (the round's `moves`, the
last 24 `payments`, `rolls`, `action`, `damage`, the play log), so the worker strips it per viewer as the round is sent.

- The name and the place stay: they were public. The id goes. A move loses `why`, `into` and `spent` with it; its
  `last` size stays, public from the board. A mana says it came from "unseen".
- A card Forge revealed to the viewer (Goblin Ringleader's four) stays in the `reveal` tray under a stand-in id,
  `revealed:N:I`, as `action` cards do.
- A stack entry's `source` does not count as the card on view (Sensei's Divining Top can be back in the library under its own
  ability). A "(N)" id inside Forge's own text (a stack entry's `description`) is cut out too for a hidden card
  (`HiddenIds.BOARD`, `HiddenIds.untext`).
- A card that no longer exists (a token gone from the battlefield) is in no hidden zone and keeps its id.
- The page pairs a move without a card with the card gone from the board it drew before, so a Bolt bounced to the other
  player's hand still flies there as a back (`withLeavers` in `fromSnapshot.ts`).

**2. A card that comes out of a hidden zone may get a new number for that viewer** (`WireIds`), used under every key for as
long as the card stays in sight. It does when:

- the viewer may not know what it is (it arrived face down); or
- it left a hand, and the viewer has been sent its id before: they looked at that hand, or had watched the card go there. So a
  spell bounced to a hand and cast again can't be told from another copy, and a face-down creature can't be matched with a
  card shown in the hand before. A card shown in a look (`seen`) already goes by such a number, and keeps it when it leaves
  in a way the viewer can be sure of.

A card that leaves a hand the game is showing the viewer (Telepathy, Mindslaver) keeps its id: they watch it go. Any other
card keeps its id too, so a card that comes out of a library face up has the number it had if it was in sight earlier.

The worker turns the number back when the page answers with it, and refuses an id the viewer was never sent, because trying
ids would tell which card lies face down. What the frame still says of the card's earlier life in sight (a payment, a roll, a
report's link, a move) loses its id. A face-down card turned face up keeps its number: it is the same object.

**What the server and the page keep makes no difference:**

- `payments` and `rolls` go to a page once (protocol `kept`), always as a run of the seat's own whole list as the worker
  stripped it. An entry whose id was stripped after it was sent no longer matches what the page holds, so the list is sent
  again, stripped.
- A page that asks is sent each board as a `MATCH_DELTA`: what changed since the board that connection was last sent. A delta
  is made from two boards only, the connection's own last board and its new one, each the seat's own view as the worker
  stripped it (for a spectator, the public view). **A delta may name a card id only if the seat's previous view or its new
  view names it.** No other seat's board, and nothing of the game's, is an input.
- The gate: in the Lab, `scripts/traces/check-deltas.py` rebuilds every seat's and the public stream and holds the id rule,
  then every hidden check reads the rebuilt boards and must say what it said over the worker's. In every browser game the
  test-only `whole` beside each delta is compared with what the page rebuilt.

## Libraries

**A snapshot's library is a count,** for every player including the owner, plus two lists of top cards:

- **`libraryTop`, decided by Forge:** the top card, sent to a viewer Forge's `CardView#canBeShownTo` lets see it: every player
  under Courser of Kruphix or Future Sight, its owner alone under Bolas's Citadel or Vizier of the Menagerie
  (`LibraryTops`). Nobody else is sent it, and the list is absent when there is none.
- **`knownTop`, decided by the worker** (an exception to HID-002, the owner's choice): the cards the owner put on top in an
  order they chose. Forge hides a library card from its owner again once a look ends, so the worker keeps it from that
  player's own answers: Brainstorm's put back, a scry or surveil kept on top, a look-and-reorder (`Ordering.knownOnTop`,
  `KnownTops`). Never when another seat answers for the player, never for another player's cards. It is sent in the owner's
  own snapshot only (`SeenCards.addKnownTop`), never the other seat's and never the public view's, each card under a
  stand-in id ("known:SEAT:I"), and only while those cards are exactly the library's top cards: a draw pops the first; any
  other card moved into or within that library, or a shuffle, forgets it. Checks: `KnownTopsTest`,
  `scripts/lab/check-known-top.py`, `scripts/traces/check-hidden-tops.py`.

  Known limit: a new choice about the top of your library replaces what was remembered below it. A scry of 1 kept on top of a
  known pair remembers only that one card.

Otherwise a library card is named only where Forge shows it to one player: the options of a search or a scry (sent only to the
player asked), a reveal tray, and an `action` report, which names a card going to a library only to a reader who owns it or
saw it revealed. A card of your own library that the other player looked at and left there (Jace, the Mind Sculptor) is a
plain back to you. A card a shuffle mixed in is said to be "shuffled" in, never on top or on the bottom. A searched card is
followed by id from the library to its destination. Check: `scripts/lab/check-hidden-places.py`.

## Reveals and reports

**A reveal tray** (`reveal`). When Forge reveals cards to a player ("look at the top card", "reveal your hand", a tutor's
reveal), the worker turns Forge's own `reveal` call into a tray for that player only, the cards face up. The title is in our
own words, built from Forge's message (`Reveals.java`, `EngineWords.revealTitle`): "<card> revealed cards from your library",
and "Looking at ..." only when Forge sent none. A reveal with no tray, before a game has begun, is only logged. A look that
comes before a question (Delver of Secrets) reaches the player before it.

**A report** (`action`): who did it. When a spell or ability searches a library, looks at or reveals its top cards, reorders
it, scries, surveils, puts cards from a hand on top, looks at a hand, makes a player discard or mills, the snapshot of every
seat but the one that made the choices carries: `by` (the seat that acted), `source` (the card), `said` (the whole action in
THAT reader's words: "Pat searched their library, putting a card into their hand."; for Mind Rot, the caster reads "Pat
discarded Savannah Lions and Shock.") and `cards`.

- A card is described face up only when the reader may know it: their own card, a card now in a public zone, or one Forge
  revealed to them. Otherwise it is `faceDown: true, known: false` with no name. Ids are `action:<n>:<i>`, never a card's own
  (`ActionReports`, `scripts/lab/check-who-did-it.py`). `stamp` orders it against `reveal`: the newer is shown.
- The seat that made the choices (the actor; for a discard the target chooses, the target) is sent no `action` for it, and
  Forge's reveal to it during that effect is not a `reveal` (`WhoChooses.choosingNow`): it saw the cards in its own question.
- A report is read from the game once for each reader, the first time it is told, and that text and those cards are kept while
  its window is open. Never read an open report again from the game: it would follow its cards into places the reader can't
  see (a card shuffled away and then drawn). Only the link to the card on the reader's own board, and the place of a fizzled
  spell still leaving the stack, are read afresh.
- **The link to the table** (owner's choice): each report card the reader may identify carries `table`, that card's own id, so
  pointing at it lights the card without matching by name (PROTO-001). It is kept ONLY while the same snapshot's board lists
  show that card (`HiddenIds.keepTableLinks`: battlefield, hand, otherHands, casting, graveyard, exile, command, libraryTop,
  the viewer's own sideboard and the companions; never the stack, never a hidden zone), then stripped again by
  `HiddenIds.strip` like any id. Checks: `TableLinksTest`, `check-hidden-tops.py`.

**No notice is sent.** Coin flips, chosen values, a game restart and ante cards are reports; the ante report goes to that
deck's owner alone (`TurnReports#releaseAnte`, `ReportBook` onlyFor). The board's `notices` list stays on the wire, always
empty.

## Face-down objects

A morph cast face down (Willbender; `scripts/lab/check-face-down.py`, `frontend/e2e/match-face-down.spec.ts`):

- its **controller** sees the real name, marked face down;
- the **opponent** sees "Face-down", `known: false`, and only what the rules make public: a 2/2 creature with its damage,
  counters, combat state and tapped state, the face-down characteristics and never the real card's;
- when it is turned up, both see the real card **under the same id**.

A face-down card in exile stays "Face-down" the same way.

- Whether a returned card was public is judged by the move as it happened, never by the card as it is now: back in a hand it is
  a new, face-up object, so asking the card names a card that was exiled face down (Bottled Cloister, Necropotence).
- Forge often exiles a card first and turns it face down afterwards, so a name noted during the move must be dropped again
  before the play log is sent.
- The line that says why an ability triggered leaves the cause out when it would name a hidden card: one that is face down, or
  one now in a hand or library that came from a zone the other player cannot see.
- A card the viewer may not identify carries only the states and keywords on the public list. A new card state counts as
  private, and the hidden-information check fails, until someone decides it is public and adds it to the list. Its keywords
  never include the one that turns it face up (Morph, Megamorph, Disguise).
- A pile card a viewer may not identify is marked usable for a public reason only (an effect lets a player play it, or it was
  foretold or plotted), even when it turns out to be a land that can't be cast. Leaving it out would tell the viewer what it
  is.
- While a spell is still being cast it is face down to everyone but its caster, so each mana paid tells the others only its
  color and where it came from, and a color picked to fit the cost is told as colorless. The cost, what is still owed and the symbol each mana paid go to the payer alone.

## Private decisions

A `DECISION_REQUEST` goes only to the player Forge is waiting on; the opponent is told nothing about what is being asked, not
even on reconnect. Option labels may name cards from a hidden zone (a library search, a scry) because they go to that player
alone.

- The waiting line and its ring may name only what everyone can see: the resolving stack entry, a face-up card on the
  battlefield, or the spell being cast. The worker never sets the public subject (`about.seen`) for a card in a hand or a
  face-down card, and the server passes on only those shapes.
- Attackers and blockers being picked are private until they are sent. Forge already records them while the player is still
  choosing, so the worker takes them out of every other viewer's board (the card's attacking or blocking flag and the combat
  entry) until the declaration is done; the declaring player's own board shows them (owner's choice).
- When another player chooses a spell's modes (Library of Lat-Nam), the option ids name the card only if that player controls
  it or it is face up on the battlefield, in a graveyard, in exile or in the command zone; otherwise the id is just `mode:N`.
  Forge asks for modes while the card is still in the caster's hand, so naming it would give away a hidden card.
- **Naming a card:** the question lists the cards its player may click to name (`arrange.name.objects`): only cards that player
  can already see (on the battlefield, in a graveyard, face up in exile) whose names the effect allows. A face-down card, a
  hand or a library is never listed. The names and type lines a search returns are Forge's card data for every card in Magic,
  not game state.

## Current characteristics

Everything describing a card is Forge's **current** state, after every continuous effect: name and face, types,
power/toughness, keywords, counters, attachments, controller. Under Humility a Serra Angel is a 1/1 with no keywords; under
March of the Machines a Mind Stone is a 2/2 artifact creature; Mind Bend turns forestwalk into islandwalk
(`scripts/lab/check-characteristics.py`, `check-text-effects.py`). Nothing is derived from printed text.

A card with several faces carries `face` (Forge's state name) and `faces`; a Room is named for its unlocked door(s); a mutated
creature is one object.

## Player and global state

Public, to everyone:

- life, and hand, library and graveyard counts;
- every counter Forge keeps on a player (poison, energy, experience, rad...);
- designations (monarch, initiative, the city's blessing); the command zone (emblems, the Ring, a dungeon **with the room its
  marker is in**); how many times the Ring has tempted a player; completed dungeons; day/night (Forge's own `isDay`). The
  Ring-bearer is marked on its card for both players. Forge's internal effect pieces are not shown as command-zone cards;
- "prevent the next N" waiting on a player (`preventNext`);
- who controls a player under Mindslaver (`controlledBy`, and `controlledFrom`, the card's id, stripped like any id once that
  card is hidden);
- how cool a player is (`coolness`, Rainbow Dash's score);
- for a player who lost to a card, that card's name (`lostTo`, Pact of Negation) and whether by a cost not paid (`unpaid`);
- what each player did this turn (`thisTurn`: spells cast, how many cards were drawn but never which, land played, life gained,
  life lost, attacked, a permanent left the battlefield, crime committed);
- how many combat phases still wait this turn (`extraCombats`);
- a player's `states` (can't be targeted, can't lose, life can't change, and the other rules on a player). Each names its card
  only when that card is face up in a public zone (battlefield, graveyard, exile, command, stack), never a card in a hand or
  library, and never a card the game does not link to the state. A card's own words (`says`) go only with its name.

## Match assets

A picture's address follows visibility exactly: a snapshot names a picture (`art`, `crop`, its content hash) only for a card
that viewer may identify, so a hidden card has no reference and there is nothing to ask for
(`docs/architecture/MATCH_ASSET_AUTHORIZATION.md`). The pages load it from `/api/pictures/{sha}`, which any signed-in player
may load and which keeps working after the match (owner's choice). The server does not check who was shown an address; what
protects a hidden card is that its address (a content hash, which cannot be guessed) is never sent to a player who may not
see it.

## The game's numbers

- The numbers saved for badges and records are counted from one seat's boards only (the lowest seat a player holds), so each
  change counts once. The public view can't be used, because it is built only while somebody watches.
- The count reads only what both players can see: never a hand, a library, exile or a face-down card's identity, and it keeps
  no card id. A new number must obey the same limit.

## Kept boards and catch-up

A page that comes back after a stall is sent the boards it missed from the server's kept boards (`SeatReplay.kt`). They are
that seat's OWN boards as the server already sent them (after the worker's `HiddenIds` and the pictures), never rebuilt from
the whole game or another seat's view. A resume reads only the seat's own list (the seat is the session's, never the page's
word), and a spectator's only the public view's. They go through the new connection's own stream, so every delta is made from
two of the seat's own boards. The page learns exactly what it would have if the line had never stalled, only later.

After a longer drop the play log opens at the first missed line, under "While you were away", and holds only the seat's own
lines, up to the board on the table (HID-005). The gate: `check-deltas.py`'s resume pass, then the hidden checks over its
rebuilt traces.

## The play log

The game chat's Play Log tab is written **per seat by the worker** (`PlayLog`), from Forge's events as they happen, never from
Forge's own game log (`GAME_LOG`, which can name hidden cards and goes to the admin game record only).

- Each card in a line is named for a seat only when Forge says that seat may identify it at that moment (both checks, as for
  the board), or when it was public in the zone it just left (a creature bounced to a hand). Otherwise the line says "a card",
  "a face-down creature" ("Bob drew a card"; "Alice cast a face-down spell"). A card Forge revealed to one seat is named in
  that seat's line alone.
- The log asks again at the end of each round about every card it named: a card the game has since turned face down (Hideaway)
  loses its name for a reader who may not identify it. A log line written at the moment of the move is not safe by itself.
- Lines wait in the worker until the next snapshot round and travel in that round's snapshots (`playLog`), each with its
  revision. The page shows a line only once the board on the table is that revision or later, so the log is never ahead of the
  table, even while a board is held on screen (HID-005).
- The server keeps each seat's lines for the match (the last 2,000) and sends them only to that seat's user, whole, on
  (re)connect.

**Spectators' log.** The worker writes one more log, for the public seat (seat 0): each card in a line is named only when Forge
says EVERY player may identify it (both checks, per player, as the public view's board), or when it was public in the zone it
just left. Nothing Forge showed one seat alone (a reveal, a look) is in it, and no line is `private`. While nobody watches, the
worker keeps those lines (the last 2,000) instead of building the public view, and hands them to the first public view built;
ids go through `keepShownIds` and `HiddenIds` with that view, like any snapshot's. The server keeps them as seat 0's own log,
never mixed with a player's, and sends them, whole, to a spectator on connect.

Checks, all in CI: `scripts/traces/check-hidden-log.py` over every Lab trace (every card a line names is one that seat's own
snapshots named; no line points at a card in another seat's hand; every line arrives in its own revision's snapshot),
`scripts/lab/check-play-log.py` from both seats, and for the public log `PlayLogTest` and `scripts/lab/check-spectator.py`.
