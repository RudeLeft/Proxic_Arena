"""The shared harness for Mechanics Lab scenario checks (Layer B).

A scenario script imports this, gives each seat a focused deck, and
supplies a POLICY -- what to answer when a question is its business. The
harness drives the worker over its stdin/stdout protocol exactly as the
older check-*.py scripts do, and answers the routine questions (keep the
hand, play first, pay with the first source, confirm a payment, discard
the first card, no attacks or blocks) so a scenario only says what is
particular to its card.

    from lab import Game, DEFAULT, verdict
    game = Game(seat1=[("Island", 30), ...], seat2=[...])
    game.run(policy, until=lambda g: ..., max_turn=20)

A policy is called with (game, frame) for every DECISION_REQUEST and
returns an actionId, None (pass / decline), DEFAULT to let the
harness answer, HOLD to leave the question unanswered (a scenario that
ends the game another way, e.g. a concession), or CANCEL
to back out of a spell at its first "Choose one".

Run with `python -I`: the harness puts its own directory on the path, so
a scenario finds it.
"""
import json
import os
import queue
import re
import subprocess
import sys
import tempfile
import threading
import time
import uuid

DEFAULT = object()
HOLD = object()
# Back out of a spell at its first "Choose one" (answers None).
# A plain None there is taken as DEFAULT, the first mode, as before the
# Cancel existed: a scenario that cast something wants it to go ahead.
CANCEL = object()


def cancels_cast(frame):
    """This question's "no" cancels the spell being cast (about.cancel "cast")."""
    return (frame.get("about") or {}).get("cancel") == "cast"

# A worker that says nothing for this long has stopped: the game ends with
# WORKER_SILENT instead of hanging until CI kills the whole check, and the
# worker's own log is kept beside the trace.
SILENCE_S = 120
CARD = re.compile(r"card:(\d+)")
# Every Game this process made, in order: the verdict asks each
# one whether it stopped badly, so no scenario has to remember to.
PLAYED = []
CODES = {"ok": 0, "wrong": 1, "inconclusive": 2}


def now_ms():
    """When a frame was read or sent (wall clock, ms), on every trace line as `t`."""
    return int(time.time() * 1000)


def card_of(action_id):
    m = CARD.search(action_id or "")
    return f"card:{m.group(1)}" if m else None


def doing(label):
    """What an option does, for a step that picks it by its words. A
    permanent spell's plain cast carries the card's own words after it ("Mardu Scout ·
    {R}{R} · Cast Mardu Scout. Dash {1}{R}"), so "Dash" is looked for without them."""
    cast = f" · Cast {label.split(' · ', 1)[0]}."
    i = label.find(cast)
    return label if i < 0 else label[:i + len(cast)]


def _traces():
    """The trace folder or trace.jsonl a script was given after its jar and res, or None."""
    given = sys.argv[3] if len(sys.argv) > 3 else ""
    return given if given and (os.path.isdir(given) or given.endswith(".jsonl")) else None


def scenario_names():
    """The scenarios a script was asked for:
    check-x.py <worker.jar> <res-root> [trace-dir|trace.jsonl] [scenario...]"""
    traces = _traces()
    return [a for a in sys.argv[3:] if a != traces]


def trace_of(script, name):
    """Where scenario `name` writes its trace: <script>-<name>.jsonl in the
    folder given, <trace>-<name>.jsonl beside the file given, "" for none."""
    traces = _traces()
    if not traces:
        return ""
    if traces.endswith(".jsonl"):
        return traces[: -len(".jsonl")] + f"-{name}.jsonl"
    return os.path.join(traces, f"{script}-{name}.jsonl")


NAMES = {1: "Alice", 2: "Bob", 3: "Cara", 4: "Dan"}


