"""Spec 0186 -- the states the game sends on a permanent (Mechanics Lab, Layer B).

    python -I scripts/check-states.py <worker.jar> <res-root> [trace-dir|trace.jsonl] [scenario...]

Each scenario is a real game against the worker. What it checks is read from
the snapshots both seats were sent -- a permanent's `states` and `owner` --
never inferred:

  pacifism   Bob's Pacifism on Alice's Grizzly Bears: `cantAttack` and
             `cantBlock`, both seats (F-0186-A)
  treason    Alice's Act of Treason on Bob's Grizzly Bears: `borrowed` with
             until ["EOT"] and from "Act of Treason", owner Bob, both seats;
             after the turn, back with Bob and no `borrowed` (F-0186-C)
  goad       Alice's Disrupt Decorum: Bob's Grizzly Bears `goadedBy` [1],
             both seats; Bob leaves them home and is told "Grizzly Bears is
             goaded: it must attack this combat. Change your attackers.",
             then attacks; gone two turns later (F-0186-B)
  lightning  Alice's Ball Lightning: `leaves` {at "end", to "sacrifice"},
             both seats (F-0186-D)
  needle     Spec 0196: Alice's Pithing Needle, naming Grim Lavamancer
             through the name search: `chosenNames` ["Grim Lavamancer"],
             both seats (F-0196-A)
  hothouse   Spec 0197: Alice's Case of the Locked Hothouse, solved at her
             end step with seven lands: `solved`, both seats (F-0197-A)
  mindstone  Spec 0197: Alice harnesses The Mind Stone: `harnessed`, both
             seats (F-0197-A)
  exhaust    Spec 0197: Alice's Greasewrench Goblin uses its exhaust:
             `onceOnly` [{kind "exhaust", used true}] with its words, both
             seats, and still used two turns later -- Forge counts it for the
             game, not the turn (F-0197-C)
  powerup    Spec 0197: Alice's Aerial Doombot powers up: `onceOnly`
             [{kind "powerUp", used true}], both seats (F-0197-C)
  invasion   Spec 0197: Alice's Invasion of Ravnica: `protector` 2 (Bob),
             both seats (F-0197-B)

Exit 0 when every scenario held, 1 when one did not, 2 when one never
reached its point.
"""
import json
import os
import sys
import uuid

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import DEFAULT, HOLD, Game, card_of  # noqa: E402

JAR, RES = sys.argv[1], sys.argv[2]
ARG = sys.argv[3] if len(sys.argv) > 3 else ""
TRACES = ARG if ARG and (os.path.isdir(ARG) or ARG.endswith(".jsonl")) else None
ONLY = [a for a in sys.argv[3:] if a != TRACES]


def game(name, seat1, seat2, deal=None):
    if not TRACES:
        trace = ""
    elif TRACES.endswith(".jsonl"):
        trace = TRACES[: -len(".jsonl")] + f"-{name}.jsonl"
    else:
        trace = os.path.join(TRACES, f"states-{name}.jsonl")
    return Game(seat1, seat2, jar=JAR, res=RES, trace=trace, deal=deal)


class Watch:
    """Every snapshot each seat was sent, once each, in order."""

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


def result(problems, ok, found):
    return ("wrong", "; ".join(problems), found) if problems else ("ok", ok, found)


def named(g, f, name):
    """The option that casts [name] from the asked seat's hand."""
    seat = f["authorisedSeat"]
    for o in f["options"]:
        label = o.get("label") or ""
        if o.get("payable") is False or "Play land" in label:
            continue
        cid = card_of(o.get("actionId"))
        if any(c.get("id") == cid and c.get("name") == name for c in g.zone(seat, "hand")):
            return o["actionId"]
    return None


def stack_of(g, seat):
    return (g.state.get(seat) or {}).get("stack") or []


def target(f, card_id):
    return next((o["actionId"] for o in f["options"] if card_id and o.get("objectId") == card_id), None)


