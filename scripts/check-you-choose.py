"""Questions a card puts to its player: the answer is what happens. PHASE_08 P8-E.

    python -I scripts/check-you-choose.py <worker.jar> <res-root> [trace-dir|trace.jsonl] [scenario...]

Each scenario is its own small game (Mechanics Lab, Layer B), answers
with the LAST option offered so no default could pass for the player,
and checks the result on the board:

  brave           Brave the Elements: "choose a colour" (Forge asks it as
                  chooseColors, one or more) -- the player's white
                  creatures gain protection from exactly that colour
  gods-willing    Gods Willing: "protection from what?"
                  (chooseProtectionType) -- the target gains protection
                  from exactly that colour; its scry 1 is then answered
                  with its first option, not checked
  pioneer-yes     Elvish Pioneer: "use the triggered ability?"
                  (confirmTrigger) -- Yes: a basic land from the hand
                  enters the battlefield tapped
  pioneer-no      the same, No: no land enters, the hand keeps it
  clone-yes       Clone: "enter as a copy?" (confirmReplacementEffect) --
                  Yes, then the opponent's Grizzly Bears: Clone is a
                  Grizzly Bears, under its caster's control
  clone-no        the same, No: Clone enters as a 0/0 and dies
  venture         Nadaar, Selfless Paladin: which dungeon
                  (chooseSingleCardFace) -- every dungeon offered comes
                  with its rooms (Lost Mine of Phandelver's seven, from
                  Cave Entrance); the one picked is in the command zone,
                  shown to both players
  blaze           Blaze: X (announceRequirements) -- X = 2, not the first
                  value offered; the opponent loses exactly 2 life
  axe             Lightning Axe: discard a card, or pay {5}
                  (getAbilityToPlay) -- discard; then which card (the
                  LAST): that card is in the graveyard
  axe-five        the same, pay {5} (the LAST option): nothing discarded
  reckoning       Divine Reckoning: each player chooses a creature they
                  control (chooseCardsForEffect) -- each keeps exactly
                  the one they picked, and only their own were offered
  sting           Lethal Sting: put a -1/-1 counter on a creature you
                  control, as a cost (CostPutCounter) -- on the one picked
  converge        Painful Truths paid with Reflecting Pool: colour or
                  colourless (chooseColorAllowColorless) -- blue, so
                  converge counts two colours: lose 2, draw 2
  echo-pay        Goblin War Buggy's echo (payCostToPreventEffect): the
                  mana question says "Echo for Goblin War Buggy" and what
                  passing does; paid, the Buggy stays
  echo-no         the same, passed: the Buggy is sacrificed
  cascade-yes     Bloodbraid Elf's cascade (playSaFromPlayEffect): Yes, and
                  the Grizzly Bears it revealed is cast for free
  cascade-no      the same, No: nothing is cast
  spellskite      Spellskite against Arc Lightning on two Lions (chooseTarget):
                  the LAST target offered is changed to Spellskite
  vote            Council's Judgment (vote): both players vote for the LAST
                  Bears offered; that one is exiled, the other stays
  blackmail       Blackmail: the opponent picks the three to reveal (the LAST
                  three); the caster chooses from exactly those, and that
                  one is discarded
  piles           Fact or Fiction: the opponent puts one card in pile 1; the
                  caster chooses pile 2 (the LAST answer) and gets exactly
                  its four cards; pile 1 goes to the graveyard
  gift            Alchemist's Gift: deathtouch or lifelink -- Lifelink (the
                  LAST): the Bears has lifelink, not deathtouch
  splice          Lava Spike with two Glacial Rays in hand: splice the LAST
                  one -- exactly 5 damage, and both Rays stay in hand
  door            Keys to the House, lock or unlock a door: Elegant Rotunda
                  (the LAST, locked) unlocks -- its +1/+1 counter lands
  thirst-artifact Thirst for Knowledge, discard two unless an artifact: the
                  LAST artifact offered -- it alone is discarded, asked once
  thirst-two      the same, non-artifacts: asked twice, both discarded
  gargantuan      Gift of the Gargantuan: one question per kind -- the LAST
                  creature taken, the land passed: exactly it reaches the hand
  assist          Huddle Up, assist: the caster picks the opponent, who pays
                  the most offered (2, the LAST) -- one Island and exactly
                  two Forests are tapped
  contest         Mages' Contest: bidding 1, 3, 4 -- seat 1 loses 4, the Bears
                  is countered
  thumb           Krark's Thumb: two different flips, Heads called -- Tails
                  (the LAST) counts: the Bangchuckers hits itself
  shield          Harm's Way against Pyroclasm, two Lions: the 2 of shield all
                  to the first (divideShield) -- it lives, the other dies, the
                  opponent takes the 2
  ward-pay        Lightning Bolt at The Serpent Society, ward, get five poison
                  counters (CostPutCounterYou, a yes or no): yes -- five
                  poison, the Bolt hits
  ward-no         the same, no: the Bolt is countered
  elspeth         Elspeth Resplendent's +1: which kind of counter
                  (chooseCounterType) -- the LAST, and the creature has
                  that keyword, and no other offered, and is 3/2 from the
                  +1/+1 counter; the question shows no card number
  guildmage       Zameck Guildmage: remove a +1/+1 counter from a creature
                  you control, as a cost (CostRemoveCounter) -- from the
                  one picked; the other keeps its counter, and the
                  Guildmage's draw arrives

Every question is asked of the right player only: the caster, except
where a scenario says the opponent (or both) is asked -- reckoning, vote,
blackmail, piles, assist, contest. The cross-game checks that follow the
Lab in CI (check-snapshot-first, check-hidden-hands and the rest of that
step) read these traces.

A scenario whose game never reached its moment is played again, up to
three games in all; a wrong answer is final. Exit 0 when every scenario
held, 1 when one did not, 2 when one never reached its moment.
"""
import json
import re
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import DEFAULT, Game, card_of  # noqa: E402

JAR, RES = sys.argv[1], sys.argv[2]
ARG = sys.argv[3] if len(sys.argv) > 3 else ""
TRACES = ARG if ARG and (os.path.isdir(ARG) or ARG.endswith(".jsonl")) else None
ONLY = [a for a in sys.argv[3:] if a != TRACES]
BEARS = [("Forest", 30), ("Grizzly Bears", 30)]


BASICS = {"Plains", "Island", "Swamp", "Mountain", "Forest"}


class LandKeeper(Game):
    """Discards down to hand size from the spells, keeping the lands: the
    harness's first-card default threw lands away, and a game stuck short
    of mana never reaches the card it exists for."""

    def default(self, frame):
        if frame.get("kind") == "chooseCardsToDiscardToMaximumHandSize":
            spare = [o for o in frame.get("options", []) if (o.get("label") or "") not in BASICS]
            if spare:
                return spare[0]["actionId"]
        return super().default(frame)


def game(name, seat1, seat2=BEARS, deal=None):
    if not TRACES:
        trace = ""
    elif TRACES.endswith(".jsonl"):
        trace = TRACES[: -len(".jsonl")] + f"-{name}.jsonl"
    else:
        trace = os.path.join(TRACES, f"you-choose-{name}.jsonl")
    return LandKeeper(seat1, seat2, jar=JAR, res=RES, trace=trace, deal=deal)


def dealt(hand, top=(), hand2=None, top2=()):
    """The Lab's deal (lab.py, test-only): seat 1's opening hand and its
    next draws, and seat 2's when the scenario needs them -- so the
    scenario reaches its moment on the first game, not when the shuffle
    allows (CI 2026-11-08: Blackmail cast late, after the opponent had
    discarded to hand size, saw "an extra discard")."""
    out = {1: {"hand": list(hand), "top": list(top)}}
    if hand2 is not None:
        out[2] = {"hand": list(hand2), "top": list(top2)}
    return out


# Seat 2's BEARS deck, dealt: Forests to cast them, Bears to aim at.
BEARS_HAND, BEARS_TOP = 3 * ["Forest"] + 4 * ["Grizzly Bears"], ["Forest", "Grizzly Bears", "Forest", "Forest"]


def stack_empty(g):
    return not g.state.get(1, {}).get("stack") and not g.state.get(2, {}).get("stack")


def cast(g, f, name):
    o = g.option(f, name=name, zone="hand", land=False)
    if o and any(x["actionId"] == o and x.get("payable") is False for x in f["options"]):
        return None
    return o


def creature(g, name):
    return next((c for c in g.mine(1, name=name)), None)


def protection(g, name):
    c = creature(g, name)
    return [k for k in (c or {}).get("keywords", []) or [] if "rotection" in k]


def protect(name, spell, kind):
    """Cast `spell` on/for seat 1's Savannah Lions; answer `kind` with the last colour offered."""
    # Lions on turn 1, the spell on turn 3.
    g = game(name, [("Plains", 24), ("Savannah Lions", 18), (spell, 18)],
             deal=dealt(3 * ["Plains"] + 2 * ["Savannah Lions"] + 2 * [spell], 4 * ["Plains"]))
    st = {"cast": False, "asked": [], "picked": None, "after": None}

    def policy(g, f):
        k = f.get("kind")
        if k == kind:
            st["asked"].append((f["authorisedSeat"], [o.get("label") for o in f["options"]]))
            st["picked"] = f["options"][-1].get("label")
            return f["options"][-1]["actionId"]
        if f["authorisedSeat"] == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            if not st["cast"] and creature(g, "Savannah Lions") and cast(g, f, spell):
                st["cast"] = True
                return cast(g, f, spell)
            return g.play_land(f) or cast(g, f, "Savannah Lions")
        if k == "chooseTargetsFor" and f["authorisedSeat"] == 1:
            return next((o["actionId"] for o in f["options"] if "Savannah Lions" in (o.get("label") or "")), DEFAULT)
        if k == "willPutCardOnTop":
            return f["options"][0]["actionId"]
        return DEFAULT

    def until(g):
        if st["picked"] and stack_empty(g) and st["after"] is None:
            st["after"] = protection(g, "Savannah Lions")
        return st["after"] is not None

    g.run(policy, until=until, max_turn=20)
    found = {"asked": st["asked"], "picked": st["picked"], "protection": st["after"], "stopped": g.stopped_badly()}
    if not st["asked"]:
        return "inconclusive", f"{spell} never asked {kind}", found
    problems = []
    if any(seat != 1 for seat, _ in st["asked"]):
        problems.append("the opponent was asked about seat 1's spell")
    if len(st["asked"][0][1]) < 2:
        problems.append(f"only {st['asked'][0][1]} offered: no choice to prove")
    # Exactly Forge's words for it, as the board shows them.
    if st["after"] != [f"Protection from {st['picked'].lower()}"]:
        problems.append(f"picked {st['picked']!r}, but the Lions have {st['after']}")
    if found["stopped"]:
        problems.append(found["stopped"])
    return ("wrong", "; ".join(problems), found) if problems else \
        ("ok", f"{spell}: the colour picked, {st['picked']}, is the protection the Lions have", found)


