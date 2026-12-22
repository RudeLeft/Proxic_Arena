# Gate 7 proposal: card information (the Inspection and Information Standard)

*A dated proposal, kept as it was written. What the owner approved is `../PHASE_12_APPROVED_STANDARDS.md` Standard 6, with its Decisions. (2026-12-22, a documentation check.)*

Phase 12, Gate 7: inspection, card and player states, and ability indicators (master prompt
section 8, the section 10 status backlog and mark key, and the section 8A rows for card interaction
states, information density, graphical asset quality and player perspectives; section 2A for full
population accounting). Written 2026-12-10 from main at 730dafce (1.95.0 plus the Phase 12 records).
A proposal only: nothing here is approved, and nothing in the game changes until the owner answers on
the Gate 7 canvas (master prompt 11B; Decisions 1, 3, 4, 7, 13).

**Phase 1 and Phase 2.** Phase 1 was code, documents, the card data and history only. Phase 2
(2026-12-10) played four real games on stack B (port 8081, 1.95.0 plus spec 0173, test deals on) from
both seats and checked each finding against the real page: section P, just before section H, lists
each one as **RUN** (seen on the page) or **INFERENCE** (not shown on the page this time), with its
frames. Stack B has no card pictures: every card is a flat colour block, so the frames show marks,
numbers and words, never art.

Sources: the Gate 2 inventory `inventory/card-and-player-state.md` (findings F-CARD-01 to F-CARD-24,
written at 1.91.1 and re-checked here against 1.95.0), `inventory/look.md`, `inventory/card-coverage.md`,
the card register (`register/`, and its full files in `local/notes/phase-12/register/`), Standards 1-4
and Decisions 1-45, specs 0045, 0076, 0078, 0080, 0085, 0086, 0087, 0101, 0111, 0168, 0171, the Phase 10
deep dives in `local/notes/`, the worker and page code at 730dafce, and Forge 2.0.16
(`local/forge-2.0.16-src`, read only).

Labels, as in Gates 2, 5 and 6: **SOURCE** = read in the code; **RUN** = a script run for this
proposal (the scripts are in the session scratchpad, named `g7-count.py`, `g7-count2.py`,
`g7-buckets.py`; their method is in section B1); **THINK** = my judgement or inference, not checked on
screen. In section P only: **RUN** = seen on the real page in Phase 2; **INFERENCE** = still from the
code, because the games did not reach that state.

Not in this gate: the stack card's own squares (copy, split second, can't be countered, X, modes) and
the casting card belong to side gate 7a (Decision 45, `GATE_7A_CASTING_STACK_PROPOSAL.md`); this
proposal only asks that they use the same icon family (D2).

---

## Plain-English summary (for the owner)

**What this gate is about.** Everything a card on the battlefield can be, have or be stopped from
doing: flying, deathtouch, haste, a +1/+1 counter, "can't block", goaded, paired, equipped, face down,
phased out. And the same for players: the monarch, poison, "can't lose the game". This gate decides
what you can see on the card at a glance, what you see when you look closer, and what the little
pictures mean.

**What the game does today, in one paragraph.** The game knows nearly everything (Forge tracks it
all). Arena's worker sends a good part of it: every keyword a creature has right now, which of them
were given by another card, counters, damage, attachments, pairs, phasing, shields. The page then
shows only a few of those on the card: protection-type marks always, flying as a hovering card, ten
keywords only when another card gave them, and six combat keywords only once the creature is already
in combat. Right-click opens the close-up, which lists the keywords in one line but never says which
were printed, which were given, by what, or until when, and never explains the little square marks.

**The ten things that matter most.**

1. **Your own example fails.** You are choosing attackers. The other player's Vampire Nighthawk has
   deathtouch printed on it. Nothing on the card says so until you have already attacked. Only a
   creature that was *given* deathtouch by another card shows the skull (F-CARD-01, still true).
2. **Haste from another card is shown; printed haste is not.** A Grizzly Bears that gets haste from
   Fires of Yavimaya wears a haste mark, all game long, even on turns where haste no longer matters.
   A Raging Goblin (printed haste) shows nothing except that it has no "zZz".
3. **Lords and anthems.** Goblin King gives other Goblins +1/+1 and mountainwalk. The Goblins' number
   turns green, but mountainwalk has no mark at all: only ten given keywords have pictures. About 241
   cards give a combat keyword that has no mark today (defender, fear, landwalk, infect, wither,
   shadow and more).
4. **"Can't attack" and "can't block" are invisible.** Pacifism, a goad, a detain: the game knows, but
   Arena does not send any of them (decayed is sent as a word, with no mark). About 835 cards make a creature unable to attack or
   block, force it to, goad it or detain it.
5. **Where an effect came from, and how long it lasts, is never shown.** "Trample, from Rancor, while
   attached" and "+3/+3, from Giant Growth, until end of turn" are both knowable exactly, but not sent.
6. **There is no mark key.** About 30 different square pictures are explained only by a browser
   tooltip on the whole column.
7. **Busy cards fold the wrong things.** On a crowded attacking creature the given combat keywords
   are the first to fold into "··· N", and with five or more never-fold marks they are drawn on top of
   each other (F-CARD-05, F-CARD-06).
8. **The square marks still have gold rims.** Since Standard 2, gold means "you can choose this".
   The marks need a new rim (Decision 27 left icons to this gate).
9. **A face-down disguise creature shows no ward to the other player.** By the rules it is a 2/2
   with ward {2}, and that is public, but the other player's view gets no keywords at all for a
   face-down card.
