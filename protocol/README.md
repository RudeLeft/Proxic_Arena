# Protocol

The wire contract between the browser and the Arena Server. The messages
between the server and a game's worker are in
[`docs/architecture/FORGE_WORKER_RUNTIME.md`](../docs/architecture/FORGE_WORKER_RUNTIME.md).

The infrastructure messages come first, with no Magic concepts; the
lobby's and a game's messages have their own sections or documents.

## Why fixtures exist

`fixtures/` holds canonical JSON for the four infrastructure messages
(`hello.json`, `ping.json`, `pong.json`, `error-protocol-mismatch.json`).
**Both the Kotlin and the TypeScript test suites parse the same files.**
If one side's model drifts from the other, a test fails rather than a
game breaking at runtime. Its folders are test decks (each with a
README, except `goblin-deck`, which `match-stolen-picture.spec.ts`
describes), not messages, apart from `delta/`: the board fixtures of
"Only what changed" below, and `numbers/`: recorded Lab games for the
game numbers' tests (spec 0136, `NumbersFixtures.kt`); the match and lobby messages are proven by the
tests named in `docs/architecture/MATCH_PROTOCOL.md` and
`LOBBY_PROTOCOL.md`.

## Envelope

Every message the SERVER sends carries:

```text
protocolVersion   on the foundation socket a mismatch fails loudly; on the
                  lobby and match sockets the frame is not acted on and the
                  page asks for a reload (spec 0260 item 9)
type              what this message is
messageId         identity; duplicate/stale rejection depends on it
```

The browser's lobby and match frames carry only `type` and their
fields. The pages check `protocolVersion` on `/api/version` and, since
spec 0260 item 9, every lobby and match frame (`frontend/src/base/protocol.ts`
`otherProtocol`); no page has opened the foundation socket since spec 0244.

The infrastructure messages put the rest under `payload`. On the
foundation socket an `ERROR`'s `errorCode` is `PROTOCOL_VERSION_MISMATCH`
(and the connection closes), `MALFORMED_MESSAGE` or `UNKNOWN_TYPE` (and it
stays open). Lobby and
match messages are flat: their fields sit beside `type`
(`{"protocolVersion":1,"type":"WATCHING","messageId":"…","count":2,"names":["Carol","Dave"]}`).

On the wire, every socket may be compressed (permessage-deflate, RFC
7692, since Phase 11 P11-D2, `server/.../SocketCompression.kt`) when
the browser offers it, which every browser does; one that doesn't gets
the same messages uncompressed. The messages themselves don't change.
A board's history lists (`payments`, `rolls`) are sent once
per connection since P11-D3 (`kept`, under "What the board is told"),
and since P11-D4 a page that asks (`?deltas=1`) is sent only what
changed (`MATCH_DELTA`, under "Only what changed"). One message sent to
several connections keeps one `messageId`, even when each connection is
sent a different delta of it.

`messageId` is present from the first infrastructure message on
purpose. Phase 0A's decision gate rejects duplicate and stale
responses **by identity**, and proved that removing those guards let
203 answers in a single game be consumed as the answer to a question
they were not sent for. Identity has to exist before it can be
checked.

- Socket compression is the server's own, not Ktor's `WebSocketDeflateExtension`: Ktor's puts no
  limit on what a small frame may grow to when unpacked. Ours stops at the largest message
  allowed and ends the connection.
- Each connection has its own compressor, fed only what that connection may see. Never share one
  between viewers: the size of a message could then give away another viewer's hidden cards.

## Rules that outlive Phase 1

- Client behaviour must never depend on parsing human-readable text
  (§1.34, AGENTS PROTO-006). Branch on `errorCode`, never on `detail`.
- Object ids crossing this boundary must be **typed** — `card:51`,
  `stack:3` — because Forge's card and stack id spaces overlap
  (Phase 0A P0A-F).

## Searchable decisions (Phase 6, P6-AG)

Some questions offer too many answers to send. Naming any card
(Pithing Needle, Phyrexian Revoker, Meddling Mage) allows ~34,000
names. Owner decision 2026-10-20: **search, then pick** — the answer
is still one of Forge's options, chosen from results the server sent.

```text
server → browser  DECISION_REQUEST   searchable: true, optionCount: 34334,
                                     options: []   (none sent)
browser → server  DECISION_SEARCH    decisionId, query
server → browser  DECISION_OPTIONS   decisionId, query, total,
                                     options: [{actionId, label, cost?,
                                     types?}]  (best 50)
browser → server  DECISION_RESPONSE  decisionId, actionId   (as for any question)
server → browser  DECISION_SEARCH_REFUSED  decisionId, reason
```

Rules the server enforces, so a client cannot get round them:

- Only the player being asked may search, and only the question
  outstanding. A search is not an answer: nothing in the game moves.
- **The answer must be a name this player was sent** in a
  `DECISION_OPTIONS`. A guessed id is refused before Forge sees it,
  even when Forge would allow the name.
- Results are ranked exact match, then name-starts-with, then a word
  starts with, then anywhere -- judged at the text's first place in the
  name, so a name where it first appears mid-word ranks "anywhere" even
  if a later word starts with it; case and accents are ignored. `total`
  is how many matched; only the best 50 are sent.
- A query is trimmed and cut to 64 characters.

The worker holds every allowed name in its decision gate and checks
the answer against them as it checks any answer; the list itself is
Forge's (`streamAllFaces` filtered by the effect's own predicate).

## Faces and games (Phase 6, P6-BF, P6-AD)

Two snapshot fields a board must not derive for itself:

```text
card.face    Forge's state for a card with more than one face:
             Original, Backside (transformed), LeftSplit, RightSplit,
             Secondary (adventure), Meld, ...      absent for one face
             Spec 0230: a half's picture is its whole card's (card.whole),
             a Flipped card's its own card's, turned (card.flipped)
card.faces   every face name, Forge's, front first
             e.g. ["Delver of Secrets", "Insectile Aberration"]
gameEpoch    which Forge game of the match: 1, then 2 after Karn
             Liberated restarts it. Also on every DECISION_REQUEST.
card.keywords  the keywords a card has NOW, Forge's titles, after every
             continuous effect -- under Humility a Serra Angel has none.
             Never derive them from printed text.
             Spec 0186: a face-down creature on the battlefield sends its
             unhidden keywords too (the Ward a disguised card has is
             public), never its face's.
player.counters      every counter Forge keeps on a player: POISON, ENERGY,
                     EXPERIENCE... as {name, count}
player.designations  "monarch", "initiative", "city's blessing"
player.command       emblems, dungeons and cards in the command zone --
                     not Forge's internal effect pieces
dayTime      "day" or "night" once a daybound card has made it one
extraCombats spec 0252: the combat phases still waiting this turn past the
             one under way; absent when none. Public
skipped      spec 0213: the steps a replacement skipped this turn (Eon
             Hub's "skip their upkeep steps"), absent when none:
             [{step, from?, card?}]; step: Forge's phase name ("UPKEEP"),
             recorded when the game's BeginPhase replacement is chosen and
             taken back if that step begins after all; from: the
             replacement's card, only when face up in a public zone; card:
             its id ("card:N"), for the note's picture (spec 0250), only
             with from. Cleared at the next turn. Public; about 70 bytes
card.printing  "SET/NUMBER" Forge built the card from, e.g. "M10/242"
             (P6-BD). Only for a card this viewer may identify. A
             token has no real printing: Forge's token answers its
             placeholder set "???" (PaperToken), so a token's is a
             placeholder. Art is chosen by it first, then by name.
card.rulesText  spec 0220 (Phase 12 Decision 95 S4 A): the card's words as
             Forge shows them NOW -- its rules text, then the text of the
             abilities it has (a Rancor's Trample included), mana symbols
             in braces ("{T}: Add {G}."), lines split by "\n", the card's
             name in place of CARDNAME; no double space, no space at a
             line's end, no "[Developer's note: ...]" from Forge's script
             and Forge's cost English put right ("creaturess"; CI
             50076178219). Only for a face-up card this viewer may
             identify (never a face-down one, from either seat:
             HID-003); absent when Forge has no words for it (a vanilla
             Grizzly Bears). Spec 0230 (Phase 12 Decision 100): sent on
             every such card, pictured or not (spec 0220 had the server
             drop it from a pictured card); the page shows the words in
             the picture's place only when the card has no picture or its
             picture fails to load (never while it loads). The words add
             about 2% to the bytes a seat is sent (spec 0230's measured
             game: 1.6-2.4 KB of about 75-100 KB). Also on a spell on the
             stack (stack[].rulesText). Worker: CardFacts.rulesText;
             tests RulesTextTest, MatchArtRulesTextTest (F-0230-S1,
             S2)
card.flipped  spec 0230 (Phase 12 Decision 100; CR 710): true on a flip
             card turned (Akki Lavarunner as Tok-Tok, Volcano Born). Its
             name is the flipped name; it wears its own card's picture
             (`art`), which the page draws turned 180 degrees, on the
             table, the stack and the close-up. Public, as the card is:
             only for a card this viewer may identify, never face down
card.whole    spec 0230, WORKER TO SERVER ONLY: the name of the whole
             printed card a card half is part of -- an adventure ("Stomp":
             "Bonecrusher Giant"), a split card's half ("Ice": "Fire //
             Ice"), an omen, a prepared spell's copy ("Seething Song":
             "Blazing Firesinger"), a flipped card ("Tok-Tok, Volcano
             Born": "Akki Lavarunner"). The server's MatchArt dresses the
             card in that card's picture when the deck brought none for
             the half (Deck Builder files a split card's one picture under
             its first half, "Fire"), then drops `whole`: a browser never
             receives it. Only for a card this viewer may identify, never
             face down (HID-003); also on stack[] and copying[] entries
             and on `casting`. Worker: CardNames.halfOf; tests
             CardHalvesTest, MatchArtHalvesTest
card.faceDown  true for a face-down permanent. For its controller it
             carries the REAL name (and `known`); for anyone else
             `name` is "Face-down", `known` false, and only what the
             rules make public: kind "creature", types, power,
             toughness, damage, sick/attacking/blocking, counters --
             the face-down 2/2's, never the real card's (P6-I).
exile        every player's exiled cards, described like any zone (a
             face-down exiled card stays "Face-down"). Where delve and
             Force of Will's payments go, and where an Adventure
             creature waits to be cast.
otherHands   OTHER players' hand cards Forge lets this viewer see --
             under Mindslaver the controlled player's hand, with a
             "play with your hand revealed" effect an opponent's.
             `seat` says whose. Hidden cards are never sent, not even
             as blanks. Spec 0070, Amendment 1: also each card Forge
             REVEALED to this viewer from that hand (Duress, Thoughtseize,
             "reveal your hand", a reveal cost, a revealed draw --
             PlayerController.reveal), face up and `seen: true`, until it
             leaves that hand (any zone change, even back into it,
             forgets it: worker SeenHands). Never to a seat it was not
             shown to, never in the public (spectator) view. Spec 0245:
             and only until a card leaves that hand in a way this viewer
             can't be sure of; then the look is in `seenHands` instead
seenHands    spec 0245: each hand this viewer was shown whose cards it can
             no longer be sure of: [{seat (whose), turn (of the look), of (how
             many cards it held), cards (as they were seen, ids
             "seen:SEAT:N": no card on the table), since [{what "played" |
             "put" | "cast" | "discarded" | "exiled" | "faceDown" |
             "exiledFaceDown" | "foretold" | "onLibrary" | "underLibrary" |
             "intoLibrary" | "left" | "drawn" | "taken" | "shown" | "returned", count, name? (everybody read it), then? (what became of a
             hidden one: "up", "graveyard", "hand"...)}]}]. Built only from
             what is public, so it never says which card it was. Absent when
             there is none; never in the public view
hand[].seen  spec 0070, Amendment 1: another seat has seen this card in
             your hand (the eye), until it leaves your hand
```

- `face`/`faces` are sent only for a card this viewer may identify;
  a hidden card carries neither.
- Art follows the face SHOWN: a transformed card carries its back
  face's own picture when the deck brought one (spec 0008), and no
  `art` rather than the front's when it did not.
- Forge restarts in place and keeps card id numbers, so `card:45` in
  game 2 may be the same physical card as in game 1. Decision ids
  keep rising across a restart, so no answer from game 1 is
  accepted in game 2; `gameEpoch` is what tells a client the board
  it holds is from a game that no longer exists.

## Costs and modes (Phase 6, P6-AN)

Questions added 2026-10-20, each one at a time like every other:

```text
chooseTargetsFor          also offers spells ON THE STACK, as
                          "target:stack:N" -- the snapshot's own id
                          for that stack entry (counterspells)
divideAsYouChoose         once every target of a divided spell is chosen
                          (Phase 9 Amendment 14; was after each target):
                          one share per target but the last, "divide:N",
                          1 up to what leaves 1 for each target after it;
                          a share with one possible amount is not asked
applyManaToCost           also "mana:life:phyrexian" -- pay 2 life for
                          a Phyrexian symbol; the life is paid only
                          when the whole cost is
chooseCardsForConvokeOrImprovise   a creature or artifact to tap, or
                          pass when done; Forge decides what it pays
chooseOptionalCosts       entwine, kicker, spree...: any number, pass
                          when done
chooseSingleStaticAbility which of several effects applies first
CostDiscard               the card(s) to discard as a cost (escalate)
```

Delve and discarding from a hand by an effect use the existing
`chooseEntitiesForEffect` ("up to N", pass when done).

## Questions during resolution (Phase 6, the last required lab cards)

Added 2026-10-20, each a port of Forge's own human controller:

```text
chooseNumber              a number Forge allows, "number:N" (Harnessed
                          Lightning's "pay any amount of energy")
chooseSingleCardFace      one face from Forge's list (which dungeon);
                          one face alone is not asked
chooseSingleSpellForEffect   one of several abilities (which room of
                          a dungeon next)
chooseSpellAbilitiesForEffect   N different abilities, one at a time
                          (Mind Bend: a colour word or a land type)
chooseTargetsFor          also NEW targets for a copy (Krark): the
                          prompt starts "New target for"; passing
                          keeps the targets it has
arrangeForScry            scry N: both steps are kind arrangeForScry,
                          shown in the card tray (W-08): first the
                          cards for the BOTTOM ("... then Done"), then
                          "Which goes on top of your library?" one at
                          a time. Scry 1 is not arrangeForScry: it asks
                          willPutCardOnTop (corrected 2026-11-18;
                          Ordering.java, arrangeForScry)
willPutCardOnTop          one card: "Top" or "Bottom"; arrange.to
                          "bottom", and arrange.clash true when it is
                          the engine's clash (both top cards revealed to
                          both players; spec 0204), absent for a scry of
                          one card
```

A cost paid while something resolves ("unless you pay", paying
energy) and choosing several cards for an effect go through the
existing confirm, mana and `chooseEntitiesForEffect` questions.

Snapshot additions:

```text
player.ringTempted        how many times the Ring has tempted the
                          player; absent for never
player.coolness           spec 0242: how cool the player is, in percent
                          (Rainbow Dash: 20 for each of Forge's badges in
                          their command zone); the player's, so it stays
                          when she leaves; absent at 0. Public.
                          Fixture: `fixtures/numbers/coolness.json`
player.dungeonsCompleted  one dungeon name per completion; public. Spec
                          0220 (Decision 95 S3 A); since spec 0250 the
                          plate's Dungeon row, its number and its note
                          naming them
player.command            a dungeon carries its room:
                          "Undercity (room: Lost Well)"; "The Ring"
                          once the Ring has tempted the player
moves                     Phase 10 A-00: the cards moved since the last
                          round, as Forge moved them: [{card?, from {zone,
                          seat?}, to {zone, seat?}, why?, spent?, into?, via?, where?,
                          last?}]; zone is
                          battlefield|hand|library|graveyard|exile|stack|
                          command|merged|other|nowhere (a new token); why is
                          "destroyed" or "sacrificed" for a card leaving the
                          battlefield. `card` only when the card is not now
                          in a zone hidden from this viewer (the other
                          player's hand, any library -- 2026-11-08: never the
                          other player's draw, nor a Bolt bounced back to its
                          caster's hand; the page pairs such a move with the
                          card gone from the board it drew); absent when
                          nothing moved. Phase 10 A-10:
                          into "card:N" -- the permanent this card merged
                          into (a meld partner to exile, a mutating spell
                          to merged), from Forge's state; only with `card`.
                          Phase 10 A-14: where "top"|"bottom"|"shuffled" --
                          on a move into a library, where Forge put it (its
                          index in Forge's library as the move is reported;
                          "shuffled" when Forge shuffled that library later
                          in the same round, replacing any place); absent
                          when it went elsewhere in it. Public, so sent with
                          or without `card`. Spec 0061, item 4: a move to a
                          graveyard also says why -- why "cycled" (hand),
                          "discarded" (hand; Forge's discard record),
                          "countered" (the stack, while another card's
                          spell or ability resolves), "died" (a creature
                          neither destroyed nor sacrificed). Spec 0097,
                          item 9: the word tag a move once carried
                          (`said`: "Cycled", "Countered by Counterspell")
                          is gone -- no page showed it since 0074/0075; the
                          why stays, and the `action` report explains it.
                          Spec 0078, item 4: a creature leaving the
                          battlefield carries last {power, toughness}, its
                          size as it last stood there (Forge's last-known
                          information: Grasp of Darkness on a 4/4 says
                          {0, 0}, though the card in the graveyard is a
                          4/4 again); only with `card`, and only from the
                          battlefield (the board showed both numbers, so
                          it is public). Spec 0079: why "fizzled" on a
                          spell's move off the stack when it did nothing
                          (Forge's hasFizzled: every target gone or no
                          longer legal), wherever it goes; a
                          COPY of a spell ending on the stack (resolved,
                          or fizzled) is a move to "nowhere" -- it ceases
                          to exist, never into a graveyard. Spec 0080: a
                          flicker -- a permanent exiled and returned to the
                          battlefield in the same round (Ephemerate,
                          Cloudshift; Forge keeps its id) -- is ONE move,
                          from "battlefield" to "battlefield", why
                          "flickered", via {zone: "exile", seat} (the exile
                          it went by); a return in a later round
                          (Flickerwisp's end step) keeps its two moves.
                          Spec 0084: spent true on a card's move off the
                          battlefield with why "sacrificed" when it was
                          spent, not killed: sacrificed while Forge was
                          paying a cost (Game#costPaymentStack not empty --
                          a Treasure, a Clue, a fetch land, Village Rites'
                          creature), by its own resolving ability (Ball
                          Lightning), or by the rules ending a Saga. An
                          edict (Diabolic Edict, Innocent Blood: another
                          card's effect) is never spent. Only with `card`
shuffles                  spec 0084: the seats whose library Forge shuffled
                          this round (GameEventShuffle: a fetch land, a
                          tutor, Rampant Growth, a card shuffled in); the
                          game's own opening shuffles come with the first
                          boards. Absent when none. Public
crewed                    spec 0084: the vehicles crewed this round: [{card
                          "card:N", by ["card:N", ...]}] -- the creatures
                          tapped to pay the crew ability (Forge's paid list
                          "Tapped", what Card#becomesCrewed records).
                          Absent when none. Public
phased                    spec 0080: this round's phase changes, as Forge
                          made them (GameEventCardPhased): [{card "card:N",
                          out}] -- out true when it phased out, false when
                          it phased in; absent when none. Public
survived                  spec 0080: this round's survivors: [{card
                          "card:N", how}] -- how "regenerated" (a
                          regeneration shield was used instead: Forge's
                          GameEventCardRegenerated) or "indestructible"
                          (a Destroy or DestroyAll that resolved aimed at
                          it, or it holds lethal damage, and Forge left it
                          on the battlefield; Forge itself says nothing,
                          the worker asks its state after the effect),
                          or, spec 0089, "umbra" with `by` "card:N": the
                          Aura whose umbra armor was destroyed instead (the
                          replacement Forge chose: its keyword record,
                          never a name), or, spec 0101, "shield": a shield
                          counter was removed instead of the card being
                          destroyed (the destroy replacement Forge chose,
                          its ShieldCounter parameter); absent when none.
                          Public
left                      spec 0101: this round's stack entries that left
                          without resolving: [{stack "stack:N", why
                          "countered" | "ended", by? "card:N"}] -- noted as
                          Forge fires GameEventSpellRemovedFromStack while
                          a Counter part (a counterspell, Stifle, a ward
                          trigger) or an end-the-turn part (Time Stop)
                          resolves; `by` the card whose effect did it. Only
                          entries an earlier board showed. A countered
                          spell keeps its card move too. Absent when none.
                          Public
blockerCandidates         spec 0101: from the attack until the blocks, the
                          creatures the game offers the defending player as
                          blockers (and those blocking): ["card:N", ...],
                          the declare-blockers decision's own test
                          (CombatChoices#offered), to every viewer; absent
                          otherwise. Public
blockRefused              spec 0125, item 1: a lone block the game refused
                          this round because the attacker has menace (Forge's
                          CombatUtil#validateBlocks, when the defender says
                          "done"): [{attacker "card:N", blockers ["card:M",
                          ...], why "menace"}], the creatures still in
                          `combat.blocks`; to every viewer, once (the
                          round's next boards), so both pages pop the
                          attacker's menace square. Any other refusal is the
                          defender's `refused` note alone. Absent when none.
                          Public
action (RETARGET)         spec 0100, item 8: a change-targets effect
                          (Forge's ApiType.ChangeTargets: Spellskite,
                          Deflecting Swat, Redirect) resolved and a stack
                          entry's targets differ from before: "Bob changed
                          your Lightning Bolt's target to Spellskite." ("...
                          to you." for a player), told to that spell's
                          controller only, never to the one who changed it
                          (so nobody, for your own spell); its cards: the
                          spell, then its new target when that is a card,
                          each under the report's own ids. Public
action (COUNTER_ABILITY)  spec 0101, item 2: an ability countered (Stifle;
                          no card moves for it): "Bob countered Prodigal
                          Pyromancer's ability with Stifle.", told to the
                          ability's controller only, never to the one who
                          countered it; its card: the ability's source card
                          where it is now. Public
action (CONTROL)          spec 0102, item 2: a player's turn began (or
                          control came during it) and another player
                          controls them (Mindslaver; Forge's
                          Player#isControlled): "Bob is playing your turn.",
                          told to the controlled player only, once per
                          controlled turn; its card: the card that did it
                          as it was. Public
action (SEARCH_CONTROL)   spec 0242: another player controls this one while
                          they search their library (Opposition Agent):
                          "Bob controls you while you search your library.",
                          told to the searching player only, while the
                          search lasts: it is on no later board, closed or
                          not. Not told to a player already told CONTROL;
                          its card: the card that did it. Public
action (SEARCHED_FOR)     spec 0242: and what came of it, once the spell has
                          resolved: "Bob searched your library for you and
                          exiled Grizzly Bears.", "... and found nothing."
                          (no card), or "..., putting Grizzly Bears into your
                          hand.", told to the player whose library it was
                          only, until closed; its cards: what was found,
                          named only where that player sees it now
action (END_TURN)         spec 0102, item 3: an end-the-turn effect resolved
                          (ApiType.EndTurn: Time Stop, Sundial of the
                          Infinite): "Bob ended the turn: the spells on the
                          stack were exiled." ("Bob ended the turn." when
                          nothing else was on the stack), told at once to
                          every seat but its controller; its cards: every
                          spell exiled off the stack, Time Stop too, each
                          `to: "exile"`. Public
action (SKIP)             spec 0102, item 3: a skip effect resolved (Forge
                          puts a BeginTurn or BeginPhase replacement into the
                          skipping player's command zone: Meditate,
                          Fatespinner, Moment of Silence): "Bob's Meditate:
                          you skip your next turn." / "Bob's Fatespinner:
                          you skip your next combat." ("Bob's Meditate: Bob
                          skips their next turn." to another reader; the
                          card by its name since spec 0113, W1-156), told
                          when the effect resolves --
                          Forge fires nothing when the turn or step is later
                          skipped -- to every seat but its controller; its
                          card: the card that did it. Public
action (HAND_EXILE)       spec 0104: a card taken out of a player's hand by
                          an effect another player chooses for (`Chooser$ You`
                          with `DefinedPlayer$`: Appetite for Brains, Castigate,
                          Brain Maggot): "Alice exiled your Hill Giant.", told
                          to the hand's owner only, never to the one who
                          chose; its card: the card taken, with `to`
                          ("exile"). No fields beyond a report's
action (TRAMPLE_KEPT)     spec 0107 (owner Q5c A): a blocked attacker with
                          trample could trample over and its player kept the
                          extra on the blockers (a changed split): "Bob put
                          all 5 on your Grizzly Bears; none trampled
                          over." / "Bob put 4 on your Grizzly Bears; one
                          trampled over.", told once that damage step is
                          over to the defending player only, never to the
                          one who chose; its cards: the attacker, then each
                          blocker (`to` "graveyard" for one that died). No
                          fields beyond a report's
action (RESTART)          spec 0102, item 1: at the restart every open report
                          is forgotten for every seat before the RESTART
                          report is made, so game 1's reports never gather
                          into its window
card.attachedToPlayer     spec 0100, item 6: an Aura on a player (a Curse):
                          the seat it enchants (Card#getEntityAttachedTo);
                          `attachedTo` stays a card's id only. Public
action (PHASE)            spec 0080: the other player's permanents phased out
                          (or yours, by them): "Bob's permanents phased out
                          until Bob's next turn." (named cards when not all);
                          plus "Bob's life can't change." ("Your ..." to that
                          player) when an effect the same spell made holds a
                          CantChangeLife static ability that applies to them
                          (Forge's own test), e.g. Teferi's Protection; Slip
                          Out the Back adds nothing
action (ANTE)             spec 0124 (owner Q3 "Report window"): the ante
                          cards Forge took out of this seat's deck before
                          the game, the game's own report: by 0, byWords
                          "Your deck" (the page draws the game's shield and
                          "Your deck · CARD"), source the card names, said
                          "Ante isn't played, so every copy of ... was taken
                          out of your deck.", cards one per name, face up by
                          its printing, id "action:N:i", to "out". Only in
                          that deck's owner's boards, and only from the
                          game's first turn (never over the opening hand)
notices                   spec 0124 (owner Q4 "Remove both"): always empty
                          (the grey "GAME" notices are gone). Still sent;
                          one of the history lists (P11-D3) until 2026-12-07,
                          an ordinary field since (spec 0124's trigger).
                          `noticesTotal` is no longer sent
passing                   spec 0097, item 2: this seat's own turn is being
                          passed for it, nothing it can play: {turn, why
                          ("Two lands; no land in hand", spec 0113)}, in
                          that seat's boards during that turn only; the act
                          button says "Passing" / "Nothing to play" (spec 0255; "Nothing
                          to play: {why}" is its hover note). The
                          grey "Nothing you can play this turn" notice is
                          no longer sent. Spec 0124 (owner Q1 "Every
                          step"): re-checked at every priority point of
                          that turn from Main 1 on, with an empty stack:
                          gone once the seat is asked or has something to
                          play, back with the reason as it is then (owner
                          2026-11-28, "Ordinary button": not again that
                          turn once the seat passed up something it could
                          play, worker PriorityStops recheck); left as
                          it is while the stack is not empty (the page then
                          shows the waiting line, Q2)
rolls                     Phase 9 W-17: the dice rolled lately, public, the
                          last six: {n (only grows), seat, source "card:N",
                          name, sides, results [final]}
payments                  spec 0062: what each payment step paid, the last
                          24, every seat: {n (only grows), seat (who paid),
                          payment (shared by one payment's steps), for
                          "card:N" (the card paid for), kind
                          cast|spell|ability|trigger|tax (spec 0203: an
                          attack or block tax, `for` the creature), cost?
                          "{2}{B}{B}" (when
                          it began), owing? (after this step), mana [{colour
                          W|U|B|R|G|C, shard? "1"|"B"|"B/G"|"B/P" (the symbol
                          it paid), from "card:N"|"pool"|"life"}]}. A spell
                          still being cast (and a face-down card's ability)
                          keeps cost, owing and shard to its payer.
                          `for` and a mana's card `from` follow the rule
                          below: a card now in a hidden zone has no `for`,
                          and its mana says from "unseen".
kept                      P11-D3 (2026-11-22), server -> browser only: the
                          history lists `payments` and `rolls` are sent once
                          (`notices` was one until 2026-12-07). The worker still builds each whole ("the
                          last N", per seat, ids stripped, as above), and the
                          server stores the whole board; but each connection
                          remembers the lists its page holds, and a board sent
                          on it carries only the entries the page lacks, with
                          kept {payments?: m, rolls?: m}: "keep
                          the last m of the list you hold, then add this
                          board's" (the key absent: nothing new). A list not
                          named in `kept` is whole, as before (absent: none).
                          `kept` names m only when the last m entries the page
                          holds ARE the first m of the new list, so the rebuild
                          is the worker's list exactly; a changed entry (an id
                          stripped as its card goes into a hand) or a list that
                          started again (Karn's restart) goes whole. A
                          connection's first board has nothing to keep: on
                          join, reconnect, a second tab and for a spectator
                          (the public view, the same way) every list comes
                          whole. A board older than one already sent on the
                          connection (the page drops it: the revision check)
                          goes whole and is not remembered. The page rebuilds
                          the whole board before reading it (frontend
                          `history.ts` `withHistory`; server
                          `BoardHistory.kt`); browser tests that re-send a
                          board use `WholeBoards` (`test-boards.ts`). Lab traces (the worker's
                          output) carry the lists whole, as always
playLog                   spec 0064: this round's play log lines for THIS
                          seat, written by the worker from Forge's events
                          with only what this seat may identify (both
                          visibility questions, at the moment it happened),
                          never from Forge's game log: [{n (per seat, only
                          grows), rev (this snapshot's revision), turn,
                          active (whose turn), step ("Beginning", "Main 1",
                          "Combat", "Main 2", "End", "Before the game"),
                          kind turn|draw|land|spell|ability|trigger|combat|
                          damage|death|life|move|reveal|other, parts [words
                          | {player} | {name, known, id, owner, seat, label?,
                          token?, faceDown?, printing?, art?}], life?
                          [{seat, total}], private? (only this seat was told
                          this much)}]. Absent when the round has none, and
                          never in the public (seat 0) view, which carries
                          only the public lines (state.playLog (seat 0),
                          below; corrected 2026-11-18). The server keeps
                          each seat's lines for the match (last 2,000) and
                          puts the whole log in the board it sends a
                          connection that just arrived
(every key)               2026-11-08: no snapshot carries the id of a card
                          now in a zone hidden from its viewer -- every
                          library, every hand but the viewer's own (less
                          what Forge shows in otherHands) -- under any key:
                          moves, payments, rolls, action, damage, the play
                          log. The name and the place stay (they were
                          public); the id, a handle on the card wherever it
                          goes, does not (worker HiddenIds;
                          scripts/traces/check-hidden-hands.py)
(every key)               spec 0245: a card that came out of a zone hidden
                          from this viewer is "card:N" with N from 1,000,001
                          up, made up for this viewer (worker WireIds): two
                          seats may be sent different numbers for one card.
                          An answer carries the number the page was given.
                          DECISION_REQUEST `subjectFor` {seat: "card:N"}
                          (worker to server only) is the question's card as
                          each OTHER seat knows it, for its waiting line
decision.arrange.zone     "other" (2026-12-18): the cards offered share no one
                          hidden zone and the asked player's board does not
                          show them all (a spellbook's three, Turtles
                          Forever's library and sideboard): all of them are
                          in `looking`
decision.arrange.owner    spec 0104, on a choice from another player's hand
                          (zone "hand"): whose hand (their seat). The server
                          reads it with `zone` for that seat's waiting line,
                          "Choosing from your hand" (AskingWords)
decision.arrange.why      spec 0104, on the same: per card shown with the
                          question (in `looking`) but not offered, the
                          worker's reason in plain words ("mana value 1",
                          "a land", else "can't be chosen"; NotChosen). Only
                          cards Forge showed the chooser; with the question,
                          to that seat alone (never in a snapshot)
decision.arrange.dice     Phase 9 W-17, on the roll questions: {how
                          (reroll|nudge|swap|swapValue|ignore), sides,
                          rolls, by [{id, name}], price?, power?,
                          toughness?}
decision.arrange.binary   chooseBinary: Forge's BinaryChoiceType
decision.arrange.crankNext chooseSprocket: the sprocket cranked next turn
decision.arrange.modes     Phase 9 Amendment 21, chooseModeForAbility: {num,
                          min, repeat, budget?, spent?, chosen [labels],
                          paws [per option], escalate?, cant? [{at, text,
                          why}]: spec 0258 item 2, a printed mode the rules
                          leave out now, greyed in its place with why; `at`
                          is how many offered modes come before it}
WATCHING.names            spec 0067: who is watching, by display name, each
                          person once, sorted; to the players only
MATCH_ENDED               spec 0067: the game is over, to spectators only:
                          matchId, status, failureCode?, outcome?,
                          winningSeat?, endedOnTurn?, reason?, concededSeat?,
                          lossReason? (the result fields only when there is
                          a result -- none on a failure or an abandon; no
                          winningSeat on a draw; the lobby MATCH's result fields, by
                          seat); the socket is closed next (1000 "game over")
state.playLog (seat 0)    spec 0067: the public view's play log -- the lines
                          every player may read alike ("Bob drew a card"),
                          never one Forge showed one seat; never `private`;
                          the first public view brings the game's log from
                          line 1 (kept by the worker while nobody watched)
MATCH_ASKING.doing        Phase 9 Amendment 21: a fixed word for what the
                          asked seat is doing ("Splitting the cards"...;
                          "Choosing"; absent for priority), never the
                          question itself; sent to spectators too
                          Spec 0112: "Choosing what to sacrifice" on
                          choosePermanentsToSacrifice; for a reader whose
                          seat is in the question's `nextSeats`, "Choosing
                          what to sacrifice. You choose next." (two
                          sentences since spec 0172; the same
                          words however many creatures that reader has).
                          Spectators and the reconnect path (askingFor, no
                          reader) get the plain words
decision.nextSeats        spec 0112, worker -> server only, on
                          choosePermanentsToSacrifice while an "each
                          player" Sacrifice effect resolves (Barter in
                          Blood, Innocent Blood): the seats the game asks
                          after this one, in Forge's own order for the
                          effect (SpellAbilityEffect.getTargetPlayers, read
                          through SacrificeTurns), each with at least one
                          card Forge's own filter offers it (SacValid,
                          canBeSacrificedBy), as the seat authorised to
                          answer. Absent when nobody is next. The server
                          reads it for MATCH_ASKING.doing and never
                          forwards it (DecisionLayout putLayout)
decision.earlier          spec 0112, on the same question: [{seat, cards
                          [{id, name}]}], each player asked before this one
                          and the cards of their choice that are now in a
                          graveyard (public), in the order chosen, named as
                          the asker may know them; a player who sacrificed
                          nothing has no row; absent when there is none. To
                          the asked seat, in its question; the page's
                          sacrifice window opens with it ("RudeLeft
                          sacrificed Abattoir Ghoul and Makeshift Mauler.",
                          questionParts EarlierLines; parsed by readDecision.ts
                          asEarlier)
player.commandWords       Phase 9 W-21: one entry per `command` entry, in
                          its order -- {name, says} for an emblem (Forge's
                          card text, markup removed), {name, rooms: [{name,
                          says, next: [room names], here?}]} for a dungeon,
                          {name} alone for the Ring; public, as `command` is
decision.notNow           on a priority question: each of the asked player's
                          permanents' abilities NOT offered now, as
                          {objectId: [{label, why}]} ("Needs 7 loyalty (it has 3).");
                          words only, to the asked seat only (Phase 9 W-16)
                          Spec 0061, item 1: and a hand card whose every
                          option throws it away (cycling, landcycling,
                          channel): the play it can't make, first, with
                          use "land"|"spell" ({label "Play it as your
                          land", why "You've already played a land this
                          turn", use "land"}). A page never answers such a
                          card on one click. Spec 0264, item 1: and the
                          asked player's spell left out for want of a
                          target, foretold in exile or in hand on a card
                          with something else offered (a hand card with
                          nothing offered says why on its own), why in the
                          card's own words ({label, why "No spell to counter"},
                          Saw It Coming with an empty stack)
decision.picking          spec 0070, on a cost paid by picking cards one at
                          a time (CostTapType, CostUntapType, CostSacrifice,
                          CostExile, CostCollectEvidence, CostForage,
                          CostReturn, CostPutCardToLib, CostReveal,
                          CostBehold, CostDiscard, CostExiledMoveToGrave,
                          CostUnattach, chooseCardsForCost,
                          chooseCardsForConvokeOrImprovise): {word (the
                          Ribbon: TAP, UNTAP, SACRIFICE, EXILE, TO HAND, TO
                          LIBRARY, TO GRAVEYARD, REVEAL, BEHOLD, DISCARD,
                          UNATTACH, GIVE; PAY for a cost not named), tone
                          (tap|untap|sacrifice|exile|hand|library|reveal|
                          discard|other), lean? (true: picked to tap -- the
                          card leans as a tapped card does), picked
                          [{objectId, actionId, label}] in the order
                          picked}. Each `actionId` ("unpick:card:N") is an
                          answer the question accepts that takes that card
                          back -- never listed in `options` (worker
                          CostPicks; the server's LiveMatch accepts it).
                          To the asking seat only, as the whole question
                          goes: the other player and spectators are told
                          nothing until the cost is paid (Forge pays it at
                          the end, as before). Convoke's mana balls (spec
                          0062) are sent once the picking is over, for the
                          same reason (scripts/lab/check-pay-picks.py).
                          Spec 0071: also on chooseEntitiesForEffect when
                          two or more CARDS may be picked one at a time
                          (Escape's "exile five other cards from your
                          graveyard", Delve, a search's "up to two", ...):
                          word/tone by where the cards go -- EXILE/exile,
                          TO HAND/hand, TO LIBRARY/library, TO GRAVEYARD or
                          PICK/other (a plain dot). Not on a single pick,
                          when a player is among the options, or Fact or
                          Fiction's split (that window lays picks out
                          itself); since spec 0264 Brainstorm's "to the
                          top" carries it too (its picks are gems on the
                          hand's cards, then Done and the order window).
                          Elsewhere the
                          page keeps each picked card in the window,
                          dimmed, with its sign; a click sends its
                          `actionId`
decision.about.title,     spec 0243 (Decision 106, S3 C), on a question of a
decision.about.line       cost with several parts: the whole question ("Pay 1
                          life and sacrifice which creature?") and the line
                          under it ("Click the creature. That pays both.").
                          All parts are asked before any is paid, so a
                          refusal (cost:cancel, confirm:no, a pass) at any of
                          them has paid nothing. `act` is the button of a
                          window with nothing to choose ("Pay both", "Pay
                          all"). To the asking seat only
decision.about.vote       spec 0243 (S7 A), on a vote: the seat whose vote it
                          is, not always the one asked (Illusion of Choice)
decision.arrange.discard  spec 0061, item 3, on
                          chooseCardsToDiscardToMaximumHandSize: how many
                          cards are still to go (the game asks one at a
                          time; the page lets the player pick them all)
decision.about.pay,       spec 0061, item 5, on a payment for an activated
decision.about.then       ability (applyManaToCost): what it is for, after
                          "Pay {R}" ("to cycle Forgotten Cave"), and the
                          line under it ("Then Forgotten Cave goes to your
                          graveyard and you draw a card.")
decision.about (tax)      spec 0203, an attack or block tax (applyManaToCost):
                          kind "tax", name the source(s) ("Propaganda and
                          Ghostly Prison"), tax attack|block, creature (its
                          name), card and seen the creature ("card:N"),
                          source (the first source on the battlefield, the
                          window's picture), sources (every source on the
                          battlefield, one "card:N" per line, lit), pay ("for
                          Grizzly Bears to attack"); the prompt is "Propaganda:
                          pay it, or pass and Grizzly Bears doesn't attack."
decision.about (unless)   spec 0203, paying for an "unless" (applyManaToCost):
                          cancel "decline" (the Esc button is "Don't pay"),
                          unless (what is paid for: "Giant Growth"; absent
                          when no one card), decline (what passing does:
                          "Giant Growth is countered."); the prompt is the
                          asking card's sentence
decision.owing            on a payment question (applyManaToCost): the mana
                          still due, "{1}{R}"; the buttons no longer repeat
                          it (Phase 9 Amendment 13, item 9)
decision.refused          spec 0097, items 5-6: why the game refused the
                          answer just given, on the question asked again,
                          to that seat only: an attack or a block a rule
                          forbids ("That attack breaks a rule: ...", "That
                          block isn't allowed: ..."; the combat button's note), a name
                          the card won't take ("Forest can't be named
                          here. Try another card."; red in the naming
                          window); spec 0206: a spell or ability the game
                          took back for its targets ("Shock wasn't cast:
                          you must choose a Flagbearer if you can."), on
                          the caster's next priority (the act button's
                          note). These are no longer grey notices
arrange.number            on a number question (announceRequirements,
                          chooseNumberForKeywordCost, chooseNumber): values
                          (each option's number, in the options' order),
                          canMake (mana that can be made; absent when no
                          mana is asked), keyword and each (multikicker,
                          "{2}"), says (the card's sentence), counts ("bid":
                          Pain's Reward's starting bid, asked as the spell
                          resolves, mandatory; spec 0201; "extra": an
                          optional extra cost paid that many times, Taste
                          of Paradise, the Adversaries, Primitive Justice,
                          options "None" / "Pay it once" / "Pay it twice"
                          / "Pay it 3 times", each priced, its pass
                          kept, `each` the cost paid once; spec 0204;
                          "votes": two or more extra votes, Ballot Brokers,
                          spec 0243, `says` the cards that give them; one
                          extra vote is a confirmAction; absent for an X).
                          Each option's cost and payable say what it costs
                          and whether it can be paid (Phase 9 Amendment 14)
arrange.name              on the name-a-card question (chooseCardName,
                          searchable): title ("Name a nonland card"), says
                          (the card's sentence), objects (the cards this
                          player can see whose names are allowed). Each
                          search result carries cost and types ("Creature
                          — Goblin Scout") (Phase 9 Amendment 16)
arrange.divide            on each share of a split (divideAsYouChoose),
                          asked once every target is chosen: total, what
                          ("damage"), targets [{object, lethal}] in the
                          order chosen, at (this share's target), values
                          (each option's amount). The last target takes
                          the rest unasked; a share with one possible
                          amount is not asked (Amendment 14)
arrange.targets           on every target question (chooseTargetsFor):
                          chosen (the snapshot's ids of the targets chosen
                          so far, in order), enough (a pass now goes on
                          with them: "no more"), more (how many more may
                          be chosen), cancel (the answer that backs out,
                          "target:cancel", always the LAST option; it is
                          not a target). Before, a pass was the only "no",
                          and with enough chosen it could not cancel
                          (Phase 9 Amendment 17)
                          Spec 0109, item 5: mode true when the target is
                          for one mode of a modal spell (Forge's Charm
                          root: a charm, escalate); absent otherwise. The
                          page keeps that mode's line beside the big card
                          (its short window otherwise drops the card's
                          sentence)
                          Spec 0267 item 5: perTarget, what each target after
                          the first adds to the cost ("{1}" for Fireball);
                          absent when nothing
                          Spec 0266 item 3: least and most, the game's own
                          counts of targets (Forge's min and max, the max
                          held to what can be divided), so the window says
                          "Choose up to 8 targets" and "2 chosen"
snapshot.action           who did what to a library or hand, in this
                          reader's words, with only the cards it may know;
                          never to the seat that chose (Amendment 12, 13).
                          Spec 0074, Amendment 1: also a spell countered
                          ("Bob countered your Giant Growth.") and cards
                          out of a graveyard or exile ("Bob returned
                          Grizzly Bears to their hand.", "You exiled ...
                          from Bob's graveyard."); a mill says "Bob milled
                          10 cards." (counts in figures since spec 0232; one card is "a card"); these three go to every seat but the
                          one who did it (spec 0097, item 7; they went to
                          both when the subject was the other player). A card
                          out of a graveyard or face-up exile is shown as
                          it was there (public), never by its id.
                          Spec 0075: also cards from the table or the
                          stack back to a hand or into a library ("Bob
                          returned your Grizzly Bears to your hand.",
                          "... put your Serra Angel on top of your
                          library.", "... shuffled ... into your
                          library."; card `to` "hand", "top", "bottom",
                          "library" or "shuffled"), only to the owner of
                          a card the OTHER player sent back; a card
                          cycled ("Bob cycled Forgotten Cave and drew a
                          card.", the cycled card shown, the card drawn
                          never named), only to the other seat; the other
                          player's choices and coin flips ("Bob chose
                          white.", "Bob flipped a coin and lost.", "Bob
                          named Lightning Bolt.", else Forge's own words)
                          -- never your own choice; a coin flip goes to
                          both seats, the flipper too ("You flipped a coin
                          and won.": luck, not a choice; owner
                          2026-11-12); and a look at a hand or a
                          library with no cards ("You looked at Bob's
                          hand. It has no cards."), to the one shown it
                          (Duress on an empty hand: both seats, there was
                          nothing to choose). `cards` may then be empty.
                          Spec 0109, item 7: a bounce, a return or a
                          counter is sent to nobody when the animation
                          told it all: its spell or ability on the stack
                          aimed at every card shown, each went to a hand,
                          a graveyard, face-up exile or the battlefield,
                          all to one place, nothing shown, looked at,
                          shuffled or chosen while it resolved, and
                          nothing else moved but a draw and the source
                          (ActionReports#quiet); the play log keeps its
                          line. A library (Griptide), no arrow
                          (Evacuation) or another result (Psychic
                          Strike's mill) keeps the report.
                          Spec 0097: a trigger its controller could not
                          pay for is a fizzle, to both seats ("Bob's
                          Lightning Rift did nothing: they couldn't pay
                          {1}." / "Your ... you couldn't pay {1}.", the
                          card where it is); a game restart goes to the
                          other seat only ("Bob restarted the game. This
                          is game 2.", the card that did it shown as it
                          was, under the report's id). Neither is a grey
                          notice any more. A phasing done to the other
                          player is, like a mill, not told to the one who
                          did it. A plain reveal of a seat's own cards
                          that another seat was shown too is in the other
                          seat's `reveal` only, not the revealer's, unless
                          a card went back into the library
action.cards[i].table     spec 0103, items 1-2 (owner option A, 2026-11-18):
                          the id of that card on the table ("card:N"), so
                          pointing at a row lights it -- sent ONLY while this
                          reader's own snapshot shows that card in a board
                          list (battlefield, hand, otherHands, casting,
                          graveyard, exile, command, libraryTop; spec 0215:
                          sideboard, companions): never a
                          card only on the stack, never one in a hidden zone,
                          never on a card hidden from the reader, and
                          only on a card this reader may identify
                          (`known`: a face-down card on view stays a back)
                          (HiddenIds.keepTableLinks, then HiddenIds.strip);
                          absent otherwise. In `gathered` reports too
action.marks              spec 0075: pictures that are not cards, in
                          order: {kind "color", color "white"|"blue"|
                          "black"|"red"|"green"} for a colour chosen,
                          {kind "coin", won} for a coin flip
action.gathered           spec 0088 (Q2 A, Q3 C): a report is no longer
                          cleared when a turn begins. `action` is the
                          newest report this reader has not closed; the
                          older ones are `gathered` with it, oldest first,
                          at most nine (Amendment 1: older ones drop off;
                          three until spec 0258 item 23, ReportBook.ROWS),
                          and the ones dropped are named, in this reader's
                          words, in the newest report's `earlierCards`
                          [names] ("Earlier: ..." in the column's footer),
                          each a whole report of its own (key, stamp, by,
                          source, said, cards, marks -- never `gathered`),
                          its cards under its own ids ("action:N:I"), a card
                          hidden from the reader a nameless back. Kept per
                          reader (ReportBook, at most 40) until the server
                          sends the worker REPORTS_CLOSED {seat, upTo}: the
                          reader closed the window, which showed reports up
                          to `upTo`; those are gone for that seat only. Spec 0104: the same message closes
                          the seat's plain reveal (`snapshot.reveal`, which
                          shares the stamps) when its stamp is not newer;
                          a plain reveal is no longer dropped at the next
                          turn (a newer reveal still replaces it)
snapshot.libraryTop       spec 0088 (Q4 C): the top card of each library
                          this viewer may see, as Forge says --
                          CardView#canBeShownTo, which reads the card's
                          MayLookAt: every player for Courser of Kruphix's
                          and Future Sight's "play with the top card of
                          your library revealed", its owner alone for Bolas's
                          Citadel's and Vizier of the Menagerie's "you may
                          look at". Described as any card (its `seat` is its
                          owner's), with `public` when every player may see
                          it and `uses` [{seat, how "cast"}] for each player
                          Forge's Card#mayPlay lets play it from there
                          (Courser: a land only). Absent when there is none
                          to show; a viewer not allowed to see a top card is
                          sent nothing of it, and its id is in no other key.
                          Spec 0245: not the top card of a library that is
                          only being searched (a search is its own window)
                          (HiddenIds counts the list as part of the board)
snapshot.knownTop         spec 0103, item 4: the cards THIS viewer put on top
                          of its own library in an order it chose (Brainstorm's
                          put back, a scry or surveil kept on top, a look-and-
                          reorder), top first, still exactly its library's top
                          cards. Kept by the worker from the player's own
                          answers (KnownTops, like SeenHands: Forge does not
                          remember it), so it is the HID-002 exception
                          (docs/game/MATCH_STATE_VISIBILITY.md). Sent in the owner's own
                          snapshot only -- never another seat's, never the
                          public view's. Each card described as shown to its
                          owner, under a stand-in id "known:SEAT:I" (never the
                          card's own; HiddenIds). The top known card leaving
                          (a draw, a mill) pops it; another known card
                          leaving, any other card moved into or within that
                          library, or a shuffle, clears it. Absent when nothing is known
players[i].thisTurn       specs 0103 (item 5) and 0252: what this player did
                          this turn: {spells, drawn (how many cards, never
                          which), landPlayed, lifeGained, lifeLost, attacked,
                          leftBattlefield (a permanent it controlled), crime}
                          -- Forge's own counts (Player#getSpellsCastThisTurn
                          and the like). Public, to every viewer. No mana
                          spent (Forge keeps none per player; spec 0103
                          Decided 3)
player.mulligans          how many times the player has mulliganed, for every
                          viewer (public, as in paper Magic; Phase 9 W-15)
card.ringBearer           true on the Ring-bearer, for every viewer
card.manaCost             the printed mana cost of the face that is up
                          ("{1}{R}"); a stack entry has its own
card.counterFrom          spec 0045: where its counters came from, oldest
                          first; absent when not known
card.states.harnessed     true on a harnessed permanent
card.states.protector     on a battle, the seat that protects it
card.states.onceOnly      its once-only abilities, [{kind "exhaust" |
                          "powerUp", text, used}]; absent until one is used
card.pairedWith           spec 0111: on a soulbond-paired permanent, its
                          partner's id ("card:N", the snapshot's own id,
                          PROTO-001), from Forge's current pair
                          (Card#getPairedWith; CardFacts#pairedWith),
                          only while both cards are on the battlefield and
                          phased in; both cards carry it, each naming the
                          other. Absent when unpaired. Public, the same for
                          both seats and the public view, face down or not
                          (an id is not an identity: the page names the
                          partner as the viewer may know it)
card.phasedOut            spec 0080: true on a phased-out permanent, which is
                          now sent (Forge's plain battlefield list leaves it
                          out, and the page drew it exiled); it stays in its
                          place, treated as though it doesn't exist. Public
card.shields              spec 0080: the regeneration shields waiting on a
                          permanent (Forge's Card#getShieldCount: made by a
                          Regenerate ability, used by a destroy, gone at
                          cleanup); absent when none. Public
card.indestructible       spec 0080: true while the permanent has
                          indestructible (Forge's keyword, as it applies
                          now). Public
card.preventNext          spec 0101: "prevent the next N damage" waiting on
                          the permanent (Forge's total,
                          GameEntityView#getPreventNextDamage); absent when
                          none. Also on players[i]. Public
players[i].controlledBy   spec 0102, item 2: another player controls this one
                          now (Mindslaver; Forge's
                          Player#getControllingPlayer): that seat; absent
                          otherwise, and for a control that lasts only for
                          one search (Opposition Agent, spec 0236). Public
players[i].controlledFrom spec 0102, item 2: with controlledBy, the card that
                          made it so ("card:N", where it lies now); stripped
                          like any id of a card the viewer cannot see now
                          (HiddenIds). Public
card.gained               spec 0085: on the battlefield, the keywords it has
                          that its face does not print (Forge's titles, as
                          `keywords` sends them: Run Amok's "Trample", Heroic
                          Intervention's "Hexproof", Mother of Runes'
                          "Protection from red"); absent when none. Only for a
                          card the viewer may identify. Public
card.givenBy              spec 0182: on the battlefield, which other card gives
                          it what, read from Forge's own records (never
                          guessed): [{id, name?, attached?, keywords?, power?,
                          toughness?}] -- Rancor: {"id":"card:34","name":
                          "Rancor","attached":true,"keywords":["Trample"],
                          "power":2}. `attached` when the source is the Aura or
                          Equipment on this card; `keywords` are Forge's titles
                          as `gained` sends them; power and toughness are what
                          that source adds. A resolved pump (Giant Growth), the
                          card's own abilities and its keyword counters name no
                          source. A source in a hand or a library is left out;
                          a face-down one has no name. Absent when none.
                          About 60-75 bytes a source; a card field, so the
                          per-card update sends it only when it changes. Public
card.unblockable          spec 0085: true while a "can't be blocked" it was
                          given applies to it (a CantBlockBy static naming no
                          blocker, not the card's own printed ability:
                          Distortion Strike, Rogue's Passage). Public
card.hasty                spec 0178: on a creature on the battlefield, true
                          only on the turn haste matters (it came under its
                          controller's control this turn and is not sick
                          because of haste); absent otherwise. Public
player.states             spec 0185: the plate's player states, absent when
                          none: [{kind, n?, what?, from?, how?, until?, says?}]; kind
                          is hexproof|shroud|protection (the keyword is on the
                          player now), cantLose (a "can't happen" replacement
                          stops the loss), lifeCantChange (a CantChangeLife
                          static applies), and (spec 0213) speed (n: the
                          player's speed, 1-4, sent only once above 0; no
                          from), extraLand (n: the extra land plays each turn,
                          Player#getMaxLandPlays - 1; what "any" with no n for
                          unlimited; from: the AdjustLandPlays static's card)
                          or noMaxHand (an unlimited SetMaxHandSize; from its
                          card); what: protection's "from ..."
                          ("everything"); from: the name of the card the game
                          links to it (the static's or replacement's card, or
                          the card that made Forge's effect), only when that
                          card is face up in a public zone, never guessed (a
                          pump on a player has none); how, only with from:
                          while (its permanent stays) | eot | nextTurn (until
                          seat `until`'s next turn) | game. Public
                          Spec 0252 adds the rules on a player: cantGainLife;
                          cantCast (what: none for every spell, its card types
                          "creature", "noncreature", "instant,sorcery", or
                          "some" when only the card's own condition tells
                          which, its words then in `says`, sent only with
                          from); castLimit and drawLimit (n a turn; castLimit
                          may have a what); cantPlayLands; skipTurn (n turns);
                          skipStep (what: untap, upkeep, draw, main phase,
                          combat or end step); handLimit (a maximum hand size
                          n under seven); extraTurn (n waiting); preventAll
                          (what: none for all damage to the player, else
                          combat or noncombat)
card.states               spec 0186: on the battlefield (not phased out), the
                          states the game holds, each key absent when false,
                          the object absent when none: cantAttack, cantBlock,
                          mustAttack, lure ("all" | "able" | "one" | "two" |
                          "by"), goadedBy [seat], detained, exerted, noUntap
                          ("next" | "always", only while tapped and not
                          exerted), borrowed {until: [the effect's own
                          LoseControl words, or "Static"], from: card name},
                          both optional and set only from an effect seen
                          resolving or a lasting effect whose source is face
                          up (never guessed), monstrous, renowned, suspected,
                          saddled, leaves {at: "end", to: "exile" | "hand" |
                          "sacrifice"}; for a card the viewer may identify,
                          also classLevel, chosenColors, chosenType. Public
                          (rules-visible states); a face-down card the viewer
                          may not identify sends only the public ones. A card
                          field, so the per-card update sends it only on
                          change; 16-54 bytes measured.
                          Spec 0213 adds: mustBlock {attackers?: ["card:N"],
                          from?, each?: true} -- the attackers it must block
                          this turn if able (Card#getMustBlockCards, Hunt
                          Down; cleared at cleanup), from only when an effect
                          was seen resolving with a MustBlock part, each when a
                          static makes it block each combat (Spirespine).
                          Public: sent for a face-down card too (under 64
                          bytes). For a card the viewer may identify, also
                          perpetual [{kind, ...}] -- Card#getPerpetual, oldest
                          first, kind pt|basePt (power, toughness) |keywords
                          (add, remove, removeAll) |colors (colors, also)
                          |types (add, remove) |cost|incorporate (cost)
                          |abilities|other, each with from when its effect was
                          seen resolving (Davriel's Withering); it stays with
                          the card in every zone, drawn on the battlefield --
                          and changed {words: [{was, now}], from?, how?} -- a
                          text change's replaced words its text says (Mind
                          Bend; none on a card with no such word), from/how
                          only when the effect was seen resolving and the
                          words are still those
card.lostAbilities        spec 0085: on a creature, true while Forge has
                          removed all its abilities (Humility, Turn to Frog:
                          a "remove all" keyword change). Public
card.holds                spec 0085: the exiled cards this permanent holds,
                          ["card:N"], each in `exile` (named there as the
                          viewer may know it: a Hideaway card is face down to
                          the other player), as the game links them: exiled
                          until it leaves (Banishing Light), imprinted (Chrome
                          Mox), or moved there by its own ability from
                          anywhere but a graveyard (Oblivion Ring, Fiend
                          Hunter, Hideaway). Bojuka Bog's graveyard and a
                          spell's delve are not held. Public
card.copy                 spec 0079: true on a permanent that is a copy (a
                          Clone, a token copy: Cackling Counterpart), for
                          every viewer who may identify it (copiable values
                          are public)
card.copyOf               spec 0079: the card it copied, "card:N" -- Forge's
                          clone state's origin, or a token copy's making
                          ability's target as it entered; stripped (HiddenIds)
                          while that card is in a zone this viewer cannot see
card.artOwner             spec 0079: a copy's seat whose deck has the copied
                          card's picture, when not its own owner (the server
                          looks the picture up there; a token copy wears the
                          copied card's picture before any token picture)
card.prepared             spec 0082: on a creature that is prepared, its
                          prepared spell, "card:N" (Forge's
                          Card#getPreparedSpell); the spell waits face up in
                          its owner's exile, `copy` with `copyOf` the
                          creature, and stays a copy of it while it is cast
                          (`casting`) -- the link is kept by the worker, as
                          Forge unlinks it the moment the copy is cast.
                          Public. A cast copy (a prepared spell, a "cast a
                          copy") is a token spell: off the stack into a
                          graveyard it ceases to exist, a move to "nowhere"
action.cards[].toSaid     spec 0079: in a fizzle report, where a card the
                          spell aimed at is now, in the reader's words ("in
                          Bob's hand"); only while the reader may see it
card.locked               spec 0083 (15 A): on a Room on the battlefield, the
                          names of its doors still locked (Forge's
                          Card#getLockedRoomNames); absent when both are
                          open. Public. Its `faces` name the whole card, then
                          each door
card.basePower,           a creature's power and toughness before counters
card.baseToughness        and effects (Phase 9 W-19: "printed 2/3, now 4/5")
card.dies                 spec 0243 (Decision 106, S8 D): {at, left} on a
                          creature whose lethal damage is counted from its
                          power (Zilortha, Strength Incarnate) and whose power
                          and toughness differ: the damage it dies at, and what
                          is left to deal (absent: it can't be destroyed).
                          Public, as her ability is
card.exiledBy             in exile: the name of the card that exiled it, for
                          every viewer who may identify the card (W-18)
card.playable             in exile: true when THIS viewer may play it from
                          there (Light Up the Stage); only in their snapshot
card.uses                 spec 0087: in a graveyard or an exile, who may
                          still use it from there and how: [{seat, how}],
                          `how` "cast" (a spell or a land: flashback,
                          escape, jump-start, an adventure, foretell, plot,
                          any "you may play it" -- Light Up the Stage,
                          Gonti's or Hostage Taker's card in the other
                          player's pile), "ability" (only an ability from
                          there: Unearth, Scavenge, Embalm, Encore)
                          or "suspended" (counting down, not playable; also
                          at 0 while its "cast it" trigger waits). From
                          Forge's Player#getCardsActivatableInExternalZones,
                          kept where Forge's zone check lets a spell or
                          ability be used from there or an effect lets that
                          player play it (a card that may only be looked at,
                          a Hideaway card, has none), plus suspended and
                          plotted cards. Timing and mana are not asked.
                          Every viewer is told (public); for a card the
                          viewer may NOT identify, only the public reasons
                          count (an effect lets that player play it, it is
                          foretold or plotted), whatever the card is, and
                          `how` is "cast" (or "suspended": a suspended card
                          is face up) -- so whether it stands in
                          a fan never says what it is. Absent: no one may
card.foretold             spec 0087: in exile, foretold (public; Forge's
                          CardView carries it to every client). The card is
                          face down to the other player
card.plotted              spec 0087: in exile, plotted (public)
card.sector               Un-sets: a creature's sector (Alpha, Beta, Gamma), for
                          every viewer -- set while a "space sculptor" is out
card.sprocket             Un-sets: the sprocket (1-3) a Contraption is on, for
                          every viewer
card.costNow,             spec 0058, item 2: on a card in the viewer's OWN
card.costWhy              hand, on every snapshot, when casting it costs
                          something other than printed right now -- Forge's
                          own test-mode reckoning ("{1}{R}") and why
                          ("Costs {1} less (Goblin Warchief)"; the cards are
                          those whose cost changes Forge applies; unnamed
                          if that cannot be asked). Not for an X cost, nor
                          for convoke, improvise or delve
card.merged               spec 0058, item 8: a mutated creature's cards, top
                          first: [{id, name (its own), known, seat, owner,
                          printing?, token?, art?}] -- public; each wears
                          its own picture
decision.arrange.sources  spec 0058, item 8, on orderSimultaneousAbilities
                          for a mutated creature: by option id, {card (one
                          of its `merged`), name, place "top"|"underneath",
                          says (the ability's effect)}
```

