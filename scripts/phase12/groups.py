"""Phase 12 discovery (read-only): the coverage register, first real version.

Reads <out-dir>/population.jsonl (made by population.py) and maps every rules
line of every card script to BEHAVIOUR GROUPS: groups defined by what the game
screen has to do (a question, a mark, a report, an arrow), not by keyword.
A script is `accounted` when every line was placed, `unknown` when at least one
line could not be placed (the raw key is listed), `unsupported` when Arena
refuses the card today, `excluded` when the card cannot be in an Open Format
two-player deck. Nothing here says a card PLAYS correctly: `machineChecked`
and `seenOnScreen` are false for every record (Decision 8).

Reads Forge only (ApiType and the effect classes, to list the questions each
effect kind can ask; the edition files, to flag scripts with no printing).

Usage: python -I -X utf8 groups.py <forge-src> <out-dir> [<summary-dir>]
Writes <out-dir>/coverage-register.jsonl, unknown-lines.jsonl, and
behaviour-groups.json + coverage-summary.json (also to <summary-dir> if given).
"""
import collections, json, os, re, sys

# ---------------------------------------------------------------- the groups
# code: (name, question or window, marks / state on the board, report, arrow)
# "question" names are the kinds Arena's worker asks (Forge's controller method names).
G = {}


def g(code, name, ask="", marks="", report="", arrow=""):
    G[code] = {"name": name, "ask": ask, "marks": marks, "report": report, "arrow": arrow}


# card kinds (every script gets at least one of these)
g("BASE-LAND", "Play a land", "chooseSpellAbilityToPlay (click the card in hand)", "tapped", "", "")
g("BASE-CREATURE", "Creature on the board: cast, attack, block, deal and take combat damage",
  "declareAttackers, declareBlockers, assignCombatDamage", "power/toughness, damage, tapped, sick, attacking, blocking", "", "combat arrows")