def pioneer(yes):
    g = game(f"pioneer-{'yes' if yes else 'no'}", [("Forest", 36), ("Elvish Pioneer", 24)],
             deal=dealt(4 * ["Forest"] + 3 * ["Elvish Pioneer"], 4 * ["Forest"]))
    st = {"cast": False, "asked": [], "before": None, "after": None}

    def lands(seat=1):
        return [c["id"] for c in g.mine(seat) if c.get("kind") == "land"]

    def hand_lands():
        return [c["id"] for c in g.zone(1, "hand") if c.get("name") == "Forest"]

    def policy(g, f):
        k = f.get("kind")
        if k == "confirmTrigger":
            st["asked"].append((f["authorisedSeat"], f.get("prompt")))
            st["before"] = {"lands": lands(), "hand": hand_lands()}
            return "confirm:yes" if yes else "confirm:no"
        if k == "chooseSingleEntityForEffect" and st["asked"] and f["authorisedSeat"] == 1:
            # Yes, then which basic land from the hand: a Forest.
            return next((o["actionId"] for o in f["options"] if (o.get("label") or "").startswith("Forest")), DEFAULT)
        if f["authorisedSeat"] == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            # Cast it while holding a Forest to put in, with this turn's land already played.
            if not st["cast"] and hand_lands() and len(lands()) >= 1 and not g.option(f, land=True):
                o = cast(g, f, "Elvish Pioneer")
                if o:
                    st["cast"] = True
                    return o
            return g.play_land(f)
        return DEFAULT

    def until(g):
        if st["asked"] and stack_empty(g) and st["after"] is None:
            st["after"] = {"lands": lands(), "hand": hand_lands(),
                           "tapped": [c["id"] for c in g.mine(1) if c.get("kind") == "land" and c.get("tapped")]}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=20)
    found = {"asked": st["asked"], "before": st["before"], "after": st["after"], "stopped": g.stopped_badly()}
    if not st["asked"]:
        return "inconclusive", "Elvish Pioneer's trigger was never asked about", found
    problems = []
    if any(seat != 1 for seat, _ in st["asked"]):
        problems.append("the opponent was asked about seat 1's trigger")
    new = [c for c in st["after"]["lands"] if c not in st["before"]["lands"]]
    if yes:
        if len(new) != 1:
            problems.append(f"said Yes, but {len(new)} lands entered")
        elif new[0] not in st["before"]["hand"]:
            problems.append(f"the land that entered, {new[0]}, was not one from the hand")
        elif new[0] not in st["after"]["tapped"]:
            problems.append("the land entered untapped; the card says tapped")
    elif new:
        problems.append(f"said No, but {new} entered")
    if found["stopped"]:
        problems.append(found["stopped"])
    return ("wrong", "; ".join(problems), found) if problems else \
        ("ok", "Elvish Pioneer: Yes put a Forest from the hand onto the battlefield tapped" if yes
         else "Elvish Pioneer: No, and nothing entered", found)


def outcome(problems, ok, found):
    if found.get("stopped"):
        problems = problems + [found["stopped"]]
    return ("wrong", "; ".join(problems), found) if problems else ("ok", ok, found)


def theirs(g, name):
    """The opponent's `name` creatures, as seat 1 sees them."""
    return [c for c in g.zone(1, "battlefield", owner=2) if c.get("name") == name]


def seat2_bears(g, f):
    """The opponent plays lands and Grizzly Bears: something to aim at."""
    return g.play_land(f) or (cast(g, f, "Grizzly Bears") if stack_empty(g) else None)


def counters_of(c):
    return {k["name"]: k["count"] for k in (c or {}).get("counters", []) or []}


def clone(yes):
    g = game(f"clone-{'yes' if yes else 'no'}", [("Island", 30), ("Clone", 30)],
             deal=dealt(4 * ["Island"] + 3 * ["Clone"], 5 * ["Island"], BEARS_HAND, BEARS_TOP))
    st = {"clone": None, "asked": [], "copied": None, "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "confirmReplacementEffect":
            st["asked"].append((seat, [o.get("label") for o in f["options"]]))
            return "confirm:yes" if yes else "confirm:no"
        if k == "chooseSingleEntityForEffect" and st["asked"] and seat == 1:
            o = next((o for o in f["options"] if (o.get("label") or "").startswith("Grizzly Bears")), None)
            st["copied"] = o and card_of(o["actionId"])
            return o["actionId"] if o else DEFAULT
        if seat == 2 and k == "chooseSpellAbilityToPlay":
            return seat2_bears(g, f)
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if stack_empty(g) and st["clone"] is None and theirs(g, "Grizzly Bears"):
                o = cast(g, f, "Clone")
                if o:
                    st["clone"] = card_of(o)
                    return o
            return g.play_land(f) if stack_empty(g) else None
        return DEFAULT

    def until(g):
        if st["asked"] and stack_empty(g) and st["after"] is None:
            st["after"] = {"mine": [(c["id"], c.get("name")) for c in g.mine(1) if c.get("kind") == "creature"],
                           "grave": [c["id"] for c in g.zone(1, "graveyard", owner=1, name="Clone")]}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=20)
    found = {"clone": st["clone"], "asked": st["asked"], "copied": st["copied"], "after": st["after"],
             "stopped": g.stopped_badly()}
    if not st["asked"]:
        return "inconclusive", "Clone never asked whether to copy", found
    problems = []
    if any(seat != 1 for seat, _ in st["asked"]):
        problems.append("the opponent was asked about seat 1's Clone")
    mine = dict(st["after"]["mine"])
    if yes:
        if mine.get(st["clone"]) != "Grizzly Bears":
            problems.append(f"said Yes and picked the Bears, but seat 1's creatures are {st['after']['mine']}")
    elif st["clone"] in mine or st["clone"] not in st["after"]["grave"]:
        problems.append(f"said No: Clone should enter as a 0/0 and die, but {st['after']}")
    return outcome(problems, "Clone: Yes, and it is a Grizzly Bears under its caster's control" if yes
                  else "Clone: No, and it entered as a 0/0 and died", found)


def venture():
    g = game("venture", [("Plains", 30), ("Nadaar, Selfless Paladin", 30)],
             deal=dealt(4 * ["Plains"] + 3 * ["Nadaar, Selfless Paladin"], 4 * ["Plains"]))
    st = {"asked": [], "picked": None, "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "chooseSingleCardFace":
            st["asked"].append((seat, [o.get("label") for o in f["options"]]))
            st.setdefault("dungeons", (f.get("arrange") or {}).get("dungeons"))
            if st["picked"] is None:
                st["picked"] = f["options"][-1].get("label")
            return f["options"][-1]["actionId"]
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            return g.play_land(f) or (None if g.mine(1, name="Nadaar, Selfless Paladin")
                                      else cast(g, f, "Nadaar, Selfless Paladin"))
        return DEFAULT

    def until(g):
        if st["picked"] and stack_empty(g) and st["after"] is None:
            views = {seat: (g.player(seat, 1) or {}).get("command") for seat in (1, 2)}
            st["since"] = st.get("since") or g.turn
            # Each player's board arrives separately: wait for both to show it.
            if all(any(st["picked"] in str(c) for c in v or []) for v in views.values()) or g.turn > st["since"] + 1:
                st["after"] = views
        return st["after"] is not None

    g.run(policy, until=until, max_turn=14)
    found = {"asked": st["asked"], "picked": st["picked"], "command": st["after"], "stopped": g.stopped_badly()}
    if not st["asked"]:
        return "inconclusive", "Nadaar never ventured", found
    problems = []
    if any(seat != 1 for seat, _ in st["asked"]):
        problems.append("the opponent was asked which dungeon")
    if len(st["asked"][0][1]) < 2:
        problems.append(f"only {st['asked'][0][1]} offered")
    # Phase 9 Amendment 20: each dungeon offered comes with its rooms, in the
    # game's own words (Lost Mine of Phandelver: seven, from Cave Entrance).
    dungeons = {d.get("name"): d.get("rooms") or [] for d in st.get("dungeons") or []}
    if sorted(dungeons) != sorted(st["asked"][0][1]):
        problems.append(f"every dungeon offered comes with its rooms: {sorted(dungeons)}")
    mine = dungeons.get("Lost Mine of Phandelver") or []
    if len(mine) != 7 or mine[0].get("name") != "Cave Entrance" or mine[0].get("says") != "Scry 1." \
            or mine[0].get("next") != ["Goblin Lair", "Mine Tunnels"]:
        problems.append(f"Lost Mine of Phandelver's seven rooms, from Cave Entrance: {mine[:2]}")
    for seat, command in (st["after"] or {}).items():
        if not any(st["picked"] in str(c) for c in command or []):
            problems.append(f"picked {st['picked']!r}, but seat {seat} sees {command}")
    return outcome(problems, f"Nadaar: the dungeon picked, {st['picked']}, is in the command zone for both players",
                  found)


def blaze():
    g = game("blaze", [("Mountain", 36), ("Blaze", 24)],
             deal=dealt(5 * ["Mountain"] + 2 * ["Blaze"], 4 * ["Mountain"]))
    st = {"cast": False, "asked": [], "x": None, "before": None, "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "announceRequirements":
            st["asked"].append((seat, [o["actionId"] for o in f["options"]]))
            if "number:2" in [o["actionId"] for o in f["options"]]:
                st["x"] = 2
                return "number:2"
            return DEFAULT
        if k == "chooseTargetsFor" and seat == 1:
            return next((o["actionId"] for o in f["options"] if o.get("label") == "Bob"), DEFAULT)
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            if not st["cast"] and len(g.untapped_lands(1)) >= 4 and cast(g, f, "Blaze"):
                st["cast"], st["before"] = card_of(cast(g, f, "Blaze")), (g.player(1, 2) or {}).get("life")
                return cast(g, f, "Blaze")
            return g.play_land(f)
        return DEFAULT

    def until(g):
        # X is chosen while casting, before the spell is on the stack: wait
        # for THIS Blaze to resolve, into the graveyard (another may have
        # been discarded down to hand size).
        resolved = any(c["id"] == st["cast"] for c in g.zone(1, "graveyard", owner=1))
        if st["x"] and resolved and stack_empty(g) and st["after"] is None:
            st["after"] = (g.player(1, 2) or {}).get("life")
        return st["after"] is not None

    g.run(policy, until=until, max_turn=12)
    found = {"asked": st["asked"], "x": st["x"], "life": [st["before"], st["after"]], "stopped": g.stopped_badly()}
    if not st["x"]:
        return "inconclusive", "Blaze never asked for X with 2 on offer", found
    problems = []
    if any(seat != 1 for seat, _ in st["asked"]):
        problems.append("the opponent was asked for X")
    if st["asked"][0][1][0] == "number:2":
        problems.append("2 was the first value offered: picking it proves nothing")
    if st["before"] is None or st["after"] != st["before"] - 2:
        problems.append(f"X = 2, but the opponent's life went {st['before']} -> {st['after']}")
    return outcome(problems, "Blaze: X = 2 chosen, and the opponent lost exactly 2 life", found)


def axe(pay=False):
    """pay=False: discard a card (the first option). pay=True: pay {5}, the
    LAST option -- so a worker that takes the first could not pass both."""
    # Discard: cast at once with a full hand. {5}: six Mountains by turn 11.
    g = game("axe-five" if pay else "axe", [("Mountain", 36), ("Lightning Axe", 24)],
             deal=dealt(6 * ["Mountain"] + ["Lightning Axe"], 6 * ["Mountain"], BEARS_HAND, BEARS_TOP) if pay
             else dealt(3 * ["Mountain"] + 4 * ["Lightning Axe"], 3 * ["Mountain"], BEARS_HAND, BEARS_TOP))
    st = {"cast": False, "abilities": [], "discard": [], "discarded": None, "target": None, "after": None,
          "axes": [], "grave_before": []}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "getAbilityToPlay":
            st["abilities"].append((seat, [o.get("label") or "" for o in f["options"]]))
            want = "{5}" if pay else "iscard"
            return next((o["actionId"] for o in f["options"]
                         if want in (o.get("label") or "").split("(Additional cost:")[-1]), DEFAULT)
        if k == "chooseCardsToDiscardToMaximumHandSize" and seat == 1:
            # Down to seven: spare Axes go, the Mountains the {5} needs stay.
            return next((o["actionId"] for o in f["options"] if o.get("label") == "Lightning Axe"), DEFAULT)
        if k == "CostDiscard":
            st["discard"].append((seat, sorted(card_of(o["actionId"]) for o in f["options"])))
            st["discarded"] = card_of(f["options"][-1]["actionId"])
            return f["options"][-1]["actionId"]
        if k == "chooseTargetsFor" and seat == 1:
            o = next((o for o in f["options"] if (o.get("label") or "").startswith("Grizzly Bears")), None)
            st["target"] = o and card_of(o["actionId"])
            return o["actionId"] if o else DEFAULT
        if seat == 2 and k == "chooseSpellAbilityToPlay":
            return seat2_bears(g, f)
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            ready = len(g.untapped_lands(1)) >= 6 if pay else len(g.zone(1, "hand")) >= 3
            if not st["cast"] and theirs(g, "Grizzly Bears") and ready:
                o = cast(g, f, "Lightning Axe")
                if o:
                    st["cast"], st["axes"] = True, [card_of(o)]
                    st["grave_before"] = [c["id"] for c in g.zone(1, "graveyard", owner=1)]
                    return o
            return g.play_land(f)
        return DEFAULT

    def until(g):
        # The Axe that was CAST, resolved: another may have been discarded
        # down to hand size earlier, and would look the same.
        resolved = st["axes"] and any(c["id"] == st["axes"][0] for c in g.zone(1, "graveyard", owner=1))
        if (st["discarded"] or pay) and resolved and stack_empty(g) and st["after"] is None:
            st["after"] = {"grave": [c["id"] for c in g.zone(1, "graveyard", owner=1)],
                           "hand": [c["id"] for c in g.zone(1, "hand")],
                           "bears": [c["id"] for c in g.zone(1, "graveyard", owner=2)]}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=20)
    found = {k: st[k] for k in ("abilities", "discard", "discarded", "target", "after")}
    found["stopped"] = g.stopped_badly()
    if not st["abilities"] or not st["after"] or (not pay and not st["discarded"]):
        return "inconclusive", "Lightning Axe never asked which additional cost, or which card", found
    problems = []
    if any(seat != 1 for seat, _ in st["abilities"] + st["discard"]):
        problems.append("the opponent was asked about seat 1's Lightning Axe")
    if len(st["abilities"][0][1]) != 2:
        problems.append(f"expected discard or pay {{5}}: {st['abilities'][0][1]}")
    if pay:
        others = [c for c in st["after"]["grave"] if c not in st["axes"] and c not in st["grave_before"]]
        if st["discard"] or others:
            problems.append(f"paid {{5}}, but a card was discarded: {st['discard']} {others}")
    elif st["discarded"] not in st["after"]["grave"] or st["discarded"] in st["after"]["hand"]:
        problems.append(f"picked {st['discarded']} to discard, but {st['after']}")
    if st["target"] not in st["after"]["bears"]:
        problems.append(f"the Bears {st['target']} should have died to the Axe")
    return outcome(problems, "Lightning Axe: paid {5}, nothing discarded, the Bears died" if pay
                   else "Lightning Axe: discard chosen, the card picked was discarded, the Bears died", found)


def reckoning():
    g = game("reckoning", [("Plains", 28), ("Savannah Lions", 18), ("Divine Reckoning", 14)],
             deal=dealt(4 * ["Plains"] + 2 * ["Savannah Lions"] + ["Divine Reckoning"], 3 * ["Plains"],
                        BEARS_HAND, BEARS_TOP))
    st = {"cast": False, "asked": [], "after": None}

    def creatures(seat):
        return sorted(c["id"] for c in g.zone(seat, "battlefield", owner=seat) if c.get("kind") == "creature")

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k in ("chooseSingleEntityForEffect", "chooseEntitiesForEffect") and st["cast"]:
            st["asked"].append({"seat": seat, "kind": k, "offered": sorted(card_of(o["actionId"]) for o in f["options"]),
                                "own": creatures(seat), "picked": card_of(f["options"][-1]["actionId"])})
            return f["options"][-1]["actionId"]
        if seat == 2 and k == "chooseSpellAbilityToPlay":
            return seat2_bears(g, f)
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            if not st["cast"] and len(creatures(1)) >= 2 and len(creatures(2)) >= 2:
                o = cast(g, f, "Divine Reckoning")
                if o:
                    st["cast"] = True
                    return o
            return g.play_land(f) or (cast(g, f, "Savannah Lions") if len(creatures(1)) < 3 else None)
        return DEFAULT

    def until(g):
        if len(st["asked"]) >= 2 and stack_empty(g) and st["after"] is None:
            # Both sides as seat 1's board shows them: seat 2's own view may
            # not have caught up with the snapshot that just arrived.
            st["after"] = {seat: sorted(c["id"] for c in g.zone(1, "battlefield", owner=seat)
                                        if c.get("kind") == "creature") for seat in (1, 2)}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=24)
    found = {"asked": st["asked"], "after": st["after"], "stopped": g.stopped_badly()}
    if len(st["asked"]) < 2:
        return "inconclusive", "Divine Reckoning never asked both players", found
    problems = []
    for q in st["asked"]:
        if q["offered"] != q["own"]:
            problems.append(f"seat {q['seat']} was offered {q['offered']}, not exactly its creatures {q['own']}")
        if len(q["offered"]) < 2:
            problems.append(f"seat {q['seat']} had no real choice: {q['offered']}")
        if st["after"][q["seat"]] != [q["picked"]]:
            problems.append(f"seat {q['seat']} picked {q['picked']}, but kept {st['after'][q['seat']]}")
    if sorted(q["seat"] for q in st["asked"]) != [1, 2]:
        problems.append(f"each player should be asked once: {[q['seat'] for q in st['asked']]}")
    return outcome(problems, "Divine Reckoning: each player chose among their own creatures and kept exactly that one",
                  found)