Spec 0086 adds two `action` reports. At the start of an extra turn (Forge's
Player#isExtraTurn; the card that gave it is the one whose AddTurn effect
resolved for that player, newest first), to every player but the one who
played that card (its activating player; 0086 Amendment 4): "Extra turn: this
is Alice's turn again." to Bob, `source` the card
(Time Warp) and the card in `cards` where it is now. When a player completes
a dungeon (Player#getCompletedDungeons grew), to the other player only:
"Alice completed Tomb of Annihilation.", `source` the dungeon, no cards, and
`marks` [{kind: "dungeon", dungeon: "Tomb of Annihilation"}] (its map is the
picture).

Spec 0089 adds one more. When a combat phase begins and the turn has had one
already (Forge's PhaseHandler#getNumCombat), to every player but the one who
played the card that gave it (0089 Amendment 1): "Extra combat: Alice attacks
again." to Bob (a player given a combat or turn by someone else reads "you
attack again." / "your turn again."), `source`
the card whose AddPhase effect adding a combat resolved for that player,
newest first (Aurelia, the Warleader; Relentless Assault), that card in
`cards` where it is now. An Aura's umbra armor destroyed instead of its
creature is told as `survived` "umbra" only, with no report (its spec 0089
report was removed 2026-11-18, owner: no survive look gets a report window).

Values Forge tells a player (its notifyOfValue) are no notice since spec
0075: a die roll is `rolls` (its tumbling window, on both boards), a
choice the other player's `action` report, a coin flip both players'
("Alice flipped a coin and won." / "You flipped a coin and won.", a coin in
`marks`); the player who chose is told nothing.
A reveal shown in the report window (`reveal`, `action`) is no "Looking
at ..." notice either; since spec 0097 (item 9) a reveal with no window
(before a game has begun) is only logged by the worker, never a notice
(corrected 2026-11-18; Reveals.java, `tellRevealed`).
Spec 0083 (17): a card revealed from an opening hand before the game
began (Chancellor of the Annex) is the other player's `reveal`, with `by`,
`source` (the card) and `said` ("Bob revealed Chancellor of the Annex from
their opening hand."); it lasts through the first turn. Spec 0207 (Phase
12 Decision 76): a card that specialized, flipped or was turned face up
(the engine's "Transformed cards in" reveal, never shown to the player
who did it) is the other player's `reveal` with `by`, `source` (the card
as it was, or the face-up card's name), `said` ("Skanos, Dragon Vassal
specialized into Skanos, White Dragon Vassal.", "Bushi Tenderfoot flipped
into Kenzo the Hardhearted.", "A face-down card was turned face up:
Grizzly Bears."), the chosen colour's plate in `marks` for a Specialize
card, and no card `to` (nothing moved). Identical
replacement effects applied without a question (two Leylines of the Void)
are no notice ("they do the same thing here...") but `pulse`: {key
"pulse:N", cards ["card:N", ...]}, their permanents face up on the
battlefield, which the page pulses gold once per key. Public.

## What the board is told (Phase 7, §7.61)

Added 2026-10-21, each read from Forge, per viewer, checked by
`scripts/lab/check-board-data.py` (Mechanics Lab):

```text
prioritySeat        B1  the seat holding priority now (Forge's priority
                        player); on your own turn often not activeSeat
player.manaPool     B6  floating mana by colour, {"R": 1}; absent when
                        the pool is empty. Public.
player.manaFrom         spec 0086 (Amendment 1): the same mana by colour
                        AND the card that made it, in the pool's order,
                        [{colour, from: "card:N", n}] -- Forge's own record
                        (Mana#getSourceCard): a Swamp's black is one run of
                        1, Dark Ritual's three one run of 3. `from` absent
                        when Forge names no card, or stripped (HiddenIds)
                        when that card is in a zone this viewer cannot see.
                        Present only with manaPool. Public
player.commandIds       spec 0086: one "card:N" per `command` entry, in
                        order -- a dungeon's room trigger and an emblem's
                        trigger name that id as their stack `source`, so
                        each rises from its map card or tile. Public
emblems                 spec 0086 (8): every emblem in a command zone, with
                        the card that made it (Forge's
                        Card#getEffectSource): [{id (the emblem, as in
                        commandIds), seat, from "card:N", name, owner,
                        printing?, known}] -- the maker's name, owner and
                        printing so the server puts that card's picture
                        (and art crop) on the entry, as on any card
                        (MatchArt). `known: false` and no from, name,
                        owner or printing (only {id, seat, known}) when
                        Forge does not know the maker or it is face down.
                        Absent
                        when there are none. Public
stack[]             B2  per entry, besides id and description:
                        source      "card:N", the card it came from
                        name        as this viewer may know it ("Face-down"
                                    for a face-down spell it may not identify)
                        rulesText   spec 0230: a spell's words, as card.rulesText
                                    (not on an ability or trigger, nor a hidden
                                    spell); flipped as card.flipped; whole as
                                    card.whole (server only, never sent on)
                        controller  seat that cast or activated it
                        kind        "spell" | "ability" | "trigger"
                    B3  targets     [{object: "card:N"} | {object: "stack:N"} |
                                    {player: seat}], through every part of
                                    the spell; a spell targeted on the stack
                                    is named as its stack entry
                        copy        spec 0079: true on a copy of a spell (Fork's,
                                    a storm copy); copyOf "stack:N", the entry
                                    it copies while that is on the stack;
                                    artOwner as for a card (Fork of Bob's Bolt).
                                    Spec 0082: also on a copy of an ability
                                    (Strionic Resonator's copy of a trigger;
                                    copyOf by Forge's CR 707.10b link) and on
                                    a copy that was cast (a prepared spell:
                                    no copyOf)
                        group       spec 0082: on a copy put onto the stack,
                                    the batch it was made in ("copies:N":
                                    storm's four, Fork's one), stable while
                                    it lasts; copyingId "copying:N", the id
                                    it had in `copying` on its way
                        splitSecond spec 0083 (18 B): true on a spell with
                                    split second (the keyword Forge's
                                    isSplitSecondOnStack reads)
                        from        spec 0086 (Amendment 1): "monarch" or
                                    "initiative" on a trigger that is that
                                    designation's own (the effect card Forge
                                    keeps for it: the monarch's end-step
                                    draw, the initiative's venture); the
                                    page raises it from the crown or token
                        ward        spec 0101: true on a ward trigger
                                    (Forge's keyword origin, Keyword.WARD)
                        rest        spec 0105: {ms, arriveMs} on the TOP entry
                                    alone, while the game holds the pass that
                                    lets it resolve because nobody was asked
                                    about it (StackRests): the worker waits
                                    `ms` after this board (`arriveMs` of it is
                                    the allowance for the card to reach the
                                    stack on the slowest screen: 3400 a cast
                                    spell, 700 an ability, trigger or copy, 0
                                    in a run; `ms` 5900 / 3200 / 800). The
                                    same on every seat's board and the public
                                    view; no card, reason or seat. Presentation
                                    only (PROTO-007): the page draws its ring;
                                    the entry leaves with the next board
                        cantBeCountered spec 0083: true on a spell Forge's
                                    Spell#isCounterableBy says no counterspell
                                    can counter (Abrupt Decay). splitSecond and
                                    cantBeCountered only for a spell this
                                    viewer may identify
                        description is "Face-down spell" when its source
                                    is a face-down card this viewer may not
                                    identify (it began with the card's name)
                        Spec 0100 -- what its caster chose, announced as
                        it was cast (CR 601.2b-c), so public; only on a
                        spell (copies too, in `copying`), and never for one
                        this viewer may not identify (a face-down spell):
                        x           the X paid (SpellAbility#getXManaCostPaid),
                                    when its cost has X
                        modes       [{text, chosen}], every mode of a modal
                                    spell in printed order (its "Choices"),
                                    chosen = chained onto it as Forge's
                                    CharmEffect#chainAbilities does
                        extra       ["kicked" | "overloaded" | "evoked" |
                                    "entwined" | "escalated", ...]; escalated
                                    = the keyword Escalate and more than one
                                    mode chosen (Forge has no isEscalate)
                        kicks       multikicker's count, when kicked
                        hits        an overloaded spell: ["card:N", ...], the
                                    permanents its overloaded effect's own
                                    `Defined` filter affects now, asked each
                                    snapshot (none when the filter has X)
                        targets[].amount  divided damage: the share the
                                    caster chose for that target
                                    (TargetChoices#getDividedValue), only for
                                    a spell divided as its caster chooses (Arc
                                    Lightning, not Fireball's even split)
                        All optional: an older worker sends none.
copying             spec 0082: the copies on their way onto the stack
                        (storm's, Fork's, a Resonator's), shaped as stack
                        entries, top first: id "copying:N", source, name,
                        controller, kind, copy, copyOf, group, targets (none
                        while they are being chosen), and `aiming: true` on
                        the one being asked "new target?". Each is listed
                        while it is asked and while Forge holds it (its
                        frozen stack) until its maker has resolved; then it
                        is on the stack with the same group. A copy put
                        onto the stack is never in `casting` (it is not
                        cast). Absent when there are none. Public
combat              B4  while there is one: attackers [{id, target:
                        {player: seat} | {object: "card:N"}}],
                        blocks [{blocker, attacker}] -- Forge's record
damage              B13 damage dealt since the last round, ONE combat
                        damage step or one spell: {key, hits: [{source,
                        target, amount}]}; a new key is a new wave. A
                        combat step sends the board even when nobody is
                        asked anything, so first strike and regular
                        damage are always separate waves.
                        Phase 10 A-13 (2026-11-06): a hit carries
                        `deathtouch: true` when Forge marked it so; the
                        wave a combat damage step dealt adds
                          combat  "first-strike" | "regular"
                          fights  [{attacker, defender: {player} |
                                  {object}, blockers: [...]}] -- Forge's
                                  combat as the step began, the dead
                                  included, blockers in damage order
                          gains   [{player, amount, source?}] -- life
                                  gained as it was dealt (lifelink); the
                                  source only when the gain is exactly
                                  what that source dealt
                        Combat damage to a planeswalker or battle that is
                        not a creature is read from Forge's damage
                        history (Forge sends no event for it). All public.
                        Spec 0077 (2026-11-12): a hit on a player carries
                        `infect: true` when Forge marked it infect -- it
                        gave poison counters, not life (CR 120.3b); before
                        0077 the flag was dropped and the page took it for
                        life damage.
                        Spec 0080 (2026-11-12): damage a prevention effect
                        stopped (Fog, Holy Day, protection from a colour,
                        "prevent the next N") is a hit of its own, {source,
                        target, amount: 0, prevented: N} -- its would-be
                        amount less what got through, where it would have
                        landed in the wave; a wave is sent even when ALL
                        of it was prevented (before 0080, none was, and no
                        fight played). Read as Forge asks a controller
                        which damage replacement to apply (reflective:
                        Survivors.DAMAGE_LIST, VEND-004).
                        Spec 0101: such a hit carries `by` "shield" when a
                        shield counter stopped it, "prevent-next" when a
                        "prevent the next N" shield did.
                        Spec 0084 (2026-11-13): the damage of a fight or
                        bite spell or ability (Prey Upon: Forge's Fight
                        effect; Ram Through: a DealDamage whose damage
                        source is another creature) adds `fight: true`
                        and `fights` in the combat step's shape -- a
                        fight {attacker, defender: {object}, blockers:
                        [defender]} (both strike), a bite with blockers []
                        (only the biter strikes). Never with `combat`.
life                    spec 0077: every change to a player's life or
                        poison since the last round, in the order Forge
                        made them: {key: "life:REV", changes: [{player,
                        kind, amount, source?, combat?}]}; a new key is a
                        new round
                          kind    "damage" (Forge reported the hit before
                                  the life it took), "loss" (any other life
                                  lost: Sign in Blood, Gray Merchant, paying
                                  life), "gain", "poison" (counters given:
                                  infect, toxic; a removal is not told).
                                  An infect hit is never "damage"
                          amount  above 0
                          source  "card:N": the damage's source; a
                                  lifelink gain's source; a combat step's
                                  poison when one card gave it all (Forge
                                  gives it in one go, after the hits);
                                  otherwise the card whose spell or ability
                                  was resolving. Absent when not known, and
                                  removed per seat when the card is by then
                                  in a zone that seat cannot see
                                  (HiddenIds, HID-001)
                          combat  true for a combat damage step's (the page
                                  plays those with the fights)
                        Sent to every seat and the public view (life and
                        poison are public).
card.enteredAt      B11 Forge's game timestamp: arrival order
card.token          B12 true on a token
```

On every question's options (DECISION_REQUEST):

```text
option.objectId     B5  what the option is about: "card:N", "stack:N"
                        or "player:SEAT" -- so a board answers by
                        clicking the object. The worker derives it from
                        its own option ids; a client never parses an
                        actionId. Players by SEAT: Forge's number in
                        "target:player:0" is not a seat. Several options
                        may share an object (a card's abilities).
option.payable      B8  false when Forge says the option cannot be paid
                        right now (its mana solver in test mode, plus
                        every other cost part); absent otherwise. Shown
                        dimmed, still choosable (§7.54): Forge refuses
                        an unpayable choice, as before.
option.fight        0107 a "Change split" option ("split:card:N", label
                        "Change split"): on the attacking player's own
                        priority question at declare blockers, one per
                        blocked attacker with trample whose damage beats
                        its blockers' total lethal. The fight it changes,
                        in the damage question's `arrange.damage` shape
                        ({damage, attacker, blockers [{card, lethal}],
                        trample}), plus `usual` {blockers [n...], player n}:
                        the split made for the player at damage when they
                        don't change it. No `objectId` (the board draws it
                        as its own button under `attacker`). Chosen, the
                        damage question is asked at once (as at damage,
                        one point at a time); the answer is kept by the
                        worker for damage and the same priority question
                        comes again. It reaches the asked seat only, like
                        every question, and never any board.
```

- `card.makes`: on a land, the mana its own abilities make now, in the order W U B R G C (Blood
  Moon's Hallowed Fountain makes R); public. It is absent for a land with no mana ability and
  for mana Forge works out only when it is made: never a guess from the name or type.
- `casting` is only there while a payment question is open. A spell with nothing to pay
  (Memnite, a free cast from exile) is first seen on the stack, so where it came from is read
  from its move to the stack.
- A suspended card cast at 0 leaves exile one board before its spell is on the stack; for that
  board it is in no list, only in `moves`.


## Only what changed (Phase 11 P11-D4, spec 0117, 2026-11-23)

The match socket `/ws/matches/{id}?deltas=1`: the page says it takes deltas
(a format choice, nothing else; no `protocolVersion` bump). Without it (an
older page, a tool, a test), every board is a whole `MATCH_SNAPSHOT`, exactly
as after P11-D3. With it, each board after the connection's first is sent as
what changed since the board THIS connection was last sent:

```text
MATCH_DELTA   server -> browser, flat (envelope + these fields)
  gameEpoch   the game it belongs to (a new game is always a whole board)
  from        stateRevision of the board this connection was last sent (the base)
  to          stateRevision of the board it makes
  set?        {key: value}   top-level keys whose value changed (or appeared), whole
  unset?      [key]          top-level keys the new board no longer has
  lists?      {key: {put?: [item], drop?: [key], order?: [key]}}
              a top-level list whose entries, old and new, are all objects with a
              unique `id` (the zones, the stack) or, with no `id`, a unique `seat`
              (`players`), patched by item: `put` each item new or changed, whole,
              in the new order; `drop` the keys of items gone; `order` every key in
              the new order, only when it is not "the kept items in their old
              order, then the new ones in put's order". Any other list goes whole
              in `set`.
  kept? payments? rolls?   P11-D3's history, exactly as on a board
  whole?      TEST ONLY (PROXIC_TEST_DELTA_CHECK): the full board, to compare

MATCH_RESYNC  browser -> server: {have?: {gameEpoch, stateRevision}}
```

- Nothing finer than one item: a changed card goes whole. Two values are equal
  when their JSON is equal, ignoring key order. The rule knows keys, lists and
  ids, never cards (ARCH-005): server `BoardDelta.kt`, page `delta.ts`, Lab
  gate `scripts/traces/check-deltas.py`, held together by `fixtures/delta/`.
- The page applies a delta only when the base it holds (the last whole board
  it took, as sent; `MATCH_STEP` never changes it) has that `gameEpoch` and
  `stateRevision` = `from`. Revisions rise but are not consecutive for a seat,
  so "follows" means "builds on what I have", never "to = from + 1". Whatever
  the delta does not name is the base's own object.
- A whole `MATCH_SNAPSHOT` goes instead on a connection's first board (join,
  reconnect, reload, second tab, a spectator arriving), a new game
  (`gameEpoch`), every new turn (the checkpoint: its history lists whole too),
  a `MATCH_RESYNC`, a delta no shorter than the board, and whenever deltas are
  off. A board older than the base goes whole and is not remembered. The page
  takes a full board at any time.
- `MATCH_RESYNC`: a delta that does not fit (only ever a bug) makes the page
  ask once and drop deltas until a full board comes; with none in 3 s it
  closes the socket and the reconnect brings one. The server reads nothing
  from it but that it came on this connection (`have` is logged, as numbers,
  never acted on: §6.100), forgets the connection's memory and answers as to
  a new connection without the hello: the stored board whole with the whole
  play log, the pending question, `MATCH_ASKING`. At most one a second; each
  is logged ("asked for a full board (had e/r, sent e/r)").
- Hidden information (P11-R4): a delta is made from the connection's own last
  board and its new one only, so every id it names is in one of them.
- Switches: `PROXIC_MATCH_DELTAS` and `PROXIC_SPECTATOR_DELTAS` (both default
  true, the second since spec 0246) are production settings; both off mean
  today's whole boards. `PROXIC_TEST_DELTA_CHECK=true` (TEST ONLY: the local
  and CI overrides; `scripts/records/check-test-switch.py` keeps it out of the
  production files) adds `whole` to every delta; the page compares it with
  what it rebuilt and logs `DELTA_MISMATCH` on a difference, which fails any
  browser test (`frontend/e2e/match-helpers.ts`).

## A connection that falls behind (Phase 11 P11-D6, spec 0119, 2026-11-26)

Each match connection (players' and spectators') has its own queue on the
server: whatever the game says is put in it at once, and the connection's own
coroutine sends it in order, each board through the connection's stream (the
D3/D4 memory above moves only as a board actually leaves). So no page's socket
ever holds up the game or another page.