class Game:
    def __init__(self, seat1, seat2, jar=None, res=None, trace=None, jvm=(), stops=None, deal=None,
                 sideboards=None, commanders=None, more=None):
        PLAYED.append(self)
        self.jar = jar or sys.argv[1]
        self.res = res or sys.argv[2]
        trace = trace if trace is not None else (sys.argv[3] if len(sys.argv) > 3 else None)
        # `more`: {3: deck, 4: deck}, the further seats of a Commander game for 3 or 4.
        self.decks = {1: seat1, 2: seat2, **(more or {})}
        # {seat: True}: the seat follows the one stops rule; a
        # seat without it is asked at every step, as before.
        self.stops = stops or {}
        # The owner's choice: a question that is only Done (several
        # picks made, waiting at the count) is pressed here, so a scenario
        # written before it sees the questions it always saw; one that looks
        # at the Done question itself sets this False.
        self.press_done = True
        # TEST ONLY (protocol/README.md, "the Lab's deal") -- {seat:
        # {"hand": [names], "top": [names]}}: after Forge's shuffle, the
        # opening hand holds `hand` (the rest of it from the shuffle) and
        # the draws after it are `top`, in order. A scenario names what
        # its moment needs, so the shuffle cannot leave it INCONCLUSIVE.
        # "battlefield": [names] puts those cards onto the seat's
        # battlefield before turn 1 (untapped, no sickness, no enters triggers).
        self.deal = deal or {}
        # The seat that plays first, whoever wins the opening roll
        # (the roll's winner is the one asked). Before it, the winner always
        # played first, so a game that needed one seat first passed or failed
        # on the roll (Jotun Grunt, Willbender). A scenario that wants seat 2
        # first sets it, or answers chooseStartingPlayer itself.
        self.first = 1
        # {seat: [(name, quantity)]}: the seat's optional
        # sideboard, sent with section SIDEBOARD (the engine deals it to the
        # Sideboard zone and offers a companion from it).
        self.sideboards = sideboards or {}
        # {seat: [names]}: each seat's commanders. Every seat has some, or none: it is a Commander game then.
        self.commanders = commanders or {}
        # {seat: "EASY" or "HARD"}: the seats the computer plays (computer-player/). They are never asked.
        self.computer = {}
        self.state = {}            # seat -> latest snapshot, that seat's view
        self.ended = None          # the GAME_ENDED frame
        self.error = None          # an ERROR frame that stopped the game
        # The one errorCode this scenario means the worker to stop with (a deck it
        # must refuse): not a crash. The scenario still checks it came.
        self.expected_error = None
        self.notices = {seat: [] for seat in self.decks}
        self.asked = []            # (seat, kind, prompt, labels) for every question
        self.refused = 0           # answers the worker refused (DECISION_REFUSED)
        self.turn = 0
        # The worker's own log (Forge's messages): LAB_STDERR names a file
        # for a scenario being debugged; otherwise it goes beside the trace
        # (or to a temporary file) and is kept only if the game goes silent.
        if os.environ.get("LAB_STDERR"):
            self.stderr_path = os.environ["LAB_STDERR"]
        elif trace:
            self.stderr_path = trace[: -len(".jsonl")] + ".stderr.log" if trace.endswith(".jsonl") else trace + ".stderr.log"
        else:
            self.stderr_path = tempfile.mktemp(suffix=".stderr.log")
        self.stderr_file = open(self.stderr_path, "w", encoding="utf-8")
        self.proc = subprocess.Popen(
            ["java", *jvm, "-jar", self.jar, self.res, "--lab-deal"],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=self.stderr_file,
            text=True, encoding="utf-8", bufsize=1)
        # Lines arrive through a queue so the loop can notice silence.
        self.lines = queue.Queue()

        def pump(out, q):
            for line in out:
                q.put(line)
            q.put(None)  # end of output

        threading.Thread(target=pump, args=(self.proc.stdout, self.lines), daemon=True).start()
        # Line-buffered: a scenario killed for hanging keeps every frame it
        # saw, which is the only account of what it was waiting on.
        self.trace = open(trace, "w", encoding="utf-8", buffering=1) if trace else None

    # --- the wire ------------------------------------------------------

    def send(self, obj):
        if self.trace:
            self.trace.write(json.dumps({"dir": "out", "t": now_ms(), "frame": obj}) + "\n")
        self.proc.stdin.write(json.dumps(obj) + "\n")
        self.proc.stdin.flush()

    def answer(self, frame, action_id):
        self.send({"protocolVersion": 1, "type": "DECISION_RESPONSE",
                   "messageId": str(uuid.uuid4()), "decisionId": frame["decisionId"],
                   "seat": frame["authorisedSeat"], "stateVersion": frame["stateVersion"],
                   "actionId": action_id})

    def concede(self, seat):
        """`seat` concedes, as the server would send it."""
        self.send({"protocolVersion": 1, "type": "CONCEDE",
                   "messageId": str(uuid.uuid4()), "seat": seat})

    # --- what a seat can see -----------------------------------------------

    def zone(self, seat, zone, owner=None, name=None):
        cards = self.state.get(seat, {}).get(zone, []) or []
        return [c for c in cards
                if (owner is None or c.get("seat") == owner) and (name is None or c.get("name") == name)]

    def mine(self, seat, zone="battlefield", name=None):
        return self.zone(seat, zone, owner=seat, name=name)

    def player(self, viewer, seat):
        return next((p for p in self.state.get(viewer, {}).get("players", []) if p.get("seat") == seat), {})

    def untapped_lands(self, seat, name=None):
        return [c for c in self.mine(seat) if c.get("kind") == "land" and not c.get("tapped")
                and (name is None or c.get("name") == name)]

    def card(self, seat, card_id):
        for zone in ("hand", "battlefield", "graveyard", "exile", "stack", "otherHands"):
            for c in self.state.get(seat, {}).get(zone, []) or []:
                if c.get("id") == card_id:
                    return c
        return None

    # --- options ---------------------------------------------------------------

    @staticmethod
    def labels(frame):
        return [o.get("label") or "" for o in frame.get("options", [])]

    def option(self, frame, name=None, contains=None, zone=None, land=None):
        """The first option whose card has this name (in `zone` of the asked
        seat, if given) and whose label contains `contains`."""
        seat = frame["authorisedSeat"]
        for o in frame.get("options", []):
            label = o.get("label") or ""
            if contains is not None and contains not in doing(label):
                continue
            # "Play land", or "Play this land from the top of your library (Courser of Kruphix)".
            if land is not None and ("Play land" in label or "Play this land" in label) != land:
                continue
            if name is not None:
                cid = card_of(o.get("actionId"))
                pool = self.zone(seat, zone) if zone else [c for z in ("hand", "battlefield", "graveyard", "exile")
                                                           for c in self.zone(seat, z)]
                if not any(c.get("id") == cid and c.get("name") == name for c in pool) \
                        and not label.startswith(name):
                    continue
            return o["actionId"]
        return None

    def play_land(self, frame, prefer=None):
        for name in ([prefer] if prefer else []) + [None]:
            o = self.option(frame, name=name, land=True)
            if o:
                return o
        return None

    # --- the routine questions -------------------------------------------------

    @staticmethod
    def only_done(frame):
        """The Done of a question that offers nothing else to pick, or None."""
        options = frame.get("options", [])
        done = next((o["actionId"] for o in options if o.get("actionId") in ("picks:done", "cost:done")), None)
        if done and not any(o.get("objectId") for o in options):
            return done
        return None

    def default(self, frame):
        kind = frame.get("kind")
        options = frame.get("options", [])
        if kind == "chooseSpellAbilityToPlay":
            return self.play_land(frame)
        if kind in ("declareAttackers", "declareBlockers"):
            return None
        # The owner's choice: several picks wait for Done at the count
        # ("picks:done", a cost's "cost:done"); a scenario that picked them
        # wants them used, never the cost's pass (which backs out).
        done = self.only_done(frame)
        if done:
            return done
        # A target question is not "mandatory" (passing cancels the
        # spell), so it must be named here: a scenario that cast
        # something wants it to go ahead.
        if kind == "chooseStartingPlayer":
            want = "start:play" if frame.get("authorisedSeat") == self.first else "start:draw"
            return next((o["actionId"] for o in options if o.get("actionId") == want), options[0]["actionId"] if options else None)
        if kind in ("mulliganKeepHand", "applyManaToCost", "confirmPayment",
                    "chooseCardsToDiscardToMaximumHandSize", "chooseManaAbility", "chooseTargetsFor"):
            return options[0]["actionId"] if options else None
        # A spell's first "Choose one" may be cancelled (not
        # "mandatory"), so the same holds there: the first mode.
        if kind == "chooseModeForAbility" and cancels_cast(frame):
            return options[0]["actionId"] if options else None
        return options[0]["actionId"] if (options and frame.get("mandatory")) else None

    # --- the loop -------------------------------------------------------------

    def _lines(self):
        while True:
            try:
                line = self.lines.get(timeout=SILENCE_S)
            except queue.Empty:
                self.error = {"errorCode": "WORKER_SILENT",
                              "detail": f"no frame for {SILENCE_S} s; worker log: {self.stderr_path}"}
                return
            if line is None:
                # End of the worker's output with no GAME_ENDED and no
                # ERROR: it died. Say so, so the scenario is not judged on
                # a game that never finished and the worker log is kept
                # (it is deleted only when there is no error).
                if not self.error and not self.ended:
                    try:
                        code = self.proc.wait(timeout=10)
                    except subprocess.TimeoutExpired:
                        code = self.proc.poll()
                    self.error = {"errorCode": "WORKER_EXITED",
                                  "detail": f"worker exited (code {code}) without a frame; "
                                            f"worker log: {self.stderr_path}"}
                return
            yield line

    def run(self, policy, until=lambda g: False, max_turn=20, on_options=None):
        """[on_options](game, frame), when given, hears each DECISION_OPTIONS
        frame (a search's answer, such as a card name): it may answer the
        question it searched for with Game.answer."""
        if self.stderr_file.closed:
            # A Game plays once: run() ends by killing the worker and closing
            # the trace. A second run() would read the dead worker's last queued
            # frames into the closed trace and crash. Say so as the game's error instead, so the
            # scenario fails with a reason: put the whole wait in one `until`.
            self.error = {"errorCode": "RUN_AFTER_END",
                          "detail": "Game.run() called again after the game stopped; a Game plays once"}
            return self
        last_question = None
        retried = set()  # questions whose refused pass was answered again
        for line in self._lines():
            line = line.strip()
            if not line.startswith("{"):
                continue
            try:
                frame = json.loads(line)
            except ValueError:
                continue
            if self.trace:
                self.trace.write(json.dumps({"dir": "in", "t": now_ms(), "frame": frame}) + "\n")
            kind = frame.get("type")
            if kind == "WORKER_READY":
                def cards(deck):
                    out = []
                    for entry in deck:
                        name, qty = entry[0], entry[-1]
                        card = {"name": name, "quantity": qty}
                        if len(entry) == 4:
                            card["set"], card["number"] = entry[1], entry[2]
                        out.append(card)
                    return out
                def seat(n, name):
                    out = {"displayName": name, "seatNumber": n, "cards": cards(self.decks[n])}
                    for card in cards(self.sideboards.get(n) or []):
                        out["cards"].append(dict(card, section="SIDEBOARD"))
                    for name in self.commanders.get(n) or []:
                        out["cards"].append({"name": name, "quantity": 1, "section": "COMMANDER"})
                    if n in self.computer:
                        out["computer"] = self.computer[n]
                    if n in self.stops:
                        out["stops"] = self.stops[n]
                    if n in self.deal:
                        out["labDeal"] = {k: list(v) for k, v in self.deal[n].items()}
                    return out
                self.send({"protocolVersion": 1, "type": "START_GAME",
                           "messageId": str(uuid.uuid4()), "matchId": str(uuid.uuid4()),
                           "players": [seat(n, NAMES[n]) for n in sorted(self.decks)]})
                continue
            if kind == "MATCH_SNAPSHOT":
                s = frame.get("state") or {}
                self.state[s.get("seat")] = s
                self.turn = s.get("turn") or self.turn
                for text in s.get("notices", []) or []:
                    if text not in self.notices.setdefault(s.get("seat"), []):
                        self.notices[s.get("seat")].append(text)
                if until(self) or self.turn > max_turn:
                    break
                continue
            if kind == "DECISION_OPTIONS" and on_options:
                on_options(self, frame)
                continue
            if kind == "GAME_ENDED":
                self.ended = frame
                break
            if kind == "ERROR" and frame.get("errorCode") == "DECISION_REFUSED":
                self.refused += 1
                # The worker refuses a pass where the rules leave no "no"
                # and goes on waiting; answer it properly rather than wait
                # with it (a marvel game passed on the legend rule's
                # "keep which one?" and both sides waited).
                # Once per question, with its first option: never a loop of
                # refused answers.
                if frame.get("detail") == "PASS_NOT_ALLOWED" and last_question \
                        and frame.get("decisionId") == last_question["decisionId"] \
                        and last_question["decisionId"] not in retried and last_question.get("options"):
                    retried.add(last_question["decisionId"])
                    self.answer(last_question, last_question["options"][0]["actionId"])
                continue
            if kind == "ERROR":
                self.error = frame
                break
            if kind != "DECISION_REQUEST":
                continue
            self.asked.append((frame["authorisedSeat"], frame.get("kind"), frame.get("prompt"), self.labels(frame)))
            done = self.only_done(frame) if self.press_done else None
            if done:
                last_question = frame
                self.answer(frame, done)
                continue
            choice = policy(self, frame)
            if choice is HOLD:
                continue
            if choice is CANCEL:
                # The scenario backs out on purpose (None).
                choice = None
            elif choice is DEFAULT or (choice is None and (frame.get("mandatory") or cancels_cast(frame))):
                # No pass on a question the rules make you answer.
                choice = self.default(frame)
            last_question = frame
            self.answer(frame, choice)
        self.proc.kill()
        try:
            self.proc.wait(timeout=10)  # Windows keeps a live process's files
        except subprocess.TimeoutExpired:
            pass
        self.stderr_file.close()
        if self.trace:
            self.trace.close()
        if not self.error and not os.environ.get("LAB_STDERR"):
            try:
                os.remove(self.stderr_path)
            except OSError:
                pass
        return self

    def stopped_badly(self):
        """Why the game stopped, when it was not the scenario that stopped it."""
        if self.error:
            return f"worker error {self.error.get('errorCode')}: {self.error.get('detail')}"
        if self.ended and self.ended.get("outcome") == "FAILED":
            return f"the match failed: {self.ended.get('detail')}"
        return None