def sting():
    g = game("sting", [("Swamp", 24), ("Walking Corpse", 20), ("Lethal Sting", 16)],
             deal=dealt(4 * ["Swamp"] + 2 * ["Walking Corpse"] + ["Lethal Sting"], 3 * ["Swamp"],
                        BEARS_HAND, BEARS_TOP))
    st = {"cast": False, "asked": [], "picked": None, "after": None, "target": None}

    def mine():
        return {c["id"]: c for c in g.mine(1) if c.get("kind") == "creature"}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "CostPutCounter":
            st["asked"].append((seat, sorted(card_of(o["actionId"]) for o in f["options"]), sorted(mine())))
            st["picked"] = card_of(f["options"][-1]["actionId"])
            return f["options"][-1]["actionId"]
        if k == "chooseTargetsFor" and seat == 1:
            o = next((o for o in f["options"] if (o.get("label") or "").startswith("Grizzly Bears")), None)
            st["target"] = o and card_of(o["actionId"])
            return o["actionId"] if o else DEFAULT
        if seat == 2 and k == "chooseSpellAbilityToPlay":
            return seat2_bears(g, f)
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            if not st["cast"] and len(mine()) >= 2 and theirs(g, "Grizzly Bears"):
                o = cast(g, f, "Lethal Sting")
                if o:
                    st["cast"] = card_of(o)
                    return o
            return g.play_land(f) or (cast(g, f, "Walking Corpse") if len(mine()) < 3 else None)
        return DEFAULT

    def until(g):
        sting_done = any(c["id"] == st["cast"] for c in g.zone(1, "graveyard", owner=1))
        if st["picked"] and sting_done and stack_empty(g) and st["after"] is None:
            st["after"] = {cid: (counters_of(c), c.get("power"), c.get("toughness")) for cid, c in mine().items()}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=20)
    found = {"asked": st["asked"], "picked": st["picked"], "after": st["after"], "stopped": g.stopped_badly()}
    if not st["asked"]:
        return "inconclusive", "Lethal Sting's counter cost was never asked", found
    problems = []
    seat, offered, own = st["asked"][0]
    if seat != 1:
        problems.append("the opponent was asked where seat 1's cost counter goes")
    if offered != own or len(offered) < 2:
        problems.append(f"offered {offered}, not exactly seat 1's creatures {own} (two or more)")
    for cid, (counters, power, toughness) in st["after"].items():
        has = sum(counters.values())
        if cid == st["picked"] and (has != 1 or (power, toughness) != (1, 1)):
            problems.append(f"the counter should be on {cid}, a 1/1 now: {counters} {power}/{toughness}")
        if cid != st["picked"] and has:
            problems.append(f"{cid} was not picked, but has {counters}")
    return outcome(problems, "Lethal Sting: the -1/-1 counter went on the creature picked, and no other", found)


def guildmage():
    g = game("guildmage", [("Forest", 14), ("Island", 14), ("Servant of the Scale", 20), ("Zameck Guildmage", 12)],
             deal=dealt(["Island", "Forest", "Forest", "Island", "Servant of the Scale", "Servant of the Scale",
                         "Zameck Guildmage"], ["Forest", "Island", "Forest", "Island"]))
    st = {"used": False, "asked": [], "picked": None, "after": None, "hand": None}

    def servants():
        return {c["id"]: c for c in g.mine(1, name="Servant of the Scale")}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "CostRemoveCounter":
            st["asked"].append((seat, sorted(card_of(o["actionId"]) for o in f["options"]),
                                sorted(cid for cid, c in servants().items() if counters_of(c))))
            st["picked"] = card_of(f["options"][-1]["actionId"])
            return f["options"][-1]["actionId"]
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            if not st["used"] and len(servants()) >= 2 and g.mine(1, name="Zameck Guildmage"):
                o = g.option(f, name="Zameck Guildmage", zone="battlefield", contains="raw")
                if o and not any(x["actionId"] == o and x.get("payable") is False for x in f["options"]):
                    st["used"], st["hand"] = True, len(g.zone(1, "hand"))
                    return o
            land = g.play_land(f, prefer="Island" if not g.mine(1, name="Island") else None)
            if land:
                return land
            if not g.mine(1, name="Zameck Guildmage") and cast(g, f, "Zameck Guildmage"):
                return cast(g, f, "Zameck Guildmage")
            return cast(g, f, "Servant of the Scale") if len(servants()) < 3 else None
        return DEFAULT

    def until(g):
        if st["picked"] and stack_empty(g) and st["after"] is None:
            st["after"] = {"servants": {cid: counters_of(c) for cid, c in servants().items()},
                           "grave": [c["id"] for c in g.zone(1, "graveyard", owner=1)],
                           "hand": len(g.zone(1, "hand"))}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=24)
    found = {"asked": st["asked"], "picked": st["picked"], "after": st["after"], "hand_before": st["hand"],
             "stopped": g.stopped_badly()}
    if not st["asked"]:
        return "inconclusive", "Zameck Guildmage's counter cost was never asked", found
    problems = []
    seat, offered, with_counters = st["asked"][0]
    if seat != 1:
        problems.append("the opponent was asked about seat 1's cost")
    if len(offered) < 2 or not set(with_counters) <= set(offered):
        problems.append(f"offered {offered}: every Servant with a counter {with_counters} should be, two or more")
    after = st["after"]
    # A Servant is a 0/0 with its counter: losing it, it dies.
    if st["picked"] in after["servants"] or st["picked"] not in after["grave"]:
        problems.append(f"the counter should have come off {st['picked']} (a 0/0 then, so dead): {after}")
    if any(not c for c in after["servants"].values()):
        problems.append(f"a Servant not picked lost its counter: {after['servants']}")
    if after["hand"] != (st["hand"] or 0) + 1:
        problems.append(f"the Guildmage should have drawn a card: hand {st['hand']} -> {after['hand']}")
    return outcome(problems, "Zameck Guildmage: the counter came off the Servant picked (which died), and a card "
                            "was drawn", found)


def elspeth():
    g = game("elspeth", [("Plains", 30), ("Savannah Lions", 16), ("Elspeth Resplendent", 14)],
             deal=dealt(5 * ["Plains"] + ["Savannah Lions", "Elspeth Resplendent"], 4 * ["Plains"]))
    st = {"used": False, "asked": [], "picked": None, "lions": None, "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "chooseCounterType":
            # Spec 0113 (W1-186): the kind by its id ("counter:Flying"); the label is words ("flying counter").
            st["asked"].append((seat, [o["actionId"].split(":", 1)[1] for o in f["options"]]))
            st["prompt"] = f.get("prompt")
            st["labels"] = [o.get("label") for o in f["options"]]
            st["picked"] = f["options"][-1]["actionId"].split(":", 1)[1]
            return f["options"][-1]["actionId"]
        if k == "chooseTargetsFor" and seat == 1 and st["used"]:
            o = next((o for o in f["options"] if card_of(o["actionId"]) == st["lions"]), None)
            return o["actionId"] if o else DEFAULT
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            lions = g.mine(1, name="Savannah Lions")
            if not st["used"] and lions and g.mine(1, name="Elspeth Resplendent"):
                o = next((o["actionId"] for o in f["options"]
                          if (o.get("label") or "").startswith("Elspeth Resplendent") and "+1" in (o.get("label") or "")),
                         None)
                if o:
                    st["used"], st["lions"] = True, lions[0]["id"]
                    return o
            land = g.play_land(f)
            if land:
                return land
            if not g.mine(1, name="Elspeth Resplendent") and lions and cast(g, f, "Elspeth Resplendent"):
                return cast(g, f, "Elspeth Resplendent")
            return None if lions else cast(g, f, "Savannah Lions")
        return DEFAULT

    def until(g):
        if st["picked"] and stack_empty(g) and st["after"] is None:
            c = next((c for c in g.mine(1) if c["id"] == st["lions"]), None)
            st["after"] = c and {"keywords": c.get("keywords"), "counters": counters_of(c),
                                 "pt": (c.get("power"), c.get("toughness"))}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=24)
    found = {"asked": st["asked"], "picked": st["picked"], "after": st["after"], "stopped": g.stopped_badly()}
    if not st["asked"]:
        return "inconclusive", "Elspeth's +1 never asked which kind of counter", found
    problems = []
    # Phase 9 Amendment 20: the question names the creature without Forge's card number.
    if re.search(r"\(\d+\)", st.get("prompt") or ""):
        problems.append(f"the counter question shows a card number: {st.get('prompt')!r}")
    if any(seat != 1 for seat, _ in st["asked"]):
        problems.append("the opponent was asked about seat 1's counter")
    if len(st["asked"][0][1]) < 2:
        problems.append(f"no real choice: {st['asked'][0][1]}")
    after = st["after"] or {}
    if st["picked"] not in (after.get("keywords") or []):
        problems.append(f"picked {st['picked']!r}, but the Lions have {after.get('keywords')}")
    others = [o for o in st["asked"][0][1] if o != st["picked"] and o in (after.get("keywords") or [])]
    if others:
        problems.append(f"the Lions also have {others}, which were not picked")
    if after.get("pt") != (3, 2):
        problems.append(f"the +1/+1 counter should make the Lions 3/2: {after.get('pt')}")
    return outcome(problems, f"Elspeth's +1: the counter picked, {st['picked']}, is the keyword the Lions gained", found)


