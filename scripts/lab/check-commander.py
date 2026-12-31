"""Commander in real games (CR 903; the owner's choice: Commander for 2 players).

    python -I scripts/lab/check-commander.py <worker.jar> <res> [trace.jsonl]
    python -I scripts/lab/check-commander.py --self-test

Plays, against the real worker, each a game of its own:

  again    Both seats start at 40 life with their commander in the command zone, on both boards.
           Seat 1 casts Isamaru for {W}, shoots it, and is asked "Where does Isamaru, Hound of Konda
           go?" (Command Zone / Graveyard). From there it costs 3 mana, not 1. Unsummon asks the
           same with "Your Hand"; it goes to the hand, where seat 2 is told only that it is
           hidden, with no id.
  damage   Ghalta, Primal Hunger (12/12) hits seat 2 twice: 12, then 24. Seat 2 loses at 16 life,
           and the reason is commander damage. Seat 2 brings 2 partners, and both are on the board.
  partners Of seat 1's 2 partners, Thrasios is sent back and costs 2 more; Tymna's count does not move.
           They attack together: 2 damage is Tymna's, 1 is Thrasios's.
  stolen   Seat 1 takes seat 2's Isamaru and hits seat 2 with it: seat 2's own commander has dealt it 2.
           When it dies, seat 2 is asked where it goes, never seat 1.
  copied   Seat 1's Clone of seat 2's Isamaru hits seat 2: 38 life, and no commander damage.
  merged   Gemrazer mutates over seat 1's Isamaru: the box follows the merged creature, its 4 damage is
           Isamaru's, and when it dies Isamaru goes back to the command zone and Gemrazer to the graveyard.
  countered Remand sends seat 1's Lurrus back from the stack: its owner chooses the command zone, and pays 2
           more. It has the companion ability, and is never shown as a companion.
  color    The Prismatic Piper's owner chooses its color before the game begins.
  melded   Bruna melds with Gisela: the box follows the melded pair.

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
LURRUS = "Lurrus of the Dream-Den"
PIPER, KRARK = "The Prismatic Piper", "Krark, the Thumbless"
BRUNA, GISELA = "Bruna, the Fading Light", "Gisela, the Broken Blade"
ASKED = f"Where does {ISAMARU} go?"


def again():
    return {"group": "COMMANDER-AGAIN", "card": ISAMARU,
            "seat1": {"commanders": [ISAMARU], "hand": ["Lightning Bolt", "Unsummon"], "fill": "Plains",
                      "battlefield": ["Plains"] * 6 + ["Mountain", "Mountain", "Island", "Island", "Island"]},
            "seat2": {"commanders": [GHALTA], "fill": "Forest"},
            "steps": [{"cast": ISAMARU}, {"pass": "resolved"}, {"cast": "Lightning Bolt"}, {"target": ISAMARU},
                      {"pass": "resolved"}, {"answer": "Command Zone"}, {"cast": ISAMARU}, {"pass": "resolved"},
                      {"cast": "Unsummon"}, {"target": ISAMARU}, {"answer": "Your Hand"}, {"pass": "resolved"},
                      {"shoot": "after"}],
            "witness": {"move": "Command>Stack", "moved": ISAMARU}, "maxTurn": 4}


def countered():
    return {"group": "COMMANDER-COUNTERED", "card": LURRUS,
            "seat1": {"commanders": [LURRUS], "hand": ["Remand"], "fill": "Plains",
                      "battlefield": ["Plains"] * 8 + ["Island"] * 3},
            "seat2": {"commanders": [GHALTA], "fill": "Forest"},
            "steps": [{"cast": LURRUS}, {"cast": "Remand"}, {"target": LURRUS}, {"answer": "Command Zone"},
                      {"pass": "resolved"}, {"cast": LURRUS}, {"pass": "resolved"}, {"shoot": "after"}],
            "witness": {"move": "Command>Stack", "moved": LURRUS}, "maxTurn": 4}


def color():
    return {"group": "COMMANDER-COLOR", "card": PIPER,
            "seat1": {"commanders": [PIPER, KRARK], "fill": "Island", "battlefield": ["Island"] * 6},
            "seat2": {"commanders": [GHALTA], "fill": "Forest"},
            "steps": [{"cast": PIPER}, {"pass": "resolved"}, {"shoot": "after"}],
            "witness": {"move": "Command>Stack", "moved": PIPER}, "maxTurn": 4}


def melded():
    return {"group": "COMMANDER-MELDED", "card": BRUNA,
            "seat1": {"commanders": [BRUNA], "fill": "Plains", "battlefield": ["Plains"] * 7 + [GISELA]},
            "seat2": {"commanders": [GHALTA], "fill": "Forest"},
            "steps": [{"cast": BRUNA}, {"pass": "resolved"}, {"pass": "turn"}, {"shoot": "after"}],
            "witness": {"move": "Command>Stack", "moved": BRUNA}, "maxTurn": 4}


def damage():
    return {"group": "COMMANDER-DAMAGE", "card": GHALTA,
            "seat1": {"commanders": [GHALTA], "fill": "Forest", "battlefield": ["Forest"] * 12},
            "seat2": {"commanders": PARTNERS, "fill": "Plains"},
            "steps": [{"cast": GHALTA}, {"pass": "resolved"}, {"attack": [GHALTA]}, {"pass": "turn"},
                      {"attack": [GHALTA]}, {"pass": "turn"}],
            "witness": {"move": "Command>Stack", "moved": GHALTA}, "maxTurn": 8}


def partners():
    return {"group": "COMMANDER-PARTNERS", "card": PARTNERS[0],
            "seat1": {"commanders": PARTNERS, "hand": ["Unsummon"], "fill": "Island",
                      "battlefield": ["Plains"] * 3 + ["Swamp"] * 3 + ["Forest"] * 4 + ["Island"] * 4},
            "seat2": {"commanders": [GHALTA], "fill": "Forest"},
            "steps": [{"cast": PARTNERS[0]}, {"pass": "resolved"}, {"cast": PARTNERS[1]}, {"pass": "resolved"},
                      {"cast": "Unsummon"}, {"target": PARTNERS[1]}, {"answer": "Command Zone"},
                      {"pass": "resolved"}, {"cast": PARTNERS[1]}, {"pass": "resolved"},
                      {"pass": "turn"}, {"pass": "turn"}, {"attack": PARTNERS}, {"pass": "turn"}, {"shoot": "after"}],
            "witness": {"move": "Command>Stack", "moved": PARTNERS[1]}, "maxTurn": 8}


def stolen():
    return {"group": "COMMANDER-STOLEN", "card": ISAMARU,
            "seat1": {"commanders": [GHALTA], "hand": ["Control Magic", "Assassinate"], "fill": "Island",
                      "battlefield": ["Island"] * 4 + ["Swamp"] * 3},
            "seat2": {"commanders": [ISAMARU], "fill": "Plains", "battlefield": ["Plains"]},
            "steps": [{"pass": "turn"}, {"cast": ISAMARU, "seat": 2}, {"pass": "resolved"}, {"pass": "turn"},
                      {"cast": "Control Magic"}, {"target": ISAMARU}, {"pass": "resolved"}, {"pass": "turn"},
                      {"pass": "turn"}, {"attack": [ISAMARU]}, {"cast": "Assassinate"}, {"target": ISAMARU},
                      {"answer": "Command Zone", "seat": 2}, {"pass": "resolved"}, {"shoot": "after"}],
            "witness": {"move": "Graveyard>Command", "moved": ISAMARU}, "maxTurn": 8}


def copied():
    return {"group": "COMMANDER-COPIED", "card": "Clone",
            "seat1": {"commanders": [GHALTA], "hand": ["Clone"], "fill": "Island", "battlefield": ["Island"] * 4},
            "seat2": {"commanders": [ISAMARU], "fill": "Plains", "battlefield": ["Plains"]},
            "steps": [{"pass": "turn"}, {"cast": ISAMARU, "seat": 2}, {"pass": "resolved"}, {"pass": "turn"},
                      {"cast": "Clone"}, {"answer": "Copy one"}, {"target": ISAMARU}, {"pass": "resolved"},
                      {"pass": "turn"}, {"pass": "turn"}, {"attack": [ISAMARU]}, {"pass": "turn"}, {"shoot": "after"}],
            "witness": {"move": "Command>Stack", "moved": ISAMARU}, "maxTurn": 8}


def merged():
    return {"group": "COMMANDER-MERGED", "card": "Gemrazer",
            "seat1": {"commanders": [ISAMARU], "hand": ["Gemrazer", "Assassinate"], "fill": "Forest",
                      "battlefield": ["Plains"] * 2 + ["Forest"] * 6 + ["Swamp"] * 3},
            "seat2": {"commanders": [GHALTA], "fill": "Forest"},
            "steps": [{"cast": ISAMARU}, {"pass": "resolved"}, {"pass": "turn"}, {"pass": "turn"},
                      {"cast": "Gemrazer", "contains": "utate"}, {"target": ISAMARU}, {"pass": "resolved"},
                      {"attack": ["Gemrazer"]}, {"cast": "Assassinate"}, {"target": "Gemrazer"},
                      {"answer": "Command Zone"}, {"pass": "resolved"}, {"shoot": "after"}],
            "witness": {"move": "Graveyard>Command", "moved": ISAMARU}, "maxTurn": 8}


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
    want = [(1, ASKED, ["Command Zone", "Graveyard"]), (1, ASKED, ["Command Zone", "Your Hand"])]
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


def named(board, name):
    return next((c for c in board.get("commanders") or [] if c.get("name") == name), {})


def ended_as(trace, wants, life=None):
    """What both seats' last boards say of each commander in [wants], {name: {field: value}}."""
    out = []
    for viewer in (1, 2):
        last = [b for s, b in boards(trace) if s == viewer][-1]
        for name, want in wants.items():
            got = {k: named(last, name).get(k) for k in want}
            if got != want:
                out.append(f"seat {viewer}'s last board has {name} as {got}, not {want}")
        if life is not None and lives(last).get(2) != life:
            out.append(f"seat {viewer} has seat 2 at {lives(last).get(2)} life, not {life}")
    return out


