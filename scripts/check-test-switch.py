"""Spec 0098 (F-0098-B), Phase 11 P11-D0 -- the test-only switches are never set for production.

    python -I scripts/check-test-switch.py [repo-root]

PROXIC_TEST_DEALS=true lets a browser test deal set cards (the server then
starts the worker with --lab-deal and mounts POST /api/matches/test-deal).
PROXIC_TEST_TIMING=true writes timing marks to the server's log and each
match's worker log (P11-D0's timeline measure). PROXIC_TEST_DELTA_CHECK=true
adds the whole board to every MATCH_DELTA for the page to compare (P11-D4's
browser gate). PROXIC_TEST_MAIL_DIR=<folder> writes every email to that
folder instead of sending it (spec 0154, the real-click run).
PROXIC_TEST_DISCORD_URL=<a stand-in> points the Discord bot at a stand-in
Discord (spec 0155). PROXIC_TEST_SCRYFALL_URL=<a stand-in> points the card
list's check at a stand-in Scryfall (spec 0268). Each belongs only in the
test overrides. This fails if the production compose files or the
Dockerfile (the image's defaults) mention any of them at all -- not just
"=true": a line passing it through from .env would let a host's settings
file switch it on -- and if an override stops naming its switch (the name
changed, and the check would be guarding nothing).

Spec 0268 (AGENTS CARD-002: no test, CI run or preflight talks to Scryfall):
the test overrides also keep the card list's check off -- "0" in CI, 0 on a
local stack unless its shell says otherwise -- and the server's own default
(ServerConfig.cardListHours, what every Kotlin test gets) stays 0.

Spec 0219 (Phase 12 Decision 93): the Lab's dice (forge-worker LabDice) ride the
same switch -- the worker takes them only in a seat's labDeal, which it accepts only
with --lab-deal, which the server adds only with PROXIC_TEST_DEALS. This also holds
the worker's source to it: Forge's MyRandom.setRandom is called only in LabDice.java;
LabDice.install only in GameHost.java, there only with the dice a seat's deal names.

    python -I scripts/check-test-switch.py --self-test     each planted fault must be caught

Exit 0 when clean, 1 naming each offending line.
"""
import os
import re
import sys

SELF_TEST = sys.argv[1:] == ["--self-test"]
ROOT = sys.argv[1] if len(sys.argv) > 1 and not SELF_TEST else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
WORKER = os.path.join("forge-worker", "src", "main", "java")
DICE = "net/barnflix/proxic/worker/game/LabDice.java"
HOST = "net/barnflix/proxic/worker/game/GameHost.java"


def dice_problems(sources):
    """Spec 0219 -- {path under WORKER, "/"-separated: text}: who may set Forge's randomness."""
    out = []
    for path, text in sorted(sources.items()):
        for number, line in enumerate(text.splitlines(), 1):
            code = line.split("//", 1)[0]
            if re.search(r"\bMyRandom\s*\.\s*setRandom\s*\(", code) and path != DICE:
                out.append(f"{path}:{number}: only LabDice may set Forge's MyRandom: {line.strip()}")
            if re.search(r"\bLabDice\s*\.\s*install\s*\(", code) and path != HOST:
                out.append(f"{path}:{number}: only GameHost may install the Lab's dice: {line.strip()}")
    host = sources.get(HOST, "")
    calls = re.findall(r"\bLabDice\s*\.\s*install\s*\(([^)]*)\)", host)
    if calls != ["labDice"]:
        out.append(f"{HOST}: LabDice.install must be called once, with labDice (found {calls})")
    if not re.search(r"labDice\.addAll\(seat\.deal\.dice\)", host) or \
            not re.search(r"if \(!labDice\.isEmpty\(\)\)", host):
        out.append(f"{HOST}: labDice must come only from the seats' deals, installed only when one names a die")
    if "MyRandom.setRandom(" not in sources.get(DICE, ""):
        out.append(f"{DICE}: no MyRandom.setRandom (renamed? the check guards nothing)")
    return out


def worker_sources(root):
    out = {}
    base = os.path.join(root, WORKER)
    for folder, _, files in os.walk(base):
        for name in files:
            if name.endswith(".java"):
                path = os.path.join(folder, name)
                with open(path, encoding="utf-8") as f:
                    out[os.path.relpath(path, base).replace(os.sep, "/")] = f.read()
    return out


if SELF_TEST:
    good = worker_sources(ROOT)
    assert not dice_problems(good), dice_problems(good)
    bites = {
        "setRandom outside LabDice": dict(good, **{"x/Other.java": "forge.util.MyRandom.setRandom(new Random());"}),
        "install outside GameHost": dict(good, **{"x/Other.java": "LabDice.install(List.of());"}),
        "installed without a deal": dict(good, **{HOST: good[HOST].replace("if (!labDice.isEmpty())", "if (true)")}),
        "dice from elsewhere": dict(good, **{HOST: good[HOST].replace("labDice.addAll(seat.deal.dice)",
                                                                        "labDice.addAll(List.of())")}),
        "installed twice": dict(good, **{HOST: good[HOST] + "\nLabDice.install(labDice);\n"}),
        "LabDice renamed": {k: v for k, v in good.items() if k != DICE},
    }
    for name, sources in bites.items():
        assert dice_problems(sources), f"bite {name!r} not caught"
    assert not dice_problems(dict(good, **{"x/Other.java": "// MyRandom.setRandom( in a comment"}))
    print(f"check-test-switch self-test passed: {len(bites)} planted faults caught")
    sys.exit(0)