def converge():
    """Painful Truths, converge: draw X, lose X, X = colours of mana spent.
    Paid Swamp {B}, Reflecting Pool, Wastes {C}: the Pool's colour is the
    whole difference -- blue makes X 2; colourless (the first option) or
    black makes it 1."""
    g = game("converge", [("Swamp", 10), ("Island", 10), ("Wastes", 10), ("Reflecting Pool", 10),
                          ("Painful Truths", 20)],
             deal=dealt(["Reflecting Pool", "Swamp", "Island", "Wastes", "Painful Truths", "Painful Truths", "Swamp"],
                        ["Island", "Wastes", "Swamp"]))
    st = {"cast": None, "asked": [], "picked": None, "before": None, "after": None}
    order = ["Reflecting Pool", "Swamp", "Island", "Wastes"]

    def lands():
        return {c.get("name") for c in g.mine(1) if c.get("kind") == "land"}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if seat != 1:
            return DEFAULT
        # The page asks it as chooseColor, with "Colorless" among the answers.
        if k == "chooseColor" and "Colorless" in [o.get("label") for o in f["options"]]:
            st["asked"].append((seat, k, [o.get("label") for o in f["options"]]))
            o = next((o for o in f["options"] if o.get("label") == "blue"), None)
            st["picked"] = o and "blue"
            return o["actionId"] if o else DEFAULT
        if k == "applyManaToCost" and st["cast"]:
            # {B} from the Swamp, then the Pool, then the Wastes' {C}: never the Island.
            for want in ("Swamp", "Reflecting Pool", "Wastes"):
                o = next((o for o in f["options"] if (o.get("label") or "").startswith(want)), None)
                if o:
                    return o["actionId"]
            return DEFAULT
        if k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            for land in order:
                if land not in lands():
                    o = g.option(f, name=land, land=True)
                    if o:
                        return o
            untapped = {c.get("name") for c in g.untapped_lands(1)}
            if not st["cast"] and set(order) <= lands() and {"Swamp", "Reflecting Pool", "Wastes"} <= untapped:
                o = cast(g, f, "Painful Truths")
                if o:
                    st["cast"] = card_of(o)
                    me = g.player(1, 1) or {}
                    st["before"] = {"life": me.get("life"), "hand": len(g.zone(1, "hand"))}
                    return o
            return g.play_land(f)
        return DEFAULT

    def until(g):
        done = st["cast"] and any(c["id"] == st["cast"] for c in g.zone(1, "graveyard", owner=1))
        if done and stack_empty(g) and st["after"] is None:
            me = g.player(1, 1) or {}
            st["after"] = {"life": me.get("life"), "hand": len(g.zone(1, "hand"))}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=24)
    found = {"asked": st["asked"], "picked": st["picked"], "before": st["before"], "after": st["after"],
             "stopped": g.stopped_badly()}
    if not st["picked"]:
        return "inconclusive", "Reflecting Pool never asked colour or colourless while paying", found
    problems = []
    seat, kind, labels = next(a for a in st["asked"] if "Colorless" in a[2])
    if seat != 1:
        problems.append("the opponent was asked about seat 1's mana")
    if labels[0] != "Colorless" or "blue" not in labels:
        problems.append(f"expected colourless or a colour, blue among them: {labels}")
    before, after = st["before"], st["after"] or {}
    # The Truths left the hand (-1) and drew X = 2 (+2).
    if after.get("life") != before["life"] - 2 or after.get("hand") != before["hand"] - 1 + 2:
        problems.append(f"blue makes X = 2 (lose 2, draw 2): life {before['life']} -> {after.get('life')}, "
                        f"hand {before['hand']} -> {after.get('hand')}")
    return outcome(problems, "Reflecting Pool: blue picked over colourless, so converge counted two colours "
                             "-- 2 life lost, 2 cards drawn", found)


def echo(pay):
    """Goblin War Buggy, echo {1}{R}: at its controller's next upkeep, pay
    or it is sacrificed (payCostToPreventEffect). The mana question says
    what it is for."""
    g = game(f"echo-{'pay' if pay else 'no'}", [("Mountain", 36), ("Goblin War Buggy", 24)],
             deal=dealt(5 * ["Mountain"] + 2 * ["Goblin War Buggy"], 4 * ["Mountain"]))
    st = {"buggy": None, "cast_turn": None, "prompts": [], "declined": False, "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        prompt = f.get("prompt") or ""
        if k == "applyManaToCost" and "Echo" in prompt:
            st["prompts"].append((seat, prompt))
            if pay:
                return DEFAULT
            st["declined"] = True
            return None
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            if st["buggy"] is None:
                o = cast(g, f, "Goblin War Buggy")
                if o:
                    st["buggy"], st["cast_turn"] = card_of(o), g.turn
                    return o
            return g.play_land(f)
        return DEFAULT

    def until(g):
        # Asked, or its controller's next turn is over without asking.
        overdue = st["cast_turn"] is not None and g.turn >= st["cast_turn"] + 3
        if (st["prompts"] or overdue) and stack_empty(g) and st["after"] is None                 and g.state.get(1, {}).get("phase") != "UPKEEP":
            st["after"] = {"on": any(c["id"] == st["buggy"] for c in g.mine(1)),
                           "grave": any(c["id"] == st["buggy"] for c in g.zone(1, "graveyard", owner=1))}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=16)
    found = {"buggy": st["buggy"], "prompts": st["prompts"][:2], "after": st["after"], "stopped": g.stopped_badly()}
    if st["buggy"] is None:
        return "inconclusive", "Goblin War Buggy was never cast", found
    if not st["prompts"]:
        return outcome([f"its next upkeep went by and its echo was never asked: {st['after']}"], "", found)
    problems = []
    if any(seat != 1 for seat, _ in st["prompts"]):
        problems.append("the opponent was asked to pay seat 1's echo")
    if "Goblin War Buggy" not in st["prompts"][0][1] or "sacrificed" not in st["prompts"][0][1]:
        problems.append(f"the question should say whose echo and what passing does: {st['prompts'][0][1]!r}")
    after = st["after"] or {}
    if pay and not after.get("on"):
        problems.append(f"echo paid, but the Buggy is gone: {after}")
    if not pay and (after.get("on") or not after.get("grave")):
        problems.append(f"echo not paid, so the Buggy should be sacrificed: {after}")
    return outcome(problems, "echo paid, and the Buggy stays" if pay else "echo not paid, and the Buggy was sacrificed",
                   found)


def cascade(yes):
    """Bloodbraid Elf, cascade: the Grizzly Bears it reveals may be cast
    without paying (playSaFromPlayEffect, through Forge's Play effect)."""
    g = game(f"cascade-{'yes' if yes else 'no'}",
             [("Mountain", 14), ("Forest", 14), ("Bloodbraid Elf", 12), ("Grizzly Bears", 20)],
             deal=dealt(["Forest", "Mountain", "Forest", "Mountain", "Bloodbraid Elf", "Bloodbraid Elf", "Mountain"],
                        ["Forest", "Mountain", "Forest"]))
    st = {"elf": None, "asked": [], "before": None, "after": None}

    def bears():
        return sorted(c["id"] for c in g.mine(1, name="Grizzly Bears"))

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        # Spec 0221 -- the question is the prompt now (the buttons say what happens), the answer its role.
        if k == "confirmAction" and st["elf"] and seat == 1 and "Grizzly Bears" in (f.get("prompt") or "") + " ".join(
                o.get("label") or "" for o in f["options"]):
            st["asked"].append((seat, [o.get("label") for o in f["options"]]))
            return next((o["actionId"] for o in f["options"] if o.get("role") == ("yes" if yes else "no")),
                        DEFAULT if yes else None)
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            land = g.play_land(f, prefer="Forest" if not g.mine(1, name="Forest") else "Mountain")
            if land:
                return land
            if st["elf"] is None:
                o = cast(g, f, "Bloodbraid Elf")
                if o:
                    st["elf"], st["before"] = card_of(o), bears()
                    return o
            return None
        return DEFAULT

    def until(g):
        elf_down = st["elf"] and any(c["id"] == st["elf"] for c in g.mine(1))
        if st["asked"] and elf_down and stack_empty(g) and st["after"] is None:
            st["after"] = bears()
        return st["after"] is not None

    g.run(policy, until=until, max_turn=16)
    found = {"asked": st["asked"], "before": st["before"], "after": st["after"], "stopped": g.stopped_badly()}
    if not st["asked"]:
        return "inconclusive", "Bloodbraid Elf's cascade never offered a Grizzly Bears", found
    problems = []
    new = [b for b in st["after"] if b not in (st["before"] or [])]
    if yes and len(new) != 1:
        problems.append(f"said Yes: the revealed Bears should be cast, new Bears {new}")
    if not yes and new:
        problems.append(f"said No: no Bears should be cast, but {new} arrived")
    return outcome(problems, "cascade: Yes, and the revealed Grizzly Bears was cast for free" if yes
                   else "cascade: No, and nothing was cast", found)


