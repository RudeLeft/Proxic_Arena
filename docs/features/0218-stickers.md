# 0218 — Unfinity's stickers

**Status:** **Approved by the owner 2026-12-17 (by prompt, Canvas 39: Q1 A, Q2 A, Q3 A, Q4 C, Q5 A,
Q6 A, Q7 A; Phase 12 Decision 92).** **Built (on main), not released.** *(2026-12-17, a documentation check: released in 1.107.0.)*
**Follows:** spec 0129 (Forge 2.0.16, whose sticker refusal this undoes), Decision 2 (the sticker
windows in Phase 12 scope), Decision 88 (BG-309 and BG-270 waiting for them), spec 0215 (the model:
the whole game end to end).
**Amends:** AGENTS FMT-002 and `docs/architecture/OPEN_FORMAT.md` §4.2b (sticker sheets), rule and
gate together.

## Why

Unfinity's sticker cards (_____ Goblin, Lineprancers, Aerialephant, Pin Collection, about 90 in
all) put stickers from a player's sticker sheets on permanents: a name word, an art sticker, an
ability or a new power and toughness, some paid with tickets. Forge 2.0.16 plays them, but Arena
refused every deck holding one (spec 0129, owner 2026-11-29: "keep refusing sticker decks for
now") until the windows were drawn. Canvas 39 drew them; the owner chose.

## The rules (Decision 92, CR 123)

- **Q7 A, the sheets.** A deck with a card that uses stickers gets 10 of the set's 48 sticker
  sheets from Arena at random, no sheet twice; the game deals 3 of them at random as it starts
  (CR 123.2a). The player chooses nothing (in paper the only choice is which ten to bring; the
  owner chose Arena picking). Sheets are not cards: not in the deck, not in the 60-100, not in
  the copy count, not in the sideboard, not in the package. A deck with no sticker card gets no
  sheets. The deck check no longer refuses sticker cards.
- Everything after that is the engine's: which stickers a card may use (its kind, the ticket
  cost it allows, one not already used), tickets paid, where a name word goes, what each sticker
  does, and which card keeps the stickers when a mutated pile leaves (CR 123.5c).

## What the player sees

