"""Spec 0243 (Phase 12 Decision 106, S3 C): a cost is one move. CR 601.2b, 601.2h, 602.2b.

    python -I scripts/lab/check-one-move.py <worker.jar> <res-root> [trace-dir|trace.jsonl] [scenario...]

One small game for each mix of costs the card pool prints (several parts, or
mana and a part), dealt alike to both players, played by seat 1 on turn 1 and
by seat 2 on turn 2. The player starts the same spell or ability again and
again: the first time Cancel at the first question, then at the second, and
so on through every question, the mana's included, and at last pays it.

After every Cancel both players' tables must be exactly what they were: life,
every zone, counters, mana, tapped cards, the log and the notices. While the
questions are asked the other player's table must not move, the payer's lands
tapped for mana apart (CR 605.3: mana abilities are played in the open). Then
the payment must change exactly what the mix says ("pays"), once.

The costs paid while something resolves ("unless you pay ...", ward, a
trigger's own cost) have no way back to the same moment, so they take one game
for each question backed out of: scenarios in EFFECTS.

With ONE_MOVE_PART=k/n and no scenario named, only every n-th scenario from
the k-th is played (check-one-move-1.py to -4.py, CI's four Lab entries).
LAB_EVIDENCE=1 prints what each OK scenario saw.

Exit 0 when every scenario held, 1 when one did not, 2 when one never
reached its moment.
"""
import json
import os
import sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lab  # noqa: E402
from lab import CANCEL, DEFAULT, Game, play_scenarios  # noqa: E402

JAR, RES = sys.argv[1], sys.argv[2]
TRACES, ONLY = None, sys.argv[3:]
STEM = "one-move"
if ONLY and (ONLY[0].endswith(".jsonl") or os.path.isdir(ONLY[0])):
    TRACES, ONLY = ONLY[0], ONLY[1:]
    if TRACES.endswith(".jsonl"):
        STEM, TRACES = os.path.basename(TRACES)[:-len(".jsonl")], os.path.dirname(TRACES) or "."

PLAY = "chooseSpellAbilityToPlay"
W, U, B, R, G = "Plains", "Island", "Swamp", "Mountain", "Forest"
BEARS, LIONS, MERFOLK, OGRE = "Grizzly Bears", "Savannah Lions", "Merfolk of the Pearl Trident", "Gray Ogre"
# What may change on a table without anything having happened.
# The log and the notices are news, not state: gathered as they come (Payer.news).
VOLATILE = {"stateRevision", "prioritySeat", "casting", "payments", "moves", "rolls", "playLog", "notices",
            # What happened since the last table, for the page to play once.
            "damage", "life"}
# Asked once a mana ability is paid for: what it makes.
AFTERWARDS = ("Choose which mana to make",)


def mix(card, pays, bf=(), hand=(), gy=(), counters=(), zone="battlefield", has=None, pre=(), phase="MAIN1",
        asks=None, top=(), answers=None, turns=3, attack=False, cancels=True):
    """[pays]: what paying changes on the payer's own table. [has]: words of
    the option. [pre]: spells cast first. [asks]: the questions of a paid
    cost that aren't the mana's, in order (kind, or a title's words). [cancels] False: only
    paid, as the mana for it is made by sacrificing (done in the open, and
    never taken back: CR 605.3, 732.1)."""
    return dict(card=card, pays=pays, bf=list(bf), hand=list(hand), gy=list(gy), counters=list(counters), zone=zone,
                has=has, pre=list(pre), phase=phase, asks=asks, top=list(top), answers=answers or {}, turns=turns,
                attack=attack, cancels=cancels)