g("BASE-PERMANENT", "Artifact or enchantment that is cast and stays on the board", "chooseSpellAbilityToPlay, payManaCost", "board row by type", "", "")
g("BASE-SPELL", "Instant or sorcery: cast, sits on the stack, resolves, goes to the graveyard", "chooseSpellAbilityToPlay, payManaCost", "stack entry, casting", "", "")
g("BASE-PLANESWALKER", "Planeswalker: loyalty counters, one loyalty ability a turn, can be attacked", "chooseSpellAbilityToPlay (loyalty ability list)", "counters (loyalty)", "", "combat arrow to the planeswalker")
g("BASE-BATTLE", "Battle: defense counters, a protector, can be attacked", "chooseSingleEntityForEffect (protector)", "counters (defense); protector not sent", "", "combat arrow to the battle")
g("BASE-AURA", "Aura: choose what it enchants as it is cast, shown attached", "chooseTargetsFor / selectTargets", "attachedTo, attachedToPlayer", "", "attachment link")
g("BASE-EQUIPMENT", "Equipment or Fortification: equip moves it onto a creature or land", "selectTargets (equip)", "attachedTo", "", "attachment link")
g("BASE-VEHICLE", "Vehicle or Mount: tap creatures to crew or saddle it", "chooseCardsForCost (tap creatures by power)", "tapped; crewed/saddled not sent", "", "")
g("BASE-SAGA", "Saga: lore counters and chapter abilities", "", "counters (lore)", "", "")
g("BASE-CLASS", "Class: level-up ability, level 2 and 3 text switches on", "chooseSpellAbilityToPlay (level up)", "class level not sent", "", "")
g("BASE-CASE", "Case: 'to solve' condition and a solved state", "", "solved not sent", "", "")
g("BASE-ROOM", "Room: two doors, unlock a door", "chooseSpellAbilityToPlay (unlock)", "rooms, locked", "", "")
g("BASE-DUNGEON", "Dungeon card: not in a deck, entered by venturing", "chooseModeForAbility (next room)", "dungeonsCompleted, command zone", "DUNGEON", "")
g("BASE-ATTRACTION", "Attraction: its own deck, opened and visited by die roll", "", "command/board row, lights by printing", "", "")
g("BASE-CONTRAPTION", "Contraption: its own deck, assembled onto sprockets and cranked", "chooseSprocket, chooseContraptionsToCrank", "sprocket", "", "")
g("BASE-SPACECRAFT", "Spacecraft or Planet: station it with creatures, abilities switch on at charge levels", "chooseCardsForCost", "counters (charge)", "", "")
g("BASE-TOKEN", "Token script: an object another card creates", "", "token, copyOf", "", "")
# faces
g("FACE-TRANSFORM", "Two-faced card that transforms (front and back on one card)", "", "face, faces", "", "")
g("FACE-MODAL", "Modal two-faced card: choose which face to cast or play", "chooseSpellAbilityToPlay (two faces offered)", "face, faces", "", "")
g("FACE-SPLIT", "Split card: choose a half (or both, with fuse)", "chooseSpellAbilityToPlay (halves offered)", "faces", "", "")
g("FACE-ADVENTURE", "Adventure card: cast the adventure, then the creature from exile", "chooseSpellAbilityToPlay", "exile pile use (on adventure)", "", "")
g("FACE-OMEN", "Omen card: cast the omen half, it is shuffled into the library", "chooseSpellAbilityToPlay", "faces", "", "")
g("FACE-FLIP", "Flip card (Kamigawa): turns upside down to its other half", "", "face", "", "")
g("FACE-MELD", "Meld pair: two cards become one oversized permanent", "", "merged", "", "")
g("FACE-SPECIALIZE", "Specialize (digital): becomes one of five colour versions", "chooseColor / chooseSingleCardState", "face", "", "")
g("FACE-PREPARE", "Prepare card: becomes prepared, then its spell half may be cast as a copy", "chooseSpellAbilityToPlay", "prepared", "", "")
g("FACE-VENGEANCE", "Vengeance card: second half cast only from the graveyard", "chooseSpellAbilityToPlay", "graveyard pile use", "", "")
g("FACE-VARIANT", "Printing changes what the card does (Forge functional variants)", "", "printing", "", "")
# targets
g("TGT-PERM-1", "Choose one target permanent on the board", "chooseTargetsFor / selectTargets (click the board)", "aiming, targets", "", "aiming arrow")
g("TGT-PERM-N", "Choose a fixed number (2+) of target permanents", "selectTargets, Done once enough", "aiming, targets", "", "aiming arrows")
g("TGT-UPTO", "Choose 'up to' N targets (zero allowed)", "selectTargets with Done at zero", "aiming, targets", "", "aiming arrows")
g("TGT-VARIABLE", "Choose a variable number of targets (X, or one for each ...)", "selectTargets, count set by the game", "aiming, targets", "", "aiming arrows")
g("TGT-PLAYER", "Choose a target player or opponent", "selectTargets (click a player)", "targets", "", "aiming arrow to a player")
g("TGT-ANY", "Choose a target that may be a permanent or a player ('any target')", "selectTargets (board and players)", "targets", "", "aiming arrow")
g("TGT-STACK", "Choose a target spell or ability on the stack", "selectTargets (click the stack)", "stack, targets", "", "aiming arrow to the stack")
g("TGT-ZONECARD", "Choose a target card in a graveyard or in exile", "selectTargets (pile window)", "graveyard, exile, targets", "", "aiming arrow to a pile")
g("TGT-DIVIDE", "Divide an amount among the targets as you choose", "divideAsYouChoose (split layout)", "targets with amount", "", "aiming arrows with amounts")
g("TGT-RELATION", "Targets with a rule between them (different controllers, one per player, no repeats)", "selectTargets", "targets", "", "aiming arrows")
# choices
g("CH-MODE-ONE", "Modal: choose one mode", "chooseModeForAbility", "stack entry text", "", "")
g("CH-MODE-MANY", "Modal: choose two or more, 'one or more', or 'up to' modes", "chooseModeForAbility (several)", "stack entry text", "", "")
g("CH-OPTIONAL", "'You may' on an effect: yes or no as it resolves", "confirmAction (binary)", "", "", "")
g("CH-OPT-TRIGGER", "Optional trigger: yes or no", "confirmTrigger", "", "", "")
g("CH-OPT-REPLACE", "Optional replacement: apply it or not", "confirmReplacementEffect", "", "", "")
g("CH-UNLESS-PAY", "'Unless you pay': pay a cost or the effect happens", "payCostToPreventEffect / confirmPayment", "", "", "")
g("CH-ANNOUNCE", "Announce a number (X, times, targets) before paying", "announceRequirements / chooseNumber", "stack entry X", "", "")
g("CH-CARD", "Choose a card or permanent that is not a target", "chooseSingleEntityForEffect / chooseCardsForEffect", "", "CHOICE", "")
g("CH-COLOR", "Choose a colour", "chooseColor / chooseColors", "chosen colour not sent", "CHOICE", "")
g("CH-TYPE", "Choose a card type or creature type", "chooseSomeType", "chosen type not sent", "CHOICE", "")
g("CH-NAME", "Name a card", "chooseCardName", "named card not sent", "CHOICE", "")
g("CH-NUMBER", "Choose a number", "chooseNumber", "", "CHOICE", "")
g("CH-PLAYER", "Choose a player (not a target)", "chooseSingleEntityForEffect", "", "CHOICE", "")
g("CH-GENERIC", "Choose one of several written options", "chooseSingleSpellForEffect / chooseModeForAbility", "", "CHOICE", "")
g("CH-SOURCE", "Choose a source of damage", "chooseSingleEntityForEffect", "preventNext, shields", "", "")
g("CH-DIRECTION", "Choose left or right", "chooseBinary", "", "CHOICE", "")
g("CH-EVENODD", "Choose odd or even", "chooseBinary", "", "CHOICE", "")
g("CH-VOTE", "Vote (each player chooses)", "vote", "", "CHOICE", "")
g("CH-PILES", "Separate cards into piles, a player chooses a pile", "chooseCardsForEffect, chooseCardsPile", "", "", "")
g("CH-CLASH", "Clash: both reveal the top card, each may put it on the bottom", "willPutCardOnTop", "", "REVEAL_TOP", "")
g("CH-COIN", "Flip a coin (may call heads or tails)", "chooseBinary / chooseFlipResult", "", "CHOICE", "")
g("CH-DICE", "Roll dice (results, rerolls, modifiers)", "chooseDiceToReroll, chooseRollToModify, chooseRollToIgnore, chooseRollToSwap", "", "CHOICE", "")
g("CH-BID", "Bid life", "chooseNumber, confirmBidAction", "", "", "")
g("CH-VILLAIN", "Villainous choice: an opponent picks one of two outcomes", "chooseModeForAbility (asked of the opponent)", "", "CHOICE", "")
g("CH-RANDOM", "Something chosen at random (no question; the result must be shown)", "", "", "CHOICE / DISCARD", "")
g("CH-OTHER-CHOOSER", "A player other than the controller makes the choice", "the same question, asked of the other seat", "", "", "")
g("CH-PROTECTION", "Choose what to gain protection from", "chooseProtectionType", "gained", "", "")
g("CH-KEYWORD", "Choose which keyword a creature gains", "chooseKeywordForPump", "gained", "", "")
# costs
g("COST-TAP", "Activated ability paid by tapping itself", "chooseSpellAbilityToPlay", "tapped", "", "")
g("COST-UNTAP", "Activated ability paid by untapping itself", "chooseSpellAbilityToPlay", "tapped", "", "")
g("COST-MANA", "Activated ability paid with mana", "payManaCost", "manaPool", "", "")
g("COST-X", "A cost with X in it: choose X, then pay", "announceRequirements, payManaCost", "stack entry X", "", "")
g("COST-SAC", "Sacrifice as a cost", "chooseCardsForCost / choosePermanentsToSacrifice", "", "", "")
g("COST-DISCARD", "Discard as a cost", "chooseCardsForCost", "", "", "")
g("COST-LIFE", "Pay life as a cost", "confirmPayment", "life", "", "")
g("COST-EXILE", "Exile cards as a cost (from the board, hand, graveyard, library or stack)", "chooseCardsForCost (pile window)", "exile, exiledBy", "", "")
g("COST-COUNTERS", "Remove or add counters as a cost", "chooseCounterType / chooseNumber", "counters", "", "")
g("COST-TAP-OTHERS", "Tap or untap other permanents as a cost", "chooseCardsForCost", "tapped", "", "")
g("COST-RETURN", "Return a permanent to hand as a cost", "chooseCardsForCost", "", "", "")
g("COST-REVEAL", "Reveal cards as a cost", "chooseCardsForCost", "reveal", "", "")
g("COST-ENERGY", "Pay energy as a cost", "confirmPayment", "player counters (energy)", "", "")
g("COST-LIBRARY", "Mill, draw or put cards into the library as a cost", "chooseCardsForCost", "", "", "")
g("COST-NAMED", "A named-mechanic cost: collect evidence, waterbend, blight, behold, exert, unattach, roll dice, choose a creature type", "chooseCardsForCost / chooseCardsForConvokeOrImprovise", "", "", "")
g("COST-FREE", "An ability with a cost of zero", "chooseSpellAbilityToPlay", "", "", "")
g("SPELL-EXTRA-COST", "Spell with a non-mana cost written into it (sacrifice, discard, life...): the cast button must name it", "chooseSpellAbilityToPlay, chooseCardsForCost", "", "", "")
g("ACT-ZONE", "Ability used from a zone other than the board (hand, graveyard, exile, command)", "chooseSpellAbilityToPlay from a pile", "playable, pile uses", "", "")
g("ACT-LIMIT", "Ability with a use limit or timing rule (once a turn, sorcery speed, your turn only)", "why-not text when not offered", "playable, why", "", "")
# cards moving: built on demand as ZM:<from>><to> and ZMALL:<from>><to>
# effects
g("EF-DRAW", "Draw cards", "", "handCount, libraryCount", "", "")
g("EF-DISCARD-CHOOSE", "Discard: the discarding player chooses", "chooseCardsToDiscardFrom", "handCount, graveyard", "DISCARD", "")
g("EF-DISCARD-LOOK", "Discard: another player looks at the hand and chooses", "chooseCardsToDiscardFrom (asked of the chooser), reveal", "otherHands", "LOOK_HAND, CHOOSE_DISCARD", "")
g("EF-DISCARD-RANDOM", "Discard at random", "", "graveyard", "DISCARD", "")
g("EF-DISCARD-ALL", "Discard a whole hand or a defined card", "", "graveyard", "DISCARD", "")
g("EF-DISCARD-UNLESS", "Discard unless a card of a type is discarded", "chooseCardsToDiscardUnlessType", "", "DISCARD", "")
g("EF-MILL", "Mill cards", "", "graveyard, libraryCount", "MILL", "")
g("EF-LOOK-TOP", "Look at or reveal top cards and choose where they go", "chooseCardsForEffect / chooseSingleCardForZoneChange, orderMoveToZoneList", "libraryTop, known", "DIG, REVEAL_TOP, EMPTY_LOOK", "")
g("EF-DIG-UNTIL", "Reveal cards from the top until one fits", "confirmAction", "", "DIG", "")
g("EF-SCRY", "Scry", "arrangeForScry", "libraryTop, known", "SCRY", "")
g("EF-SURVEIL", "Surveil", "arrangeForSurveil", "known", "SURVEIL", "")
g("EF-REORDER", "Put cards back in an order you choose", "orderMoveToZoneList", "known", "REORDER, PUT_BACK", "")
g("EF-REVEAL", "Reveal cards or a hand", "chooseCardsToRevealFromHand, reveal", "reveal, otherHands, seen", "LOOK_HAND", "")
g("EF-SHUFFLE", "Shuffle a library", "", "known cleared", "", "")
g("EF-SEARCH", "Search a hidden zone and choose cards", "chooseSingleCardForZoneChange / chooseCardsForZoneChange (zone layout)", "", "SEARCH", "")
g("EF-TOKEN", "Create tokens", "", "token, enteredAt", "", "")
g("EF-COPY-PERM", "Create a token copy of a permanent", "chooseSingleEntityForEffect", "token, copyOf", "", "")
g("EF-CLONE", "A permanent becomes a copy of another", "chooseSingleEntityForEffect", "copying, copyingId", "", "")
g("EF-COPY-SPELL", "Copy a spell or ability on the stack (may choose new targets)", "chooseNewTargetsFor, confirmAction", "stack entry copy", "", "aiming arrow")
g("EF-COUNTERSPELL", "Counter a spell or ability", "", "stack", "COUNTER, COUNTER_ABILITY", "")
g("EF-RETARGET", "Change the targets of a spell or ability", "chooseNewTargetsFor / chooseTargetsFor", "stack, targets", "RETARGET", "aiming arrow")
g("EF-PLAY", "Cast or play a card from an effect (often free, often from another zone)", "playSaFromPlayEffect, chooseSingleSpellForEffect, confirmAction", "stack, casting", "", "")
g("EF-EFFECT", "A lasting effect with no permanent behind it (lives in the command zone)", "", "command, commandWords", "", "")
g("EF-DELAYED", "Sets up a delayed trigger ('at the beginning of the next end step...')", "", "nothing shown until it triggers", "", "")
g("EF-REFLEXIVE", "'When you do' follow-up trigger", "selectTargets when it has a target", "stack", "", "")
g("EF-COUNTERS-PUT", "Put counters on a permanent or player", "chooseNumber when 'up to'", "counters", "", "")
g("EF-COUNTERS-ALL", "Put or remove counters on everything of a kind", "", "counters", "", "")
g("EF-COUNTERS-REMOVE", "Remove counters", "chooseCounterType, chooseNumber", "counters", "", "")
g("EF-COUNTERS-MOVE", "Move counters between permanents", "chooseCounterType, chooseNumber", "counters", "", "")
g("EF-COUNTERS-MULTIPLY", "Double or multiply counters", "", "counters", "", "")
g("EF-PROLIFERATE", "Proliferate: choose any number of permanents and players with counters", "chooseEntitiesForEffect", "counters", "", "")
g("EF-TIMETRAVEL", "Time travel: add or remove a time counter on each chosen card", "chooseEntitiesForEffect, chooseBinary", "counters", "", "")
g("CNT-P1P1", "+1/+1 counters", "", "counters, power/toughness", "", "")
g("CNT-M1M1", "-1/-1 counters", "", "counters, power/toughness", "", "")
g("CNT-PT-OTHER", "Other power/toughness counters (+1/+0, +2/+2, -0/-1...)", "", "counters, power/toughness", "", "")
g("CNT-KEYWORD", "Keyword counters (flying, lifelink...)", "", "counters, keywords", "", "")
g("CNT-STUN-SHIELD", "Counters with a rules meaning: stun, shield, finality", "", "counters", "", "")
g("CNT-PLAYER", "Counters on a player: energy, poison, experience, rad, ticket", "", "player counters", "", "")
g("CNT-NAMED", "Named counters that only the card's own text reads (charge, time, quest, lore, oil...)", "", "counters", "", "")
g("CNT-ANY", "Counter kind decided in play (any kind, a kind already there, each kind from a source)", "chooseCounterType", "counters", "", "")
g("EF-DAMAGE", "Deal damage to a chosen permanent or player", "", "damage, life", "", "")
g("EF-DAMAGE-ALL", "Deal damage to each of a kind", "", "damage, life", "", "")
g("EF-FIGHT", "Fight or bite", "", "damage", "", "")
g("EF-PREVENT", "Prevent damage (a shield, a fog)", "divideShield", "preventNext, shields", "", "")
g("EF-REGEN", "Regenerate", "", "shields", "", "")
g("EF-LIFE-GAIN", "Gain life", "", "life, lifeGained", "", "")
g("EF-LIFE-LOSE", "Lose life", "", "life", "", "")
g("EF-LIFE-SET", "Set or exchange life totals", "", "life", "", "")
g("EF-POISON", "Give poison or rad counters", "", "player counters", "", "")
g("EF-DESTROY", "Destroy a permanent", "", "leftBattlefield", "", "")
g("EF-DESTROY-ALL", "Destroy each of a kind", "", "leftBattlefield", "", "")
g("EF-SAC", "A player sacrifices permanents of their choice", "choosePermanentsToSacrifice", "", "", "")
g("EF-SAC-ALL", "Sacrifice each of a kind", "", "", "", "")
g("EF-TAP", "Tap or untap permanents", "", "tapped", "", "")
g("EF-TAP-CHOICE", "Choose to tap or untap", "chooseBinary", "tapped", "", "")
g("EF-PHASE-OUT", "Phase out / phase in", "", "phasedOut", "PHASE", "")
g("EF-PUMP", "Power and toughness change for a time", "", "power/toughness", "", "")
g("EF-PUMP-ALL", "Power/toughness or keywords for each of a kind, for a time", "", "power/toughness, gained", "", "")
g("EF-DEBUFF", "A permanent loses keywords for a time", "", "keywords, lostAbilities", "", "")
g("EF-ANIMATE", "A permanent becomes something else for a time (types, colours, base stats, new abilities)", "", "types, basePower/baseToughness, gained", "", "")
g("EF-TEXT", "Words on a card change (colour words, land types, text boxes swapped)", "chooseColor / chooseSomeType", "description", "", "")
g("EF-PERPETUAL", "Perpetual change (digital): follows the card between zones", "", "not marked", "", "")
g("EF-TRANSFORM", "Transform a two-faced permanent", "", "face", "", "")
g("EF-FLIP", "Flip a flip card", "", "face", "", "")
g("EF-FACE-UP", "Turn a face-down permanent face up", "", "faceDown", "", "")
g("EF-FACE-DOWN", "Put or turn a card face down (manifest, cloak, turn face down)", "", "faceDown", "", "")
g("EF-MELD", "Meld two cards", "", "merged", "", "")
g("EF-CONTROL", "Gain or exchange control of a permanent or spell", "", "controlledBy, controller", "CONTROL", "")
g("EF-CONTROL-PLAYER", "Control another player's turn", "every question of that seat goes to the controller", "", "", "")
g("EF-ATTACH", "Attach or unattach an Aura or Equipment by an effect", "chooseSingleEntityForEffect", "attachedTo", "", "attachment link")
g("EF-TURNS", "Extra or skipped turns, phases and steps; end the turn", "", "turn, phase", "EXTRA_TURN, EXTRA_COMBAT, SKIP, END_TURN", "")
g("EF-COMBAT-CHANGE", "Change combat after it is declared (remove from combat, new blocker, becomes blocked)", "", "combat", "", "combat arrows change")
g("EF-MUST-BLOCK", "A creature must block or be blocked this turn", "", "not marked", "", "")
g("EF-MANA-FIXED", "Add a fixed kind of mana", "", "manaPool", "", "")
g("EF-MANA-CHOICE", "Add mana of a chosen colour or combination", "chooseColor / specifyManaCombo", "manaPool", "", "")
g("EF-MANA-OTHER", "Mana effects on a pool (drain, reflected colours)", "", "manaPool", "", "")
g("EF-GAME-END", "A player wins or loses the game by an effect; a draw", "", "result", "", "")
g("EF-RESTART", "Restart the game or play a subgame; remove a card from the game or match", "", "gameEpoch", "RESTART", "")
g("EF-MONARCH", "Become the monarch", "", "designations (monarch)", "", "")
g("EF-INITIATIVE", "Take the initiative", "", "designations (initiative)", "DUNGEON", "")
g("EF-RING", "The Ring tempts you: choose a Ring-bearer", "chooseSingleEntityForEffect", "ringBearer, ringTempted", "", "")
g("EF-DAYNIGHT", "Day and night", "", "dayTime", "", "")
g("EF-SPEED", "Player speed (Start your engines)", "", "speed not sent", "", "")
g("EF-VENTURE", "Venture into the dungeon: choose a dungeon, then the next room", "chooseModeForAbility / chooseSingleCardFace", "dungeonsCompleted", "DUNGEON", "")
g("ST-GOAD", "Goad: must attack, and not its goader", "", "goaded not sent", "", "")
g("ST-DETAIN", "Detain: can't attack, block or use abilities until your next turn", "", "detained not sent", "", "")
g("ST-ATTR-SUSPECTED", "Suspect a creature (menace, can't block)", "", "suspected not sent", "", "")
g("ST-ATTR-SOLVED", "Solve a Case", "", "solved not sent", "", "")
g("ST-ATTR-PLOTTED", "A card becomes plotted by an effect", "", "exile pile use (plotted)", "", "")
g("ST-ATTR-SADDLED", "A Mount becomes saddled by an effect", "", "saddled not sent", "", "")
g("ST-ATTR-HARNESSED", "A permanent becomes harnessed", "", "harnessed not sent", "", "")
g("ST-ATTR-PREPARED", "A creature becomes prepared or unprepared", "", "prepared", "", "")
g("ST-ATTR-COMMANDER", "A card becomes a commander by an effect", "", "", "", "")
g("ST-MONSTROUS", "Monstrosity / adapt / renown style one-time growth with a lasting status", "", "counters; monstrous/renowned not sent", "", "")
g("ST-EXERT", "Exert: tapped now, won't untap next untap step", "exertAttackers", "exerted not sent", "", "")
g("ST-NO-UNTAP", "Doesn't untap during its controller's untap step", "", "not marked", "", "")
g("ST-LEAVES-EOT", "Leaves at end of turn (unearth, dash, blitz, 'exile it at the next end step')", "", "not marked", "", "")
g("MECH-PLUMBING", "Internal step of a script with no screen piece of its own (remember, branch, repeat, clean up)", "", "", "", "")
# triggers
g("TR-ETB", "Triggers when something enters the battlefield", "trigger on the stack; orderSimultaneous when several", "stack entry with source", "", "arrow from the source")
g("TR-LEAVES", "Triggers when something dies or leaves the battlefield", "trigger on the stack", "stack entry with source (last known look)", "", "")
g("TR-ZONE-OTHER", "Triggers on a card moving between other zones", "trigger on the stack", "stack entry", "", "")
g("TR-PHASE", "Triggers at the beginning of a step or phase", "trigger on the stack, priority stop", "stack entry", "", "")
g("TR-COMBAT", "Triggers on attacking, blocking or being blocked", "trigger on the stack during combat", "stack entry, combat", "", "")
g("TR-DAMAGE", "Triggers on damage dealt", "trigger on the stack", "stack entry", "", "")
g("TR-CAST", "Triggers on a spell or ability being cast, copied, activated or countered", "trigger on the stack above the spell", "stack entry", "", "")
g("TR-TARGETED", "Triggers on becoming a target", "trigger on the stack", "stack entry", "", "")
g("TR-STATE", "State trigger (fires whenever a condition is true)", "trigger on the stack", "stack entry", "", "")
g("TR-TAP", "Triggers on tapping, untapping or tapping for mana", "trigger on the stack", "stack entry", "", "")
g("TR-COUNTERS", "Triggers on counters put or removed", "trigger on the stack", "stack entry", "", "")
g("TR-LIFE", "Triggers on life gained, lost or paid", "trigger on the stack", "stack entry", "", "")
g("TR-CARDFLOW", "Triggers on drawing, discarding, milling, cycling, scrying, searching, shuffling", "trigger on the stack", "stack entry", "", "")
g("TR-SACRIFICE", "Triggers on a sacrifice, a destruction or an exploit", "trigger on the stack", "stack entry", "", "")
g("TR-FACE", "Triggers on turning face up, transforming, phasing or mutating", "trigger on the stack", "stack entry", "", "")
g("TR-ATTACH", "Triggers on attaching or unattaching", "trigger on the stack", "stack entry", "", "")
g("TR-CONTROL", "Triggers on a change of control", "trigger on the stack", "stack entry", "", "")
g("TR-LAND", "Triggers on a land being played (landfall is an enters trigger)", "trigger on the stack", "stack entry", "", "")
g("TR-TOKEN", "Triggers on a token being created", "trigger on the stack", "stack entry", "", "")
g("TR-MECHANIC", "Triggers on a named game action (monstrous, crewed, explored, voted, rolled a die, completed a dungeon...)", "trigger on the stack", "stack entry", "", "")
g("TR-UNSET", "Triggers of the Un-set subgames (contraptions, attractions, stickers, prizes)", "trigger on the stack", "stack entry", "", "")
g("TR-PLANAR", "Planechase / Archenemy triggers (planeswalk, chaos, set a scheme in motion)", "", "", "", "")
# statics
g("SA-PT", "Static power/toughness change (lords, Auras, Equipment)", "", "power/toughness against basePower/baseToughness", "", "")
g("SA-KEYWORD", "Static grant or removal of a keyword", "", "gained, keywords", "", "")
g("SA-ABILITY", "Static grant of an ability, trigger or other text", "", "gained", "", "")
g("SA-TYPE", "Static change of types, colours or name", "", "types", "", "")
g("SA-LOSE-ALL", "Static 'loses all abilities'", "", "lostAbilities", "", "")
g("SA-MAYPLAY", "Permission to play, cast or look at cards from another zone", "chooseSpellAbilityToPlay from a pile", "playable, pile uses, libraryTop", "", "")
g("SA-PLAYER", "Static change to a player (hand size, land plays, a keyword on the player)", "", "player keywords not sent", "", "")
g("SA-CONTROL", "Static control change ('you control enchanted creature')", "", "controlledBy", "", "")
g("SA-CDA", "Characteristic-defining ability (power/toughness or colour set by a count)", "", "power/toughness", "", "")
g("SA-BLOCK-EXTRA", "Can block an additional creature, or any number", "declareBlockers (one blocker, several attackers)", "blocks", "", "combat arrows from one blocker")
g("SA-DECLARES", "Another player chooses how your creatures attack or block", "declareAttackers / declareBlockers asked of the other seat", "", "", "")
g("SA-CANT-COMBAT", "Can't attack or block, or limits on who may block or be attacked", "block refusal words", "unblockable; others not marked", "", "")
g("SA-MUST-COMBAT", "Must attack or must block", "", "not marked", "", "")
g("SA-ATTACK-COST", "A cost to attack or block (pay or it can't)", "payCombatCost", "", "", "")
g("SA-DAMAGE-RULE", "A rule about combat damage (assigns as though unblocked, toughness as damage, can't be prevented)", "assignCombatDamage", "", "", "")
g("SA-COST-CHANGE", "Costs more or less to cast or activate", "payManaCost (changed total)", "manaCost shown may differ", "", "")
g("SA-ALT-COST", "Static alternative cost ('you may pay X rather than')", "chooseSpellAbilityToPlay (two ways offered)", "", "", "")
g("SA-OPT-COST", "Static optional extra cost", "chooseOptionalCosts", "", "", "")
g("SA-CANT-CAST", "Can't cast, play, activate or copy", "why-not text", "playable, why", "", "")
g("SA-FLASH", "May cast as though it had flash / activate as though it had haste", "", "playable", "", "")
g("SA-TARGET-RULE", "Rules about targeting (can't be the target, must target, ignore hexproof)", "selectTargets candidates", "player hexproof not sent", "", "")
g("SA-PLAYER-LIFE", "A player's life total can't change, or they can't gain, lose or pay life", "", "not marked", "", "")
g("SA-CANT-ACTION", "A game action can't happen (draw, discard, sacrifice, exile, attach, transform, phase...)", "", "not marked", "", "")
g("SA-MANA-RULE", "Rules about mana (spend as though any colour, doesn't empty, restrictions)", "payManaCost", "manaPool", "", "")
g("SA-RULE-CHANGE", "A game rule is changed (triggers twice, legend rule off, extra loyalty uses, untap in other turns)", "", "", "", "")
# replacements
g("RP-ETB", "Enters-the-battlefield replacement (tapped, with counters, as a copy, with a choice)", "chooseColor / chooseSomeType / chooseSingleEntityForEffect as it enters", "tapped, counters", "", "")
g("RP-MOVE-ELSE", "'If it would go to a zone, it goes elsewhere instead'", "", "", "", "")
g("RP-DAMAGE", "Damage prevented, changed or redirected", "", "preventNext, shields", "", "")
g("RP-UNTAP", "Doesn't untap (untap step replaced)", "", "not marked", "", "")
g("RP-CANT-COUNTER", "Can't be countered", "", "cantBeCountered", "", "")
g("RP-DRAW", "A draw is replaced", "confirmReplacementEffect when optional", "", "", "")
g("RP-COUNTERS", "Counters placed or removed are changed (doubling, one more, one fewer)", "", "counters", "", "")
g("RP-TOKEN", "Tokens created are changed (doubling, different tokens)", "", "", "", "")
g("RP-GAME-END", "A player can't lose or can't win the game", "", "not marked", "", "")
g("RP-LIFE", "Life gain, life loss or life payment is replaced", "", "life", "", "")
g("RP-TURN", "A step, phase or turn is skipped or replaced", "", "", "SKIP", "")
g("RP-MANA", "Mana produced or lost is changed", "", "manaPool", "", "")
g("RP-ACTION", "A named game action is replaced (destroy, turn face up, roll, mill, scry, explore, transform...)", "", "", "", "")
g("RP-UNSET-PLANAR", "Replacements for contraptions, the planar die and schemes", "", "", "", "")
# keywords
g("KW-COMBAT", "Printed combat keyword shown as a keyword mark (flying, trample, deathtouch...)", "", "keywords", "", "")
g("KW-PROTECT", "Hexproof, shroud, protection: limits what can target, block, damage or attach", "selectTargets candidates", "keywords", "", "")
g("KW-WARD", "Ward: the opponent pays or the spell is countered", "payCostToPreventEffect (asked of the opponent)", "ward", "COUNTER", "")
g("KW-BANDING", "Banding", "assignCombatDamage by the other player", "keywords", "", "")
g("KW-TIMING", "Timing keyword (flash, split second)", "", "playable, splitSecond", "", "")
g("KW-CHARACTER", "Keyword that only sets characteristics (changeling, devoid)", "", "types", "", "")
g("KW-PHASING", "Phasing keyword", "", "phasedOut", "PHASE", "")
g("KW-TRIGGER", "Keyword that is a trigger with no choice (exalted, prowess, undying, storm...)", "trigger on the stack", "stack entry", "", "")
g("KW-TRIGGER-CHOICE", "Keyword that is a trigger with a choice, a target or a payment (extort, exploit, mentor, annihilator...)", "confirmAction / selectTargets / choosePermanentsToSacrifice", "stack entry", "", "")
g("KW-ALT-CAST", "Keyword giving another way or place to cast (flashback, madness, evoke, escape, foretell, plot, warp...)", "chooseSpellAbilityToPlay (ways offered)", "pile uses", "", "")
g("KW-EXTRA-COST", "Keyword adding an optional or repeatable cost as you cast (kicker, buyback, bargain, spree...)", "chooseOptionalCosts / chooseNumberForKeywordCost", "stack entry", "", "")
g("KW-COST-HELP", "Keyword that pays part of the cost another way (convoke, improvise, delve, affinity, assist)", "chooseCardsForConvokeOrImprovise, chooseCardsToDelve", "tapped", "", "")
g("KW-ACTIVATED", "Keyword that is an activated ability on the board (level up, outlast, reconfigure, craft...)", "chooseSpellAbilityToPlay", "counters", "", "")
g("KW-ACTIVATED-ZONE", "Keyword activated from hand or graveyard (cycling, ninjutsu, unearth, embalm, scavenge...)", "chooseSpellAbilityToPlay from hand or a pile", "pile uses", "CYCLE", "")
g("KW-ENTERS", "Keyword that changes how the card enters (counters, a choice, a reveal, a sacrifice)", "confirmAction / chooseCardsForEffect / chooseNumber as it enters", "counters", "", "")
g("KW-FACE-DOWN", "Face-down keywords (morph, megamorph, disguise)", "chooseSpellAbilityToPlay (cast face down, turn up)", "faceDown", "", "")
g("KW-COPIES", "Keyword that copies the spell or casts more for free (storm, cascade, replicate, rebound, cipher...)", "chooseNewTargetsFor, confirmAction, playSaFromPlayEffect", "stack entry copy", "", "")
g("KW-UPKEEP-COST", "Keyword with a recurring payment or a countdown (cumulative upkeep, echo, fading, vanishing, suspend)", "payCostToPreventEffect", "counters", "", "")
g("KW-DECK", "Deck-building or before-the-game keyword (partner, companion, commander text, deck limits, opening-hand cards)", "chooseSaToActivateFromOpeningHand for opening-hand cards", "", "", "")
g("KW-DAYNIGHT", "Daybound / nightbound", "", "dayTime, face", "", "")
g("KW-COMBAT-RULE", "Printed attack or block rule (can't attack alone, must be blocked, all able must block)", "block refusal words", "not marked", "", "")
g("KW-PREVENT", "Printed 'prevent all damage that would be dealt to it'", "", "not marked", "", "")
g("KW-UNTAP-CHOICE", "May choose not to untap during the untap step", "confirmAction at untap", "", "", "")
g("KW-PAIR", "Pairing keywords (soulbond, partner-style in play)", "chooseSingleEntityForEffect", "pairedWith", "", "pair link")
g("KW-UNSET", "Un-set keywords (visit, sticker sheet, dice modifiers, space sculptor)", "", "sector", "", "")
g("KW-DIGITAL", "Digital-only keywords (starting intensity, specialize, double team)", "", "", "", "")
g("KW-ASCEND", "Ascend: the city's blessing, kept for the rest of the game", "", "designations (city's blessing)", "", "")
g("KW-ONE-OFF", "One-card keyword lines written as a sentence", "", "", "", "")