def owned(board, name, owner):
    """[name] on the battlefield owned by [owner] (whoever controls it)."""
    return [c for c in board.get("battlefield") or []
            if c.get("name") == name and (c.get("owner") or c.get("seat")) == owner]


def aimed(name, holder, creature, caster, spell, holder_lands, caster_lands, check, after=None, needs_target=True):
    """[holder]'s [creature]; then [caster]'s [spell] (at it when [needs_target]).

    [check](card, viewer) -> problem or None, on every board after the spell
    resolved until one passes for each seat; [after](card) -> problem or None
    on each seat's last board, two turns later."""
    st = {"turn": None, "refused": []}

    def policy(g, f):
        kind, seat = f.get("kind"), f["authorisedSeat"]
        if kind == "declareAttackers" and f.get("refused"):
            # Left a creature home that must attack: the refusal's words, then
            # the attack it asks for (the creature it names).
            st["refused"].append(f["refused"])
            named_ = f["refused"].split(" is goaded")[0].split(" must attack")[0]
            return next((o["actionId"] for o in f["options"] if (o.get("label") or "").startswith(named_)), None)
        if kind in ("declareAttackers", "declareBlockers"):
            return None
        if kind == "chooseTargetsFor" and seat == caster:
            mine = [c for c in g.zone(caster, "battlefield", name=creature)
                    if (c.get("owner") or c.get("seat")) == holder]
            return target(f, mine[0]["id"] if mine else None) or DEFAULT
        if kind != "chooseSpellAbilityToPlay":
            return DEFAULT
        land = g.play_land(f)
        if land:
            return land
        if stack_of(g, seat):
            return None
        if seat == holder and creature != spell and not g.zone(holder, "battlefield", name=creature):
            return named(g, f, creature)
        if seat == caster and st["turn"] is None and (
                not needs_target or owned(g.state.get(caster) or {}, creature, holder)):
            o = named(g, f, spell)
            if o:
                st["turn"] = g.turn
            return o
        return None

    hold_deck = [(holder_lands, 40), (creature, 20)] if creature != spell else [(holder_lands, 60)]
    cast_deck = [(caster_lands, 40), (spell, 20)]
    hold_hand = [holder_lands, creature, holder_lands, holder_lands, creature, holder_lands, holder_lands] \
        if creature != spell else [holder_lands] * 7
    cast_hand = [caster_lands] * 4 + [spell] * 3
    decks = {1: [("Swamp", 60)], 2: [("Swamp", 60)]}
    deal = {}
    decks[holder] = hold_deck
    deal[holder] = {"hand": hold_hand, "top": [holder_lands] * 8}
    decks[caster] = cast_deck  # the caster's deck when one seat does both
    deal[caster] = {"hand": cast_hand, "top": [caster_lands] * 8}
    g = game(name, decks[1], decks[2], deal=deal)
    w = Watch(g)
    # Two turns on, past that turn's beginning (a goad ends as its goader's
    # next turn begins).
    g.run(policy, until=lambda g: (w.see(), st["turn"] is not None and g.turn >= st["turn"] + 2
                                   and (g.state.get(1) or {}).get("phase") not in ("UNTAP", "UPKEEP", "DRAW"))[1],
          max_turn=16)
    w.see()
    found = {"stopped": g.stopped_badly(), "cast on turn": st["turn"], "refused": st["refused"][:3]}
    problems = [found["stopped"]] if found["stopped"] else []
    if st["turn"] is None:
        return "inconclusive", f"{spell} was never cast", found
    for seat in (1, 2):
        cards = [c for b in w.boards(seat) for c in owned(b, creature, holder)]
        good = [c for c in cards if check(c, seat) is None]
        found[f"seen{seat}"] = (good or cards)[-1:] if cards else []
        if not cards:
            return "inconclusive", f"seat {seat} never saw {creature}", found
        if not good:
            problems.append(f"seat {seat}: {check(cards[-1], seat)}")
            continue
        if after:
            last = owned(w.boards(seat)[-1], creature, holder)
            why = after(last[0]) if last else None
            if why:
                problems.append(f"seat {seat}, later: {why}")
    return problems, found


