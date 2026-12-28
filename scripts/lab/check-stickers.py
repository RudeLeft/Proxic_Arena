"""Spec 0218 -- Unfinity's stickers in real games (Phase 12 Decision 92).

    python -I scripts/lab/check-stickers.py <worker.jar> <res> [trace.jsonl]
    python -I scripts/lab/check-stickers.py --self-test
    STICKERS_ONLY=<game,game> plays only those.

Plays, against the real worker, each a game of its own (its trace beside the one named:
stickers.jsonl -> stickers-goblin.jsonl ...). Seat 1's deck holds a card that uses stickers,
so the worker gives it sheets: the Lab names three (TEST ONLY, --lab-deal) so the answers are
known; seat 2's deck has none, and its boards carry no sheets of its own.

  goblin     _____ Goblin's name sticker (Q1 A, mandatory once its trigger says yes): seat 1 is
             asked chooseSticker with its three sheets as on paper, only name stickers offered,
             the rest marked with the game's reason; takes "Minotaur". No position question (the
             blank fills itself, CR 123.6a). The Goblin is "Minotaur Goblin" on both seats'
             boards, printed name "_____ Goblin", with the sticker; the sheet says "used" on
             both seats. Seat 2 reads "Alice put a name sticker on _____ Goblin. It's now
             Minotaur Goblin." with the card; seat 1 reads no such report (Q6 A).
  prancers   Lineprancers: two tickets, then a size sticker on a creature Alice owns, paid for
             with both tickets (a ticket payment). Only size stickers of two tickets or less
             are offered; the dearer ones say "Needs N tickets. You have 2."; afterwards Alice
             has no tickets and Lineprancers' size is the sticker's, set by "a sticker (...)".
  elephant   Aerialephant puts a name sticker on itself (no blank): seat 1 is asked where the
             word goes (Q2 A), each answer a finished name ("Hot Dog Aerialephant",
             "Aerialephant Hot Dog"); the first becomes its name.
  pin        Pin Collection for X=2: an ability sticker with no ticket cost (only ability
             stickers of cost 2 or less offered, none with a ticket price); the sticker's
             keyword is on Pin Collection, named as from the sticker.
  mutate     Gemrazer mutated over the stickered Goblin (the merged creature is "Minotaur
             Gemrazer": the sticker is the permanent's), then exiled by Swords to Plowshares:
             Alice is asked which card keeps the stickers (Q3 A, CR 123.5c), in the choosing
             window, one card, no pass.

Exit 0 when every game holds, 1 when one is WRONG, 2 when one never reached its moment
(INCONCLUSIVE).
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

SHEETS = ["Ancestral Hot Dog Minotaur", "Spooky Clown Mox", "Weird Angel Flame"]
GOBLIN_SAID = "Alice put a name sticker on _____ Goblin. It's now Minotaur Goblin."
YES = {"custom": "answerButton", "label": "yes"}


def goblin():
    return {"group": "SPEC-0218-GOBLIN", "card": "Minotaur Goblin",
            "seat1": {"hand": ["_____ Goblin"], "battlefield": ["Mountain", "Mountain", "Mountain"],
                      "fill": "Mountain", "stickerSheets": SHEETS},
            "steps": [{"cast": "_____ Goblin"}, YES, {"answer": "Minotaur (name)"}, {"pass": "resolved"},
                      {"shoot": "after"}, {"pass": "turn"}],
            "witness": {"field": "states:stickers"}, "maxTurn": 4}


def prancers():
    return {"group": "SPEC-0218-PRANCERS", "card": "Lineprancers",
            "seat1": {"hand": ["Lineprancers"], "battlefield": ["Forest", "Forest"], "fill": "Forest",
                      "stickerSheets": SHEETS},
            "steps": [{"cast": "Lineprancers"}, {"target": "Lineprancers"}, {"answer": "(size), 2 tickets"},
                      {"pass": "resolved"}, {"shoot": "after"}, {"pass": "turn"}],
            "witness": {"field": "states:stickers"}, "maxTurn": 4}


def elephant():
    return {"group": "SPEC-0218-ELEPHANT", "card": "Hot Dog Aerialephant",
            "seat1": {"hand": ["Aerialephant"], "battlefield": ["Plains", "Plains", "Plains", "Plains"],
                      "fill": "Plains", "stickerSheets": SHEETS},
            "steps": [{"cast": "Aerialephant"}, {"target": "Aerialephant"}, {"answer": "Hot Dog (name)"},
                      {"answer": "Hot Dog Aerialephant"}, {"pass": "resolved"}, {"shoot": "after"},
                      {"pass": "turn"}],
            "witness": {"field": "states:stickers"}, "maxTurn": 4}


def pin():
    return {"group": "SPEC-0218-PIN", "card": "Pin Collection",
            "seat1": {"hand": ["Pin Collection"], "battlefield": ["Plains", "Plains", "Plains"], "fill": "Plains",
                      "stickerSheets": SHEETS},
            "steps": [{"cast": "Pin Collection"}, {"answer": "2"}, {"answer": "(ability)"}, {"pass": "resolved"},
                      {"shoot": "after"}, {"pass": "turn"}],
            "witness": {"field": "states:stickers"}, "maxTurn": 4}


def mutate():
    return {"group": "SPEC-0218-MUTATE", "card": "Gemrazer",
            "seat1": {"hand": ["_____ Goblin", "Gemrazer", "Swords to Plowshares"],
                      "battlefield": ["Mountain", "Mountain", "Mountain", "Forest", "Forest", "Forest", "Plains"],
                      "fill": "Mountain", "stickerSheets": SHEETS},
            "steps": [{"cast": "_____ Goblin"}, YES, {"answer": "Minotaur (name)"}, {"pass": "resolved"},
                      {"cast": "Gemrazer", "contains": "Mutate"}, {"target": "Minotaur Goblin"},
                      {"answer": "Gemrazer"}, {"pass": "resolved"},
                      {"cast": "Swords to Plowshares"}, {"target": "Minotaur Gemrazer"},
                      {"answer": "first"}, {"target": "Gemrazer"}, {"pass": "resolved"}, {"shoot": "after"}],
            "witness": {"question": "chooseSingleEntityForEffect", "card": "Gemrazer"}, "maxTurn": 4}


def frames(trace):
    with open(trace, encoding="utf-8") as fh:
        for line in fh:
            try:
                entry = json.loads(line)
            except ValueError:
                continue
            frame = entry.get("frame")
            if isinstance(frame, dict) and entry.get("dir", "in") == "in":
                yield frame


def boards(trace):
    for f in frames(trace):
        if f.get("type") == "MATCH_SNAPSHOT":
            state = f.get("state") or {}
            yield f.get("seat") or state.get("seat"), state


def questions(trace, kind=None):
    for f in frames(trace):
        if f.get("type") == "DECISION_REQUEST" and (kind is None or f.get("kind") == kind):
            yield f.get("authorisedSeat"), f


def reports(trace, seat):
    for s, b in boards(trace):
        a = b.get("action")
        if s == seat and isinstance(a, dict):
            yield from [a] + list(a.get("gathered") or [])


def card_named(trace, seat, name):
    """The last board of [seat]'s card [name] on the battlefield, or None."""
    found = None
    for s, b in boards(trace):
        if s == seat:
            for c in b.get("battlefield") or []:
                if c.get("name") == name:
                    found = c
    return found