KEYWORDS = {
 "KW-COMBAT": "Flying;Trample;Vigilance;Haste;Reach;Menace;Lifelink;First Strike;Deathtouch;Defender;Double Strike;Indestructible;Fear;Shadow;Intimidate;Horsemanship;Skulk;Flanking;Wither;Infect;Toxic;Landwalk;Decayed;Bushido;Rampage;Absorb;Umbra armor;Living metal",
 "KW-PROTECT": "Hexproof;Shroud;Protection;Protection from black;Protection from red;Protection from white;Protection from blue;Protection from green;Protection from each color;Protection from everything",
 "KW-WARD": "Ward",
 "KW-ASCEND": "Ascend",
 "BASE-AURA": "Enchant",
 "KW-BANDING": "Banding;Bands with other",
 "KW-TIMING": "Flash;Split second",
 "KW-CHARACTER": "Changeling;Devoid;Compleated",
 "KW-PHASING": "Phasing",
 "KW-TRIGGER": "Exalted;Battle cry;Melee;Afflict;Dethrone;Training;Prowess;Evolve;Ingest;Undying;Persist;Afterlife;Myriad;Mobilize;Firebending;Living Weapon;For Mirrodin;Job select;Renown;Increment;Start your engines;Annihilator;Poisonous;Frenzy;Decayed",
 "KW-TRIGGER-CHOICE": "Mentor;Extort;Fabricate;Modular;Soulshift;Haunt;Exploit;Backup;Provoke;Enlist;Hideaway;Recover;Champion;Squad;Offspring;Saddle;Teamwork;Storied",
 "KW-ALT-CAST": "Flashback;Madness;Evoke;Dash;Blitz;Escape;Foretell;Overload;Spectacle;Surge;Prowl;Emerge;Disturb;Bestow;Suspend;Plot;Warp;Sneak;Freerunning;Harmonize;Mayhem;Web-slinging;Impending;Prototype;Miracle;Retrace;Jump-start;Aftermath;Beam me up;More Than Meets the Eye;Awaken;Mutate;Offering;AlternateAdditionalCost;MayFlashCost;MayFlashSac;Fuse;Paradigm",
 "KW-EXTRA-COST": "Kicker;Multikicker;Buyback;Entwine;Bargain;Replicate;Conspire;Casualty;Squad;Offspring;Gift;Strive;Escalate;Spree;Tiered;Splice;Assist",
 "KW-COST-HELP": "Convoke;Improvise;Delve;Affinity;Undaunted;Assist",
 "KW-ACTIVATED": "Equip;Crew;Saddle;Level up;Outlast;Fortify;Reconfigure;Station;Craft;Specialize;Class;Transfigure;Aura swap",
 "KW-ACTIVATED-ZONE": "Cycling;TypeCycling;Ninjutsu;Unearth;Embalm;Eternalize;Encore;Scavenge;Transmute;Reinforce;Dredge",
 "KW-ENTERS": "etbCounter;ETBReplacement;Bloodthirst;Sunburst;Riot;Unleash;Devour;Amplify;Tribute;Ravenous;Graft;Modular;Fading;Vanishing;Read ahead;Chapter",
 "KW-FACE-DOWN": "Morph;Megamorph;Disguise",
 "KW-COPIES": "Storm;Cascade;Replicate;Conspire;Demonstrate;Casualty;Ripple;Epic;Cipher;Rebound;Gravestorm;Paradigm",
 "KW-UPKEEP-COST": "Cumulative upkeep;Echo;Fading;Vanishing;Suspend",
 "KW-DECK": "Partner;Partner with;Companion;Choose a Background;Doctor's companion;DeckLimit;A deck can have any number of cards named CARDNAME.;Hidden agenda;Double agenda;CARDNAME can be your commander.;Your minimum deck size is reduced by five.;Your starting hand size is five.;Your deck can't have basic land cards.;Remove CARDNAME from your deck before playing if you're not playing for ante.;MayEffectFromOpeningHand;MayEffectFromOpeningDeck;Before drawing your opening hand, choose 1, 2, or 3.",
 "KW-DAYNIGHT": "Daybound;Nightbound",
 "KW-COMBAT-RULE": "CARDNAME must be blocked if able.;All creatures able to block CARDNAME do so.;CARDNAME can't attack or block alone.;CARDNAME can't attack alone.;CARDNAME can't attack or block.;MustBeBlockedByAll;CARDNAME can only attack alone.;CARDNAME can't attack unless a black or green creature also attacks.;CARDNAME can't attack unless a creature with greater power also attacks.;CARDNAME can't attack unless at least two other creatures attack.;CARDNAME can't block alone.;CARDNAME can't block unless a creature with greater power also blocks.;CARDNAME can't block unless at least two other creatures block.;CARDNAME must be blocked by exactly one creature if able.;CARDNAME must be blocked by two or more creatures if able.;If CARDNAME is unblocked, you may have it assign its combat damage to a creature defending player controls.;You may assign CARDNAME's combat damage divided as you choose among defending player and/or any number of creatures they control.;CARDNAME can't be destroyed by lethal damage unless lethal damage dealt by a single source is marked on it.",
 "KW-PREVENT": "Prevent all damage that would be dealt to CARDNAME.;Prevent all combat damage that would be dealt to CARDNAME.;Prevent all combat damage that would be dealt to and dealt by CARDNAME.",
 "KW-UNTAP-CHOICE": "You may choose not to untap CARDNAME during your untap step.",
 "KW-PAIR": "Soulbond;Double team",
 "KW-UNSET": "Visit;StickerSheet;Space sculptor;After you roll a die, you may pay 1 life. If you do, increase or decrease the result by 1. Do this only once each turn.;After you roll a die, you may remove a +1/+1 counter from Xenosquirrels. If you do, increase or decrease the result by 1.;Once each turn, you may pay {1} to reroll one or more dice you rolled.;Prize;Dungeon;You can't enter this dungeon unless you \"venture into Undercity.\"",
 "KW-DIGITAL": "Starting intensity;Specialize;Double team",
 "KW-ONE-OFF": "As an additional cost to cast creature spells, you may pay any amount of mana. If you do, that creature enters with that many additional +1/+1 counters on it.;Spend only colored mana on X. No more than one mana of each color may be spent this way.;The number of loyalty counters on CARDNAME is equal to the number of Beebles you control.;While you're searching your library, you may cast CARDNAME from your library.;Reflect",
}
KW = collections.defaultdict(list)
for code, names in KEYWORDS.items():
    for n in names.split(";"):
        KW[n].append(code)
