# Card and player state: what is sent, what is shown

*A snapshot of 2026-12-09 (1.91.1), kept as it was written; much of what it lists as not sent or not shown is sent and shown now. Today's rules are `../PHASE_12_APPROVED_STANDARDS.md` Standard 6; how each finding ended is `../register/FINDINGS_CLOSURE.md`. (2026-12-22, a documentation check.)*

Phase 12, Gate 2 inventory (read-only). Written 2026-12-09 from branch `p12` (equal to main, 1.91.1). Nothing here is a design or an approved change.

**Labels** (AGENTS EVID-001): RUN = a command was run here; SOURCE = read in the code; THINK = a reading not yet proven. Unless a line says otherwise it is SOURCE. **Nothing in this file was seen on the running game**: no server was started for this pass.

**Counts:** 67 sent fields or field groups; 46 shown-where rows; 30 card states; 10 combined states checked; 32 visual pieces; 8 colour groups; 20 backlog statuses; 24 findings.

## 1. What the game sends

The worker builds one picture of the game per viewer (`ViewerSnapshot.java`, with `Marks.java`, `PlayerMarks.java`, `PileUses.java`, `SeenHands.java`, `SpellChoices.java` and `GameHost.java`). The page receives it as `SnapshotCard`, `SnapshotPlayer` and `StackEntry` in `frontend/src/match.ts`, and `frontend/src/battlefield/fromSnapshot.ts` turns it into what the board draws.

"Per viewer (identity)" means: sent only to someone allowed to know what the card is. For a face-down creature the other player gets only: a nameless creature, its 2/2 as changed, damage, new-this-turn, attacking, blocking, counters, and the public marks above the identity line (tapped, phased out, shields, indestructible, prevent-next, pair).

| On | Field | Meaning | Public or per viewer | Since | Written in |
|---|---|---|---|---|---|
| card | id | The card's id ("card:N"), the same one a question uses | public | §6.46 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | seat | Who controls it | public |  | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | owner | Whose deck it came from (differs from seat after a control change) | public |  | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | enteredAt | When it arrived (the game's own timestamp); keeps a row in arrival order | public | §7.61 B11 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | token | It is a token | public | §7.61 B12 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | tapped | Tapped or not | public |  | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | faceDown | Lying face down | public |  | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | phasedOut | Phased out (still drawn in its place) | public | spec 0080 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | shields | Regeneration shields waiting (a number) | public | spec 0080 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | indestructible | Has indestructible now (printed or given) | public | spec 0080 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | preventNext | "Prevent the next N damage" waiting on it | public | spec 0101 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | pairedWith | Soulbond partner's id, while both are on the battlefield | public | spec 0111 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe, pairedWith |
| card | known | Whether this viewer may identify the card | per viewer | §6.42 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | name | Its name, or "Face-down" | per viewer (identity) |  | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | printing | Set and collector number; the server turns it into art and crop | per viewer (identity) | P6-BD | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | art / crop | Picture reference and its art crop (added by the server from printing) | per viewer (identity) | §6.123 / spec 0051 | frontend/src/match.ts SnapshotCard |
| card | face / faces | Which face is up and every face's name (two-faced, split, adventure, Room) | per viewer (identity) | §6.79 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | locked | A Room's doors still locked, by name | public | spec 0083 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | kind | creature, land, other or unknown: how to draw it | public ("creature" for a face-down creature) |  | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java kindOf |
| card | types | The full type line now | per viewer (identity); a face-down creature sends the face-down type |  | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | manaCost | Printed mana cost of the face that is up | per viewer (identity) | owner 2026-10-21 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | power / toughness | Current power and toughness after every effect | public (a face-down creature sends its 2/2 as changed) |  | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | basePower / baseToughness | Power and toughness before counters and effects | per viewer (identity) | Phase 9 W-19 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | damage | Damage marked on it this turn | public |  | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | sick | New this turn and cannot attack yet. Already false for a creature with haste (the engine's own CardView isSick checks haste) | public |  | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | attacking / blocking | Attacking or blocking right now | public |  | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | keywords | Every keyword it has NOW, after all effects (the game's own titles, e.g. "Flying", "Protection from red", "Ward {2}") | per viewer (identity) | §6.85 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | gained | The keywords it has now that its face does not print | per viewer (identity); battlefield only | spec 0085 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/Marks.java gained |
| card | unblockable | A "can't be blocked" it was given by another effect (not its own printed one; not "except by...") | per viewer (identity); battlefield only | spec 0085 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/Marks.java unblockable |
| card | lostAbilities | A creature that has lost all its abilities (Humility, Turn to Frog) | per viewer (identity); battlefield only | spec 0085 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/Marks.java lostAll |
| card | counters | Every counter kind on it: name and count | public (sent for a face-down creature too) |  | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | counterFrom | Where its counters came from, oldest first | public | spec 0045 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java forViewer (battlefield loop) |
| card | makes | What mana a land makes now, as symbols | public | spec 0046 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java manaMade |
| card | prepared | Id of the prepared spell waiting in exile for this creature | public | spec 0082 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java forViewer (battlefield loop) |
| card | holds | Ids of the exiled cards this permanent holds (Banishing Light, imprint, Hideaway) | public (ids only; each held card is named in exile as the viewer may know it) | spec 0085 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/Marks.java held |
| card | copy / copyOf / artOwner | It is a copy, which card it copied, and whose deck has the copied picture | public (copyOf stripped when that card is hidden) | spec 0079 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | ringBearer | It is the Ring-bearer | public |  | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | sector / sprocket | Un-set state: a creature's sector, a Contraption's sprocket | public | Phase 8 Amendment 1 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | attachedTo | The card this Aura or Equipment is attached to | public |  | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | attachedToPlayer | The player an Aura (a Curse) enchants | public | spec 0100 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card | merged | The cards inside a mutated creature, top first | per viewer (identity) | spec 0058 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java describe |
| card (exile) | exiledBy | Name of the card that exiled it | public | Phase 9 W-18 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java forViewer (exile loop) |
| card (exile) | playable | This viewer may play it from exile | per viewer | Phase 9 W-18 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java forViewer (exile loop) |
| card (graveyard, exile) | uses / foretold / plotted | Who may still use it from the pile and how (cast, ability, suspended); foretold; plotted | public reasons for everyone, private ones for the viewer only | spec 0087 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/PileUses.java |
| card (own hand) | costNow / costWhy | What casting it costs right now when that is not the printed cost, and why | per viewer (own hand only) | spec 0058 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/GameHost.java |
| card (hand) | seen | Another player has seen this hand card | per viewer | spec 0070 Amendment 1 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/SeenHands.java |
| player | seat / name / life | Seat number, name, life total | public |  | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java forViewer (players loop) |
| player | thisTurn | This turn so far: spells cast, life gained, whether a permanent of theirs left the battlefield | public | spec 0103 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java thisTurn |
| player | preventNext | "Prevent the next N damage" waiting for this player | public | spec 0101 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java forViewer (players loop) |
| player | controlledBy / controlledFrom | Another player controls this one now (Mindslaver), and the card that did it | public (the card only when the viewer may see it) | spec 0102 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java forViewer; forge-worker/src/main/java/net/barnflix/proxic/worker/game/GameHost.java |
| player | manaPool / manaFrom | Floating mana by colour, and which card made each | public | §7.61 B6 / spec 0086 Amendment 1 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java manaPool; forge-worker/src/main/java/net/barnflix/proxic/worker/game/PlayerMarks.java manaFrom |
| player | handCount / libraryCount / graveyardCount | How many cards in each zone | public |  | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java forViewer (players loop) |
| player | mulligans | How many times this player mulliganed | public | Phase 9 W-15 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java forViewer (players loop) |
| player | counters | Every counter on the player (poison, energy, experience, rad, tickets, any other) | public | §6.96 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java forViewer (players loop) |
| player | designations | monarch, initiative, city's blessing (only these three) | public | §6.96 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java forViewer (players loop) |
| player | command / commandWords / commandIds | What is in the command zone (emblems, a dungeon with its room, the Ring), what each does, and each piece's id | public | §6.96 / Phase 9 W-21 / spec 0086 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java commandWords |
| player | ringTempted | How many times the Ring has tempted this player | public |  | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java forViewer (players loop) |
| player | dungeonsCompleted | Names of the dungeons this player has completed | public | §6.96 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java forViewer (players loop) |
| game | emblems | Each emblem with the card that made it (for its picture) | public | spec 0086 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/PlayerMarks.java emblems |
| game | dayTime | Day or night, once it is one of them | public | §6.96 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java forViewer |
| game | turn / phase / activeSeat / prioritySeat | Turn number, step, whose turn, who has priority | public |  | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java forViewer |
| game | combat | Each attacker with what it attacks, and each block | public |  | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java combatOf |
| game | blockerCandidates | The creatures the game offers as blockers, from the attack until the blocks | public | spec 0101 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/GameHost.java |
| stack entry | id / description / source / name / owner / controller / kind / targets / manaCost / why | What is on the stack, whose it is, what it targets, why a trigger triggered | per viewer for the name of a face-down spell; else public | spec 0045 (why) | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java forViewer (stack loop) |
| stack entry | copy / copyOf / group / copyingId / aiming / artOwner | A copy of a spell and what it copies | public | specs 0079, 0082 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java forViewer (stack loop) |
| stack entry | splitSecond / cantBeCountered / ward / from | Split second; can't be countered; a ward trigger; a monarch or initiative trigger | public | specs 0083, 0101, 0086 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java forViewer (stack loop) |
| stack entry | x / modes / extra / kicks / hits / shares | What the caster chose: X, modes, extra costs, overload's hits, divided damage | public | spec 0100 | forge-worker/src/main/java/net/barnflix/proxic/worker/game/SpellChoices.java |