def asked_where(trace):
    return [(f.get("authorisedSeat"), f.get("prompt")) for f in frames(trace)
            if f.get("type") == "DECISION_REQUEST" and str(f.get("prompt")).startswith("Where does ")]


def hit(dealt):
    return [{"seat": 2, "dealt": dealt}]


def check_partners(trace):
    out = ended_as(trace, {PARTNERS[0]: {"casts": 1, "damage": hit(2)},
                           PARTNERS[1]: {"casts": 2, "damage": hit(1)}}, 37)
    paid = mana_paid(trace)
    if paid[:4] != [3, 2, 1, 4]:
        out.append(f"Tymna, Thrasios, Unsummon and Thrasios again cost {paid} mana, not 3, 2, 1 and 4")
    return out


def check_stolen(trace):
    out = ended_as(trace, {ISAMARU: {"seat": 2, "place": "command", "damage": hit(2)}}, 38)
    if asked_where(trace) != [(2, ASKED)]:
        out.append(f"asked {asked_where(trace)}, not seat 2 alone")
    return out


def check_copied(trace):
    out = ended_as(trace, {ISAMARU: {"seat": 2, "place": "battlefield", "damage": []}}, 38)
    last = [b for s, b in boards(trace) if s == 2][-1]
    if sorted(c.get("seat") for c in last.get("battlefield") or [] if c.get("name") == ISAMARU) != [1, 2]:
        out.append("the two seats do not have an Isamaru each")
    return out


