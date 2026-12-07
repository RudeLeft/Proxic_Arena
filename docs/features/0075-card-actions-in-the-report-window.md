# 0075 — The remaining card-action words move into the report window

**Status:** Approved 2026-11-12 (owner, by prompt, on the audit canvas "pills-audit-1112", https://claude.ai/artifact/NW5kjRvFMfFneRfrJPzuvL)
**Released:** in 1.60.0 (CHANGELOG 1.60.0; AGENTS.md "Current work"; noted 2026-11-18, a documentation check)
**Owner decisions:** bounce **gets a window for the one it happened to**; cycling **a window only when the other player cycles**; the other player's choices and coin flips **get windows, the grey lines go** (dice keep their tumbling-die window); state words (TAPPED, ATTACKING, BLOCKING, TARGET) **stay**; counters and the Ring-bearer become **pictures** in a separate spec with its own canvas (owner: "Phase 11 is going to involve statuses that get added to cards, so we can address this further then"; card statuses are Phase 12 since the owner's renumbering of 2026-11-19).

Follows the owner's standing rule of spec 0074 Amendment 1: card actions are explained only in the report window (the acting player's medallion, "WHO · CARD", one plain sentence, the cards as pictures with where each went), standardized, never as word pills on the table or notices at the top; a window opens only for what the other player does or what happens to you.

## Why (researched, the audit)