### Not sent at all

- The card's rules text. The close-up shows the card picture; no text is sent, so a card with no picture has no rules text anywhere on the game screen (SOURCE: no text field in ViewerSnapshot describe or in SnapshotCard).
- Where a gained ability came from and how long it lasts. `gained` is a list of keyword names only (SOURCE: Marks.java gained).
- Non-keyword abilities gained or lost (an activated or triggered ability given by another card), and "can't be blocked except by..." (a written limit, STUB-005 in Marks.java unblockable).
- Why a creature cannot attack or block (detained, pacified, "can't attack" effects), goaded, exerted, monstrous, renowned, suspected, saddled, Class level, Case solved, "doesn't untap", chosen name/type/colour, a battle's protector, player speed, player hexproof and "can't lose" (see section 5).

## 2. Where each thing is shown

The close-up is `Inspect` in `GameScreen.tsx` (right-click a card). It shows: the large picture; name and mana cost; type line; why the cost changed; printed size struck through and the size now with damage; one line of current keywords; the cards in a mutated creature; a facts list (Whose, Attached, On, Paired with, Exiled by, You may); one line per counter kind with where the last came from; and chips (Tapped, New this turn, Attacking, Blocking, Ring-bearer, Sector, Sprocket, Token). It shows no marks, no sources and no durations.

