"""Spec 0237 -- every Lab scenario script judges its games in the one order.

    python -I scripts/records/check-lab-verdicts.py

No worker and no games: it runs on scripts/lab/lab.py with stand-in games, then
reads every scenario script.

  order    a game that stopped badly is WRONG whatever the scenario made of
           it (an OK, an "inconclusive"); then anything seen to be wrong;
           then a moment never reached; then OK. One wrong scenario makes
           the whole check WRONG, whatever else was inconclusive. Only an
           inconclusive game is played again, and it says so. A scenario
           name that is none, and nothing played, are WRONG
  worker   a script that starts its own worker (Frames): no GAME_ENDED, a
           FAILED match or a last word of ERROR is a game that stopped badly
  scripts  every scripts/lab/check-*.py that plays with lab.py ends in lab's
           `verdict` or `play_scenarios`, with no exit code or "INCONCLUSIVE"
           of its own, and one that starts its own worker reads it by Frames

Exit 0 when all of it holds, 1 naming each thing that does not.
"""
import contextlib
import io
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "lab"))
import lab  # noqa: E402

SCRIPTS = pathlib.Path(__file__).resolve().parent.parent


class Played:
    """A stand-in game: registered as lab.Game registers itself."""

    def __init__(self, bad=None, expected=None):
        self.bad, self.expected_error = bad, expected
        self.error = {"errorCode": bad} if bad else None
        lab.PLAYED.append(self)

    def stopped_badly(self):
        return self.bad


def exit_of(call):
    """(exit code, what it printed) of a check that ends the process."""
    del lab.PLAYED[:]
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        try:
            call()
        except SystemExit as e:
            return e.code, out.getvalue()
    return None, out.getvalue()


def scenario(*games):
    """A scenario that answers the next of [(status, crash), ...] each time it is played."""
    left = list(games)

    def play():
        status, crash = left.pop(0)
        Played(crash)
        return status, f"said {status}", {}
    return play


class Proc:
    def __init__(self, *frames):
        self.stdout = iter(frames)


def own_worker(*frames, stop_after=None):
    def call():
        for i, _ in enumerate(lab.Frames(Proc(*frames)), 1):
            if i == stop_after:
                break
        lab.verdict({}, [], "fine", None)
    return call


ENDED = '{"type": "GAME_ENDED", "outcome": "WON"}\n'
FAILED = '{"type": "GAME_ENDED", "outcome": "FAILED", "detail": "x"}\n'
ERROR = '{"type": "ERROR", "errorCode": "INTERNAL", "detail": "x"}\n'
REFUSED = '{"type": "ERROR", "errorCode": "DECISION_REFUSED", "detail": "x"}\n'
BOARD = '{"type": "MATCH_SNAPSHOT"}\n'


def one(status, crash=None):
    """A one-scenario script: its own problems and inconclusive, then verdict()."""
    def call():
        Played(crash)
        lab.verdict({}, ["bad"] if status in ("wrong", "both") else [], "fine",
                    "never reached" if status in ("inconclusive", "both") else None)
    return call


def refused(code, expected):
    """A scenario whose worker must stop with [expected] and stopped with [code]."""
    def play():
        Played(code, expected)
        return "ok", "refused as it must be", {}
    return play


def many(scenarios, only=(), tries=1):
    return lambda: lab.play_scenarios(scenarios, only, tries=tries)


