"""Spec 0185 -- a player's states for the plate's sigils: can't be targeted,
can't lose, life can't change, each with the card the game links to it and
how long (Mechanics Lab, Layer B).

    python -I scripts/check-player-sigils.py <worker.jar> <res-root> [trace-dir|trace.jsonl] [scenario...]

Each scenario is a real game against the worker. What it checks is read from
the snapshots both seats were sent -- a player's `states` -- never inferred:

  leyline   Alice's Leyline of Sanctity: Alice has `hexproof` from "Leyline
            of Sanctity", "while" it stays, on both seats' boards; Bob has
            no states (F-0185-A)
  grace     Alice casts Angel's Grace: `cantLose` from "Angel's Grace" until
            end of turn ("eot"), both seats; at the next turn it is gone from
            both (nothing stale) (F-0185-A, F-0185-E)
  teferi    Alice casts Teferi's Protection: `lifeCantChange` from "Teferi's
            Protection" until seat 1's next turn ("nextTurn", until 1), and
            `protection` from "everything" with no source (a pump Forge links
            to no card: never guessed); at Alice's next turn both are gone,
            both seats (F-0185-A, F-0185-E)

Exit 0 when every scenario held, 1 when one did not, 2 when one never
reached its point.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import DEFAULT, Game  # noqa: E402

JAR, RES = sys.argv[1], sys.argv[2]
ARG = sys.argv[3] if len(sys.argv) > 3 else ""
TRACES = ARG if ARG and (os.path.isdir(ARG) or ARG.endswith(".jsonl")) else None
ONLY = [a for a in sys.argv[3:] if a != TRACES]
BEARS = [("Forest", 30), ("Grizzly Bears", 30)]
BOB = {2: {"hand": ["Forest", "Forest", "Grizzly Bears", "Grizzly Bears", "Forest", "Forest", "Forest"]}}


def game(name, seat1, deal):
    if not TRACES:
        trace = ""
    elif TRACES.endswith(".jsonl"):
        trace = TRACES[: -len(".jsonl")] + f"-{name}.jsonl"
    else:
        trace = os.path.join(TRACES, f"player-sigils-{name}.jsonl")
    return Game(seat1, BEARS, jar=JAR, res=RES, trace=trace, deal={**BOB, **deal})


class Watch:
    """Every snapshot each seat was sent, once each, in order."""

    def __init__(self, g):
        self.g = g
        self.seen = {1: {}, 2: {}}

    def see(self):
        for seat in (1, 2):
            s = self.g.state.get(seat)
            if s and s.get("stateRevision") not in self.seen[seat]:
                self.seen[seat][s.get("stateRevision")] = json.loads(json.dumps(s))

    def boards(self, seat):
        return list(self.seen[seat].values())


def states(board, seat):
    p = next((p for p in board.get("players") or [] if p.get("seat") == seat), {})
    return p.get("states") or []


def has(board, seat, kind):
    return [s for s in states(board, seat) if s.get("kind") == kind]


def result(problems, ok, found):
    return ("wrong", "; ".join(problems), found) if problems else ("ok", ok, found)


def caster(name, lands_needed):
    """Alice plays a land a turn and casts [name] once with [lands_needed] untapped, the stack empty."""
    st = {"cast": False}

    def policy(g, f):
        if f["authorisedSeat"] != 1 or f.get("kind") != "chooseSpellAbilityToPlay":
            return DEFAULT
        land = g.play_land(f)
        if land:
            return land
        if not st["cast"] and not (g.state.get(1) or {}).get("stack") \
                and len(g.untapped_lands(1)) >= lands_needed:
            o = g.option(f, name=name, zone="hand", land=False)
            if o:
                st["cast"] = True
                return o
        return None
    return policy, st


# --- leyline ---------------------------------------------------------------------------------


def leyline():
    policy, st = caster("Leyline of Sanctity", 4)
    g = game("leyline", [("Plains", 30), ("Leyline of Sanctity", 30)],
             {1: {"hand": ["Plains", "Plains", "Plains", "Plains", "Leyline of Sanctity", "Plains", "Plains"],
                  "top": ["Plains", "Plains", "Plains", "Plains"]}})
    w = Watch(g)

    def done(g):
        w.see()
        return all(has(g.state.get(seat) or {}, 1, "hexproof") for seat in (1, 2))

    g.run(lambda g, f: (w.see(), policy(g, f))[1], until=done, max_turn=12)
    w.see()
    bad = g.stopped_badly()
    if bad:
        return ("wrong", bad, {})
    found = {seat: next((states(b, 1) for b in w.boards(seat) if has(b, 1, "hexproof")), None) for seat in (1, 2)}
    if not all(found.values()):
        return ("inconclusive", "Leyline of Sanctity never reached the battlefield on both boards", found)
    problems = []
    for seat in (1, 2):
        hp = [s for s in found[seat] if s.get("kind") == "hexproof"]
        if hp != [{"kind": "hexproof", "from": "Leyline of Sanctity", "how": "while"}]:
            problems.append(f"seat {seat} was sent {hp}")
        if any(states(b, 2) for b in w.boards(seat)):
            problems.append(f"seat {seat} saw a state on Bob, who has none")
    return result(problems, "Leyline's hexproof, its card and 'while', both seats", found)


# --- grace -----------------------------------------------------------------------------------


def lasts_then_goes(short, name, deck, deal, kinds, lands, ok):
    """[name] cast: each of [kinds] ({kind: entry}) appears on both boards as given, then is gone
    from both by Alice's next turn. The first kind says "it is in effect"."""
    first = next(iter(kinds))
    policy, st = caster(name, lands)
    g = game(short, deck, deal)
    w = Watch(g)
    mark = {"on": None}

    def done(g):
        w.see()
        b1 = g.state.get(1) or {}
        if mark["on"] is None and all(has(g.state.get(s) or {}, 1, first) for s in (1, 2)):
            mark["on"] = b1.get("turn")
        # Done when both seats' boards are at least two turns later (Alice's next turn) and settled.
        return mark["on"] is not None and all(
            (g.state.get(s) or {}).get("turn", 0) >= mark["on"] + 2 for s in (1, 2))

    g.run(lambda g, f: (w.see(), policy(g, f))[1], until=done, max_turn=16)
    w.see()
    bad = g.stopped_badly()
    if bad:
        return ("wrong", bad, {})
    if mark["on"] is None:
        return ("inconclusive", f"{name} was never seen in effect on both boards", {"cast": st["cast"]})
    found, problems = {}, []
    for seat in (1, 2):
        boards = w.boards(seat)
        on = next((b for b in boards if has(b, 1, first)), None)
        found[seat] = states(on, 1)
        for kind, want in kinds.items():
            got = has(on, 1, kind)
            if got != [want]:
                problems.append(f"seat {seat}: {kind} was {got}, not {want}")
        later = [b for b in boards if b.get("turn", 0) >= mark["on"] + 2]
        if not later:
            problems.append(f"seat {seat} was sent no board from Alice's next turn")
        stale = [b.get("turn") for b in later if any(has(b, 1, k) for k in kinds)]
        if stale:
            problems.append(f"seat {seat} still showed it at turn {stale[0]}")
    return result(problems, ok, found)