def sheet_stickers(trace, seat, owner=1):
    """The last sheets [seat]'s board shows for [owner], each sticker as sent."""
    last = None
    for s, b in boards(trace):
        if s == seat:
            for p in b.get("players") or []:
                if p.get("seat") == owner and p.get("stickerSheets"):
                    last = p["stickerSheets"]
    return last


def window_problems(asked, only=None, free=False):
    """The sticker window's facts (Q1 A): three sheets, every option once, the rest used or with a reason."""
    out = []
    facts = (asked.get("arrange") or {}).get("stickers")
    if not facts:
        return ["the sticker question carries no sheets"]
    sheets = facts.get("sheets") or []
    if [s.get("name") for s in sheets] != SHEETS:
        out.append(f"the window's sheets are {[s.get('name') for s in sheets]}")
    ids = sorted(o.get("actionId") for o in asked.get("options") or [])
    marked = sorted(st.get("option") for s in sheets for st in s.get("stickers") or [] if st.get("option"))
    if ids != marked:
        out.append(f"the sheets' answers {marked} are not the question's options {ids}")
    for s in sheets:
        for st in s.get("stickers") or []:
            if not (st.get("option") or st.get("used") or st.get("why")):
                out.append(f"a sticker neither offered, used nor explained: {st}")
            if st.get("option") and only and st.get("kind") != only:
                out.append(f"a {st.get('kind')} sticker offered where only {only} may go")
    if free and not facts.get("free"):
        out.append("a free sticker's window does not say so")
    if "forge" in json.dumps(facts).lower():
        out.append("the engine's name in player text")
    return out


