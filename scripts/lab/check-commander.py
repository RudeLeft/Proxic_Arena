"""Commander in real games (CR 903; the owner's choice: Commander for 2 players).

    python -I scripts/lab/check-commander.py <worker.jar> <res> [trace.jsonl]
    python -I scripts/lab/check-commander.py --self-test

Plays, against the real worker, each a game of its own:

  again    Both seats start at 40 life with their commander in the command zone, on both boards.
           Seat 1 casts Isamaru for {W}, shoots it, and is asked "Where does Isamaru, Hound of Konda
           go?" (Command Zone / Leave in Graveyard). From there it costs 3 mana, not 1. Unsummon asks the
           same with "To Your Hand"; it goes to the hand, where seat 2 is told only that it is
           hidden, with no id.
  damage   Ghalta, Primal Hunger (12/12) hits seat 2 twice: 12, then 24. Seat 2 loses at 16 life,
           and the reason is commander damage. Seat 2 brings 2 partners, and both are on the board.

Exit 0 when every game holds, 1 when one is WRONG, 2 when one never reached its moment
(INCONCLUSIVE).
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lab_groups import boards, frames  # noqa: E402

ISAMARU = "Isamaru, Hound of Konda"
GHALTA = "Ghalta, Primal Hunger"
PARTNERS = ["Tymna the Weaver", "Thrasios, Triton Hero"]
ASKED = f"Where does {ISAMARU} go?"


def again():
    return {"group": "COMMANDER-AGAIN", "card": ISAMARU,
            "seat1": {"commanders": [ISAMARU], "hand": ["Lightning Bolt", "Unsummon"], "fill": "Plains",
                      "battlefield": ["Plains"] * 6 + ["Mountain", "Mountain", "Island", "Island", "Island"]},
            "seat2": {"commanders": [GHALTA], "fill": "Forest"},
            "steps": [{"cast": ISAMARU}, {"pass": "resolved"}, {"cast": "Lightning Bolt"}, {"target": ISAMARU},
                      {"pass": "resolved"}, {"answer": "Command Zone"}, {"cast": ISAMARU}, {"pass": "resolved"},
                      {"cast": "Unsummon"}, {"target": ISAMARU}, {"answer": "To Your Hand"}, {"pass": "resolved"},
                      {"shoot": "after"}],
            "witness": {"move": "Command>Stack", "moved": ISAMARU}, "maxTurn": 4}


def damage():
    return {"group": "COMMANDER-DAMAGE", "card": GHALTA,
            "seat1": {"commanders": [GHALTA], "fill": "Forest", "battlefield": ["Forest"] * 12},
            "seat2": {"commanders": PARTNERS, "fill": "Plains"},
            "steps": [{"cast": GHALTA}, {"pass": "resolved"}, {"attack": [GHALTA]}, {"pass": "turn"},
                      {"attack": [GHALTA]}, {"pass": "turn"}],
            "witness": {"move": "Command>Stack", "moved": GHALTA}, "maxTurn": 8}


def commander(board, seat):
    return next((c for c in board.get("commanders") or [] if c.get("seat") == seat), {})


def seen(trace, viewer, owner, *keys):
    """What [viewer]'s boards said of [owner]'s commander, each value once, in order."""
    out = []
    for s, b in boards(trace):
        if s == viewer:
            c = commander(b, owner)
            got = tuple(c.get(k) for k in keys)
            if not out or out[-1] != got:
                out.append(got)
    return out


def lives(board):
    return {p.get("seat"): p.get("life") for p in board.get("players") or []}


def mana_paid(trace):
    """How many mana seat 1 paid for each spell, in order: one question for each, and none between spells."""
    out, paying = [], False
    for f in frames(trace):
        if f.get("type") != "DECISION_REQUEST":
            continue
        pays = f.get("kind") == "applyManaToCost"
        if pays and not paying:
            out.append(0)
        if pays:
            out[-1] += 1
        paying = pays
    return out


def check_again(trace):
    out = []
    first = {}
    for s, b in boards(trace):
        first.setdefault(s, b)
    for s in (1, 2):
        if lives(first.get(s) or {}) != {1: 40, 2: 40}:
            out.append(f"seat {s}'s first board says life {lives(first.get(s) or {})}, not 40 each")
        for owner, name in ((1, ISAMARU), (2, GHALTA)):
            c = commander(first.get(s) or {}, owner)
            if (c.get("name"), c.get("place"), c.get("casts")) != (name, "command", 0) or not c.get("id"):
                out.append(f"seat {s}'s first board has seat {owner}'s commander as {c}")
    asked = [(f.get("authorisedSeat"), f.get("prompt"), [o.get("label") for o in f.get("options") or []])
             for f in frames(trace) if f.get("type") == "DECISION_REQUEST" and f.get("prompt") == ASKED]
    want = [(1, ASKED, ["Command Zone", "Leave in Graveyard"]), (1, ASKED, ["Command Zone", "To Your Hand"])]
    if asked != want:
        out.append(f"asked {asked}, not {want}")
    if [c for c, in seen(trace, 2, 1, "casts")] != [0, 1, 2]:
        out.append(f"seat 2 saw it cast {seen(trace, 2, 1, 'casts')} times")
    paid = mana_paid(trace)
    if paid != [1, 1, 3, 1]:
        out.append(f"Isamaru, the Bolt, Isamaru again and Unsummon cost {paid} mana, not 1, 1, 3 and 1")
    if seen(trace, 1, 1, "place")[-1] != ("hand",):
        out.append(f"its owner sees it in {seen(trace, 1, 1, 'place')}")
    if seen(trace, 2, 1, "place", "id")[-1] != ("hidden", None):
        out.append(f"seat 2 is told where it is: {seen(trace, 2, 1, 'place', 'id')[-1]}")
    if any("commanders" in b and ISAMARU in (p.get("command") or []) for _, b in boards(trace)
           for p in b.get("players") or []):
        out.append("the commander is in the plate's command rows too")
    return out


def check_damage(trace):
    out = []
    dealt = [d for d, in seen(trace, 2, 1, "damage")]
    if dealt != [[], [{"seat": 2, "dealt": 12}], [{"seat": 2, "dealt": 24}]]:
        out.append(f"seat 2 saw Ghalta's damage as {dealt}")
    last = [b for s, b in boards(trace) if s == 2][-1]
    both = [c.get("name") for c in last.get("commanders") or [] if c.get("seat") == 2]
    if both != PARTNERS:
        out.append(f"seat 2's commanders are {both}, not {PARTNERS}")
    if lives(last).get(2) != 16:
        out.append(f"seat 2 ended at {lives(last).get(2)} life, not 16")
    ended = [f for f in frames(trace) if f.get("type") == "GAME_ENDED"]
    if not ended or ended[-1].get("lossReason") != "CommanderDamage" or ended[-1].get("winningSeat") != 1:
        out.append(f"the game ended as {ended[-1:]}")
    return out


GAMES = [("again", again, check_again), ("damage", damage, check_damage)]


def self_test():
    """Each check, on planted traces that hold and ones that do not."""
    import json
    import tempfile

    def snap(seat, *commanders, life=(40, 40)):
        return {"type": "MATCH_SNAPSHOT", "seat": seat, "state": {
            "seat": seat, "commanders": list(commanders),
            "players": [{"seat": 1, "life": life[0]}, {"seat": 2, "life": life[1]}]}}

    def one(seat, name, place="command", casts=0, dealt=0, **more):
        return dict({"seat": seat, "name": name, "place": place, "casts": casts, "id": f"card:{seat}",
                     "damage": [{"seat": 2, "dealt": dealt}] if dealt else []}, **more)

    def ask(kind, *labels, prompt=None):
        return {"type": "DECISION_REQUEST", "authorisedSeat": 1, "kind": kind, "prompt": prompt,
                "options": [{"label": x} for x in labels]}

    pay, play = ask("applyManaToCost"), ask("chooseSpellAbilityToPlay")
    start = [snap(s, one(1, ISAMARU), one(2, GHALTA)) for s in (1, 2)]
    end = [snap(1, one(1, ISAMARU, "hand", 2)), snap(2, one(1, ISAMARU, "hidden", 2, id=None))]
    good = [*start, pay, play, pay, ask("confirmAction", "Command Zone", "Leave in Graveyard", prompt=ASKED),
            snap(2, one(1, ISAMARU, casts=1)), pay, pay, pay, play, pay,
            ask("confirmReplacementEffect", "Command Zone", "To Your Hand", prompt=ASKED), *end]
    two = [one(2, n) for n in PARTNERS]
    over = {"type": "GAME_ENDED", "winningSeat": 1, "lossReason": "CommanderDamage"}
    won = [snap(2, one(1, GHALTA, dealt=d), *two, life=(40, 40 - d)) for d in (0, 12, 24)] + [over]
    cases = [
        ("again holds", check_again, good, True),
        ("starts at 20", check_again, [snap(1, one(1, ISAMARU), one(2, GHALTA), life=(20, 20))] + good[1:], False),
        ("no extra mana", check_again, good[:7] + good[9:], False),
        ("another button", check_again, good[:5] + [ask("confirmAction", "Yes", "No", prompt=ASKED)] + good[6:], False),
        ("tells seat 2 it is in the hand", check_again, good[:-1] + [snap(2, one(1, ISAMARU, "hand", 2))], False),
        ("sends seat 2 its id", check_again, good[:-1] + [snap(2, one(1, ISAMARU, "hidden", 2))], False),
        ("damage holds", check_damage, won, True),
        ("one hit is enough", check_damage, [won[0], won[1], over], False),
        ("lost its life instead", check_damage, won[:-1] + [dict(over, lossReason="LifeReachedZero")], False),
        ("one partner", check_damage, [snap(2, one(1, GHALTA, dealt=d), two[0], life=(40, 40 - d))
                                       for d in (0, 12, 24)] + [over], False),
    ]
    failed = 0
    for name, check, fs, want in cases:
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "t.jsonl")
            with open(path, "w", encoding="utf-8") as fh:
                fh.writelines(json.dumps({"dir": "in", "frame": f}) + "\n" for f in fs)
            got = not check(path)
        failed += got != want
        print(f"{'ok  ' if got == want else 'FAIL'} {name}")
    print("self-test", "PASSED" if not failed else f"FAILED ({failed})")
    return 1 if failed else 0


def main(argv):
    if argv[1:2] == ["--self-test"]:
        return self_test()
    if len(argv) < 3:
        print(__doc__)
        return 2
    import lab_groups
    jar, res = argv[1], argv[2]
    trace = argv[3] if len(argv) > 3 else os.path.join(os.getcwd(), "commander.jsonl")
    stem = trace[: -len(".jsonl")] if trace.endswith(".jsonl") else trace
    statuses = []
    for name, recipe, check in GAMES:
        path = f"{stem}-{name}.jsonl"
        result = lab_groups.play(recipe(), jar, res, path)
        status = result["status"]
        # A game that ends in its last step never finishes the step: its end is what the check reads.
        if status == "INCONCLUSIVE" and any(f.get("type") == "GAME_ENDED" for f in frames(path)):
            result, status = {}, "PASS"
        problems = list(result.get("problems") or [])
        if status != "INCONCLUSIVE":
            problems += check(path)
            status = "WRONG" if problems else "PASS"
        statuses.append(status)
        print(f"{name}: {status}" + (f" -- {'; '.join(problems)}" if problems else ""))
    if "WRONG" in statuses:
        print("WRONG")
        return 1
    if "INCONCLUSIVE" in statuses:
        print("INCONCLUSIVE")
        return 2
    print("OK: a commander is cast, sent back, cast for 2 more, hidden in a hand, and wins by its damage")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