def grace():
    # Cast in Alice's own turn: Angel's Grace lasts until end of turn, so by the
    # turn after it is gone.
    return lasts_then_goes(
        "grace", "Angel's Grace", [("Plains", 30), ("Angel's Grace", 30)],
        {1: {"hand": ["Plains", "Angel's Grace", "Plains", "Plains", "Plains", "Plains", "Plains"],
             "top": ["Plains", "Plains", "Plains"]}},
        {"cantLose": {"kind": "cantLose", "from": "Angel's Grace", "how": "eot"}},
        1, "Angel's Grace's can't lose, until end of turn, and gone after, both seats")


def teferi():
    return lasts_then_goes(
        "teferi", "Teferi's Protection", [("Plains", 30), ("Teferi's Protection", 30)],
        {1: {"hand": ["Plains", "Plains", "Plains", "Teferi's Protection", "Plains", "Plains", "Plains"],
             "top": ["Plains", "Plains", "Plains", "Plains"]}},
        {"lifeCantChange": {"kind": "lifeCantChange", "from": "Teferi's Protection", "how": "nextTurn",
                                  "until": 1},
               "protection": {"kind": "protection", "what": "everything"}},
        3, "Teferi's Protection's life can't change (its card, until Alice's next turn) and protection "
           "(no card), then gone, both seats")


SCENARIOS = {"leyline": leyline, "grace": grace, "teferi": teferi}

if __name__ == "__main__":
    report = {}
    for name, run in SCENARIOS.items():
        if ONLY and name not in ONLY:
            continue
        verdict, words, found = run()
        report[name] = {"verdict": verdict, "words": words, "found": found}
        print(f"== {name}: {verdict.upper()}: {words}")
    print(json.dumps(report, indent=2, ensure_ascii=False, default=str))
    sys.exit(1 if any(r["verdict"] == "wrong" for r in report.values())
             else 2 if any(r["verdict"] == "inconclusive" for r in report.values()) else 0)