| Field | On the card or board | In the close-up | On the plate, tray or elsewhere | Gap |
|---|---|---|---|---|
| seat (controller) | Which side of the table it sits on | "Whose: Yours / Name's" |  |  |
| owner | Nothing | Nothing ("Whose" is the controller) |  | NOT SHOWN: a creature you took shows no sign of whose it really is |
| token | Nothing on the card (it piles with identical tokens) | Chip "Token" |  |  |
| tapped | Card leans 5 degrees, picture and bars darken, word TAPPED in the middle (unless ATTACKING, BLOCKING or TARGET takes that place) | Chip "Tapped" |  |  |
| faceDown / known | Card back picture with "Face-down" bar; its owner sees the real name | "Face down" box, no facts, for a viewer who may not know it |  |  |
| phasedOut | See-through grey ghost with a shimmer, pale-blue square mark (two cards, one dashed); cannot be clicked | Nothing |  | No explanation in the close-up (only the hover words) |
| shields (regeneration) | Green-rimmed square with a green shield and tick. The number is NOT drawn (hover says "two regeneration shields") | Nothing |  | Count hidden on the card; nothing in the close-up |
| indestructible | Gold hexagon square (never folds) | Only as the word "Indestructible" in the keyword line |  |  |
| preventNext (card) | Pale round shield square with the number; ticks down when used | Nothing |  | Nothing in the close-up |
| pairedWith | Gold chain-link square on both cards; pointing at one lifts and lights the partner | "Paired with: Name" |  |  |
| name / types / manaCost | Name in the top bar, short type in the bottom bar; mana cost on hand and stack cards only | Name with mana cost, full type line |  |  |
| face / faces / locked | A Room draws two doors, the locked ones closed with a keyhole | The close-up shows the face that is up only; no way to see the other face |  | Other face of a two-faced card cannot be inspected in the game close-up |
| power / toughness, base, damage | Bottom bar number: green when above printed, red when below; damage shows as toughness left in red | Printed size struck through, then the size now, ", with N damage" |  | Colour alone tells raised from lowered on the card (the close-up has the words) |
| sick | Drifting "zZz" at the upper left, unless the creature has haste | Chip "New this turn: can't attack yet" |  |  |
| attacking / blocking | Orange ring + word ATTACKING; blue ring + word BLOCKING; lines to what it attacks or blocks | Chips "Attacking", "Blocking" |  |  |
| keywords (printed or not) | Hexproof, shroud, protection, ward: always a gold square. Flying: the card hovers with a shadow (no square). First strike, double strike, deathtouch, trample, menace, lifelink: a square ONLY during combat and ONLY on attackers, blockers and creatures offered as blockers. Everything else: nothing | One line of all current keywords, comma separated |  | Printed keywords are invisible on the card outside combat; in the close-up, no word says which are printed and which were given |
| gained | Gold square for ten keywords when gained: flying, first strike, double strike, deathtouch, trample, menace, haste, lifelink, vigilance, reach. It rises off the card, settles, and shrinks away when it ends. Hover says e.g. "Deathtouch (gained)". Any other gained keyword (infect, wither, defender, fear, intimidate, shadow, skulk, flash, prowess...) has no mark | Not marked as gained: the keyword is simply in the keyword line. No source, no duration |  | Close-up does not say gained, from what, or until when |
| unblockable | Gold square: arrow through a gap in a wall; hover "Can't be blocked" | Nothing (it is not a keyword, so it is not in the keyword line) |  | SENT, shown on card, MISSING from the close-up |
| lostAbilities | Grey square: dashed sparkle struck through; printed marks drop while it lasts | Nothing (the keyword line is just empty) |  | MISSING from the close-up |
| counters / counterFrom | One round badge per kind: picture + number. Eight kinds have pictures; any other is grey with its first two letters. Four or more kinds fold into "··· N". Loyalty is the bottom-bar number | One line per kind in words, with where the last came from |  | Unknown kinds read as two letters ("Vi", "DE") |
| makes | Pill of mana symbols on a land | Nothing |  |  |
| prepared | Gold square with the prepared spell's picture | Nothing |  | Nothing in the close-up |
| holds | A picture tab on the holder's right edge with the held card's art and name (a back for a hidden card) | Nothing on the holder; the held card's own close-up says "Exiled by" |  | Holder's close-up does not list what it holds |
| copy / copyOf | Gold square with two overlapping cards; hover "A copy" | Nothing |  | Close-up does not say it is a copy or of what |
| ringBearer | Gold square with a ring | Chip "Ring-bearer" | Player tray: Ring badge with the tempt count |  |
| sector / sprocket | A teal-rimmed word on the card | Chips "Sector X", "On sprocket N" |  |  |
| attachedTo | The Aura or Equipment is a named tab on its host's right edge | Host: "Attached: names"; the attachment: "On: host" |  |  |
| attachedToPlayer |  |  | A Curse is a tab on the enchanted player's plate |  |
| merged | One card | "Cards in this creature: A (top), B" and a note |  |  |
| exiledBy / playable / uses / foretold / plotted |  | "Exiled by: X", "You may: play it from exile" | Exile and graveyard trays and the fan of playable pile cards | Plotted and foretold are shown only off the battlefield (they are pile states) |
| costNow / costWhy | Hand card shows the cost now, changed symbols marked | Cost now, and the green line why |  |  |
| seen | Eye sign on the hand card's corner |  |  |  |
| life |  |  | Life shield with the number on the plate |  |
| thisTurn |  |  | Three small counts under the name (spells, life gained, a permanent left); pointing lists them in words |  |
| preventNext (player) |  |  | Pale round badge at the shield's lower right |  |
| controlledBy / controlledFrom |  |  | Gold chain round the plate, the card that did it in a gold square |  |
| manaPool / manaFrom |  |  | Mana chips in the status tray; balls fly from the card that made them |  |
| handCount / libraryCount / graveyardCount |  |  | Zone tiles with numbers; the opponent's hand as card backs; library warns when low |  |
| mulligans |  |  | Only in the opening-hand window ("Name mulliganed twice"); not on the plate during the game | Not shown after the opening hand |
| counters (player) |  |  | Poison: drop badge at the shield's lower left with a ring of ten notches. Energy, experience, rad, tickets: round picture badges in the tray. Any other kind: grey dot badge |  |
| designations |  |  | Monarch: crown on the face picture. Initiative: mark on its lower corner. City's blessing: gold badge in the tray. All three also in the tray's list with a plain-words rule |  |
| command / commandWords / emblems |  |  | Emblem: square tile with its planeswalker's picture. Dungeon: small map card with a marker. The Ring: badge. A click opens one list with what each does |  |
| ringTempted |  |  | Ring badge with the count; the list lights the abilities earned |  |
| dungeonsCompleted |  |  | Nothing | SENT, NOT SHOWN anywhere (read into match.ts, used by no screen piece) |
| dayTime |  |  | Day/Night medallion and a word in the turn header |  |
| stack: splitSecond / cantBeCountered / copy / x / modes | On the stack card: stopwatch square, seal square, copy square, gold "X=N" medallion, mode lines with the chosen ones lit | The stack close-up lists targets, shares, modes, extra costs |  |  |

### Granted keywords: the exact answer

**A creature gains haste or deathtouch from another card. What does a player see?**

- **On the card, when the ability was given by another card:** A gold-rimmed square mark at the card's lower left: a skull for deathtouch, speed lines and a chevron for haste. It rises off the card when the ability arrives, stays while it lasts and shrinks away when it ends. Pointing at the mark column gives a tooltip, "Deathtouch (gained)" or "Haste (gained)". A creature with haste also has no "zZz". On a crowded card (tapped, attacking, new this turn) gained marks are the first to fold into a grey "··· N" badge, so the skull itself can disappear into a number.
- **On the card, when the ability is printed:** A creature with deathtouch PRINTED on it shows no mark at all outside combat. During combat it gets the skull square only if it is already attacking, already blocking, or is being offered as a blocker after attackers are declared. Printed haste never has a mark (only the missing zZz).
- **The owner's case ("when attacking they want to know if a creature has deathtouch"):** While the player is choosing attackers, the opponent's untapped creatures are not yet "offered as blockers" (the worker sends that list only after attackers are declared). So an opposing creature with printed deathtouch has NO mark at the moment the attack is decided; one with gained deathtouch does. The skull appears on the printed one only after the attack is locked in.
- **In the close-up:** Right-click opens the close-up: the big card picture, and one line of every keyword it has now ("Deathtouch, Haste"). It does not say which were gained, from which card, or until when. There is no mark key: the close-up never shows the square marks or explains them.
- SOURCE: marks.tsx cardMarks, GAINED and COMBAT; fromSnapshot.ts tableCards (inCombat) and COMBAT_STEPS; GameHost.java (blockerCandidates only after attackers are declared and before blocks); GameScreen.tsx Inspect, InspectFacts, InspectChips. Not seen on screen in this pass (no servers were started).

## 3. Card interaction states

