"""A turn ended early, a turn or a step skipped
(Mechanics Lab, Layer B).

    python -I scripts/lab/check-turn-ends.py <worker.jar> <res-root> [trace-dir|trace.jsonl] [scenario...]

Each scenario is a real game against the worker. What it checks is read
from the snapshots both seats were sent -- the report window (`action`),
the stack, the turn and the active seat -- never inferred:

  time-stop    Alice's Lightning Bolt waits on the stack when Bob casts Time
               Stop: on the first board where the Bolt is off the stack,
               Alice's window says "Bob ended the turn: the spells on the
               stack were exiled.", with the Bolt and Time Stop, each
               "to: exile"; Bob gets no window for it
  meditate     Bob casts Meditate (draw four, skip your next turn): Alice is
               told as it resolves, in the same turn, "Bob's spell: Bob
               skips their next turn.", with Meditate's picture; Bob gets no
               window for it; Alice then plays two turns in a row
  fatespinner  Bob's Fatespinner triggers at Alice's upkeep; Alice chooses
               the combat phase: Alice is told "Bob's spell: you skip your
               combat." in that upkeep, with Fatespinner's picture; Bob gets
               no window for the skip

Exit 0 when every scenario held, 1 when one did not, 2 when one never
reached its point.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import DEFAULT, Game, Watch, named, play_scenarios, scenario_names, settle, stack_of, trace_of  # noqa: E402

JAR, RES = sys.argv[1], sys.argv[2]
ONLY = scenario_names()


def game(name, seat1, seat2, deal=None):
    return Game(seat1, seat2, jar=JAR, res=RES, trace=trace_of("turn-ends", name), deal=deal)


def said(board):
    """The sentences of the window on [board]: the newest and the ones gathered with it."""
    a = board.get("action")
    if not a:
        return []
    return [a] + list(a.get("gathered") or [])


def first_with(w, seat, words):
    """The first board [seat] was sent whose window says [words], and that report."""
    for b in w.boards(seat):
        for a in said(b):
            if words in (a.get("said") or ""):
                return b, a
    return None, None


# --- time stop --------------------------------------------------------------------------


def time_stop():
    st = {"bolt": False, "stop": False}

    def policy(g, f):
        kind, seat = f.get("kind"), f["authorisedSeat"]
        if seat == 2:
            if kind == "chooseSpellAbilityToPlay":
                if any(e.get("name") == "Lightning Bolt" for e in stack_of(g, 2)) and not st["stop"]:
                    o = named(g, f, "Time Stop")
                    st["stop"] = bool(o)
                    return o
                return g.play_land(f) if not stack_of(g, 2) else None
            return DEFAULT
        if kind == "chooseSpellAbilityToPlay":
            land = g.play_land(f)
            if land:
                return land
            if stack_of(g, 1) or st["bolt"]:
                return None
            if len(g.untapped_lands(2, name="Island")) >= 6:
                o = named(g, f, "Lightning Bolt")
                st["bolt"] = bool(o)
                return o
            return None
        if kind == "chooseTargetsFor" and st["bolt"]:
            return next((o["actionId"] for o in f["options"] if "Bob" in (o.get("label") or "")), DEFAULT)
        return DEFAULT

    g = game("time-stop", [("Mountain", 30), ("Lightning Bolt", 30)], [("Island", 50), ("Time Stop", 10)],
             deal={1: {"hand": ["Mountain"] * 3 + ["Lightning Bolt"] * 4, "top": ["Mountain"] * 10},
                   2: {"hand": ["Island"] * 6 + ["Time Stop"], "top": ["Island"] * 10}})
    w = Watch(g)

    def until(g):
        w.see()
        return st["stop"] and first_with(w, 1, "ended the turn")[0] is not None \
            and not stack_of(g, 1) and not stack_of(g, 2)

    g.run(policy, until=until, max_turn=18)
    w.see()
    found = {"stopped": g.stopped_badly(), "bolt": st["bolt"], "stop": st["stop"]}
    problems = [found["stopped"]] if found["stopped"] else []
    board, report = first_with(w, 1, "ended the turn")
    if not st["stop"]:
        return "inconclusive", f"Time Stop was never cast (bolt {st['bolt']})", found
    if not report:
        return settle(problems + ["seat 1: no 'ended the turn' window at all"], "", found)
    want = "Bob ended the turn: the spells on the stack were exiled."
    found["said1"] = report.get("said")
    found["cards1"] = [(c.get("name"), c.get("to")) for c in report.get("cards") or []]
    if report.get("said") != want:
        problems.append(f"seat 1: the window says {want!r}: {report.get('said')!r}")
    names = sorted(c.get("name") for c in report.get("cards") or [])
    if names != ["Lightning Bolt", "Time Stop"] or any(c.get("to") != "exile" for c in report.get("cards") or []):
        problems.append(f"seat 1: the window shows the Bolt and Time Stop, each to exile: {found['cards1']}")
    # At once: the first board without the Bolt on the stack carries it.
    boards = w.boards(1)
    on = [i for i, b in enumerate(boards) if any(e.get("name") == "Lightning Bolt" for e in b.get("stack") or [])]
    after = next((b for b in boards[on[-1] + 1:]), None) if on else None
    if after is None or not any("ended the turn" in (a.get("said") or "") for a in said(after)):
        problems.append("seat 1: the window comes on the first board after the Bolt left the stack")
    b2, r2 = first_with(w, 2, "ended the turn")
    if r2:
        problems.append(f"seat 2: Bob ended it: no window for him: {r2.get('said')!r}")
    return settle(problems, "Time Stop: Alice's window at once, the Bolt and Time Stop to exile; none for Bob",
                  found)


# --- meditate (a turn skipped) ------------------------------------------------------------


def meditate():
    st = {"cast": False}

    def policy(g, f):
        kind, seat = f.get("kind"), f["authorisedSeat"]
        if seat == 2 and kind == "chooseSpellAbilityToPlay":
            land = g.play_land(f)
            if land:
                return land
            if stack_of(g, 2) or st["cast"]:
                return None
            if len(g.untapped_lands(2, name="Island")) >= 3 and (g.state.get(2) or {}).get("activeSeat") == 2:
                o = named(g, f, "Meditate")
                st["cast"] = bool(o)
                return o
            return None
        if kind == "chooseSpellAbilityToPlay":
            return g.play_land(f)
        return DEFAULT

    g = game("meditate", [("Mountain", 60)], [("Island", 50), ("Meditate", 10)],
             deal={1: {"hand": ["Mountain"] * 7, "top": ["Mountain"] * 10},
                   2: {"hand": ["Island"] * 5 + ["Meditate"] * 2, "top": ["Island"] * 10}})
    w = Watch(g)
    seen = {"at": None}

    def until(g):
        w.see()
        b, r = first_with(w, 1, "skips their next turn")
        if b and seen["at"] is None:
            seen["at"] = b.get("turn")
        # Two of Alice's turns after the one it was told in.
        if seen["at"] is None:
            return False
        later = {(x.get("turn"), x.get("activeSeat")) for x in w.boards(1) if (x.get("turn") or 0) > seen["at"]}
        return len([t for t in later if t[1] == 1]) >= 2

    g.run(policy, until=until, max_turn=16)
    w.see()
    found = {"stopped": g.stopped_badly(), "cast": st["cast"]}
    problems = [found["stopped"]] if found["stopped"] else []
    if not st["cast"]:
        return "inconclusive", "Meditate was never cast", found
    board, report = first_with(w, 1, "skips their next turn")
    if not report:
        return settle(problems + ["seat 1: no skip window at all"], "", found)
    want = "Bob's Meditate: Bob skips their next turn."
    found["said1"] = report.get("said")
    if report.get("said") != want:
        problems.append(f"seat 1: the window says {want!r}: {report.get('said')!r}")
    if not any(c.get("name") == "Meditate" for c in report.get("cards") or []):
        problems.append(f"seat 1: the window shows Meditate: {report.get('cards')}")
    # Told as it resolves: in Bob's own turn (he cast it then), not later.
    if board.get("activeSeat") != 2:
        problems.append(f"seat 1: told in Bob's turn, as Meditate resolved: turn {board.get('turn')} "
                        f"active {board.get('activeSeat')}")
    b2, r2 = first_with(w, 2, "skips")
    if r2:
        problems.append(f"seat 2: Bob did it: no window for him: {r2.get('said')!r}")
    # The skip itself (Forge's): Alice's turns follow each other.
    turns = []
    for x in w.boards(1):
        t = (x.get("turn"), x.get("activeSeat"))
        if (x.get("turn") or 0) > board.get("turn") and t not in turns:
            turns.append(t)
    found["turns after"] = turns[:4]
    if len(turns) < 2:
        return settle(problems, "", found, f"the game ended before two turns after it: {turns}")
    if turns[0][1] != 1 or turns[1][1] != 1:
        problems.append(f"Bob's next turn was skipped: Alice plays two in a row: {turns[:3]}")
    return settle(problems, "Meditate: Alice told as it resolved, in Bob's turn; none for Bob; Bob's next "
                            "turn skipped", found)


# --- fatespinner (a step skipped) ---------------------------------------------------------


def fatespinner():
    st = {"cast": False, "chose": None}

    def policy(g, f):
        kind, seat = f.get("kind"), f["authorisedSeat"]
        labels = Game.labels(f)
        if seat == 1 and any("Combat phase" in label for label in labels):
            st["chose"] = next(label for label in labels if "Combat phase" in label)
            return next(o["actionId"] for o in f["options"] if "Combat phase" in (o.get("label") or ""))
        if seat == 2 and kind == "chooseSpellAbilityToPlay":
            land = g.play_land(f)
            if land:
                return land
            if stack_of(g, 2) or st["cast"] or g.mine(2, name="Fatespinner"):
                return None
            if len(g.untapped_lands(2, name="Island")) >= 3:
                o = named(g, f, "Fatespinner")
                st["cast"] = bool(o)
                return o
            return None
        if kind == "chooseSpellAbilityToPlay":
            return g.play_land(f)
        return DEFAULT

    g = game("fatespinner", [("Mountain", 60)], [("Island", 50), ("Fatespinner", 10)],
             deal={1: {"hand": ["Mountain"] * 7, "top": ["Mountain"] * 10},
                   2: {"hand": ["Island"] * 5 + ["Fatespinner"] * 2, "top": ["Island"] * 10}})
    w = Watch(g)

    def until(g):
        w.see()
        b, r = first_with(w, 1, "skip your")
        return b is not None and (g.state.get(1) or {}).get("turn", 0) > b.get("turn")

    g.run(policy, until=until, max_turn=16)
    w.see()
    found = {"stopped": g.stopped_badly(), "cast": st["cast"], "chose": st["chose"]}
    problems = [found["stopped"]] if found["stopped"] else []
    if not st["chose"]:
        return "inconclusive", f"Alice was never asked Fatespinner's choice (cast {st['cast']})", found
    board, report = first_with(w, 1, "skip your")
    if not report:
        return settle(problems + ["seat 1: no skip window at all"], "", found)
    want = "Bob's Fatespinner: you skip your next combat."
    found["said1"] = report.get("said")
    if report.get("said") != want:
        problems.append(f"seat 1: the window says {want!r}: {report.get('said')!r}")
    if not any(c.get("name") == "Fatespinner" for c in report.get("cards") or []):
        problems.append(f"seat 1: the window shows Fatespinner: {report.get('cards')}")
    if board.get("activeSeat") != 1:
        problems.append(f"seat 1: told in Alice's own turn (its upkeep): active {board.get('activeSeat')}")
    b2, r2 = first_with(w, 2, "skip")
    if r2:
        problems.append(f"seat 2: Bob's Fatespinner: no skip window for him: {r2.get('said')!r}")
    return settle(problems, "Fatespinner: Alice chose combat and was told as it resolved; none for Bob", found)


SCENARIOS = {"time-stop": time_stop, "meditate": meditate, "fatespinner": fatespinner}

if __name__ == "__main__":
    play_scenarios(SCENARIOS, ONLY, show=3000)