def check_merged(trace):
    out = ended_as(trace, {ISAMARU: {"place": "command", "damage": hit(4)}}, 36)
    on_top = [b for _, b in boards(trace) if named(b, ISAMARU).get("place") == "battlefield"
              and any(c.get("name") == "Gemrazer" and c.get("id") == named(b, ISAMARU).get("id")
                      for c in b.get("battlefield") or [])]
    if not on_top:
        out.append("the box never followed Isamaru under Gemrazer")
    last = [b for s, b in boards(trace) if s == 2][-1]
    if "Gemrazer" not in [c.get("name") for c in last.get("graveyard") or []]:
        out.append("Gemrazer is not in the graveyard")
    return out


def check_countered(trace):
    out = ended_as(trace, {LURRUS: {"place": "battlefield", "casts": 2}})
    if asked_where(trace) != [(1, f"Where does {LURRUS} go?")]:
        out.append(f"asked {asked_where(trace)}")
    if mana_paid(trace) != [3, 2, 5]:
        out.append(f"Lurrus, Remand and Lurrus again cost {mana_paid(trace)} mana, not 3, 2 and 5")
    if any(b.get("companions") for _, b in boards(trace)):
        out.append("a commander with the companion ability waits as a companion too")
    return out


def check_color(trace):
    asked = [(f.get("authorisedSeat"), f.get("prompt")) for f in frames(trace) if f.get("kind") == "chooseColor"]
    out = ended_as(trace, {PIPER: {"place": "battlefield", "casts": 1}, KRARK: {"place": "command", "casts": 0}})
    return out + ([] if asked == [(1, f"Choose a color for {PIPER}")] else [f"asked {asked}"])


