# 0230 — Pictures for card halves, flipped cards and failed pictures

**Status:** **Approved** 2026-12-17 (owner, by prompt; Phase 12 Decision 100, the Arena half).
**Built (on main), released in 1.109.0.**
**Follows:** `docs/history/phases/phase-12/PHASE_12_DECISIONS.md` Decision 100; the count behind it,
`local/notes/phase-12/second-analysis/no-picture-count.md` (and its real-game log
`shots/nopic/log.json`); specs 0008 (a back face's own picture), 0053 (each printing its own
picture), 0082 (prepare), 0187 (Turn over in the close-up), 0220 (words on a card with no
picture), 0227 (cut words end in "…"); AGENTS HID-001..005, ARCH-007.
**Replaces:** spec 0220's server rule that a pictured card's `rulesText` is dropped. 0220 itself is
unchanged; its tests are updated to the new rule (F-0230-S1, S2).
**Rules:** `docs/register/RULES_FIDELITY.md` row 0230 (CR 709, 710, 716, 721, 723).
The third part of Decision 100 (Roles as tokens) belongs to Deck Builder and is not in this spec.

## Why

The count the owner asked for (Decision 98 S5) found three gaps that this spec covers:

- **A card half had no picture.** The game names a half, such as Stomp or Ice. Arena files the
  picture under the card's name: Bonecrusher Giant, or "Fire" for Fire // Ice, which is the name
  Deck Builder sends a split card's one picture under. So a half on the stack had no picture and
  no words. The casting card was an empty frame too while it was being paid for. This hits about
  161 adventures, 127 split right halves and about 71 prepare cards.
- **A flipped card had no picture.** Akki Lavarunner flipped into Tok-Tok, Volcano Born and showed
  only words.
- **A failed picture left an empty frame.** When a picture did not load, the card showed nothing.
  The server dropped the words of every card that had a picture.

## What the player sees

1. **A half wears its whole card.** Each of these wears the picture of the whole printed card it
   is part of:
   - an adventure: Stomp wears Bonecrusher Giant;
   - a split card's half: Ice or Fire wears Fire // Ice;
   - an omen;
   - a prepared spell: Seething Song wears Blazing Firesinger.

   This holds on the stack, while the card is being cast and paid for, and on both seats. When the
   deck carries a picture for the half itself, that picture still comes first.
2. **A flipped card is its own card turned upside down,** as it is in paper Magic. Tok-Tok wears
   Akki Lavarunner's picture turned 180 degrees. This holds:
   - on the table (the art window);
   - on the stack;
   - in the close-up (right-click);
   - in a report's big card ("Akki Lavarunner flipped into Tok-Tok, Volcano Born.").

   Turn over in the close-up still shows the other face as spec 0187 has it.
3. **Words only when a picture fails.** A card whose picture fails to load shows its rules text in
   the picture's place. This holds on the table, on the stack, while being cast and in a report.
   Spec 0227's "…" cut applies to these words.
   - Every card wearing the same picture changes at once.
   - The change lasts for the page's life.
   - While a picture is still loading, the page draws the picture and never the words.
   - The close-up's sharp copy failing changes nothing.

## How it is built

1. **Worker (`ViewerSnapshot`).**
   - `wholeName(card)` is the Original state's name. It is returned only for a card that is not
     face down, whose current state is a half or the flipped state, and whose name differs from
     the Original's. The half and flipped states are LeftSplit, RightSplit, Secondary (adventure,
     omen), PreparedSpell and Flipped. A transformed back face (Backside) is not a half: spec 0008
     gives it its own picture or none.
   - `halfOf(entry, card)` adds `whole`. On a flipped card that is not face down it also adds
     `flipped: true`.
   - `halfOf` is called in three places:
     - `describe`, for every zone's card the viewer may identify, and never for a face-down one;
     - a stack entry that is not hidden;
     - `copyingEntry`.
   - A spell on the stack also carries its `rulesText`, made the way spec 0220 makes a card's.

   A prepare spell's copy (spec 0082's token copy in exile) keeps the Original state, so the
   prepared spell's name comes from the copy itself. Its stack entry, which is in the
   PreparedSpell state, names its whole card.