MIXES = {
    # --- every part a yes: one window ---
    "life-sacself-tap": mix("Polluted Delta", "life -1; battlefield -Polluted Delta; graveyard +Polluted Delta",
                            bf=["Polluted Delta"], asks=["Pay 1 life and sacrifice Polluted Delta?"]),
    "counters-sacself": mix("Ior Ruin Expedition", "battlefield -Ior Ruin Expedition; graveyard +Ior Ruin Expedition",
                            bf=["Ior Ruin Expedition"], counters=["Ior Ruin Expedition:QUEST:3"]),
    "tap-counters-sacself": mix("Grimoire of the Dead",
                                "battlefield -Grimoire of the Dead; graveyard +Grimoire of the Dead",
                                bf=["Grimoire of the Dead"], counters=["Grimoire of the Dead:STUDY:3"],
                                has="Remove"),
    "mana-counters-sacself": mix("Hellion Crucible", "battlefield -Hellion Crucible; graveyard +Hellion Crucible; tapped Mountain x2",
                                 bf=["Hellion Crucible", R, R], counters=["Hellion Crucible:PRESSURE:2"], has="Remove"),
    "mana-life-sacself": mix("Stirge", "life -1; battlefield -Stirge; graveyard +Stirge; tapped Swamp x2",
                             bf=["Stirge", B, B]),
    "energy-sacself": mix("Era of Innovation", "player counters [{\"name\": \"ENERGY\", \"count\": 6}] -> null; battlefield -Era of Innovation; graveyard +Era of Innovation",
                          bf=["Era of Innovation"], counters=["me:ENERGY:6"]),
    "energy-exileself": mix("Gonti's Aether Heart", "player counters [{\"name\": \"ENERGY\", \"count\": 8}] -> null; battlefield -Gonti's Aether Heart; exile +Gonti's Aether Heart",
                            bf=["Gonti's Aether Heart"], counters=["me:ENERGY:8"]),
    "mana-hand-sacself": mix("Bomat Courier", {1: "battlefield -Bomat Courier; hand -Grizzly Bears x7; graveyard +Bomat Courier, Grizzly Bears x7; tapped Mountain",
                  2: "battlefield -Bomat Courier; hand -Grizzly Bears x7, Mountain; graveyard +Bomat Courier, Grizzly Bears x7, Mountain; tapped Mountain"}, bf=["Bomat Courier", R], hand=[BEARS] * 7),
    "hand-sacself": mix("Lion's Eye Diamond", {1: "battlefield -Lion's Eye Diamond; hand -Grizzly Bears x7; graveyard +Grizzly Bears x7, Lion's Eye Diamond",
                  2: "battlefield -Lion's Eye Diamond; hand -Forest, Grizzly Bears x7; graveyard +Forest, Grizzly Bears x7, Lion's Eye Diamond"}, bf=["Lion's Eye Diamond"], hand=[BEARS] * 7),
    "hand-sacself-tap": mix("Diamond Lion", {1: "battlefield -Diamond Lion; hand -Grizzly Bears x7; graveyard +Diamond Lion, Grizzly Bears x7",
                  2: "battlefield -Diamond Lion; hand -Forest, Grizzly Bears x7; graveyard +Diamond Lion, Forest, Grizzly Bears x7"}, bf=["Diamond Lion"], hand=[BEARS] * 7),
    "mana-sacall-hand": mix("Kaervek's Spite", {1: "battlefield -Grizzly Bears, Swamp x3; hand -Kaervek's Spite, Swamp x6; graveyard +Grizzly Bears, Swamp x9",
                  2: "battlefield -Grizzly Bears, Swamp x3; hand -Kaervek's Spite, Swamp x7; graveyard +Grizzly Bears, Swamp x10"}, bf=[B, B, B, BEARS], hand=["Kaervek's Spite"], zone="hand"),
    "counters-return": mix("Magosi, the Waterveil", "battlefield -Magosi, the Waterveil; hand +Magosi, the Waterveil", bf=["Magosi, the Waterveil"],
                           counters=["Magosi, the Waterveil:EON:1"], has="Return"),
    "counters-exileself": mix("Hourglass of the Lost", "battlefield -Hourglass of the Lost; exile +Hourglass of the Lost", bf=["Hourglass of the Lost"], gy=[BEARS],
                              counters=["Hourglass of the Lost:TIME:2"], has="Remove", answers={"Choose X": "X = 2"}),
    "mana-counters-exileself": mix("Trenzalore Clocktower", "battlefield -Trenzalore Clocktower; exile +Trenzalore Clocktower; tapped Island x2", bf=["Trenzalore Clocktower", "The Tenth Doctor", U, U],
                                   counters=["Trenzalore Clocktower:TIME:12"], has="Remove"),
    "mana-energy-sacself": mix("HELIOS One", "player counters [{\"name\": \"ENERGY\", \"count\": 3}] -> [{\"name\": \"ENERGY\", \"count\": 1}]; battlefield -HELIOS One; graveyard +HELIOS One; tapped Plains x3", bf=["HELIOS One", W, W, W, BEARS], counters=["me:ENERGY:3"],
                               has="Sacrifice", answers={"Choose X": "X = 2"}),
    # Every card it could discard is the same one, as the discard is at random.
    "buyback-life-random": mix("Flowstone Flood", "life -3; hand -Flowstone Flood, Grizzly Bears; graveyard +Grizzly Bears; "
                               "tapped Mountain x4", bf=[R] * 5, hand=["Flowstone Flood", *[BEARS] * 6], top=[BEARS] * 2,
                               zone="hand", answers={"optional costs": "Buyback"}),
    "mana-life": mix("Deep Analysis", "life -3; graveyard -Deep Analysis; tapped Island x2", bf=[U, U], gy=["Deep Analysis"], zone="graveyard"),
    # --- one choice, and it pays the rest ---
    "life-sac": mix("Yawgmoth, Thran Physician", "life -1; battlefield -Grizzly Bears; graveyard +Grizzly Bears", bf=["Yawgmoth, Thran Physician", BEARS, OGRE], has="Pay 1 life",
                    asks=["Pay 1 life and sacrifice which creature?"]),
    "razaketh": mix("Razaketh, the Foulblooded", "life -2; battlefield -Grizzly Bears; graveyard +Grizzly Bears", bf=["Razaketh, the Foulblooded", BEARS, OGRE]),
    "discard-sacself": mix("Insolent Neonate", "battlefield -Insolent Neonate; hand -Forest; graveyard +Forest, Insolent Neonate", bf=["Insolent Neonate"]),
    "mana-sac-sacself": mix("Magus of the Order", "battlefield -Llanowar Elves, Magus of the Order; graveyard +Llanowar Elves, Magus of the Order", bf=["Magus of the Order", "Llanowar Elves", BEARS, G]),
    "sac-x-sacself": mix("Sword of the Ages", "battlefield -Gray Ogre, Grizzly Bears, Sword of the Ages; graveyard +Gray Ogre, Grizzly Bears, Sword of the Ages", bf=["Sword of the Ages", BEARS, OGRE, LIONS], answers={"Choose X": "X = 2"}),
    "sac-named-sacself": mix("Kyscu Drake", "battlefield -Kyscu Drake, Spitting Drake; graveyard +Kyscu Drake, Spitting Drake", bf=["Kyscu Drake", "Spitting Drake", "Spitting Drake"], has="Sacrifice"),
    "mana-reveal-sacself": mix("Martyr of Spores", "battlefield -Martyr of Spores; graveyard +Martyr of Spores; tapped Forest", bf=["Martyr of Spores", G, G], hand=[BEARS, "Llanowar Elves", "Llanowar Elves"], answers={"Choose X": "X = 2"}),
    "alt-life-exilehand": mix("Contagion", "life -1; hand -Bone Splinters, Contagion; exile +Bone Splinters", bf=[BEARS, OGRE], hand=["Contagion", "Bone Splinters", "Dark Ritual"], zone="hand", has="Pay 1 life"),
    "force-of-will": mix("Force of Will", "life -1; hand -Counterspell, Force of Will; exile +Counterspell", bf=[U], hand=["Opt", "Force of Will", "Counterspell", "Divination"],
                         zone="hand", pre=["Opt"], has="Pay 1 life"),
    "mana-discard-sacself": mix("Blood Token", "battlefield -Blood Token; hand -Mountain; graveyard +Mountain; tapped Mountain", bf=[R, R], hand=["Voldaren Epicure"], pre=["Voldaren Epicure"]),
    "counters-discard": mix("Axiom Engraver", "hand -Forest; graveyard +Forest; tapped Axiom Engraver; Axiom Engraver [{\"name\": \"OIL\", \"count\": 2}] -> [{\"name\": \"OIL\", \"count\": 1}]", bf=["Axiom Engraver"], counters=["Axiom Engraver:OIL:2"]),
    "mana-discard-life": mix("Heirloom Mirror", "life -1; hand -Swamp; graveyard +Swamp; tapped Heirloom Mirror, Swamp", bf=["Heirloom Mirror", B]),
    "discard-life-cast": mix("Demonic Embrace", "life -3; hand -Swamp; graveyard -Demonic Embrace; graveyard +Swamp; tapped Swamp x3", bf=[B, B, B, BEARS], gy=["Demonic Embrace"], zone="graveyard"),
    "energy-sac-return": mix("Chthonian Nightmare", "player counters [{\"name\": \"ENERGY\", \"count\": 4}] -> [{\"name\": \"ENERGY\", \"count\": 3}]; battlefield -Chthonian Nightmare, Grizzly Bears; hand +Chthonian Nightmare; graveyard +Grizzly Bears", bf=["Chthonian Nightmare", BEARS, OGRE], gy=[LIONS],
                             counters=["me:ENERGY:4"], answers={"Choose X": "X = 1"}),
    "sac-return": mix("Recurring Nightmare", "battlefield -Grizzly Bears, Recurring Nightmare; hand +Recurring Nightmare; graveyard +Grizzly Bears", bf=["Recurring Nightmare", BEARS, OGRE], gy=[LIONS]),
    "blight-return": mix("Blighted Nightmare", "battlefield -Blighted Nightmare; hand +Blighted Nightmare; Grizzly Bears null -> [{\"name\": \"M1M1\", \"count\": 1}]", bf=["Blighted Nightmare", BEARS, OGRE], gy=[LIONS], answers={"Choose X": "X = 1"}),
    "blight-life": mix("Champion of the Weird", {1: "life -1; Champion of the Weird null -> [{\"name\": \"M1M1\", \"count\": 2}]",
                  2: "life -1; Champion of the Weird [{\"name\": \"M1M1\", \"count\": 2}] -> [{\"name\": \"M1M1\", \"count\": 4}]"}, bf=["Champion of the Weird", OGRE]),
    "mana-blight-sacself": mix("Spiral into Solitude", "battlefield -Spiral into Solitude; graveyard +Spiral into Solitude; tapped Plains x2; Grizzly Bears null -> [{\"name\": \"M1M1\", \"count\": 1}]", bf=[W] * 4 + [BEARS, OGRE], hand=["Spiral into Solitude"],
                               pre=["Spiral into Solitude"]),
    "mana-exilegy-sacself": mix("Coin of Fate", "battlefield -Coin of Fate; graveyard -Grizzly Bears, Savannah Lions; graveyard +Coin of Fate; exile +Grizzly Bears, Savannah Lions; tapped Plains x4", bf=["Coin of Fate"] + [W] * 4, gy=[BEARS, LIONS, OGRE]),
    "exilegy-exileself": mix("Zombie Assassin", "battlefield -Zombie Assassin; graveyard -Grizzly Bears, Savannah Lions; exile +Grizzly Bears, Savannah Lions, Zombie Assassin", bf=["Zombie Assassin", BEARS], gy=[BEARS, LIONS, OGRE]),
    "exilegy-itself": mix("Say Its Name", "graveyard -Say Its Name x3; exile +Say Its Name x3", gy=["Say Its Name"] * 4, zone="graveyard"),
    "mana-counters-tap": mix("Coral Reef", "tapped Island, Merfolk of the Pearl Trident; Coral Reef [{\"name\": \"POLYP\", \"count\": 4}] -> [{\"name\": \"POLYP\", \"count\": 3}]", bf=["Coral Reef", U, MERFOLK, "Wind Drake"],
                             counters=["Coral Reef:POLYP:4"], has="polyp counter from"),
    "mana-tap-sacself": mix("Grove of the Guardian", "battlefield -Grove of the Guardian; graveyard +Grove of the Guardian; tapped Forest, Gray Ogre, Grizzly Bears, Plains x4", bf=["Grove of the Guardian", G, W, W, W, W, BEARS, OGRE, LIONS],
                            has="Sacrifice"),
    "life-tap-x": mix("Hazel of the Rootbloom", "life -2; tapped Hazel of the Rootbloom, Soldier Token x2", bf=["Hazel of the Rootbloom", W, W, W, W],
                      hand=["Raise the Alarm", "Raise the Alarm"], pre=["Raise the Alarm", "Raise the Alarm"], answers={"Choose X": "X = 2"}),
    "reveal-tap": mix("Sky Hussar", "tapped Merfolk of the Pearl Trident, Savannah Lions", bf=[MERFOLK, LIONS, "Wind Drake"], hand=["Sky Hussar"], zone="hand", phase="UPKEEP",
                      has="Forecast"),
    "mana-life-sac": mix("Strands of Night", "life -2; battlefield -Swamp; graveyard +Swamp; tapped Swamp", bf=["Strands of Night"] + [B] * 4, gy=[BEARS]),
    "mana-life-sac-tap": mix("Susur Secundi, Void Altar", "life -2; battlefield -Grizzly Bears; graveyard +Grizzly Bears; tapped Susur Secundi, Void Altar, Swamp x2", bf=["Susur Secundi, Void Altar", B, B, BEARS, OGRE],
                             counters=["Susur Secundi, Void Altar:CHARGE:12"], has="Sacrifice"),
    "mana-exile-exileself": mix("Mechtitan Core", "battlefield -Mechtitan Core, Ornithopter x4; exile +Mechtitan Core, Ornithopter x4; tapped Plains x5", bf=["Mechtitan Core"] + [W] * 5 + ["Ornithopter"] * 5, has="Exile"),
    "anycounters-sacself": mix("The Filigree Sylex", "battlefield -The Filigree Sylex; graveyard +The Filigree Sylex; Axiom Engraver [{\"name\": \"OIL\", \"count\": 6}] -> [{\"name\": \"OIL\", \"count\": 2}]", bf=["The Filigree Sylex", "Axiom Engraver"],
                               counters=["The Filigree Sylex:OIL:6", "Axiom Engraver:OIL:6"], has="10"),
    "mana-exilegy-brink": mix("Back from the Brink", "graveyard -Grizzly Bears; exile +Grizzly Bears; tapped Forest x2", bf=["Back from the Brink", G, G, W], gy=[BEARS, LIONS]),
    "everything": mix("Sinister Concoction", "life -1; battlefield -Sinister Concoction; hand -Swamp; graveyard +Sinister Concoction, Swamp x2; library -1; tapped Swamp", bf=["Sinister Concoction", B, BEARS]),
    # --- two choices or more: one question each, the last pays ---
    "sac-three-colours": mix("Angel's Herald", "battlefield -Angel's Herald, Grizzly Bears, Merfolk of the Pearl Trident; graveyard +Angel's Herald, Grizzly Bears, Merfolk of the Pearl Trident; tapped Plains x3", bf=["Angel's Herald", W, W, W, BEARS, LIONS, MERFOLK, "Watchwolf"]),
    "sac-sac-sacself": mix("Urborg Panther", "battlefield -Breathstealer, Feral Shadow, Urborg Panther; graveyard +Breathstealer, Feral Shadow, Urborg Panther", bf=["Urborg Panther"] + ["Feral Shadow"] * 2 + ["Breathstealer"] * 2,
                           has="Feral"),
    "sac-sac": mix("Viscerid Drone", "battlefield -Swamp, Viscerid Drone; graveyard +Swamp, Viscerid Drone", bf=["Viscerid Drone", B, B, BEARS, OGRE], has="Swamp"),
    "sac-sac-graveyard": mix("Jarad, Golgari Lich Lord", "battlefield -Forest, Overgrown Tomb; graveyard +Forest, Overgrown Tomb", bf=["Overgrown Tomb", B, G], gy=["Jarad, Golgari Lich Lord"],
                             zone="graveyard"),
    "discard-life-sac": mix("Bloodsoaked Altar", "life -2; battlefield -Grizzly Bears; hand -Forest; graveyard +Forest, Grizzly Bears; tapped Bloodsoaked Altar", bf=["Bloodsoaked Altar", BEARS, OGRE]),
    "mana-discard-sac": mix("Dreamscape Artist", "battlefield -Island; hand -Island; graveyard +Island x2; tapped Dreamscape Artist, Island x2", bf=["Dreamscape Artist", U, U, U, W]),
    "mana-discard-sac-cast": mix("Ruthless Disposal", "battlefield -Grizzly Bears; hand -Ruthless Disposal, Swamp; graveyard +Grizzly Bears, Swamp; tapped Swamp x5", bf=[B] * 5 + [BEARS, OGRE, LIONS] * 2, hand=["Ruthless Disposal"], zone="hand"),
    "alt-discard-discard": mix("Foil", "hand -Foil, Island x2; graveyard +Island x2", bf=[U], hand=["Opt", "Foil", U, U, BEARS], zone="hand", pre=["Opt"], has="Discard"),
    "discard-sac-two": mix("Skoa, Embermage", "battlefield -Mountain x2; hand -Skoa, Embermage; graveyard +Mountain x2, Skoa, Embermage", bf=["Skoa, Embermage", R, R, R], hand=["Skoa, Embermage"] * 2),
    "mana-sac-exilegy": mix("Tawnos, Solemn Survivor", "battlefield -Clue Token x2; graveyard -Grizzly Bears; exile +Grizzly Bears; tapped Island, Plains x2, Swamp, Tawnos, Solemn Survivor", bf=["Tawnos, Solemn Survivor"] + [W, W, W, W, W, U, B],
                            hand=["Thraben Inspector"] * 3, gy=[BEARS, "Ornithopter"], pre=["Thraben Inspector"] * 3,
                            has="Sacrifice"),
    "exile-exile-exileself": mix("The Book of Vile Darkness", {1: "battlefield -Eye of Vecna, Hand of Vecna, The Book of Vile Darkness; exile +Eye of Vecna, Hand of Vecna, The Book of Vile Darkness",
                  2: "battlefield -Eye of Vecna, Hand of Vecna, The Book of Vile Darkness; battlefield +Vecna; exile +Eye of Vecna, Hand of Vecna, The Book of Vile Darkness"}, bf=["The Book of Vile Darkness"]
                                 + ["Eye of Vecna"] * 1 + ["Hand of Vecna"] * 1),
    "type-behold": mix("Celestial Reunion", "hand -Celestial Reunion; tapped Forest", bf=[G, G, G, BEARS, "Runeclaw Bear"], hand=["Celestial Reunion", BEARS], zone="hand",
                       answers={"creature type": "Bear"}),
    "escape-exile-exilegy": mix("Lunar Hatchling", "battlefield -Forest; graveyard -Grizzly Bears x5, Lunar Hatchling; exile +Forest, Grizzly Bears x5; tapped Forest x2, Island x3", bf=[G, G, G, U, U, U, U], gy=["Lunar Hatchling"] + [BEARS] * 6,
                                zone="graveyard"),
    "craft-four": mix("Throne of the Grim Captain", "battlefield -Daring Buccaneer, Merfolk of the Pearl Trident, Raging Regisaur, Throne of the Grim Captain; graveyard -Vampire Interloper; exile +Daring Buccaneer, Merfolk of the Pearl Trident, Raging Regisaur, Throne of the Grim Captain, Vampire Interloper; tapped Plains x4", bf=["Throne of the Grim Captain", W, W, W, W,
                                                              "Raging Regisaur", MERFOLK, "Daring Buccaneer"],
                      gy=["Vampire Interloper", "Vampire Interloper"], has="Craft"),
    # --- mana and one choice: the choice first, then the mana ---
    "mana-escape": mix("Chainweb Aracnir", "graveyard -Chainweb Aracnir, Grizzly Bears x4; exile +Grizzly Bears x4; tapped Forest x5", bf=[G] * 5, gy=["Chainweb Aracnir"] + [BEARS] * 5, zone="graveyard"),
    "mana-craft": mix("Clay-Fired Bricks", {1: "battlefield -Clay-Fired Bricks, Ornithopter; exile +Clay-Fired Bricks, Ornithopter; tapped Plains x7",
                  2: "battlefield -Clay-Fired Bricks, Ornithopter; battlefield +Cosmium Kiln; exile +Ornithopter; tapped Plains x7"}, bf=["Clay-Fired Bricks"] + [W] * 7 + ["Ornithopter"], gy=["Ornithopter"], has="Craft"),
    "mana-sac": mix("Village Rites", "battlefield -Grizzly Bears; hand -Village Rites; graveyard +Grizzly Bears; tapped Swamp", bf=[B, BEARS, OGRE], hand=["Village Rites"], zone="hand"),
    "mana-discard-x": mix("Conflagrate", "hand -Mountain x2; graveyard -Conflagrate; graveyard +Mountain x2; tapped Mountain x2", bf=[R, R], gy=["Conflagrate"], zone="graveyard", answers={"Choose X": "X = 2"}),
    "mana-sac-x": mix("Firecat Blitz", "battlefield -Mountain x2; graveyard -Firecat Blitz; graveyard +Mountain x2", bf=[R] * 4, gy=["Firecat Blitz"], zone="graveyard", answers={"Choose X": "X = 2"}),
    "mana-evidence": mix("Detective's Phoenix", "graveyard -Detective's Phoenix, Gray Ogre x2; exile +Gray Ogre x2; tapped Mountain", bf=[R, BEARS], gy=["Detective's Phoenix", OGRE, OGRE, OGRE], zone="graveyard"),
    "mana-behold": mix("Kindle the Inner Flame", "graveyard -Kindle the Inner Flame; tapped Mountain x2", bf=[R, R, "Air Elemental", "Fire Elemental", "Earth Elemental", "Air Elemental"],
                       gy=["Kindle the Inner Flame"], zone="graveyard"),
    "mana-anycounters-x": mix("Light Up the Night", "graveyard -Light Up the Night; tapped Mountain x4; Chandra, Acolyte of Flame [{\"name\": \"LOYALTY\", \"count\": 4}] -> [{\"name\": \"LOYALTY\", \"count\": 2}]", bf=[R] * 4 + ["Chandra, Acolyte of Flame"],
                              gy=["Light Up the Night"], counters=["Chandra, Acolyte of Flame:LOYALTY:4"], zone="graveyard", answers={"Choose X": "X = 2"}),
    # --- one choice changes another, and an answer that stops working ---
    "sac-sac-refused": mix("Jarad, Golgari Lich Lord", "battlefield -Overgrown Tomb, Swamp; graveyard +Overgrown Tomb, Swamp", bf=["Overgrown Tomb", B], gy=["Jarad, Golgari Lich Lord"],
                           zone="graveyard"),
    "mana-sac-used": mix("Village Rites", "battlefield -Blood Pet, Grizzly Bears; hand -Village Rites; graveyard +Blood Pet, Grizzly Bears", bf=["Blood Pet", BEARS], hand=["Village Rites"], zone="hand", cancels=False,
                         asks=["Village Rites: sacrifice a creature to pay its cost."]),
    "chosen-sacself": mix("A Killer Among Us", "battlefield -A Killer Among Us; graveyard +A Killer Among Us", bf=[G] * 5, hand=["A Killer Among Us"], pre=["A Killer Among Us"],
                          phase="COMBAT_DECLARE_ATTACKERS", attack=True, turns=5, has="Sacrifice"),
    "kicker-discard": mix("Dralnu's Pet", "hand -Dralnu's Pet, Grizzly Bears; graveyard +Grizzly Bears; tapped Island x3, Swamp x3", bf=[U] * 3 + [B] * 3, hand=["Dralnu's Pet", BEARS, OGRE], zone="hand",
                          answers={"optional costs": "Kicker"}),
}


