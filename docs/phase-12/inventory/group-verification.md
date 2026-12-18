# Gate 9: behaviour groups checked (generated)

Made by `scripts/phase12/evidence.py` from `docs/phase-12/register/group-evidence/batch-N.json` (Phase 12 Decisions 8, 66 and 67). Do not edit by hand.

**400 groups:** 380 verified, 5 defects, 15 with an owner's disposition, 0 open. Machine PASS 380 (FAIL 6); seen on screen 385 (367 live, 18 replay).

**Cards** (accounted, from the card-to-group register): 33903 of 33966 verified (a card counts only when all its groups are).

| Batch | Families | Stack | Groups | Machine PASS | Seen | Verified |
|---|---|---|---|---|---|---|
| 1 | BASE FACE COST SPELL ACT KW | B (8081) | 77 | 76 | 77 | 76 |
| 2 | TGT CH TR | C (8082) | 60 | 59 | 59 | 59 |
| 3 | EF | D (8083) | 76 | 76 | 76 | 76 |
| 4 | SA RP ST CNT DUR GRANT | E (8084) | 74 | 71 | 73 | 71 |
| 5 | ZM ZMALL MECH | B (8081), in turns with batch 1 | 113 | 98 | 100 | 98 |

| Family | Groups | Machine PASS | Seen | Verified |
|---|---|---|---|---|
| ACT | 3 | 2 | 3 | 2 |
| BASE | 18 | 18 | 18 | 18 |
| CH | 28 | 28 | 28 | 28 |
| CNT | 8 | 8 | 8 | 8 |
| COST | 16 | 16 | 16 | 16 |
| DUR | 5 | 5 | 5 | 5 |
| EF | 76 | 76 | 76 | 76 |
| FACE | 11 | 11 | 11 | 11 |
| GRANT | 2 | 2 | 2 | 2 |
| KW | 28 | 28 | 28 | 28 |
| MECH | 38 | 30 | 31 | 30 |
| RP | 14 | 14 | 14 | 14 |
| SA | 32 | 30 | 32 | 30 |
| SPELL | 1 | 1 | 1 | 1 |
| ST | 13 | 12 | 12 | 12 |
| TGT | 10 | 10 | 10 | 10 |
| TR | 22 | 21 | 21 | 21 |
| ZM | 46 | 41 | 42 | 41 |
| ZMALL | 29 | 27 | 27 | 27 |

## Every group