KW_EXTRA = {"Equip": ["BASE-EQUIPMENT"], "Fortify": ["BASE-EQUIPMENT"], "Crew": ["BASE-VEHICLE"], "Saddle": ["BASE-VEHICLE", "ST-ATTR-SADDLED"],
            "Enchant": ["BASE-AURA"], "Chapter": ["BASE-SAGA"], "Class": ["BASE-CLASS"], "Station": ["BASE-SPACECRAFT"],
            "Dash": ["ST-LEAVES-EOT"], "Blitz": ["ST-LEAVES-EOT"], "Unearth": ["ST-LEAVES-EOT"], "Encore": ["ST-LEAVES-EOT"],
            "Sneak": [], "Warp": ["ST-LEAVES-EOT"], "Renown": ["ST-MONSTROUS"], "Start your engines": ["EF-SPEED"],
            "Bestow": ["BASE-AURA"], "Reconfigure": ["BASE-EQUIPMENT"], "Living Weapon": ["EF-TOKEN"], "For Mirrodin": ["EF-TOKEN"],
            "Job select": ["EF-TOKEN"], "Mobilize": ["EF-TOKEN"], "Afterlife": ["EF-TOKEN"], "Fabricate": ["EF-TOKEN"],
            "Squad": ["EF-COPY-PERM"], "Offspring": ["EF-COPY-PERM"], "Myriad": ["EF-COPY-PERM"], "Embalm": ["EF-COPY-PERM"],
            "Eternalize": ["EF-COPY-PERM"], "Encore_": [], "Plot": ["ST-ATTR-PLOTTED"], "Mutate": ["FACE-MELD"]}

API = {
 "EF-DRAW": "Draw", "EF-MILL": "Mill", "EF-LOOK-TOP": "Dig DigMultiple PeekAndReveal LookAt", "EF-DIG-UNTIL": "DigUntil",
 "EF-SCRY": "Scry", "EF-SURVEIL": "Surveil", "EF-REORDER": "RearrangeTopOfLibrary ReorderZone", "EF-REVEAL": "Reveal RevealHand",
 "EF-SHUFFLE": "Shuffle", "EF-TOKEN": "Token", "EF-COPY-PERM": "CopyPermanent", "EF-CLONE": "Clone",
 "EF-COPY-SPELL": "CopySpellAbility", "EF-COUNTERSPELL": "Counter", "EF-RETARGET": "ChangeTargets", "EF-PLAY": "Play PlayLandVariant",
 "EF-EFFECT": "Effect", "EF-DELAYED": "DelayedTrigger", "EF-REFLEXIVE": "ImmediateTrigger",
 "EF-COUNTERS-PUT": "PutCounter AddOrRemoveCounter", "EF-COUNTERS-ALL": "PutCounterAll RemoveCounterAll", "EF-COUNTERS-REMOVE": "RemoveCounter",
 "EF-COUNTERS-MOVE": "MoveCounter", "EF-COUNTERS-MULTIPLY": "MultiplyCounter", "EF-PROLIFERATE": "Proliferate", "EF-TIMETRAVEL": "TimeTravel",
 "EF-DAMAGE": "DealDamage", "EF-DAMAGE-ALL": "DamageAll EachDamage", "EF-FIGHT": "Fight", "EF-PREVENT": "PreventDamage Fog HealDamage",
 "EF-REGEN": "Regenerate Regeneration", "EF-LIFE-GAIN": "GainLife", "EF-LIFE-LOSE": "LoseLife", "EF-LIFE-SET": "SetLife ExchangeLife ExchangeLifeVariant",
 "EF-POISON": "Poison Radiation", "EF-DESTROY": "Destroy", "EF-DESTROY-ALL": "DestroyAll", "EF-SAC": "Sacrifice", "EF-SAC-ALL": "SacrificeAll",
 "EF-TAP": "Tap Untap TapAll UntapAll", "EF-TAP-CHOICE": "TapOrUntap TapOrUntapAll TaporUntapAll", "EF-PHASE-OUT": "Phases",
 "EF-PUMP": "Pump", "EF-PUMP-ALL": "PumpAll", "EF-DEBUFF": "Debuff", "EF-ANIMATE": "Animate AnimateAll", "EF-TEXT": "ChangeText ExchangeTextBox",
 "EF-PERPETUAL": "Intensify LosePerpetual", "EF-MELD": "Meld", "EF-FACE-DOWN": "Manifest ManifestDread Cloak",
 "EF-CONTROL": "GainControl GainControlVariant ExchangeControl ExchangeControlVariant ControlSpell GainOwnership", "EF-CONTROL-PLAYER": "ControlPlayer",
 "EF-ATTACH": "Attach Unattach", "EF-TURNS": "AddTurn SkipTurn EndTurn AddPhase SkipPhase EndCombatPhase ReverseTurnOrder",
 "EF-COMBAT-CHANGE": "RemoveFromCombat ChangeCombatants BecomesBlocked Block SwitchBlock Camouflage", "EF-MUST-BLOCK": "MustBlock",
 "EF-MANA-OTHER": "ManaReflected DrainMana", "EF-GAME-END": "WinsGame LosesGame GameDrawn",
 "EF-RESTART": "RestartGame Subgame RemoveFromGame RemoveFromMatch", "EF-MONARCH": "BecomeMonarch", "EF-INITIATIVE": "TakeInitiative",
 "EF-RING": "RingTemptsYou", "EF-DAYNIGHT": "DayTime", "EF-SPEED": "ChangeSpeed", "EF-VENTURE": "Venture", "ST-GOAD": "Goad", "ST-DETAIN": "Detain",
 "CH-CARD": "ChooseCard", "CH-COLOR": "ChooseColor", "CH-TYPE": "ChooseType", "CH-NAME": "NameCard", "CH-NUMBER": "ChooseNumber",
 "CH-PLAYER": "ChoosePlayer", "CH-GENERIC": "GenericChoice", "CH-SOURCE": "ChooseSource", "CH-DIRECTION": "ChooseDirection",
 "CH-EVENODD": "ChooseEvenOdd", "CH-VOTE": "Vote", "CH-PILES": "TwoPiles MultiplePiles", "CH-CLASH": "Clash", "CH-COIN": "FlipCoin",
 "CH-DICE": "RollDice", "CH-BID": "BidLife", "CH-VILLAIN": "VillainousChoice", "CH-PROTECTION": "Protection ProtectionAll",
 "MECH-PLUMBING": "Cleanup StoreSVar Branch RepeatEach Repeat BlankLine DamageResolve ReplaceEffect ReplaceDamage ReplaceSplitDamage ReplaceCounter ReplaceToken ReplaceMana ChangeX AssignGroup PermanentCreature PermanentNoncreature ActivateAbility",
}
API_OF = {}
for code, names in API.items():
    for n in names.split():
        API_OF[n] = code
