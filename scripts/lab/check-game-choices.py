"""Spec 0245 (Phase 12 Decision 107 S10) -- small game choices, in real two-seat Lab games.

    python -I -X utf8 scripts/lab/check-game-choices.py <worker.jar> <res> [trace.jsonl]     (CI's Lab list: game-choices)
    CHOICES_ONLY=<game,game> plays only those.

  piles      what becomes of two piles, for the player who didn't cast the card: whose hand it is
  tops       a library being searched lays its top card open to nobody; Courser of Kruphix still does
  names      MTG Arena's rebalanced Cauldron Familiar by its real name, marked, beside the printed one

Games and steps are check-worked-cards.py's: strict, a question no step names is a problem.
Exit 0 all right, 1 something is wrong.
"""
import importlib.util
import json
import os
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lab import chosen, verdict  # noqa: E402
spec = importlib.util.spec_from_file_location("worked", os.path.join(HERE, "check-worked-cards.py"))
worked = importlib.util.module_from_spec(spec)
spec.loader.exec_module(worked)
lands, turn, STACKED, DONE = worked.lands, worked.turn, worked.STACKED, worked.DONE
ONE, MANY, AIM, PILE = worked.ONE, worked.MANY, worked.AIM, "chooseCardsPile"
GAMES = {}


def game(name, seat1, seat2, steps, max_turn=3):
    GAMES[name] = (seat1, seat2, steps, max_turn)


def says(want):
    """The piles window says exactly this of what becomes of them (None: nothing)."""
    def check(_game, frame):
        got = (frame.get("arrange") or {}).get("says")
        return None if got == want else f"{frame['kind']} to seat {frame['authorisedSeat']} says {got!r}, not {want!r}"
    return check


def own(_game, frame):
    got = (frame.get("arrange") or {}).get("says") or ""
    return None if "your hand" in got else f"the caster's own window says {got!r}"


def tops(want):
    """Whose library shows its top card to each seat; open to one, it is open to all (`public`)."""
    def check(g, _frame=None):
        for seat in (1, 2):
            got = sorted(c["seat"] for c in g.state[seat].get("libraryTop") or [] if c.get("public"))
            if got != want:
                return f"seat {seat} is shown the top card of libraries {got}, not {want}"
        return None
    return check


ISLANDS, FOREST = dict(battlefield=lands(6, "Island"), fill="Island"), dict(battlefield=["Forest"], fill="Forest")
# Spec 0258 item 18 (Decision 125): with one player who can split or choose, the card has said who, so
# Forge's "Chooser:" is not asked; the splitter is asked straight away ("Divide cards into two piles").
HIS = "Alice puts one pile into their hand and the other into their graveyard."
THAT = "Alice puts that pile into their hand and the other into their graveyard."
game("fact-or-fiction", {**ISLANDS, "hand": ["Fact or Fiction"]}, FOREST,
     [("do", 1, "Fact or Fiction"), STACKED, ("ask", 2, MANY, None, says(HIS)), ("ask", 1, PILE, 0, own), DONE, turn(2)])
game("unesh", {**ISLANDS, "hand": ["Unesh, Criosphinx Sovereign"]}, FOREST,
     [("do", 1, "Unesh, Criosphinx Sovereign"), STACKED, ("ask", 2, MANY, None, says(HIS)), ("ask", 1, PILE, 0), DONE, turn(2)])
game("steam-augury", dict(hand=["Steam Augury"], battlefield=lands(3, "Island", "Mountain"), fill="Island"), FOREST,
     [("do", 1, "Steam Augury"), STACKED, ("ask", 1, MANY, None, own), ("ask", 2, PILE, 0, says(THAT)), DONE, turn(2)])
game("do-or-die", dict(hand=["Do or Die"], battlefield=lands(2, "Swamp"), fill="Swamp"),
     dict(battlefield=["Grizzly Bears", "Runeclaw Bear"], fill="Forest"),
     [("do", 1, "Do or Die"), ("ask", 1, AIM, "Bob"), STACKED, ("ask", 1, MANY, None),
      ("ask", 2, PILE, 0, says("All creatures in the pile you choose are destroyed. They can't be regenerated.")), DONE, turn(2)])

AGENT = dict(battlefield=["Opposition Agent", "Swamp", "Swamp"], fill="Swamp")
TUTOR = dict(hand=["Demonic Tutor"], battlefield=["Swamp", "Swamp"], fill="Swamp", also={"Grizzly Bears": 4})
SEARCH = [turn(2), ("do", 2, "Demonic Tutor")]
game("agent-searches", AGENT, TUTOR, [*SEARCH, ("ask", 1, ONE, "Grizzly Bears", tops([])), DONE, turn(3)], 4)
game("agent-searches-courser", AGENT, {**TUTOR, "battlefield": ["Swamp", "Swamp", "Courser of Kruphix"]},
     [*SEARCH, ("ask", 1, ONE, "Grizzly Bears", tops([2])), DONE, ("check", tops([2])), turn(3)], 4)
game("own-search", {**TUTOR}, FOREST, [("do", 1, "Demonic Tutor"), ("ask", 1, ONE, "Grizzly Bears", tops([])), DONE, turn(2)])

FAMILIAR = "Cauldron Familiar"


def real_names(g):
    """No "A-" in anything a player is sent; Alice's card is marked, Bob's is not."""
    for seat in (1, 2):
        text = json.dumps(g.state.get(seat))
        if "A-C" in text:
            at = text.index("A-C")
            return f"seat {seat} is sent {text[max(0, at - 60):at + 60]!r}"
        cats = {c["seat"]: c for c in g.state[seat]["battlefield"] if c.get("name") == FAMILIAR}
        if [bool(cats.get(s, {}).get("rebalanced")) for s in (1, 2)] != [True, False]:
            return f"seat {seat}: the two cats are {cats}"
        if "can't block" not in (cats[1].get("rulesText") or "") or "can't block" in (cats[2].get("rulesText") or ""):
            return f"seat {seat}: their texts are {[c.get('rulesText') for c in cats.values()]}"
    return None


game("two-familiars", dict(hand=["A-" + FAMILIAR], battlefield=["Swamp"], fill="Swamp"),
     dict(battlefield=[FAMILIAR], fill="Swamp"),
     [("do", 1, FAMILIAR), STACKED,
      ("check", lambda g: None if "A-" not in json.dumps(g.state[2]["stack"]) and g.state[2]["stack"][0].get("rebalanced")
       else f"on the stack it is {g.state[2]['stack']}"), DONE, ("check", real_names), turn(2)])


def main(argv):
    jar, res, trace = argv[1], argv[2], argv[3] if len(argv) > 3 else None
    base = trace[: -len(".jsonl")] if trace and trace.endswith(".jsonl") else trace
    only = [x for x in os.environ.get("CHOICES_ONLY", "").split(",") if x]
    wrong = {}
    names = chosen(GAMES, only)
    for name in names:
        seat1, seat2, steps, max_turn = GAMES[name]
        play = worked.Play(name, seat1, seat2, steps, max_turn)
        problems = play.run(jar, res, f"{base}-{name}.jsonl" if base else None)
        print(f"{'right' if not problems else 'WRONG'}  {name}", flush=True)
        for line in problems:
            print(f"       {line[:700]}")
        if problems:
            wrong[name] = problems
    verdict({"wrong": wrong}, [f"{n}: {p[0][:300]}" for n, p in wrong.items()], f"{len(names)} games")


if __name__ == "__main__":
    main(sys.argv)