def check_melded(trace):
    """The pair is 1 card on the board, and both seats' boxes point at it."""
    for viewer in (1, 2):
        for s, b in boards(trace):
            box, ids = commander(b, 1), [c.get("id") for c in b.get("battlefield") or []
                                         if str(c.get("name")).startswith("Brisela")]
            if s == viewer and ids and (box.get("place"), box.get("id")) != ("battlefield", ids[0]):
                return [f"seat {viewer} has the melded pair as {ids[0]}, and the box says {box}"]
        if not any(s == viewer and "Brisela" in str(b.get("battlefield")) for s, b in boards(trace)):
            return [f"seat {viewer} never saw the pair meld"]
    return []


GAMES = [("again", again, check_again), ("damage", damage, check_damage), ("partners", partners, check_partners),
         ("stolen", stolen, check_stolen), ("copied", copied, check_copied), ("merged", merged, check_merged),
         ("countered", countered, check_countered), ("color", color, check_color), ("melded", melded, check_melded)]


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
    good = [*start, pay, play, pay, ask("confirmAction", "Command Zone", "Graveyard", prompt=ASKED),
            snap(2, one(1, ISAMARU, casts=1)), pay, pay, pay, play, pay,
            ask("confirmReplacementEffect", "Command Zone", "Your Hand", prompt=ASKED), *end]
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

    def both(*commanders, life=40, **zones):
        """One moment, the same on both seats' boards."""
        out = [snap(s, *commanders, life=(40, life)) for s in (1, 2)]
        for f in out:
            f["state"].update(zones)
        return out

    def hers(seat, prompt=ASKED):
        return dict(ask("confirmAction", "Command Zone", "Graveyard", prompt=prompt), authorisedSeat=seat)

    def creature(name, seat, card="card:1"):
        return {"id": card, "name": name, "seat": seat}

    costs = [f for n in (3, 2, 1, 4) for f in [play] + [pay] * n]
    tymna, thrasios = one(1, PARTNERS[0], casts=1, dealt=2), one(1, PARTNERS[1], casts=2, dealt=1)
    taken = one(2, ISAMARU, casts=1, dealt=2)
    pair = [creature(ISAMARU, 1), creature(ISAMARU, 2, "card:2")]
    under = both(one(1, ISAMARU, "battlefield", 1), battlefield=[creature("Gemrazer", 1)])
    back = both(one(1, ISAMARU, casts=1, dealt=4), life=36, graveyard=[creature("Gemrazer", 1, "card:9")])
    real = one(2, ISAMARU, "battlefield", 1)
    sent_back = [f for n in (3, 2, 5) for f in [play] + [pay] * n]
    sent_back += [dict(hers(1), prompt=f"Where does {LURRUS} go?"), *both(one(1, LURRUS, "battlefield", 2))]
    pipers = both(one(1, PIPER, "battlefield", 1), one(1, KRARK))
    asks_color = ask("chooseColor", "red", prompt=f"Choose a color for {PIPER}")
    brisela = [creature("Brisela, Voice of Nightmares", 1)]

    def snap_with(frame, **more):
        return dict(frame, state=dict(frame["state"], **more))

    cases += [
        ("partners holds", check_partners, costs + both(tymna, thrasios, life=37), True),
        ("one count for both", check_partners, costs + both(dict(tymna, casts=2), thrasios, life=37), False),
        ("both costs go up", check_partners, costs[:4] + costs[-5:] + both(tymna, thrasios, life=37), False),
        ("stolen holds", check_stolen, [hers(2)] + both(taken, life=38), True),
        ("the thief is asked", check_stolen, [hers(1)] + both(taken, life=38), False),
        ("copied holds", check_copied, both(real, life=38, battlefield=pair), True),
        ("the copy counts", check_copied, both(dict(real, damage=hit(2)), life=38, battlefield=pair), False),
        ("merged holds", check_merged, under + back, True),
        ("lost under the pile", check_merged, both(one(1, ISAMARU, "exile", 1)) + back, False),
        ("countered holds", check_countered, sent_back, True),
        ("a companion too", check_countered, sent_back[:-1] + [snap_with(sent_back[-1], companions=[{}])], False),
        ("color holds", check_color, [asks_color, *pipers], True),
        ("no color asked", check_color, pipers, False),
        ("melded holds", check_melded, both(one(1, BRUNA, "battlefield", 1), battlefield=brisela), True),
        ("still on the stack", check_melded, both(one(1, BRUNA, "stack", 1, id="card:7"), battlefield=brisela), False),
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
    print("OK: a commander is cast, sent back, cast for 2 more and hidden in a hand, wins by its damage, and is right "
          "as partners, stolen, copied, merged, countered and "
          "melded")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