def spellskite():
    """Seat 2's Arc Lightning splits 3 damage among seat 1's creatures;
    seat 1 answers with Spellskite: which target to change (chooseTarget).
    The LAST offered keeps its damage off; Spellskite takes it instead."""
    g = game("spellskite", [("Plains", 30), ("Spellskite", 10), ("Savannah Lions", 20)],
             [("Mountain", 34), ("Arc Lightning", 26)],
             deal=dealt(4 * ["Plains"] + ["Spellskite"] + 2 * ["Savannah Lions"], 4 * ["Plains"],
                        4 * ["Mountain"] + 3 * ["Arc Lightning"], 4 * ["Mountain"]))
    st = {"arc": False, "skite": False, "asked": [], "picked": None, "after": None, "targets": []}

    def mine():
        return {c["id"]: c for c in g.mine(1) if c.get("kind") == "creature"}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "chooseTarget":
            st["asked"].append((seat, [o.get("label") for o in f["options"]], f.get("prompt")))
            st["picked"] = card_of(f["options"][-1]["actionId"])
            return f["options"][-1]["actionId"]
        if seat == 2:
            if k == "chooseSpellAbilityToPlay":
                lions = [c for c in g.zone(2, "battlefield", owner=1) if c.get("name") == "Savannah Lions"]
                if not st["arc"] and len(lions) >= 2 and g.zone(2, "battlefield", owner=1, name="Spellskite")                         and stack_empty(g) and cast(g, f, "Arc Lightning"):
                    st["arc"] = True
                    return cast(g, f, "Arc Lightning")
                return g.play_land(f) if stack_empty(g) else None
            if k == "chooseTargetsFor" and st["arc"]:
                # Seat 1's Lions, one each: two targets, so there is a choice.
                lions = [o for o in f["options"] if (o.get("label") or "").startswith("Savannah Lions")
                         and card_of(o["actionId"]) not in st["targets"]]
                if lions and len(st["targets"]) < 2:
                    st["targets"].append(card_of(lions[0]["actionId"]))
                    return lions[0]["actionId"]
                return None
            return DEFAULT
        if k == "chooseSpellAbilityToPlay":
            stack = g.state.get(1, {}).get("stack") or []
            if st["arc"] and not st["skite"] and any("Arc Lightning" in (e.get("name") or "") for e in stack):
                o = g.option(f, name="Spellskite", zone="battlefield")
                if o:
                    st["skite"] = True
                    return o
            if not stack_empty(g):
                return None
            land = g.play_land(f)
            if land:
                return land
            if not g.mine(1, name="Spellskite") and cast(g, f, "Spellskite"):
                return cast(g, f, "Spellskite")
            return cast(g, f, "Savannah Lions") if len(g.mine(1, name="Savannah Lions")) < 2 else None
        if k == "chooseTargetsFor" and st["skite"]:
            # The spell on the stack, not the card: changing a card's targets does nothing.
            return next((o["actionId"] for o in f["options"]
                         # Spec 0113 (W1-003): the spell's button by its id, its card's name in the label.
                         if o["actionId"].startswith("target:stack:") and "Arc Lightning" in (o.get("label") or "")),
                        DEFAULT)
        return DEFAULT

    def until(g):
        arc_done = any(c.get("name") == "Arc Lightning" for c in g.zone(1, "graveyard", owner=2))
        if st["asked"] and arc_done and stack_empty(g) and st["after"] is None:
            st["after"] = {"creatures": {cid: (c.get("name"), c.get("damage")) for cid, c in mine().items()},
                           "grave": [c["id"] for c in g.zone(1, "graveyard", owner=1)]}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=24)
    found = {"targets": st["targets"], "asked": st["asked"], "after": st["after"], "stopped": g.stopped_badly()}
    if not st["asked"]:
        return "inconclusive", "Spellskite never asked which target to change", found
    problems = []
    if any(seat != 1 for seat, _, _ in st["asked"]):
        problems.append("the opponent was asked about seat 1's Spellskite")
    if len(st["asked"][0][1]) < 2:
        problems.append(f"two targets, two options: {st['asked'][0][1]}")
    after = st["after"]
    skite = [v for v in after["creatures"].values() if v[0] == "Spellskite"]
    if not skite or not skite[0][1]:
        problems.append(f"Spellskite should take the changed damage: {after}")
    # The other Lion took its share (1 or 2 of 3, a 2/1 dies); one Lion was spared.
    # The Lion picked lives; the other took its share and died (a 2/1).
    spared = st["picked"]
    other = [t for t in st["targets"] if t != spared]
    if spared not in after["creatures"]:
        problems.append(f"the Lion picked, {spared}, should be spared: {after}")
    if any(t in after["creatures"] for t in other):
        problems.append(f"the Lion not picked, {other}, kept its damage and should have died: {after}")
    return outcome(problems, "Spellskite: the target picked was changed to Spellskite, which took the damage", found)


def vote():
    """Council's Judgment: each player votes for a nonland permanent the
    caster does not control (vote, through "choose one"). Both vote for the
    LAST Bears offered; that one is exiled, the other stays."""
    g = game("vote", [("Plains", 30), ("Council's Judgment", 30)],
             deal=dealt(5 * ["Plains"] + 2 * ["Council's Judgment"], 3 * ["Plains"], BEARS_HAND, BEARS_TOP))
    st = {"cast": None, "votes": [], "picked": None, "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "chooseSingleEntityForEffect" and st["cast"] and "ote" in (f.get("prompt") or ""):
            offered = sorted(card_of(o["actionId"]) for o in f["options"])
            st["votes"].append((seat, offered, f.get("prompt")))
            st["picked"] = card_of(f["options"][-1]["actionId"])
            return f["options"][-1]["actionId"]
        if seat == 2 and k == "chooseSpellAbilityToPlay":
            return g.play_land(f) or (cast(g, f, "Grizzly Bears") if stack_empty(g) else None)
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            land = g.play_land(f)
            if land:
                return land
            if st["cast"] is None and len(theirs(g, "Grizzly Bears")) >= 2:
                o = cast(g, f, "Council's Judgment")
                if o:
                    st["cast"] = card_of(o)
                    st["bears"] = sorted(c["id"] for c in theirs(g, "Grizzly Bears"))
                    return o
            return None
        return DEFAULT

    def until(g):
        resolved = st["cast"] and any(c["id"] == st["cast"] for c in g.zone(1, "graveyard", owner=1))
        if st["votes"] and resolved and stack_empty(g) and st["after"] is None:
            st["after"] = {"bears": sorted(c["id"] for c in theirs(g, "Grizzly Bears")),
                           "exile": [c["id"] for c in g.zone(1, "exile", owner=2)]}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=16)
    found = {"votes": st["votes"], "picked": st["picked"], "after": st["after"], "stopped": g.stopped_badly()}
    if len(st["votes"]) < 2 or not st["after"]:
        return "inconclusive", "Council's Judgment never had both players vote", found
    problems = []
    if sorted(seat for seat, _, _ in st["votes"]) != [1, 2]:
        problems.append(f"each player votes once: {[s for s, _, _ in st['votes']]}")
    for seat, offered, _ in st["votes"]:
        if len(offered) < 2:
            problems.append(f"seat {seat} had no real vote: {offered}")
    for seat, _, prompt in st["votes"]:
        # Spec 0113 (W1-195): a full stop.
        if prompt != "Council's Judgment: vote for one.":
            problems.append(f"seat {seat}'s question should name the card and say vote, nothing more: {prompt!r}")
    if st["picked"] not in st["after"]["exile"] or st["picked"] in st["after"]["bears"]:
        problems.append(f"both voted for {st['picked']}: it should be exiled: {st['after']}")
    if len(st["after"]["bears"]) < 1:
        problems.append(f"the Bears nobody voted for should stay: {st['after']}")
    return outcome(problems, "Council's Judgment: both players voted, and the Bears they voted for was exiled", found)


def blackmail():
    """Blackmail: the opponent reveals three cards from their hand
    (chooseCardsToRevealFromHand, asked of THEM) -- the LAST three offered --
    and the caster picks one of exactly those to be discarded."""
    g = game("blackmail", [("Swamp", 30), ("Blackmail", 30)],
             [("Forest", 30), ("Grizzly Bears", 15), ("Giant Growth", 15)],
             # Cast on turn 1, before the opponent ever has a card to discard.
             deal=dealt(3 * ["Swamp"] + 4 * ["Blackmail"], 3 * ["Swamp"],
                        3 * ["Forest"] + 2 * ["Grizzly Bears"] + 2 * ["Giant Growth"], 3 * ["Forest"]))
    st = {"cast": None, "asked": [], "revealed": [], "chooser": [], "hand": None, "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "chooseCardsToRevealFromHand":
            left = [o["actionId"] for o in f["options"] if card_of(o["actionId"]) not in st["revealed"]]
            st["asked"].append((seat, sorted(card_of(o["actionId"]) for o in f["options"]), f.get("prompt")))
            st["revealed"].append(card_of(left[-1]))
            return left[-1]
        if seat == 1 and st["revealed"] and f.get("options") and all(
                card_of(o["actionId"]) for o in f["options"]) and k != "chooseSpellAbilityToPlay":
            st["chooser"].append((k, sorted(card_of(o["actionId"]) for o in f["options"])))
            return f["options"][-1]["actionId"]
        if seat == 1 and k == "chooseTargetsFor":
            return next((o["actionId"] for o in f["options"] if o.get("objectId") == "player:2"), DEFAULT)
        if seat == 2 and k == "chooseSpellAbilityToPlay":
            return None
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            land = g.play_land(f)
            if land:
                return land
            if st["cast"] is None:
                o = cast(g, f, "Blackmail")
                if o:
                    st["cast"] = card_of(o)
                    st["hand"] = sorted(c["id"] for c in g.zone(2, "hand"))
                    return o
            return None
        return DEFAULT

    def until(g):
        resolved = st["cast"] and any(c["id"] == st["cast"] for c in g.zone(1, "graveyard", owner=1))
        if st["asked"] and resolved and stack_empty(g) and st["after"] is None:
            st["after"] = sorted(c["id"] for c in g.zone(1, "graveyard", owner=2))
        return st["after"] is not None

    g.run(policy, until=until, max_turn=10)
    found = {"asked": st["asked"], "revealed": st["revealed"], "chooser": st["chooser"], "discarded": st["after"],
             "stopped": g.stopped_badly()}
    if not st["asked"] or st["after"] is None:
        return "inconclusive", "Blackmail never had its target reveal", found
    problems = []
    if any(seat != 2 for seat, _, _ in st["asked"]):
        problems.append("the caster was asked which of the opponent's cards to reveal")
    if len(st["asked"]) != 3 or len(set(st["revealed"])) != 3:
        problems.append(f"three cards, one question each: {st['revealed']}")
    if st["asked"][0][1] != st["hand"]:
        problems.append(f"offered {st['asked'][0][1]}, not exactly the opponent's hand {st['hand']}")
    if not st["chooser"] or sorted(st["chooser"][0][1]) != sorted(st["revealed"]):
        problems.append(f"the caster should choose from exactly the revealed three: {st['chooser']}")
    if len(st["after"]) != 1 or st["after"][0] not in st["revealed"]:
        problems.append(f"one of the revealed cards should be discarded: {st['after']}")
    return outcome(problems, "Blackmail: the opponent revealed the three picked, and one of those was discarded",
                   found)


def piles():
    """Fact or Fiction: the opponent separates the top five into two piles
    (one card into pile 1), and the caster chooses (chooseCardsPile) --
    pile 2, the LAST answer. Exactly pile 2's four cards reach the hand;
    pile 1's card goes to the graveyard. Each answer names its cards."""
    g = game("piles", [("Island", 30), ("Fact or Fiction", 30)],
             deal=dealt(5 * ["Island"] + 2 * ["Fact or Fiction"], 3 * ["Island"]))
    st = {"cast": None, "five": None, "pile1": [], "asked": [], "hand": None, "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "chooseEntitiesForEffect" and seat == 2 and st["cast"]:
            if st["five"] is None:
                st["five"] = sorted(card_of(o["actionId"]) for o in f["options"])
            if not st["pile1"]:
                st["pile1"].append(card_of(f["options"][0]["actionId"]))
                return f["options"][0]["actionId"]
            return None
        if k == "chooseCardsPile":
            st["asked"].append((seat, [o.get("label") for o in f["options"]], f.get("prompt")))
            st["hand"] = sorted(c["id"] for c in g.zone(1, "hand"))
            return f["options"][-1]["actionId"]
        if seat == 2 and k == "chooseSpellAbilityToPlay":
            return g.play_land(f)
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            land = g.play_land(f)
            if land:
                return land
            if st["cast"] is None:
                o = cast(g, f, "Fact or Fiction")
                if o:
                    st["cast"] = card_of(o)
                    return o
            return None
        return DEFAULT

    def until(g):
        resolved = st["cast"] and any(c["id"] == st["cast"] for c in g.zone(1, "graveyard", owner=1))
        if st["asked"] and resolved and stack_empty(g) and st["after"] is None:
            st["after"] = {"hand": sorted(c["id"] for c in g.zone(1, "hand")),
                           "grave": sorted(c["id"] for c in g.zone(1, "graveyard", owner=1))}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=16)
    found = {"five": st["five"], "pile1": st["pile1"], "asked": st["asked"], "after": st["after"],
             "stopped": g.stopped_badly()}
    if not st["asked"] or not st["after"] or not st["five"]:
        return "inconclusive", "Fact or Fiction never reached its piles", found
    problems = []
    seat, labels, prompt = st["asked"][0]
    if seat != 1:
        problems.append("the separating player was asked to choose the pile")
    if len(labels) != 2 or not labels[0].startswith("Pile 1: ") or not labels[1].startswith("Pile 2: ") \
            or len(labels[1].split(", ")) != 4 or "(" in "".join(labels):
        problems.append(f"two answers naming one card and four cards, no internal numbers: {labels}")
    pile2 = [c for c in st["five"] if c not in st["pile1"]]
    if any(c not in st["after"]["hand"] for c in pile2) or len(st["after"]["hand"]) != len(st["hand"]) + 4:
        problems.append(f"pile 2 {pile2} should be exactly what reached the hand: {st['hand']} -> {st['after']['hand']}")
    if st["pile1"][0] not in st["after"]["grave"]:
        problems.append(f"pile 1 {st['pile1']} should be in the graveyard: {st['after']['grave']}")
    return outcome(problems, "Fact or Fiction: pile 2 chosen, its four cards reached the hand, pile 1 went "
                             "to the graveyard", found)


def gift():
    """Alchemist's Gift on seat 1's own Bears: "your choice of deathtouch or
    lifelink" (chooseKeywordForPump) -- Lifelink, the LAST answer. The Bears
    is a 3/3 with lifelink and without deathtouch."""
    g = game("gift", [("Swamp", 20), ("Forest", 16), ("Grizzly Bears", 12), ("Alchemist's Gift", 12)],
             deal=dealt(["Forest", "Forest", "Swamp", "Swamp", "Forest", "Grizzly Bears", "Alchemist's Gift"],
                        ["Swamp", "Forest", "Swamp"]))
    st = {"cast": None, "bears": None, "asked": [], "after": None}

    def keywords(c):
        return [k.lower() for k in (c or {}).get("keywords", []) or []]

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "chooseKeywordForPump":
            st["asked"].append((seat, [o.get("label") for o in f["options"]], f.get("prompt")))
            return f["options"][-1]["actionId"]
        if k == "chooseTargetsFor" and seat == 1:
            return next((o["actionId"] for o in f["options"] if o.get("objectId") == st["bears"]), DEFAULT)
        if seat == 2 and k == "chooseSpellAbilityToPlay":
            return g.play_land(f)
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            land = g.play_land(f)
            if land:
                return land
            bears = g.mine(1, name="Grizzly Bears")
            if not bears:
                return cast(g, f, "Grizzly Bears")
            if st["cast"] is None:
                o = cast(g, f, "Alchemist's Gift")
                if o:
                    st["cast"], st["bears"] = card_of(o), bears[0]["id"]
                    return o
            return None
        return DEFAULT

    def until(g):
        resolved = st["cast"] and any(c["id"] == st["cast"] for c in g.zone(1, "graveyard", owner=1))
        if st["asked"] and resolved and stack_empty(g) and st["after"] is None:
            bear = next((c for c in g.mine(1) if c["id"] == st["bears"]), {})
            st["after"] = {"keywords": keywords(bear), "pt": (bear.get("power"), bear.get("toughness"))}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=12)
    found = {"asked": st["asked"], "bears": st["bears"], "after": st["after"], "stopped": g.stopped_badly()}
    if not st["asked"] or not st["after"]:
        return "inconclusive", "Alchemist's Gift never asked which keyword", found
    problems = []
    seat, labels, prompt = st["asked"][0]
    if seat != 1:
        problems.append("the opponent was asked which keyword seat 1's spell grants")
    if labels != ["Deathtouch", "Lifelink"]:
        problems.append(f"one answer per keyword: {labels}")
    if prompt != "Alchemist's Gift: choose what Grizzly Bears gains.":
        problems.append(f"the question should name the card and the creature: {prompt!r}")
    kws = st["after"]["keywords"]
    if "lifelink" not in kws or "deathtouch" in kws or st["after"]["pt"] != (3, 3):
        problems.append(f"chose Lifelink: a 3/3 with lifelink, no deathtouch: {st['after']}")
    return outcome(problems, "Alchemist's Gift: Lifelink chosen, and the Bears gained exactly that", found)