# --- what a table is ------------------------------------------------------------------------

def table(state):
    return {k: v for k, v in state.items() if k not in VOLATILE}


def flat(value, path=""):
    if isinstance(value, dict):
        for k, v in value.items():
            yield from flat(v, f"{path}.{k}")
    elif isinstance(value, list) and value and isinstance(value[0], dict) and "id" in value[0]:
        for v in value:
            yield from flat(v, f"{path}[{v.get('name') or 'hidden'} {v['id']}]")
        yield path, [v["id"] for v in value]
    else:
        yield path, json.dumps(value, sort_keys=True)


def differs(before, after, ignore=()):
    a, b = dict(flat(before)), dict(flat(after))
    return [f"{k}: {a.get(k)} -> {b.get(k)}"[:200] for k in sorted(a.keys() | b.keys())
            if a.get(k) != b.get(k) and not any(k.endswith(i) for i in ignore)]


def me(state):
    return next(p for p in state["players"] if p["seat"] == state["seat"])


def counted(names):
    return ", ".join(n if c == 1 else f"{n} x{c}" for n, c in sorted(names.items()))


def paid(before, after):
    """What the payer's own table lost and won: "life -1; battlefield -Polluted Delta; ..."."""
    seat, out = before["seat"], []
    a, b = me(before), me(after)
    if a["life"] != b["life"]:
        out.append(f"life {b['life'] - a['life']:+d}")
    kinds = {k: v for k, v in (a.get("counters") or {}).items()} if isinstance(a.get("counters"), dict) else a.get("counters")
    if kinds != (b.get("counters") if b.get("counters") is not None else kinds) or (a.get("counters") and not b.get("counters")):
        out.append(f"player counters {json.dumps(a.get('counters'))} -> {json.dumps(b.get('counters'))}")
    for zone in ("battlefield", "hand", "graveyard", "exile"):
        old = Counter(c.get("name") for c in before[zone] if c["owner"] == seat)
        new = Counter(c.get("name") for c in after[zone] if c["owner"] == seat)
        for sign, gone in (("-", old - new), ("+", new - old)):
            if gone:
                out.append(f"{zone} {sign}{counted(gone)}")
    if a["libraryCount"] != b["libraryCount"]:
        out.append(f"library {b['libraryCount'] - a['libraryCount']:+d}")
    old = {c["id"]: c for c in before["battlefield"]}
    new = {c["id"]: c for c in after["battlefield"]}
    for word, was, now in (("tapped", False, True), ("untapped", True, False)):
        turned = Counter(c["name"] for i, c in new.items() if i in old and old[i]["tapped"] is was and c["tapped"] is now)
        if turned:
            out.append(f"{word} {counted(turned)}")
    for i, c in new.items():
        if i in old and c.get("counters") != old[i].get("counters"):
            out.append(f"{c['name']} {json.dumps(old[i].get('counters'))} -> {json.dumps(c.get('counters'))}")
    return "; ".join(out)


