"""Is the card you put on top the card you draw next?

PHASE_06 §6.50, AGENTS TEST-011.

    python -I scripts/lab/check-library-order.py <worker.jar> <res-root> [trace.jsonl]

Brainstorm draws three and puts two back on top of your library,
and which of them you draw next turn is the whole card. The
ordering reaches the adapter as a list to be sorted; getting the
sort right and then handing it back the wrong way round draws the
other card, every time, and nothing anywhere says so. Forge's own
AI controller carries the comment that makes this a trap:

    Cards going to the top of a deck are returned in reverse order.

So "orderMoveToZoneList was asked 57 times" is not evidence. This
answers it with a named card and then watches the hand:

  1. the question asks which card to draw first (once "which goes
     closest to the top") -- answer it
  2. wait for that player to draw exactly one card
  3. it has to be the card that was put on top

Exactly one, because a Brainstorm draws three at once and which of
those was on top is then unknowable. Draws of three are skipped
rather than guessed at.

A deck of Islands and Brainstorms, so nothing else moves cards
between zones and the only ordering question is this one. It stops
after five orderings were each followed by a single draw.

It plays through the Lab harness (lab.Game) and writes its trace to the
path given, as the Mechanics Lab job passes one, so the whole-game checks
over the Lab's traces read this game too (2026-12-06; until then it drove
the worker itself and wrote none).

Exit 0 when every draw was the card put on top, 1 when one was not, 2
when no ordering was followed by a single draw.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import Game, verdict  # noqa: E402

JAR, RES = sys.argv[1], sys.argv[2]
TRACE = sys.argv[3] if len(sys.argv) > 3 else None
# luck: 25 Brainstorms in 65 cards over up to 60 turns; the check counts draws, not one dealt card
DECK = [("Island", 40), ("Brainstorm", 25)]
WANT = 5

hands = {}          # seat -> set of card ids currently in hand
expecting = {}      # seat -> (id, label) put closest to the top
results = []        # (expected label, drawn label, ok)
st = {"skipped": 0, "asked": 0}


def watch(g):
    """After every snapshot: did a seat waiting on its top card draw exactly one?"""
    for seat, state in g.state.items():
        hand = {card.get("id"): card for card in state.get("hand", []) or []}
        before = hands.get(seat)
        if before is not None and hand.keys() == before.keys():
            continue
        hands[seat] = hand
        pending = expecting.get(seat)
        if pending is None or before is None:
            continue
        gained = [cid for cid in hand if cid not in before]
        if len(gained) == 1:
            drawn = hand[gained[0]]
            label = f"{drawn.get('name')} ({gained[0]})"
            results.append((pending[1], label, gained[0] == pending[0]))
            expecting.pop(seat)
        elif len(gained) > 1:
            # A Brainstorm drew three at once; which was on top
            # is not knowable from this.
            st["skipped"] += 1
            expecting.pop(seat)
    return len(results) >= WANT


def policy(g, frame):
    options = frame.get("options", [])
    labels = g.labels(frame)
    seat = frame["authorisedSeat"]
    if frame.get("kind") == "orderMoveToZoneList":
        st["asked"] += 1
        prompt = frame.get("prompt") or ""
        if ("closest to the top" in prompt or "want to draw" in prompt) and options:
            # Take the LAST option offered, not the first: the
            # first would also be the answer of an
            # implementation that ignores the choice entirely.
            pick = options[-1]
            # The option id is TYPED for its question --
            # "order:card:12" -- while a snapshot names the same
            # card "card:12". Comparing them raw reported five
            # correct draws out of five as failures.
            expecting[seat] = (str(pick.get("actionId")).replace("order:", "", 1), labels[-1])
            return pick["actionId"]
        return options[0]["actionId"] if options else None
    lands = [o for o, label in zip(options, labels) if "Play land" in label]
    casts = [o for o, label in zip(options, labels)
             if "Play land" not in label and "Add {" not in label]
    pick = lands[0] if lands else (casts[0] if casts else None)
    return pick["actionId"] if pick else None


g = Game(DECK, DECK, jar=JAR, res=RES, trace=TRACE)
g.run(policy, until=watch, max_turn=60)
if g.ended:
    print("game ended:", g.ended.get("outcome"), "turn", g.ended.get("turn"),
          "stubs", g.ended.get("stubsReached"))

print(f"\norderings asked: {st['asked']}, draws of more than one skipped: {st['skipped']}")
print("\nput closest to the top -> next card drawn")
wrong = []
for expected, drawn, ok in results:
    print(f"  {expected:<28} -> {drawn:<28}{'' if ok else '  <-- not the one put on top'}")
    if not ok:
        wrong.append((expected, drawn))

verdict({"orderings": st["asked"], "draws compared": len(results)},
        [f"{len(wrong)} of {len(results)} draws were not the card put on top: {wrong}"] if wrong else [],
        f"all {len(results)} draws were the card put closest to the top",
        None if results else "no ordering was followed by a single draw")