CASES = [
    ("one scenario: OK", one("ok"), 0, "OK: fine"),
    ("one scenario: wrong", one("wrong"), 1, "WRONG: bad"),
    ("one scenario: never reached", one("inconclusive"), 2, "INCONCLUSIVE: never reached"),
    ("one scenario: wrong and never reached is wrong", one("both"), 1, "WRONG: bad"),
    ("one scenario: a crash is not OK", one("ok", "worker exited"), 1, "worker exited"),
    ("one scenario: a crash is not 'never reached'", one("inconclusive", "worker exited"), 1, "worker exited"),
    ("scenarios: all OK", many({"a": scenario(("ok", None)), "b": scenario(("ok", None))}), 0, "b: OK"),
    ("scenarios: a crash is not OK", many({"a": scenario(("ok", "boom"))}), 1, "the game stopped: boom"),
    ("scenarios: a crash is not 'never reached'", many({"a": scenario(("inconclusive", "boom"))}), 1, "boom"),
    ("scenarios: a crash is not played again",
     many({"a": scenario(("inconclusive", "boom"), ("ok", None))}, tries=2), 1, "boom"),
    ("scenarios: one wrong, one inconclusive: wrong (D-19)",
     many({"a": scenario(("wrong", None)), "b": scenario(("inconclusive", None))}), 1, "b: INCONCLUSIVE"),
    ("scenarios: never reached", many({"a": scenario(("ok", None)), "b": scenario(("inconclusive", None))}), 2, "b: INC"),
    ("scenarios: a wrong answer is never played again",
     many({"a": scenario(("wrong", None), ("ok", None))}, tries=3), 1, "a: WRONG"),
    ("scenarios: an inconclusive game is, and says so",
     many({"a": scenario(("inconclusive", None), ("ok", None))}, tries=2), 0, "REPLAYED a: game 1"),
    ("scenarios: never reached twice fails, and gets no third game",
     many({"a": scenario(("inconclusive", None), ("inconclusive", None), ("ok", None))}, tries=2), 1, "a: INCONCLUSIVE"),
    ("scenarios: an unknown name", many({"a": scenario(("ok", None))}, ["b"]), 1, "no such scenario"),
    ("scenarios: a known name plays it alone",
     many({"a": scenario(("ok", None)), "b": scenario(("wrong", None))}, ["a"]), 0, "a: OK"),
    ("scenarios: the error a scenario means to get is no crash", many({"a": refused("NOPE", "NOPE")}), 0, "a: OK"),
    ("scenarios: any other error still is", many({"a": refused("BOOM", "NOPE")}), 1, "BOOM"),
    ("scenarios: none at all", many({}), 1, ""),
    ("own worker: a game played to its end", own_worker(BOARD, ENDED), 0, "OK"),
    ("own worker: stopped by the script", own_worker(BOARD, BOARD, BOARD, stop_after=2), 0, "OK"),
    ("own worker: a refused answer is asked again", own_worker(REFUSED, BOARD, stop_after=1), 0, "OK"),
    ("own worker: its output just ends", own_worker(BOARD, BOARD), 1, "exited without ending"),
    ("own worker: the match FAILED", own_worker(BOARD, FAILED), 1, "the match failed"),
    ("own worker: an error is its last word", own_worker(BOARD, ERROR, stop_after=2), 1, "INTERNAL"),
]

USES_LAB = re.compile(r"^(?:from lab import|import lab\b)", re.M)
ENDS = re.compile(r"^ *(?:verdict|play_scenarios|lab\.verdict|lab\.play_scenarios)\(", re.M)
OWN_EXIT = re.compile(r"""sys\.exit\((?!main\(|0\)|self_test\()[^)\n]*|\bexit\(2\)|print\([^\n]*INCONCLUSIVE""")
# A worker started only to be refused: the ERROR is the answer wanted, and output
# that just ends is no answer, which the script calls wrong.
REFUSAL = {"check-battlefield-deal.py"}
OWN_WORKER = re.compile(r"for \w+ in \w+\.stdout")


def faults_in(text, name=""):
    """What is wrong with one scenario script's way of judging, or []."""
    if not USES_LAB.search(text):
        return []
    faults = []
    if not ENDS.search(text):
        faults.append("does not end in lab.verdict or lab.play_scenarios")
    faults += [f"judges by itself: {m.group(0).strip()!r}" for m in OWN_EXIT.finditer(text)]
    if OWN_WORKER.search(text) and name not in REFUSAL:
        faults.append("reads its own worker without lab.Frames, so a crash would go unseen")
    return faults


PLANTED = [
    ("a script judged by lab passes", "from lab import Game, play_scenarios\nplay_scenarios(S, O)\n", False),
    ("a script with its own exit fails",
     "from lab import Game, verdict\nif x:\n    print('INCONCLUSIVE')\n    sys.exit(2)\nverdict(f, p, o)\n", True),
    ("a script with its own worst-of formula fails",
     "from lab import Game, verdict\nsys.exit(1 if worst == 1 else worst)\nverdict(f, p, o)\n", True),
    ("a script that never judges fails", "from lab import Game\nprint('OK')\n", True),
    ("a script reading its own worker bare fails",
     "from lab import verdict\nfor line in proc.stdout:\n    pass\nverdict(f, p, o)\n", True),
    ("a script that plays nothing is not judged", "import sys\nsys.exit(2)\n", False),
]


def main():
    failed = 0
    for name, call, want, words in CASES:
        code, said = exit_of(call)
        ok = code == want and words in said
        failed += not ok
        if not ok:
            print(f"WRONG {name}: exit {code}, wanted {want} with {words!r}: {said.strip()[-200:]!r}")
    for name, text, bad in PLANTED:
        ok = bool(faults_in(text)) == bad
        failed += not ok
        if not ok:
            print(f"WRONG {name}: {faults_in(text)}")
    judged = 0
    for path in sorted(SCRIPTS.rglob("check-*.py")):
        text = path.read_text(encoding="utf-8")
        if path.name == pathlib.Path(__file__).name or not USES_LAB.search(text):
            continue
        judged += 1
        for fault in faults_in(text, path.name):
            failed += 1
            print(f"WRONG {path.relative_to(SCRIPTS.parent).as_posix()}: {fault}")
    if not judged:
        print("WRONG: no scenario script found")
        return 1
    if failed:
        return 1
    print(f"OK: lab's verdict holds in {len(CASES)} cases, and {judged} scenario scripts judge by it alone")
    return 0


if __name__ == "__main__":
    sys.exit(main())