# --- one seat's attempts --------------------------------------------------------------------

class Payer:
    """Starts the same cost again and again, backing out one question later each time."""

    def __init__(self, seat, what):
        self.seat, self.what = seat, what
        self.pre = list(what["pre"])
        self.cancel_at, self.asked, self.base = 0 if what["cancels"] else 99, None, None
        self.on_stack = None
        self.cancelled, self.done, self.picked = None, False, set()
        self.problems, self.steps, self.questions, self.pays = [], [], [], None
        self.news, self.heard = [], set()

    def listen(self, g):
        """Every snapshot: what was said to either player since the attempt began."""
        for n in (1, 2):
            state = g.state.get(n) or {}
            for entry in (state.get("playLog") or []) + (state.get("notices") or []):
                key = json.dumps([n, entry], sort_keys=True)
                if key not in self.heard:
                    self.heard.add(key)
                    self.news.append(key[:300])
        # Paid: the table while it waits on the stack, before it does anything.
        if self.asked is not None and not self.done and self.cancelled is None \
                and all(len((g.state.get(n) or {}).get("stack") or []) == len(self.base[n]["stack"]) + 1 for n in (1, 2)) \
                and g.state[self.seat]["stack"][0].get("seat", self.seat) == self.seat:
            self.on_stack = {n: table(g.state[n]) for n in (1, 2)}

    def moved(self, before, after):
        """What the other player sees differ, less lands tapped in the open and
        the spell itself, announced (CR 601.2a) from where it was."""
        def rest(state):
            out = {}
            for k, v in state.items():
                if k == "players":
                    v = [{a: b for a, b in p.items() if a not in ("handCount", "graveyardCount", "manaPool", "thisTurn")}
                         for p in v]
                elif isinstance(v, list):
                    v = [c for c in v if not (isinstance(c, dict) and c.get("id") == self.card)] \
                        if self.what["zone"] != "battlefield" else v
                out[k] = v
            return out
        return differs(rest(before), rest(after), ignore=(".tapped", ".enteredAt"))

    def ready(self, g, f):
        return f["authorisedSeat"] == self.seat and g.state[self.seat].get("activeSeat") == self.seat \
            and ("MAIN1" if self.pre else self.what["phase"]) in str(g.state[self.seat].get("phase"))

    def find(self, g, f):
        for o in f["options"]:
            label = o.get("label") or ""
            card = next((c for c in g.zone(self.seat, self.what["zone"], owner=self.seat)
                         if c["id"] == lab.card_of(o["actionId"])), None)
            if card and card.get("name") == self.what["card"] and "Play land" not in label \
                    and not label.startswith(("{T}: Add", "Add ")) \
                    and (self.what["has"] is None or self.what["has"] in json.dumps(o, ensure_ascii=False)):
                self.label = label
                return o["actionId"]
        return None

    def play(self, g, f):
        """At the main question: judge the attempt just over, then begin the next."""
        now = {n: table(g.state[n]) for n in (1, 2)}
        if self.asked is not None and not self.done:
            grown = len(g.state[self.seat]["stack"]) > len(self.base[self.seat]["stack"])
            if self.cancelled is not None and not grown:
                for n in (1, 2):
                    for line in differs(self.base[n], now[n]):
                        self.problems.append(f"seat {n}'s table after Cancel at {self.cancelled}: {line}")
                for line in self.news:
                    self.problems.append(f"told although cancelled at {self.cancelled}: {line}")
                self.steps.append(self.cancelled)
                self.cancel_at += 1
            else:
                self.over(now)
                return None
        if self.done or not self.ready(g, f):
            return None
        if self.pre:
            if g.state[self.seat]["stack"] and self.what["card"] not in ("Force of Will", "Foil"):
                return None
            found = g.option(f, name=self.pre[0], zone="hand", land=False)
            if found:
                self.pre.pop(0)
                return found
            return None
        if g.state[self.seat]["stack"] and self.what["card"] not in ("Force of Will", "Foil"):
            return None
        found = self.find(g, f)
        if found is None:
            if self.cancel_at:
                self.problems.append("not offered again after Cancel")
                self.done = True
            return None
        self.asked, self.cancelled, self.base, self.picked, self.news = [], None, now, set(), []
        self.on_stack = None
        self.card = lab.card_of(found)
        return found

    def over(self, now):
        self.pays = paid(self.base[self.seat], (self.on_stack or now)[self.seat])
        if not self.pays:
            self.problems.append(f"came to nothing though never cancelled: {self.asked}")
        self.questions = self.asked
        self.done = True

    def answer(self, g, f):
        """A question of the attempt: Cancel here, or the next answer towards paying."""
        if self.asked is None or self.done:
            return DEFAULT
        title = (f.get("about") or {}).get("title") or f.get("prompt") or ""
        if self.on_stack or f["kind"] in ("specifyManaCombo", "confirmAction") or title.startswith(AFTERWARDS):
            self.over({n: table(g.state[n]) for n in (1, 2)})
            return DEFAULT
        if f["kind"] == "applyManaToCost" and self.what["zone"] == "battlefield" \
                and "T}" in json.dumps(self.label) and any(o.get("objectId") == self.card for o in f["options"]):
            self.problems.append("may tap itself for mana towards its own {T}")
        at = len(self.asked)
        self.asked.append((f["kind"], title, (f.get("about") or {}).get("act"), (f.get("about") or {}).get("line")))
        other = 3 - self.seat
        for line in self.moved(self.base[other], table(g.state[other])) if self.what["cancels"] else ():
            self.problems.append(f"the other player's table moved while {title!r} was asked: {line}")
        if at == self.cancel_at and self.cancelled is None:
            back = next((o["actionId"] for o in f["options"] if o.get("label") == "Cancel"), CANCEL)
            if back == CANCEL and (f.get("mandatory") or f["kind"] == "chooseOptionalCosts"):
                self.cancel_at += 1  # no way back here: a pass answers it ("without the extra cost")
            else:
                self.cancelled = f"{at + 1} {title}"
                return back
        options = f["options"]
        for words, pick in self.what["answers"].items():
            if words in title:
                found = next((o["actionId"] for o in options if pick in (o.get("label") or "")), None)
                if found:
                    return found
        done = next((o["actionId"] for o in options if o["actionId"] in ("picks:done", "cost:done")), None)
        if done:
            return done
        fresh = [o for o in options if (f["kind"], o["actionId"]) not in self.picked] or options
        if not fresh:
            return DEFAULT
        self.picked.add((f["kind"], fresh[0]["actionId"]))
        return fresh[0]["actionId"]