def states(card):
    return card.get("states") or {}


def pacifism():
    def check(c, viewer):
        s = states(c)
        return None if s.get("cantAttack") and s.get("cantBlock") else f"Pacifism's Bears can't attack or block: {s}"

    out = aimed("pacifism", 1, "Grizzly Bears", 2, "Pacifism", "Forest", "Plains", check)
    if isinstance(out[0], str):
        return out
    problems, found = out
    return result(problems, "Pacifism: the Bears can't attack and can't block, both seats", found)


def treason():
    def check(c, viewer):
        s = states(c).get("borrowed")
        if c.get("seat") != 1 or c.get("owner") != 2:
            return f"controlled by Alice, owned by Bob: seat {c.get('seat')} owner {c.get('owner')}"
        if s != {"until": ["EOT"], "from": "Act of Treason"}:
            return f"borrowed until end of turn from Act of Treason: {s}"
        return None

    def after(c):
        if c.get("seat") != 2 or "borrowed" in states(c):
            return f"back with Bob, not borrowed: seat {c.get('seat')} {states(c)}"
        return None

    out = aimed("treason", 2, "Grizzly Bears", 1, "Act of Treason", "Forest", "Mountain", check, after)
    if isinstance(out[0], str):
        return out
    problems, found = out
    return result(problems, "Act of Treason: Bob's Bears borrowed by Alice until end of turn, named, both seats; "
                            "back and not borrowed after", found)


def goad():
    def check(c, viewer):
        return None if states(c).get("goadedBy") == [1] else f"goaded by Alice: {states(c)}"

    def after(c):
        return f"no longer goaded: {states(c)}" if "goadedBy" in states(c) else None

    out = aimed("goad", 2, "Grizzly Bears", 1, "Disrupt Decorum", "Forest", "Mountain", check, after,
                needs_target=True)
    if isinstance(out[0], str):
        return out
    problems, found = out
    want = "Grizzly Bears is goaded: it must attack this combat. Change your attackers."
    if want not in found["refused"]:
        problems.append(f"Bob, leaving the goaded Bears home, is told: {want!r}")
    return result(problems, "Disrupt Decorum: Bob's Bears goaded by Alice, both seats; the refusal names them; "
                            "gone two turns later", found)


def lightning():
    def check(c, viewer):
        lv = states(c).get("leaves")
        return None if lv == {"at": "end", "to": "sacrifice"} else f"leaves at end, sacrificed: {states(c)}"

    out = aimed("lightning", 1, "Ball Lightning", 1, "Ball Lightning", "Mountain", "Mountain", check,
                needs_target=False)
    if isinstance(out[0], str):
        return out
    problems, found = out
    return result(problems, "Ball Lightning: leaves at the end step, sacrificed, both seats", found)


