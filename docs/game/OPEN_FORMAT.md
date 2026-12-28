# Open Format — the only supported play mode

**Status:** Owner decision, 2026-10-15
**Supersedes:** Commander and Two-Headed Giant as supported modes
**Applies to:** Phases 1–7, and Phase 0A/0B validation scope

---

## 1. The decision

Proxic Arena supports **one play mode**: Open Format.

```text
deck size        60-100 cards (inclusive; 60-65 until 2026-11-01)
copy limit       no more than 4 copies of a specific card
                 EXCEPT basic lands, which are unlimited
card pool        unrestricted -- any real Magic card is allowed
sideboard        optional, up to 15, kept only when something uses it
                 (2026-12-16, spec 0215; was "not allowed")
players          2
```

No Commander. No Two-Headed Giant. No other preset. (Both are on the
ROADMAP as planned, owner 2026-10-17, and not built; FMT-005.)

**Amendment, 2026-11-01 (owner, spec 0051).** Decks are 60 to 100
cards. Up to 4 copies of a card at any size, basic lands unlimited, no
sideboard; the Contraption and Attraction decks are unchanged. Where
this document says 65 below, read 100.

**Amendment, 2026-10-23 (owner, Phase 8 Amendment 3).** The pool
includes the silver-bordered sets: Forge is started with its non-legal
cards loaded. Contraptions and Attractions (Unstable, Unfinity) are
sorted by card type into their own small decks, outside the 60-100 and
the copy limit; each follows Forge's Constructed rule -- at least 15
Contraptions or 10 Attractions, one copy of each.
*(2026-12-06, a documentation check:)* one exception since spec 0129
(owner 2026-11-29): a card that uses Unfinity's stickers was refused at
import and at the deck check until the sticker windows were built. Spec
0218 (Decision 92, 2026-12-17) built them and ended the exception: see
§4.2b.

Everything in the phase documents that assumes a choice of formats, a
preset catalog, a command zone, teams, or shared life is out of scope
and has been stripped.

---

## 2. What this removes

| Removed | Was | Now |
| --- | --- | --- |
| Commander | a supported preset (Phase 5), a Phase 0A blocking test (P0A-I), a Phase 0B deferred item (0B.7) | **not built**; planned on the ROADMAP (owner 2026-10-17) |
| Two-Headed Giant | capability-gated, already classified `UNSUPPORTED` | **not built**; planned on the ROADMAP (owner 2026-10-17) |
| Match preset catalog | multiple presets, player counts 2–4 | one mode, 2 players |
| Team assignment | 2HG only | **out of scope** |

Two whole areas of risk disappear with this. Commander was the only
remaining Phase 0A test with **no prior evidence at all** — the old
project never configured it — and it had already surfaced a real gap
(see §5). 2HG was the one capability Forge could not support without
patching upstream.

---

## 3. How this maps onto Forge

Proxic continues to use `GameType.Constructed`, which is already what
every passing Phase 0A test ran against. No Forge-side change is
needed to *play* Open Format.

Deck legality is where Proxic and Forge differ:

```text
[SOURCE] DeckFormat.Constructed = Range.of(60, Integer.MAX_VALUE)
                                  sideboard 0-15, 4 copies max

         Open Format             = 60-100, 4 copies max
```

Forge's Constructed has a **minimum of 60 and no maximum**; Open Format
has a **maximum of 100** (65 until 2026-11-01). These are not the same rule, so Proxic cannot
simply delegate deck validation to `DeckFormat.Constructed`.

**Deck legality is a Proxic concern, enforced at import (Phase 2), at
Put in Deck Depot (spec 0272) and at match setup (Phase 5).** This does
not violate the "Forge owns the rules" boundary: deck *construction*
legality is a format policy, while Forge remains sole authority for
everything that happens once the game starts. Phase 2 already treats
structural validation as Proxic's job.

---

## 4. Rules as confirmed by the owner

Card art and the deck package are covered separately in
`DECK_PACKAGE_AND_ART.md`.

### 4.1 Basic lands are EXEMPT from the 4-copy limit — CONFIRMED

```text
[USER] 2026-10-15: "the 4 card limit for a specific card would not
       include basic land"
```

Matches Magic and Forge. A deck may contain any number of basic lands.

### 4.2 Sideboards are NOT allowed — CONFIRMED (SUPERSEDED 2026-12-16 by §4.2a)