def check_goblin(trace):
    out = []
    asked = [(s, f) for s, f in questions(trace, "chooseSticker")]
    if not asked:
        return ["seat 1 was never asked chooseSticker"]
    if any(s != 1 for s, _ in asked):
        out.append("a seat other than seat 1 was asked for a sticker")
    s, first = asked[0]
    if not first.get("mandatory"):
        out.append("_____ Goblin's sticker (no \"may\" once the trigger is taken) is offered a pass")
    out += window_problems(first, only="name")
    if list(questions(trace, "chooseStickerNamePosition")):
        out.append("a name with a blank asked where the word goes (CR 123.6a: it fills the blank)")
    for seat in (1, 2):
        c = card_named(trace, seat, "Minotaur Goblin")
        if not c:
            out.append(f"seat {seat} never saw Minotaur Goblin")
            continue
        if c.get("printedName") != "_____ Goblin":
            out.append(f"seat {seat}: printed name {c.get('printedName')!r}")
        stickers = (c.get("states") or {}).get("stickers") or []
        if [(x.get("kind"), x.get("word")) for x in stickers] != [("name", "Minotaur")]:
            out.append(f"seat {seat}: stickers {stickers}")
        sheets = sheet_stickers(trace, seat)
        used = [st for sh in sheets or [] for st in sh.get("stickers") or [] if st.get("used")]
        if [(u.get("kind"), u.get("word")) for u in used] != [("name", "Minotaur")]:
            out.append(f"seat {seat}: the used stickers on Alice's sheets are {used}")
    told = [r for r in reports(trace, 2) if r.get("said") == GOBLIN_SAID]
    if not told:
        out.append(f"seat 2 never read {GOBLIN_SAID!r}")
    elif not (told[0].get("cards") or []):
        out.append("the report has no card")
    if any("sticker" in (r.get("said") or "") for r in reports(trace, 1)):
        out.append("seat 1, who put it on, was told too")
    if any(s == 2 and any(p.get("seat") == 2 and p.get("stickerSheets") for p in b.get("players") or [])
           for s, b in boards(trace)):
        out.append("seat 2's deck has no sticker card, yet it has sheets")
    return out