2. **Server (`MatchArt`).**
   - `card` and `stackArt` read `whole`, then take it off the entry. A browser is never sent
     `whole`.
   - The card's own picture still comes first: by printing, then by name, then by face. When the
     card has none, the whole card's picture is used, found by `wholeIn` in this order:
     1. the exact printing (`printing:SET/NUM|<front name>`);
     2. the whole name ("Bonecrusher Giant", "Fire // Ice");
     3. its first half's name ("Fire").

     The crop follows the same name.
   - A token that names a `whole` (a prepared spell's copy) wears its creature's picture, not a
     token picture (`looksLikeACard`).
   - `wearing` keeps `rulesText` on every pictured card. This replaces spec 0220's drop.
   - `mayFetch` allows the picture as it allows any picture it put on a card.
3. **Page.**
   - `match.ts` parses `flipped` (for a known card only), and the stack's `rulesText` and
     `flipped`.
   - `fromSnapshot.ts` carries them to `BoardCard` and `StackView`.
   - `Board.tsx` `CardFace` draws the art window with `bf-flipped`. The stack's whole scan uses
     `bf-scan-flipped`, and a stack card with no picture shows its words.
   - `GameScreen.tsx` `Inspect` and `windowParts.tsx` `BigCard`/`Picture` turn the scan.
   - In `battlefield.css`, `.bf-window.bf-flipped > .bf-art` rotates around the art's own
     centring. `.bf-window.bf-flipped > .bf-crop` and `.bf-scan-flipped` use `rotate: 180deg`.
   - `CastingCard.tsx`'s face with no picture shows `RulesWords`.
   - **Failed pictures (`artFailures.ts`):** one capture-phase `error` listener on the document
     records each table picture (`/api/pictures/<sha>`, not the `?size=full` sharp copy) whose
     load failed. `usePictureFailures` re-renders the game screen.
   - `withoutFailed` sets that sha's `art`, `crop` or `backArt` to null throughout the board and
     the question being asked. It copies only what changes. Every card then follows its own rule
     for no picture: the words, or the glyph when there are none.

## Hidden information

- `whole`, `flipped` and `rulesText` are sent only for a card the viewer may identify. They are
  never sent for a face-down card, from either seat. Three guards cover this:
  - `describe`'s guard;
  - `wholeName`'s face-down check;
  - the stack's `hidden` check.
- A flipped card is public: CR 710 turns a face-up permanent, and it was on the battlefield face
  up before it flipped. It gets nothing more than any face-up permanent.
- `whole` never reaches a browser. The e2e test fails on any frame carrying a string `whole`.
- A picture the server puts on a half is the whole card's, from its owner's deck. That card is
  already known to every seat that may identify the half.
- Re-run checks: `check-hidden-tops`, `check-hidden-mulligans` and `check-hidden-information`
  (self-tests), and `check-wording` (`--self-test`, `--source`) all pass. `RulesText0220Test`
  passes within the full worker suite, and `MatchArtRulesText0220Test` passes, updated.

## Payload

Measured in the real game below on a local stack. Every match frame the server sent each page
was counted, as production sends it: a delta without the test switch's `whole` board. Each image
played the same dealt game three times with the CI deck (`PROXIC_0230_MEASURE=1`). The runs
compared here have the same frame count (153 host, 131 guest).

| Image | Host bytes | Guest bytes | `rulesText` bytes, host / guest |
|---|---|---|---|
| Before (origin/main 056b5c49) | 98,767 | 72,776 | 623 / 1,040 |
| After (this spec) | 102,408 | 76,069 | 3,010 / 2,597 |

The growth is +3.6 KB a seat for the host (3.7%) and +3.3 KB for the guest (4.5%). Of that, the
words are +2.4 KB and +1.6 KB (2.4% and 2.1%). The rest is the pictures this spec puts on the
halves and on Tok-Tok: picture addresses that were missing before.

The protocol sends a changed card whole (P11-D4, "nothing finer than one item"). So sending the
words once per card would need a new protocol field and a cache in the page. At about 2% of a
game's bytes the plain field was kept. A once-per-identity words table is the option if this ever
matters.

## Tests and evidence

| Id | What | Where |
|---|---|---|
| F-0230-W1 | Stomp and Ice in hand name their whole card, to both seats; a whole card names none | worker `Halves0230Test` |
| F-0230-W2 | Stomp and Ice on the stack (cast, targeted) name their whole card and carry their words | worker `Halves0230Test` |
| F-0230-W3 | Tok-Tok (flipped) names Akki Lavarunner and is `flipped`, to both seats | worker `Halves0230Test` |
| F-0230-W4 | A transformed back face (Insectile Aberration) is not a half | worker `Halves0230Test` |
| F-0230-W5 | A face-down Bonecrusher Giant names no whole card, to either seat | worker `Halves0230Test` |
| F-0230-S1, S2 | A pictured card and a token keep their rules text | server `MatchArtRulesText0220Test` |
| F-0230-S3 | Stomp being cast and Ice on the stack wear the whole card's picture and crop, both seats; `whole` not sent; the picture may be fetched | server `MatchArtHalves0230Test` |
| F-0230-S4, S4b | The whole card's exact printing; a split card's picture filed under "Fire" | server `MatchArtHalves0230Test` |
| F-0230-S5 | Tok-Tok wears Akki Lavarunner's picture and keeps `flipped` | server `MatchArtHalves0230Test` |
| F-0230-S6, S7 | A back face or a half without `whole` gets no borrowed picture; an unknown card nothing | server `MatchArtHalves0230Test` |
| F-0230-S8 | The prepared spell's token copy wears its creature's picture | server `MatchArtHalves0230Test` |
| F-0230-A | Stomp on the stack draws the picture the server put on it, no words | `fixes0230.test.tsx` |
| F-0230-B | The table's art window turned for Tok-Tok and not for a plain card; the close-up and a report's big card turned | `fixes0230.test.tsx` |
| F-0230-C | No words while loading; after an `error`, words on every card wearing that picture, kept on later boards; the stack; the casting card's words; `withoutFailed` copy-on-write | `fixes0230.test.tsx` |
| F-0230-E | The real dealt game, both seats, real clicks: Stomp and Ice on the stack in their whole cards' pictures (casting Stomp too), Seething Song prepared and cast in Blazing Firesinger's picture, Tok-Tok upside down on the table and in the close-up, then Akki Lavarunner's picture blocked (Playwright route abort) and the page reloaded: Tok-Tok's words, the Hill Giant's picture kept; no frame carries `whole` | `frontend/e2e/match-halves.spec.ts`, deck `protocol/fixtures/halves-deck`, built in CI (`--no-picture=Ice`) |

Spec 0220's `fixes0220.test.tsx` and `match-card-words.spec.ts` were updated to the new rule. A
pictured card now carries its words, and the page still shows none.

**Bite checks (TEST-004).** Each code change was reverted on its own, the tests were run, and the
code was restored. Every one was caught.

Worker:
- with no `whole`, W1, W2 and W3 fail;
- with no stack words, W2 fails;
- with no `flipped`, W3 fails;
- with Backside counted as a half, W4 fails;
- with FaceDown counted as a half and both face-down guards removed, W5 fails. With either guard
  kept, nothing leaks.

Server:
- with no whole-card picture for cards, 4 fail;
- with none on the stack, 2 fail;
- with `whole` not stripped, 2 fail;
- with `rulesText` dropped again, 2 fail;
- with no first-half name, S4b fails;
- with the prepared copy given a token picture, S8 fails.

Page:
- with no `bf-flipped`, B fails;
- with the close-up not turned, B fails;
- with `withoutFailed` doing nothing, C fails twice;
- with no error listener, C fails twice;
- with the board not stripped, C fails twice;
- with no stack words, C fails;
- with no casting words, C fails;
- with words drawn over a loading picture, C fails, and so do B and 0220-D.

**Shots** (looked at, each one) are in `local/notes/phase-12/shots/0230/`, from a run with
labelled pictures: the same deck with an "up" arrow and the card's name drawn on each picture
(`make-ci-deck.mjs --pictures`, pictures drawn locally, not Wizards art), so a turned card can be
told apart:
- `1-stomp-casting-*`;
- `1-stomp-on-stack-*`;
- `2-ice-on-stack-*`;
- `3-prepared-mark-host`;
- `3-prepared-song-on-stack-*`;
- `4-tok-tok-flipped-*`;
- `4-tok-tok-close-up-guest`;
- `5-picture-failed-words-guest`.

## Not done

- A picture that fails outside the game screen's board and its question (Deck Depot, the lobby)
  keeps its empty frame, as before. *(2026-12-21, a documentation check: spec 0233, released in
  1.110.0, did this for Deck Depot through `cardPicture.tsx` on this spec's `artFailures.ts`
  record; the lobby pages show no card picture.)*
- Roles as tokens is Decision 100's Deck Builder brief, not this spec.