| State | Class or attribute | How it looks | Where |
|---|---|---|---|
| Normal | .bf-card + .bf-look-creature / -land / -artifact / -walker | Frame and bars coloured by kind (green-grey creature, green land, blue-grey artifact/other, purple planeswalker), 1px border, soft drop shadow | battlefield.css .bf-card; Board.tsx lookOf |
| Can be chosen (can act, playable, legal target: all one look) | .bf-choosable, .bf-breathes, the Breath layer | A gold ring that breathes (1.5px ring, glow swelling every 1.8s). Reduced motion: a still gold ring. No shape or word | game.css .bf-breath, .bf-card.bf-choosable; Board.tsx act |
| Cannot be paid for right now | .bf-unpayable | Greyed (half saturation, 80% brightness), no breath, still clickable | game.css .bf-card.bf-unpayable |
| Selected (clicked; its choices are open) | .bf-selected | 3px pale-blue outline (#9ccbff) | game.css .bf-card.bf-selected |
| Marked to attack or block (before confirming) | .bf-marked, .bf-marked-n | 3px pale-gold outline, gold glow, lifted 6%, a round gold seal with a tick on the top-right corner (a count on a pile) | game.css .bf-card.bf-marked, .bf-marked-n |
| Chosen as a target of the spell being cast | .bf-chosen-target + .bf-state-target | The word TARGET in a gold pill across the middle. No ring of its own (the class has no rule) | Board.tsx tableCard; battlefield.css .bf-state-target |
| Targeted by something on the stack | .bf-targeted + Sight | Four still corner brackets outside the card: gold for your spell, blue-violet for the opponent's | Sight.tsx; battlefield.css .bf-sight |
| Attacking | .bf-attacking + .bf-state-attacking, data-attacking | Amber border, orange glow, word ATTACKING in an amber pill; lines to what it attacks | battlefield.css .bf-attacking, .bf-state-attacking |
| Blocking | .bf-blocking + .bf-state-blocking | Blue ring and glow, word BLOCKING in a blue pill | battlefield.css .bf-blocking, .bf-state-blocking |
| Blocked (an attacker that has a blocker) | none | No state of its own: only the block line between the two cards | Board.tsx (no class or data attribute for it) |
| Aimed (pointing at an attacker to see its line) | data-aimed | Brighter orange ring | battlefield.css .bf-card[data-aimed] |
| Pointed blocker | data-pointed-blocker | Thick bright-blue ring | battlefield.css .bf-card[data-pointed-blocker] |
| Tapped | .bf-dim, data-tapped, layout TAPPED_TILT | Leans 5 degrees, picture and bars darkened, word TAPPED in a dark pill (lowest priority word) | layout.ts TAPPED_TILT; battlefield.css .bf-dim, .bf-state |
| New this turn (summoning sick) | .bf-zz | Three drifting letters "zZz" upper left; none with haste | Board.tsx sick; battlefield.css .bf-zz |
| Flying | .bf-fly, .bf-fly-shadow, the Flight wrapper | The card hovers with a shadow on the table (bobs on a crowded board); a tapped flyer rests | Board.tsx flies |
| Picked to discard | .bf-picked | 3px red outline (#e5533d), red glow, lifted 8% | game.css .bf-card.bf-picked |
| Picked to pay a cost | .bf-pay-picked + .bf-pay-<kind>, PaySign | 2px ring in the cost's colour and a round corner sign with the cost's picture (tap, untap, sacrifice, exile, hand, library, discard, reveal) | PaySign.tsx; game.css .bf-pay-* |
| Lit (a report row or log line points at it) | .bf-lit | 2px pale-gold ring and glow | game.css .bf-lit |
| Lifted (pointing at a stack card lifts its source and targets; pointing at a soulbond partner) | .bf-lifted | Rises 6%, grows 5%, gold ring and glow | battlefield.css .bf-card.bf-lifted |
| Keyboard focus | :focus-visible | 2px blue outline inside the edge (#8fc6ff) | battlefield.css .bf-card:focus-visible |
| Hover | none on the card | No hover look on a table card (the cursor changes; an Aura tab comes to the front) | battlefield.css (no .bf-card:hover rule) |
| Moving / in flight | .bf-moving, .bf-flight, flights | Bigger drop shadow while it travels | battlefield.css .bf-moving .bf-card |
| Ghost (a card leaving, kept for its exit) | .bf-ghost | Not clickable; a spell leaving the stack glows gold unless countered or fizzled | battlefield.css .bf-ghost |
| Phased out | data-phased | 30% frame, contents at 34% and grey, pale-blue glow, a shimmer; not clickable | battlefield.css .bf-card[data-phased] |
| Face down | data-face="down", .bf-card-back | Card-back picture, italic "Face-down" bar, 2/2 for a creature | Board.tsx CardFace; battlefield.css .bf-card-back |
| In hand | .bf-hand | Fanned, tilted 2.4 degrees a card; shows the mana cost; same choosable, unpayable, picked and pay looks | Board.tsx; layout.ts HAND_TILT |
| Seen by the other player (hand) | data-seen, PaySign seen | White eye sign on the corner | Board.tsx; PaySign.tsx |
| On the stack | .bf-stack-card, .bf-stack-top, .bf-stack-mine / -theirs | Artifact-look card with a gold edge for yours and a red edge for theirs; squares for copy, split second, can't be countered | Board.tsx; battlefield.css .bf-stack-* |
| Revealed | RevealTray | Shown in a tray, not a card state on the table | RevealTray.tsx |
| Pile of identical cards | data-pile, .bf-pile | One card with "×N" on a pale chip at the upper left | battlefield.css .bf-pile |

### Combined states

Most rings are drawn with the same CSS property (box-shadow) on the card, so when two ring states meet, one replaces the other. Outlines (selected, marked, picked), the breath layer, the corner brackets, the words and the corner signs are separate and do combine.

| Combination | Can it happen | What the code does |
|---|---|---|
| Tapped + attacking | Yes, the usual attacker | Handled: lean and dim stay, ATTACKING replaces TAPPED. A vigilance attacker is told apart only by not leaning |
| Tapped + attacking + legal target | Yes | Handled: the gold breath is a separate layer over the orange ring. With reduced motion the still gold ring REPLACES the orange attack ring (both are box-shadow on the card; the more specific rule wins), so the ring no longer says attacking; the word still does |
| Attacking + chosen as target | Yes | The middle word becomes TARGET and ATTACKING disappears (one word slot: TARGET > BLOCKING > ATTACKING > TAPPED). TARGET and ATTACKING pills are the same amber colour |
| Attacking + lifted or lit or pay-picked or marked | Yes | Each of these sets box-shadow on the card, so the orange attack ring is replaced while it lasts; the word stays |
| Blocking + targeted | Yes | Handled: corner brackets are outside the card, the blue ring stays |
| Choosable + targeted | Yes | Handled by design (spec 0088): brackets are a shape, the breath is a glow |
| Selected + choosable | Yes | Handled: outline (blue) and breath (gold) are different properties |
| Marked + picked | Unlikely together | Both set outline, box-shadow and lift; the later rule wins |
| Phased out + anything | No clicks reach it | Handled: pointer events are off; marks stay at full strength |
| Tapped + new this turn + marks | Yes (a creature that entered tapped, or was tapped for a cost) | Room for only two squares or badges (RUN on a copy of placeBadges); see F-CARD-05 |

### Room for marks (overflow)

RUN (scratch script `g2card-place.py`, a copy of `placeBadges` and the fold loop in `CardBadges.tsx`): how many items fit in the two columns.

| Card | Round badges that fit | Square marks that fit |
|---|---|---|
| Plain, untapped | 8 | 6 |
| Tapped, attacking or blocking (state word) | 4 | 4 |
| New this turn (zZz) | 4 | 4 |
| Land with its mana pill | 4 | 4 |
| Pile (×N) | 6 | 6 |
| Tapped and new this turn; tapped land; tapped pile new this turn | 2 | 2 |

- At 5 marks (2 fixed, 3 gained) and 2 counter kinds on an attacking card: 1 counter badge, 2 fixed squares and "··· 4". All three gained keywords are inside the number.
- At 10 things (4 counter kinds, 3 fixed squares, 3 gained) on an attacking card: 3 fixed squares and "··· 7". On a plain card: 3 counters, "···", 3 squares; the gained three are folded.
- At 5 fixed squares on an attacking card, or 7 on any card: nothing can fold, the placing gives up, and all but one item get the same default position (F-CARD-05).

## 4. Visual language

### Pictures and drawn marks

| Piece | Means | Size | Style family | Colours | Where |
|---|---|---|---|---|---|
| card-back.webp | A face-down or hidden card | Fills the card | painted webp | brown and gold | frontend/src/assets |
| mana/sym_*.png (68 files) | Mana and cost symbols (colours, hybrid, Phyrexian, numbers, tap, snow) | 0.13 of card height on a land; text height in costs | raster PNG (Scryfall look) | the five mana colours | frontend/src/assets/mana; ManaCost.tsx, manaPictures.ts |
| zones/library.webp, graveyard.webp, exile.webp | Library, graveyard and exile tiles | Fixed in the right-hand column | painted webp |  | frontend/src/assets/zones |
| life-banner.svg | The life shield behind the life number | 46 x 54 column units | SVG file |  | frontend/src/assets; game.css .gs-life-shield |
| avatars/* (134), deck-icons/* (100) | Player faces and deck icons | UI-008 sizes: plate face 56, stack "cast by" 40, report rows 28 | painted webp |  | frontend/src/assets; pictureSizes.ts |
| trophies/belt-mark.webp | Belt holder mark under the name | small | painted webp | gold | BeltMark.tsx |
| Counter badge (round) | Something you count: +1/+1, -1/-1, charge, shield, stun, oil, lore, time; others grey with two letters; "··· N" for folded | 0.15 of card height; number 0.098 | inline flat SVG glyph in a coloured disc, CSS pill | green, red, blue, steel, yellow, purple, brown, teal, grey | CardBadges.tsx COUNTER_KIND, GLYPH |
| Square mark (gold rim) | Something the card is: Ring-bearer, prepared, copy, phased, regeneration shield, indestructible, prevent-next, hexproof, shroud, protection (in its colours), ward (with its number), lost abilities, paired, and the ten gained keywords plus can't be blocked | 0.17 of card height; picture 80% | inline multi-colour SVG on a dark gold-rimmed square | rim gold #e9c46a; phased pale blue, shield green, lost grey; pictures in many colours | CardBadges.tsx; marks.tsx PICTURE, MarkIcon |
| State word | TAPPED, ATTACKING, BLOCKING, TARGET | text 0.07 of card height | CSS text pill | dark, amber, blue, amber | battlefield.css .bf-state* |
| zZz | New this turn | letters 0.09 to 0.11 of card height | text glyphs in the display font | white with black edge | battlefield.css .bf-zz |
| ×N | A pile of identical cards | text 0.07 of card height | text glyph chip | pale chip, dark text | battlefield.css .bf-pile |
| Sector / sprocket word | Un-set position | text 0.07 of card height | CSS text chip | teal rim #5fb8c9 | battlefield.css .bf-zone |
| Sight corners | Targeted by a stack entry | arms 0.178 of card height, 0.111 outside the card | inline SVG strokes | gold #ffd98a (yours), blue-violet #aeb8ff (theirs) | Sight.tsx |
| Breath | You can pick this | card outline | CSS box-shadow animation | gold | Breath.tsx; game.css .bf-breath |
| Marked seal | Chosen to attack or block | 0.26 of card height | CSS gradient disc + SVG tick | gold | game.css .bf-marked-n |
| Pay corner sign | Picked to pay: tap, untap, sacrifice, exile, to hand, to library, discard, reveal; also the "seen" eye | 0.207 of card height | inline stroked SVG in a dark disc | eight colours, one per cost | PaySign.tsx SIGN_COLOUR, ICON |
| Aura / Equipment tab, held tab | Attached to this card; held in exile by this card | 0.12 of card height wide, full height | CSS tab with vertical name, small glyph or art crop | kind colours; held tab blue-grey with a gold-rimmed crop | Board.tsx tableCard; battlefield.css .bf-tag* |
| Kind glyphs | Land, creature, artifact/other, planeswalker on a tab or a card with no picture | about 1.1em | inline stroked SVG | current text colour | Board.tsx GLYPH |
| P/T number | Size now; green raised, red lowered or damaged | bar text 0.075 of card height | text | green #7be08a, red #ff6b57 | SizeFigure.tsx; battlefield.css .bf-pt |
| X medallion, mode lines | X paid; modes chosen | on the stack card | CSS text medallion; text lines with a gem | gold; chosen gold, others grey struck through | SpellMarks.tsx |
| Stack squares | Copy (two cards), split second (stopwatch), can't be countered (seal) | as the square mark | inline SVG on the gold square | gold | CardBadges.tsx TWIN, STOPWATCH, SEAL |
| Room doors | Locked and unlocked halves of a Room | half the card each | CSS + SVG keyhole | gold keyhole | RoomDoors.tsx |
| Poison badge | Poison counters, ten notches | 40 x 40 column units | inline SVG | green | PoisonBadge.tsx; game.css .gs-poison |
| Prevent badge (player) | Prevent the next N damage | 24 x 24 column units | inline SVG | pale blue-white | PreventBadge.tsx; game.css .gs-prevent |
| Count badges (player) | Energy, experience, rad, tickets, the Ring's temptations, city's blessing, other | tray badge | inline SVG picture on a dark disc with a coloured rim | yellow, blue, green, orange, gold, gold, grey | playerMarks.tsx COUNT_LOOK |
| Crown / initiative marks | Monarch; initiative | on the 56 face picture | inline SVG | gold | playerMarks.tsx FaceMarks |
| Emblem tile, dungeon map | An emblem (its planeswalker's picture); a dungeon with the marker's room | tray tile; map 66 x 30 | art crop in a square; inline SVG map | gold marker | playerMarks.tsx EmblemTile, DungeonMap |
| Control chain | Another player controls this one | round the plate | inline SVG chain + gold-rimmed art square | gold | GameScreen.tsx ControlChain |
| This-turn counts | Spells cast, life gained, a permanent left | small icons under the name | inline flat SVG | gold bolt, others | thisTurn.tsx |
| Day/Night medallion | Day or night | in the turn header | inline SVG |  | DayMedallion.tsx |
| Dropped sign | The player's connection is down | on the face picture | inline stroked SVG |  | GameScreen.tsx (plate) |
| Hourglass | Time counter; waiting | badge glyph | inline SVG with gradients | teal badge | frontend/src/Hourglass.tsx |

There is no icon file or shared icon library for the game screen: apart from the files in `frontend/src/assets`, every mark is SVG written inside the screen code (19 files contain inline SVG; `Board.tsx` 15 pieces, `GameScreen.tsx` 12, `CardBadges.tsx` 11, `playerMarks.tsx` 7). No emoji are used for state; the text glyphs are zZz, ×N and "···".

### Colours that carry a meaning

| Colour | Used to mean | Clash |
|---|---|---|
| Gold / amber | You can pick this (breath); Targeted by your spell (corners); Chosen target (TARGET pill, #e0a44a); Attacking (the ATTACKING pill and border use --bf-attack, which is the same #e0a44a); Marked to attack or block (pale gold outline and seal); Lifted and lit cards; Rim of every square mark ("something the card is"); Your own stack cards' edge; Tap cost sign; Main buttons and the turn's owner on a plate | One colour carries at least ten meanings. TARGET and ATTACKING pills are the identical colour and differ only by the word. |
| Orange | Attacking glow (rgb 255 90 31); Aimed attacker; Sacrifice cost sign (#ff6a2a) |  |
| Blue | Selected (pale blue outline #9ccbff); Blocking (ring #3b8fd6, pill #2f6fae); Pointed blocker (#6cc6ff); Keyboard focus (#8fc6ff); Phased out (pale blue); Return-to-hand cost sign (#6cc6ff); Exile cost sign (#bfe3ff); Charge counter; Hexproof and ward pictures | Selected, focus, blocking and a hand-cost pick are four blues close enough to confuse. |
| Blue-violet | Targeted by the opponent's spell (#aeb8ff); Library cost sign (#a99bff) |  |
| Red | Picked to discard (#e5533d); The opponent's stack cards' edge; Combat action button border (#c2453b); -1/-1 counter; Power or toughness lowered, or damage; Hexproof and shroud's strike-through | Red means discard, opponent, combat and lowered. |
| Green | +1/+1 counter; Power or toughness raised; Regeneration shield rim; Poison; Deathtouch skull; Reach arrow; Rad counter; "Costs less" line in the close-up; Creature and land frames | Green means both good for the card (raised, regeneration) and deadly (poison, deathtouch). |
| Grey | Lost all abilities; Unknown counter kind; Folded "··· N"; Cannot be paid for (greyed card); Tapped (darkened) |  |
| White | Reveal cost sign and the seen eye |  |

### Design tokens, fonts and text sizes

- **--pa-* (frontend/src/styles.css):** Fonts (--pa-text, --pa-display, --pa-card, --pa-mono), ten text sizes (--pa-size-xs 12px to --pa-size-2xl 32px, plus panel 21, title 34, result 80), three line heights, two letter-spacings, five picture sizes (--pa-picture-xs 28 to -xl 120), and --pa-pace for motion speed. NO colour tokens: only the five unprefixed page colours --bg, --panel, --line, --text, --muted.
- **--bf-* (battlefield.css, game.css):** Card frame, bar and text colours per kind (creature, land, artifact, walker: 12 tokens), --bf-table, --bf-rail, --bf-line, --bf-ink, --bf-muted, --bf-focus, --bf-attack, plus --bf-pay (the cost colour, set per class), --bf-mark-border and --bf-text-scale (bigger text setting).
- **--card-h:** The card's height; almost everything on a card is a fraction of it (218 uses in battlefield.css).
- **--gs-*:** No token family: --gs- names are used only as local variables in 8 places.

RUN (scratch script `g2card-tokens.py`, comments removed):

| Stylesheet | Colour declarations with a raw value | Using only tokens | Distinct hex colours | Font sizes from a token |
|---|---|---|---|---|
| battlefield.css | 300 | 40 | 163 | 0 of 21 (19 are fractions of the card's height) |
| game.css | 727 | 8 | 293 | 158 of 163 |
| report.css | 79 | 1 | 32 | 25 of 25 |

Colours written inside screen code as well: marks.tsx 45 distinct hex colours, CardBadges.tsx 30, Arrows.tsx 35, Board.tsx 29, playerMarks.tsx 20, PaySign.tsx 8.

- **--pa-card (Proxic Card Title, then Barlow Condensed):** Card name and type bars, tabs, pile count, life number, poison number, action button word
- **--pa-display (Barlow Condensed):** zZz, headings, capital labels, counts
- **--pa-text (Segoe UI / system):** Reading text in windows and the close-up
- **Inter (named directly, not a token, and not shipped in assets/fonts):** Counter badge numbers, the ward number, the prevent number, the two-letter counter fallback. It falls back to the system sans-serif where Inter is not installed (THINK: so these numbers can differ by machine; the CI Linux font-width lesson applies).
- **Text sizes on cards:** Bars 0.075 of card height; state word, pile count, tab and sector word 0.07; counter number 0.098; zZz 0.09 to 0.11; mana pip letter 0.08. Windows and plates use the --pa-size steps (mostly xs 12, sm 13, md 14, base 16, xl 24).

### Button families on the game screen

- gs-act: the big pill action button on the right (variants combat red, cancel grey, discard red, discard-idle, waiting, pause) with gs-act-word and gs-act-sub
- gs-act-all: the wide square-cornered "all" button above it
- gs-win-btn with -main and -quiet: buttons inside game windows
- gs-win-chip-btn: chip-shaped choices inside windows
- pa-button with -quiet and -brass: the site-wide button, used in the close-up's Close and a few game windows
- gs-chip / gs-chip-more: status tray chips
- gs-menu-button, gs-icon-button, gs-switch-sides-button: one-off header buttons
- bf-card and bf-tag are themselves buttons (every card and tab)

## 5. The status backlog, as Arena stands today

"Sent" means the worker puts it in the game picture; whether the rules engine knows it was not traced here. The last column is where it would attach in today's mark system, not a design.

| Status | Sent today | Shown today | Where it would naturally attach |
|---|---|---|---|
| Exerted | No. Only the exert QUESTION exists (choose attackers to exert) | No | A square mark ("something the card is"), with its end in the close-up |
| Goaded | No | No | A square mark; combat-relevant, so the non-folding group |
| Monstrous | No (its +1/+1 counters are sent as counters) | Only the counters | A square mark |
| Renowned | No (counters only) | Only the counters | A square mark |
| Suspected | No. THINK: if the game adds menace as a keyword it would arrive in `gained` and show the menace square, without saying "suspected" or "can't block" | At most a menace square | A square mark |
| Saddled | No. Crewed is sent as a one-round event (`crewed`), not a state; nothing for saddled | No | A square mark, until end of turn |
| Class level | No | No | A number on the card (the count family) or a square with a number, like ward |
| Case solved | No | No | A square mark |
| "Doesn't untap" | No. A stun counter is sent as a counter and has its yellow badge | Stun counters only | A square mark near the TAPPED word; non-folding |
| Leaves or returns at end of turn (unearth, dash, Flickerwisp) | No. Unearth is only a pile-use reason (`uses`) before it is used | No | A square mark with a clock, and the close-up line |
| Player hexproof / can't lose / life can't change | No. `designations` carries only monarch, initiative and city's blessing | No | The plate: a badge by the life shield, in the poison and prevent family, and the tray list's "Held" section |
| Exhaust / power-up used | No | No | A square mark, or the choice simply no longer offered plus a close-up line |
| Battle protector | No. A battle's defense counters arrive as a counter named DEFENSE and draw as a grey "DE" badge | "DE" badge only | The attack-line and face-picture language (who protects it); the defense number as a bottom-bar figure like loyalty |
| Player speed (Start your engines) | No (unless the game keeps it as a player counter: THINK, not checked) | No | A count badge in the player tray (the energy family) |
| Harnessed | No | No | A square mark |
| Detained / can't attack or block | No | No | A square mark in the non-folding, combat-relevant group |
| Chosen name / type / colour | No | No | The close-up facts list ("Chosen: Elf"); a small tab or word on the card like the sector word |
| Plotted | Yes: `plotted` on the exiled card and a "cast" use (spec 0087) | Yes, in the exile pile's fan and tray | Already attached to the pile fan |
| Warped | No (searched: only unrelated card names) | No | As "leaves at end of turn" on the battlefield, and the pile fan afterwards |
| Soulbond | Yes: `pairedWith` (spec 0111) | Yes: chain-link square on both, partner lights, "Paired with" in the close-up | Done; the model for the others |

## 6. Findings

### F-CARD-01: Printed combat abilities are invisible when the attack is being decided

- **Seen:** A creature with deathtouch, first strike, double strike, trample, menace or lifelink PRINTED on it has no mark outside combat, and during combat only once it attacks, blocks or is offered as a blocker. While choosing attackers, an opposing deathtouch creature shows nothing unless the deathtouch was given by another card.
- **Evidence:** SOURCE: marks.tsx cardMarks (the `inCombat` branch) and COMBAT; fromSnapshot.ts tableCards; GameHost.java sends blockerCandidates only after attackers are declared.
- **Affects:** The attacking player, every combat
- **Severity:** High. It is the owner's own test case (Decision 5) and the data is already sent.

### F-CARD-02: The close-up does not say what was gained, from where, or until when

- **Seen:** The close-up lists current keywords in one line. `gained` is sent but not used there; no source and no duration is sent at all.
- **Evidence:** SOURCE: GameScreen.tsx Inspect (keywords line); Marks.java gained (names only).
- **Affects:** Anyone inspecting a changed creature
- **Severity:** High. Master prompt section 8 asks for effect, source and duration when known.

### F-CARD-03: There is no mark key

- **Seen:** Nothing in the close-up shows a card's square marks or explains them. The only explanation of a mark is a browser tooltip on the whole mark column (all marks' words in one tooltip, not per mark). Tooltips need a mouse and a pause.
- **Evidence:** SOURCE: GameScreen.tsx Inspect, InspectFacts, InspectChips (no marks); CardBadges.tsx CardBadgesView (`title` on .bf-badges).
- **Affects:** Every player meeting a mark for the first time
- **Severity:** High. The backlog's mark-key item is unbuilt; about 30 different pictures have no legend.

### F-CARD-04: Eight sent states are missing from the close-up

- **Seen:** Can't be blocked (given), lost all abilities, a copy and what it copies, phased out, regeneration shields and their count, prevent-next, prepared spell, and what a card holds in exile are drawn on the card but the close-up says nothing about them.
- **Evidence:** SOURCE: GameScreen.tsx Inspect and InspectFacts compared with CardBadges.tsx CardBadgesView's `words`.
- **Affects:** Anyone inspecting those cards
- **Severity:** Medium. The card mark and the close-up disagree about what the card is.

### F-CARD-05: Marks that never fold can run out of room and are then placed on top of each other

- **Seen:** Fixed squares (hexproof, shroud, each protection, ward, lost, paired, Ring-bearer, copy, phased, shield, hexagon, prevent, prepared) never fold. A plain card has room for 6 squares; a tapped, attacking, blocking or new-this-turn card for 4; a tapped card that is also new this turn, or a tapped land, for 2. Past that the placing code gives up and gives every extra item the same default spot.
- **Evidence:** RUN: scratch script g2card-place.py, a line-for-line copy of CardBadges.tsx placeBadges and the fold loop (5 fixed squares on an attacking card: 1 position for 5 items; 2 fixed squares + folded badge on a tapped new card: 1 position for 3 items). SOURCE: CardBadgesView's last fallback. THINK: the overlap itself was not seen on screen.
- **Affects:** Boards with stacked protection effects (Commander-style decks most)
- **Severity:** Medium. Rare, but when it happens essential marks cover each other and Phase 12 will add more non-folding statuses.

### F-CARD-06: On a busy card the counters and gained marks collapse into one number

- **Seen:** An attacking card with 4 counter kinds, 3 fixed squares and 3 gained keywords shows 3 squares and "··· 7": no counter and no gained keyword is visible. At 5 marks (2 fixed, 3 gained) plus 2 counter kinds it shows 1 counter, 2 squares and "··· 4". What is inside "··· N" is only in the tooltip.
- **Evidence:** RUN: g2card-place.py cases "10 things" and "5 marks" for the state-word room.
- **Affects:** Players reading a crowded combat
- **Severity:** Medium. The fold hides exactly the combat abilities Decision 5 wants up front.

### F-CARD-07: Only ten gained keywords have a mark

- **Seen:** A creature given infect, wither, toxic, defender, fear, intimidate, shadow, skulk, horsemanship, flash, prowess or any other keyword outside the list of ten shows nothing on the card.
- **Evidence:** SOURCE: marks.tsx GAINED.
- **Affects:** Players facing those effects
- **Severity:** Medium. Infect and "can't block"-type keywords change combat decisions.

### F-CARD-08: "Can be chosen" is one look for three different things

- **Seen:** A card you can play or activate, a creature you can pick as an attacker, and a legal target all breathe the same gold. Nothing says which kind of choice it is.
- **Evidence:** SOURCE: Board.tsx act (`canChoose` drives the one class); game.css .bf-breath.
- **Affects:** Every decision
- **Severity:** Medium. Master prompt 8A lists actionable and eligible as separate states.

### F-CARD-09: Gold means too many things; TARGET and ATTACKING are the same colour

- **Seen:** Gold or amber is used for pickable, targeted, chosen target, attacking, marked, lit, lifted, your stack card and every mark's rim. --bf-attack is #e0a44a, the same value as the TARGET pill.
- **Evidence:** SOURCE: battlefield.css --bf-attack, .bf-state-attacking, .bf-state-target; game.css .bf-breath, .bf-marked, .bf-lit.
- **Affects:** All players; colour-blind players most
- **Severity:** Medium. The semantic colour set the master prompt asks for does not exist yet.

### F-CARD-10: Several meanings rest on colour alone

- **Seen:** Power/toughness raised or lowered (green or red number), whose stack card it is (gold or red edge), whose spell targets a card (gold or blue-violet corners), selected versus focused versus blocking (three blues), and which cost a pay ring stands for when the corner sign is off-screen.
- **Evidence:** SOURCE: battlefield.css .bf-pt .g/.r, .bf-sight-over; Sight.tsx; game.css .bf-selected, .bf-pay-*.
- **Affects:** Colour-blind players
- **Severity:** Medium. Master prompt section 3: do not rely on colour alone.

### F-CARD-11: One word slot: a state word can hide another

- **Seen:** Only one of TARGET, BLOCKING, ATTACKING, TAPPED shows. A tapped creature chosen as a target loses TAPPED; an attacker chosen as a target loses ATTACKING. With reduced motion a pickable attacker also loses its orange ring.
- **Evidence:** SOURCE: Board.tsx tableCard (the nested choice of state word); game.css reduced-motion rule for .bf-card.bf-choosable.
- **Affects:** Players in combat with spells
- **Severity:** Low. The lean, dimming and lines still show most of it.

### F-CARD-12: A blocked attacker has no state of its own

- **Seen:** Nothing on an attacker says it has been blocked; only the line to its blocker does.
- **Evidence:** SOURCE: Board.tsx tableCard (no class or word for it).
- **Affects:** Attacker and defender on crowded boards
- **Severity:** Low. Depends on the arrows being readable (another inventory).

### F-CARD-13: Different protections share one picture

- **Seen:** "Hexproof" and "hexproof from black" are the same shield. Protection from creatures, from artifacts, from everything and from a card type are all the same steel shield; only the five colours are told apart. The difference is in the tooltip words only.
- **Evidence:** SOURCE: marks.tsx cardMarks (hexproof branch) and protectionShield.
- **Affects:** Players deciding what can target or block
- **Severity:** Low. The mark is there to answer "can I target this" and does not for these cases.

### F-CARD-14: Owner of a controlled card is never shown

- **Seen:** After a control change the card sits on the new controller's side and the close-up's "Whose" names the controller. The owner is sent and shown nowhere.
- **Evidence:** SOURCE: GameScreen.tsx InspectFacts; ViewerSnapshot.java describe (`owner`).
- **Affects:** Games with control effects
- **Severity:** Low. Matters for bounce and end-of-game effects.

### F-CARD-15: Dungeons completed are sent and never shown

- **Seen:** `dungeonsCompleted` is read into the page's data and used by no screen piece.
- **Evidence:** RUN: search of frontend/src for the name finds only match.ts. 
- **Affects:** Players of venture decks
- **Severity:** Low. Some cards count completed dungeons.

### F-CARD-16: Regeneration shield count is not drawn

- **Seen:** Two shields look the same as one; the number is only in the tooltip. Prevent-next, ward and counters do draw their number.
- **Evidence:** SOURCE: CardBadges.tsx CardBadgesView (REGEN_SHIELD has no number).
- **Affects:** Rare
- **Severity:** Low. Inconsistent with the other counted marks.

### F-CARD-17: Counters without a picture read as two letters

- **Seen:** Any counter kind outside the eight drawn ones is a grey badge with its first two letters: keyword counters ("Vi", "Fl"), a battle's defense ("DE"), and every other named kind. Kinds that start alike cannot be told apart.
- **Evidence:** SOURCE: CardBadges.tsx Glyph and COUNTER_KIND; spec 0076 As built.
- **Affects:** Decks using other counters (many)
- **Severity:** Medium. Eight kinds are drawn; the game has many more (THINK: the full count is the card register's job).

### F-CARD-18: Three icon style families and three picture boxes for the same job

- **Seen:** Card counters are white flat glyphs on coloured discs (20 box); card squares are multi-colour drawings on a dark gold square (24 box); player badges are single-colour pictures on a dark disc with a coloured rim (24 box centred on zero); cost signs are thin strokes in a dark disc; mana is raster PNG. The same idea is drawn twice differently: shield (counter, regeneration, protection, prevent, hexproof), the Ring (card square and player badge), lightning (charge counter, energy, spells this turn).
- **Evidence:** SOURCE: CardBadges.tsx GLYPH; marks.tsx PICTURE; playerMarks.tsx COUNT_LOOK; PaySign.tsx ICON; thisTurn.tsx.
- **Affects:** Visual consistency (master prompt section 3)
- **Severity:** Medium. Each phase added its own set; there is no shared icon library or file.

### F-CARD-19: Game-screen colours are almost all raw values

- **Seen:** No semantic colour tokens exist. battlefield.css has 300 colour declarations with raw values against 40 token-only; game.css 727 against 8; 163 and 293 distinct hex colours. Mark pictures carry 45 more in code.
- **Evidence:** RUN: scratch script g2card-tokens.py (counts above).
- **Affects:** Every future change to the look
- **Severity:** Medium. A standard cannot propagate (master prompt section 3) until meanings have names.

### F-CARD-20: Inter is named for mark numbers but is not a token and is not shipped

- **Seen:** Badge numbers, the ward number and the prevent number ask for Inter by name. The shipped fonts are Barlow Condensed and the card-title font only.
- **Evidence:** SOURCE: battlefield.css .bf-badges, .bf-badge-n, .bf-mark-prevent .bf-prevent-n; marks.tsx MarkIcon; assets/fonts listing. THINK: effect on screen not measured.
- **Affects:** Readability of the smallest numbers; machine-to-machine differences
- **Severity:** Low. The smallest text on the board has the least controlled font.

### F-CARD-21: Mark and badge sizes have no named token and no minimum

- **Seen:** Marks are 0.17 and badges 0.15 of the card's height, written as numbers in CSS and again in code (MARK_H, BADGE_H). UI-008 covers player pictures and deck icons only, so these sizes are not under any standard. On a crowded row at 1920x1080 a mark can be about 15 to 20 pixels (THINK: from the fractions; not measured on screen).
- **Evidence:** SOURCE: battlefield.css .bf-mark, .bf-badge; CardBadges.tsx MARK_H, BADGE_H; AGENTS.md UI-008; pictureSizes.ts.
- **Affects:** Legibility on crowded boards
- **Severity:** Medium. Needs real measurement at Gate 2 screenshots.

### F-CARD-22: The other face of a two-faced card cannot be inspected in a game

- **Seen:** The game close-up shows the face that is up. The faces' names are sent, but there is no "turn over" as the deck page has.
- **Evidence:** SOURCE: GameScreen.tsx Inspect; frontend/src/CardZoom.tsx (deck page only).
- **Affects:** Players facing transforming cards
- **Severity:** Medium. A player cannot read what a card will become.

### F-CARD-23: Mulligan count disappears after the opening hand

- **Seen:** Sent all game; shown only in the opening-hand window.
- **Evidence:** SOURCE: OpeningHand.tsx; no use in the plate (GameScreen.tsx).
- **Affects:** Minor
- **Severity:** Low. Public information, rarely needed later.

### F-CARD-24: Rules text exists only inside the picture

- **Seen:** No rules text is sent. A card or token without a picture, and any reader who cannot read the scan, has only name, type, size and keywords.
- **Evidence:** SOURCE: ViewerSnapshot.java describe; GameScreen.tsx Inspect ("No picture" box).
- **Affects:** Tokens without art, screen-reader users
- **Severity:** Medium. Limits every "explain it in the close-up" item in the backlog.

## 7. What already works and should be kept

- The two-shape language from spec 0076: a round badge with a number is something you count, a gold-rimmed square is something the card is. Colour always comes with a picture inside the marks.
- Everything shown is read from what the game sends (keywords now, never printed text), so Humility and similar effects are right.
- Marks keep clear of the name, the size, the state word, the zZz, mana symbols and the pile count, and never make a card jump (Phase 10).
- Rise, settle and shrink for marks that arrive and end (spec 0085); a click hurries it; reduced motion shows the mark without movement.
- Fold order: gained keywords fold first; protection, hexproof, ward and indestructible stay (owner's rule).
- Targeted versus pickable by shape (corner brackets versus breath), spec 0088: a non-colour cue that works.
- State words on the card (TAPPED, ATTACKING, BLOCKING, TARGET): text, not colour.
- Corner signs for costs (spec 0070): a picture per cost, on the card, no popup.
- Soulbond (spec 0111) as the model for a status: sent by the game, a mark on the card, a relationship you can point at, and a line in the close-up.
- Counter origins (spec 0045) and the written-out counter words in the close-up.
- Aura and Equipment tabs and held-card tabs on the host's edge.
- Player plate pieces: life shield, poison ring of ten, prevent badge, crown on the face, this-turn counts, the tray's one list with plain-words rules.
- Hidden information: nothing of a hidden card is sent; a face-down creature shows only what the rules make public.
- Text sizes in windows and plates already come from the --pa-size steps (158 of 163 in game.css), and card text scales with the card.
- UI-008 picture sizes for faces (56 plate, 40 stack, 28 report rows).

## 8. Not covered

- No screenshots and nothing seen on the running app: no server or Docker was started, by instruction. Every "how it looks" line is from the stylesheets and code (SOURCE), not from a screen.
- The exact overlap in F-CARD-05 and real pixel sizes of marks at 1920x1080 and larger (F-CARD-21) need the real board (/dev/board).
- Contrast ratios were not measured.
- Hand, stack, tray and pile states are listed but not explored in depth (the stack and windows belong to other inventories). Arrows and lines, layers, windows and messages, and the card register were left to the other agents.
- Whether the game engine can supply each missing status in section 5 (which call gives "goaded" and so on) was not traced; that table says only what Arena sends and shows today.
- Spectator and second-seat differences were read in the worker code only, not compared on two screens.
- Keyboard and screen-reader behaviour of marks beyond what the labels and titles show in code.