# --- what the boards showed ---------------------------------------

class Watch:
    """Every snapshot each seat was sent, once each, in order: call see() in
    the game's `until`. A script that reads more out of them adds to it."""

    def __init__(self, g):
        self.g = g
        self.seen = {1: {}, 2: {}}

    def see(self):
        for seat in (1, 2):
            s = self.g.state.get(seat)
            if s and s.get("stateRevision") not in self.seen[seat]:
                self.seen[seat][s.get("stateRevision")] = s

    def boards(self, seat):
        return list(self.seen[seat].values())

    def listed(self, seat, key):
        """Every entry of the boards' list `key` ("moves", "stack" ...), in order."""
        return [e for s in self.boards(seat) for e in s.get(key) or []]


def stack_of(g, seat=1):
    return (g.state.get(seat) or {}).get("stack") or []


def stack_empty(g):
    """Both seats' boards show an empty stack."""
    return not stack_of(g, 1) and not stack_of(g, 2)


def named(g, f, name):
    """The option casting [name] from the asked player's hand, if it can be paid for."""
    seat = f["authorisedSeat"]
    for o in f["options"]:
        label = o.get("label") or ""
        if o.get("payable") is False or "Play land" in label:
            continue
        cid = card_of(o.get("actionId"))
        if any(c.get("id") == cid and c.get("name") == name for c in g.zone(seat, "hand")):
            return o["actionId"]
    return None