```text
(close 4002 "behind")   server -> browser: this connection's oldest message
                        waited more than 10 s to go out (or 1,000 waited at
                        once); nothing more is sent on it
```

- Nothing else on the wire changes: no new message, no `protocolVersion` bump.
  The lobby's connections close the same way for the same reason (spec 0236).
  The page treats 4002 as any lost connection (not 1008): it reconnects
  (`MATCH_RECONNECT_DELAYS`) and its new connection's first board is whole.
- If even the close cannot be written within 2 s (a page that stopped
  reading), the server ends the connection without it; the page sees a
  dropped connection (1006) and reconnects the same way.
- Logged as `match <id>: connection <c> fell behind (<n> waiting, the oldest
  for <ms> ms): closed`, and every connection's close line says how its queue
  went (`queue: most waiting <n>, longest wait <ms> ms`).

## Catch-up after a stall (Phase 11 P11-D6, spec 0119, 2026-11-26)

A page whose line stalls (open, but nothing gets through) or drops and comes
back is caught up on the moments it missed instead of jumping to now.

```text
MATCH_SNAPSHOT, MATCH_DELTA, MATCH_STEP
              + sentAt          server -> browser: when this board or step was
                                FIRST sent to the seat (ms, the server's clock);
                                kept with it, so a board resent on a resume
                                carries the time it really happened
MATCH_BEAT    gameEpoch?, stateRevision?
                                server -> browser (players only): nothing else
                                was sent on this connection for 2 s; the board
                                this connection was sent last (absent before one)
/ws/matches/{matchId}?deltas=1&resume=<gameEpoch>.<stateRevision>
                                browser -> server, on a RECONNECT only: the
                                board the page holds (its delta base)
MATCH_CATCHUP from {gameEpoch, stateRevision}, count
                                server -> browser: the next `count` board and
                                step messages are the ones missed after `from`,
                                oldest first, each with its own sentAt
CAUGHT_UP     (nothing)         browser -> server: the page's table is live
                                again (spec 0120's resume rule reads it; a
                                fresh page sends it once its first board is
                                in); no reply
```

