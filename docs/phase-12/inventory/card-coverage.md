# Card coverage: the register's first real version

Phase 12, Gate 2 inventory. Read-only discovery: no game code, test or Forge file was changed.
Labels: **RUN** = a program was run here and this is its output; **SOURCE** = read in the code; **THINK** = my reading, not proven.
Made 2026-12-09 from the pinned Forge source (forge-2.0.16, commit 583714b8) and the `p12` worktree.

## What this is, and what it is not

Every card script in Forge's catalog is now in a register, mapped to **behaviour groups**: groups made by what the game screen has to do (ask a question, show a mark, show a report, draw an arrow), not by keyword. This is the first of Decision 8's three labels, **accounted for**. The other two are untouched: **checked by machine = 0** and **seen on screen = 0** for every card. "Accounted" means a program placed every rules line of the card in a group. It does not mean the card plays correctly or looks right. *(2026-12-22, a documentation check: "= 0" was true on 2026-12-09. Gate 9 checked the groups since: 385 of 400 by machine and on screen, 15 with the owner's disposition, in `group-verification.md`.)*

## Method (RUN unless marked)

1. `scripts/phase12/population.py` reads every card script and token script and classifies each rules line by its real structure: ability, trigger, static ability, replacement, keyword, or plain value. The trigger, static and replacement kind names are read from Forge's own lists (`TriggerType`, `StaticAbilityMode`, `ReplacementType`), which fixes Finding 5: a static kind inside a named sub-ability is no longer counted as a trigger. The two lists share no name, so the split is exact.
2. `scripts/phase12/groups.py` maps each line to one or more groups from: the effect kind; what it targets and how many; the choices it carries (modes, "you may", "unless you pay", X, a chooser other than you, random); its cost parts; how long it lasts; the counters, zones and keywords it names; the card's types; and its face kind. A card belongs to the union of its lines' groups.
3. A line the mapper cannot place makes the whole card **unknown**, with the reason written down. Nothing is forced into a catch-all to make the number look good; the one soft catch-all the first draft had (continuous statics with no known effect) was turned into unknowns.
4. **Excluded** and **unsupported** come from what Arena's own code does (SOURCE, below), not from a guess.
5. `scripts/phase12/backlog.py` counts the cards behind the nine keywords and the status backlog.

Rerun: `python -I -X utf8 scripts/phase12/population.py <forge-src> <out-dir> docs/phase-12/register`, then `groups.py` with the same arguments, then `backlog.py <forge-src> <out-dir>`. The big files go to `local/notes/phase-12/register/` (Decision 14): `population.jsonl`, `coverage-register.jsonl` (one line per script: faces, each line's groups, status, `machineChecked:false`, `seenOnScreen:false`), `unknown-lines.jsonl`, `status-and-keyword-counts.json`. In the register a group is named by its code (stable); the BG number is for talking about it and is listed beside the code in `register/behaviour-groups.json`.

## Counts (RUN; they reconcile)

| | Card scripts | Card faces | Token scripts |
|---|---|---|---|
| Accounted for | 34,011 | 35,000 | 864 |
| Unknown | 0 | 0 | 0 |
| Unsupported (Arena refuses today) | 0 | 0 | 0 |
| Excluded (not reachable in Open Format, two players) | 454 | 454 | 0 |
| **Total** | **34,465** | **35,454** | **864** |

*(2026-12-22, a documentation check: the register rebuilt for spec 0218 (Decision 92, 1.107.0). Until then it filed 93 scripts as unsupported; the 45 cards that use stickers are now accounted, the 48 sticker sheets excluded. Before: 33,966 accounted, 93 unsupported, 406 excluded.)*

Every script appears exactly once: 34,465 card scripts + 864 token scripts = 35,329, the same totals as the population. Behaviour lines mapped: 109,195. Groups: **400**, 399 with at least one script (BG-311, the planar die, has none since its one card moved to BG-399). Checked by machine and seen on screen: `group-verification.md` (this register makes no claim about either).

The population's own numbers changed a little with the fixed reader: effect kinds 195, trigger kinds 141, static kinds 91 single kinds (97 with the combined lines such as "can't attack, can't block"), replacement kinds 38, keyword lines 255. Face kinds: 401 transforming two-faced (2 of them tokens), 151 adventure, 128 split, 101 modal two-faced, 71 prepare, 20 flip, 19 specialize, 16 omen, 14 meld, 1 vengeance. 25 faces are written as "copy this face from another card" and are filled in from that card.

## How Arena handles things (SOURCE)

- **Questions.** Forge asks a player through its controller; the worker's `GeneratedControllerBase` lists every such question and fails loudly for any not built, and `MatchController` answers or asks each one. The question's kind sent to the page is Forge's own method name (`chooseTargetsFor`, `confirmAction`, `chooseModeForAbility`...). The groups' "question or window" column uses those names. For each effect kind, `groups.py` also reads Forge's effect class and lists the questions it calls directly (used for the named-mechanic groups); questions asked through helper code are not followed (a limit).
- **Not built on purpose:** the three sticker questions (`chooseSticker`, `chooseStickerNamePosition`, `chooseCardToKeepStickers`), the planar die (`choosePDRollToIgnore`), the Conspiracy starting-hand choice (`chooseStartingHand`), ante winnings (`chooseCardsYouWonToAddToDeck`), and Forge's legacy blocker-ordering questions. `RULES_COVERAGE.md` says the casual-variant ones are proven unreachable. *(2026-12-22, a documentation check: the three sticker questions are built since spec 0218.)*
- **State sent.** `ViewerSnapshot` sends, per permanent: tapped, summoning-sick, counters, damage, attached-to, paired-with, phased out, face down, copy-of, controlled-by, Ring-bearer, prepared, sector, sprocket, Room doors, merged, ward, shields, indestructible, can't be countered, unblockable, gained keywords and lost abilities (`Marks`); per player: life, counters, mana pool, monarch, initiative, city's blessing; and day or night. It does **not** send most of the Phase 12 statuses (table below). *(2026-12-22, a documentation check: that was 2026-12-09. Since Standard 6 the worker sends most of them: a permanent's `states` (`States.java`, specs 0186, 0196, 0197 and 0213) and a player's (`PlayerStates.java`, specs 0185 and 0213).)*
- **Reports.** `ActionReports` has these kinds: search, dig, reveal top, reorder, scry, surveil, put back, look at hand, choose-discard, discard, mill, counter, return, bounce, cycle, choice, empty look, control, phase, fizzle, retarget, hand exile, extra turn, extra combat, skip, end turn, restart, dungeon, ante, trample kept. The groups' "report" column names the kind that fits (THINK as to fit). *(2026-12-22, a documentation check: the list also missed counter ability (spec 0101); since then also can't pay yet (spec 0208), found nothing, no companion and companion (spec 0214), search control and searched for (spec 0242, Decision 105 S9 B), and sticker (spec 0218, Decision 92 Q6 A), `ActionReports.Kind`.)*
- **Deck acceptance.** A card is playable when Forge loaded it as a normal card, or as a Contraption or Attraction; Forge's other "variant" cards (planes, phenomena, schemes, vanguards, conspiracies, dungeons, sticker sheets) are left out of the pool and the lookup (`CardPool.describe`, `ForgeRuntime.lookup`, Forge `CardRules.isVariant`). A card that uses stickers is refused by name (`ForgeRuntime.Resolution.usesStickers`: a put-sticker effect, a sticker-placed trigger, or a test for a stickered permanent; spec 0129). There is no list of refused cards in the code: the refusals are computed from Forge's data at run time. *(2026-12-22, a documentation check: spec 0218 removed the sticker refusal; `usesStickers` now decides which decks get sticker sheets.)*
- **The "about 26 cards" gap** in `RULES_COVERAGE.md` is a different thing: real cards Forge has no script for (measured 2026-10-02 against the Deck Builder's card database). It cannot be seen from Forge's own files, so it is outside this register; it needs the outside card list (limit, below).
- **Mechanics Lab.** `mechanics-lab-status.json` has its own entry for 72 cards; 62 of them were matched by name here (PASSED 53, BLOCKED_BY_UNSUPPORTED_PRESET 6, NOT_YET_TESTED 2, CLASSIFIED 1). They are marked in the register (`mechanicsLab`) but not counted as checked by machine until each is tied to a group.

## Excluded, unsupported and unknown

**Excluded: 454 card scripts.** 102 archenemy scheme, 159 planechase plane, 25 conspiracy (draft-only), 106 vanguard avatar, 14 planechase phenomenon, 48 Unfinity sticker sheets (a sheet is never a deck line; Arena brings ten to a deck with a card that uses stickers, spec 0218). Why (SOURCE): Forge files these types as variant cards, and Arena takes only Contraptions and Attractions from the variant cards, so none can be in a deck; the game types that use them (Planechase, Archenemy, Vanguard, Conspiracy draft) are not offered. The one dungeon script is not excluded: a dungeon is never in a deck, but venturing reaches it, so it is accounted under its own group.

**Unsupported: 0 card scripts.** Until spec 0218 these were 93: 48 sticker sheets and 45 cards that use stickers, refused since spec 0129 (in Phase 12 by Decision 2). *(2026-12-22, a documentation check: since spec 0218 (Decision 92, 1.107.0) the 45 cards that use stickers play: a sticker deck is given ten sheets and the three sticker questions are asked (`Stickers.java`; BG-309 and BG-270 are verified in `group-verification.md`). The register now files those 45 as accounted and the 48 sheets as excluded.)*

**Unknown: none (since 2026-12-18).** The first build left 24 cards unknown: 13 continuous statics the mapper had no group for, 10 deck cards with a Planechase part, and two that search outside the game with no destination written. Each was played by hand in the Mechanics Lab (`scripts/check-worked-cards.py`, which names all 24) and then placed: 10 new groups, BG-390 to BG-399, numbered after the rest so no older number moved; Divine Purge fits groups that were already there. Their games found that an opponent's permanent never offers what its controller's opponent may do with it, so the mapper now reads who may activate an ability (`Activator$`): BG-400, 52 cards. Placed is not the same as working: five of the 11 new groups are recorded as defects in `register/group-evidence/`, so their cards are accounted for and not verified. *(2026-12-22, a documentation check: all five are fixed and verified since: BG-394, BG-395, BG-397 and BG-400 by spec 0236, BG-398 by spec 0242; 0 defects in `group-verification.md`.)*

**A flag, not a status:** 19 accounted scripts have no printing in any of Forge's edition files, so Forge may not load them (THINK; not checked against a running Forge): Blinding Radiance, Goblin Bruiser, Ogre Painbringer, A-Alrund's Epiphany, A-Baba Lysaga, Night Witch, A-Divide by Zero, A-Esika's Chariot, A-Faceless Haven, A-Fires of Invention, A-Goldspan Dragon, A-Hullbreaker Horror, A-Kumano Faces Kakkazan, A-Luminarch Aspirant, A-Monster Manual, A-Omnath, Locus of Creation, A-The Meathook Massacre, A-Unholy Heat, Titanic Pelagosaur, Treetop Recluse.

## The behaviour groups

400 groups. The full detail for each (screen pieces, counts by status, five example cards, and a note on the 15 biggest and 15 smallest) is in `register/behaviour-groups.json`. Counts are card scripts; a card is in every group it touches, so the counts do not add up to the total.

| Family | Groups |
|---|---|
| Card kinds | 18 |
| Faces | 11 |
| Targets | 10 |
| Choices | 28 |
| Costs | 20 |
| Effects | 76 |
| Counter kinds | 8 |
| Statuses | 13 |
| Named mechanics | 38 |
| Triggers | 22 |
| Static abilities | 32 |
| Replacements | 14 |
| Keywords | 28 |
| Durations and grants | 7 |
| Cards moving between zones (chosen cards) | 46 |
| Cards moving between zones (every card of a kind) | 29 |

About a fifth of the groups (75) are "cards moving from zone A to zone B" pairs, and 38 are single named mechanics. Both kinds are cheap to prove with one parameterised check each; they are kept apart so that no pair or mechanic is assumed to look like another. *(2026-12-22, a documentation check: the pairs are 74 (45 chosen-card, 29 every-card); BG-397, `ZM-OUTSIDE-REVEAL`, added by Gate 9, sits in the chosen-cards family but is not a pair.)*

### Card kinds

| Id | What the screen has to do | Card scripts |
|---|---|---|
| BG-001 | Play a land | 1,281 |
| BG-002 | Creature on the board: cast, attack, block, deal and take combat damage | 19,065 |
| BG-003 | Artifact or enchantment that is cast and stays on the board | 7,786 |
| BG-004 | Instant or sorcery: cast, sits on the stack, resolves, goes to the graveyard | 7,663 |
| BG-005 | Planeswalker: loyalty counters, one loyalty ability a turn, can be attacked | 389 |
| BG-006 | Battle: defense counters, a protector, can be attacked | 37 |
| BG-007 | Aura: choose what it enchants as it is cast, shown attached | 1,311 |
| BG-008 | Equipment or Fortification: equip moves it onto a creature or land | 659 |
| BG-009 | Vehicle or Mount: tap creatures to crew or saddle it | 245 |
| BG-010 | Saga: lore counters and chapter abilities | 248 |
| BG-011 | Class: level-up ability, level 2 and 3 text switches on | 38 |
| BG-012 | Case: 'to solve' condition and a solved state | 15 |
| BG-013 | Room: two doors, unlock a door | 30 |
| BG-014 | Dungeon card: not in a deck, entered by venturing | 1 |
| BG-015 | Attraction: its own deck, opened and visited by die roll | 23 |
| BG-016 | Contraption: its own deck, assembled onto sprockets and cranked | 45 |
| BG-017 | Spacecraft or Planet: station it with creatures, abilities switch on at charge levels | 84 |
| BG-018 | Token script: an object another card creates | 0 |

### Faces

| Id | What the screen has to do | Card scripts |
|---|---|---|
| BG-019 | Two-faced card that transforms (front and back on one card) | 399 |
| BG-020 | Modal two-faced card: choose which face to cast or play | 101 |
| BG-021 | Split card: choose a half (or both, with fuse) | 128 |
| BG-022 | Adventure card: cast the adventure, then the creature from exile | 151 |
| BG-023 | Omen card: cast the omen half, it is shuffled into the library | 16 |
| BG-024 | Flip card (Kamigawa): turns upside down to its other half | 20 |
| BG-025 | Meld pair: two cards become one oversized permanent | 48 |
| BG-026 | Specialize (digital): becomes one of five colour versions | 19 |
| BG-027 | Prepare card: becomes prepared, then its spell half may be cast as a copy | 71 |
| BG-028 | Vengeance card: second half cast only from the graveyard | 1 |
| BG-029 | Printing changes what the card does (Forge functional variants) | 207 |

### Targets

| Id | What the screen has to do | Card scripts |
|---|---|---|
| BG-030 | Choose one target permanent on the board | 7,271 |
| BG-031 | Choose a fixed number (2+) of target permanents | 214 |
| BG-032 | Choose 'up to' N targets (zero allowed) | 1,393 |
| BG-033 | Choose a variable number of targets (X, or one for each ...) | 416 |
| BG-034 | Choose a target player or opponent | 1,708 |
| BG-035 | Choose a target that may be a permanent or a player ('any target') | 1,124 |
| BG-036 | Choose a target spell or ability on the stack | 612 |
| BG-037 | Choose a target card in a graveyard or in exile | 1,370 |
| BG-038 | Divide an amount among the targets as you choose | 127 |
| BG-039 | Targets with a rule between them (different controllers, one per player, no repeats) | 300 |

### Choices

| Id | What the screen has to do | Card scripts |
|---|---|---|
| BG-040 | Modal: choose one mode | 623 |
| BG-041 | Modal: choose two or more, 'one or more', or 'up to' modes | 221 |
| BG-042 | 'You may' on an effect: yes or no as it resolves | 1,111 |
| BG-043 | Optional trigger: yes or no | 1,485 |
| BG-044 | Optional replacement: apply it or not | 23 |
| BG-045 | 'Unless you pay': pay a cost or the effect happens | 682 |
| BG-046 | Announce a number (X, times, targets) before paying | 27 |
| BG-047 | Choose a card or permanent that is not a target | 1,405 |
| BG-048 | Choose a colour | 134 |
| BG-049 | Choose a card type or creature type | 179 |
| BG-050 | Name a card | 104 |
| BG-051 | Choose a number | 75 |
| BG-052 | Choose a player (not a target) | 122 |
| BG-053 | Choose one of several written options | 154 |
| BG-054 | Choose a source of damage | 67 |
| BG-055 | Choose left or right | 5 |
| BG-056 | Choose odd or even | 6 |
| BG-057 | Vote (each player chooses) | 34 |
| BG-058 | Separate cards into piles, a player chooses a pile | 33 |
| BG-059 | Clash: both reveal the top card, each may put it on the bottom | 29 |
| BG-060 | Flip a coin (may call heads or tails) | 82 |
| BG-061 | Roll dice (results, rerolls, modifiers) | 133 |
| BG-062 | Bid life | 3 |
| BG-063 | Villainous choice: an opponent picks one of two outcomes | 13 |
| BG-064 | Something chosen at random (no question; the result must be shown) | 241 |
| BG-065 | A player other than the controller makes the choice | 176 |
| BG-066 | Choose what to gain protection from | 63 |
| BG-067 | Choose which keyword a creature gains | 32 |

### Costs

| Id | What the screen has to do | Card scripts |
|---|---|---|
| BG-068 | Activated ability paid by tapping itself | 4,504 |
| BG-069 | Activated ability paid by untapping itself | 18 |
| BG-070 | Activated ability paid with mana | 5,976 |
| BG-071 | A cost with X in it: choose X, then pay | 210 |
| BG-072 | Sacrifice as a cost | 2,142 |
| BG-073 | Discard as a cost | 539 |
| BG-074 | Pay life as a cost | 217 |
| BG-075 | Exile cards as a cost (from the board, hand, graveyard, library or stack) | 357 |
| BG-076 | Remove or add counters as a cost | 378 |
| BG-077 | Tap or untap other permanents as a cost | 219 |
| BG-078 | Return a permanent to hand as a cost | 57 |
| BG-079 | Reveal cards as a cost | 32 |
| BG-080 | Pay energy as a cost | 90 |
| BG-081 | Mill, draw or put cards into the library as a cost | 55 |
| BG-082 | A named-mechanic cost: collect evidence, waterbend, blight, behold, exert, unattach, roll dice, choose a creature type | 64 |
| BG-083 | An ability with a cost of zero | 54 |
| BG-084 | Spell with a non-mana cost written into it (sacrifice, discard, life...): the cast button must name it | 216 |
| BG-085 | Ability used from a zone other than the board (hand, graveyard, exile, command) | 374 |
| BG-086 | Ability with a use limit or timing rule (once a turn, sorcery speed, your turn only) | 945 |
| BG-400 | An ability or action a player other than its controller may use (any player, only an opponent, its owner) | 52 |

### Effects

| Id | What the screen has to do | Card scripts |
|---|---|---|
| BG-087 | Draw cards | 3,720 |
| BG-088 | Discard: the discarding player chooses | 809 |
| BG-089 | Discard: another player looks at the hand and chooses | 91 |
| BG-090 | Discard at random | 57 |
| BG-091 | Discard a whole hand or a defined card | 145 |
| BG-092 | Discard unless a card of a type is discarded | 15 |
| BG-093 | Mill cards | 591 |
| BG-094 | Look at or reveal top cards and choose where they go | 1,132 |
| BG-095 | Reveal cards from the top until one fits | 183 |
| BG-096 | Scry | 446 |
| BG-097 | Surveil | 248 |
| BG-098 | Put cards back in an order you choose | 34 |
| BG-099 | Reveal cards or a hand | 162 |
| BG-100 | Shuffle a library | 66 |
| BG-101 | Search a hidden zone and choose cards | 1,083 |
| BG-102 | Create tokens | 3,805 |
| BG-103 | Create a token copy of a permanent | 460 |
| BG-104 | A permanent becomes a copy of another | 173 |
| BG-105 | Copy a spell or ability on the stack (may choose new targets) | 248 |
| BG-106 | Counter a spell or ability | 521 |
| BG-107 | Change the targets of a spell or ability | 43 |
| BG-108 | Cast or play a card from an effect (often free, often from another zone) | 330 |
| BG-109 | A lasting effect with no permanent behind it (lives in the command zone) | 1,834 |
| BG-110 | Sets up a delayed trigger ('at the beginning of the next end step...') | 462 |
| BG-111 | 'When you do' follow-up trigger | 325 |
| BG-112 | Put counters on a permanent or player | 3,272 |
| BG-113 | Put or remove counters on everything of a kind | 322 |
| BG-114 | Remove counters | 199 |
| BG-115 | Move counters between permanents | 32 |
| BG-116 | Double or multiply counters | 55 |
| BG-117 | Proliferate: choose any number of permanents and players with counters | 99 |
| BG-118 | Time travel: add or remove a time counter on each chosen card | 10 |
| BG-127 | Deal damage to a chosen permanent or player | 2,664 |
| BG-128 | Deal damage to each of a kind | 438 |
| BG-129 | Fight or bite | 152 |
| BG-130 | Prevent damage (a shield, a fog) | 151 |
| BG-131 | Regenerate | 272 |
| BG-132 | Gain life | 1,797 |
| BG-133 | Lose life | 1,164 |
| BG-134 | Set or exchange life totals | 58 |
| BG-135 | Give poison or rad counters | 58 |
| BG-136 | Destroy a permanent | 1,489 |
| BG-137 | Destroy each of a kind | 343 |
| BG-138 | A player sacrifices permanents of their choice | 851 |
| BG-139 | Sacrifice each of a kind | 132 |
| BG-140 | Tap or untap permanents | 2,123 |
| BG-141 | Choose to tap or untap | 50 |
| BG-142 | Phase out / phase in | 58 |
| BG-143 | Power and toughness change for a time | 4,586 |
| BG-144 | Power/toughness or keywords for each of a kind, for a time | 1,007 |
| BG-145 | A permanent loses keywords for a time | 48 |
| BG-146 | A permanent becomes something else for a time (types, colours, base stats, new abilities) | 1,110 |
| BG-147 | Words on a card change (colour words, land types, text boxes swapped) | 14 |
| BG-148 | Perpetual change (digital): follows the card between zones | 265 |
| BG-149 | Transform a two-faced permanent | 227 |
| BG-150 | Flip a flip card | 20 |
| BG-151 | Turn a face-down permanent face up | 22 |
| BG-152 | Put or turn a card face down (manifest, cloak, turn face down) | 92 |
| BG-153 | Meld two cards | 7 |
| BG-154 | Gain or exchange control of a permanent or spell | 375 |
| BG-155 | Control another player's turn | 9 |
| BG-156 | Attach or unattach an Aura or Equipment by an effect | 250 |
| BG-157 | Extra or skipped turns, phases and steps; end the turn | 165 |
| BG-158 | Change combat after it is declared (remove from combat, new blocker, becomes blocked) | 47 |
| BG-159 | A creature must block or be blocked this turn | 27 |
| BG-160 | Add a fixed kind of mana | 1,363 |
| BG-161 | Add mana of a chosen colour or combination | 1,082 |
| BG-162 | Mana effects on a pool (drain, reflected colours) | 52 |
| BG-163 | A player wins or loses the game by an effect; a draw | 91 |
| BG-164 | Restart the game or play a subgame; remove a card from the game or match | 7 |
| BG-165 | Become the monarch | 64 |
| BG-166 | Take the initiative | 23 |
| BG-167 | The Ring tempts you: choose a Ring-bearer | 49 |
| BG-168 | Day and night | 14 |
| BG-169 | Player speed (Start your engines) | 48 |
| BG-170 | Venture into the dungeon: choose a dungeon, then the next room | 45 |

### Counter kinds

| Id | What the screen has to do | Card scripts |
|---|---|---|
| BG-119 | +1/+1 counters | 2,389 |
| BG-120 | -1/-1 counters | 118 |
| BG-121 | Other power/toughness counters (+1/+0, +2/+2, -0/-1...) | 35 |
| BG-122 | Keyword counters (flying, lifelink...) | 90 |
| BG-123 | Counters with a rules meaning: stun, shield, finality | 125 |
| BG-124 | Counters on a player: energy, poison, experience, rad, ticket | 178 |
| BG-125 | Named counters that only the card's own text reads (charge, time, quest, lore, oil...) | 603 |
| BG-126 | Counter kind decided in play (any kind, a kind already there, each kind from a source) | 75 |

### Statuses

| Id | What the screen has to do | Card scripts |
|---|---|---|
| BG-171 | Goad: must attack, and not its goader | 88 |
| BG-172 | Detain: can't attack, block or use abilities until your next turn | 13 |
| BG-173 | Suspect a creature (menace, can't block) | 23 |
| BG-174 | Solve a Case | 15 |
| BG-175 | A card becomes plotted by an effect | 38 |
| BG-176 | A Mount becomes saddled by an effect | 35 |
| BG-177 | A permanent becomes harnessed | 2 |
| BG-178 | A creature becomes prepared or unprepared | 76 |
| BG-179 | A card becomes a commander by an effect | 2 |
| BG-180 | Monstrosity / adapt / renown style one-time growth with a lasting status | 82 |
| BG-181 | Exert: tapped now, won't untap next untap step | 36 |
| BG-182 | Doesn't untap during its controller's untap step | 103 |
| BG-183 | Leaves at end of turn (unearth, dash, blitz, 'exile it at the next end step') | 362 |

### Named mechanics

| Id | What the screen has to do | Card scripts |
|---|---|---|
| BG-184 | Internal step of a script with no screen piece of its own (remember, branch, repeat, clean up) | 3,601 |
| BG-281 | Named mechanic: Abandon a scheme (Archenemy) | 20 |
| BG-282 | Named mechanic: Advance the crank counter | 1 |
| BG-283 | Named mechanic: Airbend (exile; its owner may recast for {2}) | 13 |
| BG-284 | Named mechanic: Amass (grow or create an Army token) | 72 |
| BG-285 | Named mechanic: Assemble a Contraption | 23 |
| BG-286 | Named mechanic: Assimilate | 8 |
| BG-287 | Named mechanic: Balance (each player evens out lands, hands, creatures) | 4 |
| BG-288 | Named mechanic: Blight (put a -1/-1 counter on a creature you control) | 6 |
| BG-289 | Named mechanic: Chaos ensues (Planechase) | 5 |
| BG-290 | Named mechanic: Choose a sector (Space sculptor) | 1 |
| BG-291 | Named mechanic: Claim the prize (Attraction) | 1 |
| BG-292 | Named mechanic: Connive (draw, discard, maybe a counter) | 51 |
| BG-293 | Named mechanic: Discover (exile from the top until a hit; cast free or to hand) | 37 |
| BG-294 | Named mechanic: Draft from a spellbook (digital) | 42 |
| BG-295 | Named mechanic: Earthbend (a land becomes a creature with counters; returns if it dies) | 36 |
| BG-296 | Named mechanic: Empower | 36 |
| BG-297 | Named mechanic: Endure (counters or a Spirit token) | 12 |
| BG-298 | Named mechanic: Exchange power between creatures | 2 |
| BG-299 | Named mechanic: Exchange two zones (hand and graveyard) | 1 |
| BG-300 | Named mechanic: Explore (reveal the top card; land to hand or a counter and a choice) | 43 |
| BG-301 | Named mechanic: Flip a card onto the battlefield (dexterity) | 2 |
| BG-302 | Named mechanic: Heist (digital: look at an opponent's library cards, take one) | 8 |
| BG-303 | Named mechanic: Incubate (an Incubator token that transforms) | 33 |
| BG-304 | Named mechanic: Investigate (create a Clue) | 148 |
| BG-305 | Named mechanic: Learn (discard to draw, or fetch a Lesson from outside the game) | 23 |
| BG-306 | Named mechanic: Conjure (digital: make a card) | 197 |
| BG-307 | Named mechanic: Open an Attraction | 22 |
| BG-308 | Named mechanic: Planeswalk (Planechase) | 22 |
| BG-309 | Named mechanic: Put a sticker on a permanent | 36 |
| BG-310 | Named mechanic: Recruit | 10 |
| BG-311 | Named mechanic: Roll the planar die (Planechase) | 0 |
| BG-312 | Named mechanic: Run chaos (Planechase) | 1 |
| BG-313 | Named mechanic: Seek (digital: a random card from the library) | 110 |
| BG-314 | Named mechanic: Set a scheme in motion (Archenemy) | 2 |
| BG-315 | Named mechanic: Unlock or lock a Room door | 4 |
| BG-398 | Coolness: a score only this card reads, gained by attacking and reset by its ability | 1 |
| BG-399 | A Planechase part on a card a deck may hold: with no planar deck it does nothing and the game goes on (CR 701.31a) | 10 |

### Triggers

| Id | What the screen has to do | Card scripts |
|---|---|---|
| BG-185 | Triggers when something enters the battlefield | 5,965 |
| BG-186 | Triggers when something dies or leaves the battlefield | 1,755 |
| BG-187 | Triggers on a card moving between other zones | 175 |
| BG-188 | Triggers at the beginning of a step or phase | 2,464 |
| BG-189 | Triggers on attacking, blocking or being blocked | 2,279 |
| BG-190 | Triggers on damage dealt | 1,287 |
| BG-191 | Triggers on a spell or ability being cast, copied, activated or countered | 1,662 |
| BG-192 | Triggers on becoming a target | 132 |
| BG-193 | State trigger (fires whenever a condition is true) | 133 |
| BG-194 | Triggers on tapping, untapping or tapping for mana | 235 |
| BG-195 | Triggers on counters put or removed | 104 |
| BG-196 | Triggers on life gained, lost or paid | 127 |
| BG-197 | Triggers on drawing, discarding, milling, cycling, scrying, searching, shuffling | 400 |
| BG-198 | Triggers on a sacrifice, a destruction or an exploit | 149 |
| BG-199 | Triggers on turning face up, transforming, phasing or mutating | 208 |
| BG-200 | Triggers on attaching or unattaching | 15 |
| BG-201 | Triggers on a change of control | 7 |
| BG-202 | Triggers on a land being played (landfall is an enters trigger) | 48 |
| BG-203 | Triggers on a token being created | 5 |
| BG-204 | Triggers on a named game action (monstrous, crewed, explored, voted, rolled a die, completed a dungeon...) | 207 |
| BG-205 | Triggers of the Un-set subgames (contraptions, attractions, stickers, prizes) | 55 |
| BG-206 | Planechase / Archenemy triggers (planeswalk, chaos, set a scheme in motion) | 257 |

### Static abilities

| Id | What the screen has to do | Card scripts |
|---|---|---|
| BG-207 | Static power/toughness change (lords, Auras, Equipment) | 2,177 |
| BG-208 | Static grant or removal of a keyword | 1,985 |
| BG-209 | Static grant of an ability, trigger or other text | 784 |
| BG-210 | Static change of types, colours or name | 400 |
| BG-211 | Static 'loses all abilities' | 60 |
| BG-212 | Permission to play, cast or look at cards from another zone | 680 |
| BG-213 | Static change to a player (hand size, land plays, a keyword on the player) | 159 |
| BG-214 | Static control change ('you control enchanted creature') | 44 |
| BG-215 | Characteristic-defining ability (power/toughness or colour set by a count) | 265 |
| BG-216 | Can block an additional creature, or any number | 32 |
| BG-217 | Another player chooses how your creatures attack or block | 6 |
| BG-218 | Can't attack or block, or limits on who may block or be attacked | 1,112 |
| BG-219 | Must attack or must block | 189 |
| BG-220 | A cost to attack or block (pay or it can't) | 60 |
| BG-221 | A rule about combat damage (assigns as though unblocked, toughness as damage, can't be prevented) | 105 |
| BG-222 | Costs more or less to cast or activate | 686 |
| BG-223 | Static alternative cost ('you may pay X rather than') | 150 |
| BG-224 | Static optional extra cost | 40 |
| BG-225 | Can't cast, play, activate or copy | 214 |
| BG-226 | May cast as though it had flash / activate as though it had haste | 77 |
| BG-227 | Rules about targeting (can't be the target, must target, ignore hexproof) | 41 |
| BG-228 | A player's life total can't change, or they can't gain, lose or pay life | 37 |
| BG-229 | A game action can't happen (draw, discard, sacrifice, exile, attach, transform, phase...) | 77 |
| BG-230 | Rules about mana (spend as though any colour, doesn't empty, restrictions) | 28 |
| BG-231 | A game rule is changed (triggers twice, legend rule off, extra loyalty uses, untap in other turns) | 122 |
| BG-390 | You may vote an additional time | 3 |
| BG-391 | You get an additional vote (not a choice) | 1 |
| BG-392 | You choose how each player votes | 1 |
| BG-393 | An opponent faces each villainous choice an additional time | 1 |
| BG-394 | Pay a cost to ignore a permanent's effect until end of turn | 4 |
| BG-395 | You control opponents while they search their libraries | 1 |
| BG-396 | Lethal damage to your creatures is read from their power | 1 |

### Replacements

| Id | What the screen has to do | Card scripts |
|---|---|---|
| BG-232 | Enters-the-battlefield replacement (tapped, with counters, as a copy, with a choice) | 959 |
| BG-233 | 'If it would go to a zone, it goes elsewhere instead' | 142 |
| BG-234 | Damage prevented, changed or redirected | 465 |
| BG-235 | Doesn't untap (untap step replaced) | 213 |
| BG-236 | Can't be countered | 119 |
| BG-237 | A draw is replaced | 53 |
| BG-238 | Counters placed or removed are changed (doubling, one more, one fewer) | 39 |
| BG-239 | Tokens created are changed (doubling, different tokens) | 37 |
| BG-240 | A player can't lose or can't win the game | 29 |
| BG-241 | Life gain, life loss or life payment is replaced | 34 |
| BG-242 | A step, phase or turn is skipped or replaced | 26 |
| BG-243 | Mana produced or lost is changed | 23 |
| BG-244 | A named game action is replaced (destroy, turn face up, roll, mill, scry, explore, transform...) | 41 |
| BG-245 | Replacements for contraptions, the planar die and schemes | 6 |

### Keywords

| Id | What the screen has to do | Card scripts |
|---|---|---|
| BG-246 | Printed combat keyword shown as a keyword mark (flying, trample, deathtouch...) | 7,484 |
| BG-247 | Hexproof, shroud, protection: limits what can target, block, damage or attach | 329 |
| BG-248 | Ward: the opponent pays or the spell is countered | 218 |
| BG-249 | Banding | 25 |
| BG-250 | Timing keyword (flash, split second) | 664 |
| BG-251 | Keyword that only sets characteristics (changeling, devoid) | 202 |
| BG-252 | Phasing keyword | 13 |
| BG-253 | Keyword that is a trigger with no choice (exalted, prowess, undying, storm...) | 488 |
| BG-254 | Keyword that is a trigger with a choice, a target or a payment (extort, exploit, mentor, annihilator...) | 316 |
| BG-255 | Keyword giving another way or place to cast (flashback, madness, evoke, escape, foretell, plot, warp...) | 1,082 |
| BG-256 | Keyword adding an optional or repeatable cost as you cast (kicker, buyback, bargain, spree...) | 568 |
| BG-257 | Keyword that pays part of the cost another way (convoke, improvise, delve, affinity, assist) | 258 |
| BG-258 | Keyword that is an activated ability on the board (level up, outlast, reconfigure, craft...) | 1,063 |
| BG-259 | Keyword activated from hand or graveyard (cycling, ninjutsu, unearth, embalm, scavenge...) | 612 |
| BG-260 | Keyword that changes how the card enters (counters, a choice, a reveal, a sacrifice) | 1,342 |
| BG-261 | Face-down keywords (morph, megamorph, disguise) | 231 |
| BG-262 | Keyword that copies the spell or casts more for free (storm, cascade, replicate, rebound, cipher...) | 196 |
| BG-263 | Keyword with a recurring payment or a countdown (cumulative upkeep, echo, fading, vanishing, suspend) | 241 |
| BG-264 | Deck-building or before-the-game keyword (partner, companion, commander text, deck limits, opening-hand cards) | 281 |
| BG-265 | Daybound / nightbound | 36 |
| BG-266 | Printed attack or block rule (can't attack alone, must be blocked, all able must block) | 52 |
| BG-267 | Printed 'prevent all damage that would be dealt to it' | 9 |
| BG-268 | May choose not to untap during the untap step | 46 |
| BG-269 | Pairing keywords (soulbond, partner-style in play) | 43 |
| BG-270 | Un-set keywords (visit, sticker sheet, dice modifiers, space sculptor) | 75 |
| BG-271 | Digital-only keywords (starting intensity, specialize, double team) | 58 |
| BG-272 | Ascend: the city's blessing, kept for the rest of the game | 30 |
| BG-273 | One-card keyword lines written as a sentence | 5 |

### Durations and grants

| Id | What the screen has to do | Card scripts |
|---|---|---|
| BG-274 | Effect that lasts until end of turn | 6,769 |
| BG-275 | Effect that lasts into a later turn (until your next turn, your next end step...) | 301 |
| BG-276 | Effect that lasts until end of combat | 48 |
| BG-277 | Effect that lasts 'for as long as' (the source stays, stays tapped, stays attached) | 280 |
| BG-278 | Effect with no end (the rest of the game) | 805 |
| BG-279 | Keyword granted for a time by a spell or ability | 2,780 |
| BG-280 | Keyword granted by a static ability (lord, Aura, Equipment) | 1,925 |

### Cards moving between zones (chosen cards)

| Id | What the screen has to do | Card scripts |
|---|---|---|
| BG-316 | Move chosen cards: battlefield to ante | 1 |
| BG-317 | Move chosen cards: battlefield to command | 1 |
| BG-318 | Move chosen cards: battlefield to exile | 798 |
| BG-319 | Move chosen cards: battlefield to graveyard | 1 |
| BG-320 | Move chosen cards: battlefield to hand | 676 |
| BG-321 | Move chosen cards: battlefield to library | 165 |
| BG-322 | Move chosen cards: a card the effect names to battlefield | 5 |
| BG-323 | Move chosen cards: a card the effect names to exile | 1 |
| BG-324 | Move chosen cards: a card the effect names to hand | 1 |
| BG-325 | Move chosen cards: a card the effect names to library | 10 |
| BG-326 | Move chosen cards: command to battlefield | 2 |
| BG-327 | Move chosen cards: command to exile | 194 |
| BG-328 | Move chosen cards: command to hand | 3 |
| BG-329 | Move chosen cards: exile to battlefield | 263 |
| BG-330 | Move chosen cards: exile to graveyard | 22 |
| BG-331 | Move chosen cards: exile to hand | 65 |
| BG-332 | Move chosen cards: exile to library | 9 |
| BG-333 | Move chosen cards: graveyard to battlefield | 802 |
| BG-334 | Move chosen cards: graveyard to exile | 405 |
| BG-335 | Move chosen cards: graveyard to hand | 759 |
| BG-336 | Move chosen cards: graveyard to library | 144 |
| BG-337 | Move chosen cards: hand to battlefield | 254 |
| BG-338 | Move chosen cards: hand to command | 1 |
| BG-339 | Move chosen cards: hand to exile | 142 |
| BG-340 | Move chosen cards: hand to graveyard | 3 |
| BG-341 | Move chosen cards: hand to hand | 1 |
| BG-342 | Move chosen cards: hand to library | 52 |
| BG-343 | Move chosen cards: hand to sideboard | 1 |
| BG-344 | Move chosen cards: library to ante | 1 |
| BG-345 | Move chosen cards: library to battlefield | 501 |
| BG-346 | Move chosen cards: library to exile | 90 |
| BG-347 | Move chosen cards: library to graveyard | 54 |
| BG-348 | Move chosen cards: library to hand | 478 |
| BG-349 | Move chosen cards: library to library | 101 |
| BG-350 | Move chosen cards: several zones to battlefield | 104 |
| BG-351 | Move chosen cards: several zones to exile | 93 |
| BG-352 | Move chosen cards: several zones to graveyard | 11 |
| BG-353 | Move chosen cards: several zones to hand | 70 |
| BG-354 | Move chosen cards: several zones to library | 21 |
| BG-355 | Move chosen cards: sideboard to exile | 4 |
| BG-356 | Move chosen cards: sideboard to hand | 15 |
| BG-357 | Move chosen cards: sideboard to library | 2 |
| BG-358 | Move chosen cards: stack to exile | 146 |
| BG-359 | Move chosen cards: stack to hand | 32 |
| BG-360 | Move chosen cards: stack to library | 21 |
| BG-397 | Reveal exactly so many different cards from outside the game; an opponent chooses which you keep | 2 |

### Cards moving between zones (every card of a kind)

| Id | What the screen has to do | Card scripts |
|---|---|---|
| BG-361 | Move every card of a kind: ante to graveyard | 1 |
| BG-362 | Move every card of a kind: battlefield to command | 1 |
| BG-363 | Move every card of a kind: battlefield to exile | 89 |
| BG-364 | Move every card of a kind: battlefield to hand | 70 |
| BG-365 | Move every card of a kind: battlefield to library | 10 |
| BG-366 | Move every card of a kind: command to battlefield | 1 |
| BG-367 | Move every card of a kind: command to exile | 1 |
| BG-368 | Move every card of a kind: exile to battlefield | 36 |
| BG-369 | Move every card of a kind: exile to graveyard | 8 |
| BG-370 | Move every card of a kind: exile to hand | 21 |
| BG-371 | Move every card of a kind: exile to library | 25 |
| BG-372 | Move every card of a kind: graveyard to battlefield | 72 |
| BG-373 | Move every card of a kind: graveyard to exile | 106 |
| BG-374 | Move every card of a kind: graveyard to hand | 20 |
| BG-375 | Move every card of a kind: graveyard to library | 36 |
| BG-376 | Move every card of a kind: hand to battlefield | 2 |
| BG-377 | Move every card of a kind: hand to exile | 19 |
| BG-378 | Move every card of a kind: hand to graveyard | 1 |
| BG-379 | Move every card of a kind: hand to library | 16 |
| BG-380 | Move every card of a kind: library to battlefield | 10 |
| BG-381 | Move every card of a kind: library to exile | 16 |
| BG-382 | Move every card of a kind: library to graveyard | 11 |
| BG-383 | Move every card of a kind: library to hand | 13 |
| BG-384 | Move every card of a kind: library to library | 32 |
| BG-385 | Move every card of a kind: several zones to battlefield | 1 |
| BG-386 | Move every card of a kind: several zones to exile | 8 |
| BG-387 | Move every card of a kind: several zones to hand | 7 |
| BG-388 | Move every card of a kind: several zones to library | 25 |
| BG-389 | Move every card of a kind: stack to exile | 1 |

## The nine rule-book keywords with no same-named Forge keyword (Finding 4)

None is missing from Forge. Each is built another way (SOURCE: the Forge class named; counts RUN).

| Rule-book keyword | How Forge builds it | Card scripts |
|---|---|---|
| Boast | A flag on the activated ability (`Boast$ True`). `SpellAbility.isBoast`; `SpellAbilityRestriction` allows it once a turn. | 19 |
| Cleave | No keyword at all. The card has two spell abilities; the cleave one carries the cleave cost, the label "Cleave" and the shorter text. | 12 |
| Daybound and Nightbound | Two separate entries in Forge's keyword list, Daybound and Nightbound, one on each face. | 36 (each has both) |
| Exhaust | A flag on the activated ability (`Exhaust$ True`). `SpellAbility.isExhaust`; once a game, counted by `getActivationsThisGame`. | 42 |
| Forecast | A flag on an ability activated from the hand (`Forecast$ True`); `SpellAbilityEffect` adds the label. | 12 |
| Max speed | A condition on a static ability (`Condition$ MaxSpeed`), true when `Player.maxSpeed()` is; the speed itself comes from the Start your engines keyword. | 43 |
| Power-up | A flag on the activated ability (`PowerUp$ True`). `SpellAbility.isPowerUp`; once a game; cheaper the turn the card entered (`CostAdjustment`). | 37 |
| Solved | A state on the card (`Card.isSolved`), set by the alter-attribute effect; the Case's later abilities test `IsSolved`. | 15 |
| Visit | A keyword line in the script (`K:Visit`) that `CardFactoryUtil` turns into a trigger on the Attraction being visited; it has no entry in the keyword list. | 23 |

For the screen: Boast, Exhaust, Forecast and Power-up are activated abilities with a use limit (group "ability with a use limit or timing rule"); whether one has been used is in the status table below. Visit is Un-set (Attractions).

## The status backlog

Counts are card scripts that use the thing (RUN, `backlog.py`; the patterns are in `status-and-keyword-counts.json`). "Where Forge holds it" is SOURCE (`forge-game`, class and method). "Patch needed" asks only whether the worker can read it from Forge's public game state. "Arena sends it today" is SOURCE: a search of the worker for the Forge method and of the snapshot's fields.

| State | Card scripts | Where Forge holds it | Patch needed? | Arena sends it today? |
|---|---|---|---|---|
| Exerted | 36 | `Card.isExertedBy(player)`; also `Card.canUntap` | No | No. The exert question is asked (`exertAttackers`), the state is not sent. |
| Goaded | 89 | `Card.isGoaded()`, `Card.getGoaded()` (by whom) | No | No |
| Monstrous | 37 | `Card.isMonstrous()` | No | No (its counters are sent) |
| Renowned | 22 | `Card.isRenowned()` | No | No (its counter is sent) |
| Suspected | 25 | `Card.isSuspected()` | No | No. THINK: the menace it grants may show as a gained keyword. |
| Saddled | 38 | `Card.isSaddled()`, `getSaddledByThisTurn()` | No | No |
| Class level | 38 | `Card.getClassLevel()`, also on `CardView` | No | No |
| Case solved | 15 | `Card.isSolved()` | No | No |
| Doesn't untap | 324 | No flag. `Card.canUntap(player, true)` answers it (exert, the hidden "doesn't untap" keyword, and untap replacements). | No | No |
| Leaves at end of turn: unearth, dash, blitz, encore | 125 | Unearth: `Card.isUnearthed()`. Dash and blitz: the way it was cast (`Card.getCastSA()`, alternative cost). The return itself is a delayed trigger. | Unsure | No |
| Leaves at end of turn: other effects | 196 | A delayed trigger held in `TriggerHandler` (its list has no public reader); Forge also leaves a hint on the card (`EndOfTurnLeavePlay`) for some effects. | Unsure: the hint is not complete (THINK); the delayed-trigger list would need a patch or a worker-side record. | No |
| Player hexproof or shroud | 20 | `Player.hasKeyword(...)`, `Player.getKeywords()` | No | No |
| Can't lose / can't win | 29 | `Player.cantLose()`, `cantLoseForZeroOrLessLife()`, `cantWin()` | No | No |
| Life can't change | 34 | `Player.canGainLife()`, `Player.canLoseLife()` | No | No |
| Exhaust used | 42 | `SpellAbility.isExhaust()` with `getActivationsThisGame()` | No | No |
| Power-up used | 37 | `SpellAbility.isPowerUp()` with `getActivationsThisGame()` | No | No |
| Battle protector | 37 | `Card.getProtectingPlayer()`, also on `CardView` | No | No |
| Player speed | 49 | `Player.getSpeed()`, `Player.maxSpeed()` | No | No |
| Harnessed | 2 | `Card.isHarnessed()` | No | No |
| Detained | 13 | `Card.isDetained()` | No | No |
| Can't attack or block for a time | 133 | A hidden keyword on the card ("can't block", "can't attack or block") or a static ability; readable through `Card.hasKeyword` and Forge's combat checks | Unsure (several ways it is written) | Partly: "can't be blocked" is sent; "can't block" is not |
| Chosen name | 104 | `Card.getNamedCard()`, also on `CardView` | No | No (the choice is reported once, not kept on the card) |
| Chosen type | 179 | `Card.getChosenType()`, also on `CardView` | No | No (same) |
| Chosen colour | 135 | `Card.getChosenColors()`, also on `CardView` | No | No (same) |
| Plotted | 39 | `Card.isPlotted()` | No | Partly: the worker reads it to offer the free cast from exile (`PileUses`); no mark |
| Warped | 37 | `Card.isWarped()` (in exile, exiled by warp) | No | No |

Reading: almost every status on the list can be read from Forge without a patch and none is sent today, so the work is in the worker's snapshot and on the screen, which protects the Forge boundary. The two "unsure" rows (leaves at end of turn, temporary can't attack or block) are the ones that may need either a worker-side record or a patch; each needs a small experiment before anyone says which. *(2026-12-22, a documentation check: the "Arena sends it today?" column is the 2026-12-09 reading. Standard 6 (Decisions 49-52, 69 and 87; specs 0185, 0186, 0196, 0197 and 0213) sends and shows most of these rows now, both "unsure" rows included (leaves at a set time, can't attack or block), from `States.java` and `PlayerStates.java`; the sigils are in `../PHASE_12_APPROVED_STANDARDS.md` Standard 6.)*

## Limits of the method

- **Accounted is the weakest label.** The mapper places a line by its kind and a chosen set of parameters. It does not read every parameter: 157 trigger parameter names, 829 ability parameter names, 69 replacement parameter names, 109 static parameter names are never looked at (the commonest are listed in `coverage-summary.json`). Many are wording or AI hints; some change what the screen must do (conditions, "only if", who pays, where the rest of the cards go). So two cards in one group can still differ. Decision 8's spot checks exist for this.
- **An empty unknown list is not a pass mark.** It means the tables cover Forge's kinds, not that 34,011 cards are understood.
- **Groups are by line, not by sentence.** A card's follow-up steps are separate lines, so "choose a target, then put counters on it" is two groups on one card, not one combined group. Combined groups (Decision 8's own example) are the next refinement.
- **Keyword cards are grouped by the keyword's kind.** What Forge builds from a keyword in code (for example the trigger behind Visit, or the two abilities behind cycling) is not in the script, so it is not broken down here.
- **Screen pieces are named, not seen.** The question names and snapshot fields are real (SOURCE); whether each is the right piece for the group, and how it looks, is THINK until seen on screen.
- **Questions through helper code are not followed** when listing what an effect kind can ask.
- **Default durations** ("until end of turn" when the script gives none) are taken from the effect kind, not checked per card.
- **Interactions are out of reach of a per-card register:** two replacement effects at once, trigger ordering, long stacks, crowded boards. These need their own on-screen tests (Decision 8).
- **Not done:** the official card list was not compared with Forge's scripts (the "about 26 cards Forge lacks" figure is from October and from another project's data); no Forge was run, so "which scripts Forge really loads" is a flag, not a fact; token scripts are accounted but not tied to the cards that make them; the Mechanics Lab's passed cards were not tied to groups. *(2026-12-22, a documentation check: since Gate 9 each group's machine check is a named Lab or e2e run, the "Lab / e2e" column of `group-verification.md`.)*