# --- the verdict -------------------------------------------------
#
# One order, decided here and nowhere else:
#   1. a game that crashed or stopped badly      WRONG (exit 1)
#   2. anything seen to be wrong                 WRONG (exit 1)
#   3. the moment was never reached              INCONCLUSIVE (exit 2)
#   4. otherwise                                 OK (exit 0)
# CI plays an inconclusive scenario once more (exit 2) and never a wrong one,
# so a crash or a wrong answer reported as 2 would be replayed away.

def crashes(games=None):
    """Why each of these games (every one played, by default) stopped badly."""
    def meant(g):
        code = getattr(g, "expected_error", None)
        return code is not None and (g.error or {}).get("errorCode") == code
    return [why for why in (g.stopped_badly() for g in (PLAYED if games is None else games) if not meant(g)) if why]


def settle(problems, ok, found, inconclusive=None, games=()):
    """(status, text, found) in the one order. `problems` is everything seen
    to be wrong so far, also when the moment itself was never reached;
    `inconclusive` says what was missing, or is None."""
    wrong = list(dict.fromkeys([f"the game stopped: {c}" for c in crashes(games)] + [p for p in problems if p]))
    if wrong:
        return "wrong", "; ".join(wrong), found
    if inconclusive:
        return "inconclusive", inconclusive, found
    return "ok", ok, found