# Named mechanics: each gets its own group, built on demand, so each is proven on screen separately.
MECHANIC_APIS = {
 "Amass": "Amass (grow or create an Army token)", "Investigate": "Investigate (create a Clue)", "Connive": "Connive (draw, discard, maybe a counter)",
 "Explore": "Explore (reveal the top card; land to hand or a counter and a choice)", "Learn": "Learn (discard to draw, or fetch a Lesson from outside the game)",
 "Discover": "Discover (exile from the top until a hit; cast free or to hand)", "Earthbend": "Earthbend (a land becomes a creature with counters; returns if it dies)",
 "Airbend": "Airbend (exile; its owner may recast for {2})", "Blight": "Blight (put a -1/-1 counter on a creature you control)",
 "Empower": "Empower", "Assimilate": "Assimilate", "Recruit": "Recruit", "Endure": "Endure (counters or a Spirit token)",
 "Heist": "Heist (digital: look at an opponent's library cards, take one)", "Draft": "Draft from a spellbook (digital)",
 "Seek": "Seek (digital: a random card from the library)", "MakeCard": "Conjure (digital: make a card)", "Incubate": "Incubate (an Incubator token that transforms)",
 "Abandon": "Abandon a scheme (Archenemy)", "Planeswalk": "Planeswalk (Planechase)", "RollPlanarDice": "Roll the planar die (Planechase)",
 "ChaosEnsues": "Chaos ensues (Planechase)", "RunChaos": "Run chaos (Planechase)", "SetInMotion": "Set a scheme in motion (Archenemy)",
 "AssembleContraption": "Assemble a Contraption", "OpenAttraction": "Open an Attraction", "AdvanceCrank": "Advance the crank counter",
 "PutSticker": "Put a sticker on a permanent", "ClaimThePrize": "Claim the prize (Attraction)", "FlipOntoBattlefield": "Flip a card onto the battlefield (dexterity)",
 "ChooseSector": "Choose a sector (Space sculptor)", "Balance": "Balance (each player evens out lands, hands, creatures)",
 "UnlockDoor": "Unlock or lock a Room door", "ExchangePower": "Exchange power between creatures", "ExchangeZone": "Exchange two zones (hand and graveyard)",
 "ClassLevelUp": "Class level up", "Haunt": "Haunt",
}
PLANAR_APIS = {"Abandon", "Planeswalk", "RollPlanarDice", "ChaosEnsues", "RunChaos", "SetInMotion"}
# Gate 9, the last 24 cards worked through by hand (Decision 8; scripts/check-worked-cards.py plays each).
# Numbered after every other group, so the ids of the first 389 (and the evidence on them) never move: add at the end.
LATE = ["SA-VOTE-OPTIONAL", "SA-VOTE-EXTRA", "SA-VOTE-CONTROL", "SA-VILLAIN-EXTRA", "SA-IGNORE-COST", "SA-SEARCH-CONTROL",
        "SA-LETHAL-POWER", "ZM-OUTSIDE-REVEAL", "MECH-COOLNESS", "MECH-PLANAR-IDLE", "ACT-OTHER-PLAYER"]
g("SA-VOTE-OPTIONAL", "You may vote an additional time", "confirmAction (one additional vote: yes or no) or chooseNumber (two or more), then one vote question each", "", "vote tally", "")
g("SA-VOTE-EXTRA", "You get an additional vote (not a choice)", "chooseSpellAbilitiesForEffect, once for each vote", "", "vote tally", "")
g("SA-VOTE-CONTROL", "You choose how each player votes", "chooseSpellAbilitiesForEffect, asked of you for the other player's vote", "", "vote tally", "")
g("SA-VILLAIN-EXTRA", "An opponent faces each villainous choice an additional time", "chooseSpellAbilitiesForEffect of the opponent, twice", "", "", "")
g("SA-IGNORE-COST", "Pay a cost to ignore a permanent's effect until end of turn", "chooseSpellAbilityToPlay (the permanent clicked, whoever controls it), its cost", "", "", "")
g("SA-SEARCH-CONTROL", "You control opponents while they search their libraries", "the opponent's search question, asked of you", "otherHands and the library while it lasts", "", "")
g("SA-LETHAL-POWER", "Lethal damage to your creatures is read from their power", "assignCombatDamage, the Change split window", "damage", "", "")
g("ZM-OUTSIDE-REVEAL", "Reveal exactly so many different cards from outside the game; an opponent chooses which you keep",
  "chooseSingleEntityForEffect for each card, then the opponent's choice among them", "", "reveal window", "")
g("MECH-COOLNESS", "Coolness: a score only this card reads, gained by attacking and reset by its ability", "", "coolness not sent", "", "")
g("MECH-PLANAR-IDLE", "A Planechase part on a card a deck may hold: with no planar deck it does nothing and the game goes on (CR 701.31a)", "", "", "", "")
g("ACT-OTHER-PLAYER", "An ability or action a player other than its controller may use (any player, only an opponent, its owner)",
  "chooseSpellAbilityToPlay (the opponent's permanent or spell clicked), its cost", "playable", "", "")
IDLE_OF = {"MECH:Planeswalk", "MECH:ChaosEnsues", "MECH:RollPlanarDice"}
PLANAR_TRIGGERS = "ChaosEnsues PlaneswalkedTo PlaneswalkedFrom PlanarDice SetInMotion Abandoned".split()

TRIG = {
 "TR-PHASE": "Phase TurnBegin NewGame", "TR-COMBAT": "Attacks AttackersDeclared AttackersDeclaredOneTarget AttackerBlocked AttackerBlockedOnce AttackerBlockedByCreature AttackerUnblocked AttackerUnblockedOnce Blocks BlockersDeclared Exerted Enlisted",
 "TR-DAMAGE": "DamageDone DamageDoneOnce DamageDealtOnce DamageAll ExcessDamage ExcessDamageAll DamagePreventedOnce Fight FightOnce",
 "TR-CAST": "SpellCast SpellCastOrCopy SpellCopy SpellAbilityCast SpellAbilityCopy AbilityCast AbilityTriggered AbilityResolves Countered ManaExpend CommitCrime",
 "TR-TARGETED": "BecomesTarget BecomesTargetOnce", "TR-STATE": "Always", "TR-TAP": "Taps Untaps TapAll UntapAll TapsForMana ManaAdded",
 "TR-COUNTERS": "CounterAdded CounterAddedOnce CounterAddedAll CounterRemoved CounterRemovedOnce CounterPlayerAddedAll CounterTypeAddedAll Proliferate",
 "TR-LIFE": "LifeGained LifeLost LifeLostAll PayLife",
 "TR-CARDFLOW": "Drawn Discarded DiscardedAll Milled MilledAll MilledOnce Cycled Shuffled SearchedLibrary Scry Surveil Exiled SeekAll ConjureAll",
 "TR-SACRIFICE": "Sacrificed SacrificedOnce Destroyed Exploited Devoured Championed", "TR-FACE": "TurnFaceUp Transformed Specializes PhaseIn PhaseOut PhaseOutAll Mutates ManifestDread Foretell",
 "TR-ATTACH": "Attached Unattached", "TR-CONTROL": "ChangesController", "TR-LAND": "LandPlayed", "TR-TOKEN": "TokenCreated TokenCreatedOnce",
 "TR-MECHANIC": "BecomeMonstrous BecomeRenowned BecomesCrewed Crewed BecomesSaddled Saddled BecomesPlotted CaseSolved ClassLevelGained Adapt Evolved Mentored Trains Stationed Explores Connives Investigated CollectEvidence Discover Forage GiveGift Clashed Vote FlippedCoin FlippedCoinOnce RolledDie RolledDieOnce UnlockDoor FullyUnlock DungeonCompleted RingTemptsYou BecomeMonarch DayTimeChanges LosesGame PayCumulativeUpkeep PayEcho FacesDilemma ElementalBend Airbend",
 "TR-UNSET": "CrankContraption VisitAttraction StickerPlaced ClaimPrize", "TR-PLANAR": " ".join(PLANAR_TRIGGERS),
}
TRIG_OF = {n: c for c, names in TRIG.items() for n in names.split()}
STATIC = {
 "SA-CANT-COMBAT": "CantAttack CantBlock CantBlockBy CantBlockUnless AttackRestrict BlockRestrict MinMaxBlocker CanAttackDefender CanAttackIfHaste CanBlockIfShadow CanBlockIfReach BlockTapped AttackVigilance AttackRequirement",
 "SA-MUST-COMBAT": "MustAttack MustBlock PlayerMustAttack", "SA-ATTACK-COST": "OptionalAttackCost CantAttackUnless",
 "SA-DAMAGE-RULE": "AssignNoCombatDamage CombatDamageToughness AssignCombatDamageAsUnblocked CombatDamageNegatePower NoCleanupDamage ColorlessDamageSource InfectDamage WitherDamage CantPreventDamage",
 "SA-COST-CHANGE": "ReduceCost RaiseCost SetCost", "SA-ALT-COST": "AlternativeCost", "SA-OPT-COST": "OptionalCost",
 "SA-CANT-CAST": "CantBeCast CantPlayLand CantBeActivated CantBeCopied CantBeBeamedUp", "SA-FLASH": "CastWithFlash ActivateAbilityAsIfHaste",
 "SA-TARGET-RULE": "CantTarget MustTarget IgnoreHexproof IgnoreShroud", "SA-PLAYER-LIFE": "CantGainLife CantLoseLife CantChangeLife CantPayLife",
 "SA-CANT-ACTION": "CantDraw DrawFromBottom CantDiscard CantSacrifice CantExile CantAttach CantPutCounter CantRegenerate CantGainControl CantTransform CantPhaseIn CantPhaseOut CantVenture CantBecomeMonarch CantChangeDayTime CantBeSuspected CantCrew",
 "SA-MANA-RULE": "ManaConvert UnspentMana ManaRestriction ManaBurn",
 "SA-RULE-CHANGE": "Panharmonicon DisableTriggers IgnoreLegendRule IgnoreLandWalk IgnoreLandwalk IgnorePlaneswalkerZeroLoyaltyRule NumLoyaltyAct Activations UntapOtherPlayer TapPowerValue CountersRemain MaxCounter Devotion FlipCoinMod FlipCoinDoubler GainLifeRadiation SurveilNum PlotZone ForetellAnyTurn CanAdapt PhaseReversed TurnReversed",
}
STATIC_OF = {n: c for c, names in STATIC.items() for n in names.split()}
REPL = {
 "RP-DAMAGE": "DamageDone DealtDamage AssignDealDamage", "RP-UNTAP": "Untap", "RP-CANT-COUNTER": "Counter", "RP-DRAW": "Draw DrawCards",
 "RP-COUNTERS": "AddCounter RemoveCounter", "RP-TOKEN": "CreateToken", "RP-GAME-END": "GameLoss GameWin", "RP-LIFE": "GainLife LifeReduced PayLife",
 "RP-TURN": "BeginPhase BeginTurn", "RP-MANA": "ProduceMana LoseMana",
 "RP-ACTION": "TurnFaceUp Destroy RollDice Transform Attached Explore Mill Scry Cascade Connive CopySpell DeclareBlocker Learn Proliferate Tap Discard",
 "RP-UNSET-PLANAR": "AssembleContraption Planeswalk PlanarDiceResult RollPlanarDice SetInMotion",
}
REPL_OF = {n: c for c, names in REPL.items() for n in names.split()}
COST = {"Tap": "COST-TAP", "Untap": "COST-UNTAP", "Mana": "COST-MANA", "ManaX": "COST-X", "Sac": "COST-SAC", "Discard": "COST-DISCARD",
        "PayLife": "COST-LIFE", "Exile": "COST-EXILE", "ExileFromGrave": "COST-EXILE", "ExileFromHand": "COST-EXILE", "ExileAnyGrave": "COST-EXILE",
        "ExileFromTop": "COST-EXILE", "ExileFromStack": "COST-EXILE", "ExileCtrlOrGrave": "COST-EXILE", "ExileSameGrave": "COST-EXILE",
        "ExiledMoveToGrave": "COST-EXILE", "SubCounter": "COST-COUNTERS", "AddCounter": "COST-COUNTERS", "RemoveAnyCounter": "COST-COUNTERS",
        "tapXType": "COST-TAP-OTHERS", "untapYType": "COST-TAP-OTHERS", "Return": "COST-RETURN", "Reveal": "COST-REVEAL", "RevealChosen": "COST-REVEAL",
        "RevealFromExile": "COST-REVEAL", "RevealOrChoose": "COST-REVEAL", "PayEnergy": "COST-ENERGY", "Mill": "COST-LIBRARY", "Draw": "COST-LIBRARY",
        "PutCardToLibFromGrave": "COST-LIBRARY", "PutCardToLibFromHand": "COST-LIBRARY", "PutCardToLibFromBattlefield": "COST-LIBRARY",
        "CollectEvidence": "COST-NAMED", "Waterbend": "COST-NAMED", "Blight": "COST-NAMED", "Behold": "COST-NAMED", "Exert": "COST-NAMED",
        "Unattach": "COST-NAMED", "RollDice": "COST-NAMED", "ChooseCreatureType": "COST-NAMED", "Free": "COST-FREE", "DamageYou": "COST-LIFE"}
DURATION = {"DUR-TURN": "UntilEndOfTurn EndOfTurn End_of_Turn NextThisTurn",
            "DUR-NEXT-TURN": "UntilYourNextTurn UntilTheEndOfYourNextTurn UntilYourNextEndStep UntilYourNextUpkeep UntilTheEndOfTargetedNextTurn UntilNextEndStep ThisTurnAndNextTurn UntilEndOfCombatYourNextTurn UntilTheEndOfYourNextUpkeep UntilTheEndOfYourNextUntap",
            "DUR-COMBAT": "UntilEndOfCombat UntilHostLeavesPlayOrEndOfCombat",
            "DUR-WHILE": "UntilHostLeavesPlay UntilHostLeavesPlayOrEOT AsLongAsControl AsLongAsInPlay UntilUntaps UntilTargetedUntaps UntilUnattached UntilAnimatedFaceup UntilFacedown",
            "DUR-PERMANENT": "Permanent", "EF-PERPETUAL": "Perpetual", "MECH-PLUMBING": "UntilStateBasedActionChecked"}