def splice():
    """Lava Spike (3 to a player, Arcane) cast with two Glacial Rays in hand:
    "Splice onto Lava Spike?" (chooseCardsForSplice) -- the LAST one, then
    Pass. The opponent loses exactly 5 (3 + 2), and both Rays stay in hand."""
    g = game("splice", [("Mountain", 30), ("Lava Spike", 10), ("Glacial Ray", 20)],
             deal=dealt(4 * ["Mountain"] + ["Lava Spike"] + 2 * ["Glacial Ray"], 3 * ["Mountain"]))
    st = {"cast": None, "asked": [], "picked": None, "rays": None, "life": None, "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "chooseCardsForSplice":
            st["asked"].append((seat, sorted(card_of(o["actionId"]) for o in f["options"]), f.get("prompt")))
            if st["picked"] is None:
                st["picked"] = card_of(f["options"][-1]["actionId"])
                return f["options"][-1]["actionId"]
            return None
        if k == "chooseTargetsFor" and seat == 1:
            return next((o["actionId"] for o in f["options"] if o.get("objectId") == "player:2"), DEFAULT)
        if seat == 2 and k == "chooseSpellAbilityToPlay":
            return g.play_land(f)
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            land = g.play_land(f)
            if land:
                return land
            rays = [c["id"] for c in g.zone(1, "hand") if c.get("name") == "Glacial Ray"]
            if st["cast"] is None and len(rays) >= 2 and len(g.untapped_lands(1)) >= 3:
                o = cast(g, f, "Lava Spike")
                if o:
                    st["cast"], st["rays"] = card_of(o), sorted(rays)
                    st["life"] = (g.player(1, 2) or {}).get("life")
                    return o
            return None
        return DEFAULT

    def until(g):
        resolved = st["cast"] and any(c["id"] == st["cast"] for c in g.zone(1, "graveyard", owner=1))
        if st["asked"] and resolved and stack_empty(g) and st["after"] is None:
            st["after"] = {"life": (g.player(1, 2) or {}).get("life"),
                           "hand": sorted(c["id"] for c in g.zone(1, "hand"))}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=16)
    found = {"asked": st["asked"], "picked": st["picked"], "rays": st["rays"], "life": st["life"],
             "after": st["after"], "stopped": g.stopped_badly()}
    if not st["asked"] or not st["after"]:
        return "inconclusive", "Lava Spike was never cast with two Glacial Rays to splice", found
    problems = []
    seat, offered, prompt = st["asked"][0]
    if seat != 1:
        problems.append("the opponent was asked what seat 1 splices")
    if offered != st["rays"]:
        problems.append(f"offered {offered}, not exactly the Glacial Rays in hand {st['rays']}")
    if st["life"] - st["after"]["life"] != 5:
        problems.append(f"one Ray spliced: 3 + 2 = 5 damage, got {st['life'] - st['after']['life']}")
    if any(r not in st["after"]["hand"] for r in st["rays"]):
        problems.append(f"a spliced card stays in hand: {st['rays']} vs {st['after']['hand']}")
    return outcome(problems, "Lava Spike with one Glacial Ray spliced: 5 damage, both Rays still in hand", found)


def door():
    """Grand Entryway cast (its Glimmer token made), then Keys to the House:
    "lock or unlock a door" (chooseSingleCardState) -- Elegant Rotunda, the
    LAST door, locked: it unlocks, and its trigger puts a +1/+1 counter on
    the Glimmer. Each answer says whether that door is locked."""
    g = game("door", [("Plains", 36), ("Grand Entryway // Elegant Rotunda", 12), ("Keys to the House", 12)],
             deal=dealt(5 * ["Plains"] + ["Grand Entryway // Elegant Rotunda", "Keys to the House"], 4 * ["Plains"]))
    st = {"room": None, "used": False, "asked": [], "glimmer": None, "after": None, "turn": None}

    def glimmers():
        return [c for c in g.mine(1) if c.get("token")]

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "chooseSingleCardState":
            st["asked"].append((seat, [o.get("label") for o in f["options"]], f.get("prompt")))
            st["glimmer"] = [c["id"] for c in glimmers()]
            return f["options"][-1]["actionId"]
        if k == "chooseTargetsFor" and seat == 1 and st["asked"]:
            return next((o["actionId"] for o in f["options"] if o.get("objectId") in (st["glimmer"] or [])), None)
        if seat == 2 and k == "chooseSpellAbilityToPlay":
            return g.play_land(f)
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            rooms = [c for c in g.mine(1) if "Grand Entryway" in (c.get("name") or "")]
            keys = g.mine(1, name="Keys to the House")
            if rooms and keys and glimmers() and not st["used"] and len(g.untapped_lands(1)) >= 3:
                o = g.option(f, name="Keys to the House", zone="battlefield", contains="ock")
                if o:
                    st["used"], st["turn"] = True, g.turn
                    return o
            land = g.play_land(f)
            if land:
                return land
            if not rooms:
                o = next((o["actionId"] for o in f["options"]
                          if (o.get("label") or "").startswith("Grand Entryway")
                          and o.get("payable") is not False), None)
                if o:
                    st["room"] = card_of(o)
                    return o
            if not keys:
                return cast(g, f, "Keys to the House")
            return None
        return DEFAULT

    def until(g):
        # The door's trigger goes on the stack after the answer: read at
        # the end of that turn, when it has long resolved.
        if st["asked"] and stack_empty(g) and st["after"] is None and g.state.get(1, {}).get("phase") in (
                "END_OF_TURN", "CLEANUP") and g.turn == st["turn"]:
            st["after"] = {c["id"]: {k["name"]: k["count"] for k in c.get("counters", []) or []}
                           for c in glimmers()}
        overdue = st["turn"] is not None and g.turn > st["turn"]
        return st["after"] is not None or overdue

    g.run(policy, until=until, max_turn=20)
    found = {"asked": st["asked"], "glimmer": st["glimmer"], "after": st["after"], "stopped": g.stopped_badly()}
    if not st["asked"] or st["after"] is None:
        return "inconclusive", "Keys to the House never asked which door", found
    problems = []
    seat, labels, prompt = st["asked"][0]
    if seat != 1:
        problems.append("the opponent was asked which of seat 1's doors")
    if labels != ["Grand Entryway (unlocked)", "Elegant Rotunda (locked)"]:
        problems.append(f"one answer per door, saying which is locked: {labels}")
    if prompt != "Keys to the House: choose a door to lock or unlock.":
        problems.append(f"the question should name the card and say door: {prompt!r}")
    if [v.get("P1P1") for v in st["after"].values()] != [1]:
        problems.append(f"Elegant Rotunda unlocked: its trigger puts a +1/+1 counter on the Glimmer: {st['after']}")
    return outcome(problems, "Keys to the House: Elegant Rotunda chosen, unlocked, and its counter landed", found)


