# Open Format, and Commander for 2 to 4 players

Every rule in sections 1 and 4 is the owner's choice: ask before changing one. In force as AGENTS FMT-001 to FMT-005. In
code: `OpenFormat` (`server/src/main/kotlin/net/barnflix/proxic/deck/check/OpenFormat.kt`).

## 1. The rules

```text
players          2
deck size        60-100 cards, inclusive
copy limit       at most 4 copies of a card; basic lands unlimited
card pool        any real Magic card, the silver-bordered sets included
sideboard        optional, up to 15, kept only when something uses it
side decks       Contraptions: at least 15; Attractions: at least 10; one copy of each card
stickers         a sticker deck gets 10 sticker sheets from Arena at random
```

Open Format has no command zone, no teams and no shared life.

## 2. Commander, and what is planned

A room plays Open Format, or Commander for 2, 3 or 4 players (`docs/features/0310-commander-two-players.md`,
`docs/features/0312-commander-four-players.md`), as its host chooses;
Commander changes nothing above. Two-Headed Giant is on the ROADMAP, not built and not offered. How far either may go is AGENTS FMT-005. Forge can't play Two-Headed Giant without a patch upstream.

**Commander's deck rules** (CR 903.5; checked by `deck/check/CommanderFormat.kt` wherever Open Format's are): a deck with a
commander, or a working deck built for Commander, has exactly 100 cards with its 1 or 2 commanders; 1 copy of a card, but
for basic lands and cards that say otherwise; every card legal in Commander and inside the commanders' colors, by Arena's
card list; and no sideboard, except for 1 companion whose condition every card meets, the commanders too (the engine looks at
the library alone); Lutri is banned as one. A card the list says nothing about is refused. What a commander's own words change
counts: a color its player chooses before the game (The Prismatic Piper) and the Rulebreaker ability.

## 3. How this maps onto Forge

A game runs as Forge's `GameType.Constructed`; nothing in Forge changes to play Open Format. Forge is started with its
non-legal cards loaded, so the silver-bordered sets are in the pool.

Deck legality is where the two differ:

```text
Forge's DeckFormat.Constructed   at least 60 cards, no maximum, sideboard 0-15, 4 copies
Open Format                      60 to 100 cards, 4 copies
```

So **Proxic checks the deck, never `DeckFormat.Constructed`:** at import, at Put in Deck Depot and at match setup. This
does not break "Forge owns the rules": building a deck is format policy, and Forge is the only authority once the game
starts.

Every violation found in a pass is reported, never just the first (what needs no Forge is checked first, and answered alone
when anything is wrong), and a deck is never quietly trimmed to fit.

Card art and the deck package are in `docs/architecture/DECK_PACKAGE_AND_ART.md`.

## 4. The rules in detail

### 4.0 A card is counted however its name is written

The four copies are counted by the card Forge finds, not by the words in the list: a card written by its front face, both faces or another
name of its own is one card, in the deck, the sideboard and the side decks.

### 4.1 Basic lands are exempt from the copy limit

A deck may hold any number of basic lands, as in Magic and Forge: Plains, Island, Swamp, Mountain, Forest, Wastes and their
snow-covered versions.

### 4.2 Contraptions and Attractions

Contraptions and Attractions (Unstable, Unfinity) go to their own small decks, sorted by card type as Forge reads the card.
They are outside the 60-100 and the copy limit. Each such deck follows Forge's Constructed rule: at least 15 Contraptions or
10 Attractions, one copy of each.

### 4.2a An optional sideboard, kept only when something uses it

- A deck may carry a sideboard after a `// Sideboard` line: up to **15 cards**, a companion one of them. `// Sideboard` and
  `// Tokens` each end the other's section; cards after `// Tokens` are the deck's tokens, not deck cards.
- **Four copies in all:** at most four of a card in the deck and sideboard together; basic lands still unlimited.
- The sideboard is **not** part of the 60-100: deck size counts the main deck only.
- **Kept only when something uses it:** a card in the main deck that reaches outside the game or puts cards there (CR
  400.11a; Burning Wish, Research // Development, Mountain Mover, Wizened Arbiter), or a companion in the sideboard (CR
  702.139). Otherwise import keeps no sideboard and no picture of its cards, and tells the sender: "Sideboard left out:
  nothing in this deck uses it." It is left out, never a reason to refuse the deck.
- **In a game** it is hidden from the other player and never swapped (a match is one game), and a wish offers only what it
  can take.
- **Who checks what:** import and Put in Deck Depot (`OpenFormat`, `DeckImporter`, `WorkingDeckCheck`) the size, copies and
  use; the Forge worker the game.

### 4.2b Sticker sheets come with a sticker deck

A deck with a card that uses Unfinity's stickers gets **10 of the set's 48 sticker sheets at random**, no sheet twice; the
game deals 3 of them at random as it starts (CR 123.2a). The player chooses nothing. Sheets are not cards: not in the
decklist or the package, not in the 60-100, not in the copy count, not in the sideboard. A deck with no sticker card gets no
sheets. The Forge worker gives the ten (`ForgeRuntime.giveStickerSheets`) and the engine deals and plays them.

### 4.3 "Any number" cards are not exempt: never use Forge's `canHaveAnyNumberOf()`

The helper looks right and is a trap. `DeckFormat.canHaveAnyNumberOf(card)` says yes for basic lands, and also for every
card that reads "A deck can have any number of cards named CARDNAME": Relentless Rats, Shadowborn Apostle, Persistent
Petitioners, Dragon's Approach and the like. Those are **not** exempt here: four of any card, unlimited basic lands, no
exceptions. A deck with five Relentless Rats is invalid, and the import says so plainly.

`OpenFormat.isBasicLand` checks the card's name against the basic land names instead (FMT-004), so the copy limit can be
checked before Forge is asked.

### 4.4 Deck size

60 to 100 cards, inclusive. The floor agrees with Forge's Constructed; the ceiling is Proxic's alone, and both ends are
enforced by Proxic (section 3).

## 5. Actions from every zone

Any card may be in a deck, so a playable action can come from any zone. **An adapter must list every zone Forge can offer an
action from, not the zones a designer expects:** the hand and battlefield, but also the graveyard (flashback, escape), exile
(foretell, adventure), the library (Panglacial Wurm, in the Mechanics Lab corpus) and the command zone. A zone nobody looks
in gives no error: the game simply never offers the card (FMT-003).
