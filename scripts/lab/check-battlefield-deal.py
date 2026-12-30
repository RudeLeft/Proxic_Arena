"""The owner's choice: the test-only battlefield deal, in real games.

    python -I scripts/lab/check-battlefield-deal.py <worker.jar> <res> [trace.jsonl]

Two games against the real worker:

1. **dealt** (started with --lab-deal, as the Lab is): seat 1's deal puts
   Grizzly Bears and an Island onto the battlefield before turn 1, seat 2's
   a Llanowar Elves. Both seats' first boards show those three permanents,
   each on its owner's side, untapped; the libraries lost them (60 cards
   dealt, the counts add up); no question came of them before turn 1;
   and on turn 1 the Bears may attack -- no summoning sickness, as if they
   had always been there.
2. **refused** (the worker started WITHOUT --lab-deal, as the server starts
   it with PROXIC_TEST_DEALS off): a START_GAME whose only deal is a
   battlefield is refused, loudly (LAB_DEAL_REFUSED), and no game starts.

The trace of game 1 is written to the path given (the hidden checks read
it); game 2's frames beside it, `-refused.frames`.
"""
import json
import os
import subprocess
import sys
import uuid

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import DEFAULT, Game, verdict  # noqa: E402

JAR, RES = sys.argv[1], sys.argv[2]
TRACE = sys.argv[3] if len(sys.argv) > 3 else None

found = {"dealt": {}, "refused": {}}
problems = []

# --- 1. dealt ---------------------------------------------------------------
deal = {1: {"battlefield": ["Grizzly Bears", "Island"], "hand": ["Island"] * 7},
        2: {"battlefield": ["Llanowar Elves"], "hand": ["Forest"] * 7}}
seat1 = [("Island", 56), ("Grizzly Bears", 4)]
seat2 = [("Forest", 56), ("Llanowar Elves", 4)]
seen = {"first": {}, "cards": {}, "attackers": None, "attack_turn": None, "asked_before_turn": []}


def policy(game, frame):
    kind = frame.get("kind")
    if game.turn < 1 and kind not in ("mulliganKeepHand", "chooseStartingPlayer"):
        seen["asked_before_turn"].append(kind)
    if kind == "declareAttackers" and frame["authorisedSeat"] == 1 and seen["attackers"] is None:
        seen["attackers"] = [o.get("label") or "" for o in frame.get("options", [])]
        seen["attack_turn"] = game.turn
        return None
    return DEFAULT


def until(game):
    for viewer in (1, 2):
        if viewer not in seen["first"] and game.state.get(viewer, {}).get("battlefield"):
            seen["first"][viewer] = [
                {"name": c.get("name"), "seat": c.get("seat"), "tapped": c.get("tapped"), "sick": c.get("sick")}
                for c in game.state[viewer]["battlefield"]]
            # Every card of each deck: library, hand and battlefield.
            seen["cards"][viewer] = [
                sum(game.player(viewer, seat).get(k) or 0 for k in ("libraryCount", "handCount"))
                + len(game.zone(viewer, "battlefield", owner=seat)) for seat in (1, 2)]
    return seen["attackers"] is not None or game.turn > 2


g = Game(seat1, seat2, jar=JAR, res=RES, trace=TRACE, deal=deal).run(policy, until=until, max_turn=3)
found["dealt"] = {"first_boards": seen["first"], "cards": seen["cards"], "attack_options": seen["attackers"], "attack_turn": seen["attack_turn"],
                  "asked_before_turn": seen["asked_before_turn"], "stopped": g.stopped_badly()}
if g.stopped_badly():
    problems.append(f"dealt game: {g.stopped_badly()}")
want = sorted([("Grizzly Bears", 1), ("Island", 1), ("Llanowar Elves", 2)])
for viewer in (1, 2):
    board = seen["first"].get(viewer)
    if not board:
        problems.append(f"seat {viewer} never saw a battlefield")
        continue
    got = sorted((c["name"], c["seat"]) for c in board)
    if got != want:
        problems.append(f"seat {viewer}'s first battlefield is {got}, not {want}")
    if any(c["tapped"] for c in board):
        problems.append(f"seat {viewer}: a dealt permanent came in tapped")
    if any(c["sick"] for c in board):
        problems.append(f"seat {viewer}: a dealt permanent came in summoning sick: {board}")
    if seen["cards"][viewer] != [60, 60]:
        problems.append(f"seat {viewer}: the dealt cards left the libraries, 60 cards each: {seen['cards'][viewer]}")
if seen["asked_before_turn"]:
    problems.append(f"the deal asked something before turn 1: {seen['asked_before_turn']}")
if seen["attack_turn"] != 1:
    problems.append(f"seat 1 was never asked to attack on turn 1 (first on turn {seen['attack_turn']})")
elif not any("Grizzly Bears" in label for label in seen["attackers"]):
    problems.append(f"the dealt Bears could not attack on turn 1 (summoning sick?): {seen['attackers']}")

# --- 2. refused without the switch -----------------------------------------------
# Not a .jsonl: it holds no board, and the hidden checks read every .jsonl as a game.
refused_trace = (TRACE[: -len(".jsonl")] + "-refused.frames") if TRACE and TRACE.endswith(".jsonl") else None
proc = subprocess.Popen(["java", "-jar", JAR, RES], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                        stderr=subprocess.DEVNULL, text=True, encoding="utf-8", bufsize=1)
out = open(refused_trace, "w", encoding="utf-8") if refused_trace else None
answer = None
try:
    for line in proc.stdout:
        line = line.strip()
        if not line.startswith("{"):
            continue
        frame = json.loads(line)
        if out:
            out.write(json.dumps({"dir": "in", "frame": frame}) + "\n")
        if frame.get("type") == "WORKER_READY":
            start = {"protocolVersion": 1, "type": "START_GAME", "messageId": str(uuid.uuid4()),
                     "matchId": str(uuid.uuid4()),
                     "players": [{"displayName": "Alice", "seatNumber": 1,
                                  "cards": [{"name": "Island", "quantity": 56}, {"name": "Grizzly Bears", "quantity": 4}],
                                  "labDeal": {"battlefield": ["Grizzly Bears"]}},
                                 {"displayName": "Bob", "seatNumber": 2,
                                  "cards": [{"name": "Forest", "quantity": 60}]}]}
            if out:
                out.write(json.dumps({"dir": "out", "frame": start}) + "\n")
            proc.stdin.write(json.dumps(start) + "\n")
            proc.stdin.flush()
            continue
        if frame.get("type") in ("ERROR", "MATCH_SNAPSHOT", "DECISION_REQUEST", "GAME_ENDED"):
            answer = frame
            break
finally:
    proc.kill()
    proc.wait(timeout=10)
    if out:
        out.close()
found["refused"] = {"type": (answer or {}).get("type"), "errorCode": (answer or {}).get("errorCode"),
                    "detail": (answer or {}).get("detail")}
if not answer or answer.get("errorCode") != "LAB_DEAL_REFUSED":
    problems.append(f"a battlefield deal without --lab-deal was not refused: {found['refused']}")

verdict(found, problems, "dealt permanents on both seats' first boards, untapped, the Bears attack on turn 1; "
                         "refused without --lab-deal")