def verdict(found, problems, ok, inconclusive=None):
    """Print the evidence and exit 0 / 1 / 2, for a script that is one
    scenario: every game it played is asked whether it stopped badly."""
    print(json.dumps(found, indent=2, ensure_ascii=False, default=str))
    status, text, _ = settle(problems, ok, found, inconclusive, PLAYED)
    print(f"{status.upper()}: {text}")
    sys.exit(CODES[status])


def chosen(scenarios, only):
    """The scenarios to play: all, or those named. A name that is not one
    (or a trace folder that does not exist) ends the check with exit 1: it
    used to play nothing and say OK."""
    unknown = [n for n in only if n not in scenarios]
    if unknown:
        print(f"WRONG: no such scenario, or no such trace folder: {', '.join(unknown)}\n"
              f"  scenarios: {', '.join(scenarios)}")
        sys.exit(1)
    return [n for n in scenarios if not only or n in only]


def play_scenario(name, scenario, tries=1):
    """One scenario's (status, text, found), over every game it played. Only
    an inconclusive game is played again (up to `tries`), and says so."""
    for attempt in range(1, tries + 1):
        first = len(PLAYED)
        status, text, found = scenario()
        if status not in CODES:
            raise ValueError(f"{name}: a scenario answers ok, wrong or inconclusive, not {status!r}")
        stopped = crashes(PLAYED[first:])
        if stopped:
            # First whatever the scenario made of it: a game that died early
            # is no "never reached its moment", and no OK either.
            said = "" if status == "ok" else f" ({status}: {text})"
            return "wrong", f"the game stopped: {'; '.join(dict.fromkeys(stopped))}{said}", found
        if status != "inconclusive":
            break
        if attempt < tries:
            print(f"REPLAYED {name}: game {attempt} never reached its moment ({text}); one more game", flush=True)
    return status, text, found