def needle():
    """Spec 0196: the name a Pithing Needle named, on both seats' boards."""
    want = "Grim Lavamancer"
    st = {"turn": None, "asked": None, "named": None, "results": []}

    def policy(g, f):
        kind, seat = f.get("kind"), f["authorisedSeat"]
        if kind == "chooseCardName" and seat == 1 and st["asked"] is None:
            # Forge's names come by search (P6-AG): ask for the one we want.
            st["asked"] = f
            g.send({"protocolVersion": 1, "type": "DECISION_SEARCH", "messageId": str(uuid.uuid4()),
                    "decisionId": f["decisionId"], "seat": seat, "query": want})
            return HOLD
        if kind != "chooseSpellAbilityToPlay":
            return DEFAULT
        land = g.play_land(f)
        if land:
            return land
        if seat == 1 and st["turn"] is None and not stack_of(g, 1):
            o = named(g, f, "Pithing Needle")
            if o:
                st["turn"] = g.turn
            return o
        return None

    def on_options(g, frame):
        q = st["asked"]
        if q is None or st["named"] or frame.get("decisionId") != q["decisionId"]:
            return
        st["results"] = [o.get("label") for o in frame.get("options", [])][:5]
        pick = next((o["actionId"] for o in frame.get("options", []) if o.get("label") == want), None)
        if pick:
            st["named"] = want
            g.answer(q, pick)

    deal = {1: {"hand": ["Mountain", "Pithing Needle", "Mountain", "Mountain", "Mountain", "Mountain", "Mountain"],
                "top": ["Mountain"] * 8},
            2: {"hand": ["Swamp"] * 7, "top": ["Swamp"] * 8}}
    g = game("needle", [("Mountain", 40), ("Pithing Needle", 20)], [("Swamp", 60)], deal=deal)
    w = Watch(g)

    def seen_both():
        return all(any((c.get("states") or {}).get("chosenNames") for b in w.boards(seat)
                       for c in owned(b, "Pithing Needle", 1)) for seat in (1, 2))

    g.run(policy, until=lambda g: (w.see(), seen_both() or (st["turn"] is not None and g.turn >= st["turn"] + 1))[1],
          max_turn=8, on_options=on_options)
    w.see()
    found = {"stopped": g.stopped_badly(), "cast on turn": st["turn"], "named": st["named"],
             "search": st["results"]}
    if st["turn"] is None:
        return "inconclusive", "Pithing Needle was never cast", found
    if st["named"] is None:
        return "wrong", f"the name search did not offer {want}", found
    problems = [found["stopped"]] if found["stopped"] else []
    for seat in (1, 2):
        cards = [c for b in w.boards(seat) for c in owned(b, "Pithing Needle", 1)]
        if not cards:
            return "inconclusive", f"seat {seat} never saw the Needle", found
        names = [(c.get("states") or {}).get("chosenNames") for c in cards]
        found[f"seen{seat}"] = names[-3:]
        if [want] not in names:
            problems.append(f"seat {seat}: the Needle's chosenNames is never [{want!r}]: {names[-3:]}")
    return result(problems, f"Pithing Needle named {want}: chosenNames on both seats", found)


def own_card(g, seat, name):
    mine = g.zone(seat, "battlefield", name=name)
    return mine[0]["id"] if mine else None


def act_on(g, f, card_id, avoid=("Add {",)):
    """An option that uses an ability of [card_id] (not casting it, not its mana)."""
    for o in f["options"]:
        label = o.get("label") or ""
        if o.get("payable") is False or card_of(o.get("actionId")) != card_id:
            continue
        if any(a in label for a in avoid):
            continue
        return o["actionId"]
    return None