| Group | Code | Name | Batch | Machine | Lab / e2e | Screen | Representative | State | Proposed |
|---|---|---|---|---|---|---|---|---|---|
| BG-001 | BASE-LAND | Play a land | 1 | PASS | groups-1 | SEEN (live) | Forest | verified |  |
| BG-002 | BASE-CREATURE | Creature on the board: cast, attack, block, deal and take combat damage | 1 | PASS | groups-1 | SEEN (live) | Isamaru, Hound of Konda | verified |  |
| BG-003 | BASE-PERMANENT | Artifact or enchantment that is cast and stays on the board | 1 | PASS | groups-1 | SEEN (live) | Blood Moon | verified |  |
| BG-004 | BASE-SPELL | Instant or sorcery: cast, sits on the stack, resolves, goes to the graveyard | 1 | PASS | groups-1 | SEEN (live) | Fog | verified |  |
| BG-005 | BASE-PLANESWALKER | Planeswalker: loyalty counters, one loyalty ability a turn, can be attacked | 1 | PASS | groups-1 | SEEN (live) | Narset, Parter of Veils | verified |  |
| BG-006 | BASE-BATTLE | Battle: defense counters, a protector, can be attacked | 1 | PASS | groups-1 | SEEN (live) | Invasion of Zendikar | verified |  |
| BG-007 | BASE-AURA | Aura: choose what it enchants as it is cast, shown attached | 1 | PASS | groups-1 | SEEN (live) | Pacifism | verified |  |
| BG-008 | BASE-EQUIPMENT | Equipment or Fortification: equip moves it onto a creature or land | 1 | PASS | groups-1 | SEEN (live) | Bonesplitter | verified |  |
| BG-009 | BASE-VEHICLE | Vehicle or Mount: tap creatures to crew or saddle it | 1 | PASS | groups-1 | SEEN (live) | Smuggler's Copter | verified |  |
| BG-010 | BASE-SAGA | Saga: lore counters and chapter abilities | 1 | PASS | groups-1 | SEEN (live) | History of Benalia | verified |  |
| BG-011 | BASE-CLASS | Class: level-up ability, level 2 and 3 text switches on | 1 | PASS | groups-1 | SEEN (live) | Ranger Class | verified |  |
| BG-012 | BASE-CASE | Case: 'to solve' condition and a solved state | 1 | PASS | groups-1 | SEEN (live) | Case of the Locked Hothouse | verified |  |
| BG-013 | BASE-ROOM | Room: two doors, unlock a door | 1 | PASS | groups-1 | SEEN (live) | Dollmaker's Shop | verified |  |
| BG-014 | BASE-DUNGEON | Dungeon card: not in a deck, entered by venturing | 1 | PASS | groups-1 | SEEN (live) | Lost Mine of Phandelver | verified |  |
| BG-015 | BASE-ATTRACTION | Attraction: its own deck, opened and visited by die roll | 1 | PASS | groups-1 | SEEN (live) | Clown Extruder | verified |  |
| BG-016 | BASE-CONTRAPTION | Contraption: its own deck, assembled onto sprockets and cranked | 1 | PASS | groups-1 | SEEN (live) | Dispatch Dispensary | verified |  |
| BG-017 | BASE-SPACECRAFT | Spacecraft or Planet: station it with creatures, abilities switch on at charge levels | 1 | PASS | groups-1 | SEEN (live) | Atmospheric Greenhouse | verified |  |
| BG-018 | BASE-TOKEN | Token script: an object another card creates | 1 | PASS | board-data | SEEN (live) |  | verified | indirect-showable |
| BG-019 | FACE-TRANSFORM | Two-faced card that transforms (front and back on one card) | 1 | PASS | groups-1 | SEEN (live) | Delver of Secrets | verified |  |
| BG-020 | FACE-MODAL | Modal two-faced card: choose which face to cast or play | 1 | PASS | groups-1 | SEEN (live) | Bala Ged Recovery | verified |  |
| BG-021 | FACE-SPLIT | Split card: choose a half (or both, with fuse) | 1 | PASS | groups-1 | SEEN (live) | Wear | verified |  |
| BG-022 | FACE-ADVENTURE | Adventure card: cast the adventure, then the creature from exile | 1 | PASS | groups-1 | SEEN (live) | Bonecrusher Giant | verified |  |
| BG-023 | FACE-OMEN | Omen card: cast the omen half, it is shuffled into the library | 1 | PASS | groups-1 | SEEN (live) | Dirgur Island Dragon | verified |  |
| BG-024 | FACE-FLIP | Flip card (Kamigawa): turns upside down to its other half | 1 | PASS | groups-1 | SEEN (live) | Bushi Tenderfoot | verified |  |
| BG-025 | FACE-MELD | Meld pair: two cards become one oversized permanent | 1 | PASS | groups-1 | SEEN (live) | Gisela, the Broken Blade | verified |  |
| BG-026 | FACE-SPECIALIZE | Specialize (digital): becomes one of five colour versions | 1 | PASS | groups-1 | SEEN (live) | Skanos, Dragon Vassal | verified |  |
| BG-027 | FACE-PREPARE | Prepare card: becomes prepared, then its spell half may be cast as a copy | 1 | PASS | groups-1 | SEEN (live) | Studious First-Year | verified |  |
| BG-028 | FACE-VENGEANCE | Vengeance card: second half cast only from the graveyard | 1 | PASS | groups-1 | SEEN (live) | Hela, Mistress of Darkness | verified |  |
| BG-029 | FACE-VARIANT | Printing changes what the card does (Forge functional variants) | 1 | PASS | groups-1 | SEEN (live) | Spider-Man, Web-Slinger | verified | indirect-showable |
| BG-030 | TGT-PERM-1 | Choose one target permanent on the board | 2 | PASS | groups-2 | SEEN (live) | Giant Growth | verified |  |
| BG-031 | TGT-PERM-N | Choose a fixed number (2+) of target permanents | 2 | PASS | groups-2 | SEEN (live) | Curtains' Call | verified |  |
| BG-032 | TGT-UPTO | Choose 'up to' N targets (zero allowed) | 2 | PASS | groups-2 | SEEN (live) | Amphin Mutineer | verified |  |
| BG-033 | TGT-VARIABLE | Choose a variable number of targets (X, or one for each ...) | 2 | PASS | groups-2 | SEEN (live) | Fireball | verified |  |
| BG-034 | TGT-PLAYER | Choose a target player or opponent | 2 | PASS | groups-2 | SEEN (live) | Thoughtseize | verified |  |
| BG-035 | TGT-ANY | Choose a target that may be a permanent or a player ('any target') | 2 | PASS | groups-2 | SEEN (live) | Flame Jab | verified |  |
| BG-036 | TGT-STACK | Choose a target spell or ability on the stack | 2 | PASS | groups-2 | SEEN (live) | Counterspell | verified |  |
| BG-037 | TGT-ZONECARD | Choose a target card in a graveyard or in exile | 2 | PASS | groups-2 | SEEN (live) | Reanimate | verified |  |
| BG-038 | TGT-DIVIDE | Divide an amount among the targets as you choose | 2 | PASS | groups-2 | SEEN (live) | Arc Lightning | verified |  |
| BG-039 | TGT-RELATION | Targets with a rule between them (different controllers, one per player, no repeats) | 2 | PASS | groups-2 | SEEN (live) | Run Away Together | verified |  |
| BG-040 | CH-MODE-ONE | Modal: choose one mode | 2 | PASS | groups-2 | SEEN (live) | Izzet Charm | verified |  |
| BG-041 | CH-MODE-MANY | Modal: choose two or more, 'one or more', or 'up to' modes | 2 | PASS | groups-2 | SEEN (live) | Cryptic Command | verified |  |
| BG-042 | CH-OPTIONAL | 'You may' on an effect: yes or no as it resolves | 2 | PASS | groups-2 | SEEN (live) | Ebony Fly | verified |  |
| BG-043 | CH-OPT-TRIGGER | Optional trigger: yes or no | 2 | PASS | groups-2 | SEEN (live) | Curiosity | verified |  |
| BG-044 | CH-OPT-REPLACE | Optional replacement: apply it or not | 2 | PASS | groups-2 | SEEN (live) | Obstinate Familiar | verified |  |
| BG-045 | CH-UNLESS-PAY | 'Unless you pay': pay a cost or the effect happens | 2 | PASS | groups-2 | SEEN (live) | Make Disappear | verified |  |
| BG-046 | CH-ANNOUNCE | Announce a number (X, times, targets) before paying | 2 | PASS | groups-2 | SEEN (live) | Taste of Paradise | verified |  |
| BG-047 | CH-CARD | Choose a card or permanent that is not a target | 2 | PASS | groups-2 | SEEN (live) | Clone | verified |  |
| BG-048 | CH-COLOR | Choose a colour | 2 | PASS | groups-2 | SEEN (live) | Voice of All | verified |  |
| BG-049 | CH-TYPE | Choose a card type or creature type | 2 | PASS | groups-2 | SEEN (live) | Adaptive Automaton | verified |  |
| BG-050 | CH-NAME | Name a card | 2 | PASS | groups-2 | SEEN (live) | Pithing Needle | verified |  |
| BG-051 | CH-NUMBER | Choose a number | 2 | PASS | groups-2 | SEEN (live) | Harnessed Lightning | verified |  |
| BG-052 | CH-PLAYER | Choose a player (not a target) | 2 | PASS | groups-2 | SEEN (live) | Sylvan Offering | verified |  |
| BG-053 | CH-GENERIC | Choose one of several written options | 2 | PASS | groups-2 | SEEN (live) | Mind Bend | verified |  |
| BG-054 | CH-SOURCE | Choose a source of damage | 2 | PASS | groups-2 | SEEN (live) | Harm's Way | verified |  |
| BG-055 | CH-DIRECTION | Choose left or right | 2 | PASS | groups-2 | SEEN (live) | Order of Succession | verified |  |
| BG-056 | CH-EVENODD | Choose odd or even | 2 | PASS | groups-2 | SEEN (live) | Extinction Event | verified |  |
| BG-057 | CH-VOTE | Vote (each player chooses) | 2 | PASS | groups-2 | SEEN (live) | Council's Judgment | verified |  |
| BG-058 | CH-PILES | Separate cards into piles, a player chooses a pile | 2 | PASS | groups-2 | SEEN (live) | Fact or Fiction | verified |  |
| BG-059 | CH-CLASH | Clash: both reveal the top card, each may put it on the bottom | 2 | PASS | groups-2 | SEEN (live) | Lash Out | verified |  |
| BG-060 | CH-COIN | Flip a coin (may call heads or tails) | 2 | PASS | groups-2 | SEEN (live) | Stitch in Time | verified |  |
| BG-061 | CH-DICE | Roll dice (results, rerolls, modifiers) | 2 | PASS | groups-2 | SEEN (live) | Ebony Fly | verified |  |
| BG-062 | CH-BID | Bid life | 2 | PASS | groups-2 | SEEN (live) | Pain's Reward | verified |  |
| BG-063 | CH-VILLAIN | Villainous choice: an opponent picks one of two outcomes | 2 | PASS | groups-2 | SEEN (live) | This Is How It Ends | verified |  |
| BG-064 | CH-RANDOM | Something chosen at random (no question; the result must be shown) | 2 | PASS | groups-2 | SEEN (live) | Burning Inquiry | verified |  |
| BG-065 | CH-OTHER-CHOOSER | A player other than the controller makes the choice | 2 | PASS | groups-2 | SEEN (live) | Karn Liberated | verified |  |
| BG-066 | CH-PROTECTION | Choose what to gain protection from | 2 | PASS | groups-2 | SEEN (live) | Mother of Runes | verified |  |
| BG-067 | CH-KEYWORD | Choose which keyword a creature gains | 2 | PASS | groups-2 | SEEN (live) | Alchemist's Gift | verified |  |
| BG-068 | COST-TAP | Activated ability paid by tapping itself | 1 | PASS | groups-1 | SEEN (live) | Millstone | verified |  |
| BG-069 | COST-UNTAP | Activated ability paid by untapping itself | 1 | PASS | groups-1 | SEEN (live) | Patrol Signaler | verified |  |
| BG-070 | COST-MANA | Activated ability paid with mana | 1 | PASS | groups-1 | SEEN (live) | River Boa | verified |  |
| BG-071 | COST-X | A cost with X in it: choose X, then pay | 1 | PASS | groups-1 | SEEN (live) | Polukranos, World Eater | verified |  |
| BG-072 | COST-SAC | Sacrifice as a cost | 1 | PASS | groups-1 | SEEN (live) | Village Rites | verified |  |
| BG-073 | COST-DISCARD | Discard as a cost | 1 | PASS | groups-1 | SEEN (live) | Tormenting Voice | verified |  |
| BG-074 | COST-LIFE | Pay life as a cost | 1 | PASS | groups-1 | SEEN (live) | Call of the Ring | verified |  |
| BG-075 | COST-EXILE | Exile cards as a cost (from the board, hand, graveyard, library or stack) | 1 | PASS | groups-1 | SEEN (live) | Agent of Kotis | verified |  |
| BG-076 | COST-COUNTERS | Remove or add counters as a cost | 1 | PASS | groups-1 | SEEN (live) | Pentad Prism | verified |  |
| BG-077 | COST-TAP-OTHERS | Tap or untap other permanents as a cost | 1 | PASS | groups-1 | SEEN (live) | Heritage Druid | verified |  |
| BG-078 | COST-RETURN | Return a permanent to hand as a cost | 1 | PASS | groups-1 | SEEN (live) | Attunement | verified |  |
| BG-079 | COST-REVEAL | Reveal cards as a cost | 1 | PASS | groups-1 | SEEN (live) | Living Destiny | verified |  |
| BG-080 | COST-ENERGY | Pay energy as a cost | 1 | PASS | groups-1 | SEEN (live) | Aether Hub | verified |  |
| BG-081 | COST-LIBRARY | Mill, draw or put cards into the library as a cost | 1 | PASS | groups-1 | SEEN (live) | Deranged Assistant | verified |  |
| BG-082 | COST-NAMED | A named-mechanic cost: collect evidence, waterbend, blight, behold, exert, unattach, roll dice, choose a creature type | 1 | PASS | groups-1 | SEEN (live) | Dawnhand Dissident | verified |  |
| BG-083 | COST-FREE | An ability with a cost of zero | 1 | PASS | groups-1 | SEEN (live) | Blinking Spirit | verified |  |
| BG-084 | SPELL-EXTRA-COST | Spell with a non-mana cost written into it (sacrifice, discard, life...): the cast button must name it | 1 | PASS | agent-of-kotis | SEEN (live) | Village Rites | verified |  |
| BG-085 | ACT-ZONE | Ability used from a zone other than the board (hand, graveyard, exile, command) | 1 | PASS | agent-of-kotis | SEEN (live) | Agent of Kotis | verified |  |
| BG-086 | ACT-LIMIT | Ability with a use limit or timing rule (once a turn, sorcery speed, your turn only) | 1 | PASS | groups-1 | SEEN (live) | Aerial Doombot | verified |  |
| BG-087 | EF-DRAW | Draw cards | 3 | PASS | groups-3 | SEEN (live) | Divination | verified |  |
| BG-088 | EF-DISCARD-CHOOSE | Discard: the discarding player chooses | 3 | PASS | groups-3 | SEEN (live) | Mind Rot | verified |  |
| BG-089 | EF-DISCARD-LOOK | Discard: another player looks at the hand and chooses | 3 | PASS | groups-3 | SEEN (live) | Thoughtseize | verified |  |
| BG-090 | EF-DISCARD-RANDOM | Discard at random | 3 | PASS | groups-3 | SEEN (live) | Burning Inquiry | verified |  |
| BG-091 | EF-DISCARD-ALL | Discard a whole hand or a defined card | 3 | PASS | groups-3 | SEEN (live) | One with Nothing | verified |  |
| BG-092 | EF-DISCARD-UNLESS | Discard unless a card of a type is discarded | 3 | PASS | groups-3 | SEEN (live) | Thirst for Knowledge | verified |  |
| BG-093 | EF-MILL | Mill cards | 3 | PASS | groups-3 | SEEN (live) | Millstone | verified |  |
| BG-094 | EF-LOOK-TOP | Look at or reveal top cards and choose where they go | 3 | PASS | groups-3 | SEEN (live) | Impulse | verified |  |
| BG-095 | EF-DIG-UNTIL | Reveal cards from the top until one fits | 3 | PASS | groups-3 | SEEN (live) | Abundant Harvest | verified |  |
| BG-096 | EF-SCRY | Scry | 3 | PASS | groups-3 | SEEN (live) | Preordain | verified |  |
| BG-097 | EF-SURVEIL | Surveil | 3 | PASS | groups-3 | SEEN (live) | Consider | verified |  |
| BG-098 | EF-REORDER | Put cards back in an order you choose | 3 | PASS | groups-3 | SEEN (live) | Ponder | verified |  |
| BG-099 | EF-REVEAL | Reveal cards or a hand | 3 | PASS | groups-3 | SEEN (live) | Armored Kincaller | verified |  |
| BG-100 | EF-SHUFFLE | Shuffle a library | 3 | PASS | groups-3 | SEEN (live) | Elixir of Immortality | verified |  |
| BG-101 | EF-SEARCH | Search a hidden zone and choose cards | 3 | PASS | groups-3 | SEEN (live) | Demonic Tutor | verified |  |
| BG-102 | EF-TOKEN | Create tokens | 3 | PASS | groups-3 | SEEN (live) | History of Benalia | verified |  |
| BG-103 | EF-COPY-PERM | Create a token copy of a permanent | 3 | PASS | groups-3 | SEEN (live) | Cackling Counterpart | verified |  |
| BG-104 | EF-CLONE | A permanent becomes a copy of another | 3 | PASS | groups-3 | SEEN (live) | Clone | verified |  |
| BG-105 | EF-COPY-SPELL | Copy a spell or ability on the stack (may choose new targets) | 3 | PASS | groups-3 | SEEN (live) | Twincast | verified |  |
| BG-106 | EF-COUNTERSPELL | Counter a spell or ability | 3 | PASS | groups-3 | SEEN (live) | Counterspell | verified |  |
| BG-107 | EF-RETARGET | Change the targets of a spell or ability | 3 | PASS | groups-3 | SEEN (live) | Spellskite | verified |  |
| BG-108 | EF-PLAY | Cast or play a card from an effect (often free, often from another zone) | 3 | PASS | groups-3 | SEEN (live) | Invoke Calamity | verified |  |
| BG-109 | EF-EFFECT | A lasting effect with no permanent behind it (lives in the command zone) | 3 | PASS | groups-3 | SEEN (live) | Angel's Grace | verified | partial-backlog |
| BG-110 | EF-DELAYED | Sets up a delayed trigger ('at the beginning of the next end step...') | 3 | PASS | groups-3 | SEEN (live) | Blessed Wine | verified | indirect-showable |
| BG-111 | EF-REFLEXIVE | 'When you do' follow-up trigger | 3 | PASS | groups-3 | SEEN (live) | Hypothesizzle | verified |  |
| BG-112 | EF-COUNTERS-PUT | Put counters on a permanent or player | 3 | PASS | groups-3 | SEEN (live) | Harnessed Lightning | verified |  |
| BG-113 | EF-COUNTERS-ALL | Put or remove counters on everything of a kind | 3 | PASS | groups-3 | SEEN (live) | Basri's Solidarity | verified |  |
| BG-114 | EF-COUNTERS-REMOVE | Remove counters | 3 | PASS | groups-3 | SEEN (live) | Price of Betrayal | verified |  |
| BG-115 | EF-COUNTERS-MOVE | Move counters between permanents | 3 | PASS | groups-3 | SEEN (live) | Fate Transfer | verified |  |
| BG-116 | EF-COUNTERS-MULTIPLY | Double or multiply counters | 3 | PASS | groups-3 | SEEN (live) | Invigorating Surge | verified |  |
| BG-117 | EF-PROLIFERATE | Proliferate: choose any number of permanents and players with counters | 3 | PASS | groups-3 | SEEN (live) | Contagion Clasp | verified |  |
| BG-118 | EF-TIMETRAVEL | Time travel: add or remove a time counter on each chosen card | 3 | PASS | groups-3 | SEEN (live) | All of History, All at Once | verified |  |
| BG-119 | CNT-P1P1 | +1/+1 counters | 4 | PASS | groups-4 | SEEN (live) | Battlegrowth | verified |  |
| BG-120 | CNT-M1M1 | -1/-1 counters | 4 | PASS | groups-4 | SEEN (live) | Grim Affliction | verified |  |
| BG-121 | CNT-PT-OTHER | Other power/toughness counters (+1/+0, +2/+2, -0/-1...) | 4 | PASS | groups-4 | SEEN (live) | Armor Thrull | verified |  |
| BG-122 | CNT-KEYWORD | Keyword counters (flying, lifelink...) | 4 | PASS | groups-4 | SEEN (live) | Boot Nipper | verified |  |
| BG-123 | CNT-STUN-SHIELD | Counters with a rules meaning: stun, shield, finality | 4 | PASS | groups-4 | SEEN (live) | Impede Momentum | verified |  |
| BG-124 | CNT-PLAYER | Counters on a player: energy, poison, experience, rad, ticket | 4 | PASS | groups-4 | SEEN (replay) | Aether Hub | verified |  |
| BG-125 | CNT-NAMED | Named counters that only the card's own text reads (charge, time, quest, lore, oil...) | 4 | PASS | groups-4 | SEEN (live) | Gemstone Array | verified |  |
| BG-126 | CNT-ANY | Counter kind decided in play (any kind, a kind already there, each kind from a source) | 4 | PASS | groups-4 | SEEN (live) | Thrull Parasite | verified |  |
| BG-127 | EF-DAMAGE | Deal damage to a chosen permanent or player | 3 | PASS | groups-3 | SEEN (live) | Fiery Temper | verified |  |
| BG-128 | EF-DAMAGE-ALL | Deal damage to each of a kind | 3 | PASS | groups-3 | SEEN (live) | Pyroclasm | verified |  |
| BG-129 | EF-FIGHT | Fight or bite | 3 | PASS | groups-3 | SEEN (live) | Prey Upon | verified |  |
| BG-130 | EF-PREVENT | Prevent damage (a shield, a fog) | 3 | PASS | groups-3 | SEEN (live) | Healing Salve | verified |  |
| BG-131 | EF-REGEN | Regenerate | 3 | PASS | groups-3 | SEEN (live) | River Boa | verified |  |
| BG-132 | EF-LIFE-GAIN | Gain life | 3 | PASS | groups-3 | SEEN (live) | Renewed Faith | verified |  |
| BG-133 | EF-LIFE-LOSE | Lose life | 3 | PASS | groups-3 | SEEN (live) | Gray Merchant of Asphodel | verified |  |
| BG-134 | EF-LIFE-SET | Set or exchange life totals | 3 | PASS | groups-3 | SEEN (live) | Repay in Kind | verified |  |
| BG-135 | EF-POISON | Give poison or rad counters | 3 | PASS | groups-3 | SEEN (live) | Prologue to Phyresis | verified |  |
| BG-136 | EF-DESTROY | Destroy a permanent | 3 | PASS | groups-3 | SEEN (live) | Abrupt Decay | verified |  |
| BG-137 | EF-DESTROY-ALL | Destroy each of a kind | 3 | PASS | groups-3 | SEEN (live) | Wrath of God | verified |  |
| BG-138 | EF-SAC | A player sacrifices permanents of their choice | 3 | PASS | groups-3 | SEEN (live) | Innocent Blood | verified |  |
| BG-139 | EF-SAC-ALL | Sacrifice each of a kind | 3 | PASS | groups-3 | SEEN (live) | Living Death | verified |  |
| BG-140 | EF-TAP | Tap or untap permanents | 3 | PASS | groups-3 | SEEN (live) | Dismal Backwater | verified |  |
| BG-141 | EF-TAP-CHOICE | Choose to tap or untap | 3 | PASS | groups-3 | SEEN (live) | Twiddle | verified |  |
| BG-142 | EF-PHASE-OUT | Phase out / phase in | 3 | PASS | groups-3 | SEEN (live) | Teferi's Protection | verified |  |
| BG-143 | EF-PUMP | Power and toughness change for a time | 3 | PASS | groups-3 | SEEN (live) | Dismember | verified |  |
| BG-144 | EF-PUMP-ALL | Power/toughness or keywords for each of a kind, for a time | 3 | PASS | groups-3 | SEEN (live) | Inspired Charge | verified |  |
| BG-145 | EF-DEBUFF | A permanent loses keywords for a time | 3 | PASS | groups-3 | SEEN (live) | Canopy Claws | verified |  |
| BG-146 | EF-ANIMATE | A permanent becomes something else for a time (types, colours, base stats, new abilities) | 3 | PASS | groups-3 | SEEN (live) | Mutavault | verified |  |
| BG-147 | EF-TEXT | Words on a card change (colour words, land types, text boxes swapped) | 3 | PASS | groups-3 | SEEN (live) | Mind Bend | verified |  |
| BG-148 | EF-PERPETUAL | Perpetual change (digital): follows the card between zones | 3 | PASS | groups-3 | SEEN (live) | Davriel's Withering | verified |  |
| BG-149 | EF-TRANSFORM | Transform a two-faced permanent | 3 | PASS | groups-3 | SEEN (live) | Delver of Secrets | verified |  |
| BG-150 | EF-FLIP | Flip a flip card | 3 | PASS | groups-3 | SEEN (live) | Akki Lavarunner | verified |  |
| BG-151 | EF-FACE-UP | Turn a face-down permanent face up | 3 | PASS | groups-3 | SEEN (live) | Skirk Alarmist | verified |  |
| BG-152 | EF-FACE-DOWN | Put or turn a card face down (manifest, cloak, turn face down) | 3 | PASS | groups-3 | SEEN (live) | Soul Summons | verified |  |
| BG-153 | EF-MELD | Meld two cards | 3 | PASS | groups-3 | SEEN (live) | Gisela, the Broken Blade | verified |  |
| BG-154 | EF-CONTROL | Gain or exchange control of a permanent or spell | 3 | PASS | groups-3 | SEEN (live) | Act of Treason | verified |  |
| BG-155 | EF-CONTROL-PLAYER | Control another player's turn | 3 | PASS | groups-3 | SEEN (live) | Mindslaver | verified |  |
| BG-156 | EF-ATTACH | Attach or unattach an Aura or Equipment by an effect | 3 | PASS | groups-3 | SEEN (live) | Brass Squire | verified |  |
| BG-157 | EF-TURNS | Extra or skipped turns, phases and steps; end the turn | 3 | PASS | groups-3 | SEEN (live) | Time Warp | verified |  |
| BG-158 | EF-COMBAT-CHANGE | Change combat after it is declared (remove from combat, new blocker, becomes blocked) | 3 | PASS | groups-3 | SEEN (live) | Reconnaissance | verified |  |
| BG-159 | EF-MUST-BLOCK | A creature must block or be blocked this turn | 3 | PASS | groups-3 | SEEN (live) | Hunt Down | verified |  |
| BG-160 | EF-MANA-FIXED | Add a fixed kind of mana | 3 | PASS | groups-3 | SEEN (live) | Dark Ritual | verified |  |
| BG-161 | EF-MANA-CHOICE | Add mana of a chosen colour or combination | 3 | PASS | groups-3 | SEEN (live) | Manamorphose | verified |  |
| BG-162 | EF-MANA-OTHER | Mana effects on a pool (drain, reflected colours) | 3 | PASS | groups-3 | SEEN (live) | Exotic Orchard | verified |  |
| BG-163 | EF-GAME-END | A player wins or loses the game by an effect; a draw | 3 | PASS | groups-3 | SEEN (live) | Phage the Untouchable | verified |  |
| BG-164 | EF-RESTART | Restart the game or play a subgame; remove a card from the game or match | 3 | PASS | groups-3 | SEEN (live) | Karn Liberated | verified |  |
| BG-165 | EF-MONARCH | Become the monarch | 3 | PASS | groups-3 | SEEN (live) | Palace Jailer | verified |  |
| BG-166 | EF-INITIATIVE | Take the initiative | 3 | PASS | groups-3 | SEEN (live) | White Plume Adventurer | verified |  |
| BG-167 | EF-RING | The Ring tempts you: choose a Ring-bearer | 3 | PASS | groups-3 | SEEN (live) | Call of the Ring | verified |  |
| BG-168 | EF-DAYNIGHT | Day and night | 3 | PASS | groups-3 | SEEN (live) | Brimstone Vandal | verified |  |
| BG-169 | EF-SPEED | Player speed (Start your engines) | 3 | PASS | groups-3 | SEEN (live) | Streaking Oilgorger | verified |  |
| BG-170 | EF-VENTURE | Venture into the dungeon: choose a dungeon, then the next room | 3 | PASS | groups-3 | SEEN (live) | Nadaar, Selfless Paladin | verified |  |
| BG-171 | ST-GOAD | Goad: must attack, and not its goader | 4 | PASS | groups-4 | SEEN (replay) | Disrupt Decorum | verified |  |
| BG-172 | ST-DETAIN | Detain: can't attack, block or use abilities until your next turn | 4 | PASS | groups-4 | SEEN (live) | Lyev Decree | verified |  |
| BG-173 | ST-ATTR-SUSPECTED | Suspect a creature (menace, can't block) | 4 | PASS | groups-4 | SEEN (replay) | Person of Interest | verified |  |
| BG-174 | ST-ATTR-SOLVED | Solve a Case | 4 | PASS | groups-4 | SEEN (replay) | Case of the Locked Hothouse | verified |  |
| BG-175 | ST-ATTR-PLOTTED | A card becomes plotted by an effect | 4 | PASS | groups-4 | SEEN (live) | Tumbleweed Rising | verified |  |
| BG-176 | ST-ATTR-SADDLED | A Mount becomes saddled by an effect | 4 | PASS | groups-4 | SEEN (live) | Gilded Ghoda | verified |  |
| BG-177 | ST-ATTR-HARNESSED | A permanent becomes harnessed | 4 | PASS | groups-4 | SEEN (live) | The Mind Stone | verified |  |
| BG-178 | ST-ATTR-PREPARED | A creature becomes prepared or unprepared | 4 | PASS | groups-4 | SEEN (replay) | Studious First-Year | verified |  |
| BG-179 | ST-ATTR-COMMANDER | A card becomes a commander by an effect | 4 | NOT_RUN |  | NOT_RUN | You're in Command | excluded-unreachable | no-screen-piece |
| BG-180 | ST-MONSTROUS | Monstrosity / adapt / renown style one-time growth with a lasting status | 4 | PASS | groups-4 | SEEN (live) | Fleecemane Lion | verified |  |
| BG-181 | ST-EXERT | Exert: tapped now, won't untap next untap step | 4 | PASS | groups-4 | SEEN (live) | Watchful Naga | verified |  |
| BG-182 | ST-NO-UNTAP | Doesn't untap during its controller's untap step | 4 | PASS | groups-4 | SEEN (live) | Frost Breath | verified |  |
| BG-183 | ST-LEAVES-EOT | Leaves at end of turn (unearth, dash, blitz, 'exile it at the next end step') | 4 | PASS | groups-4 | SEEN (replay) | Hellspark Elemental | verified |  |
| BG-184 | MECH-PLUMBING | Internal step of a script with no screen piece of its own (remember, branch, repeat, clean up) | 5 | PASS | groups-5 | SEEN (live) | Doubling Season | verified | no-screen-piece |
| BG-185 | TR-ETB | Triggers when something enters the battlefield | 2 | PASS | groups-2 | SEEN (live) | Anafenza, Kin-Tree Spirit | verified |  |
| BG-186 | TR-LEAVES | Triggers when something dies or leaves the battlefield | 2 | PASS | groups-2 | SEEN (live) | Blood Artist | verified |  |
| BG-187 | TR-ZONE-OTHER | Triggers on a card moving between other zones | 2 | PASS | groups-2 | SEEN (live) | Planar Void | verified |  |
| BG-188 | TR-PHASE | Triggers at the beginning of a step or phase | 2 | PASS | groups-2 | SEEN (live) | Wilderness Reclamation | verified |  |
| BG-189 | TR-COMBAT | Triggers on attacking, blocking or being blocked | 2 | PASS | groups-2 | SEEN (live) | Hero of Bladehold | verified |  |
| BG-190 | TR-DAMAGE | Triggers on damage dealt | 2 | PASS | groups-2 | SEEN (live) | Ninja of the Deep Hours | verified |  |
| BG-191 | TR-CAST | Triggers on a spell or ability being cast, copied, activated or countered | 2 | PASS | groups-2 | SEEN (live) | Guttersnipe | verified |  |
| BG-192 | TR-TARGETED | Triggers on becoming a target | 2 | PASS | groups-2 | SEEN (live) | Seedglaive Mentor | verified |  |
| BG-193 | TR-STATE | State trigger (fires whenever a condition is true) | 2 | PASS | groups-2 | SEEN (live) | Barbarian Outcast | verified |  |
| BG-194 | TR-TAP | Triggers on tapping, untapping or tapping for mana | 2 | PASS | groups-2 | SEEN (live) | Manabarbs | verified |  |
| BG-195 | TR-COUNTERS | Triggers on counters put or removed | 2 | PASS | groups-2 | SEEN (live) | Growth-Chamber Guardian | verified |  |
| BG-196 | TR-LIFE | Triggers on life gained, lost or paid | 2 | PASS | groups-2 | SEEN (live) | The Master of Lake-town | verified |  |
| BG-197 | TR-CARDFLOW | Triggers on drawing, discarding, milling, cycling, scrying, searching, shuffling | 2 | PASS | groups-2 | SEEN (live) | Renewed Faith | verified |  |
| BG-198 | TR-SACRIFICE | Triggers on a sacrifice, a destruction or an exploit | 2 | PASS | groups-2 | SEEN (live) | Forge Boss | verified |  |
| BG-199 | TR-FACE | Triggers on turning face up, transforming, phasing or mutating | 2 | PASS | groups-2 | SEEN (live) | Den Protector | verified |  |
| BG-200 | TR-ATTACH | Triggers on attaching or unattaching | 2 | PASS | groups-2 | SEEN (live) | Brood Keeper | verified |  |
| BG-201 | TR-CONTROL | Triggers on a change of control | 2 | PASS | groups-2 | SEEN (live) | Zidane, Tantalus Thief | verified |  |
| BG-202 | TR-LAND | Triggers on a land being played (landfall is an enters trigger) | 2 | PASS | groups-2 | SEEN (live) | Horn of Greed | verified |  |
| BG-203 | TR-TOKEN | Triggers on a token being created | 2 | PASS | groups-2 | SEEN (live) | Mirkwood Bats | verified |  |
| BG-204 | TR-MECHANIC | Triggers on a named game action (monstrous, crewed, explored, voted, rolled a die, completed a dungeon...) | 2 | PASS | groups-2 | SEEN (live) | Scrabbling Skullcrab | verified |  |
| BG-205 | TR-UNSET | Triggers of the Un-set subgames (contraptions, attractions, stickers, prizes) | 2 | PASS | groups-2 | SEEN (live) | Goblin Slingshot | verified |  |
| BG-206 | TR-PLANAR | Planechase / Archenemy triggers (planeswalk, chaos, set a scheme in motion) | 2 | NOT_RUN |  | NOT_RUN |  | excluded-unreachable | excluded-unreachable |
| BG-207 | SA-PT | Static power/toughness change (lords, Auras, Equipment) | 4 | PASS | groups-4 | SEEN (replay) | Glorious Anthem | verified |  |
| BG-208 | SA-KEYWORD | Static grant or removal of a keyword | 4 | PASS | groups-4 | SEEN (replay) | Levitation | verified |  |
| BG-209 | SA-ABILITY | Static grant of an ability, trigger or other text | 4 | PASS | groups-4 | SEEN (live) | Cryptolith Rite | verified |  |
| BG-210 | SA-TYPE | Static change of types, colours or name | 4 | PASS | groups-4 | SEEN (live) | Blood Moon | verified |  |
| BG-211 | SA-LOSE-ALL | Static 'loses all abilities' | 4 | PASS | groups-4 | SEEN (replay) | Humility | verified |  |
| BG-212 | SA-MAYPLAY | Permission to play, cast or look at cards from another zone | 4 | PASS | groups-4 | SEEN (live) | Future Sight | verified |  |
| BG-213 | SA-PLAYER | Static change to a player (hand size, land plays, a keyword on the player) | 4 | PASS | groups-4 | SEEN (live) | Leyline of Sanctity | verified |  |
| BG-214 | SA-CONTROL | Static control change ('you control enchanted creature') | 4 | PASS | groups-4 | SEEN (live) | Control Magic | verified |  |
| BG-215 | SA-CDA | Characteristic-defining ability (power/toughness or colour set by a count) | 4 | PASS | groups-4 | SEEN (replay) | Tarmogoyf | verified |  |
| BG-216 | SA-BLOCK-EXTRA | Can block an additional creature, or any number | 4 | PASS | groups-4 | SEEN (live) | Brave the Sands | verified |  |
| BG-217 | SA-DECLARES | Another player chooses how your creatures attack or block | 4 | PASS | groups-4 | SEEN (live) | Invasion Plans | verified |  |
| BG-218 | SA-CANT-COMBAT | Can't attack or block, or limits on who may block or be attacked | 4 | PASS | groups-4 | SEEN (live) | Pacifism | verified |  |
| BG-219 | SA-MUST-COMBAT | Must attack or must block | 4 | PASS | groups-4 | SEEN (replay) | Dauthi Slayer | verified |  |
| BG-220 | SA-ATTACK-COST | A cost to attack or block (pay or it can't) | 4 | PASS | groups-4 | SEEN (live) | Propaganda | verified |  |
| BG-221 | SA-DAMAGE-RULE | A rule about combat damage (assigns as though unblocked, toughness as damage, can't be prevented) | 4 | PASS | groups-4 | SEEN (live) | Thorn Elemental | verified |  |
| BG-222 | SA-COST-CHANGE | Costs more or less to cast or activate | 4 | PASS | groups-4 | SEEN (live) | Goblin Electromancer | verified |  |
| BG-223 | SA-ALT-COST | Static alternative cost ('you may pay X rather than') | 4 | PASS | groups-4 | SEEN (live) | Fireblast | verified |  |
| BG-224 | SA-OPT-COST | Static optional extra cost | 4 | PASS | groups-4 | SEEN (live) | Scaleguard Sentinels | verified |  |
| BG-225 | SA-CANT-CAST | Can't cast, play, activate or copy | 4 | PASS | groups-4 | SEEN (live) | Steel Golem | verified |  |
| BG-226 | SA-FLASH | May cast as though it had flash / activate as though it had haste | 4 | PASS | groups-4 | SEEN (live) | Vedalken Orrery | verified |  |
| BG-227 | SA-TARGET-RULE | Rules about targeting (can't be the target, must target, ignore hexproof) | 4 | PASS | groups-4 | SEEN (live) | Standard Bearer | verified |  |
| BG-228 | SA-PLAYER-LIFE | A player's life total can't change, or they can't gain, lose or pay life | 4 | PASS | groups-4 | SEEN (replay) | Platinum Emperion | verified |  |
| BG-229 | SA-CANT-ACTION | A game action can't happen (draw, discard, sacrifice, exile, attach, transform, phase...) | 4 | PASS | groups-4 | SEEN (live) | Solemnity | verified |  |
| BG-230 | SA-MANA-RULE | Rules about mana (spend as though any colour, doesn't empty, restrictions) | 4 | PASS | groups-4 | SEEN (live) | Upwelling | verified |  |
| BG-231 | SA-RULE-CHANGE | A game rule is changed (triggers twice, legend rule off, extra loyalty uses, untap in other turns) | 4 | PASS | groups-4 | SEEN (replay) | Mirror Box | verified |  |
| BG-232 | RP-ETB | Enters-the-battlefield replacement (tapped, with counters, as a copy, with a choice) | 4 | PASS | groups-4 | SEEN (live) | Diregraf Ghoul | verified |  |
| BG-233 | RP-MOVE-ELSE | 'If it would go to a zone, it goes elsewhere instead' | 4 | PASS | groups-4 | SEEN (live) | Rest in Peace | verified |  |
| BG-234 | RP-DAMAGE | Damage prevented, changed or redirected | 4 | PASS | groups-4 | SEEN (live) | Benevolent Unicorn | verified |  |
| BG-235 | RP-UNTAP | Doesn't untap (untap step replaced) | 4 | PASS | groups-4 | SEEN (replay) | Meekstone | verified |  |
| BG-236 | RP-CANT-COUNTER | Can't be countered | 4 | PASS | groups-4 | SEEN (live) | Abrupt Decay | verified |  |
| BG-237 | RP-DRAW | A draw is replaced | 4 | PASS | groups-4 | SEEN (live) | Teferi's Ageless Insight | verified |  |
| BG-238 | RP-COUNTERS | Counters placed or removed are changed (doubling, one more, one fewer) | 4 | PASS | groups-4 | SEEN (replay) | Doubling Season | verified |  |
| BG-239 | RP-TOKEN | Tokens created are changed (doubling, different tokens) | 4 | PASS | groups-4 | SEEN (live) | Parallel Lives | verified |  |
| BG-240 | RP-GAME-END | A player can't lose or can't win the game | 4 | PASS | groups-4 | SEEN (replay) | Platinum Angel | verified |  |
| BG-241 | RP-LIFE | Life gain, life loss or life payment is replaced | 4 | PASS | groups-4 | SEEN (live) | Rain of Gore | verified |  |
| BG-242 | RP-TURN | A step, phase or turn is skipped or replaced | 4 | PASS | groups-4 | SEEN (live) | Eon Hub | verified |  |
| BG-243 | RP-MANA | Mana produced or lost is changed | 4 | PASS | groups-4 | SEEN (live) | Mana Reflection | verified |  |
| BG-244 | RP-ACTION | A named game action is replaced (destroy, turn face up, roll, mill, scry, explore, transform...) | 4 | PASS | groups-4 | SEEN (live) | Bruvac the Grandiloquent | verified |  |
| BG-245 | RP-UNSET-PLANAR | Replacements for contraptions, the planar die and schemes | 4 | PASS | groups-4 | SEEN (live) | Steamflogger Boss | verified | excluded-unreachable |
| BG-246 | KW-COMBAT | Printed combat keyword shown as a keyword mark (flying, trample, deathtouch...) | 1 | PASS | groups-1 | SEEN (live) | Vampire Nighthawk | verified |  |
| BG-247 | KW-PROTECT | Hexproof, shroud, protection: limits what can target, block, damage or attach | 1 | PASS | groups-1 | SEEN (live) | Hand of Honor | verified |  |
| BG-248 | KW-WARD | Ward: the opponent pays or the spell is countered | 1 | PASS | groups-1 | SEEN (live) | Sire of Seven Deaths | verified |  |
| BG-249 | KW-BANDING | Banding | 1 | PASS | groups-1 | SEEN (live) | Benalish Hero | verified |  |
| BG-250 | KW-TIMING | Timing keyword (flash, split second) | 1 | PASS | groups-1 | SEEN (live) | Cuboid Colony | verified |  |
| BG-251 | KW-CHARACTER | Keyword that only sets characteristics (changeling, devoid) | 1 | PASS | groups-1 | SEEN (live) | Sizzling Changeling | verified |  |
| BG-252 | KW-PHASING | Phasing keyword | 1 | PASS | groups-1 | SEEN (live) | Sandbar Crocodile | verified |  |
| BG-253 | KW-TRIGGER | Keyword that is a trigger with no choice (exalted, prowess, undying, storm...) | 1 | PASS | groups-1 | SEEN (live) | Akrasan Squire | verified |  |
| BG-254 | KW-TRIGGER-CHOICE | Keyword that is a trigger with a choice, a target or a payment (extort, exploit, mentor, annihilator...) | 1 | PASS | groups-1 | SEEN (live) | Weaponcraft Enthusiast | verified |  |
| BG-255 | KW-ALT-CAST | Keyword giving another way or place to cast (flashback, madness, evoke, escape, foretell, plot, warp...) | 1 | PASS | groups-1 | SEEN (live) | Mardu Scout | verified |  |
| BG-256 | KW-EXTRA-COST | Keyword adding an optional or repeatable cost as you cast (kicker, buyback, bargain, spree...) | 1 | PASS | groups-1 | SEEN (live) | Burst Lightning | verified |  |
| BG-257 | KW-COST-HELP | Keyword that pays part of the cost another way (convoke, improvise, delve, affinity, assist) | 1 | PASS | groups-1 | SEEN (live) | Reverse Engineer | verified |  |
| BG-258 | KW-ACTIVATED | Keyword that is an activated ability on the board (level up, outlast, reconfigure, craft...) | 1 | PASS | attachments | SEEN (live) | Bonesplitter | verified |  |
| BG-259 | KW-ACTIVATED-ZONE | Keyword activated from hand or graveyard (cycling, ninjutsu, unearth, embalm, scavenge...) | 1 | PASS | groups-1 | SEEN (live) | Shoreline Ranger | verified |  |
| BG-260 | KW-ENTERS | Keyword that changes how the card enters (counters, a choice, a reveal, a sacrifice) | 1 | PASS | groups-1 | SEEN (live) | Simic Initiate | verified |  |
| BG-261 | KW-FACE-DOWN | Face-down keywords (morph, megamorph, disguise) | 1 | PASS | groups-1 | SEEN (live) | Willbender | verified |  |
| BG-262 | KW-COPIES | Keyword that copies the spell or casts more for free (storm, cascade, replicate, rebound, cipher...) | 1 | PASS | groups-1 | SEEN (live) | Bloodbraid Elf | verified |  |
| BG-263 | KW-UPKEEP-COST | Keyword with a recurring payment or a countdown (cumulative upkeep, echo, fading, vanishing, suspend) | 1 | PASS | groups-1 | SEEN (live) | Blastoderm | verified |  |
| BG-264 | KW-DECK | Deck-building or before-the-game keyword (partner, companion, commander text, deck limits, opening-hand cards) | 1 | PASS | groups-1 | SEEN (live) | Leyline of the Void | verified | no-screen-piece |
| BG-265 | KW-DAYNIGHT | Daybound / nightbound | 1 | PASS | groups-1 | SEEN (live) | Reckless Stormseeker | verified |  |
| BG-266 | KW-COMBAT-RULE | Printed attack or block rule (can't attack alone, must be blocked, all able must block) | 1 | PASS | groups-1 | SEEN (live) | Jackal Familiar | verified |  |
| BG-267 | KW-PREVENT | Printed 'prevent all damage that would be dealt to it' | 1 | PASS | groups-1 | SEEN (live) | Everdawn Champion | verified |  |
| BG-268 | KW-UNTAP-CHOICE | May choose not to untap during the untap step | 1 | PASS | groups-1 | SEEN (live) | Old Man of the Sea | verified |  |
| BG-269 | KW-PAIR | Pairing keywords (soulbond, partner-style in play) | 1 | PASS | groups-1 | SEEN (live) | Trusted Forcemage | verified |  |
| BG-270 | KW-UNSET | Un-set keywords (visit, sticker sheet, dice modifiers, space sculptor) | 1 | PASS | groups-1 | SEEN (live) | Xenosquirrels | verified |  |
| BG-271 | KW-DIGITAL | Digital-only keywords (starting intensity, specialize, double team) | 1 | PASS | groups-1 | SEEN (live) | Soldiers of the Watch | verified |  |
| BG-272 | KW-ASCEND | Ascend: the city's blessing, kept for the rest of the game | 1 | PASS | groups-1 | SEEN (live) | Snubhorn Sentry | verified |  |
| BG-273 | KW-ONE-OFF | One-card keyword lines written as a sentence | 1 | PASS | groups-1 | SEEN (live) | Panglacial Wurm | verified |  |
| BG-274 | DUR-TURN | Effect that lasts until end of turn | 4 | PASS | groups-4 | SEEN (live) | Sure Strike | verified |  |
| BG-275 | DUR-NEXT-TURN | Effect that lasts into a later turn (until your next turn, your next end step...) | 4 | PASS | groups-4 | SEEN (live) | Light Up the Stage | verified |  |
| BG-276 | DUR-COMBAT | Effect that lasts until end of combat | 4 | PASS | groups-4 | SEEN (replay) | Legion Warboss | verified |  |
| BG-277 | DUR-WHILE | Effect that lasts 'for as long as' (the source stays, stays tapped, stays attached) | 4 | PASS | groups-4 | SEEN (live) | Temporary Lockdown | verified |  |
| BG-278 | DUR-PERMANENT | Effect with no end (the rest of the game) | 4 | PASS | groups-4 | SEEN (live) | Mind Bend | verified |  |
| BG-279 | GRANT-KW-TEMP | Keyword granted for a time by a spell or ability | 4 | PASS | groups-4 | SEEN (live) | Jump | verified |  |
| BG-280 | GRANT-KW-STATIC | Keyword granted by a static ability (lord, Aura, Equipment) | 4 | PASS | groups-4 | SEEN (replay) | Brave the Sands | verified |  |
| BG-281 | MECH:Abandon | Named mechanic: Abandon a scheme (Archenemy) | 5 | NOT_RUN |  | NOT_RUN |  | excluded-unreachable | excluded-unreachable |
| BG-282 | MECH:AdvanceCrank | Named mechanic: Advance the crank counter | 5 | PASS | groups-5 | SEEN (live) | Clock of DOOOOOOOOOOOOM! | verified |  |
| BG-283 | MECH:Airbend | Named mechanic: Airbend (exile; its owner may recast for {2}) | 5 | PASS | groups-5 | SEEN (live) | Airbending Lesson | verified |  |
| BG-284 | MECH:Amass | Named mechanic: Amass (grow or create an Army token) | 5 | PASS | groups-5 | SEEN (live) | Lazotep Reaver | verified |  |
| BG-285 | MECH:AssembleContraption | Named mechanic: Assemble a Contraption | 5 | PASS | groups-5 | SEEN (live) | Wrench-Rigger | verified |  |
| BG-286 | MECH:Assimilate | Named mechanic: Assimilate | 5 | PASS | groups-5 | SEEN (live) | Assimilate the Wounded | verified |  |
| BG-287 | MECH:Balance | Named mechanic: Balance (each player evens out lands, hands, creatures) | 5 | PASS | groups-5 | SEEN (live) | Balance | verified |  |
| BG-288 | MECH:Blight | Named mechanic: Blight (put a -1/-1 counter on a creature you control) | 5 | PASS | groups-5 | SEEN (live) | Sinister Gnarlbark | verified |  |
| BG-289 | MECH:ChaosEnsues | Named mechanic: Chaos ensues (Planechase) | 5 | NOT_RUN |  | NOT_RUN |  | excluded-unreachable | excluded-unreachable |
| BG-290 | MECH:ChooseSector | Named mechanic: Choose a sector (Space sculptor) | 5 | PASS | groups-5 | SEEN (live) | Space Beleren | verified |  |
| BG-291 | MECH:ClaimThePrize | Named mechanic: Claim the prize (Attraction) | 5 | PASS | groups-5 | SEEN (live) | Pick-a-Beeble | verified |  |
| BG-292 | MECH:Connive | Named mechanic: Connive (draw, discard, maybe a counter) | 5 | PASS | groups-5 | SEEN (live) | Raffine, Scheming Seer | verified |  |
| BG-293 | MECH:Discover | Named mechanic: Discover (exile from the top until a hit; cast free or to hand) | 5 | PASS | groups-5 | SEEN (live) | Geological Appraiser | verified |  |
| BG-294 | MECH:Draft | Named mechanic: Draft from a spellbook (digital) | 5 | PASS | groups-5 | SEEN (live) | Cursebound Witch | verified |  |
| BG-295 | MECH:Earthbend | Named mechanic: Earthbend (a land becomes a creature with counters; returns if it dies) | 5 | PASS | groups-5 | SEEN (live) | Earthbending Lesson | verified |  |
| BG-296 | MECH:Empower | Named mechanic: Empower | 5 | PASS | groups-5 | SEEN (live) | Protege's Awakening | verified |  |
| BG-297 | MECH:Endure | Named mechanic: Endure (counters or a Spirit token) | 5 | PASS | groups-5 | SEEN (live) | Dusyut Earthcarver | verified |  |
| BG-298 | MECH:ExchangePower | Named mechanic: Exchange power between creatures | 5 | PASS | groups-5 | SEEN (live) | Serene Master | verified |  |
| BG-299 | MECH:ExchangeZone | Named mechanic: Exchange two zones (hand and graveyard) | 5 | NOT_RUN |  | NOT_RUN | Darkpact | excluded-unreachable | excluded-unreachable |
| BG-300 | MECH:Explore | Named mechanic: Explore (reveal the top card; land to hand or a counter and a choice) | 5 | PASS | groups-5 | SEEN (live) | Merfolk Branchwalker | verified |  |
| BG-301 | MECH:FlipOntoBattlefield | Named mechanic: Flip a card onto the battlefield (dexterity) | 5 | PASS | groups-5 | SEEN (live) | Falling Star | verified |  |
| BG-302 | MECH:Heist | Named mechanic: Heist (digital: look at an opponent's library cards, take one) | 5 | PASS | groups-5 | SEEN (live) | Polterheist | verified |  |
| BG-303 | MECH:Incubate | Named mechanic: Incubate (an Incubator token that transforms) | 5 | PASS | groups-5 | SEEN (live) | Chrome Host Seedshark | verified |  |
| BG-304 | MECH:Investigate | Named mechanic: Investigate (create a Clue) | 5 | PASS | groups-5 | SEEN (live) | Thraben Inspector | verified |  |
| BG-305 | MECH:Learn | Named mechanic: Learn (discard to draw, or fetch a Lesson from outside the game) | 5 | PASS | groups-5 | SEEN (live) | Professor of Symbology | verified |  |
| BG-306 | MECH:MakeCard | Named mechanic: Conjure (digital: make a card) | 5 | PASS | groups-5 | SEEN (live) | Booster Tutor | verified |  |
| BG-307 | MECH:OpenAttraction | Named mechanic: Open an Attraction | 5 | PASS | groups-5 | SEEN (live) | Step Right Up | verified |  |
| BG-308 | MECH:Planeswalk | Named mechanic: Planeswalk (Planechase) | 5 | NOT_RUN |  | NOT_RUN |  | excluded-unreachable | excluded-unreachable |
| BG-309 | MECH:PutSticker | Named mechanic: Put a sticker on a permanent | 5 | PASS | stickers | SEEN (live) | _____ Goblin | verified |  |
| BG-310 | MECH:Recruit | Named mechanic: Recruit | 5 | PASS | groups-5 | SEEN (live) | Lake-town Lookout | verified |  |
| BG-311 | MECH:RollPlanarDice | Named mechanic: Roll the planar die (Planechase) | 5 | NOT_RUN |  | NOT_RUN |  | excluded-unreachable | excluded-unreachable |
| BG-312 | MECH:RunChaos | Named mechanic: Run chaos (Planechase) | 5 | NOT_RUN |  | NOT_RUN |  | excluded-unreachable | excluded-unreachable |
| BG-313 | MECH:Seek | Named mechanic: Seek (digital: a random card from the library) | 5 | PASS | groups-5 | SEEN (live) | Seek New Knowledge | verified |  |
| BG-314 | MECH:SetInMotion | Named mechanic: Set a scheme in motion (Archenemy) | 5 | NOT_RUN |  | NOT_RUN |  | excluded-unreachable | excluded-unreachable |
| BG-315 | MECH:UnlockDoor | Named mechanic: Unlock or lock a Room door | 5 | PASS | groups-5 | SEEN (live) | Ghostly Keybearer | verified |  |
| BG-316 | ZM:Battlefield>Ante | Move chosen cards: battlefield to ante | 5 | NOT_RUN |  | NOT_RUN | Jeweled Bird | excluded-unreachable | excluded-unreachable |
| BG-317 | ZM:Battlefield>Command | Move chosen cards: battlefield to command | 5 | PASS | groups-5 | SEEN (live) | Hellkite Courser | verified |  |
| BG-318 | ZM:Battlefield>Exile | Move chosen cards: battlefield to exile | 5 | PASS | groups-5 | SEEN (live) | Council's Judgment | verified |  |
| BG-319 | ZM:Battlefield>Graveyard | Move chosen cards: battlefield to graveyard | 5 | NOT_RUN |  | NOT_RUN | Timmerian Fiends | excluded-unreachable | excluded-unreachable |
| BG-320 | ZM:Battlefield>Hand | Move chosen cards: battlefield to hand | 5 | PASS | groups-5 | SEEN (live) | Capsize | verified |  |
| BG-321 | ZM:Battlefield>Library | Move chosen cards: battlefield to library | 5 | PASS | groups-5 | SEEN (live) | Mystic Repeal | verified |  |
| BG-322 | ZM:Chosen>Battlefield | Move chosen cards: a card the effect names to battlefield | 5 | PASS | groups-5 | SEEN (live) | Kaya's Ghostform | verified |  |
| BG-323 | ZM:Chosen>Exile | Move chosen cards: a card the effect names to exile | 5 | PASS | groups-5 | SEEN (live) | Suspend Aggression | verified |  |
| BG-324 | ZM:Chosen>Hand | Move chosen cards: a card the effect names to hand | 5 | PASS | groups-5 | SEEN (live) | Venser's Diffusion | verified |  |
| BG-325 | ZM:Chosen>Library | Move chosen cards: a card the effect names to library | 5 | PASS | groups-5 | SEEN (live) | Saiba Syphoner | verified |  |
| BG-326 | ZM:Command>Battlefield | Move chosen cards: command to battlefield | 5 | PASS | groups-5 | SEEN (live) | Hellkite Courser | verified |  |
| BG-327 | ZM:Command>Exile | Move chosen cards: command to exile | 5 | PASS | groups-5 | SEEN (live) | Palace Jailer | verified |  |
| BG-328 | ZM:Command>Hand | Move chosen cards: command to hand | 5 | PASS | groups-5 | SEEN (live) | Command Beacon | verified |  |
| BG-329 | ZM:Exile>Battlefield | Move chosen cards: exile to battlefield | 5 | PASS | groups-5 | SEEN (live) | Flickerwisp | verified |  |
| BG-330 | ZM:Exile>Graveyard | Move chosen cards: exile to graveyard | 5 | PASS | groups-5 | SEEN (live) | Pull from Eternity | verified |  |
| BG-331 | ZM:Exile>Hand | Move chosen cards: exile to hand | 5 | PASS | groups-5 | SEEN (live) | Distant Memories | verified |  |
| BG-332 | ZM:Exile>Library | Move chosen cards: exile to library | 5 | PASS | groups-5 | SEEN (live) | Riftsweeper | verified |  |
| BG-333 | ZM:Graveyard>Battlefield | Move chosen cards: graveyard to battlefield | 5 | PASS | groups-5 | SEEN (live) | Reanimate | verified |  |
| BG-334 | ZM:Graveyard>Exile | Move chosen cards: graveyard to exile | 5 | PASS | groups-5 | SEEN (live) | Coffin Purge | verified |  |
| BG-335 | ZM:Graveyard>Hand | Move chosen cards: graveyard to hand | 5 | PASS | groups-5 | SEEN (live) | Gravedigger | verified |  |
| BG-336 | ZM:Graveyard>Library | Move chosen cards: graveyard to library | 5 | PASS | groups-5 | SEEN (live) | False Mourning | verified |  |
| BG-337 | ZM:Hand>Battlefield | Move chosen cards: hand to battlefield | 5 | PASS | groups-5 | SEEN (live) | Elvish Pioneer | verified |  |
| BG-338 | ZM:Hand>Command | Move chosen cards: hand to command | 5 | PASS | groups-5 | SEEN (live) | Champions of Archery | verified | run-first |
| BG-339 | ZM:Hand>Exile | Move chosen cards: hand to exile | 5 | PASS | groups-5 | SEEN (live) | Chrome Mox | verified |  |
| BG-340 | ZM:Hand>Graveyard | Move chosen cards: hand to graveyard | 5 | PASS | groups-5 | SEEN (live) | Song of Seasons | verified |  |
| BG-341 | ZM:Hand>Hand | Move chosen cards: hand to hand | 5 | FAIL | groups-5 | NOT_RUN | Aether Searcher | excluded-unreachable | excluded-unreachable |
| BG-342 | ZM:Hand>Library | Move chosen cards: hand to library | 5 | PASS | groups-5 | SEEN (live) | Brainstorm | verified |  |
| BG-343 | ZM:Hand>Sideboard | Move chosen cards: hand to sideboard | 5 | PASS | groups-5 | SEEN (live) | Wizened Arbiter | verified |  |
| BG-344 | ZM:Library>Ante | Move chosen cards: library to ante | 5 | NOT_RUN |  | NOT_RUN | Contract from Below | excluded-unreachable | excluded-unreachable |
| BG-345 | ZM:Library>Battlefield | Move chosen cards: library to battlefield | 5 | PASS | groups-5 | SEEN (live) | Evolving Wilds | verified |  |
| BG-346 | ZM:Library>Exile | Move chosen cards: library to exile | 5 | PASS | groups-5 | SEEN (live) | Bitter Ordeal | verified |  |
| BG-347 | ZM:Library>Graveyard | Move chosen cards: library to graveyard | 5 | PASS | groups-5 | SEEN (live) | Entomb | verified |  |
| BG-348 | ZM:Library>Hand | Move chosen cards: library to hand | 5 | PASS | groups-5 | SEEN (live) | Demonic Tutor | verified |  |
| BG-349 | ZM:Library>Library | Move chosen cards: library to library | 5 | PASS | groups-5 | SEEN (live) | Mystical Tutor | verified |  |
| BG-350 | ZM:Several>Battlefield | Move chosen cards: several zones to battlefield | 5 | PASS | groups-5 | SEEN (live) | Cloudshift | verified |  |
| BG-351 | ZM:Several>Exile | Move chosen cards: several zones to exile | 5 | PASS | groups-5 | SEEN (live) | Rest in Peace | verified |  |
| BG-352 | ZM:Several>Graveyard | Move chosen cards: several zones to graveyard | 5 | PASS | groups-5 | SEEN (live) | Mox Diamond | verified |  |
| BG-353 | ZM:Several>Hand | Move chosen cards: several zones to hand | 5 | PASS | groups-5 | SEEN (live) | Unsubstantiate | verified |  |
| BG-354 | ZM:Several>Library | Move chosen cards: several zones to library | 5 | PASS | groups-5 | SEEN (live) | Commit | verified |  |
| BG-355 | ZM:Sideboard>Exile | Move chosen cards: sideboard to exile | 5 | PASS | groups-5 | SEEN (live) | Mountain Mover | verified |  |
| BG-356 | ZM:Sideboard>Hand | Move chosen cards: sideboard to hand | 5 | PASS | groups-5 | SEEN (live) | Burning Wish | verified |  |
| BG-357 | ZM:Sideboard>Library | Move chosen cards: sideboard to library | 5 | PASS | groups-5 | SEEN (live) | Research | verified |  |
| BG-358 | ZM:Stack>Exile | Move chosen cards: stack to exile | 5 | PASS | groups-5 | SEEN (live) | Teferi's Protection | verified |  |
| BG-359 | ZM:Stack>Hand | Move chosen cards: stack to hand | 5 | PASS | groups-5 | SEEN (live) | Petals of Insight | verified |  |
| BG-360 | ZM:Stack>Library | Move chosen cards: stack to library | 5 | PASS | groups-5 | SEEN (live) | Green Sun's Zenith | verified |  |
| BG-361 | ZMALL:Ante>Graveyard | Move every card of a kind: ante to graveyard | 5 | NOT_RUN |  | NOT_RUN | Jeweled Bird | excluded-unreachable | excluded-unreachable |
| BG-362 | ZMALL:Battlefield>Command | Move every card of a kind: battlefield to command | 5 | PASS | groups-5 | SEEN (live) | Leadership Vacuum | verified |  |
| BG-363 | ZMALL:Battlefield>Exile | Move every card of a kind: battlefield to exile | 5 | PASS | groups-5 | SEEN (live) | Ravnica at War | verified |  |
| BG-364 | ZMALL:Battlefield>Hand | Move every card of a kind: battlefield to hand | 5 | PASS | groups-5 | SEEN (live) | Crush of Tentacles | verified |  |
| BG-365 | ZMALL:Battlefield>Library | Move every card of a kind: battlefield to library | 5 | PASS | groups-5 | SEEN (live) | Harmonic Convergence | verified |  |
| BG-366 | ZMALL:Command>Battlefield | Move every card of a kind: command to battlefield | 5 | PASS | groups-5 | SEEN (live) | Tevesh Szat, Doom of Fools | verified |  |
| BG-367 | ZMALL:Command>Exile | Move every card of a kind: command to exile | 5 | NOT_RUN |  | NOT_RUN |  | excluded-unreachable | excluded-unreachable |
| BG-368 | ZMALL:Exile>Battlefield | Move every card of a kind: exile to battlefield | 5 | PASS | groups-5 | SEEN (live) | Faceless Butcher | verified |  |
| BG-369 | ZMALL:Exile>Graveyard | Move every card of a kind: exile to graveyard | 5 | PASS | groups-5 | SEEN (live) | Epic Experiment | verified |  |
| BG-370 | ZMALL:Exile>Hand | Move every card of a kind: exile to hand | 5 | PASS | groups-5 | SEEN (live) | Bottled Cloister | verified |  |
| BG-371 | ZMALL:Exile>Library | Move every card of a kind: exile to library | 5 | PASS | groups-5 | SEEN (live) | Collected Conjuring | verified |  |
| BG-372 | ZMALL:Graveyard>Battlefield | Move every card of a kind: graveyard to battlefield | 5 | PASS | groups-5 | SEEN (live) | Myr Servitor | verified |  |
| BG-373 | ZMALL:Graveyard>Exile | Move every card of a kind: graveyard to exile | 5 | PASS | groups-5 | SEEN (live) | Living Death | verified |  |
| BG-374 | ZMALL:Graveyard>Hand | Move every card of a kind: graveyard to hand | 5 | PASS | groups-5 | SEEN (live) | Creeping Renaissance | verified |  |
| BG-375 | ZMALL:Graveyard>Library | Move every card of a kind: graveyard to library | 5 | PASS | groups-5 | SEEN (live) | Elixir of Immortality | verified |  |
| BG-376 | ZMALL:Hand>Battlefield | Move every card of a kind: hand to battlefield | 5 | PASS | groups-5 | SEEN (live) | Manabond | verified |  |
| BG-377 | ZMALL:Hand>Exile | Move every card of a kind: hand to exile | 5 | PASS | groups-5 | SEEN (live) | Memory Jar | verified |  |
| BG-378 | ZMALL:Hand>Graveyard | Move every card of a kind: hand to graveyard | 5 | PASS | groups-5 | SEEN (live) | Harness Infinity | verified |  |
| BG-379 | ZMALL:Hand>Library | Move every card of a kind: hand to library | 5 | PASS | groups-5 | SEEN (live) | Winds of Change | verified |  |
| BG-380 | ZMALL:Library>Battlefield | Move every card of a kind: library to battlefield | 5 | PASS | groups-5 | SEEN (live) | Game Preserve | verified |  |
| BG-381 | ZMALL:Library>Exile | Move every card of a kind: library to exile | 5 | PASS | groups-5 | SEEN (live) | Paradigm Shift | verified |  |
| BG-382 | ZMALL:Library>Graveyard | Move every card of a kind: library to graveyard | 5 | PASS | groups-5 | SEEN (live) | Intuition | verified |  |
| BG-383 | ZMALL:Library>Hand | Move every card of a kind: library to hand | 5 | PASS | groups-5 | SEEN (live) | Moonlight Bargain | verified |  |
| BG-384 | ZMALL:Library>Library | Move every card of a kind: library to library | 5 | PASS | groups-5 | SEEN (live) | Manifold Insights | verified |  |
| BG-385 | ZMALL:Several>Battlefield | Move every card of a kind: several zones to battlefield | 5 | PASS | groups-5 | SEEN (live) | Random Encounter | verified |  |
| BG-386 | ZMALL:Several>Exile | Move every card of a kind: several zones to exile | 5 | PASS | groups-5 | SEEN (live) | Identity Crisis | verified |  |
| BG-387 | ZMALL:Several>Hand | Move every card of a kind: several zones to hand | 5 | PASS | groups-5 | SEEN (live) | Cantankerous Keepers | verified |  |
| BG-388 | ZMALL:Several>Library | Move every card of a kind: several zones to library | 5 | PASS | groups-5 | SEEN (live) | Day's Undoing | verified |  |
| BG-389 | ZMALL:Stack>Exile | Move every card of a kind: stack to exile | 5 | PASS | groups-5 | SEEN (live) | Summary Dismissal | verified |  |
| BG-390 | SA-VOTE-OPTIONAL | You may vote an additional time | 4 | PASS | groups-4 | SEEN (live) | Ballot Broker | verified |  |
| BG-391 | SA-VOTE-EXTRA | You get an additional vote (not a choice) | 4 | PASS | groups-4 | SEEN (live) | Brago's Representative | verified |  |
| BG-392 | SA-VOTE-CONTROL | You choose how each player votes | 4 | PASS | groups-4 | SEEN (live) | Illusion of Choice | verified |  |
| BG-393 | SA-VILLAIN-EXTRA | An opponent faces each villainous choice an additional time | 4 | PASS | groups-4 | SEEN (live) | The Valeyard | verified |  |
| BG-394 | SA-IGNORE-COST | Pay a cost to ignore a permanent's effect until end of turn | 4 | FAIL | worked-cards | SEEN (live) | Damping Engine | defect |  |
| BG-395 | SA-SEARCH-CONTROL | You control opponents while they search their libraries | 4 | FAIL | worked-cards | SEEN (live) | Opposition Agent | defect |  |
| BG-396 | SA-LETHAL-POWER | Lethal damage to your creatures is read from their power | 4 | PASS | groups-4 | SEEN (live) | Zilortha, Strength Incarnate | verified |  |
| BG-397 | ZM-OUTSIDE-REVEAL | Reveal exactly so many different cards from outside the game; an opponent chooses which you keep | 5 | FAIL | worked-cards | SEEN (live) | Extrapolate the Impossible | defect |  |
| BG-398 | MECH-COOLNESS | Coolness: a score only this card reads, gained by attacking and reset by its ability | 5 | FAIL | worked-cards | SEEN (live) | Rainbow Dash | defect |  |
| BG-399 | MECH-PLANAR-IDLE | A Planechase part on a card a deck may hold: with no planar deck it does nothing and the game goes on (CR 701.31a) | 5 | PASS | groups-5 | SEEN (live) | Path of the Animist | verified |  |
| BG-400 | ACT-OTHER-PLAYER | An ability or action a player other than its controller may use (any player, only an opponent, its owner) | 1 | FAIL | worked-cards | SEEN (live) | Oona's Prowler | defect |  |