DUR_OF = {n: c for c, names in DURATION.items() for n in names.split()}
g("DUR-TURN", "Effect that lasts until end of turn", "", "gained / changed values while it lasts", "", "")
g("DUR-NEXT-TURN", "Effect that lasts into a later turn (until your next turn, your next end step...)", "", "nothing says how long it lasts", "", "")
g("DUR-COMBAT", "Effect that lasts until end of combat", "", "", "", "")
g("DUR-WHILE", "Effect that lasts 'for as long as' (the source stays, stays tapped, stays attached)", "", "holds, exiledBy for exile-until", "", "link to the source")
g("DUR-PERMANENT", "Effect with no end (the rest of the game)", "", "", "", "")
g("GRANT-KW-TEMP", "Keyword granted for a time by a spell or ability", "", "gained", "", "")
g("GRANT-KW-STATIC", "Keyword granted by a static ability (lord, Aura, Equipment)", "", "gained", "", "")

ZONES = ("Battlefield", "Hand", "Library", "Graveyard", "Exile", "Stack", "Command", "Sideboard", "Ante")
ZM_REPORT = {"Library": "SEARCH / DIG", "Graveyard": "RETURN", "Exile": "RETURN", "Battlefield": "BOUNCE (to hand or library)", "Stack": "BOUNCE / COUNTER",
             "Hand": "HAND_EXILE / PUT_BACK", "Sideboard": "", "Ante": "ANTE", "Command": "", "Several": "RETURN", "Chosen": ""}
KEYWORD_COUNTERS = {"Flying", "Indestructible", "Lifelink", "Deathtouch", "Trample", "Menace", "Vigilance", "Double Strike", "First Strike",
                    "Reach", "Hexproof", "Haste", "Decayed", "Shadow", "Exalted"}
PLAYER_COUNTERS = {"ENERGY", "POISON", "Experience", "EXPERIENCE", "RAD", "TICKET", "Energy", "Poison"}


def zone_class(value):
    if not value:
        return "Chosen"
    parts = [z.strip() for z in value.split(",")]
    if len(parts) > 1 or parts[0] in ("All", "Any"):
        return "Several"
    z = parts[0]
    if z in ("TopOfLibrary", "BottomOfLibrary"):
        return "Library"
    return z if z in ZONES else None


def zone_group(prefix, origin, dest, unknown):
    o, d = zone_class(origin), zone_class(dest)
    if o is None or d is None or d == "Chosen":
        unknown.append("zone pair %s>%s" % (origin, dest))
        return None
    code = "%s:%s>%s" % (prefix, o, d)
    if code not in G:
        words = {"Chosen": "a card the effect names", "Several": "several zones"}
        name = ("Move every card of a kind" if prefix == "ZMALL" else "Move chosen cards") + ": %s to %s" % (
            words.get(o, o.lower()), words.get(d, d.lower()))
        g(code, name, "chooseSingleCardForZoneChange / chooseCardsForZoneChange when there is a choice; orderMoveToZoneList for library order" if prefix == "ZM" else "",
          "%s, %s; enteredAt / leftBattlefield for the board" % (o.lower(), d.lower()), ZM_REPORT.get(o, ""), "")
    return code


def target_groups(p, keys, out, api=None):
    v = p.get("ValidTgts")
    if v is None:
        return
    parts = [x.strip() for x in v.split(",")]
    def is_player(x):
        return x.split(".")[0].split("+")[0] in ("Player", "Opponent")
    zone = p.get("TgtZone", "")
    if not zone and api in ("ChangeZone",) and p.get("Origin") and zone_class(p["Origin"]) not in ("Battlefield", None):
        zone = p["Origin"]  # Forge looks for the target in the zone the card moves from
    if "TargetType" in p or zone.startswith("Stack"):
        out.add("TGT-STACK")
    elif all(is_player(x) for x in parts):
        out.add("TGT-PLAYER")
    elif zone and zone != "Battlefield" and not zone.startswith("Battlefield"):
        out.add("TGT-ZONECARD")
    elif v == "Any" or any(is_player(x) for x in parts):
        out.add("TGT-ANY")
    else:
        mn, mx = p.get("TargetMin"), p.get("TargetMax")
        if mn is None and mx is None or (mn in (None, "1") and mx in (None, "1")):
            out.add("TGT-PERM-1")
    mn, mx = p.get("TargetMin"), p.get("TargetMax")
    if mn is not None or mx is not None:
        if mn == "0":
            out.add("TGT-UPTO")
        if mx is not None and not mx.isdigit() or mn is not None and not mn.isdigit():
            out.add("TGT-VARIABLE")
        elif mx is not None and mx.isdigit() and int(mx) > 1 and mn != "0":
            out.add("TGT-PERM-N")
        elif mn == "1" and mx in (None, "1"):
            pass
    if "DividedAsYouChoose" in p:
        out.add("TGT-DIVIDE")
    if any(k in keys for k in ("TargetUnique", "TargetsWithDefinedController", "TargetsForEachPlayer", "TargetsWithDifferentControllers",
                               "TargetsWithDifferentCMC", "TargetsWithSameCreatureType", "TargetsWithSharedCardType", "TargetsFromDifferentZone",
                               "TargetsWithEqualToughness", "TargetsWithSameController", "TargetsWithoutSameCreatureType", "TargetsSingleTarget",
                               "TargetsAtRandom", "TargetsWithControllerProperty", "TargetsWithSharedTypes", "TargetsWithRelatedProperty")):
        out.add("TGT-RELATION")


def counter_groups(ct, out, unknown):
    for c in [x.strip() for x in ct.split(",")]:
        if c in ("P1P1",):
            out.add("CNT-P1P1")
        elif c == "M1M1":
            out.add("CNT-M1M1")
        elif re.fullmatch(r"[PM]\d[PM]\d", c):
            out.add("CNT-PT-OTHER")
        elif c in KEYWORD_COUNTERS or c.startswith("Hexproof") or c.startswith("Protection"):
            out.add("CNT-KEYWORD")
        elif c.upper() in ("STUN", "SHIELD", "FINALITY"):
            out.add("CNT-STUN-SHIELD")
        elif c in PLAYER_COUNTERS:
            out.add("CNT-PLAYER")
        elif c == "LOYALTY":
            out.add("BASE-PLANESWALKER")
        elif c in ("Any", "All", "ExistingCounter", "EachFromSource", "ChosenFromList", "Chosen", "Remembered") or "$" in c or not c.replace("_", "").isupper():
            out.add("CNT-ANY")
        else:
            out.add("CNT-NAMED")


def cost_groups(parts, out, unknown, spell):
    for c in parts:
        code = COST.get(c)
        if code is None:
            unknown.append("cost part " + c)
        elif not (spell and code == "COST-MANA"):
            out.add(code)
    if spell and any(COST.get(c) not in ("COST-MANA", "COST-X", None) for c in parts):
        out.add("SPELL-EXTRA-COST")


def line_groups(line, face_types, unknown):
    """The group codes of one rules line; anything not placed is appended to `unknown`."""
    out = set()
    cls, key = line["cls"], line["key"]
    p = line.get("p", {})
    keys = set(line.get("keys", "").split())
    if cls == "value":
        return out
    if cls == "unclassified":
        unknown.append("unclassified line: " + line.get("raw", key)[:160])
        return out
    if cls == "keyword":
        codes = KW.get(key)
        if codes is None:
            m = [c for n, c in KW.items() if key.startswith(n + " ")]
            codes = m[0] if m else None
        if codes is None:
            unknown.append("keyword " + key)
        else:
            out.update(codes)
            out.update(KW_EXTRA.get(key, []))
        return out
    if "Exert" in line.get("cost", []):
        out.add("ST-EXERT")
    if "Duration" in p:
        d = DUR_OF.get(p["Duration"].replace(" ", "_"))
        if d is None:
            unknown.append("duration " + p["Duration"])
        else:
            out.add(d)
    if cls == "ability":
        spell = line.get("form") == "SP"
        target_groups(p, keys, out, key)
        if "cost" in line and not ("Planeswalker" in p):
            cost_groups(line["cost"], out, unknown, spell)
        if "Planeswalker" in p:
            out.add("BASE-PLANESWALKER")
        if "unless" in line:
            out.add("CH-UNLESS-PAY")
            for c in line["unless"]:
                if c not in COST:
                    unknown.append("unless-cost part " + c)
        if "Optional" in p or "RepeatOptional" in p:
            out.add("CH-OPTIONAL")
        if "Announce" in p:
            out.add("CH-ANNOUNCE")
        if "AtRandom" in p or "Random" in keys:
            out.add("CH-RANDOM")
        if p.get("Chooser", "You") not in ("You",) or p.get("Choser"):
            out.add("CH-OTHER-CHOOSER")
        if line.get("form") == "AB":
            if p.get("ActivationZone", "Battlefield") != "Battlefield":
                out.add("ACT-ZONE")
            if not p.get("Activator", "You").startswith("You"):
                out.add("ACT-OTHER-PLAYER")  # who may activate: the script's Activator$, the controller when it names none
            if any(k in keys for k in ("ActivationLimit", "SorcerySpeed", "PlayerTurn", "ActivationPhases", "GameActivationLimit", "OpponentTurn")):
                out.add("ACT-LIMIT")
        if "Exhaust" in p or "PowerUp" in p or "Boast" in p or "Forecast" in p:
            out.add("ACT-LIMIT")
        if "CounterType" in p and key not in ("Cleanup",):
            counter_groups(p["CounterType"], out, unknown)
        if key in ("ChangeZone", "ChangeZoneAll"):
            origin, dest = p.get("Origin"), p.get("Destination")
            if key == "ChangeZone" and "Library" in (origin or "") and ("Hidden" in p or "ChangeType" in p) and "Defined" not in p:
                out.add("EF-SEARCH")
            if key == "ChangeZone" and not dest and "Sideboard" in (origin or "") and "Reveal" in keys:
                code = "ZM-OUTSIDE-REVEAL"  # shown, not moved: the opponent's choice moves them (Extrapolate the Impossible)
            else:
                code = zone_group("ZM" if key == "ChangeZone" else "ZMALL", origin, dest, unknown)
            if code:
                out.add(code)
            if "Hidden" in p and "Library" not in (origin or "") and key == "ChangeZone":
                out.add("CH-CARD")
        elif key == "Charm":
            many = p.get("CharmNum", "1") != "1" or "MinCharmNum" in p
            out.add("CH-MODE-MANY" if many else "CH-MODE-ONE")
        elif key == "Discard":
            mode = p.get("Mode", "")
            out.add({"TgtChoose": "EF-DISCARD-CHOOSE", "Hand": "EF-DISCARD-ALL", "Defined": "EF-DISCARD-ALL", "Random": "EF-DISCARD-RANDOM",
                     "RevealYouChoose": "EF-DISCARD-LOOK", "LookYouChoose": "EF-DISCARD-LOOK", "YouChoose": "EF-DISCARD-LOOK",
                     "RevealTgtChoose": "EF-DISCARD-CHOOSE", "RevealDiscardAll": "EF-DISCARD-ALL"}.get(mode, "EF-DISCARD-CHOOSE"))
            if mode == "Random":
                out.add("CH-RANDOM")
            if "UnlessType" in keys:
                out.add("EF-DISCARD-UNLESS")
        elif key == "Mana":
            produced = p.get("Produced", "")
            fixed = produced and all(t in "WUBRGCS" for t in produced.split())
            out.add("EF-MANA-FIXED" if fixed else "EF-MANA-CHOICE")
        elif key == "SetState":
            mode = p.get("Mode", "Transform")
            out.add({"Transform": "EF-TRANSFORM", "Flip": "EF-FLIP", "TurnFaceUp": "EF-FACE-UP", "TurnFaceDown": "EF-FACE-DOWN",
                     "Unspecialize": "FACE-SPECIALIZE", "None": "EF-TRANSFORM"}.get(mode, "EF-TRANSFORM"))
        elif key == "AlterAttribute":
            for a in p.get("Attributes", "").split(","):
                code = "ST-ATTR-" + a.strip().upper()
                if code in G:
                    out.add(code)
                else:
                    unknown.append("attribute " + a)
        elif key in MECHANIC_APIS:
            code = "MECH:" + key
            if code not in G:
                g(code, "Named mechanic: " + MECHANIC_APIS[key], ", ".join(API_QUESTIONS.get(key, [])), "", "", "")
            out.add(code)
            if key in ("Investigate", "Amass", "Incubate"):
                out.add("EF-TOKEN")
        elif key in API_OF:
            out.add(API_OF[key])
        else:
            unknown.append("effect kind " + key)
        if key in ("Pump", "PumpAll") and ("KW" in p):
            out.add("GRANT-KW-TEMP")
            if "Duration" not in p:
                out.add("DUR-TURN")
            if "HIDDEN This card doesn't untap during your next untap step" in p["KW"] or "doesn't untap" in p["KW"]:
                out.add("ST-NO-UNTAP")
        if key in ("Pump", "PumpAll", "Animate", "AnimateAll", "Effect", "Debuff") and "Duration" not in p:
            out.add("DUR-TURN")
        if key in ("Animate", "AnimateAll") and "Keywords" in p:
            out.add("GRANT-KW-TEMP")
        if key == "Pump" and "KWChoice" in keys:
            out.add("CH-KEYWORD")
        if key in ("PutCounter",) and ("Monstrosity" in keys or "Adapt" in keys or "Renown" in keys):
            out.add("ST-MONSTROUS")
        if "AtEOT" in keys or key in ("CopyPermanent", "Token") and "AtEOTTrig" in keys:
            out.add("ST-LEAVES-EOT")
        if key in ("PutCounter", "RemoveCounter") and ("UpTo" in p or "CounterNum" in p and p["CounterNum"] in ("Any",)):
            out.add("CH-NUMBER")
        if "Choices" in p and key not in ("Charm", "GenericChoice", "ChooseCard", "VillainousChoice"):
            out.add("CH-CARD")
        if "ChoiceZone" in p and p["ChoiceZone"] not in ("Battlefield",):
            out.add("EF-SEARCH" if "Library" in p["ChoiceZone"] else "CH-CARD")
        return out
    if cls == "trigger":
        modes = [key]
        for m in modes:
            if m in ("ChangesZone", "ChangesZoneAll"):
                dest, origin = p.get("Destination", "Any"), p.get("Origin", "Any")
                if dest == "Battlefield":
                    out.add("TR-ETB")
                elif origin == "Battlefield":
                    out.add("TR-LEAVES")
                else:
                    out.add("TR-ZONE-OTHER")
            elif m in TRIG_OF:
                out.add(TRIG_OF[m])
            else:
                unknown.append("trigger kind " + m)
        if "OptionalDecider" in p:
            out.add("CH-OPT-TRIGGER")
            if p["OptionalDecider"] not in ("You", "True"):
                out.add("CH-OTHER-CHOOSER")
        return out
    if cls == "static":
        for m in [x.strip() for x in key.split(",")]:
            if m == "Continuous":
                n = len(out)
                if any(k in keys for k in ("AddPower", "AddToughness", "SetPower", "SetToughness")):
                    out.add("SA-CDA" if "CharacteristicDefining" in keys else "SA-PT")
                if any(k in keys for k in ("AddKeyword", "AddHiddenKeyword", "RemoveKeyword", "CantHaveKeyword", "SharedKeywordsZone")):
                    out.add("SA-KEYWORD")
                    if "AddKeyword" in keys:
                        out.add("GRANT-KW-STATIC")
                    aff = p.get("Affected", "")
                    if aff.split(".")[0] in ("You", "Player", "Opponent"):
                        out.add("SA-PLAYER")
                    if "doesn't untap" in p.get("AddKeyword", "") + p.get("AddHiddenKeyword", ""):
                        out.add("ST-NO-UNTAP")
                if any(k in keys for k in ("AddAbility", "AddTrigger", "AddStaticAbility", "AddReplacementEffect", "GainsAbilitiesOf",
                                           "GainsAbilitiesOfDefined", "GainsValidAbilities", "GainsTriggerAbsOf", "GainTextOf", "GainTextAbilities",
                                           "GainsStickerAbilitiesOf", "GainsStickerAbilitiesOfDefined", "AddSVar")):
                    out.add("SA-ABILITY")
                if any(k in keys for k in ("AddType", "RemoveType", "SetColor", "AddColor", "SetName", "AddNames", "RemoveCardTypes", "RemoveCreatureTypes",
                                           "RemoveLandTypes", "RemoveArtifactTypes", "RemoveSubTypes", "AddAllCreatureTypes", "ChangeColorWordsTo")):
                    out.add("SA-CDA" if "CharacteristicDefining" in keys else "SA-TYPE")
                if any(k in keys for k in ("RemoveAllAbilities", "RemoveNonManaAbilities")):
                    out.add("SA-LOSE-ALL")
                if any(k.startswith("MayPlay") or k == "MayLookAt" for k in keys):
                    out.add("SA-MAYPLAY")
                if any(k in keys for k in ("SetMaxHandSize", "AdjustLandPlays", "RaiseMaxHandSize")):
                    out.add("SA-PLAYER")
                if "GainControl" in keys:
                    out.add("SA-CONTROL")
                if "Goad" in keys:
                    out.add("ST-GOAD")
                for k, code in (("AdditionalOptionalVote", "SA-VOTE-OPTIONAL"), ("AdditionalVote", "SA-VOTE-EXTRA"),
                                ("ControlVote", "SA-VOTE-CONTROL"), ("AdditionalVillainousChoice", "SA-VILLAIN-EXTRA"),
                                ("IgnoreEffectCost", "SA-IGNORE-COST"), ("ControlOpponentsSearchingLibrary", "SA-SEARCH-CONTROL"),
                                ("LethalDamageByPower", "SA-LETHAL-POWER")):
                    if k in keys:
                        out.add(code)
                if "IgnoreEffectCost" in keys:
                    out.add("ACT-OTHER-PLAYER")  # "that player may ...": whoever the effect binds
                if line.get("name") == "STCoolness":
                    out.add("MECH-COOLNESS")
                if line.get("name") == "ETBTappedDesc":
                    out.add("MECH-PLUMBING")  # Divine Purge: only words; the line that taps it is its ReplaceETB
                if any(k in keys for k in ("CanBlockAmount", "CanBlockAny")):
                    out.add("SA-BLOCK-EXTRA")
                if any(k in keys for k in ("DeclaresBlockers", "DeclaresAttackers")):
                    out.add("SA-DECLARES")
                if len(out) == n:
                    unknown.append("continuous static with no effect the mapper knows")
            elif m in STATIC_OF:
                out.add(STATIC_OF[m])
                if m == "CantTarget" and p.get("ValidTarget", p.get("Affected", "")).split(".")[0] in ("You", "Player", "Opponent"):
                    out.add("SA-PLAYER")
            else:
                unknown.append("static kind " + m)
        return out
    if cls == "replacement":
        if key == "Moved":
            if p.get("Destination") == "Battlefield":
                out.add("RP-ETB")
            else:
                out.add("RP-MOVE-ELSE")
        elif key in REPL_OF:
            out.add(REPL_OF[key])
        else:
            unknown.append("replacement kind " + key)
        if "Optional" in p:
            out.add("CH-OPT-REPLACE")
        return out
    unknown.append("line class " + cls)
    return out