def play_scenarios(scenarios, only=(), tries=1, show=1500, evidence=False):
    """Every scenario ({name: function}) played and judged; exits 0 / 1 / 2.
    One wrong answer makes the whole check wrong, whatever else was
    inconclusive. `evidence` prints what an OK scenario saw as well."""
    codes = []
    for name in chosen(scenarios, only):
        print(f"{name}: playing", flush=True)  # so a run killed from outside says which
        status, text, found = play_scenario(name, scenarios[name], tries)
        # It has had its one more game (AGENTS TEST-013): failed, so CI plays none after it.
        codes.append(1 if status == "inconclusive" and tries > 1 else CODES[status])
        print(f"{name}: {status.upper()}: {text}")
        if status != "ok" or evidence:
            print("  " + json.dumps(found, ensure_ascii=False, default=str)[:show])
        sys.stdout.flush()
    sys.exit(worst_of(codes))


def worst_of(codes):
    """Wrong (1) outranks inconclusive (2) outranks OK (0); nothing played is wrong."""
    return 1 if 1 in codes or not codes else max(codes)


# --- a check that drives its own worker ------------------------------------------

class Frames:
    """The output of a worker the script started itself, line by line:
    `for line in Frames(proc):`. It counts as a game played, so `verdict`
    asks it too: a worker whose output ended with no GAME_ENDED, a match that
    FAILED, or an ERROR as the last thing said (a refused answer is followed
    by the question again) stopped badly."""

    def __init__(self, proc):
        self.proc, self.last, self.ran_out = proc, {}, False
        PLAYED.append(self)

    def __iter__(self):
        for line in self.proc.stdout:
            if line.lstrip().startswith("{"):
                try:
                    self.last = json.loads(line)
                except ValueError:
                    pass
            yield line
        self.ran_out = True

    def stopped_badly(self):
        kind = self.last.get("type")
        if kind == "GAME_ENDED":
            return f"the match failed: {self.last.get('detail')}" if self.last.get("outcome") == "FAILED" else None
        if kind == "ERROR" and (self.ran_out or self.last.get("errorCode") != "DECISION_REFUSED"):
            return f"worker error {self.last.get('errorCode')}: {self.last.get('detail')}"
        return "the worker exited without ending the game" if self.ran_out else None