def check_prancers(trace):
    out = []
    asked = [f for s, f in questions(trace, "chooseSticker") if s == 1]
    if not asked:
        return ["seat 1 was never asked chooseSticker"]
    out += window_problems(asked[0], only="pt")
    facts = (asked[0].get("arrange") or {}).get("stickers") or {}
    if facts.get("tickets") != 2:
        out.append(f"Alice had {facts.get('tickets')} tickets, not two")
    for sh in facts.get("sheets") or []:
        for st in sh.get("stickers") or []:
            cost = st.get("tickets") or 0
            if st.get("option") and cost > 2:
                out.append(f"a {cost}-ticket sticker offered with two tickets")
            if st.get("kind") == "pt" and cost > 2 and not st.get("used") and \
                    st.get("why") != f"Needs {cost} tickets. You have 2.":
                out.append(f"a {cost}-ticket size sticker says {st.get('why')!r}")
    c = card_named(trace, 1, "Lineprancers")
    stickers = ((c or {}).get("states") or {}).get("stickers") or []
    if not stickers or stickers[0].get("kind") != "pt":
        return out + [f"Lineprancers carries no size sticker: {stickers}"]
    st = stickers[0]
    if (c.get("power"), c.get("toughness")) != (st.get("power"), st.get("toughness")):
        out.append(f"Lineprancers is {c.get('power')}/{c.get('toughness')}, its sticker {st}")
    set_ = ((c.get("pt") or {}).get("set") or {})
    if not set_.get("sticker") or not str(set_.get("from", "")).startswith("a sticker ("):
        out.append(f"its size is not set by the sticker: {c.get('pt')}")
    last = None
    for s, b in boards(trace):
        if s == 1:
            last = b
    tickets = [x for p in (last or {}).get("players") or [] if p.get("seat") == 1
               for x in p.get("counters") or [] if str((x or {}).get("name", "")).upper().startswith("TICKET")]
    if any((x.get("count") or 0) > 0 for x in tickets):
        out.append(f"Alice still has tickets after paying: {tickets}")
    if not any(re.fullmatch(r"Alice put a size sticker on Lineprancers\. It's now \d+/\d+\.", r.get("said") or "")
               for r in reports(trace, 2)):
        out.append("seat 2 never read the size sticker's report")
    return out


def check_elephant(trace):
    out = []
    asked = [f for s, f in questions(trace, "chooseStickerNamePosition") if s == 1]
    if not asked:
        return ["seat 1 was never asked where the word goes"]
    labels = [o.get("label") for o in asked[0].get("options") or []]
    if labels != ["Hot Dog Aerialephant", "Aerialephant Hot Dog"]:
        out.append(f"the finished names offered are {labels}")
    if ((asked[0].get("arrange") or {}).get("stickerName") or {}).get("word") != "Hot Dog":
        out.append("the question does not carry its word")
    if not asked[0].get("mandatory"):
        out.append("where the word goes is offered a pass (CR 123.6b: it goes somewhere)")
    c = card_named(trace, 2, "Hot Dog Aerialephant")
    if not c or c.get("printedName") != "Aerialephant":
        out.append(f"seat 2 never saw Hot Dog Aerialephant printed as Aerialephant: {c}")
    if not any((r.get("said") or "") == "Alice put a name sticker on Aerialephant. It's now Hot Dog Aerialephant."
               for r in reports(trace, 2)):
        out.append("seat 2 never read the name sticker's report")
    return out


def check_pin(trace):
    out = []
    asked = [f for s, f in questions(trace, "chooseSticker") if s == 1]
    if not asked:
        return ["seat 1 was never asked chooseSticker"]
    out += window_problems(asked[0], only="ability", free=True)
    for o in asked[0].get("options") or []:
        if "ticket" in (o.get("label") or ""):
            out.append(f"a free sticker priced in tickets: {o.get('label')!r}")
    c = card_named(trace, 1, "Pin Collection")
    stickers = ((c or {}).get("states") or {}).get("stickers") or []
    if [x.get("kind") for x in stickers] != ["ability"]:
        out.append(f"Pin Collection's stickers are {stickers}")
    return out


def check_mutate(trace):
    out = []
    keep = [f for s, f in questions(trace, "chooseSingleEntityForEffect") if s == 1
            and (f.get("prompt") or "") == "Choose the card that keeps the stickers."]
    if not keep:
        return ["Alice was never asked which card keeps the stickers"]
    labels = sorted(o.get("label") or "" for o in keep[0].get("options") or [])
    if len(labels) != 2 or not any("Gemrazer" in x for x in labels):
        out.append(f"the cards offered are {labels}")
    if not keep[0].get("mandatory"):
        out.append("which card keeps the stickers is offered a pass")
    return out


GAMES = [("goblin", goblin, check_goblin), ("prancers", prancers, check_prancers),
         ("elephant", elephant, check_elephant), ("pin", pin, check_pin), ("mutate", mutate, check_mutate)]