**Q1 A, the sticker window.** RudeLeft's _____ Goblin enters and RudeLeft says yes to its "may".
His window "Choose a sticker" shows "It goes on _____ Goblin. You have 0 tickets." and his three
sheets side by side as on paper: names, art, abilities, sizes, each with its ticket cost. The name
stickers glow (the Goblin puts only a name sticker); everything else is dimmed, and pointing at
one says why under the sheets ("_____ Goblin puts only a name sticker.", "Needs 5 tickets. You
have 3.", "Lineprancers allows a ticket cost of 2 or less."). A used sticker says "used". "Don't
put a sticker" appears only when the engine says the sticker is optional at that moment (not for
the Goblin, whose "may" was the trigger's yes: once said, a sticker goes on). The window is wider than the
standard one (three sheets side by side, every word whole: a long name word never breaks, a row
of three long words wraps a whole sticker to the next line). Pat's page reads "RudeLeft is
choosing a sticker" and shows no sheet.

**Q2 A, where the name word goes.** Aerialephant has no blank: Pat's "Hot Dog" sticker asks
"Where does "Hot Dog" go?" with each finished name as a button ("Hot Dog Aerialephant",
"Aerialephant Hot Dog"). A card with a blank (_____ Goblin) is not asked: the word fills it.

**Q3 A, which card keeps the stickers.** A mutated pile with a stickered card leaves the
battlefield: "Choose the card that keeps the stickers." in today's choosing window, one card, no
pass.

**Q4 C, sheets only in the window.** No Stickers row on the plates; tickets stay the plate's
ticket badge (spec 0086).
*(2026-12-21, a documentation check: replaced by spec 0250 item 6 (Decision 115, 1.112.0): a player
with sticker sheets has a Stickers row on their plate, and a click shows that player's sheets to
both players, used ones marked, nothing to choose there; tickets are a row too.)*

**Q5 A, a stickered card.** The name word is drawn as a little white sticker on the card's name
bar ("Squishy Goblin", the word on its sticker), and the card carries one bone Stickers sigil
(Standard 6), with the count when it has more than one. The close-up adds "Printed name: _____
Goblin", a Stickers section ("Minotaur (name) · Ancestral Hot Dog Minotaur"), and its size and
given-ability lines name the sticker as their source ("Set by a sticker (Spooky Clown Mox)",
"Flying from a sticker (Ancestral Hot Dog Minotaur)").
On the stack its abilities carry its new name.

**Q6 A, the other player's report.** Pat gets the standard report window for every sticker put on,
art stickers included: "RudeLeft · _____ Goblin" over "Put a name sticker on _____ Goblin. It's now
Squishy Goblin." with the card's picture; "Put a size sticker on Lineprancers. It's now 5/4.";
"Put an ability sticker on Pin Collection. It now has flying." RudeLeft, who put it on, gets no
window (owner 2026-11-15). A face-down permanent's sticker is "A face-down permanent" and names
nothing.

## Scope

In: the sheets (the worker's deal), the three questions, the stickered card on the board and in
the close-up, the report, the protocol, the deck check and the pool. Out: no Forge patch; no
Deck Builder work (its pool reads the sticker cards as playable from the pool revision); Deck
Builder sends no sheets; choosing which ten sheets to bring.

## How it is built (no Forge patch)

- **The deal** (worker): `ForgeRuntime.giveStickerSheets` puts 10 of the 48 sheets in the deck's
  sticker-sheet section when a card in it uses stickers (`STICKER_SHEETS`); Forge deals 3 to the
  StickerSheets zone. The TEST ONLY Lab deal (`LabDeal.stickerSheets`, behind `--lab-deal`) names
  them instead. `CardPool` and `CardResolver` no longer mark sticker cards; `DeckImporter` and
  `MatchPreflight` no longer refuse them (pool revision 5).
- **The questions** (worker `MatchController`): `chooseSticker` asks through `askIndex` with
  `arrange.stickers` (`Stickers.window`: target, its name, tickets, free, the sheets, each
  sticker's `option`, `used` or `why`), mandatory unless the card said "may";
  `chooseStickerNamePosition` asks with `arrange.stickerName` (word, target) only when the name
  has no blank, the finished names as options; `chooseCardToKeepStickers` is the choosing window.
  The reasons are worked out from Forge's own `PutStickerEffect.availableStickers` and each
  sticker's kind and tickets, never in the browser.
- **The snapshot**: `players[].stickerSheets` (public: each sheet, each sticker's kind, word or
  text, size, tickets, used); a known card's `printedName` (when a name sticker renamed it) and
  `states.stickers` (kind, word or text or size, sheet, in the order put on); `Marks` names a
  sticker as the source of a size set or pump (`from`, `sticker: true`). A face-down card carries
  none of it (HID-001).
- **The report**: `ActionReports` kind `STICKER`, booked for every reader but the one who put it
  on, its sentence from `Stickers.reportWords`; its card is shown as it is now, with no other
  card's id (a mutated pile's cards, spec 0045).
- **The server**: `AskingWords` "Choosing a sticker"; `MatchArt` finds a renamed card's picture by
  its printed name.
- **The page**: `StickerWindows.tsx` (`StickerWindow`, `StickerNameWindow`), `Bubble`'s `width`;
  `Board.tsx` `NameWords` (the name bar's sticker); `sigils.tsx` `sticker` (bone, state);
  `states.ts` (the mark and its list); `CloseUpSections.tsx` (printed name, Stickers section).
  /dev/catalog: `win-sticker` (Q1 and Q2), `sigil-sticker`, a stickered close-up.

## Proof

- Worker: `Stickers0218Test` (sheets and used state; the window's options, used and reasons; a
  stickered card's printed name, stickers and size marks; a face-down card shows none; the report
  to the other player only; the report's words; a report card carries no other card's id),
  `CardPoolTest` (`aStickerDeckIsGivenTenSheets`, `cardsThatUseStickersPlay`); the full suite.
- Server: `MatchArtSticker0218Test`, `AskingWordsTest`, `DeckRulesTest` (pool revision 5),
  `MatchPreflightTest`, `Words0114DeckTest`, `Words0114ImportTest`.
- Page: `fixes0218.test.tsx` (F-0218-P..S: the wire, the sticker window, the name window, the
  sigil, the name bar and the close-up).
- Mechanics Lab: `scripts/check-stickers.py` -- five real games: `goblin` (sheets dealt and
  shown, the name sticker with no position question, Pat's report, Alice's none), `prancers` (a
  size sticker paid with two tickets), `elephant` (the name position question), `pin` (a free
  ability sticker: only ability stickers glow, none priced in tickets), `mutate` (Gemrazer mutated over the stickered
  Goblin, then exiled: "Choose the card that keeps the stickers."). With every trace check of the
  Lab job (hidden hands, log, tops, mulligans, information, kinds, wording, deltas).
- Bite checks (TEST-004): worker -- used never counted, the ticket reason dropped, the printed
  name dropped, the sticker not named as a source, the size report without its size, the Marks
  sticker flag, the report sent to its owner too: each failed `Stickers0218Test`; the merged
  pile's ids in the report failed `check-hidden-tops`. Page -- a dimmed sticker clickable, "Don't
  put a sticker" always offered, an answer by slot not option, the name word not drawn, the
  sigil's count dropped, a printed name on an unknown card, the close-up section dropped: each
  failed `fixes0218.test.tsx`. Real game -- the first build's narrow window cut every name word
  ("S..."): the whole-words check failed it at 3840x2160.
- Real game: `frontend/e2e/match-stickers.spec.ts` (TEST-012): _____ Goblin cast and its yes
  really clicked, the sticker window checked and shot at 1920x1080 and 3840x2160 (every word
  whole, all of it on screen), a name sticker really clicked, Pat's report, the name bar's
  sticker on both pages. Shots: `local/notes/phase-12/shots/0218/`.
- Gate 9: BG-309 (MECH:PutSticker) machine PASS from the Lab `stickers` scenario and seen live;
  BG-270 (KW-UNSET) no longer waits for stickers (Decision 92).