TYPE_BASE = [("Land", "BASE-LAND"), ("Creature", "BASE-CREATURE"), ("Planeswalker", "BASE-PLANESWALKER"), ("Battle", "BASE-BATTLE"),
             ("Aura", "BASE-AURA"), ("Equipment", "BASE-EQUIPMENT"), ("Fortification", "BASE-EQUIPMENT"), ("Vehicle", "BASE-VEHICLE"),
             ("Mount", "BASE-VEHICLE"), ("Saga", "BASE-SAGA"), ("Class", "BASE-CLASS"), ("Case", "BASE-CASE"), ("Room", "BASE-ROOM"),
             ("Dungeon", "BASE-DUNGEON"), ("Attraction", "BASE-ATTRACTION"), ("Contraption", "BASE-CONTRAPTION"),
             ("Spacecraft", "BASE-SPACECRAFT"), ("Planet", "BASE-SPACECRAFT"), ("Instant", "BASE-SPELL"), ("Sorcery", "BASE-SPELL"),
             ("Artifact", "BASE-PERMANENT"), ("Enchantment", "BASE-PERMANENT"), ("Kindred", "BASE-PERMANENT"), ("Tribal", "BASE-PERMANENT")]
ALT = {"DoubleFaced": "FACE-TRANSFORM", "Modal": "FACE-MODAL", "Split": "FACE-SPLIT", "Adventure": "FACE-ADVENTURE", "Omen": "FACE-OMEN",
       "Flip": "FACE-FLIP", "Meld": "FACE-MELD", "Specialize": "FACE-SPECIALIZE", "Prepare": "FACE-PREPARE", "Vengeance": "FACE-VENGEANCE"}
# Card types Forge files as "variant" cards (CardRules.isVariant) that Arena's pool and lookup leave out
# (CardPool.describe, ForgeRuntime.lookup: only Contraptions and Attractions are taken from the variant cards).
EXCLUDED_TYPES = {"Plane": "Planechase plane", "Phenomenon": "Planechase phenomenon", "Scheme": "Archenemy scheme",
                  "Vanguard": "Vanguard avatar", "Conspiracy": "Conspiracy (draft-only)"}
STICKER = re.compile(r"\$\s*PutSticker\b|Mode\$\s*StickerPlaced\b|[.+]stickered")
API_QUESTIONS = {}


def forge_questions(src):
    """ApiType name -> the controller questions its effect class calls directly (SOURCE; indirect calls are not followed)."""
    game = os.path.join(src, "forge-game", "src", "main", "java", "forge", "game", "ability")
    text = open(os.path.join(game, "ApiType.java"), encoding="utf-8").read()
    out = {}
    for name, cls in re.findall(r"^\s*(\w+)\s*\((\w+)\.class", text, re.M):
        path = os.path.join(game, "effects", cls + ".java")
        if not os.path.exists(path):
            continue
        body = open(path, encoding="utf-8").read()
        m = re.search(r"class \w+ extends (\w+)", body)
        if m and m.group(1) != "SpellAbilityEffect":
            parent = os.path.join(game, "effects", m.group(1) + ".java")
            if os.path.exists(parent):
                body += open(parent, encoding="utf-8").read()
        qs = sorted(set(re.findall(r"getController\(\)\s*\.\s*((?:choose|confirm|order|reveal|vote|pay|announce|arrange|will|specify|play|notify|divide|pick|assign|declare|help)\w*)\(", body)))
        out[name] = qs
    return out


def edition_names(src):
    names = set()
    folder = os.path.join(src, "forge-gui", "res", "editions")
    for fn in os.listdir(folder):
        with open(os.path.join(folder, fn), encoding="utf-8", errors="replace") as fh:
            for line in fh:
                line = line.strip()
                if not line or line[0] in "[#" or "=" in line.split(" ")[0]:
                    continue
                m = re.match(r"^(?:\S+\s+)?(?:[A-Z]\s+)?(.+?)(?:\s+@.*|\s+\$\{.*|\s+\{.*)?$", line)
                if m:
                    names.add(m.group(1).split("|")[0].strip().lower())
                m2 = re.match(r"^\S+\s+[A-Z]\s+(.+?)(?:\s+@.*)?$", line)
                if m2:
                    names.add(m2.group(1).split("|")[0].strip().lower())
    return names


def raw_text(src, rec):
    sub = "cardsfolder" if rec["kind"] == "card" else "tokenscripts"
    base = os.path.join(src, "forge-gui", "res", sub)
    path = os.path.join(base, rec["folder"], rec["script"] + ".txt") if rec["kind"] == "card" else os.path.join(base, rec["script"] + ".txt")
    if not os.path.exists(path):
        path = os.path.join(base, rec["script"] + ".txt")
    with open(path, encoding="utf-8", errors="replace") as fh:
        return fh.read()


NOTES = {}