def deck(deal, fill):
    counts = Counter(deal["battlefield"] + deal["hand"] + deal["graveyard"] + deal["top"])
    counts[fill] += max(1, 60 - sum(counts.values()))
    return list(counts.items())


def play(name, what):
    fill = next((c for c in what["bf"] if c in (W, U, B, R, G)), G)
    deal = {"hand": what["hand"], "battlefield": what["bf"], "graveyard": what["gy"], "counters": what["counters"],
            "top": what["top"]}
    g = Game(deck(deal, fill), deck(deal, fill), jar=JAR, res=RES, deal={1: deal, 2: deal},
             trace=os.path.join(TRACES, f"{STEM}-{name}.jsonl") if TRACES else None)
    g.press_done = False
    payers = {1: Payer(1, what), 2: Payer(2, what)}

    def policy(g, f):
        seat = f["authorisedSeat"]
        if f["kind"] == "chooseStartingPlayer":
            return next(o["actionId"] for o in f["options"]
                        if o["actionId"] == ("start:play" if seat == 1 else "start:draw"))
        if f["kind"] == "mulliganKeepHand":
            return "mulligan:keep"
        payer = payers[seat]
        if f["kind"] == PLAY:
            for one in payers.values():
                if one.asked is not None and not one.done and one is not payer:
                    one.play(g, f)
            return payer.play(g, f)
        if payer.asked is not None and not payer.done:
            return payer.answer(g, f)
        if what["attack"] and f["kind"] == "declareAttackers":
            return next((o["actionId"] for o in f["options"] if o.get("label") == "All attack"), DEFAULT)
        if f["kind"] == "applyManaToCost":
            return f["options"][-1]["actionId"] if f["options"] else DEFAULT
        return DEFAULT

    def until(g):
        for one in payers.values():
            one.listen(g)
        return payers[1].done and payers[2].done

    g.run(policy, until=until, max_turn=what["turns"])
    found = {s: {"cancelled": p.steps, "asked": p.questions, "pays": p.pays} for s, p in payers.items()}
    problems = [f"seat {s}: {line}" for s, p in payers.items() for line in dict.fromkeys(p.problems)]
    for s, p in payers.items():
        if p.pays is None:
            if not problems:
                return "inconclusive", f"seat {s} never paid {what['card']}: {p.steps or p.asked}", found
        elif p.pays != (want := what["pays"][s] if isinstance(what["pays"], dict) else what["pays"]):
            problems.append(f"seat {s} paid {p.pays!r}, not {want!r}")
        if p.pays is not None and not p.steps and what["cancels"]:
            problems.append(f"seat {s} was never able to cancel")
        for words in what["asks"] or []:
            if not any(words == q[1] for q in p.questions):
                problems.append(f"seat {s} was never asked {words!r}")
    if problems:
        return "wrong", "; ".join(problems)[:1500], found
    return "ok", f"cancelled at each of {len(payers[1].steps)} questions, then paid: {what['pays']}", found


