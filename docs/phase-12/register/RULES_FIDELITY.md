# Phase 12 — rules fidelity, spec by spec

Written 2026-12-14 for Gate 9 (master prompt §1A Rule 2; §12 completion bullet 10). One row per
Phase 12 spec, 0169 to 0206, with the fix records kept inside a spec (0180b, 0181c, 0184b, 0184c)
and 0181b. **From spec 0209 on (AGENTS ARCH-007), every spec numbered 0169 or later adds its row
here** in the same change; `scripts/check-rules-fidelity.py` (CI) fails a spec with no row, a row
naming neither a CR rule nor "Presentation only", and a cited rule number not in the dated rules
(`CR_RULE_NUMBERS.txt`, numbers only, generated from the copy below). Each row names the Magic
Comprehensive Rules (CR) the spec touches, or says **presentation only** when it changes how
something looks or is worded and no rule's meaning.

**Rules version.** The Comprehensive Rules of 2026-11-06, on the owner's PC in
`local/notes/phase-12/rules/` (not in git). Every rule number below was read there, not recalled.
Forge is 2.0.16 (the pin in `forge-pin.properties`); where a row says what Forge does, it was read
in the pinned source (`local/forge-2.0.16-src`, read only).

**What a row means.**
- **Rules touched**: the rule numbers the change has to stay faithful to. "Presentation only" means
  no choice, timing, legality, zone or hidden-information outcome changes.
- **Verdict**: *Faithful* (the change keeps the rule), *Fixed toward the rules* (the change removed
  a departure from the rules), *Convenience reversal* (see the four careful rows), or
  *Test only* (never reaches a real game).
- Anything that departs from the rules is copied into `RULES_DISCREPANCIES.md` with its evidence.

## The four careful rows: 0180, 0183, 0177, 0186

The question for each: when the player takes something back, is that a reversal the rules allow?

**The rules' only reversal is CR 734 ("Handling Illegal Actions").** CR 734.1 reverses an action
that is illegal or that "can't legally" be completed: the payments are cancelled, a spell goes back
to the zone it came from, nothing triggers, and each player *may* also reverse the legal mana
abilities they activated for it, unless that mana was spent on a mana ability not reversed. Actions
that moved cards to or from a library, shuffled one or revealed a library card can't be reversed.
CR 601.2 and 601.2e send an illegal cast there. **The CR has no reversal a player chooses for a
legal action.** Mana abilities resolve at once and do not use the stack (605.3a, 605.3b, 405.6c).