def lasting(name, card, lands, check, act=None, keep_turns=0, max_turn=20, extra=None):
    """Alice casts [card] (then uses its ability once when [act]); every seat's
    boards are read until [check](state-of-card) holds on both, and, with
    [keep_turns], still holds that many turns later."""
    st = {"cast": None, "acted": None, "held": None}

    def policy(g, f):
        kind, seat = f.get("kind"), f["authorisedSeat"]
        if kind != "chooseSpellAbilityToPlay":
            return DEFAULT
        land = g.play_land(f)
        if land:
            return land
        if seat != 1 or stack_of(g, 1):
            return None
        mine = own_card(g, 1, card)
        if mine is None and st["cast"] is None:
            o = named(g, f, card)
            if o:
                st["cast"] = g.turn
            return o
        if act and mine and st["acted"] is None:
            o = act_on(g, f, mine)
            if o:
                st["acted"] = g.turn
            return o
        return None

    deal = {1: {"hand": [lands] * 3 + [card] + [lands] * 3, "top": [lands] * 12},
            2: {"hand": ["Swamp"] * 7, "top": ["Swamp"] * 12}}
    g = game(name, [(lands, 40), (card, 20)], [("Swamp", 60)], deal=deal)
    w = Watch(g)

    def holds(seat, board):
        return any(check(states(c)) for c in owned(board, card, 1))

    def done(g):
        w.see()
        if st["held"] is None and all(any(holds(seat, b) for b in w.boards(seat)) for seat in (1, 2)):
            st["held"] = g.turn
        return st["held"] is not None and g.turn >= st["held"] + keep_turns and \
            (g.state.get(1) or {}).get("phase") not in ("UNTAP", "UPKEEP", "DRAW")

    g.run(policy, until=done, max_turn=max_turn)
    w.see()
    found = {"stopped": g.stopped_badly(), "cast on turn": st["cast"], "acted on turn": st["acted"],
             "held on turn": st["held"]}
    for seat in (1, 2):
        found[f"seen{seat}"] = [states(c) for c in owned(w.boards(seat)[-1], card, 1)] if w.boards(seat) else []
    if st["cast"] is None:
        return "inconclusive", f"{card} was never cast", found
    if act and st["acted"] is None:
        return "inconclusive", f"{card}'s ability was never used", found
    problems = [found["stopped"]] if found["stopped"] else []
    if st["held"] is None:
        if not found["stopped"] and g.turn > max_turn and not act:
            return "inconclusive", f"{card}'s state never came by turn {max_turn}", found
        problems.append(f"{card}: the state never showed on both seats")
    elif keep_turns:
        for seat in (1, 2):
            last = owned(w.boards(seat)[-1], card, 1)
            if not last or not check(states(last[0])):
                problems.append(f"seat {seat}: gone {keep_turns} turns later: {found[f'seen{seat}']}")
    if extra and not problems:
        problems += extra(found)
    return problems, found


def as_result(out, ok):
    if isinstance(out[0], str):
        return out
    problems, found = out
    return result(problems, ok, found)


def hothouse():
    return as_result(lasting("hothouse", "Case of the Locked Hothouse", "Forest",
                             lambda s: s.get("solved") is True, max_turn=24),
                     "Case of the Locked Hothouse solved: `solved` on both seats")


def mindstone():
    return as_result(lasting("mindstone", "The Mind Stone", "Plains",
                             lambda s: s.get("harnessed") is True, act=True, max_turn=24),
                     "The Mind Stone harnessed: `harnessed` on both seats")


def used(kind, start):
    def check(s):
        once = s.get("onceOnly") or []
        return any(o.get("kind") == kind and o.get("used") is True and (o.get("text") or "").startswith(start)
                   for o in once)
    return check


def exhaust():
    return as_result(lasting("exhaust", "Greasewrench Goblin", "Mountain",
                             used("exhaust", "{2}{R}: Discard up to two cards"), act=True, keep_turns=2),
                     "Greasewrench Goblin's exhaust used, with its words, on both seats; still used two turns "
                     "later (counted for the game)")


def powerup():
    return as_result(lasting("powerup", "Aerial Doombot", "Island",
                             used("powerUp", "{5}{U}: Put three +1/+1 counters"), act=True),
                     "Aerial Doombot powered up: `onceOnly` power-up used, on both seats")


def invasion():
    return as_result(lasting("invasion", "Invasion of Ravnica", "Plains", lambda s: s.get("protector") == 2),
                     "Invasion of Ravnica protected by Bob: `protector` 2 on both seats")


SCENARIOS = {
    "pacifism": pacifism,
    "treason": treason,
    "goad": goad,
    "lightning": lightning,
    "needle": needle,
    "hothouse": hothouse,
    "mindstone": mindstone,
    "exhaust": exhaust,
    "powerup": powerup,
    "invasion": invasion,
}

if __name__ == "__main__":
    worst = 0
    for name, scenario in SCENARIOS.items():
        if ONLY and name not in ONLY:
            continue
        verdict_, message, found = scenario()
        code = {"ok": 0, "inconclusive": 2, "wrong": 1}[verdict_]
        worst = 1 if 1 in (worst, code) else max(worst, code)
        print(f"{name}: {verdict_.upper()}: {message}")
        if verdict_ != "ok":
            print("  " + json.dumps(found, default=str)[:3000])
        sys.stdout.flush()
    sys.exit(worst)