# --- costs paid while something resolves ------------------------------------------------------

def effect(card, pays, declined, bf=(), hand=(), gy=(), counters=(), top=(), cast=None, respond=None, at="theirs",
           answers=None):
    """[cast]: what each player plays on their own turn; [respond]: the
    permanent the other answers it with; [at]: whose card it targets.
    [pays] and [declined]: the payer's own table from the first question to the
    next time anybody may act, paid and backed out of."""
    return dict(card=card, pays=pays, declined=declined, bf=list(bf), hand=list(hand), gy=list(gy),
                counters=list(counters), top=list(top), cast=cast, respond=respond, at=at, answers=answers or {})


EFFECTS = {
    "effect-mana-life": effect("Ripples of Undeath", "life -3; tapped Swamp",
                 "", bf=["Ripples of Undeath", B, B]),
    "effect-mana-sacself": effect("Preferred Selection", "battlefield -Preferred Selection; graveyard +Preferred Selection; tapped Forest x4",
                 "", bf=["Preferred Selection", G, G, G, G]),
    "effect-upkeep-mana-life": effect("Infernal Darkness", "life -1; tapped Swamp",
                 "battlefield -Infernal Darkness; graveyard +Infernal Darkness", bf=["Infernal Darkness", B, B, B]),
    "effect-tap-sac": effect("A Golden Opportunity", "battlefield -A Golden Opportunity, Ornithopter; battlefield +Golden Egg; graveyard +A Golden Opportunity, Ornithopter; tapped Storm Crow",
                 "battlefield -A Golden Opportunity; graveyard +A Golden Opportunity", bf=["A Golden Opportunity", "Storm Crow", "Ornithopter"],
                             counters=["A Golden Opportunity:LORE:2"]),
    "effect-sac-life-draw": effect("Tresserhorn's Lord, Returned", "life -3; battlefield -Gray Ogre, Grizzly Bears x2, Tresserhorn's Lord, Returned; graveyard +Gray Ogre, Grizzly Bears x2, Tresserhorn's Lord, Returned",
                 "", bf=[U, B, B, R, B, B, BEARS, BEARS, OGRE, LIONS],
                                   hand=["Tresserhorn's Lord, Returned"], cast="Tresserhorn's Lord, Returned"),
    "effect-exilegy-exilestack": effect("Dragon's Approach", "graveyard -Dragon's Approach x4; exile +Dragon's Approach x5",
                 "graveyard +Dragon's Approach", bf=[R, R, R], hand=["Dragon's Approach"],
                                        gy=["Dragon's Approach"] * 5, cast="Dragon's Approach", top=["Shivan Dragon"]),
    "effect-life-exilegy": effect("Kinzu of the Bleak Coven", "life -2; battlefield +Grizzly Bears; graveyard -Grizzly Bears; exile +Grizzly Bears",
                 "", bf=["Kinzu of the Bleak Coven", "Viscera Seer", BEARS],
                                  cast="Viscera Seer", answers={"sacrifice": BEARS}),
    "effect-exile-evidence": effect("Lamplight Phoenix", "battlefield +Lamplight Phoenix; graveyard -Gray Ogre x2, Lamplight Phoenix; exile +Gray Ogre x2",
                 "", bf=["Lamplight Phoenix", "Viscera Seer"], gy=[OGRE, OGRE],
                                    cast="Viscera Seer", answers={"sacrifice": "Lamplight Phoenix"}),
    "ward-mana-life": effect("Captain Howler, Sea Scourge", {1: "life -2; tapped Mountain x2", 2: "life -2; graveyard +Shock; tapped Mountain x2"},
                 "graveyard +Shock", bf=["Captain Howler, Sea Scourge", R, R, R],
                             hand=["Shock"], cast="Shock"),
    "unless-mana-life": effect("Mundungu", "life -1; tapped Forest",
                 "graveyard +Grizzly Bears", bf=["Mundungu", G, G, G], hand=[BEARS], cast=BEARS, respond="Mundungu"),
}