| Spec | What the player takes back | Rules | Is it a legal reversal? |
|---|---|---|---|
| **0180** Cancel at "Choose one" | A spell of their own, cast from priority, at its first mode pick: back to the hand, nothing spent | 601.2a (the card moves to the stack first), 601.2b (then the mode is announced), 700.2a, 734.1, 734.2; the excluded cases: 603.3c and 700.2b (modal triggers), 700.2e (an opponent picks the mode), 700.2g (copies) | **Not a reversal the CR provides.** A legal cast has no "change my mind" step in the CR. It is a **convenience reversal**: it uses exactly 734.1's outcome (the card back where it was, nothing paid, nothing triggered, 734.2 priority kept) at a moment when nothing has been paid and no information has been given. Forge's own client offers the same Cancel at this step (its own exit, `Game.clearTopLibsCast`), so the engine allows it; the worker only lets the player reach it. Excluded exactly where the rules make the choice mandatory (a modal trigger, 603.3c) or someone else's (700.2e). One ordering note: Forge asks the mode before it moves the card (CR does 601.2a first); recorded as RD-002. |
| **0183** Take back one land tapped for mana | One permanent whose tapping only made mana, while the same payment is still being made | 601.2g, 601.2h, 605.1a, 605.3a, 605.3b, 405.6c, 734.1 | **Not a reversal the CR provides**: 734.1 lets a player reverse a mana ability only when the whole play is reversed. It is a **convenience reversal that stays inside 734.1's limits**: never when the mana ability did more than make mana or set off a trigger (Forge itself marks those not undoable: `TriggerHandler.adjustUndoStack`, `ManaEffect`), never when the mana was spent elsewhere or paid for another mana ability, never a sacrificed source, never a payment that moved a library card (605.1a: such an ability is not a mana ability at all). The result is a state the player could reach legally by cancelling the cast and casting again. Forge's own client has the same undo of a mana ability (`SpellAbility.undo`, its "undo last action"); `ManaPayment.whyNotBack` reads only Forge's facts. |
| **0177** Ordering, damage by clicking, private combat | A gem in a ponder / scry order, a damage gem, an attacker or blocker before the declaration is sent | 701.22a, 701.25a, 401.4 (ordering); 603.3b (trigger order); 510.1a-e, 702.19b, 702.2c (damage and trample); 601.2d (divided damage); 508.1, 509.1 (declarations) | **Faithful; nothing is reversed.** Every take-back happens before the choice is made: an order, a damage assignment (checked as a whole when Done is pressed, 510.1e) and a declaration (one turn-based action, 508.1 / 509.1) only exist once sent. Forge still checks each answer (510.1e, `CombatChoices`), and a refusal sends the player back as 734 does. Keeping unsent attackers and blockers private matches the rules: nothing is attacking or blocking until 508.1k / 509.1g. |
| **0186** Card states as sigils, the block clasp | Nothing | 701.15a-b (goad), 701.35a (detain), 701.43a (exert), 502.3 (doesn't untap), 701.37a (monstrous), 702.112a (renowned), 701.60a (suspected), 702.171a (saddled), 717.2a-b (Class level), 108.3 and 110.2 (owner and controller: borrowed), 508.1c-d and 509.1b-c (can't / must, Lure), 702.84a, 702.109a, 702.152a, 702.185a (leaves at end of turn), 708.2, 702.168a, 701.58a (a face-down card's ward is a public characteristic), 509.1g-h (the clasp) | **Faithful; no reversal and no rules decision.** Every state is read from Forge's own state (`States`), never from card words, so a card that gained or lost one shows it. A face-down card sends only public states (708.2, 708.5). The goaded refusal's words name a refusal Forge made (508.1d). Known limit kept in the spec: a chosen colour Forge keeps on a card after an activated ability's choice can linger on the sigil (a presentation of Forge's stored value, no game effect). |

## Every spec

| Spec | What it changed (one line) | Rules touched | Verdict |
|---|---|---|---|
| 0169 | Seven plain bugs: turn header clipped, countered spell's log line, cast row cost on ~215 spells, report over the result, Equip's second question, the mode hint, integrity tool | 601.2f (the total cost shown is the real one); 700.2a (the mode hint no longer says Pass where a mode must be chosen) | Faithful; B3 and B6 fixed words that misstated a cost and a mandatory choice |
| 0170 | One layer list, arrows over every card, chat on top, one key one owner | Presentation only | Faithful |
| 0171 | One window family, one button set, one colour one meaning | Presentation only | Faithful |
| 0172 | Report column, short target windows, one copies window, one word list | 115.4 ("any target" includes battles, now said so); 603.2 and 603.3b (copies of a trigger each still asked) | Faithful; a card's own rules text never changed (UI-011) |
| 0173 | Every window points at its card; the waiting line names what is chosen | 402.3 (a card in a hand is never named to the other player) | Faithful |
| 0174 | Casting card and stack: five plain bugs | 117.3 / 117.4 (the countdown is a view of priority; the game still waits for the answer) | Faithful; the other player sees nothing until the spell is cast (stricter than 601.2a, never looser) |
| 0175 | Gold gem, "1 of 2", Done, one "no", Cancel only where legal | 603.3d (a mandatory trigger's target must be chosen: no Cancel, no decline); 603.5; 601.2c | **Fixed toward the rules**: before, Flametongue Kavu's mandatory trigger had a Cancel that took it off the stack |
| 0176 | Wrong click says why, Enter / Esc, take back a target, a "may" asked once, truthful Cancel words, Done at the count | 601.2c, 115.7d ("Stop choosing" keeps the old targets), 603.3d and 603.5 (Decision 53: target on the stack, the "may" at resolution); 702.11b, 702.18a, 702.16b (the wrong-click reasons) | **Fixed toward the rules**: a "you may" trigger with a target could be declined at the target step as well; now only at resolution. A target taken back before the announcement ends is not a reversal. The cast Cancel's words describe the convenience reversal noted for 0180 |
| 0177 | Ordering by clicking, damage gems, private combat, the note, "Two targets chosen" | See the careful rows | Faithful |
| 0178 | Sigils on cards: rims by group, order, "+N", haste on the turn it matters | 702.10 (haste) with 508.1a and 302.6 (summoning sickness: why haste matters only that turn); 613 (given abilities shown as the game applies them) | Faithful; shows only what the card has now |
| 0179 | One card, one journey; no fades; their back turns over in place | 708.5 and 402.3 (their card's face is not on the page while it is a back) | Faithful (presentation; hidden information kept) |
| 0180 | Cancel at a spell's first "Choose one" | See the careful rows | Convenience reversal (owner-approved, Decisions 54-55); Forge's own client allows it |
| 0180b | An opponent's mode question no longer names a card in a hand | 700.2e, 402.3, 400.2 | Faithful; fixed a hidden-information leak. Under the CR the card would already be on the stack (601.2a); naming less is safe (RD-002) |
| 0181 | Readable pile: strips, theirs coloured, "+N", the plaque | 405.1-405.2 (the stack's order; every item counted); 117.3 (whose move) | Faithful |
| 0181b | Plaque at reading size, every stack number seen, "Resolving. Nobody can respond." | 117.4 | Faithful (presentation) |
| 0181c | The dotted source thread (removed again by 0189) | Presentation only | Faithful |
| 0182 | "+" on given abilities, source lit, size with damage in orange, counter words, battle defense, keyword counter once | 613.1 and 613.4 (the size the game computes); 120.6 (damage stays until cleanup: "7/5"); 122.1 and 122.1b (counters, keyword counters); 310.4 and 310.6 (defense) | Faithful; a source is never guessed |
| 0183 | Take back one land tapped for mana; every mode a button; Cancel's whole sentence | See the careful rows; 700.2a (a single legal mode is still asked: spec 0104) | Convenience reversal inside 734.1's limits (owner-approved, Decision 54) |
| 0184 | The same card leaves the stack; abilities paid like spells | 608.2n (a resolved instant or sorcery goes to the graveyard), 701.6a (countered), 608.3 (a permanent spell enters); 602.2 (an ability's cost) | Faithful (presentation) |
| 0184b | A test's click raced the journey (test fix) | Presentation only | Faithful; no product change |
| 0184c | A jump check reads steps per frame time (test fix) | Presentation only | Faithful; no product change |
| 0185 | Player sigils: can't be targeted, can't lose, life can't change; the tray key | 702.11c, 702.18a, 702.16b (a player who can't be targeted); 104.3 and 104.3e with Platinum Angel's text (can't lose); 119.7-119.8 (life can't change); 726.1, 727.1 (monarch, initiative) | Faithful; a card is named only when Forge links it and it is public |
| 0186 | States as sigils; the block clasp | See the careful rows | Faithful |
| 0187 | The close-up: P/T table, printed and given abilities, counters, attachments, owner | 613.1-613.4 (the layers the total comes from); 120.6; 122.1; 108.3 | Faithful; parts with no named source say "Other effects", so the total always adds up |
| 0188 | The blue tether and the 28 px block gap | 509.1g-h | Faithful (presentation) |
| 0189 | Their ring, no whose-only line, "Wait for your turn to act", the life shield's glow, no thread | 117.1, 117.3 (whose move it is) | Faithful (presentation) |
| 0190 | A pointer above the target, no beam | 115.1, 601.2c; 402.3 and 708.5 (never before their targets are sent, never while their cast is hidden) | Faithful |
| 0191 | Report column 440 px, reading-size words, no × | Presentation only | Faithful |
| 0192 | Theirs dark red, "lose" dark violet | Presentation only | Faithful |
| 0193 | Sigil tiles; hexproof and ward pictures | Presentation only (702.11, 702.21 named for the pictures) | Faithful |
| 0194 | An idle game screen draws nothing | Presentation only | Faithful |
| 0195 | Test games may start with chosen cards on the battlefield | 103 (the start of a game) is not followed, on purpose | **Test only**: behind spec 0098's locks (`--lab-deal`, `PROXIC_TEST_DEALS`); a real game cannot use it |
| 0196 | A chosen card name on the chosen sigil and in the close-up | 708.2, 708.5 (a face-down card's choice stays secret) | Faithful |
| 0197 | Case solved, exhaust / power-up used, harnessed, a battle's protector | 720.3a-b (solved), 702.177a (exhaust: activate only once), 207.2c (power-up is an ability word), 701.64a (harness), 310.9 (protector); 400.7 (a card that leaves and returns starts fresh) | Faithful |
| 0198 | The component catalog `/dev/catalog` | Presentation only (a dev page, not a game) | Test only |
| 0199 | Specialize asks its colour instead of ending the game | Not in the CR: Specialize is an Alchemy (digital-only) mechanic, so Forge's script is the reference; 118 (costs) | Faithful to the card; fixed a game-ending gap |
| 0200 | Face-down cards stay hidden when they come back | 406.3 (face-down exile), 400.2, 402.3 | **Fixed toward the rules**: a hidden-information leak (HID-001) |
| 0201 | Pain's Reward's starting bid can't be passed | 608.2d (a choice made while resolving); the card's own text ("You start the bidding") | **Fixed toward the rules**: the caster must open the bid; topping it stays optional |
| 0202 | The plaque says who is choosing | 117.1 (no one has priority while a spell resolves and asks) | **Fixed toward the rules** (words): "may respond" was untrue mid-resolution |
| 0203 | Taxes name their source; "unless" payments say what they are for | 508.1g-j, 509.1d-f (taxes); 118.12a ("unless") | Faithful (words); while checking, a Forge departure in how taxes are paid was found: RD-001 |
| 0204 | The extra-cost dial; clash says it is a clash | 118.8a-b, 601.2b, 601.2f (an optional additional cost paid any number of times); 701.30a (a clash reveals) | **Fixed toward the rules** (words): the dial looked like an X (107.3), and the clash said "only you can see these" for revealed cards |
| 0205 | Wording fixes; a locked Room named; dash / blitz hourglass | 709.5 (a Room with both doors locked has no name for the rules: the card face is still public, 400.2); 401.4 and 701.20 (the put-back report); 702.109a, 702.152a | Faithful; naming the locked Room by its printed card is presentation, not a rules name (noted in the register, no discrepancy) |
| 0206 | Must target a Flagbearer; "a source of your choice" without headings | 601.2c with the Flagbearer cards' text; 609.7a and 120.7 (choosing a source) | **Fixed toward the rules** (offer): the targets offered are Forge's own filtered list, and Forge still decides (`SpellAbility.setupTargets`) |
| 0207 | Trigger text without the engine's bracketed note; the other player's report when a card specializes, flips or is turned face up | 603.2 (the trigger's own text is unchanged); 710.1 (flip cards); 708.8 (turned face up); 400.2 (no hidden card named in a cause line). Specialize is Alchemy, outside the CR: the card script is the reference | Faithful; presentation of what the engine already did |
| 0208 | The 17 costs that ended the game now ask their question; an unsupported cost on a player's own spell or ability is taken back with a note | 601.2h and 118.3 (paying a cost; a cost that can't be paid isn't paid); 702.24a (cumulative upkeep, Jotun Grunt); 702.138a (escape, Nethergoyf); 734.1 (the take-back ends as a reversed illegal action would) | **Fixed toward the rules** (the costs); the safety net is a convenience reversal like RD-003 |
| 0209 | AGENTS UI-013, UI-014 and ARCH-007 with their gates (`check-sigils`, `check-stack-fades`, `check-rules-fidelity`) | Presentation only (rules and checks for the code and the registers; no game change) | Faithful |
| 0210 | No numbered gem on a card tapped to pay mana (spec 0183's call kept while the answer travels and after the payment) | Presentation only | Faithful |
| 0211 | One tap mark, top-left, never over another mark (the tapped sigil moved from the middle; no TAP pay sign on table cards) | Presentation only | Faithful |
| 0212 | The stack's plaque beside the stack's foot, the target pointer inside its table card, the game screen grown by height / 1080 | Presentation only | Faithful |
| 0213 | Six more things shown: must block, perpetual, a changed text in the close-up, speed, extra land plays and no maximum hand size, a skipped step | 509.1c (a must-block requirement); 612.1 and 612.2 (a text-changing effect changes only words used as such: only words the card's text says are shown); 702.179 a-f (speed, max speed 4); 305.2 (extra land plays); 402.2 (no maximum hand size); 614.10 (skipping a step is a replacement). Perpetual is Alchemy, outside the CR: shown as Forge records it | **Faithful** (presentation only: each mark is read from Forge's own state -- `Card#getMustBlockCards`, `Card#getPerpetual`, the changed-text word maps, `Player#getSpeed`, `getMaxLandPlays`, `isUnlimitedHandSize`, the BeginPhase replacement chosen -- and no choice, timing, legality, zone or hidden-information outcome changes; perpetual and changed are sent only for a card the viewer may identify) |
| 0214 | A card that reaches outside the game and finds nothing says so (Burning Wish, Research, Mountain Mover, Wizened Arbiter); a companion in a deck with no sideboard is told it can't be one | 400.11, 400.11a, 100.4 (outside the game; the sideboard); 702.139a, 103.2b (a companion is revealed from outside the game before the game begins) | Faithful: the engine resolves each card as the rules say with no cards outside the game; the report is presentation |
| 0215 | The optional sideboard: up to 15 cards kept only when something uses it, four copies across deck and sideboard, a companion chosen before the opening hands and paid for beside its plate, a wish choosing only what it can take, the Sideboard tile on your own plate | 100.4, 100.4a (a sideboard in constructed play; up to fifteen cards); 400.11, 400.11a (outside the game: the sideboard); 702.139a, 702.139c (a companion is revealed from outside the game before the game begins; once per game, {3} as a sorcery puts it into its owner's hand); 406 (Burning Wish exiles itself) | **Faithful**: Forge deals the sideboard to its outside-the-game zone (`Match#prepareAllZones`), asks the companion as its own screen does (`Player#assignCompanion`), keeps the {3} special action and resolves every wish as the card says; Arena only builds the sideboard into the deck (`ForgeRuntime.buildDeckObject`), shows each player only their own sideboard and the companions both may see (`ViewerSnapshot`, `HiddenIds`), and tells the other player which companion was chosen. Deck construction (15, four in all, kept only when used) is Open Format policy (FMT-002 as amended), not a game rule |
| 0216 | Four small looks: no casting or stack card goes see-through (a gone spell glides to its owner's graveyard or exile tile, where the board says its card is), the nearly empty library light violet, the combat button orange and blue, the seen eye on the mark tile | Presentation only | Faithful |
| 0217 | Forge patch 0003: a declined attack or block tax gives back what was paid when the declaration restarts or the blocker leaves (RD-001) | 508.1g-j (attack costs locked in and paid together), 509.1d-f (block costs), 734.1 (an illegal declaration reversed with its payments) | **Fixed toward the rules**: RD-001 fixed; the per-creature asking stays (the result is the rules') |
| 0218 | Unfinity's stickers: a sticker deck gets 10 of the 48 sheets from Arena at random and the game deals 3; the sticker window with the three sheets as on paper, where a name word goes, which card keeps the stickers; a stickered card's name sticker, sigil and close-up; the other player's report | 123.2a (at least ten sheets brought, three of them at random for the game), 123.2c (sheets are public), 123.3b, 123.3c (a sticker only on a permanent you own; a used sticker not again), 123.5c (which card of a merged permanent keeps its stickers), 123.6a, 123.6b (a name word fills the blank, or goes where its player chooses), 123.7 (an ability sticker's ability) | **Faithful**: the deal, every sticker's use and every question are the engine's; Arena only picks which ten sheets come (the paper player's choice, which the owner gave to Arena: Decision 92 Q7 A) |
| 0219 | The Lab's test dice: a test deal may fix the Contraption and Attraction decks' tops and the game's next die results (test tooling only, never in a real game) | 706.1, 706.2 (rolling a die; the natural result); 701.51 (open an Attraction); 701.52, 701.52a (roll to visit your Attractions); 702.159a, 702.159b (visit; claim the prize) | Faithful: the engine rolls and resolves as before; only a Lab or test game's die faces and deck order are chosen, and each fixed roll is checked against the engine's own roll event |
| 0220 | The last card and plate findings (Decision 95 S1-S4): a protection or hexproof sigil holds what it names (a colour's symbol, a claw for creatures, a gear for artifacts, a star for everything); several regeneration shields one sigil with the count; dungeons completed a map sigil on the plate; a card with no picture shows its name, type and rules text | 702.11d (hexproof from a quality), 702.16a, 702.16j (protection from a quality; from everything), 701.19a (each regeneration a shield of its own), 309.7 (completing a dungeon) | Faithful: presentation of what the engine already says (its keyword titles, shield count, completed dungeons and the card's own text); a face-down card's words are sent to nobody |
| 0222 | Seven behind-the-scenes fixes: Tab held in windows, a gone attacker's pointed state cleared, marks ended in their time, the old question bar retired (its questions in the standard windows), floating mana opens the status list, window helpers written once, the dev board's caption hidden | Presentation only | Faithful: the same questions, answers and options reach the engine; only where they are drawn changes |

## Summary

- **No Phase 12 spec makes a game choice, a timing or a legality decision of its own.** Every rules
  decision stays with Forge (ARCH-002); the worker passes Forge's own filters, refusals and undo.
- **Two specs are convenience reversals, not reversals the CR provides:** 0180 (Cancel at the mode
  step) and 0183 (take back one land). Both give an outcome a player could reach legally (cancel and
  cast again), both stay inside CR 734.1's limits, both use Forge's own undo, and both were approved
  by the owner (Decisions 54-55). The cast Cancel itself (Phase 9, spec 0176's words) is the same
  kind. They are listed in `RULES_DISCREPANCIES.md` as RD-003 so the owner can accept them as a
  rules deviation by name.
- **Seven specs moved behaviour toward the rules:** 0175, 0176, 0200, 0201, 0202, 0204, 0206.
- **Found while checking, not caused by Phase 12:** RD-001 (Forge pays attack and block taxes one
  creature at a time, without a refund when it has to start again) and RD-002 (Forge asks a spell's
  modes before moving it to the stack).