```text
[USER] 2026-10-15: "Sideboards are not allowed"
```

A deck is its 65-card maximum main deck and nothing else. Forge's
`DeckFormat.Constructed` permits a 0–15 sideboard; Open Format does
not, which is another reason deck legality cannot be delegated (§3).

Import (Phase 2) must **reject** a package carrying a sideboard
section rather than silently dropping it — quietly discarding part of
what a player built is the kind of divergence this project keeps
finding.

*Superseded by spec 0215 (§4.2a):* the parser now reads `// Sideboard`
as its own section. Before 0215, as built: the decklist had no sideboard
section to reject. A
`// Sideboard` line is a comment like any other, so every card line
counts as main deck and the whole deck must be legal (60-100 cards,
four copies). Nothing is dropped. The one section the parser knows is
`// Tokens` (spec 0022): card lines after it are the deck's tokens, not
deck cards.

### 4.2a An optional sideboard, kept only when something uses it — CONFIRMED

```text
[USER] 2026-12-16 (Phase 12 Decision 90, Canvas 37): R1-R6, S1 A, S2 B, S3 A,
       S4 B and "Leave them out"
```

Supersedes §4.2 (spec 0215, `docs/features/0215-optional-sideboard.md`).

- A deck may carry a sideboard after a `// Sideboard` line: up to **15
  cards** (R1), a companion one of them (R3). `// Sideboard` and
  `// Tokens` each end the other's section.
- **Four copies in all** (R2): at most four of a card in the deck and
  sideboard together; basic lands still unlimited.
- The sideboard is **not** part of the 60-100: deck size counts the main
  deck only, as Forge's Constructed does.
- **Kept only when something uses it** (S4 B, "Leave them out"): a card in
  the main deck that reaches outside the game or puts cards there (CR
  400.11a; Burning Wish, Research // Development, Mountain Mover, Wizened
  Arbiter), or a companion in the sideboard (CR 702.139). Otherwise import
  keeps no sideboard and no picture of its cards, and says so: "Sideboard
  left out: nothing in this deck uses it." Nothing is silently dropped --
  the send is told -- which keeps §4.2's reason.
- In a game: hidden from the other player (R4), never swapped between
  games (R5: a match is one game), a wish offers only what it can take
  (R6). Who checks what: import and Put in Deck Depot (`OpenFormat`,
  `DeckImporter`, `WorkingDeckCheck`) the size, copies and use; the
  Forge worker the game.

### 4.2b Sticker sheets come with a sticker deck — CONFIRMED

```text
[USER] 2026-12-17 (Phase 12 Decision 92, Canvas 39): Q7 A, Arena picks
```

Spec 0218 (`docs/features/0218-stickers.md`). A deck with a card that
uses Unfinity's stickers is played (no longer refused) and gets **10 of
the set's 48 sticker sheets at random**, no sheet twice; the game deals
3 of them at random as it starts (CR 123.2a). The player chooses
nothing. Sheets are not cards: not in the decklist or the package, not
in the 60-100, not in the copy count, not in the sideboard. A deck with
no sticker card gets no sheets. Who does what: the Forge worker gives the
ten (`ForgeRuntime.giveStickerSheets`) and the engine deals and plays
them.

### 4.3 Do NOT use Forge's `canHaveAnyNumberOf()` as the exemption test

A trap worth naming, because the helper looks exactly right:

```text
[SOURCE] DeckFormat.canHaveAnyNumberOf(card) returns true for
             - basic lands                                   <- wanted
             - any card keyworded
               "A deck can have any number of cards named CARDNAME."
```

That second clause covers Relentless Rats, Shadowborn Apostle,
Persistent Petitioners, Dragon's Approach and similar. The owner
exempted **basic lands only**, so calling Forge's helper would silently
permit 30 Relentless Rats — a rule nobody chose.

```text
Open Format exemption test: card.getRules().getType().isBasicLand()
```

*As built:* `OpenFormat.isBasicLand` checks the card's name against the
basic land names (Plains, Island, Swamp, Mountain, Forest, Wastes and
their snow-covered versions), so the copy limit can be checked before
Forge is asked. It exempts the same cards and, as FMT-004 requires,
never uses `canHaveAnyNumberOf()`.

Nothing of that kind appears in the Mechanics Lab corpus today, but
Open Format allows any card, so one will eventually be imported.