def resolving(name, what):
    """One game for each question backed out of, then one that pays."""
    deal = {"hand": what["hand"], "battlefield": what["bf"], "graveyard": what["gy"], "counters": what["counters"],
            "top": what["top"]}
    fill = next(c for c in what["bf"] if c in (W, U, B, R, G)) if any(c in (W, U, B, R, G) for c in what["bf"]) else G
    problems, found = [], {1: [], 2: []}

    def one_game(cancel_at):
        g = Game(deck(deal, fill), deck(deal, fill), jar=JAR, res=RES, deal={1: deal, 2: deal},
                 trace=os.path.join(TRACES, f"{STEM}-{name}-{cancel_at + 1}.jsonl") if TRACES else None)
        g.press_done = False
        runs = {s: {"asked": [], "base": None, "cancelled": None, "after": None, "picked": set()} for s in (1, 2)}
        cast = set()

        def settle(g):
            for run in runs.values():
                if run["base"] is not None and run["after"] is None:
                    run["after"] = {n: table(g.state[n]) for n in (1, 2)}

        def policy(g, f):
            seat, kind = f["authorisedSeat"], f["kind"]
            stack = g.state[seat].get("stack") or []
            if kind == "chooseStartingPlayer":
                return next(o["actionId"] for o in f["options"]
                            if o["actionId"] == ("start:play" if seat == 1 else "start:draw"))
            if kind == "mulliganKeepHand":
                return "mulligan:keep"
            if kind == PLAY:
                settle(g)
                active = g.state[seat].get("activeSeat")
                if what["respond"] and seat != active and stack and stack[0].get("name") == what["cast"]:
                    return g.option(f, name=what["respond"], zone="battlefield")
                if what["cast"] and seat == active and not stack and "MAIN1" in str(g.state[seat].get("phase")) \
                        and seat not in cast:
                    for zone in ("hand", "battlefield"):
                        got = g.option(f, name=what["cast"], zone=zone, land=False)
                        if got:
                            cast.add(seat)
                            return got
                return None
            run = runs[seat]
            title = (f.get("about") or {}).get("title") or f.get("prompt") or ""
            costs = kind.startswith("Cost") or kind in ("confirmPayment", "applyManaToCost")
            options = f["options"]
            if costs and stack and stack[0].get("name") == what["card"] and run["after"] is None:
                if run["base"] is None:
                    run["base"] = {n: table(g.state[n]) for n in (1, 2)}
                other = 3 - seat
                for line in differs(run["base"][other], table(g.state[other]), ignore=(".tapped",)):
                    problems.append(f"seat {seat}: the other player's table moved while {title!r} was asked: {line}")
                run["asked"].append((kind, title, (f.get("about") or {}).get("act"), (f.get("about") or {}).get("line")))
                if len(run["asked"]) == cancel_at + 1:
                    run["cancelled"] = f"{cancel_at + 1} {title}"
                    return next((o["actionId"] for o in options if o["actionId"] == "confirm:no"), CANCEL)
            else:
                settle(g)
            if kind == "chooseTargetsFor":
                whose = seat if what["at"] == "mine" else 3 - seat
                found_one = next((o["actionId"] for o in options for c in g.zone(seat, "battlefield", owner=whose)
                                  if c["id"] == lab.card_of(o["actionId"]) and c["name"] == what["card"]), None)
                return found_one or next((o["actionId"] for o in options if o.get("label") != "Cancel"), DEFAULT)
            for words, pick in what["answers"].items():
                if words.lower() in title.lower():
                    got = next((o["actionId"] for o in options if pick in (o.get("label") or "")), None)
                    if got:
                        return got
            done = next((o["actionId"] for o in options if o["actionId"] in ("picks:done", "cost:done")), None)
            if done:
                return done
            yes = next((o["actionId"] for o in options if o["actionId"] == "confirm:yes"), None)
            if yes:
                return yes
            fresh = [o for o in options if (kind, o["actionId"]) not in run["picked"]]
            if costs and fresh:
                run["picked"].add((kind, fresh[0]["actionId"]))
                return fresh[0]["actionId"]
            return DEFAULT

        g.run(policy, until=lambda g: all(r["after"] for r in runs.values()), max_turn=3)
        return runs

    for cancel_at in range(12):
        runs = one_game(cancel_at)
        paying = 0
        for seat, run in runs.items():
            if run["after"] is None:
                problems.append(f"seat {seat} was never asked to pay for {what['card']} (game {cancel_at + 1})")
                continue
            changed = paid(run["base"][seat], run["after"][seat])
            found[seat].append({"cancelled": run["cancelled"], "changed": changed, "asked": run["asked"]})
            want = what["pays"] if run["cancelled"] is None else what["declined"]
            want = want[seat] if isinstance(want, dict) else want
            if changed != want:
                problems.append(f"seat {seat}, {'cancelled at ' + run['cancelled'] if run['cancelled'] else 'paid'}: "
                                f"{changed!r}, not {want!r}")
            paying += run["cancelled"] is None
        if paying == 2 or any(r["after"] is None for r in runs.values()):
            break
    if problems:
        return "wrong", "; ".join(dict.fromkeys(problems))[:1500], found
    return "ok", f"cancelled at each of {len(found[1]) - 1} questions, then paid: {what['pays']}", found


SCENARIOS = {name: (lambda n=name, w=what: resolving(n, w)) for name, what in EFFECTS.items()}
SCENARIOS |= {name: (lambda n=name, w=what: play(n, w)) for name, what in MIXES.items()}

if __name__ == "__main__":
    part = os.environ.get("ONE_MOVE_PART")  # "2/4": CI's Lab machines share them (check-one-move-2.py)
    if part and not ONLY:
        at, of = map(int, part.split("/"))
        SCENARIOS = dict(list(SCENARIOS.items())[at - 1::of])
    play_scenarios(SCENARIOS, ONLY, tries=1, show=40000, evidence=bool(os.environ.get("LAB_EVIDENCE")))
