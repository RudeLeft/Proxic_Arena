"""Cards put on the bottom "in any order" go where the window said.

Maintenance, owner 2026-12-07 ("Test and fix"). AGENTS TEST-011.

    python -I scripts/check-bottom-order.py <worker.jar> <res-root> [trace.jsonl]

Erratic Explosion reveals cards from the top of your library until a
nonland card, then "put the revealed cards on the bottom of your library
in any order". Forge asks that order through orderMoveToZoneList with a
library destination that is NOT the top and NOT a Dig (DigUntil,
RevealedLibraryPosition -1), the path Teferi's Puzzle Box, Mindmoil,
Terminus, Hallowed Burial, Fathom Trawl and Goblin Machinist take too.

Alice's library is small and dealt: lands, then Lightning Bolt at the
bottom. She casts Erratic Explosion with three lands, so it reveals her
whole library and puts all of it back on the bottom in the order she
picks -- after that, her library IS those cards, and the next card she
draws is whichever ended highest. She picks the Bolt FIRST.

The window (the order tray, battlefield/CardTrays.tsx) reads the
question's `arrange`: {"to": "bottom", "first": "bottom"} says "1 goes to
the very bottom", anything else "1 ends up nearest the top". The check:

  words     the question's prompt and the tray's `first` say the same
            end for the first pick
  outcome   the next card Alice draws is the Bolt exactly when the
            window said her first pick ends nearest the top
  Forge's   the first pick goes to the very bottom (Forge's own human
  end       controller, and the question's "closest to the bottom"),
            so the card placed last is the next one drawn. Until
            2026-12-07 the first pick ended highest and the tray said
            "1 ends up nearest the top"; the question said the bottom

Exit 0 when both held, 1 when one did not, 2 when the moment was never
reached.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import DEFAULT, Game, verdict  # noqa: E402

JAR, RES = sys.argv[1], sys.argv[2]
TRACE = sys.argv[3] if len(sys.argv) > 3 else None
# Thirteen cards: the opening hand and six draws. A Lab game only; Arena's
# own deck rules are the server's, not the worker's.
ALICE = [("Mountain", 11), ("Erratic Explosion", 1), ("Lightning Bolt", 1)]
BOB = [("Mountain", 60)]
DEAL = {1: {"hand": ["Erratic Explosion"] + ["Mountain"] * 6,
            "top": ["Mountain"] * 5 + ["Lightning Bolt"]}}

st = {"cast": False, "asked": None, "picked": [], "pickedIds": [], "offered": None, "hand": None, "drawn": None,
      "turn": None}


def watch(g):
    """After the ordering: the first single card added to Alice's hand."""
    hand = {c.get("id"): c for c in g.state.get(1, {}).get("hand", []) or []}
    before = st["hand"]
    if st["asked"] is None or before is None:
        return False
    gained = [cid for cid in hand if cid not in before]
    if len(gained) == 1 and st["drawn"] is None:
        st["drawn"] = {"id": gained[0], "name": hand[gained[0]].get("name")}
        return True
    if len(gained) > 1:
        st["drawn"] = {"many": [hand[c].get("name") for c in gained]}
        return True
    return False


def policy(g, f):
    kind, seat = f.get("kind"), f["authorisedSeat"]
    if kind == "orderMoveToZoneList" and seat == 1:
        options = f.get("options", [])
        if st["asked"] is None:
            st["asked"] = {"prompt": f.get("prompt"), "arrange": f.get("arrange"),
                           "labels": g.labels(f)}
            st["hand"] = {c.get("id") for c in g.state.get(1, {}).get("hand", []) or []}
            st["offered"] = [str(o.get("actionId")).replace("order:", "", 1) for o in options]
        # The Bolt first; then whatever is first of the rest.
        pick = next((o for o in options if (o.get("label") or "").startswith("Lightning Bolt")), None) \
            or (options[0] if options else None)
        st["picked"].append(pick.get("label") if pick else None)
        st["pickedIds"].append(str(pick.get("actionId")).replace("order:", "", 1) if pick else None)
        return pick["actionId"] if pick else None
    if kind == "chooseSpellAbilityToPlay" and seat == 1:
        land = g.play_land(f)
        if land:
            return land
        if not st["cast"] and len(g.untapped_lands(1)) >= 3:
            cast = g.option(f, name="Erratic Explosion", zone="hand", land=False)
            if cast:
                st["cast"] = True
                st["turn"] = g.turn
                return cast
        return None
    if kind == "chooseTargetsFor" and seat == 1:
        bob = next((o["actionId"] for o in f.get("options", []) if "Bob" in (o.get("label") or "")), None)
        return bob or DEFAULT
    return DEFAULT


g = Game(ALICE, BOB, jar=JAR, res=RES, trace=TRACE, deal=DEAL)
g.run(policy, until=watch, max_turn=16)
found = {"castOnTurn": st["turn"], "asked": st["asked"], "picked": st["picked"], "drawnNext": st["drawn"],
         "stopped": g.stopped_badly()}
if g.stopped_badly():
    verdict(found, [g.stopped_badly()], "")
if not st["asked"] or not st["drawn"] or "many" in st["drawn"]:
    verdict(found, [], "", inconclusive="Alice never put cards on the bottom and then drew one card")

problems = []
arrange = st["asked"].get("arrange") or {}
prompt = st["asked"].get("prompt") or ""
if arrange.get("to") != "bottom":
    problems.append(f"the tray should say these go to the bottom: {arrange}")
window_bottom = arrange.get("first") == "bottom"     # the tray: "1 goes to the very bottom"
prompt_bottom = "bottom" in prompt and "top" not in prompt
if window_bottom != prompt_bottom:
    problems.append(f"the question says {prompt!r} but the tray's first pick is {arrange.get('first')!r}")
bolt_on_top = st["drawn"].get("name") == "Lightning Bolt"
# Forge's rule (PlayerControllerHuman.orderMoveToZoneList): the first pick
# goes nearest the chosen end -- here, the very bottom. Then the card never
# picked (the last, placed for her) ends highest: the next one drawn.
if not window_bottom:
    problems.append(f"the first pick should go to the very bottom, as Forge has it: the tray says {arrange}")
last = [x for x in (st["offered"] or []) if x not in st["pickedIds"]]
if window_bottom and last and st["drawn"].get("id") != last[0]:
    problems.append(f"the card placed last ({last[0]}) should end highest and be drawn next: drew {st['drawn']}")
if window_bottom and bolt_on_top:
    problems.append("the window said the first pick (Lightning Bolt) goes to the very bottom, "
                    "and it was the next card drawn")
if not window_bottom and not bolt_on_top:
    problems.append("the window said the first pick (Lightning Bolt) ends nearest the top, "
                    f"but the next card drawn was {st['drawn'].get('name')}")
verdict(found, problems, "the first pick went where the window said, and the question says the same end")