PRODUCTION = ("docker-compose.yml", "docker-compose.unraid.yml", "Dockerfile")
# Each switch: the test overrides that must name it, and how.
SWITCHES = {
    # Always on in the local and CI stacks.
    "PROXIC_TEST_DEALS": {
        "docker-compose.local.yml": r'"true"',
        "docker-compose.ci.yml": r'"true"',
    },
    # The local stack only, off unless the shell bringing it up says so.
    "PROXIC_TEST_TIMING": {
        "docker-compose.local.yml": r'"\$\{PROXIC_TEST_TIMING:-false\}"',
    },
    # P11-D4: always on in CI, on in the local stack unless the shell says
    # otherwise (the measuring kit turns it off).
    "PROXIC_TEST_DELTA_CHECK": {
        "docker-compose.local.yml": r'"\$\{PROXIC_TEST_DELTA_CHECK:-true\}"',
        "docker-compose.ci.yml": r'"true"',
    },
    # Spec 0154: the local stack only, off (empty) unless the shell names a
    # folder; every email is then written there instead of sent.
    "PROXIC_TEST_MAIL_DIR": {
        "docker-compose.local.yml": r'"\$\{PROXIC_TEST_MAIL_DIR:-\}"',
    },
    # Spec 0155: Discord at a stand-in. The local stack takes it from the
    # shell (ci/local-stack.sh sets it); CI names the runner's port.
    "PROXIC_TEST_DISCORD_URL": {
        "docker-compose.local.yml": r'"\$\{PROXIC_TEST_DISCORD_URL:-\}"',
        "docker-compose.ci.yml": r'"http://host\.docker\.internal:9080"',
    },
    # Spec 0268: the local stack only, empty unless the shell names a stand-in.
    "PROXIC_TEST_SCRYFALL_URL": {
        "docker-compose.local.yml": r'"\$\{PROXIC_TEST_SCRYFALL_URL:-\}"',
    },
}
# Spec 0268 (CARD-002): settings a production server uses that every test stack keeps off.
OFF_IN_TESTS = {
    "PROXIC_CARD_LIST_HOURS": {
        "docker-compose.local.yml": r'"\$\{PROXIC_CARD_LIST_HOURS:-0\}"',
        "docker-compose.ci.yml": r'"0"',
    },
}
SERVER_CONFIG = os.path.join("server", "src", "main", "kotlin", "net", "barnflix", "proxic", "ServerConfig.kt")

problems = []
for name in PRODUCTION:
    path = os.path.join(ROOT, name)
    if not os.path.isfile(path):
        problems.append(f"{name}: missing (cannot check it)")
        continue
    with open(path, encoding="utf-8") as f:
        for number, line in enumerate(f, 1):
            for switch in SWITCHES:
                if switch in line:
                    problems.append(f"{name}:{number}: production must never set {switch}: {line.strip()}")

for switch, overrides in SWITCHES.items():
    for name, value in overrides.items():
        with open(os.path.join(ROOT, name), encoding="utf-8") as f:
            text = f.read()
        if not re.search(rf"^\s*{switch}:\s*{value}\s*$", text, re.MULTILINE):
            problems.append(f"{name}: does not set {switch} as expected (renamed? the check guards nothing)")

for setting, overrides in OFF_IN_TESTS.items():
    for name, value in overrides.items():
        with open(os.path.join(ROOT, name), encoding="utf-8") as f:
            if not re.search(rf"^\s*{setting}:\s*{value}\s*$", f.read(), re.MULTILINE):
                problems.append(f"{name}: does not keep {setting} off as expected (a test stack would talk to Scryfall)")
with open(os.path.join(ROOT, SERVER_CONFIG), encoding="utf-8") as f:
    if not re.search(r"^\s*val cardListHours: Long = 0,\s*$", f.read(), re.MULTILINE):
        problems.append(f"{SERVER_CONFIG}: cardListHours must default to 0, so no Kotlin test asks Scryfall")

problems += dice_problems(worker_sources(ROOT))

if problems:
    print("\n".join(problems))
    sys.exit(1)
for switch, overrides in SWITCHES.items():
    print(f"{switch}: set only in {', '.join(overrides)}; not in {', '.join(PRODUCTION)}")
for setting, overrides in OFF_IN_TESTS.items():
    print(f"{setting}: kept off in {', '.join(overrides)} and by ServerConfig's default")
print("the Lab's dice: MyRandom.setRandom only in LabDice, installed only by GameHost from a deal's dice")