def self_test():
    """Each check, on planted traces that hold and ones that do not."""
    import tempfile

    def trace_of(*frames_):
        fd, path = tempfile.mkstemp(suffix=".jsonl")
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            for f in frames_:
                fh.write(json.dumps({"dir": "in", "frame": f}) + "\n")
        return path

    def snap(seat, **state):
        return {"type": "MATCH_SNAPSHOT", "seat": seat, "state": dict(state, seat=seat)}

    def ask(seat, kind, arrange, labels, mandatory=True, prompt=None):
        return {"type": "DECISION_REQUEST", "authorisedSeat": seat, "kind": kind, "arrange": arrange,
                "mandatory": mandatory, "prompt": prompt,
                "options": [{"actionId": f"{kind}:{i}", "label": x} for i, x in enumerate(labels)]}

    def window(offer, only="name", free=False, tickets=0, extra=()):
        stickers = [dict(st, option=f"chooseSticker:{i}") for i, st in enumerate(offer)] + list(extra)
        sheets = [{"name": SHEETS[0], "stickers": stickers}] + [{"name": n, "stickers": []} for n in SHEETS[1:]]
        return {"stickers": {"sheets": sheets, "only": only, "free": free, "tickets": tickets}}

    minotaur = {"kind": "name", "word": "Minotaur"}
    g_window = window([minotaur], extra=[{"kind": "pt", "power": 8, "toughness": 6, "why": "Wrong kind."}])
    goblin_card = {"id": "card:5", "name": "Minotaur Goblin", "printedName": "_____ Goblin",
                   "states": {"stickers": [{"kind": "name", "word": "Minotaur", "sheet": SHEETS[0]}]}}
    sheets_used = [{"seat": 1, "stickerSheets": [{"name": SHEETS[0], "stickers": [dict(minotaur, used=True)]}]}]
    told = {"source": "_____ Goblin", "said": GOBLIN_SAID, "cards": [{"id": "action:1:0"}]}
    gob_ok = [ask(1, "chooseSticker", g_window, ["Minotaur (name)"]),
              snap(1, battlefield=[goblin_card], players=sheets_used),
              snap(2, battlefield=[goblin_card], players=sheets_used, action=told)]
    pt_ok = {"kind": "pt", "power": 1, "toughness": 4, "tickets": 2}
    pt_dear = {"kind": "pt", "power": 8, "toughness": 6, "tickets": 5, "why": "Needs 5 tickets. You have 2."}
    p_window = window([pt_ok], only="pt", tickets=2, extra=[pt_dear])
    prancer = {"id": "card:6", "name": "Lineprancers", "power": 1, "toughness": 4,
               "pt": {"set": {"power": 1, "toughness": 4, "from": f"a sticker ({SHEETS[0]})", "sticker": True}},
               "states": {"stickers": [dict(pt_ok, sheet=SHEETS[0])]}}
    pr_ok = [ask(1, "chooseSticker", p_window, ["1/4 (size), 2 tickets"], mandatory=False),
             snap(1, battlefield=[prancer], players=[{"seat": 1, "counters": []}]),
             snap(2, action={"said": "Alice put a size sticker on Lineprancers. It's now 1/4."})]
    ele = {"id": "card:7", "name": "Hot Dog Aerialephant", "printedName": "Aerialephant"}
    el_ok = [ask(1, "chooseStickerNamePosition", {"stickerName": {"word": "Hot Dog"}},
                 ["Hot Dog Aerialephant", "Aerialephant Hot Dog"]),
             snap(2, battlefield=[ele],
                  action={"said": "Alice put a name sticker on Aerialephant. It's now Hot Dog Aerialephant."})]
    ab = {"kind": "ability", "text": "Flying"}
    pin_card = {"id": "card:8", "name": "Pin Collection", "states": {"stickers": [ab]}}
    pin_ok = [ask(1, "chooseSticker", window([ab], only="ability", free=True), ["Flying (ability)"], False),
              snap(1, battlefield=[pin_card])]
    keep_q = "Choose the card that keeps the stickers."
    mut_ok = [ask(1, "chooseSingleEntityForEffect", None, ["Gemrazer", "Minotaur Goblin"], prompt=keep_q)]
    cases = [
        ("goblin holds", check_goblin, gob_ok, True),
        ("goblin asks seat 2", check_goblin, gob_ok + [ask(2, "chooseSticker", g_window, ["x"])], False),
        ("goblin offers a pass", check_goblin,
         [ask(1, "chooseSticker", g_window, ["Minotaur (name)"], mandatory=False)] + gob_ok[1:], False),
        ("goblin offers a size sticker", check_goblin,
         [ask(1, "chooseSticker", window([minotaur, pt_ok]), ["a", "b"])] + gob_ok[1:], False),
        ("goblin asks the position", check_goblin, gob_ok + [ask(1, "chooseStickerNamePosition", {}, ["x"])], False),
        ("goblin keeps its old name", check_goblin, [gob_ok[0], snap(1), snap(2, action=told)], False),
        ("goblin never tells seat 2", check_goblin, gob_ok[:2] + [snap(2, battlefield=[goblin_card],
                                                                         players=sheets_used)], False),
        ("goblin tells seat 1", check_goblin, gob_ok + [snap(1, action=told)], False),
        ("goblin gives seat 2 sheets", check_goblin,
         gob_ok + [snap(2, players=[{"seat": 2, "stickerSheets": [{"name": "x"}]}])], False),
        ("goblin's sticker unexplained", check_goblin,
         [ask(1, "chooseSticker", window([minotaur], extra=[{"kind": "art"}]), ["Minotaur (name)"])] + gob_ok[1:],
         False),
        ("prancers holds", check_prancers, pr_ok, True),
        ("prancers offers a dear one", check_prancers,
         [ask(1, "chooseSticker", window([pt_ok, dict(pt_dear, why=None)], only="pt", tickets=2), ["a", "b"])]
         + pr_ok[1:], False),
        ("prancers keeps its tickets", check_prancers,
         pr_ok + [snap(1, battlefield=[prancer], players=[{"seat": 1, "counters": [{"name": "TICKET", "count": 2}]}])],
         False),
        ("prancers' size not the sticker's", check_prancers,
         [pr_ok[0], snap(1, battlefield=[dict(prancer, power=2, toughness=2)]), pr_ok[2]], False),
        ("elephant holds", check_elephant, el_ok, True),
        ("elephant offers a pass", check_elephant,
         [dict(el_ok[0], mandatory=False)] + el_ok[1:], False),
        ("elephant offers words, not names", check_elephant,
         [ask(1, "chooseStickerNamePosition", {"stickerName": {"word": "Hot Dog"}}, ["0", "1"])] + el_ok[1:], False),
        ("pin holds", check_pin, pin_ok, True),
        ("pin prices in tickets", check_pin,
         [ask(1, "chooseSticker", window([ab], only="ability", free=True), ["Flying (ability), 2 tickets"], False),
          pin_ok[1]], False),
        ("pin not free", check_pin,
         [ask(1, "chooseSticker", window([ab], only="ability"), ["Flying (ability)"], False), pin_ok[1]], False),
        ("mutate holds", check_mutate, mut_ok, True),
        ("mutate never asked", check_mutate, [snap(1)], False),
        ("mutate offers a pass", check_mutate, [dict(mut_ok[0], mandatory=False)], False),
    ]
    failed = 0
    for name, check, fs, want in cases:
        path = trace_of(*fs)
        try:
            got = not check(path)
        finally:
            os.remove(path)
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
    trace = argv[3] if len(argv) > 3 else os.path.join(os.getcwd(), "stickers.jsonl")
    stem = trace[: -len(".jsonl")] if trace.endswith(".jsonl") else trace
    only = os.environ.get("STICKERS_ONLY")
    unknown = [n for n in (only or "").split(",") if n and n not in [g[0] for g in GAMES]]
    if unknown:
        print(f"WRONG: STICKERS_ONLY names no such game: {', '.join(unknown)} ({', '.join(g[0] for g in GAMES)})")
        return 1
    statuses = []
    for name, recipe, check in GAMES:
        if only and name not in only.split(","):
            continue
        path = f"{stem}-{name}.jsonl"
        result = lab_groups.play(recipe(), jar, res, path, custom=lab_groups.BUILTIN)
        status = result["status"]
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
    print("OK: sheets dealt and shown, each sticker question asked as drawn, tickets paid, the other player told")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
