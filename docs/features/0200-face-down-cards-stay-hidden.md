# 0200 — Face-down cards stay hidden when they come back

**Status:** **Approved by the owner 2026-12-14** (the fix proposed in the Gate 9 research; worker
only, invisible except that the leak stops, released together with spec 0199). **Built (on main),
not released.** *(2026-12-17, a documentation check: released in 1.101.0.)*
**Follows:** Phase 12 Gate 9, batch 5's defect B5-D1 (`local/notes/phase-12/gate-9/defects-batch5.md`),
researched in `local/notes/phase-12/gate-9/fix-research-rules.md` §1 (B5-D1).

## Why

Bottled Cloister exiles its controller's hand face down at each opponent's upkeep and gives the
cards back at its controller's upkeep. When they came back, the **other player was told which
cards they were**, in two places: the report window ("Alice returned Grizzly Bears and five Plains
to their hand.", with the pictures) and the play log ("Grizzly Bears was put into Alice's hand from
exile"). The other player never saw those cards: they left a hidden hand face down and went back
to a hidden hand. A hidden-information leak (HID-001, release-blocking), live in 1.100.0 in any
game. About 29 cards exile face down and give the cards back to a hand or a library, Necropotence,
Bomat Courier and Memory Jar among them (research §1, "Other cards affected").

Both halves asked "was this card public?" at the wrong moment:

1. **The report window** (`ActionReports.render`) asked the card **as it is now**: back in the
   hand, the engine has made it a new, face-up object, so "was it face up in exile?" was answered
   "yes". The move as it happened (`Move.faceDown`, the moving card's own view) already said
   "face down"; the line did not read it.
2. **The play log** (`PlayLog`) keeps the name of every card that is public where it is
   (`publicNames`), to keep naming a card that leaves a public place. The engine exiles a card
   first and turns it face down **after** the move, so at the move the card was face up in exile
   and its name was kept. The exile line was later blanked (`hideTurnedDown`), but the kept name
   was not, and the move out of exile named the card to everyone.

## What it does (plain English)

Alice's Bottled Cloister gives her six face-down cards back. Bob's report window now says "Alice
returned six cards to their hand." with six card backs, and his log says "A card was put into
Alice's hand from exile" six times. Alice, whose cards they are, still reads their names in her
log. Nothing new is drawn: the backs and the sentence are the existing hidden-card forms. A card
that was face up in exile (Ephemerate's card, a Rest in Peace exile) is still named to both
players when it comes back.

## Built

1. **The report window** (`forge-worker/.../game/ActionReports.java`): a card returned out of exile
   was public as it left only when the move itself was face up (`returnedInSight(from,
   move.faceDown())`), never when the card is face up now. Out of a graveyard it stays public
   (spec 0074, Amendment 1).
2. **The play log** (`forge-worker/.../game/PlayLog.java`): a card face down where it was is never
   named from the kept public name (`moved`, `!view.isFaceDown()`); and when the round's end finds a
   card face down (`hideTurnedDown`), its kept public name is dropped too. Either alone closes this
   leak; both are kept, so a later move of the same card cannot use the stale name either. The log
   still names the card to whoever Forge says may see it now (HID-002): Alice, in her hand.
3. **The Lab** (`scripts/phase12/recipes/groups-5.json`, ZMALL:Exile>Hand, now in CI's `groups-5`):
   the held B5-D1 recipe (Bottled Cloister and Grizzly Bears in Alice's hand; the Cloister exiles
   her hand face down at Bob's upkeep and returns it at hers). Its witness gains `secret`
   (`scripts/lab_groups.py`, `recipe.schema.json`): a card the hidden seat is never told the name
   of -- not on its boards, in its report windows or in its play log -- while the other seat's own
   play log names it (HID-003). `lab_groups.py --self-test` bites it four ways.
4. **The checker** (`scripts/check-hidden-log.py`), for the CI failure below: one narrow exception.

## The CI failure on main (Mechanics Lab 3/4, run 49282133422, 2116167e)

`check-hidden-log.py`: "groups-5-ZMALL_Several_Hand.jsonl:72: seat 2 line 12 names 'Llanowar
Elves', which no snapshot of seat 2 has named" (lines 12-16, 8 problems). **A checker false alarm,
not a leak, and not this leak's family.** Cantankerous Keepers' trigger mills four cards and puts
the Elves among them into Alice's hand, in one resolution: the four Llanowar Elves enter Alice's
graveyard, a public zone (CR 400.2), and leave it before any board is sent. Line 12 ("Llanowar
Elves, Llanowar Elves, Llanowar Elves and Llanowar Elves went from Alice's library to their
graveyard") is named by Forge's own answer at the move, both visibility questions for seat 2 (a
card coming out of a library has no kept public name to fall back on), so Bob was entitled to the
names; lines 13-16 say the same cards went back. The checker only accepts a name some board of
that seat already showed, and none could have.

The exception: a name no board of the seat showed is accepted when, **in the same revision**, a
board names the card whose move **into a graveyard** its `moves` list, and the seat's own `moves`
show a card going into that same graveyard. Graveyards only: a face-down exile is not public, so
B5-D1's log leak is still caught (proof below). Reproduced locally with the main worker, the
unchanged checker flags exactly those 8 lines over the whole groups-5 run and nothing else; the
new one passes it.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0200-A | Play log, both seats: a card exiled face down (moved, then turned down, as the engine does) and returned to its owner's hand is not named in Bob's or the public log, and is named in Alice's | `FaceDownReturn0200Test.theLogNeverNamesAFaceDownExiledCardComingBackToItsOwnersHand` |
| F-0200-B | The guard is narrow: a card face up in exile coming back is still named to both | `FaceDownReturn0200Test.aFaceUpExiledCardComingBackIsStillNamedToBoth` |
| F-0200-C | Report window: the card back in the hand is face up (the question the report used to ask), the move out of exile is announced face down, and `returnedInSight` says not public; face-up exile and the graveyard stay public | `FaceDownReturn0200Test.theReportAsksTheMoveNotTheCardNow` |
| F-0200-D | In a real game: Bottled Cloister's return; Bob's report, log and boards never name Grizzly Bears, Alice's log does | `scripts/check-groups-5.py` ZMALL:Exile>Hand (`secret` witness), CI's Lab list |
| F-0200-E | The same by real clicks on stack B, shot from both seats | `frontend/e2e/match-groups.spec.ts` (batch 5, `PROXIC_GROUP_ONLY=ZMALL:Exile>Hand`), shots below |
| F-0200-F | The Several_Hand false alarm passes; B5-D1's log leak is still caught | `scripts/check-hidden-log.py` over the groups-5 traces (below) |

### As built (2026-12-14)

- **Worker.** `ActionReports.returnedInSight(from, faceDownThere)` replaces the card-now question;
  `PlayLog.moved` ignores the kept public name of a card face down as it moves, and
  `PlayLog.hideTurnedDown` drops it. No engine patch (VEND-001), no frontend change.
- **Worker suite:** 410 tests, 0 failures.
- **Bite (TEST-004, HID-004), unit.** With both PlayLog lines and the `!faceDownThere` test
  removed, `theLogNeverNamesAFaceDownExiledCardComingBackToItsOwnersHand` failed ("Bob's log names
  Alice's returned card: ... Grizzly Bears was put into ...") and
  `theReportAsksTheMoveNotTheCardNow` failed ("a face-down exiled card was public as it came
  back"); restored, all three pass. Either PlayLog line alone keeps the log test green (each
  closes this path on its own).
- **Bite, Lab, each half on its own** (ZMALL:Exile>Hand, a worker jar per case): main's worker --
  WRONG, seat 2's report named Grizzly Bears, a Mountain and four Plains, and its play log named
  Grizzly Bears; the report fix without the log fix -- WRONG, "seat 2 was told 'Grizzly Bears' in
  its playLog", and `check-hidden-log.py` failed on that trace too ("seat 2 line 21 names 'Grizzly
  Bears', which no snapshot of seat 2 has named"); the log fix without the report fix -- WRONG, the
  report's cards; both fixes -- PASS (4 runs). On main's trace `check-hidden-log.py` passed: the
  report window named the card first, so the log leak was hidden behind it.
- **Lab, after the fix:** seat 2's report "Alice returned six cards to their hand." with six backs,
  its log "A card was put into Alice's hand from exile" six times; seat 1's log names Grizzly Bears
  and the rest. The recipe deals a Mountain to Alice's hand and plays it once the cards are back
  (the second deck's four Plains are all on the table, so the held recipe's "play Plains" stalled
  the browser half). Full `groups-5` (the final recipe, this worker): 91 of 91 recipes PASS, no flake. `check-hidden-hands`,
  `-information`, `-log`, `-mulligans`, `-tops`, `check-snapshot-first` and `check-kinds` clean
  over its traces.
- **The checker.** Over the full groups-5 traces (main's checker vs this one): the old checker
  failed exactly the 8 Several_Hand lines and nothing else; the new one passes them; the
  log-only-unfixed worker's Bottled Cloister trace still fails it.
- **Real clicks (stack B, 8081, image rebuilt from this branch; the server container restarted at
  13:19 UTC on a new image, and its `/app/forge/forge-worker.jar` holds `returnedInSight`).**
  `match-groups.spec.ts`, batch 5, `PROXIC_GROUP_ONLY=ZMALL:Exile>Hand`: passed. Shots in
  `local/notes/phase-12/shots/gate-9-groups/` ZMALL_Exile_Hand--{exiled,after}--seat{1,2}.png:
  seat 2's report window reads "RudeLeft · Bottled Cloister -- Returned six cards to their hand."
  with six card backs, each "-> hand"; seat 1 has Grizzly Bears, Memory Jar and the rest back in
  hand, the returned Mountain played, exile 0, and no report window (the player who did it gets
  none, spec 0097). At the exile, both seats show exile 6 under the Cloister with no names.
- **Seen in passing:** the first browser run stalled at the held recipe's "play Plains" (no Plains
  left in the second deck), and the game ran on to turn 57; fixed in the recipe as above.

## Follow-ups

- **Keepers' report under-shows** (seen while judging the CI failure, not a leak): Bob's report
  for Cantankerous Keepers says "Alice milled four cards." with four card backs going to the hand,
  although the cards passed through the graveyard face up and the log names them. Less than Bob
  may see, never more. Trigger: the owner wants mill-and-return reports to show the cards.

## Amendments

None.