- **Late.** The page keeps `skew` = the smallest (arrival - sentAt) over the
  connection, reset on each new connection. A board whose (arrival -
  sentAt) - skew is over 1,500 ms is late, and joins the catch-up instead of
  being drawn at once. A time, no card and no seat.
- **The beat** keeps a quiet line audible: the page's silence check (5 s with
  nothing heard marks the connection stalled, "Reconnecting to the game…"
  after its 1.5 s settle; 10 s closes it, `4001` "silent", and comes back
  with `resume`) never fires on a healthy quiet game. The check starts only
  once the connection has been heard beating (a spectator's connection,
  which is not sent beats, and an older server's are never judged), and a
  check that runs more than 2 s late (a hidden or frozen tab's timer) judges
  nothing. Giving up, the page treats the line as gone at once: it does not
  wait for a frozen line's close. The page
  does not answer the beat; a beat naming a board newer than the one the page
  holds (a board lost on the way) makes it ask for the whole board
  (`MATCH_RESYNC`); the same or an older one is nothing.
- **Resume.** The server keeps each seat's last 40 boards and the steps
  between them as they were sent (`SeatReplay.kt`), and the public view's.
  A player connection whose address names `resume=e.r`:
  - a kept board of this seat with newer messages after it: `MATCH_HELLO`,
    `MATCH_CATCHUP`, those messages (the first board whole: a new
    connection has no base; then deltas), then the question and
    `MATCH_ASKING` as on any connection;
  - this seat's newest board: `MATCH_HELLO`, the question, `MATCH_ASKING`,
    no board at all (the page sends `CAUGHT_UP` at once);
  - anything else (older than the kept boards, another game, a number this
    seat was never sent, malformed): today's whole board with the whole
    play log (the page goes straight to now).
  The numbers only ever choose among the seat's OWN kept boards (§6.100;
  the seat is the session's): a wrong one costs the page a whole board.
- A fresh page (a load or a refresh) never sends `resume`.
- Spectators: the same, from the public view's kept boards, only while
  `PROXIC_SPECTATOR_CATCHUP` is on (default off, owner decision 2).
- No `protocolVersion` bump: an older page ignores `sentAt`, `MATCH_BEAT` and
  `MATCH_CATCHUP` and never sends `resume` or `CAUGHT_UP`.

## The game pauses while a player's connection is down (Phase 11, spec 0120, 2026-11-27)

A player's game connection that drops pauses the game for everyone: nobody
moves until the player is back and caught up (owner 2026-11-26; Amendment 2
2026-11-27, which withdrew Amendment 1: a tab that is hidden or frozen counts
as connected while its connection is open, since the browser answers its
pings; only a connection that really drops pauses the game).

```text
(pings)       server -> browser, PLAYERS' match connections only: a WebSocket
              ping every 2 s; no pong 5 s after it closes the connection
              (Limits.MATCH_PING_MS, MATCH_PONG_WAIT_MS). Answered by the
              browser itself, never by the page's script. Spectators and the
              lobby keep 15 s / 30 s.
MATCH_PAUSED  seat, since, awayAt, now, endNow?, back?
              server -> every page of the match (players and spectators), and
              on every new connection right after MATCH_HELLO while it lasts:
              `seat` dropped at `since` (ms, the server's clock; `now` is the
              server's clock as it was sent, for the page to turn the times
              into its own); "End the game" opens at `awayAt` (the drop plus
              the away setting, or sooner once the seat's paused time this
              game reaches it: the budget); `endNow`: already; `back`: the
              seat has a connection again and is catching up (sent again then)
MATCH_RESUMED seat     server -> every page: `seat` is back, the game goes on
DECISION_REFUSED reason PAUSED
              server -> only the user who answered: the game is paused; the
              question stays and can be answered once it goes on
HOLD / GO     server -> worker (no seat named): the game is paused / goes on;
              only Arena's own waits stop (the not-asked pass, the passed
              step's 400 ms, the stack's rest), and run again in full after GO
```

- **A seat drops** when its user has no open player connection to the match
  (the last tab closed, a refresh, the ping timeout). Two tabs: either one
  open keeps it. A seat that never connected never drops. Spectators never
  count. The server pauses at once (`SeatLinks.kt`, `MatchPauses.kt`).
- **Refused first.** `LiveMatch.answer` refuses with `PAUSED` before every
  other check and before the one-forward-per-question claim, so an answer
  read before the drop was forwarded once and one read after is refused,
  never both. `DECISION_SEARCH`, `CONCEDE`, `REPORTS_CLOSED`, `END_FOR_AWAY`
  and chat stay allowed.
- **The game goes on** when every dropped seat has a connection again whose
  page said `CAUGHT_UP` at least 2 s ago (and is itself at least 2 s old),
  or that is 8 s old (a cap); then `GO` and `MATCH_RESUMED`. A fresh page (a
  load, a refresh) sends `CAUGHT_UP` once its first board is in.
- **The away clock** (`END_FOR_AWAY`, spec 0054) counts from the game
  connection's drop, no longer the lobby's presence: refused (`NOT_AWAY`)
  until `awayAt`.
- Hidden information: a seat number and server times only; who dropped was
  public already. `HOLD`/`GO` name nobody. `PAUSED` goes only to whoever
  answered.
- No `protocolVersion` bump: an older page ignores both messages (its
  answers are still refused).

## The game's connection, started early (Phase 11 P11-E12, spec 0122, 2026-11-27)

A page load of `/game` or `/watch/<room>` opens its game connection beside
"who am I", before the page knows its game, at an address the server
resolves. Nothing else on the wire changes: no new message, no
`protocolVersion` bump.

```text
/ws/matches/current?deltas=1        browser -> server, a page load of /game: the
                                    game this user is seated in now (LAUNCHING or
                                    RUNNING); then exactly the id route's player
                                    connection: MATCH_HELLO naming the game, the
                                    board, the question, pings, seat link
/ws/matches/watch/{roomId}?deltas=1 browser -> server, a page load of
                                    /watch/<room>: the game that room is playing,
                                    as a spectator (the public view only)
(close 4003 "no game")              server -> browser: nothing behind the address
                                    (no game, an unknown room, a game still
                                    starting, or the caller's own game on the
                                    watch address); nothing is sent before it
```

- `resume` is not read on either address (a fresh page asks for nothing);
  every reconnect uses `/ws/matches/{matchId}`.
- A room whose game just ended answers the watch address as the id route
  answers a spectator after the end: `MATCH_ENDED`, then a normal close.
- The page applies nothing until a `MATCH_HELLO` (or `MATCH_ENDED`) names
  its game. Another game, `4003`, or any close before that: the page opens
  its own `/ws/matches/{matchId}` at once (not after a reconnect's wait),
  and closes the early one once its own is open, so a seat is never left
  without a connection (spec 0120's seat links).
- What the early connection said before the page's code took it is replayed
  in order; the lateness rule (`sentAt` against arrival, above) uses each
  message's real arrival time.

Close codes private to Proxic, together: `4000` "no full board" (P11-D4),
`4001` "silent" (P11-D6), `4002` "behind" (P11-D6; the lobby too, spec
0236), `4003` "no game"
(this section).

## Test-only: the Lab's deal (worker START_GAME, 2026-11-08)

**Never in a real game.** The Mechanics Lab (`scripts/lab/lab.py`) may give
a START_GAME seat a `labDeal`, so a scenario reaches its moment on the
first game instead of waiting on the shuffle (it was INCONCLUSIVE, or
WRONG, when the deal differed):

```text
players[i].labDeal   {"hand": [names], "top": [names]}, both optional.
                     After Forge shuffles the library and before it
                     draws the opening hand, the hand gets `hand` (the
                     rest of it from the top of the shuffle) and the
                     draws after the opening hand are `top`, in order.
                     Everything else stays as Forge shuffled it. Names
                     are the deck's own, each copy named once.
players[i].labDeal.battlefield   [names], optional (spec 0195, Phase 12
                     Decision 67). Taken out of the library after the
                     shuffle, before the hand, and put onto that seat's
                     battlefield before turn 1, as if always there:
                     Forge's GameAction.moveTo with triggers suppressed
                     (no enters triggers), untapped, no summoning
                     sickness. Counted with `hand` and `top` against the
                     deck. Behind the same two locks as the rest.
players[i].labDeal.graveyard, .counters   [names] and ["card:KIND:n"], each
                     optional (spec 0243). Cards put into the seat's
                     graveyard the same way, and counters there before turn 1
                     ("Ior Ruin Expedition:QUEST:3"; "me:ENERGY:4" on the
                     seat). Only `scripts/lab/lab.py` sends them.
players[i].labDeal.contraptions, .attractions   [names], optional (spec
                     0219, Phase 12 Decision 93). The top of the seat's
                     Contraption / Attraction deck, in order, after Forge
                     shuffled it (which Contraption is assembled, which
                     Attraction is opened); the rest as shuffled. Counted
                     against the deck sent.
players[i].labDeal.dice   ["dN:R"], optional (spec 0219). The game's next
                     die results, in order, whoever rolls them ("d6:6": a
                     six-sided die showing 6; seat 1's list, then seat
                     2's); fair again after the last. The worker puts its
                     LabDice behind Forge's MyRandom.setRandom, only for a
                     game whose deal names a die; each fixed roll is
                     checked against Forge's GameEventRollDie and a roll
                     that is not the planned one stops the game. A die no
                     die shows ("d6:7") is refused before the game.
players[i].labDeal.cantPayYet   [names], optional (spec 0208, at most
                     10). Cards whose cost the safety net takes back as
                     "can't pay yet" (GameHost.labCantPayYet); none in a
                     real game.
```

Why a player cannot use it:

- The worker accepts it only when started with `--lab-deal`.
  `scripts/lab/lab.py` passes that; the server starts the worker as
  `java -jar <jar> [res]` (`workerCommand`), adding `--lab-deal` only
  when spec 0098's test switch is on (below). Without the flag, a seat
  carrying it is refused: `ERROR LAB_DEAL_REFUSED`, no game.
- Nothing a player sends becomes the field: `WorkerFrames.startGameFrame`
  builds each seat field by field (`displayName`, `seatNumber`, `cards`,
  `stops`, and `labDeal` only from the server's own test-deal store)
  (`WorkerFramesTest` "the start frame never carries the Lab's deal").
- A seat without it is dealt exactly as before: no listener is even
  subscribed (`LabDealTest`). A deal the deck cannot make (a name it
  lacks, more than seven for the hand) is refused before the game.


## Test-only: exact test games (server, spec 0098, 2026-11-16)

**Never set in production.** `PROXIC_TEST_DEALS=true` lets a browser test
deal set cards, through the Lab's deal above. It is set only in
`docker-compose.local.yml` and `docker-compose.ci.yml`; CI's
`scripts/records/check-test-switch.py` fails if `docker-compose.yml`,
`docker-compose.unraid.yml` or the `Dockerfile` names it at all.

With the switch on (only then):

```text
POST /api/matches/test-deal        signed in + CSRF, like every /api/matches route
  {"players": [{"email": "<RudeLeft's>", "hand": [names], "top": [names],
                "battlefield": [names],      (battlefield: spec 0195, optional)
                "cantPayYet": [names],       (spec 0208, optional)
                "contraptions": [names], "attractions": [names],
                "dice": ["d6:6", ...]},      (spec 0219, each optional)
               {"email": "<Pat's>", ...}]}
        (each player by the email it signs in with since spec 0154,
        `TestDealSeat.email`; it was `username` before; 2026-12-06)
  204   queued for the NEXT match between exactly these two accounts
        (taken once; forgotten after 10 minutes)
  400   not two different players, more than 7 for a hand, 60 for the top,
        40 for the battlefield, 10 that can't pay yet, 15 Contraptions, 10 Attractions or 20 dice,
        a die that is not dN:R showing one of its faces, or a blank or
        over-200-character card name
  403   NOT_YOUR_MATCH -- the caller is not one of the two
  422   NO_SUCH_PLAYER
```

When that match starts, each seat's deal becomes its START_GAME `labDeal`
and the worker is started with `--lab-deal`; a deal the deck cannot make
fails the start (`LAB_DEAL_REFUSED`). The e2e helper is `startAMatch(...,
{ deal: { host, guest } })` (`queueDeal` in `frontend/e2e/match-helpers.ts`;
path corrected 2026-11-18).

With the switch off (production): the route is not mounted (404, nothing
queued), the runtime has no store, and the worker has no `--lab-deal`
(`MatchRoutesTest` "a test deal is refused with the switch off",
`TestDealLaunchTest`, `TestDealsTest`).

Why an endpoint and not a field on `POST /api/matches`: §6.10 says the
browser supplies only the setup id when it starts a match, never Forge
options. A field there would sit in the production request body, switch or
not; an unmounted route is no surface at all. Hidden information is
unchanged: the deal orders a library before the opening hand; what each
seat is sent is still Forge's per-viewer answer.

## The optional sideboard (spec 0215, Phase 12 Decision 90, 2026-12-16)

A deck may carry up to 15 sideboard cards (`docs/features/0215-optional-sideboard.md`,
docs/game/OPEN_FORMAT.md 4.2a). Fixtures: `protocol/fixtures/sideboard-deck` (a wish and a
companion, kept) and `protocol/fixtures/sideboard-unused-deck` (nothing uses it, left
out); `groups-5c` carries one for the four sideboard groups.

```text
decklist                  a `// Sideboard` line, then card lines: the sideboard.
                          `// Sideboard` and `// Tokens` each end the other's
                          section (DeckListParser)
deck rules (DeckRules.kt; the address /api/deck-rules went with spec 0291)
                          since pool revision 4 (now 5): a card that uses a sideboard carries
                          sideboard "USES" (it reaches outside the game or puts
                          a card there) or "COMPANION" (worker CardPool,
                          ForgeRuntime.Resolution.sideboardUse)
import answer             (POST /api/decks/import)
                          gains sideboardCards (kept, 0 when left out) and notes
                          (today only "Sideboard left out: nothing in this
                          deck uses it.")
GET /api/decks/{id}       entries[i].sideboard true on a sideboard line
worker RESOLVE_CARDS      each card may carry section "SIDEBOARD"; each answer
                          carries sideboard "USES" | "COMPANION" when it uses one
worker START_GAME         a deck card with section "SIDEBOARD" is dealt to Forge's
                          Sideboard (ForgeRuntime.buildDeckObject)
snapshot.sideboard        this viewer's OWN sideboard cards, as any card; never
                          another seat's (CardView#canBeShownTo; a spectator and
                          the public view get none). HiddenIds counts it as part
                          of the board, hidden like a hand
snapshot.companions       each player's chosen companion waiting in the command
                          zone, face up, to every viewer (left out of
                          `command`); a move from there names it
decision.arrange.companion true on Forge's companion question before the opening
                          hands (zone "sideboard"): "Use Lurrus of the Dream-Den
                          as your companion?" (spec 0227), Use / Not this game
decision zone "sideboard" a wish's choice from the chooser's own sideboard, only
                          the cards it may take (R6); the other seat's waiting
                          line reads "Choosing a card from outside the game"
                          (AskingWords)
moves[i].from / to        "sideboard" (Moves.zoneName): a wish's card out of it
                          (named only to whoever may see it), Wizened Arbiter's
                          into it (a back to the other seat)
action key COMPANION      "<owner>'s companion is <card>.", the card face up, to
                          the OTHER player once the opening hands are kept
action key FOUND_NOTHING  with a sideboard: "<card> found nothing: your sideboard
                          has no card it can take."; without one, spec 0214's
                          sentence. NO_COMPANION only for a deck with no
                          sideboard and no chosen companion
```

## Stickers (spec 0218, Phase 12 Decision 92, 2026-12-17)

A deck with a card that uses Unfinity's stickers gets 10 of the 48 sticker sheets from
Arena at random and the game deals 3 (`docs/features/0218-stickers.md`, docs/game/OPEN_FORMAT.md
4.2b). Sheets are not cards: nothing about them is in a decklist, a package or an import
answer. Fixture: `protocol/fixtures/stickers-deck` (four _____ Goblin).

```text
deck rules document       pool revision 5: sticker cards are in the pool as any card
worker START_GAME         the worker gives a deck with a sticker card its ten
                          sheets (ForgeRuntime.giveStickerSheets); TEST ONLY:
                          labDeal.stickerSheets names them (behind --lab-deal)
snapshot.players[i].stickerSheets
                          the three sheets the game dealt that player, public
                          (CR 123.2c): [{name, stickers: [{slot, kind "name" |
                          "art" | "ability" | "pt", word | text | power and
                          toughness, tickets (ability and pt), used true}]}];
                          absent with no sheets. The page shows them in the
                          sticker window (Q4 C) and, since spec 0250, from the
                          Stickers row on that player's plate, to look at only
card.printedName          a KNOWN card renamed by a name sticker: its printed name
                          (the picture's name; name is the new one). Never on a
                          face-down card
card.rebalanced           spec 0245: true on MTG Arena's rebalanced version of a
                          card ("A-Cauldron Familiar" in a deck file). `name`,
                          `printedName` and every rule text carry the real
                          name; only the names offered for "name a card", and
                          the name chosen, keep the "A-"
card.states.stickers      a KNOWN card's stickers in the order put on: [{kind, word
                          | text | power and toughness, sheet}]. Never on a
                          face-down card or in a hidden zone (a card leaving to a
                          hidden zone loses them, CR 123.5)
marks pt set / pumps      from a sticker: from "a sticker (<sheet>)", sticker true
decision chooseSticker    arrange.stickers {target "card:N", targetName, tickets,
                          free (no ticket cost), only (the one kind allowed),
                          sheets: as above, each sticker with option
                          "chooseSticker:i" (offered), used true, or why (the
                          reason it is dimmed, in the worker's words)}; the
                          options are the offered stickers; mandatory unless the
                          engine says the sticker is optional
decision chooseStickerNamePosition
                          arrange.stickerName {word, target}; each option a
                          finished name; asked only when the name has no blank;
                          mandatory
decision chooseSingleEntityForEffect
                          "Choose the card that keeps the stickers." (a merged
                          permanent with stickers leaving, CR 123.5c), mandatory
waiting line              "Choosing a sticker" (AskingWords) for both sticker kinds
action key STICKER        to the OTHER player only, for every sticker (art too):
                          said holds "<player> put a <kind> sticker on <card>."
                          and, for a name, "It's now <new name>.", a size "It's
                          now P/T.", an ability "It now has <ability>."; its card
                          is the permanent as it is now, with no other card's id;
                          a face-down permanent's is "A face-down permanent"
```