def thirst(artifact):
    """Thirst for Knowledge: draw three, then discard two cards unless you
    discard an artifact (chooseCardsToDiscardUnlessType), one at a time.
    An artifact (the LAST offered): that card alone is discarded, asked
    once. Non-artifacts: asked twice, both discarded."""
    g = game(f"thirst-{'artifact' if artifact else 'two'}",
             [("Island", 30), ("Thirst for Knowledge", 15), ("Ornithopter", 15)],
             # Cast on turn 5 with an Ornithopter and Islands in hand; it draws Islands.
             deal=dealt(5 * ["Island"] + ["Thirst for Knowledge", "Ornithopter"], 6 * ["Island"]))
    st = {"cast": None, "asked": [], "picked": [], "grave": None, "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "chooseCardsToDiscardUnlessType":
            hand = {c["id"]: c for c in g.zone(1, "hand")}
            st["asked"].append((seat, sorted(card_of(o["actionId"]) for o in f["options"]), f.get("prompt")))
            if st["grave"] is None:
                st["grave"] = sorted(c["id"] for c in g.zone(1, "graveyard", owner=1))
            fits = [o for o in f["options"]
                    if ("Artifact" in (hand.get(card_of(o["actionId"]), {}).get("types") or "")) == artifact]
            pick = (fits or f["options"])[-1]["actionId"]
            st["picked"].append(card_of(pick))
            return pick
        if seat == 2 and k == "chooseSpellAbilityToPlay":
            return g.play_land(f)
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            land = g.play_land(f)
            if land:
                return land
            hand = g.zone(1, "hand")
            has = sum(1 for c in hand if "Artifact" in (c.get("types") or ""))
            if st["cast"] is None and has >= 1 and len(hand) - has >= 3:
                o = cast(g, f, "Thirst for Knowledge")
                if o:
                    st["cast"] = card_of(o)
                    return o
            return None
        return DEFAULT

    def until(g):
        resolved = st["cast"] and any(c["id"] == st["cast"] for c in g.zone(1, "graveyard", owner=1))
        if st["asked"] and resolved and stack_empty(g) and st["after"] is None:
            st["after"] = sorted(c["id"] for c in g.zone(1, "graveyard", owner=1) if c["id"] != st["cast"])
        return st["after"] is not None

    g.run(policy, until=until, max_turn=16)
    found = {"asked": [(a, len(b), c) for a, b, c in st["asked"]], "picked": st["picked"], "grave": st["grave"],
             "after": st["after"], "stopped": g.stopped_badly()}
    if not st["asked"] or st["after"] is None:
        return "inconclusive", "Thirst for Knowledge never asked for its discard", found
    problems = []
    if any(seat != 1 for seat, _, _ in st["asked"]):
        problems.append("the opponent was asked what seat 1 discards")
    # Spec 0113 (W1-200): counts in words.
    if st["asked"][0][2] != "Discard two cards, or one artifact card.":
        problems.append(f"the question should say both ways out: {st['asked'][0][2]!r}")
    discarded = sorted(c for c in st["after"] if c not in (st["grave"] or []))
    want = 1 if artifact else 2
    if len(st["asked"]) != want or discarded != sorted(st["picked"]):
        problems.append(f"{'an artifact ends it: one question' if artifact else 'two non-artifacts: two questions'}"
                        f", and exactly the cards picked {st['picked']} discarded: asked {len(st['asked'])}, "
                        f"discarded {discarded}")
    return outcome(problems, "Thirst for Knowledge: the artifact picked was the only discard" if artifact
                   else "Thirst for Knowledge: two non-artifacts picked, both discarded", found)


def gargantuan():
    """Gift of the Gargantuan: look at the top four; you may take a creature
    card and/or a land card (chooseCardsForEffectMultiple: one "up to one"
    question per kind, each naming it). The LAST creature offered is
    taken, the land question passed: exactly that creature reaches the
    hand, and no land does."""
    # Cast on turn 5 (two Forests drawn); its top four then hold Bears.
    g = game("gargantuan", [("Forest", 24), ("Grizzly Bears", 24), ("Gift of the Gargantuan", 12)],
             deal=dealt(4 * ["Forest"] + ["Gift of the Gargantuan"] + 2 * ["Grizzly Bears"],
                        ["Forest", "Forest", "Grizzly Bears", "Forest", "Grizzly Bears", "Grizzly Bears"]))
    st = {"cast": None, "asked": [], "picked": None, "hand": None, "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        prompt = f.get("prompt") or ""
        if k == "chooseEntitiesForEffect" and seat == 1 and prompt.startswith("Gift of the Gargantuan: choose up to one"):
            st["asked"].append((seat, sorted(card_of(o["actionId"]) for o in f["options"]), prompt))
            if st["hand"] is None:
                st["hand"] = sorted(c["id"] for c in g.zone(1, "hand"))
            if " creature card" in prompt and st["picked"] is None:
                st["picked"] = card_of(f["options"][-1]["actionId"])
                return f["options"][-1]["actionId"]
            return None
        if seat == 2 and k == "chooseSpellAbilityToPlay":
            return g.play_land(f)
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            land = g.play_land(f)
            if land:
                return land
            if st["cast"] is None:
                o = cast(g, f, "Gift of the Gargantuan")
                if o:
                    st["cast"] = card_of(o)
                    return o
            return None
        return DEFAULT

    def until(g):
        resolved = st["cast"] and any(c["id"] == st["cast"] for c in g.zone(1, "graveyard", owner=1))
        if st["asked"] and resolved and stack_empty(g) and st["after"] is None:
            st["after"] = sorted(c["id"] for c in g.zone(1, "hand"))
        return st["after"] is not None

    g.run(policy, until=until, max_turn=12)
    found = {"asked": st["asked"], "picked": st["picked"], "hand": st["hand"], "after": st["after"],
             "stopped": g.stopped_badly()}
    if not st["picked"] or st["after"] is None:
        return "inconclusive", "Gift of the Gargantuan never offered a creature", found
    problems = []
    kinds = sorted("creature" if " creature card" in p else "land" if " land card" in p else p for _, _, p in st["asked"])
    if any(seat != 1 for seat, _, _ in st["asked"]) or len(set(kinds)) != len(kinds):
        problems.append(f"one question per kind, to the caster: {st['asked']}")
    if "creature" not in kinds or any(k not in ("creature", "land") for k in kinds):
        problems.append(f"each question names its kind, creature or land: {kinds}")
    gained = [c for c in st["after"] if c not in st["hand"]]
    if gained != [st["picked"]]:
        problems.append(f"exactly the creature picked, {st['picked']}, reaches the hand: gained {gained}")
    return outcome(problems, "Gift of the Gargantuan: the creature picked reached the hand, and no land", found)


def assist():
    """Huddle Up ({2}{U}, assist): the caster chooses the opponent to help
    (choosePlayerToAssistPayment); the opponent, asked themselves, pays the
    most offered -- 2, the LAST (helpPayForAssistSpell) -- with two Forests.
    The caster taps one Island, the helper exactly two Forests."""
    g = game("assist", [("Island", 30), ("Huddle Up", 30)], [("Forest", 60)],
             deal=dealt(4 * ["Island"] + 3 * ["Huddle Up"], 3 * ["Island"]))
    st = {"cast": None, "asked": [], "lands": None, "after": None}

    def untapped(seat, name):
        return len([c for c in g.mine(seat, name=name) if not c.get("tapped")])

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        prompt = f.get("prompt") or ""
        if "has assist" in prompt:
            st["asked"].append((seat, "who", [o.get("objectId") for o in f["options"]], prompt))
            return next((o["actionId"] for o in f["options"] if o.get("objectId") == "player:2"), None)
        if "with assist" in prompt:
            st["asked"].append((seat, "how much", [o["actionId"] for o in f["options"]], prompt))
            return f["options"][-1]["actionId"]
        if seat == 2 and k == "chooseSpellAbilityToPlay":
            return g.play_land(f)
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            land = g.play_land(f)
            if land:
                return land
            if st["cast"] is None and untapped(1, "Island") >= 3 and untapped(2, "Forest") >= 2:
                o = cast(g, f, "Huddle Up")
                if o:
                    st["cast"] = card_of(o)
                    st["lands"] = (untapped(1, "Island"), untapped(2, "Forest"))
                    return o
            return None
        return DEFAULT

    def until(g):
        resolved = st["cast"] and any(c["id"] == st["cast"] for c in g.zone(1, "graveyard", owner=1))
        if st["asked"] and resolved and stack_empty(g) and st["after"] is None:
            st["after"] = (untapped(1, "Island"), untapped(2, "Forest"))
        return st["after"] is not None

    g.run(policy, until=until, max_turn=12)
    found = {"asked": st["asked"], "lands": [st["lands"], st["after"]], "stopped": g.stopped_badly()}
    if len(st["asked"]) > 2:
        # Forge's affordability check reaches the assist step too; only
        # the real cast may ask (found 2026-10-23: asked at every priority).
        return "wrong", (f"asked once each, when the spell is cast -- not while its cost is checked: "
                         f"{len(st['asked'])} questions"), found
    if len(st["asked"]) < 2 or not st["after"]:
        return "inconclusive", "Huddle Up's assist was never offered and answered", found
    problems = []
    who, much = st["asked"][0], st["asked"][1]
    if who[0] != 1 or who[1] != "who" or "player:2" not in who[2]:
        problems.append(f"the caster chooses who helps, and the opponent is offered: {who}")
    if much[0] != 2 or much[1] != "how much" or much[2][0] != "number:0" or much[2][-1] != "number:2":
        problems.append(f"the helper, asked themselves, chooses 0 to 2: {much}")
    spent = (st["lands"][0] - st["after"][0], st["lands"][1] - st["after"][1])
    if spent != (1, 2):
        problems.append(f"the caster pays {{U}} and the helper the 2: Islands and Forests tapped {spent}, want (1, 2)")
    return outcome(problems, "Huddle Up with assist: the opponent paid the 2, the caster only the blue", found)


def contest():
    """Mages' Contest against the opponent's Bears spell: bidding (yes or no,
    confirmBidAction, then how much). Seat 1 lets its opening bid of 1
    stand; the opponent tops it by 2 (to 3); seat 1 tops by 1 (to 4); both
    then stop. Seat 1 wins at 4: it loses 4 life and the Bears is
    countered."""
    g = game("contest", [("Mountain", 36), ("Mages' Contest", 24)],
             deal=dealt(4 * ["Mountain"] + 3 * ["Mages' Contest"], 4 * ["Mountain"], BEARS_HAND, BEARS_TOP))
    st = {"cast": None, "asked": [], "raised": {1: 0, 2: 0}, "life": None, "bears": None, "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "confirmBidAction":
            # Spec 0221 -- the question is the prompt (the buttons: "Top the bid" / "Don't top it").
            st["asked"].append((seat, f.get("prompt") or ""))
            if st["life"] is None:
                st["life"] = ((g.player(1, 1) or {}).get("life"), (g.player(1, 2) or {}).get("life"))
            top = (seat == 2 and st["raised"][2] == 0) or (seat == 1 and st["raised"][2] == 1 and st["raised"][1] == 0)
            if top:
                st["raised"][seat] += 1
            return "confirm:yes" if top else "confirm:no"
        if k == "chooseNumber" and any(st["raised"].values()):
            return "number:2" if seat == 2 else "number:1"
        if k == "chooseTargetsFor" and seat == 1:
            return next((o["actionId"] for o in f["options"] if "Grizzly Bears" in (o.get("label") or "")), DEFAULT)
        if seat == 2 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            land = g.play_land(f)
            if land:
                return land
            # Once seat 1 has had time for three lands to answer with.
            if st["bears"] is None and g.state.get(2, {}).get("activeSeat") == 2 and g.turn >= 7:
                o = cast(g, f, "Grizzly Bears")
                if o:
                    st["bears"] = card_of(o)
                return o
            return None
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            land = None if not stack_empty(g) else g.play_land(f)
            if land:
                return land
            theirs_on_stack = any(c.get("name") == "Grizzly Bears" for c in g.state.get(1, {}).get("stack") or [])
            if st["cast"] is None and theirs_on_stack and len(g.untapped_lands(1)) >= 3:
                o = cast(g, f, "Mages' Contest")
                if o:
                    st["cast"] = card_of(o)
                    return o
            return None
        return DEFAULT

    def until(g):
        resolved = st["cast"] and any(c["id"] == st["cast"] for c in g.zone(1, "graveyard", owner=1))
        if st["asked"] and resolved and stack_empty(g) and st["after"] is None:
            st["after"] = {"life": ((g.player(1, 1) or {}).get("life"), (g.player(1, 2) or {}).get("life")),
                           "countered": any(c["id"] == st["bears"] for c in g.zone(1, "graveyard", owner=2))}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=16)
    found = {"asked": st["asked"], "life": st["life"], "after": st["after"], "stopped": g.stopped_badly()}
    if not st["asked"] or not st["after"]:
        return "inconclusive", "Mages' Contest never reached its bidding", found
    problems = []
    seats = [seat for seat, _ in st["asked"]]
    if seats[:4] != [1, 2, 1, 2] or set(seats) != {1, 2}:
        problems.append(f"the players are asked in turn, the caster first: {seats}")
    # Spec 0113 (W1-202): "Top the bid? Bob's bid is 1 life." (spec 0221: the prompt).
    if not (st["asked"][0][1].startswith("Top the bid? ") and st["asked"][0][1].endswith(" bid is 1 life.")):
        problems.append(f"the question names the highest bid and bidder: {st['asked'][0][1]!r}")
    (me0, them0), (me1, them1) = st["life"], st["after"]["life"]
    if (me0 - me1, them0 - them1) != (4, 0) or not st["after"]["countered"]:
        problems.append(f"seat 1 wins at 4: loses 4, the opponent nothing, the Bears countered: "
                        f"{(me0 - me1, them0 - them1)} {st['after']}")
    return outcome(problems, "Mages' Contest: the bidding went 1, 3, 4 -- seat 1 lost 4 and the Bears was countered",
                   found)


def thumb():
    """Krark's Thumb: flip two coins and ignore one. Goblin Bangchuckers'
    controller calls Heads; when the two flips differ, they choose which
    counts (chooseFlipResult) -- Tails, the LAST, a loss: the Bangchuckers
    deals 2 to itself and dies; the opponent takes nothing."""
    # The deal puts both cards out by turn 5; the flips are still the coin's.
    g = game("thumb", [("Mountain", 30), ("Krark's Thumb", 10), ("Goblin Bangchuckers", 20)], [("Forest", 60)],
             deal=dealt(5 * ["Mountain"] + ["Krark's Thumb", "Goblin Bangchuckers"], 4 * ["Mountain"]))
    st = {"asked": [], "used": None, "life": None, "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "chooseBinary" and seat == 1:
            return f["options"][0]["actionId"]  # the call: Heads
        if k == "chooseFlipResult":
            st["asked"].append((seat, [o.get("label") for o in f["options"]], f.get("prompt")))
            st["life"] = (g.player(1, 2) or {}).get("life")
            return f["options"][-1]["actionId"]
        if k == "chooseTargetsFor" and seat == 1:
            return next((o["actionId"] for o in f["options"] if o.get("objectId") == "player:2"), DEFAULT)
        if seat == 2 and k == "chooseSpellAbilityToPlay":
            return g.play_land(f)
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            ready = [c for c in g.mine(1, name="Goblin Bangchuckers") if not c.get("sick") and not c.get("tapped")]
            if not st["asked"] and ready and g.mine(1, name="Krark's Thumb"):
                o = g.option(f, name="Goblin Bangchuckers", zone="battlefield")
                if o:
                    st["used"] = card_of(o)
                    return o
            land = g.play_land(f)
            if land:
                return land
            if not g.mine(1, name="Krark's Thumb"):
                return cast(g, f, "Krark's Thumb")
            return None if g.mine(1, name="Goblin Bangchuckers") else cast(g, f, "Goblin Bangchuckers")
        if k in ("declareAttackers", "declareBlockers"):
            return None
        return DEFAULT

    def until(g):
        if st["asked"] and stack_empty(g) and st["after"] is None:
            used = next((c for c in g.zone(1, "graveyard", owner=1) if c["id"] == st["used"]), None)
            st["after"] = {"life": (g.player(1, 2) or {}).get("life"), "died": used is not None}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=40)
    found = {"asked": st["asked"], "life": st["life"], "after": st["after"], "stopped": g.stopped_badly()}
    if not st["asked"] or not st["after"]:
        return "inconclusive", "Krark's Thumb never gave two different flips", found
    problems = []
    seat, labels, prompt = st["asked"][0]
    if seat != 1 or labels != ["Heads", "Tails"] or prompt != "Goblin Bangchuckers: choose which flip counts.":
        problems.append(f"the flipper chooses which result counts, worded plainly: {st['asked'][0]}")
    if st["after"]["life"] != st["life"] or not st["after"]["died"]:
        problems.append(f"chose to lose: the Bangchuckers dies, the opponent takes nothing: {st['life']} {st['after']}")
    return outcome(problems, "Krark's Thumb: Tails counted against a call of Heads -- the Bangchuckers hit itself",
                   found)


def shield():
    """Harm's Way against the opponent's Pyroclasm, with two Savannah Lions:
    the next 2 damage from Pyroclasm to seat 1's things is redirected to
    the opponent. Pyroclasm would deal 4, so the 2 is divided
    (divideShield): all of it -- the LAST answer -- to the first Lions
    asked about. That one survives, the other dies, the opponent loses 2."""
    g = game("shield", [("Plains", 30), ("Savannah Lions", 18), ("Harm's Way", 12)],
             [("Mountain", 36), ("Pyroclasm", 24)],
             deal=dealt(3 * ["Plains"] + 2 * ["Savannah Lions"] + 2 * ["Harm's Way"], 4 * ["Plains"],
                        4 * ["Mountain"] + 3 * ["Pyroclasm"], 4 * ["Mountain"]))
    st = {"pyro": None, "way": None, "asked": [], "lions": None, "life": None, "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "divideShield":
            st["asked"].append((seat, [o.get("label") for o in f["options"]], f.get("prompt")))
            return f["options"][-1]["actionId"]
        if seat == 1 and st["way"] and k in ("chooseSingleEntityForEffect", "chooseSingleCardForEffect") \
                and any("Pyroclasm" in (o.get("label") or "") for o in f["options"]):
            return next(o["actionId"] for o in f["options"] if "Pyroclasm" in (o.get("label") or ""))
        if k == "chooseTargetsFor" and seat == 1:
            return next((o["actionId"] for o in f["options"] if o.get("objectId") == "player:2"), DEFAULT)
        if seat == 2 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            land = g.play_land(f)
            if land:
                return land
            lions = g.zone(2, "battlefield", owner=1, name="Savannah Lions")
            plains = [c for c in g.zone(2, "battlefield", owner=1, name="Plains") if not c.get("tapped")]
            # Only once seat 1 holds an answer (the harness sees both hands).
            ready = any(c.get("name") == "Harm's Way" for c in g.zone(1, "hand"))
            if st["pyro"] is None and len(lions) >= 2 and plains and ready:
                o = cast(g, f, "Pyroclasm")
                if o:
                    st["pyro"] = card_of(o)
                    st["lions"] = sorted(c["id"] for c in lions)
                    st["life"] = (g.player(2, 2) or {}).get("life")
                return o
            return None
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            pyro_on_stack = any(c.get("name") == "Pyroclasm" for c in g.state.get(1, {}).get("stack") or [])
            if pyro_on_stack and st["way"] is None:
                o = cast(g, f, "Harm's Way")
                if o:
                    st["way"] = card_of(o)
                return o
            if not stack_empty(g):
                return None
            land = g.play_land(f)
            if land:
                return land
            if len(g.mine(1, name="Savannah Lions")) < 2 and len(g.untapped_lands(1)) >= 2:
                return cast(g, f, "Savannah Lions")
            return None
        if k in ("declareAttackers", "declareBlockers"):
            return None
        return DEFAULT

    def until(g):
        resolved = st["pyro"] and any(c["id"] == st["pyro"] for c in g.zone(1, "graveyard", owner=2))
        if st["way"] and resolved and stack_empty(g) and st["after"] is None:
            st["after"] = {"lions": sorted(c["id"] for c in g.mine(1, name="Savannah Lions") if c["id"] in st["lions"]),
                           "life": (g.player(1, 2) or {}).get("life")}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=30)
    found = {"asked": st["asked"], "lions": st["lions"], "life": st["life"], "after": st["after"],
             "stopped": g.stopped_badly()}
    if not st["asked"] or not st["after"]:
        return "inconclusive", "Harm's Way never had to divide its shield against Pyroclasm", found
    problems = []
    seat, labels, prompt = st["asked"][0]
    # Spec 0113 (W1-206): "Harm's Way prevents 2 damage. How much goes to ...?"
    if seat != 1 or labels != ["0", "1", "2"] or not prompt.startswith("Harm's Way prevents 2 damage. How much goes"):
        problems.append(f"seat 1 divides the 2, 0 to 2 for the first Lions, worded plainly: {st['asked'][0]}")
    if "(" in prompt.split("goes to ")[1].split("?")[0]:
        problems.append(f"the creature is named without internal numbers: {prompt!r}")
    if len(st["after"]["lions"]) != 1:
        problems.append(f"all 2 prevented for one Lions: exactly one survives, got {st['after']['lions']}")
    if st["life"] - st["after"]["life"] != 2:
        problems.append(f"the 2 prevented is redirected to the opponent: {st['life']} -> {st['after']['life']}")
    return outcome(problems, "Harm's Way: the shield went to one Lions, it lived, the other died, the opponent took 2",
                   found)


def serpent(pay):
    """Lightning Bolt at The Serpent Society, whose ward is "get five poison
    counters" (CostPutCounterYou, a yes or no, asked of the Bolt's caster).
    Yes: five poison counters, and the Bolt deals its 3. No: the Bolt is
    countered, no poison, no damage."""
    g = game(f"ward-{'pay' if pay else 'no'}", [("Mountain", 36), ("Lightning Bolt", 24)],
             [("Swamp", 18), ("Forest", 18), ("The Serpent Society", 24)],
             deal=dealt(3 * ["Mountain"] + 4 * ["Lightning Bolt"], 3 * ["Mountain"],
                        ["Swamp", "Forest", "Swamp", "Forest", "The Serpent Society", "The Serpent Society", "Swamp"],
                        ["Forest", "Swamp", "Forest"]))
    st = {"bolt": None, "serpent": None, "asked": [], "after": None}

    def poison(g):
        return next((k["count"] for k in (g.player(1, 1) or {}).get("counters", []) or []
                     if k["name"].upper() == "POISON"), 0)

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "confirmPayment" and "poison" in (f.get("prompt") or ""):
            st["asked"].append((seat, f.get("prompt")))
            return "confirm:yes" if pay else None
        if k == "chooseTargetsFor" and seat == 1:
            return next((o["actionId"] for o in f["options"] if o.get("objectId") == st["serpent"]), DEFAULT)
        if seat == 2 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            return g.play_land(f) or (None if g.mine(2, name="The Serpent Society")
                                      else cast(g, f, "The Serpent Society"))
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            land = g.play_land(f)
            if land:
                return land
            serpents = g.zone(1, "battlefield", owner=2, name="The Serpent Society")
            if st["bolt"] is None and serpents:
                o = cast(g, f, "Lightning Bolt")
                if o:
                    st["bolt"], st["serpent"] = card_of(o), serpents[0]["id"]
                return o
            return None
        if k in ("declareAttackers", "declareBlockers"):
            return None
        return DEFAULT

    def until(g):
        done = st["bolt"] and any(c["id"] == st["bolt"] for c in g.zone(1, "graveyard", owner=1))
        if st["asked"] and done and stack_empty(g) and st["after"] is None:
            serpent = next((c for c in g.zone(1, "battlefield", owner=2) if c["id"] == st["serpent"]), {})
            st["after"] = {"poison": poison(g), "damage": serpent.get("damage")}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=16)
    found = {"asked": st["asked"], "after": st["after"], "stopped": g.stopped_badly()}
    if not st["asked"] or not st["after"]:
        return "inconclusive", "The Serpent Society's ward was never asked", found
    problems = []
    if st["asked"] != [(1, "The Serpent Society: get five poison counters?")]:
        problems.append(f"the Bolt's caster, asked once, plainly: {st['asked']}")
    after = st["after"]
    if pay and (after["poison"] != 5 or after["damage"] != 3):
        problems.append(f"paid: five poison counters and 3 damage on the Serpent: {after}")
    if not pay and (after["poison"] or after["damage"]):
        problems.append(f"declined: the Bolt countered, no poison, no damage: {after}")
    return outcome(problems, "The Serpent Society's ward paid: five poison, and the Bolt hit" if pay
                   else "The Serpent Society's ward declined: the Bolt was countered", found)


SCENARIOS = {"brave": lambda: protect("brave", "Brave the Elements", "chooseColors"),
             "gods-willing": lambda: protect("gods-willing", "Gods Willing", "chooseProtectionType"),
             "pioneer-yes": lambda: pioneer(True), "pioneer-no": lambda: pioneer(False),
             "clone-yes": lambda: clone(True), "clone-no": lambda: clone(False), "venture": venture,
             "blaze": blaze, "axe": axe, "axe-five": lambda: axe(True), "reckoning": reckoning, "sting": sting, "guildmage": guildmage,
             "elspeth": elspeth, "converge": converge,
             "echo-pay": lambda: echo(True), "echo-no": lambda: echo(False),
             "cascade-yes": lambda: cascade(True), "cascade-no": lambda: cascade(False),
             "spellskite": spellskite, "vote": vote, "blackmail": blackmail, "piles": piles, "gift": gift, "splice": splice, "door": door,
             "thirst-artifact": lambda: thirst(True), "thirst-two": lambda: thirst(False),
             "gargantuan": gargantuan, "assist": assist, "contest": contest, "thumb": thumb, "shield": shield,
             "ward-pay": lambda: serpent(True), "ward-no": lambda: serpent(False)}

if __name__ == "__main__":
    codes = []
    for name, scenario in SCENARIOS.items():
        if ONLY and name not in ONLY:
            continue
        # A game that never reached its moment proves nothing either way:
        # up to two more, each a fresh shuffle. A WRONG answer is final.
        # Each is dealt its moment (lab.py's deal); the replays stay as a
        # safety net, and say so when one is needed.
        for attempt in range(3):
            result, message, found = scenario()
            if result != "inconclusive":
                break
            print(f"{name}: game {attempt + 1} never reached its moment ({message}); another game")
        codes.append({"ok": 0, "inconclusive": 2, "wrong": 1}[result])
        print(f"{name}: {result.upper()}: {message}")
        if result != "ok":
            print("  " + json.dumps(found, default=str)[:1200])
        sys.stdout.flush()
    sys.exit(1 if 1 in codes else max(codes, default=0))