10. **Players.** Hexproof for a player (Leyline of Sanctity), "you can't lose the game" (Platinum
    Angel), "your life can't change" (Teferi's Protection) and speed (Start your engines) are not
    sent. The monarch, initiative, poison and the rest are already shown well.

**What the real games showed (Phase 2, section P).** Items 1 to 6, 8 and 10 were seen on the page,
from both seats. Two things were better than this summary first said: the board tooltip and the
close-up already say where each *counter* came from ("a flying counter, the last from Abigale's
trigger"), and the close-up names a creature's Auras and Equipment ("Attached: Rancor,
Bonesplitter"), though not what they give. Three things were worse or new:

- **A goaded creature is invisible, and the game blames you for it.** Choosing "No attacks" with a
  goaded creature got "That attack breaks a rule: a creature must attack", without saying which
  creature; nothing on the board marks it.
- **A keyword counter shows twice.** A creature with a flying counter wears a grey "Fl 1" badge
  (too small to read) and also a "Flying (gained)" square.
- **Teferi's Protection says "life can't change" once,** in the report window, and then the plate
  shows nothing for the rest of the turn.

Items 7 and 9 (the wrong fold and overlapping marks; the face-down disguise creature's ward) were not
reached in these games and stay INFERENCE; so does the Compact card size, which no game reached.

**How big the job is (counted, not sampled).** Every one of the 34,059 card files Arena can offer
plus 864 token files was read. Forge has 203 keyword kinds; 31 need a mark at a glance, 37 a compact
summary, 20 only the close-up, and 115 need nothing on a battlefield card (they matter only while
casting, in a graveyard, or are already drawn another way). Add 58 card states (24 not sent today),
25 player states (8 not sent), 237 kinds of counter (8 have pictures), and 45 unusual keyword lines.

**What we ask you (7 questions, all on the Gate 7 canvas).**

- D1: which abilities sit on the card all the time. Recommended: the combat set (about 30 kinds,
  printed or given), always, so the deathtouch is there before you attack; haste only while it matters.
- D2: the look of the marks, where they sit, their order, and what happens on a crowded card.
- D3: how a given ability looks different from a printed one, and where you see what gave it.
- D4: counters versus "until end of turn" changes versus damage, in the card's number.
- D5: the close-up's new layout: what the card can do now, what changed it, and the mark key.
- D6: player statuses on the plate.
- D7: the mark key, and what "I want 6 mark keys" meant.

**The question about "6 mark keys".** On 2026-11-13 you answered the second Phase 10 deep dive by item
number ("5 · Speed checks" became spec 0090 the same day). Item **6** of that list was exactly "the
close-up lists each square with its picture and one line of words, in the same order as on the card".
So we read "I want 6 mark keys" as **"I want item 6, the mark key"**, not "six marks" or "room for
six". We ask you to confirm (section C).

---

## A. What a player can see about a card today

### A1. The channels (SOURCE)

| Channel | What it is | Opened by | Code |
|---|---|---|---|
| The card face | Name bar, type bar, the P/T or loyalty number, the word tag (TAPPED, ATTACKING, BLOCKING, TARGET), the zZz, the lean when tapped, the hover for flying | Always there | `Board.tsx` `tableCard`, `CardFace`; `SizeFigure.tsx` |
| The mark column | Round counter badges and gold-rimmed square marks, up the card's lower left, in up to two columns | Always there; pointing gives one browser tooltip for the whole column | `CardBadges.tsx` `CardBadgesView`, `placeBadges`; `marks.tsx` `cardMarks`, `MarkIcon` |
| Tabs | An Aura or Equipment as a named tab on its host's right edge; held exiled cards as a picture tab | Always there | `Board.tsx` `tableCard`; `layout.ts` `tabRoom` |
| The reading card | A big copy of a hand card while you point at it | Pointing at your hand only (spec 0094) | `Board.tsx` `ReadingCardView` |
| The close-up | The big picture plus text facts | Right-click on any card, or "Look closer" in the action pop-up | `GameScreen.tsx` `Inspect`, `InspectFacts`, `InspectChips` |
| The plate, tray and header | Life shield, poison ring, prevent badge, crown and initiative on the face, the control chain, counts; the tray's badges and its one list with plain words; day or night in the header | Always there; a click opens the tray list | `GameScreen.tsx`; `playerMarks.tsx`; `StatusTray.tsx`; `DayMedallion.tsx` |
| Reports and the play log | What happened, with pictures | As things happen | spec 0045, Decision 30 |

### A2. The full table: each piece of card information today

"Sent" names the worker field (`ViewerSnapshot.java` `describe`, `Marks.java`, `PlayerMarks.java`).
"Same for the other player" means both seats and a spectator see the same, unless the row says
otherwise. All SOURCE unless marked.

| What | Sent? | On the card | In the close-up | Same for the other player? | Gap |
|---|---|---|---|---|---|
| Printed abilities (keywords) | `keywords` (every keyword it has now, after every effect) | Hexproof, shroud, protection, ward: a square always. Flying: the card hovers. First strike, double strike, deathtouch, trample, menace, lifelink: a square only during combat and only on attackers, blockers and offered blockers (spec 0101 item 3). Everything else: nothing | One comma line of every keyword now | Yes for a face-up card. A face-down card: the other player gets no keywords at all | Printed combat keywords invisible before combat (F-CARD-01); defender, infect, reach, vigilance, landwalk and others never marked when printed |
| Printed non-keyword abilities ("{T}: add {G}", "Whenever...") | No rules text is sent; only the action pop-up lists the controller's usable abilities | The picture's printed text, which is wrong when abilities were removed | The picture only; a card with no picture shows none (F-CARD-24) | The other player has only the picture | Text that is no longer true (Humility) still shows in the picture |
| Abilities given by another card: keywords (auras, equipment, anthems, lords) | `gained` (keywords now minus the face's printed ones, `Marks.gained`) | A gold-rimmed square for ten: flying, first strike, double strike, deathtouch, trample, menace, haste, lifelink, vigilance, reach. Rises in, shrinks away when it ends (spec 0085). Tooltip "Haste (gained)" | Not marked as given: it is just in the keyword line | Yes | Twenty-one other glance keywords (D1) have no mark when given; no source, no duration (F-CARD-02, F-CARD-07) |
| Abilities given: activated, triggered, static (Cryptolith Rite's mana ability, "Equipped creature has...") | No | Nothing | Nothing | The controller sees a usable one in the action pop-up; the other player sees nothing | Gap: not sent (about 696 scripts give such abilities, B2) |
| "Can't be blocked", given | `unblockable` (a CantBlockBy static naming no blocker, not printed, `Marks.unblockable`) | A square (arrow through a wall) | Nothing (F-CARD-04) | Yes | "Can't be blocked except by..." is not sent (STUB-005) |
| Abilities removed: all (Humility, Turn to Frog) | `lostAbilities` (`Marks.lostAll`) | A grey struck sparkle square; printed marks drop | Nothing; the keyword line is just empty | Yes | Close-up says nothing; the picture still shows the printed text |
| One ability removed (Gravity Sphere: all creatures lose flying) | Only by its absence from `keywords` | The hover stops | The word is missing | Yes | No sign that it was removed, or by what |
| +1/+1 and -1/-1 counters | `counters` [{name, count}], `counterFrom` (spec 0045: the stack object resolving when it was put on) | A round badge each kind with a number (green up arrow, red down arrow); the number in the bar includes them | One line per kind, in words, with where the last came from | Yes, face-down too | Indistinguishable in the bar from temporary changes |
| Loyalty | `counters` LOYALTY | The bottom-bar number (purple frame) | The counter line | Yes | None found |
| Other counters | `counters` | Eight kinds have pictures (charge, shield, stun, oil, lore, time, +1/+1, -1/-1); any other is a grey badge with two letters; a fourth kind folds into "··· N" | Each in words | Yes | 229 kinds read as two letters ("DE" for a battle's defense, "Fl" for a flying counter) (F-CARD-17) |
| Temporary P/T changes (Giant Growth, an anthem) | Only inside `power` / `toughness`; `basePower` / `baseToughness` give the printed size | The number turns green when bigger than printed, orange when smaller (spec 0171) | Printed size struck through, then the size now | Yes | Counters, anthems, "until end of turn" and a set size (Turn to Frog) all look the same; nothing says what is temporary |
| Damage marked | `damage` | The toughness shows what is left, in orange ("4/1" on a 4/4 with 3 damage, spec 0078 item 6) | "4/4, with 3 damage" | Yes | Colour alone tells it from a -0/-3 effect (F-CARD-10) |
| Summoning sickness / haste | `sick` (Forge's `CardView.isSick`, already false with haste) | "zZz" at the upper left while sick; nothing with haste | Chip "New this turn: can't attack yet" | Yes | Printed haste is never marked; given haste is marked all game |
| Tapped | `tapped` | 5 degree lean, darker, TAPPED tag unless a stronger tag takes the slot | Chip | Yes | One tag slot (F-CARD-11) |
| Attacking / blocking | `attacking`, `blocking`, `combat` | Orange ring and ATTACKING tag; blue ring and BLOCKING tag; lines | Chips | Yes | "Blocked" has no state of its own (F-CARD-12) |
| Phased out | `phasedOut` | See-through grey ghost, shimmer, pale-blue square, not clickable (spec 0080) | Nothing | Yes | Close-up silent (F-CARD-04) |
| Face-down | `faceDown`, `known` | Card back, "Face-down" bar, 2/2; its controller sees the real name | "Face down" box for the other player | The other player: name, keywords, printing withheld; public marks (tapped, phased, shields, indestructible, prevent, pair, counters, damage) kept | A disguise or cloak creature's ward {2} and any keyword another card gave it are public but not sent (new finding G7-04) |
| Transformed (which face is up) | `face`, `faces` | The face that is up | The face that is up; no way to see the other face (F-CARD-22) | Yes | Can't read what it turns into |
| Copy of | `copy`, `copyOf` | A square (two cards) | Nothing | Yes (`copyOf` stripped when that card is hidden) | Close-up silent |
| Attachments | `attachedTo`, `attachedToPlayer` | Tabs on the host; a Curse on the player's plate | "Attached: ..." on the host, "On: ..." on the attachment | Yes | What each attachment gives is not listed |
| Soulbond pair | `pairedWith` (spec 0111) | Gold chain-link square on both; pointing lifts the partner | "Paired with: ..." | Yes | The model to follow |
| Held cards (Banishing Light, imprint, hideaway) | `holds` | A picture tab on the holder | Only the held card says "Exiled by" | Yes, a hidden held card is a back | Holder's close-up does not list them |
| Can't attack / can't block (Pacifism, decayed, Unleash), must attack, lure | No (statics and hidden keywords are not sent) | Nothing | Nothing | - | Gap (G7-02) |
| Goad | No | Nothing | Nothing | - | Gap; backlog |
| Monarch, initiative | `designations` | Crown on the face picture; initiative mark on its corner | (players have no close-up) | Yes | None |
| The Ring | `ringBearer`, `ringTempted`, `command` | Ring square on the bearer; Ring badge with count in the tray | Chip "Ring-bearer" | Yes | None |
| Day / night | `dayTime` | Medallion and a word in the turn header | - | Yes | None |
| Emblems | `emblems`, `command`, `commandWords` | Tray tile with the planeswalker's picture; the list says what it does | - | Yes | None |
| The dungeon | `command` (room), `dungeonsCompleted` | Small map card with a marker | - | Yes | Completed dungeons sent, shown nowhere (F-CARD-15) |
| Poison, energy, experience, rad, tickets | player `counters` | Poison: drop badge with ten notches by the life shield. The others: tray badges | - | Yes | None |
| Player statuses: hexproof, can't lose, life can't change, speed, Silence | No | Nothing | - | - | Gap (G7-09) |

### A3. The haste case, exactly (SOURCE)

**"If a creature currently has haste, it must be recognizable as having haste, including when granted
by another card."**

- **Given by another card** (Fires of Yavimaya, Fervor, a kicked Goblin Bushwhacker): `gained` contains "Haste" (`Marks.gained`: Forge's keywords now, minus the
  face's intrinsic ones), so the card wears the haste square (speed lines and a chevron) and has no
  zZz. It keeps the square **every turn** while the effect lasts, including turns where haste changes
  nothing. Pointing at the column says "Haste (gained)" among the other words.
- **Printed** (Raging Goblin): no mark ever; the only sign is that a creature that came in this turn
  has no zZz. On any later turn a printed-haste creature and a plain one look the same.
- **In the close-up:** the word "Haste" in the keyword line, printed or given alike; no source, no
  duration.
- **Verdict:** the requirement holds for given haste on the card, fails for printed haste on the card
  outside the turn it matters, and fails in the close-up for "given by what". The same pattern holds
  for every keyword in D1's glance set.

**Goblin King** ("Other Goblin creatures get +1/+1 and have mountainwalk"): each other Goblin's number
turns green; `gained` holds "Mountainwalk", but mountainwalk is not one of the ten marked, so nothing
shows on the card; the close-up's line says "Mountainwalk" with nothing to say it came from Goblin King.
The source is knowable exactly: Forge stores each given keyword against the static ability that gave
it (`Card` `changedCardKeywords`, keyed by timestamp and static id; `KeywordInterface` `getStatic`).

### A4. The gap list

| # | Gap | Sent? | Shown? | Who it hurts |
|---|---|---|---|---|
| G7-01 | Printed combat keywords (deathtouch, first strike, trample, menace, lifelink, double strike) invisible before combat; reach, vigilance, defender, infect, wither, toxic, evasion keywords never marked when printed | Yes | No | The attacker, every turn (Decision 5's own case) |
| G7-02 | Can't attack / can't block / must attack / lure / goad / detain / "doesn't untap" | No | No | Both players planning combat (about 835 scripts, B2) |
| G7-03 | Where a given ability or P/T change came from, and until when | No | No | Anyone deciding what to remove or wait out |
| G7-04 | Face-down creature's public keywords (ward {2} from disguise and cloak; keywords other cards gave it) | No, to the other player | No | The other player, when targeting it |
| G7-05 | Given keywords outside the ten (defender, fear, intimidate, landwalk, shadow, horsemanship, skulk, infect, wither, toxic, banding, flanking, umbra armor, decayed, absorb) | Yes | No | Combat |
| G7-06 | Given non-keyword abilities (activated, triggered, static) | No | Controller's own pop-up only | The other player |
| G7-07 | One ability removed; what removed it | Only by absence | No | Both |
| G7-08 | Counters, temporary changes, set sizes and damage share one number and two colours | Partly | Colour only | Combat maths; colour-blind players |
| G7-09 | Player hexproof / shroud / protection, can't lose / can't win, life can't change, speed, can't cast (Silence), skip a turn or step, hand size, extra land plays | No | No | Targeting and lethal decisions |
| G7-10 | Backlog statuses: exerted, goaded, monstrous, renowned, suspected, saddled, harnessed, Class level, Case solved, chosen colour/type/name/player, leaves at end of turn, exhaust and power-up used, battle protector | No | No | See B5 |
| G7-11 | No mark key; one tooltip for the whole column | - | No | Every new player |
| G7-12 | Close-up silent on: given vs printed, sources, durations, unblockable, lost, copy-of, phased, shields, prevent, prepared, held cards, owner | Mostly sent | No | Anyone inspecting |
| G7-13 | Overflow: given combat keywords fold first; five or more never-fold marks are placed on top of each other | - | Wrong | Crowded combats |
| G7-14 | 229 counter kinds read as two grey letters; a battle's defense is "DE" | Yes | Poorly | Battles, many decks |
| G7-15 | Square marks use gold rims, which now means "you can choose" (Standard 2) | - | Conflicts | Everyone |
| G7-16 | The other face of a two-faced card can't be read; owner of a stolen card not shown; completed dungeons not shown | Yes | No | Low |
| G7-17 | Given haste is marked all game, printed haste never: the mark does not follow when haste matters | Yes | Inconsistent | Clutter and a missed rule |

---

## B. Population accounting

### B1. How it was counted (RUN)

- **Population:** every card script in `local/forge-2.0.16-src/forge-gui/res/cardsfolder` (34,465) and
  token script in `forge-gui/res/tokenscripts` (864), at the pinned Forge (583714b8). The register's
  406 excluded scripts (Forge variant cards Arena never offers, `register/coverage-summary.json`) are
  left out by joining on `coverage-register.jsonl` `status`, so the denominator is **34,059 cards +
  864 tokens = 34,923 scripts**. Unsupported (93, stickers) and unknown (24) cards are kept in.
- **Keywords:** Forge's own keyword list (`forge-game/.../keyword/Keyword.java`, 203 kinds; the
  register's `keywords-rules-vs-forge.json` compares them with the rules' 194). Every `K:` line on a
  card is mapped to its Forge kind by name prefix (printed); every `AddKeyword$`, `KW$` and
  `Keywords$` parameter is mapped the same way (given); `HIDDEN` keywords, `RemoveKeyword$` and
  `RemoveAllAbilities$` are counted separately. A count is the number of scripts carrying it at least
  once.
- **Other effects:** pattern counts over the same scripts for statics (`Mode$ CantAttack`,
  `CantBlock`, `MustAttack`...), given abilities (`AddAbility$`, `AddTrigger$`...), P/T changes, and
  each backlog status. These are text patterns: a count can be off by a few where a script words it
  unusually (stated per row as "about").
- **Counters:** Forge's `CounterEnumType` (237 kinds) against every `CounterType$` and `etbCounter`
  named in a script.
- **Statuses:** every card and player state Forge keeps that a player can need to see, listed from
  Forge's `Card` and `Player` getters (`isGoaded`, `isExertedBy`, `isDetained`, `isMonstrous`,
  `isRenowned`, `isSuspected`, `isSaddled`, `isHarnessed`, `getClassLevel`, `isSolved`,
  `getChosenColor`, `getNamedCard`, `getProtectingPlayer`, `Player` `getSpeed`, `cantLose`,
  `canGainLife`, `getMaxHandSize`...) and from the Gate 2 inventory's sent fields.
- **Bucketing:** each kind gets one bucket by one question: *does a player need it to decide what to
  attack, block, target or answer, while looking at the battlefield?* Yes, every turn = glance. Yes,
  but only at a moment, or rarely = summary. Only to understand a card = inspect. No, because it only
  works while casting, from a pile or the deck, happens once, or is already drawn another way = not
  needed. The reason code is in the list.

### B2. The counts (RUN)

| Population | Count |
|---|---|
| Scripts read (cards + tokens, excluded left out) | 34,059 + 864 |
| Forge keyword kinds | 203 (197 printed on at least one card; 123 given by at least one card; 6 printed on no card: Absorb, Frenzy, Poisonous, Prismatic, Hidden agenda, Double agenda; Absorb, Poisonous and Prismatic are given by a few) |
| Other keyword lines printed on cards (not a Forge kind: "CARDNAME can't attack alone." and the like) | 45 |
| Hidden keywords effects give (never sent today) | 13 kinds; "can't block" in 141 scripts, "doesn't untap during your next untap step" in 111, "power and toughness are switched" in 27 |
| Scripts giving a keyword through a lasting static (lords, anthems, auras, equipment) | about 1,818 |
| Scripts giving a keyword for a while (pump effects) | about 2,448 |
| Scripts giving an activated / triggered / static / replacement ability | about 352 / 291 / 80 / 12 (696 scripts in all) |
| Scripts removing all abilities / one keyword | about 100 / 17 |
| Lasting P/T changes / temporary pumps / set base P/T / switch P/T | about 1,998 / 3,301 / 466 / 33 |
| Can't attack (static) / can't block (static) / must attack / must block / attack or block tax | about 236 / 166 / 166 / 27 / 64 (with hidden "can't block", lure, goad and detain: 835 scripts in all) |
| Scripts giving a glance keyword that has no mark today (D1) | about 241 |
| Doesn't untap (replacement) / doesn't untap next untap (hidden keyword) | about 211 / 104 |
| Counter kinds in Forge / named by a card / with a picture today | 237 / 213 plus 15 keyword counters (flying, first strike, deathtouch...) / 8 plus loyalty's number |
| Card states (B5) | 58: 34 sent today, 24 not |
| Player states (B5) | 25: 17 sent, 8 not |

### B3. The buckets

| Bucket | Meaning | Keyword kinds (203) | Other keyword lines (45) | Hidden keywords given (13) | Card states (58) | Player states (25) |
|---|---|---|---|---|---|---|
| **Glance** | A mark on the card (or plate) all the time it applies | 31 | 13 | 9 | 36 | 12 |
| **Summary** | On the card only at the moment it matters, or inside one "+N" summary; always in the close-up | 37 | 5 | 1 | 9 | 8 |
| **Inspect** | A close-up line only | 20 | 13 | 1 | 13 | 5 |
| **Not needed** | Nothing on a battlefield card; reason given | 115 (cast 57, pile 19, once 15, already shown 17, deck 7) | 14 | 2 | 0 | 0 |

### B4. Every Forge keyword kind, by bucket

Each name is followed by (cards printing it / scripts giving it). D1's options move rows between
Glance and Summary; nothing else changes bucket between options.

**Glance (31):** Absorb (0/1), Banding (25/16), Bands with other (2/7), Deathtouch (367/242), Decayed
(2/2), Defender (331/37), Double Strike (128/206), Fear (40/36), First Strike (390/423), Flanking (31/6),
Flying (3,473/789), Haste (738/651), Hexproof (101/240), Horsemanship (29/8), Indestructible (120/403),
Infect (47/11), Intimidate (23/19), Landwalk (137/58), Lifelink (407/285), Menace (441/224), Protection
(201/111), Reach (455/110), Shadow (39/14), Shroud (39/75), Skulk (15/7), Toxic (47/9), Trample
(1,079/635), Umbra armor (16/2), Vigilance (789/354), Ward (219/69), Wither (27/12).
*Why:* each changes who can attack, block, target or survive, or what combat damage does.

**Summary (37):** Afflict, Afterlife, Annihilator, Battle cry, Bushido, Cumulative upkeep, Dethrone,
Double team, Echo, Enlist, Evolve, Exalted, Extort, Fading, Firebending, Frenzy, Graft, Haunt,
Increment, Ingest, Melee, Mentor, Mobilize, Modular, Myriad, Persist, Phasing, Poisonous, Provoke,
Prowess, Rampage, Renown, Soulshift, Training, Undying, Unleash, Vanishing.
*Why:* triggers or upkeep duties that matter at one moment (when it attacks, dies, at upkeep). Their
moment is already shown by the trigger rising from the card (spec 0066); at rest, one summary mark.

**Inspect (20):** Aura swap, Changeling, Cipher, Craft, Crew, Devoid, Equip, Fortify, Level up,
Outlast, Reconfigure, Reflect, Saddle, Space sculptor, Specialize, Starting intensity, Station,
Storied, Teamwork, Transfigure.
*Why:* activated abilities its controller is offered in the pop-up when usable, or type and colour
facts the type line carries.

**Not needed, already shown another way (17):** Ascend (the city's blessing), Bestow, Enchant,
Mutate (tabs, merged list), Champion, Hideaway, Soulbond (held tabs, the pair mark), Daybound,
Nightbound (day or night and the face), Disguise, Morph, Megamorph (face-down), Impending, Living
metal, Prototype, Read ahead (type line, counters, P/T), Split second (the stack's square, gate 7a).

**Not needed, happens once (15):** Amplify, Awaken, Backup, Bloodthirst, Devour, Exploit, Fabricate,
For Mirrodin, Job select, Living Weapon, Partner with, Ravenous, Riot, Sunburst, Tribute. Their result
(counters, a token, a given keyword) is what shows.

**Not needed, works from a pile (19):** Aftermath, Beam me up, Disturb, Dredge, Embalm, Encore,
Escape, Eternalize, Flashback, Foretell, Harmonize, Jump-start, Mayhem, Plot, Recover, Retrace,
Scavenge, Suspend, Unearth (the pile fan, spec 0087). Encore and Unearth leave a battlefield status
("leaves at end of turn"), counted in B5.

**Not needed, works while casting (57):** Affinity, Assist, Bargain, Blitz, Buyback, Cascade,
Casualty, Compleated, Conspire, Convoke, Cycling, Dash, Delve, Demonstrate, Emerge, Entwine, Epic,
Escalate, Evoke, Flash, Freerunning, Fuse, Gift, Gravestorm, Improvise, Kicker, Madness, Miracle, More
Than Meets the Eye, Multikicker, Ninjutsu, Offering, Offspring, Overload, Paradigm, Prismatic, Prowl,
Rebound, Reinforce, Replicate, Ripple, Sneak, Spectacle, Splice, Spree, Squad, Storm, Strive, Surge,
Tiered, Transmute, TypeCycling, Undaunted, Warp, Web-slinging, MayFlashCost, MayFlashSac. Dash, Blitz
and Warp leave the "leaves at end of turn" status (B5).

**Not needed, deck or outside the game (7):** Choose a Background, Companion, Doctor's companion,
Double agenda, Hidden agenda, Partner, Start your engines (its result is the player's speed, B5).

**The 45 other keyword lines:** glance 13 (lure, "can't attack or block alone", "can't attack alone",
"can only attack alone", "can't attack or block", "must be blocked by two or more / exactly one",
the three "prevent all (combat) damage" lines, MustBeBlockedByAll); summary 5 (the five "can't
attack/block unless..." lines); inspect 13 ("you may choose not to untap", the dice, damage-assignment
and Un-set lines, Visit); not needed 14 (deck and ante rules, etbCounter, ETBReplacement, Chapter,
StickerSheet, Class, Dungeon, AlternateAdditionalCost, MayEffectFromOpening...).

### B5. Card and player states

| Card state | Bucket | Sent today | Shown today |
|---|---|---|---|
| Tapped; new this turn; attacking; blocking; damage; P/T now; counters; loyalty | glance | yes | yes |
| Battle defense | glance | as DEFENSE counters | grey "DE" |
| Phased out; face-down; attached; Curse on a player; paired; holds; prepared; Room doors; Ring-bearer; sector/sprocket; regeneration shields; prevent next N; indestructible; lost all abilities; given keywords; given "can't be blocked" | glance | yes | yes (shields without their number) |
| Face-down's public keywords (ward {2}) | glance | no | no |
| Can't attack / can't block (effects); must attack / lure; goaded (by whom); detained; doesn't untap; exerted; suspected; Class level; leaves or returns at end of turn; battle protector | glance | no | no |
| Blocked; owner when not the controller; stationed | summary | yes | partly |
| "Can't be blocked except by..."; saddled; crewed; Case solved; chosen colour/type/name/player/number; phasing or upkeep duty pending | summary | no (crewed is an event only) | no |
| Printed P/T; which face is up; copy of; token; merged | inspect | yes | close-up or square |
| P/T breakdown; one ability lost; given non-keyword abilities; monstrous; renowned; harnessed; exhaust or power-up used; haunting / encoded | inspect | no | no |

| Player state | Bucket | Sent | Shown |
|---|---|---|---|
| Life; poison; other counters; monarch; initiative; day/night; prevent next N; controlled by; zone counts; floating mana | glance | yes | yes |
| Player hexproof / shroud / protection; can't lose / can't win | glance | no | no |
| City's blessing; the Ring's count; dungeon and room; emblems; this turn's counts | summary | yes | yes |
| Speed; life can't change / gain / lose; can't cast or activate (Silence) | summary | no | no |
| Dungeons completed; mulligans | inspect | yes | no / opening hand only |
| Skips a turn or step; hand size changed; extra land plays | inspect | no | no |

**Backlog statuses, as Forge holds them** (counts are scripts, about): exerted 37 (`Card`
`isExertedBy`), goaded 89 (`getGoaded`), monstrous 37 (`isMonstrous`), renowned 22 (`isRenowned`),
suspected 25 (`isSuspected`), saddled 38 (`isSaddled`), harnessed 13 (`isHarnessed`), Class level 38
(`getClassLevel`), Case solved 15 (`isSolved`), detained 15 (`isDetained`), chosen colour 137 / type
187 / name 105 / player 125 (`getChosenColor`, `getChosenType`, `getNamedCard`, `getChosenPlayer`),
leaves at end of turn 354 (unearth, dash, blitz, encore, warp and `AtEOT$`; `isUnearthed` and the
delayed triggers), exhaust 42 and power-up 37 (`getAbilityActivatedThisTurn` and the ability's own
flags), battles 37 (`getProtectingPlayer`), speed 47 (`Player` `getSpeed`, `maxSpeed`), player
hexproof 24, can't lose or win 27, life can't change 34. Every one has a Forge getter; none needs a
Forge patch to be read (THINK for exhaust and power-up, whose "used" flag is read through the
activation table).

### B6. Limits of this count

- It counts **kinds and scripts**, not every combination on a board (Decision 8).
- Pattern counts (B2 "about" rows) can miss unusual wording; the keyword rows are exact against
  Forge's parser names.
- Granted counts include effects that only work on a stack or in a pile (Flashback given to
  instants): they are counted, and bucketed by the keyword's own bucket.
- Nothing here was seen on screen. Phase 2 (section H) adds that.

---

## C. The mark key

### C1. What exists today (SOURCE)

- **Spec 0076** (owner 2026-11-12): two shapes. A round badge with a picture and a number = something
  you count; a gold-rimmed square = something the card is. Colour always with a picture.
- **The squares since:** Ring-bearer (0076), prepared (0082), copy (0079), phased, regeneration
  shield, indestructible (0080), prevent next N (0101), hexproof, shroud, protection, ward, lost,
  ten given keywords, can't be blocked (0085), combat keywords in combat (0101), paired (0111), and
  on the stack copy, split second, can't be countered (0083). About 30 pictures.
- **How they are explained:** one browser `title` on the whole column (`CardBadgesView`'s `words`),
  every mark's words joined, after a pause, mouse only. The close-up lists none of them (F-CARD-03).
- **The backlog item** (master prompt section 10): "In close-up, explain each gold square mark with
  its picture and a plain-language line; reconcile 'I want 6 mark keys.'"

### C2. Where "6" comes from

- `local/notes/Phase 10 deep dive 2.md` (2026-11-13), section 3, "Improvement suggestions, ranked",
  row **6**: "A growing family of gold squares. Pointing at a card on the table names them, but the
  stack card and the close-up have no key to them. ... The close-up lists each square with its
  picture and one line of words, in the same order as on the card."
- The owner answered that list **by number the same day**: spec 0090's status reads "improvement 5
  of 'Phase 10 deep dive 2.md', '5 · Speed checks'"; specs 0085, 0086 and 0087 each carry an
  "Amendment 1, owner 2026-11-13, from 'Phase 10 deep dive 2.md'".
- The quote itself, as recorded the same day: "I want 6 mark keys but that needs to go into phase 11"
  (later renumbered Phase 12).

### C3. What it can reasonably mean

| Reading | What it would mean | Evidence for | Against |
|---|---|---|---|
| **1. "Item 6, the mark key"** | Build improvement 6: the close-up lists each square on that card with its picture and one line of words, in the card's order | Same-day answers by item number; row 6 is exactly a mark key; the phrase "mark keys" matches row 6's "no key to them" | The plural "keys" (one key per card, or one per mark) |
| 2. "Six marks on a card" | A card shows at most six marks | A plain card holds exactly six squares today (Gate 2's `placeBadges` run) | Nothing in the records ties "6" to a capacity; the master prompt says not to assume a fixed capacity |
| 3. "Six entries in a key" | A key with six kinds or groups of mark | None found | Today there are about 30 pictures |
| 4. "A key on six places" | Close-up, stack card, reading card, tray, report, log | Row 6 mentions "the stack card and the close-up" | Only two places named |

**Recommendation: reading 1**, kept whole: the close-up holds a "Marks on this card" key, each mark
with its picture and one line, in the card's order, *and* (from row 6's own words) the stack card's
close-up does the same. The capacity reading is not adopted, but D2's overflow keeps "at most N marks
before +N" as its own owner question so nothing is lost if reading 2 was meant.

**Owner question (the Gate 7 canvas, question 7a; its number is given when it is made, after gate 7a's):** "When you wrote 'I want 6 mark keys' on 2026-11-13, did
you mean item 6 of the deep-dive list (a key in the close-up explaining each mark), or a limit of six
marks on a card?"

### C4. Options for the key itself (question 7b)

- **A. The close-up key.** A "Marks on this card" list in the close-up: each mark's picture at 28 px
  (UI-008's XS) and one line ("Deathtouch: any damage it deals destroys the creature. From Basilisk
  Collar, while attached."), in the same order as on the card. Folded "+N" marks are listed too.
- **B. A + a game-wide legend.** A "What the marks mean" page in the game menu: every mark picture in
  its groups, one line each (about 45 rows). Useful the first time; never in the way.
- **C. A + one mark at a time.** Pointing at a single mark shows that mark's own line in the game's
  window style, beside the card (replacing today's one tooltip for the column). Works without opening
  anything.

**Recommendation: A + C** now (the key where you inspect, and the quick answer where you point); B as
a later small spec if players ask for it. Real example: Akroma, Angel of Wrath carrying Sword of Fire
and Ice: pointing at the blue shield says "Protection from blue. From Sword of Fire and Ice, while
attached."; the close-up lists every mark in the card's order.

---

## D. Design directions for the owner

Each decision has options A, B, C, a recommendation, and real cards. All options keep: Phase 10
(marks live inside the card's box; nothing changes a card's size or slot, so no card moves; arrival
and leaving keep spec 0085's rise and shrink); Standard 1 (marks are part of the card's layer);
Standard 2's colours (gold = you can choose; orange = attack and damage, including Decision 38's
damage gem; magenta = the other player's aim; ice = protection; crimson = something you lose; green =
gains and growth); hidden information (E3).

### D1. Which abilities and states are on the card at a glance

| | A. The combat set, always | B. Today's rule, widened | C. Everything, in one strip |
|---|---|---|---|
| What | Every keyword in B4's glance list (31) and every glance state (B5), printed or given, all the time it applies | Protection family and states always; printed combat keywords from the start of the declare-attackers step (not only once in combat); every given keyword marked, not just ten | A thin strip of small pictures for every current keyword, printed or given, plus states |
| Vampire Nighthawk, before you attack | Flying (hover), deathtouch, lifelink marks | Marks appear when the turn reaches "declare attackers" | Three small pictures in the strip |
| Grizzly Bears under Pacifism | "Can't attack or block" mark | Same mark (a state) | Same |
| Crowding | About 3 marks on a typical creature; up to 9 on a decked-out one (D2 overflow) | Less at rest; same in combat | Most; pictures must shrink |
| Owner's rule (Decision 5) | Met: the deathtouch is there while you decide | Met only from the attack step on | Met, but everything else competes |

**Haste (sub-question 1b):** (i) haste like the others, always; (ii) **haste only while it matters**:
while the creature would otherwise be "new this turn", the haste mark stands where the zZz would be;
after that turn it is in the close-up only (and in the "+N"). Recommended: (ii), because haste changes
nothing once a creature has been under your control since your turn began (CR 302.6), and today's
"given haste all game" is clutter.

**Summary bucket:** one small "more abilities" square (a scroll picture with a number) when the card
has summary-bucket abilities (Prowess, Exalted, Persist...); pointing lists them; their moment is the
trigger rising from the card as today.

**Recommendation: A, with haste (ii).** Real cards: Goblin King's Goblins wear a mountainwalk mark
(given edge, D3); Glistener Elf wears infect; Wall of Omens wears defender; Akroma, Angel of Wrath
wears flying (hover), first strike, vigilance, trample, haste (only the turn it arrives), protection
from black, protection from red.

### D2. The marks: style, size, place, order, overflow

**Shape family (all options):** keep 0076's two shapes (round = a count, square = what the card is).
One picture style: flat, two-tone, drawn on a 24-unit box, one stroke weight, a dark disc or square
behind it. Today there are three styles (F-CARD-18); one shared icon file replaces the pictures
spread across `CardBadges.tsx`, `marks.tsx`, `playerMarks.tsx` and `PaySign.tsx`, and the stack's
squares (gate 7a) use it too.

**Rim colour (question 2a; gold is now taken):**

| | A. One neutral rim | B. Rim by group, from Standard 2 | C. No rim |
|---|---|---|---|
| Look | Every square gets the same light bone rim; the picture carries the meaning | Ice rim: protection and survival (hexproof, shroud, protection, ward, indestructible, shields, prevent, umbra armor, phased). Orange rim: combat damage (first strike, double strike, deathtouch, trample, infect, wither, toxic, lifelink, menace and the evasion family). Crimson rim: restrictions (can't attack, can't block, goaded, detained, doesn't untap, lost abilities). Neutral rim: everything else (paired, copy, Ring-bearer, prepared, Class level...) | Picture on a dark square, no rim |
| New colour | One (bone), added to the named list (UI-010) | None: all from Standard 2 | None |
| Readable at a glance | By picture only | By group and picture (never colour alone) | Weakest on busy art |

**Size (question 2b).** UI-008's five sizes are for player pictures and deck icons; marks on a card
grow with the card. At 1920x1080 a Normal card is about 136 px tall and a Compact one about 102
(`layout.ts` `ZONE_H` and `CARD_H_OF_ZONE`; THINK until Phase 2 measures), so today's square (0.17 of
the card) is about 23 px Normal and 17 px Compact, and the counter badge (0.15) about 20 and 15.

- **A. Keep card-relative**, with a floor: never under 20 px (the square grows to 0.2 of a Compact
  card). UI-008's sizes apply off the card: 28 (XS) in the key, the plate and the tray; 40 (S) for a
  mark in the one-mark pointer note.
- **B. Fixed 28 px** (XS) on every card: readable, but on a Compact card that is 0.27 of its height;
  only about four fit up the side.
- **C. Two steps:** 0.17 on Normal, 0.21 on Compact.

Recommended: **A**, so the card and its marks scale together (Phase 10's layouts stay) and nothing is
ever smaller than 20 px; UI-008 gains a sentence that card marks follow the card with that floor (an
AGENTS change, asked with the rule and its gate in one edit).

**Place (question 2c):**

- **A. Today's left column**, up from the lower left, two columns, keeping clear of the name, the
  number, the tag, the zZz, the mana pill and the ×N (spec 0076 item 5). The right edge stays for
  tabs.
- **B. A top strip** under the name bar, left to right. Hides more art; collides with the zZz.
- **C. Split:** counts on the left (as today), squares across the bottom above the number.

Recommended: **A** (players already read it there; the tabs own the right; no new collisions).

**Order (question 2d), from the bottom up, never mixed:**
1. Counters (round), P/T-changing ones first (as today).
2. Can't be harmed or targeted: hexproof, shroud, protection, ward, indestructible, shields,
   prevent, umbra armor.
3. Can't act / must act: can't attack, can't block, goaded, detained, doesn't untap, must attack.
4. Combat: evasion (flying is the hover), then first/double strike, deathtouch, trample, infect,
   wither, toxic, lifelink, menace, vigilance, reach, defender.
5. What it is: paired, copy, Ring-bearer, prepared, Class level, chosen colour/type/name, leaves at
   end of turn, lost abilities, phased.
6. The summary square, then "+N".

**Grouping (question 2e):** the evasion family (fear, intimidate, shadow, horsemanship, skulk,
landwalk of each type) is one "evasion" picture with the kind as a small letter or land symbol,
because each needs the same thought ("who can block it?"). Infect, wither and toxic stay separate:
each changes damage differently.

**Too many (question 2f):**

| | A. "+N" that opens the key | B. Fold by group | C. Fixed slots |
|---|---|---|---|
| How | Groups 2 and 3 never fold; groups 4-5 fold last-first into one "+N" round badge; pointing at "+N" shows the folded marks' lines; right-click opens the close-up's key | When a group has two or more marks and room runs out, the group becomes one square with a number ("combat ×4") | The first four slots by order always; the rest are "+N" |
| Akroma with Sword of Fire and Ice, attacking, tapped (4 places) | Protection ×2 shields, then first strike, "+5" | Protection square "×2", combat square "×4", "+1" | Four first marks, "+5" |
| Today's overlap bug (F-CARD-05) | Gone: when even the never-fold marks do not fit, the last ones join the "+N" (never drawn on top of each other) | Gone | Gone |

Recommended: **A**. Today's "given marks fold first" rule (spec 0085) is replaced by "group 4-5 fold
first, last-first", so a given deathtouch no longer disappears before a printed ward.

**Reading of "6" kept:** if the owner meant a limit of six (C3, reading 2), option A's "+N" simply
starts at the seventh mark on a plain card.

### D3. Printed versus given, the source, and how long

| | A. A shape for "given", source in the close-up | B. A + pointing lights the source | C. The source's picture inside the mark |
|---|---|---|---|
| On the card | A given mark has a small corner notch (a "+" tab at its top right); a printed one has none. Shape, not colour | Same | The mark shows a tiny crop of the giving card |
| Pointing at a given mark | Its own line: "Trample. From Rancor, while attached." | Its line, and the giving card lifts and lights (spec 0111's partner lift; the report's light, Decision 30) | Its line |
| Close-up | "Given" section: each given ability, its source, how long | Same | Same |
| Cost | Worker sends sources and durations (F) | Same, plus the lift | Crowded; tiny crops unreadable at 20 px |

**Where an effect came from, and how long (all options):**

- **Lasting effects** (lords, anthems, Auras, Equipment, Humility): exact. Forge keeps each change
  against the static ability that made it (`Card` `changedCardKeywords`, `getPTBoostTable`, `newPT`,
  each keyed by timestamp and static id). Duration: "while Goblin King stays", "while attached".
- **Resolved effects** (Giant Growth, Run Amok, Heroic Intervention): exact when recorded at the
  moment. Forge stores these with static id 0 (`PumpEffect` `applyPump`), so the worker records,
  while the spell or ability resolves, which stack object it was (the method spec 0045 uses for
  counters, `Causes` `noteCounter`). Duration from that ability's own `Duration` (none = until end
  of turn).
- **Unknown**: anything else (a replacement effect, a state-based action) says "from an effect" and
  no source. Never guessed (E1).

**Recommendation: B.** Real cases: Goblin King's Goblin, pointing at the mountainwalk mark lights
Goblin King; a Grizzly Bears with Rancor, pointing at trample lights the Rancor tab; Heroic
Intervention's two marks say "until end of turn" and light nothing once the spell is gone (its
picture is in the line instead).

### D4. Counters, temporary changes and damage

Today the bar shows power and the toughness left, green when bigger than printed, orange when smaller
or damaged; counters are round badges; nothing marks what is temporary (G7-08).

| | A. Today's number + a breakdown | B. True toughness + a damage chip | C. Two-part number |
|---|---|---|---|
| A 2/2 with two +1/+1 counters, Giant Growth, and 3 damage | Bar "7/4" in green (toughness 7 minus 3 damage); a small clock tick on the bar while part of it ends this turn; pointing: "2/2 printed, +2/+2 from counters, +3/+3 from Giant Growth until end of turn, 3 damage: 4 toughness left" | Bar "7/7"; an orange slash chip "3" beside the toughness (the Decision 38 gem's colour, a slash shape so it is not the assigning gem) | Bar "2/2 +5/+5", damage as today |
| Rules accuracy | The number is toughness left, not toughness (today's, owner-approved in spec 0078 item 6); the close-up must say both | The number is the real toughness | Real, but long |
| Combat reading | Best: the number to beat is shown | Needs subtraction | Needs addition |
| Overturns | Nothing | Spec 0078 item 6 A | Spec 0078 |

**Counter pictures (sub-question 4b):** of 237 counter kinds, 8 have pictures. Options: (i) keep two
letters; (ii) **a picture for every kind on 10 or more cards** (about 30 kinds: quest, spore, storage,
verse, ki, depletion, divinity, flood, age, fade, level, defense...) and a short word (not two letters)
for the rest; (iii) a generic counter disc with the full name on pointing. Recommended (ii), and the
keyword counters (a flying counter) draw as that keyword's square with a small counter dot, because a
flying counter *is* flying; a battle's defense moves to the bottom-bar number like loyalty.

**Recommendation: A**, with the clock tick for "part of this ends this turn" (shape, not colour) and
the full breakdown on pointing and in the close-up.

### D5. The close-up's layout

| | A. One page, sections | B. Tabs | C. Picture with callouts |
|---|---|---|---|
| Look | Picture left (as today). Right: name and cost; type; **Now**: P/T with breakdown (D4); **Abilities now**: each keyword with its 28 px mark picture, printed ones plain, given ones with "From X, until Y"; lost ones struck through with what removed them; **Can't / must**: restrictions with source; **Counters**: each kind in words, where the last came from; **Attached / paired / holds / exiled by**; **Marks on this card** (the key, C4 A); chips (tapped, token, owner if not you); a "Turn over" button for two-faced cards | Picture always; tabs "Now", "Abilities", "Marks" | Marks drawn round the picture, each with a line to its words |
| Long cards | Scrolls inside; sections empty are left out | Fewer lines at once, more clicks | Crowds on busy cards |

Recommendation: **A**. It is today's close-up with sections added in a fixed order, uses Standard 2's
window, Standard 3's words, and no new clicks. Example, Grizzly Bears enchanted by Pacifism and
equipped with Bonesplitter: "Now: 4/2 (2/2 printed, +2/+0 from Bonesplitter, while attached)";
"Can't attack or block, from Pacifism, while attached"; "Attached: Pacifism, Bonesplitter".

**Rules text (sub-question 5b):** no rules text is sent (F-CARD-24). Forge has the current text of
each face (`CardView` `getText`), in engine words. Options: (i) none, as today; (ii) **only for a card
with no picture and for tokens**, after Standard 3's rewrite rules; (iii) always. Recommended (ii).

### D6. Player statuses

| | A. Plate for "who can be hit", tray for the rest | B. Everything in the tray | C. A status row under the name |
|---|---|---|---|
| Player hexproof / shroud / protection (Leyline of Sanctity) | An ice shield by the life shield (the poison and prevent family) | Tray badge | Row item |
| Can't lose / can't win (Platinum Angel) | A small mark on the life shield (a lock), with words on pointing | Tray badge | Row item |
| Life can't change (Teferi's Protection) / can't gain / can't lose | Tray badge with words | Tray badge | Row item |
| Speed (Start your engines) | Tray count badge 1-4, "MAX" at four | Same | Row |
| Can't cast or activate (Silence); skips a step; hand size; extra land plays; dungeons completed | Tray list lines (the "Held" section) | Same | Row |

Recommendation: **A**. The two statuses that change what the other player can do this turn go on the
plate where they look; the rest join the tray's one list, as the city's blessing did in spec 0086.

### D7. The mark key

Section C: question 7a (what "6" meant) and 7b (A, B, C). Recommended: reading 1, then A + C.

### D8. Smaller decisions found on the way

- **D8a. Word tags** (Decision 33 kept them "until Gate 7"): TAPPED, ATTACKING, BLOCKING stay words
  (text, not colour; F-CARD-11's one slot becomes two: TAPPED can sit with ATTACKING). TARGET on your
  own picks is replaced by Standard 4's gold gem (Decision 36) and on theirs by Decision 25's magenta
  mark. Recommended: keep the three words, drop TARGET where Standard 4 already marks it.
- **D8b. Blocked attackers** (F-CARD-12): a small blue-edged notch on an attacker that has a
  blocker. Recommended: yes.
- **D8c. Owner of a stolen card** (F-CARD-14): close-up "Owner: Bob" and a chip on the card only while
  it is controlled by someone else (Control Magic). Recommended: close-up only.
- **D8d. Turn over** (F-CARD-22): a "Turn over" button in the close-up for a two-faced card (both
  faces are public on the battlefield). Recommended: yes.

---

## E. Rules accuracy: what must never be shown wrong

### E1. Sources

- **Never infer a source.** A source is shown only when Forge stores it (a static's host card) or
  when the worker recorded it at the moment it happened (the resolving stack object). Otherwise "from
  an effect".
- **Today's counter origins have this flaw** (SOURCE, `Causes` `noteCounter`): the resolving object
  is named even when a static added extra counters during it (Hardened Scales, Doubling Season), so
  "+1/+1 from Travel Preparations" can include Hardened Scales' extra one. The new source tracking
  must not copy it: effects from statics are attributed to the static; only the change Forge made
  *for the resolving ability's own effect* is attributed to it.
- **Sub-abilities:** a spell whose pump is in a later part ("then target creature gains trample")
  carries its own `Duration`; the worker reads the part that made the change, or says no duration.
- **Copies:** a copied spell's effect is from "a copy of X".

### E2. Stale and suppressed

- **Every mark is read from the board as Forge holds it now** (UI-005), never from the printed card,
  so Humility and Gravity Sphere stay right. No mark is kept by the page after the worker stops
  sending it, beyond spec 0085's shrink.
- **Durations end when Forge ends them**, not when the page thinks a turn ended. "Until end of turn"
  is a label; the mark leaves only when the data does.
- **Suppressed abilities:** a creature under Humility shows no printed marks and the "lost" mark; a
  keyword given after the loss (later timestamp, Equipment) shows as given. Edge found (SOURCE,
  `Marks.gained`): a keyword that is both printed and later re-given (Serra Angel under Humility, then
  given flying) is not marked as given, because `gained` compares titles. The source data (D3)
  fixes it by reading the change itself rather than the title difference.
- **Partial losses** ("loses flying") must say "lost", not only drop the mark (G7-07).
- **Toughness left versus toughness** (D4 A): the bar must never be the only place the toughness is
  read; the close-up and pointing say both.
- **Hidden keywords** (Forge's `HIDDEN` "can't block", "doesn't untap"): they are rules, not hidden
  information; "hidden" is Forge's name for "not printed in its text box". Sending them is safe.
- **Copies and face-down:** a face-down creature's marks come only from its face-down state; a copy's
  marks from the copy, never the original.

### E3. Hidden information

- **Face-down:** the other player gets the keywords of Forge's face-down state only (`CardView`
  `getCurrentState` while face down: ward {2} for disguise and cloak, plus keywords other cards gave
  it). Never the real card's. HID-003: tested from both seats; the face-down state of a morph and a
  manifest has no keywords, so "has ward {2}" is public by the rules for disguise and cloak.
- **Secret choices:** about 39 scripts choose "secretly" (a player or a card name until revealed).
  A chosen value is sent only when Forge shows it to the viewer (`canBeShownTo`), else "chosen (secret)".
- **Sources that are hidden:** a source in a hand or library, or a face-down source, is named as the
  viewer may know it ("a face-down creature"), as `pairedWith` does (spec 0111).
- **The other player's private state:** their unfinished picks stay private (Decision 39); their
  hand cards' "seen" and "cost now" stay per viewer.

---

## F. Speed (Phase 11)

Baseline: a real game's board is about 9.3-9.7 KB per seat; since spec 0117 each update sends only
the cards that changed (median 46 bytes, p95 890, Lab traces). Compare every build with the 1.91.1
baseline in `local/notes/phase-12/baseline/1.91.1-stack-b/` (`ci/measure.mjs compare`).

| Option | New data per card | Size (THINK) | Sent only on change? |
|---|---|---|---|
| D1 A / B / C | None new for keywords (`keywords`, `gained` exist); new state flags: `cantAttack`, `cantBlock`, `mustAttack`, `goadedBy`, `detained`, `noUntap`, `exerted`, `suspected`, `classLevel`, `solved`, `chosen`, `leavesAt`, `protector`... | About 10-30 bytes per flagged card | Yes: per-card deltas |
| D3 A / B / C | `given`: [{what, from, until}] for each given keyword, P/T change and restriction | About 50-70 bytes an entry; a lord over 8 Goblins about 500 bytes, once | Yes; an anthem entering changes every affected card once |
| D4 A / B / C | `pt`: {printed, counters, effects, set, switched} | About 40 bytes on a changed creature | Yes |
| D5 rules text (ii) | Text for cards with no picture and tokens | About 100-300 bytes per such card, once | Yes |
| D6 A / B / C | Player flags: `hexproof`, `cantLose`, `lifeLocked`, `speed`, `silenced`... | Under 50 bytes a player | Yes |
| Face-down keywords (G7-04) | `keywords` of the face-down state for the other player | Under 20 bytes | Yes |

**Worker time:** `Marks.unblockable` already loops over every static of every card, for every card,
each round. Restriction flags read the same statics; build them in **one pass per round** (collect
the statics once, then test each card), as Gate 2's context-worker lesson found for single passes.
Measure the worker's round time on the busy-board scene before and after.

**Page time:** marks are drawn inside the card; no new layer, no animation per frame (the arrival
rise exists). Overflow is computed once per card change (`CardBadgesView`). Measure redraw-bench and
busy-board against the baseline.

---

## G. Build split, size and tests

### G1. Specs (in order; each its own canvas answer, branch and release question)

| Spec | What | Size (THINK) | Tests |
|---|---|---|---|
| 1. Card states sent | Worker: the restriction and backlog flags (B5), face-down public keywords, player statuses; protocol docs | Worker about 500-800 lines with tests; page types | Worker tests per flag from a dealt Forge game; the Mechanics Lab scenarios for Pacifism, goad, exert, detain, Class, Case, saddle, suspect, Platinum Angel, Leyline of Sanctity, Teferi's Protection, Streaking Oilgorger; HID-003 both seats for face-down and secret choices; delta equality (spec 0117's check) |
| 2. Sources and durations | Worker: `given` and `pt` from Forge's change tables plus the at-resolution record | About 400-600 lines | Lord, anthem, Aura, Equipment, pump, sub-ability pump, Hardened Scales, Humility then Equipment, copy of a pump |
| 3. The mark family | One icon file; the new rim (D2a); the glance set (D1); groups, order, "+N" (D2f); haste rule; summary square; F-CARD-05 fixed | Page about 800-1,200 lines | Page tests for every mark kind; overflow sweep (every count of marks on every room shape, extending `placeBadges` tests); targeted jump check on the Lab scenarios that add and remove marks (Decision 10); Phase 11 compare |
| 4. Close-up and key | D5 sections, the key (C4), turn over, owner, pointing a single mark (C4 C) | Page about 600-900 lines | Page tests per section; words through the Standard 3 word check; screenshots both seats |
| 5. Player statuses and counters | D6, counter pictures (D4b), defense number | Page about 400 lines | Page tests; screenshots |

Every spec: TEST-011 (code and eyes on the real game, both seats) and TEST-012 (screenshots).

### G2. Earlier decisions and specs a proposal would change (Decision 7)

| Earlier | What it said | Changed by |
|---|---|---|
| Spec 0085 | Ten given keywords marked; printed ones "in the close-up"; given marks fold first | D1 A (printed marked too), D2f A (fold by group) |
| Spec 0101 item 3 | Printed combat keywords marked only in combat | D1 A, D1 B (earlier) |
| Spec 0076 | Gold-rimmed square; any other counter grey with two letters; three kinds then "··· N" | D2a (rim), D4b (pictures), D2f ("+N") |
| Spec 0078 item 6 | Toughness left shown in the bar | D4 B only |
| Spec 0080 / deep dive 3 Q6 | Survive statuses each have a mark | Kept; joins group 2 |
| Spec 0111 | Pair mark, partner lift, close-up line | Kept; the model |
| Spec 0094 | Reading card for the hand only | Kept |
| Standard 2 item 7 | Kept counters' colour plus symbol and the word tags | D4b adds pictures (keeps colour plus symbol); D8a drops TARGET where Standard 4 marks it |
| Decision 33 | Word tags until Gate 7 | Answered by D8a |
| AGENTS UI-008 | Sizes for player pictures and deck icons | D2b A adds card marks' 20 px floor (rule and gate in one edit) |

---

## P. Phase 2: what the real page showed (2026-12-10)

**How it was run.** Stack B (port 8081), not rebuilt: `/api/version` said 1.95.0, Forge 583714b8
(the spec 0173 code is on it; its version file was not bumped), and its server runs with
`PROXIC_TEST_DEALS=true`. Two browsers at 1920x1080, one per shared test account, one Playwright run
at a time. A scratch script (`g7-shoot.spec.ts` in the session scratchpad, copied into `frontend/e2e`
only while it ran, then deleted) dealt each seat's hand and draws with `queueDeal`, played both
seats, and at each main phase and each combat step took both seats' screens, then for every card
whose marks had changed: pointed at its first mark (a crop) and opened its close-up by right-click.
It also wrote what every card drew (each mark's kind, box and rim colour, each counter, the number,
the column's tooltip, the card's spoken label) to `dump.jsonl` and `looks.jsonl`, so the sizes below
are measured, not read off pictures. Four games: run 1 (lords and haste), game 1 (equipment, counters,
a planeswalker, soulbond, lost abilities), game 2 (face-down, goad, monarch, initiative, a Saga, a
battle, Leyline of Sanctity) and game 3 (pump, damage, detain, Humility, Teferi's Protection).

**Frames:** `local/notes/phase-12/shots/g7/` (git-ignored), 570 files. Names: game prefix (`r1-`,
`g1-`, `g2-`, `g2a-` for an earlier game 2 attempt, `g3-`), turn, moment, seat. `-closeup-` is the
close-up open; `-point-` is a crop while pointing at the mark column. **Stack B has no card
pictures: every card is a flat colour block** (and the tokens a plain dark card), so no frame
shows art.

### P1. The findings, checked

| Finding | Result | Frames (in `shots/g7/`) |
|---|---|---|
| Summary 1, F-CARD-01, G7-01: printed deathtouch invisible while attackers are chosen | **RUN, confirmed.** Vampire Nighthawk shows no square on either seat during "Declare attackers", and none after the attacker is pointed. Deathtouch and lifelink squares appear only at "Declare blockers", on the offered blocker, on both seats. Abigale's printed first strike and lifelink behave the same | `r1-T11-attackers-pointed-host.png`, then `r1-T11-incombat-host.png`; `r1-T11-attackers-choose-guest.png` |
| Summary 2, A3, G7-17: given haste marked all game, printed haste never | **RUN, confirmed.** Goblin Piker, Goblin King and Soul Warden wear "Haste (gained)" from Fires of Yavimaya from turn 7 to turn 11 and on; Raging Goblin (printed haste) never shows a mark. Close-up line "Haste, Mountainwalk" for both kinds | `r1-T07-main1-board-host.png`, `r1-T11-incombat-host.png`, `r1-T07-main1-board-closeup-guest-Raging_Goblin-card63.png` |
| Summary 3, G7-05: mountainwalk from Goblin King has no mark | **RUN, confirmed.** Green numbers (2/2 over a struck 1/1 in the close-up); no mountainwalk square on either seat while the other player has a Mountain; the close-up lists "Mountainwalk" with no source | as above |
| Summary 4, G7-02, G7-10: can't attack, goad, detain not shown | **RUN, confirmed.** Pacifism: only its tab on Ajani's Pridemate; no mark; the close-up says "Attached: Pacifism" and nothing about attacking. Goad (Agitator Ant): no mark, no word in the spoken label, on either seat, all game. Detain (Lyev Decree on Vampire Nighthawk): no mark or word after it resolved | `g1-T11-incombat-host.png`, `g2-T08-goad-refused-guest.png`, `g3-T06-main2-board-host.png` |
| Summary 5, G7-03: sources and durations never shown | **RUN, corrected in part.** Counters DO carry their source, on the board tooltip and in the close-up ("two +1/+1 counters, the last from Ajani's Pridemate's trigger: RudeLeft gained 1 life (Soul Warden)"; "a flying counter, the last from Abigale, Eloquent First-Year's trigger"). Attachments and pairs are named in the close-up ("Attached: Rancor, Bonesplitter", "Paired with: Wolfir Silverheart"). Still RUN-confirmed missing: the source of a given keyword (trample from Rancor says "Trample (gained)"), of "lost all its abilities", of a P/T change, and every duration (Giant Growth's 6/6 and Seasoned Dungeoneer's "Protection from creature" say nothing about end of turn) | `g1-T11-main1-board-closeup-guest-Soul_Warden-card8.png`, `g1-T11-main1-board-closeup-host-Grizzly_Bears-card1.png`, `g3-T08-after-growth-host.png` |
| Summary 6, G7-11: no mark key | **RUN, confirmed.** Pointing at a mark shows only the browser's own tooltip (the column's `title`, not drawn in a screenshot); no key anywhere; the close-up lists no marks | the `-point-` crops; `looks.jsonl` holds each tooltip's words |
| Summary 7, F-CARD-05/06, G7-13: wrong fold, marks drawn over each other | **INFERENCE (not reached).** The most crowded card was Soul Warden after Abigale: one lost square, three keyword squares and three counter badges, seven in all, in two columns; nothing folded and nothing overlapped. No card reached four counter kinds or five never-fold marks | `g1-T11-incombat-host.png` |
| Summary 8, G7-15: square rims are gold | **RUN, measured.** Every keyword, pair and protection square: 1 px rim, rgb(233, 196, 106), the gold family of Standard 2's "you can choose" glow. The lost square's rim is grey, rgb(141, 154, 146). Contrast of the gold rim: 9.5:1 on the table, only 2.3:1 to 2.7:1 on the flat colour cards (INFERENCE for real art) | `g1-T11-main1-board-point-host-Soul_Warden-card8.png` |
| Summary 9, G7-04: a face-down disguise creature's ward not sent | **INFERENCE (not reached).** The only face-down card was Willbender (morph, no ward). What was seen: its controller sees "Willbender" in italics, the other player "Face-down card", both with its +1/+1 counters and number (Agitator Ant's counters made it 10/10) | `g2-zz-stuck-host.png`, `g2-zz-stuck-guest.png` |
| Summary 10, G7-09: player statuses not sent | **RUN for two.** Leyline of Sanctity on the battlefield all game: nothing on its controller's plate. Teferi's Protection: its report window says "Pat's life can't change", then the plate shows nothing while it lasts. Monarch (crown) and initiative (the small dungeon map by the plate) are shown on both seats. Platinum Angel and speed: INFERENCE (not played) | `g3-T12-attackers-choose-host.png`, `g2-zz-stuck-host.png` |
| A2: "Abilities removed: all" | **RUN, confirmed.** Humility: every creature gets the grey struck square, tooltip "Lost all its abilities"; Nighthawk's close-up keeps no keyword line and says nothing about losing them; the number shows 2/3 struck, 1/1 now | `g3-T08-attackers-choose-host.png`, `g3-T08-after-growth-host.png` |
| A2: temporary P/T change and damage | **RUN, confirmed.** Pridemate under Humility with two counters and Giant Growth: 6/6, the same green as a counter; nothing says what ends this turn. After Shock: "6/4", toughness in orange; the spoken label says "6/6, 2 damage" | `g3-T08-after-growth-host.png`, `g3-T08-attackers-choose-host.png` |
| A2, F-CARD-17, G7-14: other counters read as two letters | **RUN, confirmed and worse.** The battle reads "DE 4"; flying, first strike and lifelink counters read "Fl 1", "Fi 1", "Li 1" in grey round badges whose letters are about 5 px high and cannot be read at 1080p. The Saga's lore counter has its picture | `g1-T11-main1-board-point-guest-Soul_Warden-card8.png`, `g2-T14-target-azgol-guest-guest.png` |
| A2: phased out | **RUN for the board.** Teferi's Protection: the other seat's lands, Humility and Nighthawk become see-through grey cards with the phased square; tooltip "Phased out: treated as though it doesn't exist until its controller's next turn". The close-up of a phased card was not opened (INFERENCE that it is silent) | `g3-T12-attackers-choose-host.png` |
| A2: soulbond | **RUN, confirmed.** Chain square on Bears and Wolfir Silverheart; tooltip "Paired with Wolfir Silverheart"; close-up "Paired with" | `g1-T11-incombat-host.png` |
| A2: planeswalker | **RUN.** Chandra's loyalty is the number in her bar ("4"); being attacked shows the orange line to her and an orange edge; no mark | `g1-T09-attackers-pointed-guest.png` |

### P2. New findings from the real page

- **P-01 Goad blames the player.** With a goaded creature, "No attacks" is refused with "That attack
  breaks a rule: a creature must attack, or one can't attack alone. Change your attackers." The
  message does not name the creature and nothing on the board marks it (RUN,
  `g2-T08-goad-refused-guest.png`). Strong support for D1's restriction family and G7-02.
- **P-02 A keyword counter shows twice.** Abigale's flying, first strike and lifelink counters on Soul
  Warden draw three unreadable "Fl/Fi/Li" badges and also three "(gained)" squares, which then show
  out of combat too, unlike the same keywords printed (RUN, `g1-T11-incombat-host.png`). D2 and D4
  should say which one wins (THINK: the keyword square, with "from a counter" as its source).
- **P-03 One-time words for a lasting status.** "Pat's life can't change" exists only in Teferi's
  report window (RUN). D6's plate status is the place it should stay visible.
- **P-04 Counter-source sentences read badly.** "the last from Agitator Ant's trigger: It is
  RudeLeft's end step", "four loyalty counters, the last from Chandra, Torch of Defiance" (RUN,
  `looks.jsonl`). D3's "from X" wording should replace these, not sit beside them.
- **P-05 "Protection from creature".** Seasoned Dungeoneer's grant reads in the singular, with no
  "until end of turn" (RUN, `dump.jsonl` game 2, turn 13).
- **P-06 Squares on a card that is moving are drawn mid-animation.** In one frame Abigale's squares
  were about half size while they rose in (spec 0085); measured full size a moment later. Not a
  defect; it means canvas crops must be taken at rest.
- **P-07 The close-up names attachments but not what they give** ("Attached: Rancor, Bonesplitter";
  the 6/2 has no breakdown) (RUN). Supports D3 and D5.

### P3. Sizes, measured (RUN unless marked)

| Thing | Normal, 1920x1080 | Compact |
|---|---|---|
| Battlefield card | 97 x 136 px (both seats; 109 x 144 px while lifted in combat) | not reached: eleven cards on one side (lands drawn as piles) stayed Normal. INFERENCE from spec 0150's 75%: about 73 x 102 px |
| Square mark | 23 x 23 px (25 px on a lifted card), `MARK_H` 0.17 of the card height | INFERENCE about 17 px |
| Counter badge | 33 x 20 px; its two letters about 5 px high | INFERENCE about 25 x 15 px |
| Mark rim | 1 px, rgb(233, 196, 106); lost: rgb(141, 154, 146) | same |

The Phase 1 estimate (136 px card, 23 px marks) was right. D2b's 20 px floor matters only at Compact
and below.

### P4. What Phase 2 could not produce

- **Card art:** stack B has none (flat colour blocks).
- **Compact size:** no side got crowded enough in four games (the most was eleven cards on one side, lands as piles).
- **Overflow:** no card reached four counter kinds or five never-fold marks, so the "··· N" fold and
  F-CARD-05's overlap were not seen.
- **A disguise or cloak creature** (ward {2} face down): the deck had only a morph.
- **H13's other rows:** exert (Ahn-Crop Crasher), Ranger Class, Platinum Angel, speed; and
  Gravity Sphere (one ability removed), a quest counter: not played.
- **Close-ups of a phased card** and of a face-down card from the other seat: not opened.
- **Native tooltips:** the browser draws them outside the page, so no frame shows one; their words
  are in `looks.jsonl`.

### P5. Frames for the owner canvas

1. `r1-T11-attackers-pointed-host.png` with `r1-T11-incombat-host.png`: the Nighthawk has no skull
   while you choose attackers, then has one (D1).
2. `r1-T07-main1-board-host.png`: given haste marked on three Goblins, printed haste on Raging Goblin
   unmarked, mountainwalk unmarked (D1, A3).
3. `r1-T07-main1-board-closeup-guest-Raging_Goblin-card63.png`: the close-up's "Haste, Mountainwalk",
   no source (D3, D5).
4. `g1-T11-incombat-host.png`: the busiest card (Soul Warden: lost square, three counter badges, three
   squares), the paired Bears attacking, Pacifism only as a tab (D2, D4, P-02).
5. `g1-T11-main1-board-closeup-guest-Soul_Warden-card8.png`: counter sources in words, but no "lost
   all its abilities" (D5).
6. `g2-T08-goad-refused-guest.png`: the goad refusal with nothing marked (D1, P-01).
7. `g2-zz-stuck-host.png`: monarch crown and initiative map, a 10/10 face-down card, the battle's
   "DE 4", eleven cards on one side still Normal (D6, D4).
8. `g3-T08-attackers-choose-host.png`: Humility's grey squares, the Pridemate's 6/4 with orange
   toughness (D4).
9. `g3-T12-attackers-choose-host.png`: phased ghosts and the one-time "life can't change" (D6, P-03).
10. `g1-T09-attackers-pointed-guest.png`: Chandra attacked; loyalty only in the bar (D8).

---

## H. Phase 2 shooting plan (after "go shoot")

**Where:** stack B, port 8081, once spec 0173's builder has freed it; never stack A. Two browsers,
one per shared test account (one account per browser; `local/notes` e2e traps), 1920x1080, one
Playwright run at a time. Deals by `queueDeal` (`frontend/e2e/match-helpers.ts`, hand and library top
per seat) and `startAMatch`; morph games from `Test Deck/morph-deck.zip` as `match-face-down.spec.ts`
does. Shots into `local/notes/phase-12/shots/g7/` (as run: see section P).

**For each state:** both seats (the controller and the other player), at rest, during declare
attackers, during declare blockers where it applies, pointing at the mark column (the tooltip), and
the close-up open. Normal and Compact card sizes where the board allows.

| # | State | Cards (dealt) | What to see |
|---|---|---|---|
| H1 | Lord-pumped | Goblin King, Raging Goblin, Goblin Piker; the other seat has a Mountain | Green numbers; mountainwalk with no mark; close-up line without source; printed haste on the turn it arrives and the turn after |
| H2 | Haste from another card | Fires of Yavimaya, then Grizzly Bears; Raging Goblin beside it | The given haste square on Bears this turn and next; no mark on Raging Goblin; zZz absent on both |
| H3 | Equipped and enchanted | Grizzly Bears with Bonesplitter and Rancor; Pacifism on another creature | Tabs; trample given square; P/T; Pacifism shows nothing on its creature |
| H4 | Counters and a pump | Ajani's Pridemate with two +1/+1 counters (Soul Warden for life gain), then Giant Growth; Shock it later | Badges; the green number; no sign of what ends this turn; after Shock the orange toughness left; close-up's printed/now/damage line |
| H5 | Planeswalker | Chandra, Torch of Defiance; attacked by a creature | Loyalty number; damage to it; close-up |
| H6 | Phased out | Teferi's Protection (or the Lab's phasing cards, spec 0080) | Ghosts, the phased square, the close-up's silence |
| H7 | Face-down, both seats | Willbender (morph) from the morph deck; a disguise creature if the corpus has one | The controller's real name; the other player's 2/2 with no ward shown |
| H8 | Soulbond | Wolfir Silverheart and Grizzly Bears (`match-soulbond.spec.ts`) | Chain marks, partner lift, close-up line |
| H9 | Crowded marks | Akroma, Angel of Wrath with Sword of Fire and Ice and Rancor, a +1/+1 counter, Heroic Intervention, attacking and tapped; plus ten creatures on one side for the Compact size | The fold, "··· N", any overlap (F-CARD-05) at Normal and Compact; the tooltip |
| H10 | Monarch and initiative | Palace Jailer (monarch) for one seat, then combat damage to take it; an initiative card if the corpus has one (Seasoned Dungeoneer) | Crown and initiative marks on both plates; the tray list |
| H11 | Printed deathtouch before attacking | Vampire Nighthawk on the other seat; the active seat choosing attackers | No skull while choosing; the skull once in combat (F-CARD-01) |
| H12 | Abilities removed | Humility, or Turn to Frog on Serra Angel; then Gravity Sphere if available | The grey lost square; the picture still showing flying text; "loses flying" with no sign |
| H13 | Not sent today | Goad (Agitator Ant), exert (Ahn-Crop Crasher), detain (Lyev Decree), Ranger Class level 2, Platinum Angel, Leyline of Sanctity, Streaking Oilgorger's speed | Confirm each shows nothing on either seat (the baseline for spec 1) |
| H14 | Counter long tail | A battle (defense), a Saga (lore), a quest counter card, a flying counter | Two-letter badges, "DE" |

**Measured too:** card and mark sizes in pixels at 1920x1080, Normal and Compact (F-CARD-21), and the
contrast of each rim on the table colour.

---

## Evidence notes

- Code read at 730dafce: `ViewerSnapshot.java` `describe`, `Marks.java` (`gained`, `unblockable`,
  `lostAll`, `held`), `Causes.java` `noteCounter`, `PlayerMarks.java`; `marks.tsx` `cardMarks`,
  `GAINED`, `COMBAT`, `MarkIcon`; `CardBadges.tsx` `CardBadgesView`, `placeBadges`, `COUNTER_KIND`,
  `SHOWN_KINDS`, `MARK_H`, `BADGE_H`; `battlefield.css` `.bf-mark`, `.bf-badge`, `.bf-pt`;
  `fromSnapshot.ts` `COMBAT_STEPS` and the `inCombat` test; `GameScreen.tsx` `Inspect`,
  `InspectFacts`, `InspectChips`; `Board.tsx` `actHandlers`, `ReadingCardView`; `SizeFigure.tsx`;
  `layout.ts` `ZONE_H`, `CARD_H_OF_ZONE`; `playerMarks.tsx`, `StatusTray.tsx`.
- Forge read (never edited): `Keyword.java`, `CounterEnumType.java`, `Card.java`
  (`changedCardKeywords`, `getPTBoostTable`, `addNewPT`, `getKeywordForStaticAbility`, the status
  getters, the face-down Ward:2), `KeywordInterface` `getStatic`, `PumpEffect` (static id 0),
  `MagicStack` `getResolvingAbility`, `Player` status getters.
- The Gate 2 findings re-checked against 1.95.0: F-CARD-01 to 07, 11, 12, 14 to 18, 21, 22, 24 still
  hold in the code; F-CARD-09 is settled by Standard 2 (ATTACKING is orange now) except for the mark
  rims (G7-15); lowered P/T is orange since spec 0171 (`.bf-pt .r`).
- Not done in Phase 1: any screenshot or game (section H); contrast and pixel measurements.