- **"Cycled" pill** (at ed85a2600: `fromSnapshot.ts` `graves`, `Board.tsx` `tagGrave` and `motion.ts` `graveTagFrames`, all since removed; word from `Moves.graveReason`) and the **"GAME · Cycled: …" notice** (at ed85a2600: `GameHost.tellGraveyards`, `Moves.toldByOwner`, since removed; after 0074 the only one it still sends).
- **"Back to your hand", "On top of / On the bottom of / Shuffled into … library" pills** after a bounce from the table or the stack (`Board.tsx` at ed85a2600: returnTag, since removed; drawn by `markReturn`). `ActionReports`' RETURN kind (0074) covers only cards leaving a graveyard or exile.
- **Forge's `notifyOfValue` notices** (`MatchController.notifyOfValue`): "Voice of All: Bob chose white", coin flips, "You rolled 4" (the die already tumbles in its own window).
- **Leftover "Looking at …" / "There are no cards in Bob's hand."** (`tellRevealed`); the page hides some by matching names (`GameScreen.tsx` `useGameMessages`), the empty-hand case gets through. *(2026-12-06, a documentation check: `useGameMessages` is gone; spec 0124 (fa67b62f, 1.77.0) removed the game screen's grey "GAME" notices with it.)*

## Built

1. **Bounce:** "BOB · UNSUMMON — Bob returned your Grizzly Bears to your hand." (or "… put your Serra Angel on top of your library", "… shuffled … into your library") in the report window, for the player whose card it was when the other player did it. The return pills go. The card's flight is unchanged. *(2026-12-06, a documentation check: since spec 0109 item 7 (9a19fc89, 1.75.0) there is no bounce window when the spell's arrow pointed at the card, it landed in sight (a hand, a graveyard, the battlefield, exile face up) and nothing was hidden, so Bob's Unsummon on your Grizzly Bears opens none; a bounce into a library, or one with no arrow, keeps it; `ActionReports.java` `quiet`, `mayBeQuiet`, `landsInSight`.)*
2. **Cycling:** when the other player cycles, "BOB · FORGOTTEN CAVE — Bob cycled Forgotten Cave and drew a card." Your own cycling opens nothing. The "Cycled" pill and the top notice go.
3. **Choices and coin flips:** the other player's choices ("BOB · VOICE OF ALL — Bob chose white.", with the colour as a picture) and coin flips ("Bob flipped a coin and lost.", with a coin picture) open the report window; the grey notices go. Dice keep their tumbling-die window and the grey line repeating it goes.
4. **Leftover "Looking at …" lines:** the worker stops sending them whenever a reveal or report already says it (no page text-matching); "There are no cards in Bob's hand." becomes the report window's sentence for that look.
5. Nothing else changes: state marks stay (TAPPED, ATTACKING, BLOCKING, TARGET, ×N, zZz, "Still to pay", "N attacking"); game, rules and connection notices stay.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0075-A | Unsummon on your creature: your window, no pill; Bob's window none; your Unsummon on his: his window only | worker test; page test; clip |
| F-0075-B | Bob cycles: your window; you cycle: none; no "Cycled" pill or notice anywhere | worker test; Lab; clip |
| F-0075-C | Bob's colour choice and a coin flip: window with a picture, no grey notice; a die roll: its window only | worker test; Lab; clip |
| F-0075-D | No "Looking at …" line reaches the page when a reveal/report covers it; the empty-hand look is a window | worker test; Lab |
| F-0075-E | Hidden information: no new window names a card or id the reader may not see | Lab hidden checks |

## Amendments

### Amendment 1 (spec 0092, owner 2026-11-16): no window for a mana colour

A value Forge announces from a mana ability or a mana spell (the colour a
gain land, a guildgate, Birds of Paradise or a Signet made: "Bob picked
{B}.") is never a report window or a grey line for anyone
(`MatchController.notifyOfValue` returns at once for
`SpellAbility#isManaAbility` or `ApiType.Mana`); Forge's own client only
logs it. Every other announced value (a colour named, a creature type, a
card named, a coin flip) keeps its window. And a CHOICE window shows its
card "-> place" only when the card really arrived there (a spell, or a
replacement as it entered, as Voice of All): an ability of a card already
on the table is no arrival. See `docs/features/0092-dot-mana-windows-zs.md`.

### As built (2026-11-12)

- **Worker (`ActionReports`, `MatchController`, `GameHost`, `Moves`).** New report kinds: **BOUNCE** (from the table or the stack back to a hand or into a library; told only to the owner of a card the *other* player sent back: "Bob returned your Grizzly Bears to your hand.", "... put your Serra Angel on top of your library.", "... shuffled ... into your library."; a face-up card is shown as it was on the table, under the report's own id), **CYCLE** ("Bob cycled Forgotten Cave and drew a card.", the cycled card shown "→ graveyard", the drawn card never named; only to the other player), **CHOICE** (Forge's `notifyOfValue` values, collected per reader while the effect resolves, or at once outside a resolution; a reader is shown only the other player's choices, but every coin flip, their own too: "Bob chose white." with `marks` [{kind "color"}], "Bob flipped a coin and lost." with [{kind "coin", won}], "Bob named ...", else Forge's own words), and **EMPTY_LOOK** ("You looked at Bob's hand. It has no cards.", for the reader Forge showed the empty zone). The kind comes from the ability (`ApiType`, `isCycling`), never from Forge's words. No grey lines any more for: a cycle (`tellGraveyards`, `Moves.told`/`toldByOwner` removed), a value (a die keeps only `rolls`), a reveal that has a window (`GameHost.revealed` says so; only a reveal with no window is still told in words), or an empty look.
- **Page.** `fromSnapshot` gives no tag for a cycled card; `Board` draws no "Back to ... hand" / "On top of / On the bottom of / Shuffled into / Into ... library" pills (the flights and the shuffle's riffle are unchanged; `returnTag`, `returnTagFrames`, `RETURN_TAG_MS` removed). `RevealTray` draws `marks` as card-sized pictures (the colour's mana symbol, "Chosen"; a gold coin with a tick "Won" or a bronze one with a cross "Lost") and "→ shuffled into library". The page's text-matching of "Looking at ..." lines (`GameScreen` notices) is gone (PROTO-006): the worker no longer sends them.
- **Deviations.** (1) **Duress on an empty hand** tells *both* players ("Bob looked at your hand. It has no cards." / "You looked at Alice's hand. It has no cards."): Forge shows the caster nothing for an empty hand, so without it the caster saw nothing happen; elsewhere the chooser is still told nothing (Amendment 13 item 7). (2) **Your own coin flip -- owner decision, 2026-11-12:** the flipper also gets the report window for their own flip ("You flipped a coin and won.", the coin picture): a flip is luck, not a choice, so "no window for your own moves" does not apply. Your own die roll already tumbles on your board too (`rolls` reaches both seats; checked in the Lab), so nothing changed for dice. (3) **A die rolled by a spell that resolved at once** (Goblin Tutor) never tumbled -- its card is in the graveyard by the board that carries the roll, and only the grey line said it; with the line gone the die now tosses in at the stack's spot, lingers and fades by itself (`RollsOverlay` `spot`, `.gs-roll-brief`; a die born "fading" had been invisible). Found filming.
- **Tests.** Worker: `ActionReportsTest` (who is told for BOUNCE, CYCLE, CHOICE values, EMPTY_LOOK); `ThrownAwayTest` (the told-lines test removed with the code). Page: `fixes0075.test.tsx`, 13; 7 of the first 11 fail with the page change removed (the rest are guards), the first die test fails without the `spot` change; `DiceWindows.test` now rerenders one overlay, as the game screen keeps it. Lab: new `scripts/check-card-actions.py` (unsummon, bounce, cycle, color, coin, die, duress), in CI's Lab list; `check-thrown-away.py` (no "Cycled" line), `check-coin-flip.py` (both players' windows with a coin, the flipper's "You flipped ..."; no grey line), `check-multiface.py` and `check-cost-kinds.py` (charge) read the reveal window instead of "Looking at ..." lines; `check-semantic-choices.py` (not in CI) reads the flip windows. *(2026-12-06, a documentation check: since Phase 11 item P11-B4 (247212b9, 1.76.0) `check-semantic-choices.py` is in CI's Lab list, `.github/workflows/ci.yml` job `mechanics-lab`.)* All 53 CI Lab scripts pass; `check-hidden-hands.py`, `check-hidden-log.py`, `check-snapshot-first.py`, `check-kinds.py` OK over their traces.
- **Clips** at 1920x1080, normal and quarter speed, in `Arrow videos/0075/`: Bob's Unsummon on your Bears (your view), Bob cycles Forgotten Cave, Bob's Voice of All chooses white, Bob's Stitch in Time flip, Bob's Goblin Tutor die (in the final Lab game it rolled while the Tutor waited on its search, so the die sits beside it on the stack; the resolved-at-once case is `fixes0075.test.tsx`), Bob's Duress on your empty hand (and the same from Bob's seat), and your own coin flip from the flipper's seat (`7-your-own-coin-flip-normal.webm`). Found filming and fixed: the die that never showed (above); "→ stack" under a spell still resolving in a choice window, then that spell drawn as a face-down back once it had gone to the graveyard (a choice's card is kept only if public then, so it is shown as it was).

### Amendment 2 (spec 0097, owner 2026-11-16): audiences and grey lines

The reports 0074 Amendment 1 sent to both players (a mill, a counter, a
return) and 0080's phasing go to everyone but the player who did it, the
0086 Amendment 4 / 0089 Amendment 1 rule; a fizzle still tells both (0079).
Two grey lines become windows: a trigger its controller could not pay for is
a fizzle window to both ("Bob's Lightning Rift did nothing: they couldn't pay
{1}."), and a game restart a window to the other player only ("Bob restarted
the game. This is game 2.", with Karn Liberated). The fallback grey lines for
an empty look, a reveal with no tray and a value with no report window are
logged instead. See `0097-popups-cleanup.md`.