**CONFIRMED by the owner, 2026-10-15.** Asked directly whether
"any number" cards should be exempt from the 4-copy limit, the
answer was **no — 4 copies max, no exceptions**. This was previously
an inference from how the format was described; it is now a
decision. The rule stays explainable in one sentence: four of any
card, unlimited basic lands.

A deck containing five Relentless Rats is therefore INVALID in Open
Format, and the import must say so plainly rather than silently
trimming it.

~~**Open question (small):** should those cards be exempt after all?~~
Answered above: **no**, by the owner, 2026-10-15.

### 4.4 Deck size is 60–65 inclusive — CONFIRMED

```text
[USER] 2026-10-15: "No less than 60, no more than 65"
```

A narrow band, and **neither end matches Forge**:
`DeckFormat.Constructed` is min 60 with no maximum. The floor happens
to agree; the ceiling is Proxic's alone. Both ends are enforced by
Proxic at import and match setup (§3).

**Amended 2026-11-01 (owner decision, spec 0051):** the ceiling is now
100. The floor stays 60, and the ceiling is still Proxic's alone.

---

## 5. What P0A-I found before being cancelled

Recorded because the finding outlives the format that produced it.

Commander validation was in progress when the mode was cancelled. It
had already established:

```text
[RUN] Commander game constructs and starts (GameType.Commander)
[RUN] commanders assigned from DeckSection.Commander
[RUN] starting life 40
[RUN] both commanders begin in the command zone, 373 samples
[RUN] 16-turn game completes
[RUN] the commander is NEVER CAST
```

The last line is the finding, and it is **not Commander-specific**:

> The action enumerator walked only **hand** and **battlefield**. The
> command zone is a third source of playable actions, so the commander
> was never offered. Nothing errored — the game simply never cast it.

That is the same silent-divergence shape as the `CostSacrifice` gap
(P0A-F §5): a legal action that is invisible because the adapter never
looked where it lived. It generalises to **Phase 6 §6.56, zone-dependent
actions**, and survives the removal of Commander:

> **An adapter must enumerate every zone Forge can offer an action
> from, not the zones a designer expects.** Graveyard (flashback,
> escape), exile (foretell, adventure), and library (Panglacial Wurm,
> which is in the Mechanics Lab corpus) are all reachable in Open
> Format, because Open Format allows any card.

Open Format makes this *more* important, not less: with an unrestricted
card pool there is no subset of zones that can be assumed irrelevant.

---

## 6. Consequences for Phase 0A

| Item | Before | After |
| --- | --- | --- |
| P0A-I Commander | blocking acceptance test | **removed** |
| 0A.9 Formats | Commander + 2HG | **removed**; no format capability gate remains |
| 0B.7 Commander runtime | deferred with trigger | **removed** |
| Acceptance tests | 10 | **9**, then 10 again with P0A-K below (all passed) |

Phase 0A's remaining open work was unchanged by this: §0A.8A (protocol
lessons review), §0A.9A (Scryfall/Forge identity boundary) and §0A.10
(process model and Forge packaging). All of it has since closed with
Phase 0A (`docs/history/phases/phase-00/`).

**A new Phase 0A item replaces the Commander test**, because the gap it
found is real and Open Format widens it:

```text
P0A-K  Zone coverage: enumerate playable actions from every zone Forge
       can offer them from, and demonstrate at least one action offered
       from a zone other than hand or battlefield.
```

---

## 7. Consequences for the other phases

- **Phase 1** — no change beyond removing Commander from examples.
- **Phase 2** — deck import must enforce Open Format legality (§3),
  not Forge's Constructed range.
- **Phase 4** — no change.
- **Phase 5** — the preset catalog collapses to a single mode. Player
  count is fixed at 2. Team assignment is removed.
- **Phase 6** — remove Commander from the runtime scope; keep §6.56
  zone-dependent actions and strengthen it per §5 above.
- **Phase 7** — the battlefield no longer needs a command-zone row.
  Note that §7.10's zone-membership question is **unchanged**:
  enchantments and planeswalkers still have nowhere to go, and Open
  Format's unrestricted pool guarantees they will appear. (Since
  answered: since spec 0150 they stand at the land row's right end,
  and the rest at the middle line's right end --
  `BATTLEFIELD_LAYOUT_CONTRACT.md` §7f, `planRegionSide` in `layout.ts`.)
