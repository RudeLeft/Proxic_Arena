"""Play a real Forge game through the worker and report what stops it.

PHASE_06 §6.105, §6.106. Phase 6's remaining work is a loop: play
until Forge asks for an interaction the adapter does not implement,
read which one, implement it, repeat. This runs one turn of that
loop in about a minute, locally, without a server, a database, a
browser or a second person.

It speaks the same transport the server does -- line-delimited JSON
on the worker's stdin/stdout -- so what it proves is what a real
match would do.

    python -I scripts/engine/play-a-game.py <worker.jar> <res-root> [strategy] [deck]

    play    play like a person: a land when one is offered, then
            an action that is NOT a mana ability. The default.
    first   take the first action Forge offers; reaches new ground
            fastest, because passing forever just decks out
    land    play lands and pass on everything else, which separates
            "can we PLAY things" from "can we TARGET things"

Decks are named in scripts/decks/harness-decks.json, which says what
each one is for. Every one of them is chosen to reach a region of
Forge's decision surface rather than to be a good deck -- a burn
deck never attacks, so it never reaches combat however long it
runs, and a deck with no creature can never be asked to sacrifice
one. Picking a deck because it reaches a branch is how this project
avoids TEST-010: code that exists, is tested, and is never called.

WHY `play` AVOIDS MANA ABILITIES. Forge offers "Mountain - {T}: Add
{R}" as an ordinary action, because it is one: a player may tap a
land for mana whenever they like. A script that always takes the
first option therefore taps every land for mana it never spends,
and then cannot pay for anything. That cost an afternoon -- 12,000
decisions, 118 turns, every spell appearing not to resolve, and a
confident report of a bug that did not exist. The lands were
simply all tapped.

Decisions answered and stubs reached are printed, and the final
GAME_ENDED carries §6.106's evidence: the Forge method that is not
implemented yet.
"""
import io
import json
import os
import subprocess
import sys
import threading
import uuid

JAR, RES = sys.argv[1], sys.argv[2]
STRATEGY = sys.argv[3] if len(sys.argv) > 3 else "play"
DECK = sys.argv[4] if len(sys.argv) > 4 else "burn"

# The decks live in a data FILE, shared with the other harness.
# Not imported: `python -I` keeps this directory off sys.path, and
# the two scripts have to agree because the workflow runs a deck
# through both -- the survey to find what is missing, this one to
# make it fail loudly and say so.
DECKS = {
    name: [(card, count) for card, count in entries]
    for name, entries in json.load(
        io.open(
            os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "decks", "harness-decks.json"),
            encoding="utf-8",
        )
    ).items()
    if not name.startswith("_")
}

proc = subprocess.Popen(
    ["java", "-jar", JAR, RES],
    stdin=subprocess.PIPE,
    stdout=subprocess.PIPE,
    stderr=subprocess.PIPE,
    text=True,
    encoding="utf-8",
    bufsize=1,
)

stderr_lines = []


def drain_stderr():
    for line in proc.stderr:
        stderr_lines.append(line.rstrip())


threading.Thread(target=drain_stderr, daemon=True).start()


def send(obj):
    proc.stdin.write(json.dumps(obj) + "\n")
    proc.stdin.flush()


def deck(entries):
    return [{"name": n, "quantity": q} for n, q in entries]


def frames():
    for line in proc.stdout:
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            yield json.loads(line)
        except ValueError:
            continue


decisions = 0
first_land = False
kinds = {}
most_permanents = 0
for frame in frames():
    kind = frame.get("type")

    if kind == "WORKER_READY":
        print("worker ready, forge", frame.get("forgeRelease"))
        send({
            "protocolVersion": 1,
            "type": "START_GAME",
            "messageId": str(uuid.uuid4()),
            "matchId": str(uuid.uuid4()),
            "players": [
                {"displayName": "Alice", "seatNumber": 1,
                 "cards": deck(DECKS[DECK])},
                {"displayName": "Bob", "seatNumber": 2,
                 "cards": deck(DECKS[DECK])},
            ],
        })

    elif kind == "GAME_STARTED":
        print("game started, turn", frame.get("turn"))

    elif kind == "MATCH_SNAPSHOT":
        # The ratio between decision kinds localises a runaway
        # (§6.189), and the biggest board tells you whether a
        # game actually happened or merely finished.
        most_permanents = max(
            most_permanents, len(frame.get("state", {}).get("battlefield", []))
        )

    elif kind == "DECISION_REQUEST":
        decisions += 1
        kinds[frame.get("kind", "?")] = kinds.get(frame.get("kind", "?"), 0) + 1
        options = frame.get("options", [])
        if decisions <= 6 or (decisions % 50 == 0):
            labels = [o.get("label") for o in options]
            print(f"decision {decisions} seat {frame.get('authorisedSeat')}: {labels}")
        if STRATEGY == "play":
            lands = [o for o in options if "Play land" in (o.get("label") or "")]
            # Never tap a land as a top-level action; see the note
            # at the top of this file.
            casts = [
                o
                for o in options
                if "Play land" not in (o.get("label") or "")
                and "Add {" not in (o.get("label") or "")
            ]
            if lands:
                action = lands[0]["actionId"]
            elif casts:
                action = casts[0]["actionId"]
            else:
                action = None
            if options:
                first_land = True
        elif STRATEGY == "land":
            # Play lands only, pass on everything else: lands need
            # no targets, so this isolates whether PLAYING works
            # from whether TARGETING does.
            lands = [o for o in options if "Mountain" in (o.get("label") or "")]
            action = lands[0]["actionId"] if lands else None
            if lands:
                first_land = True
        else:
            action = options[0]["actionId"] if options else None
            if options:
                first_land = True
        send({
            "protocolVersion": 1,
            "type": "DECISION_RESPONSE",
            "messageId": str(uuid.uuid4()),
            "decisionId": frame["decisionId"],
            "seat": frame["authorisedSeat"],
            "stateVersion": frame["stateVersion"],
            "actionId": action,
        })

    elif kind == "GAME_ENDED":
        print("\n=== GAME_ENDED ===")
        print(json.dumps(frame, indent=2))
        break

    elif kind == "ERROR":
        print("\n=== ERROR ===")
        print(json.dumps(frame, indent=2))
        break

print(f"\ndecisions answered: {decisions}")
print(f"decision kinds:     {kinds}")
print(f"biggest board seen: {most_permanents} permanents")
stubs = [line for line in stderr_lines if "STUB REACHED" in line]
if stubs:
    print("\n=== stubs reached ===")
    for line in dict.fromkeys(stubs):
        print("  ", line)
trace = [line for line in stderr_lines if "Exception" in line or "\tat net.barnflix" in line]
if trace:
    print("\n=== exception lines ===")
    for line in trace[:15]:
        print("  ", line)

proc.kill()