def main():
    src, out = sys.argv[1], sys.argv[2]
    extra = sys.argv[3] if len(sys.argv) > 3 else None
    here = os.path.dirname(os.path.abspath(__file__))
    notes_path = os.path.join(here, "group-notes.json")
    if os.path.exists(notes_path):
        NOTES.update(json.load(open(notes_path, encoding="utf-8")))
    # Gate 9 Batch 0: group-notes.json's "_screen" corrects a group's screen
    # column once its piece is built (the defaults above predate specs 0185/0186).
    screen_fixes = {k: v for k, v in NOTES.pop("_screen", {}).items() if not k.startswith("_")}
    for code, fix in screen_fixes.items():
        if code not in G:
            sys.exit(f"group-notes.json _screen names an unknown group: {code}")
        for key, value in fix.items():
            field = {"questionOrWindow": "ask", "marksOrState": "marks", "report": "report", "arrow": "arrow"}.get(key)
            if field is None:
                sys.exit(f"group-notes.json _screen {code}: unknown screen field {key}")
            G[code][field] = value
    API_QUESTIONS.update(forge_questions(src))
    lab_path = os.path.join(here, "..", "..", "docs", "testing", "mechanics-lab-status.json")
    lab = json.load(open(lab_path, encoding="utf-8"))["cards"] if os.path.exists(lab_path) else {}
    lab_seen = collections.Counter()
    mine = open(os.path.abspath(__file__), encoding="utf-8").read()
    pop_src = os.path.join(here, "population.py")
    read_names = {"AB", "SP", "DB", "ST", "Cost", "UnlessCost", "Mode", "Event"} | set(re.findall(r'"([A-Za-z]\w*)"', mine))
    not_read = collections.defaultdict(collections.Counter)
    printed = edition_names(src)
    members = collections.defaultdict(list)
    status_count = collections.Counter()
    status_faces = collections.Counter()
    unknown_patterns = collections.Counter()
    unknown_cards, unsupported, excluded = [], [], collections.defaultdict(list)
    no_printing = []
    planar_on_deck_cards = []
    behaviours = 0
    kinds = collections.Counter()
    granted_kw, counter_kinds = collections.Counter(), collections.Counter()
    reg = open(os.path.join(out, "coverage-register.jsonl"), "w", encoding="utf-8", newline="\n")
    unk = open(os.path.join(out, "unknown-lines.jsonl"), "w", encoding="utf-8", newline="\n")
    records = [json.loads(raw) for raw in open(os.path.join(out, "population.jsonl"), encoding="utf-8")]
    by_name = {}
    for rec in records:
        for face in rec["faces"]:
            if face["name"] and "copyFaceFrom" not in face:
                by_name.setdefault(face["name"], face)
    if True:
        for rec in records:
            for i, face in enumerate(rec["faces"]):
                source = by_name.get(face.get("copyFaceFrom"))
                if source is not None:
                    rec["faces"][i] = dict(source, section=face["section"], copiedFrom=face["copyFaceFrom"])
            kinds[rec["kind"]] += 1
            card_groups, card_unknown, faces_out = set(), [], []
            types_all = set()
            for face in rec["faces"]:
                types = set((face["types"] or "").split())
                types_all |= types
                fgroups = set()
                if rec["kind"] == "token":
                    fgroups.add("BASE-TOKEN")
                placed = False
                for t, code in TYPE_BASE:
                    if t in types:
                        fgroups.add(code)
                        placed = True
                if not placed and not (types & set(EXCLUDED_TYPES)) and "Stickers" not in types:
                    card_unknown.append("card type line: " + str(face["types"]))
                lines_out = []
                for line in face["lines"]:
                    if line["cls"] == "value":
                        continue
                    for k in line.get("keys", "").split():
                        if k not in read_names:
                            not_read[line["cls"]][k] += 1
                    lu = []
                    codes = line_groups(line, types, lu)
                    if rec["kind"] == "card" and not types & set(EXCLUDED_TYPES):
                        # Gate 9: on a card a deck may hold, with no planar deck, these do nothing (played in
                        # scripts/check-worked-cards.py); the same effects on planes stay with the Planechase groups.
                        idle = {c for c in codes if c in IDLE_OF} | ({"RP-UNSET-PLANAR"} & codes if line["key"] == "Planeswalk" else set())
                        if idle:
                            planar_on_deck_cards.append(face["name"])
                            codes = (codes - idle) | {"MECH-PLANAR-IDLE"}
                    behaviours += 1
                    p = line.get("p", {})
                    for field in ("KW", "Keywords", "AddKeyword"):
                        if field in p:
                            for k in p[field].split("&"):
                                granted_kw[k.strip().split(":")[0]] += 1
                    if "CounterType" in p:
                        counter_kinds[p["CounterType"]] += 1
                    if lu:
                        for u in lu:
                            unknown_patterns[u.split(":")[0] if u.startswith("unclassified") else u] += 1
                            unk.write(json.dumps({"script": rec["script"], "face": face["name"], "line": line["src"] + ":" + line["key"],
                                                  "why": u}, ensure_ascii=False) + "\n")
                        card_unknown += lu
                    fgroups |= codes
                    lines_out.append({"line": (line["src"] if line["src"] != "SVar" else "SVar " + str(line.get("name"))) + ":" + line["cls"] + ":" + line["key"],
                                      "groups": sorted(codes)})
                faces_out.append({"name": face["name"], "types": face["types"], "section": face["section"], "groups": sorted(fgroups),
                                  "behaviours": lines_out})
                card_groups |= fgroups
            if rec.get("altMode"):
                code = ALT.get(rec["altMode"])
                if code:
                    card_groups.add(code)
                else:
                    card_unknown.append("alternate mode " + rec["altMode"])
            if rec.get("variants"):
                card_groups.add("FACE-VARIANT")
            name = rec["faces"][0]["name"] or rec["script"]
            reason, status = None, "accounted"
            ex = [EXCLUDED_TYPES[t] for t in EXCLUDED_TYPES if t in types_all]
            text = raw_text(src, rec) if (rec["kind"] == "card") else ""
            if ex:
                status, reason = "excluded", ex[0] + ": Forge files it as a variant card; Arena's pool and lookup take only Contraptions and Attractions from those, so it cannot be in an Open Format deck"
                excluded[ex[0]].append(name)
            elif "Stickers" in types_all:
                status, reason = "unsupported", "sticker sheet: Arena refuses sticker decks today (spec 0129); in Phase 12 scope by Decision 2"
                unsupported.append({"name": name, "reason": reason})
            elif rec["kind"] == "card" and STICKER.search(text):
                status, reason = "unsupported", "uses stickers: refused at import (ForgeRuntime.Resolution.usesStickers, spec 0129); in Phase 12 scope by Decision 2"
                unsupported.append({"name": name, "reason": reason})
            elif card_unknown:
                status, reason = "unknown", "; ".join(sorted(set(card_unknown)))[:400]
                unknown_cards.append({"name": name, "why": sorted(set(card_unknown))})
                for u in set(card_unknown):
                    if u.startswith(("card type line", "alternate mode")):
                        unknown_patterns[u.split(":")[0]] += 1
            flags = []
            if rec["kind"] == "card":
                names = [f["name"] for f in rec["faces"] if f["name"]]
                joined = " // ".join(names[:2]).lower()
                if not any(n.lower() in printed for n in names) and joined not in printed:
                    flags.append("noPrintingFound")
                    no_printing.append(name)
                if status == "accounted" and any(c.startswith("MECH:") and c[5:] in PLANAR_APIS or c == "TR-PLANAR" for c in card_groups):
                    status = "unknown"
                    reason = "a deck card with a Planechase or Archenemy effect: what it does in a normal two-player game is not established"
                    unknown_cards.append({"name": name, "why": [reason]})
                    unknown_patterns["Planechase or Archenemy effect on a deck card"] += 1
                if "MECH-PLANAR-IDLE" in card_groups:
                    flags.append("planechaseOnlyEffectOnDeckCard")
                if rec["folder"] == "rebalanced":
                    flags.append("digitalRebalanced")
            status_count[(rec["kind"], status)] += 1
            status_faces[(rec["kind"], status)] += len(rec["faces"])
            for code in card_groups:
                members[code].append((rec["kind"], status, name))
            row = {"script": rec["script"], "kind": rec["kind"], "name": name, "altMode": rec.get("altMode"), "status": status,
                   "groups": sorted(card_groups), "faces": faces_out, "machineChecked": False, "seenOnScreen": False}
            if reason:
                row["reason"] = reason
            for f in rec["faces"]:
                if f["name"] in lab:
                    row["mechanicsLab"] = lab[f["name"]].get("result")
                    lab_seen[row["mechanicsLab"]] += 1
            if flags:
                row["flags"] = flags
            reg.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")
    reg.close()
    unk.close()

    # group ids, stable by order of definition then by name for the on-demand ones
    static_codes = [c for c in G if ":" not in c and c not in LATE]
    dynamic = sorted(c for c in G if ":" in c)
    ids = {c: "BG-%03d" % (i + 1) for i, c in enumerate(static_codes + dynamic + LATE)}
    rows = []
    for code in static_codes + dynamic + LATE:
        ms = members.get(code, [])
        cards = [m for m in ms if m[0] == "card"]
        acc = [m[2] for m in cards if m[1] == "accounted"]
        pool = acc or [m[2] for m in ms]
        step = max(1, len(pool) // 5)
        rows.append({"id": ids[code], "code": code, "name": G[code]["name"],
                     "screen": {"questionOrWindow": G[code]["ask"], "marksOrState": G[code]["marks"], "report": G[code]["report"],
                                "arrow": G[code]["arrow"]},
                     "cardScripts": len(cards), "tokenScripts": len(ms) - len(cards),
                     "byStatus": dict(collections.Counter(m[1] for m in cards)),
                     "examples": pool[::step][:5]})
    used = [r for r in rows if r["cardScripts"] + r["tokenScripts"] > 0]
    by_size = sorted(used, key=lambda r: (-(r["cardScripts"] + r["tokenScripts"]), r["id"]))
    for r in by_size[:15]:
        r["note"] = NOTES.get(r["code"], "Among the 15 biggest groups: must be split by spot checks before it is called proven (Decision 8).")
    for r in by_size[-15:]:
        r["note"] = NOTES.get(r["code"], "Among the 15 smallest groups (%d script%s: %s). Look at it by hand; it may fold into a neighbouring group once seen on screen, or stay alone."
                              % (r["cardScripts"] + r["tokenScripts"], "" if r["cardScripts"] + r["tokenScripts"] == 1 else "s", ", ".join(r["examples"])))
    for r in rows:
        if "note" not in r and r["code"] in NOTES:
            r["note"] = NOTES[r["code"]]
    groups_doc = {"what": "Behaviour groups for the Phase 12 coverage register: groups by what the game screen has to do. Made by scripts/phase12/groups.py; do not edit by hand.",
                  "labels": "Card-to-group mapping: RUN (program over every script). Screen pieces: SOURCE where they name a worker question or snapshot field, THINK as to whether that piece is what a player needs; nothing here was seen on screen.",
                  "groupCount": len(rows), "groupsWithCards": len(used), "emptyGroups": [r["id"] + " " + r["name"] for r in rows if r not in used],
                  "groups": rows}
    total_cards = kinds["card"]
    sc = {"%s/%s" % k: v for k, v in sorted(status_count.items())}
    summary = {
        "what": "Coverage register summary, made by scripts/phase12/groups.py from the pinned Forge card scripts (forge-2.0.16, 583714b8).",
        "labels": "Counts: RUN. Reasons for excluded and unsupported: SOURCE (Forge CardRules.isVariant; Arena CardPool.describe, ForgeRuntime.lookup and Resolution.usesStickers).",
        "meaning": {"accounted": "every rules line of the script was placed in at least one behaviour group; says nothing about playing correctly",
                    "unknown": "at least one line could not be placed; listed, never counted as passing",
                    "unsupported": "Forge has the card and Arena refuses it today",
                    "excluded": "cannot be in an Open Format two-player deck",
                    "machineChecked": 0, "seenOnScreen": 0},
        "scripts": dict(kinds), "scriptsTotal": sum(kinds.values()),
        "faces": {"card": sum(v for (k, s), v in status_faces.items() if k == "card"), "token": sum(v for (k, s), v in status_faces.items() if k == "token")},
        "statusByKind": sc,
        "cardScripts": {s: status_count[("card", s)] for s in ("accounted", "unknown", "unsupported", "excluded")},
        "tokenScripts": {s: status_count[("token", s)] for s in ("accounted", "unknown", "unsupported", "excluded")},
        "cardFacesByStatus": {s: status_faces[("card", s)] for s in ("accounted", "unknown", "unsupported", "excluded")},
        "reconciles": sum(status_count.values()) == sum(kinds.values()),
        "behaviourLines": behaviours, "groups": len(rows), "groupsWithCards": len(used),
        "unknownPatterns": dict(unknown_patterns.most_common()),
        "unknownCards": unknown_cards if len(unknown_cards) <= 400 else {"count": len(unknown_cards), "fullList": "local/notes/phase-12/register/unknown-lines.jsonl"},
        "unsupported": unsupported,
        "excluded": {k: {"count": len(v), "examples": v[:5]} for k, v in excluded.items()},
        "flags": {"noPrintingFound": {"count": len(no_printing), "meaning": "THINK: no edition file lists this name, so Forge may not load it into its card pool; not checked against a running Forge", "names": no_printing[:60]},
                  "planechaseOnlyEffectOnDeckCard": {"count": len(set(planar_on_deck_cards)), "meaning": "a card that can be in a deck but has a Planechase effect; with no planar deck that part does nothing (group MECH-PLANAR-IDLE, played in scripts/check-worked-cards.py)", "names": sorted(set(planar_on_deck_cards))}},
        "mechanicsLabStatusEntries": {"note": "cards with their own entry in docs/testing/mechanics-lab-status.json, by that file's result; not counted as machineChecked until each is matched to a behaviour group", "byResult": dict(lab_seen)},
        "parametersTheMapperDoesNotRead": {"meaning": "script parameter names on behaviour lines that groups.py never looks at, with line counts; a limit of the method (top 40 per line class)",
                                           **{cls: dict(c.most_common(40)) for cls, c in not_read.items()},
                                           "distinct": {cls: len(c) for cls, c in not_read.items()}},
        "grantedKeywordsTop": dict(granted_kw.most_common(60)), "counterKindsTop": dict(counter_kinds.most_common(60)),
        "counterKindsDistinct": len(counter_kinds),
    }
    for folder in filter(None, (out, extra)):
        os.makedirs(folder, exist_ok=True)
        for fn, doc in (("behaviour-groups.json", groups_doc), ("coverage-summary.json", summary)):
            with open(os.path.join(folder, fn), "w", encoding="utf-8", newline="\n") as fh:
                json.dump(doc, fh, indent=1, ensure_ascii=False)
                fh.write("\n")
    print(json.dumps({"scripts": summary["scripts"], "cardScripts": summary["cardScripts"], "tokenScripts": summary["tokenScripts"],
                      "groups": len(rows), "groupsWithCards": len(used), "reconciles": summary["reconciles"],
                      "unknownPatterns": dict(unknown_patterns.most_common(40)), "noPrinting": len(no_printing),
                      "planar": len(set(planar_on_deck_cards)), "unsupported": len(unsupported)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
