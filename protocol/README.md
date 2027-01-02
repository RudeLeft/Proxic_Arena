# Protocol

The wire between the browser, the Arena server and a game's worker: every message field, what it means, and who may be
sent it.

| Read also | For |
| --- | --- |
| `docs/architecture/MATCH_PROTOCOL.md` | the match socket's messages, their order and the refusal reasons |
| `docs/architecture/LOBBY_PROTOCOL.md` | the lobby's messages |
| `docs/architecture/FORGE_WORKER_RUNTIME.md` | the messages between the server and a worker |
| `docs/game/MATCH_STATE_VISIBILITY.md` | what each viewer may see |

How to read the field lists:

- `name?` is a field that may be absent. **Absent** always means "no", "none" or "not known", never an error.
- **Public** means every viewer is sent it: both players and the spectators.
- A **seat** is a player's place at the table, 1 or 2. Seat 0 is nobody.
- **Worker to server only** means the server reads the field and never sends it to a browser.

## Fixtures

`fixtures/` holds what tests read:

- `fixtures/delta/` holds boards for "Only what changed" below.
- `fixtures/numbers/` holds recorded Lab games for the game numbers' tests (`NumbersFixtures.kt`).
- The rest are test decks. Each has a README, except `goblin-deck`, which `match-stolen-picture.spec.ts` describes.

The match and lobby messages are proven by the tests named in `MATCH_PROTOCOL.md` and `LOBBY_PROTOCOL.md`.

## Envelope

Every message the **server** sends carries:

```text
protocolVersion   now 1. The page does not act on a frame of another version, and asks for a reload
type              what this message is
messageId         its identity; refusing duplicate and stale messages depends on it
```

- The browser's lobby and match frames carry only `type` and their fields.
- The pages check `protocolVersion` on `/api/version` and on every lobby and match frame
  (`frontend/src/base/protocol.ts`, `otherProtocol`).
- Lobby and match messages are flat: their fields sit beside `type`, as in
  `{"protocolVersion":1,"type":"WATCHING","messageId":"…","count":2,"names":["Carol","Dave"]}`.
- One message sent to several connections keeps one `messageId`, even when each connection is sent a different delta.
- Identity has to exist before it can be checked. With the guards against duplicate and stale answers removed, one test
  game took 203 answers as answers to questions they were not sent for.

### Compression

Every socket may be compressed (permessage-deflate, RFC 7692) when the browser offers it, which every browser does. One
that doesn't is sent the same messages uncompressed. The code is `server/.../web/SocketCompression.kt`.

- It is the server's own, not Ktor's `WebSocketDeflateExtension`, because Ktor's puts no limit on what a small frame may
  grow to when unpacked. Ours stops at the largest message allowed and ends the connection.
- Each connection has its own compressor, fed only what that connection may see. **Never share one between viewers**: the
  size of a message could then give away another viewer's hidden cards.

## Rules for every message

- A client never depends on reading human text (AGENTS PROTO-006). Branch on `errorCode` or `reason`, never on `detail`.
- An object id is always **typed**, `card:51` or `stack:3`, because Forge's card and stack numbers overlap.
- A client never reads an `actionId` for meaning, and never guesses one.
- **No snapshot carries the id of a card now in a zone hidden from its viewer**, under any key: every library, and every
  hand and sideboard but the viewer's own (less what Forge shows in `otherHands` and `libraryTop`). This covers moves, payments, rolls, reports, damage
  and the play log. The name and the place stay, since they were public. The id goes, because it is a handle on the card
  wherever it moves (worker `HiddenIds`; `scripts/traces/check-hidden-hands.py`).
- A card that came out of a zone hidden from this viewer gets a made-up number for that viewer, from 1,000,001 up, when it
  arrived face down, or when it left a hand and the viewer had been sent its id before (worker `WireIds`). Two seats may be sent different numbers for one card. An answer carries the number the page was given.

## The board: `MATCH_SNAPSHOT.state`

One per viewer, built by the worker from what Forge says that viewer may see. The server adds only the picture addresses
(`art`, `crop`, `backArt`). The browser never filters.

### The game

- `stateRevision` — rises with every board. An older board never replaces a newer one.
- `gameEpoch` — which Forge game of the match this is: 1, then 2 after Karn Liberated restarts it. It is also on every
  `DECISION_REQUEST`. Forge restarts in place and keeps its card numbers, so `card:45` in game 2 may be the same physical
  card as in game 1. Decision ids keep rising across a restart, so no answer from game 1 is taken in game 2.
- `turn`, `phase` (Forge's name, empty before the game begins), `activeSeat`.
- `prioritySeat` — who holds priority now. On your own turn it is often not `activeSeat`.
- `seat` — the viewer's. The public view has `seat: 0`, `spectator: true` and `viewFrom`, the side it is drawn from.
  A player who is out of a game for 3 or 4 is sent it too, from their own side.
- `players[].out?` — in a game for 3 or 4, why this player is out (Forge's `GameLossReason`); the others play on.
- `dayTime?` — `"day"` or `"night"`, once a daybound card has made it one.
- `extraCombats?` — the combat phases still waiting this turn, past the one under way. Public.
- `skipped?` — the steps a replacement skipped this turn (Eon Hub): `[{step, from?, card?}]`. `step` is Forge's phase name
  (`"UPKEEP"`). `from` is the replacement's card, only when it is face up in a public zone, and `card` its id, only with
  `from`. A step is noted when the game's BeginPhase replacement is chosen, and taken back if that step begins after all.
  Cleared at the next turn. Public.
- `players` — see "Players".
- `notices` — always empty, and no page reads it. It is still sent.
- `passing?` — this seat's own turn is being passed for it, since it can play nothing: `{turn, why}`, with `why` such as
  "Two lands; no land in hand". Only in that seat's boards, only during that turn. The act button says "Passing" /
  "Nothing to play", with "Nothing to play: {why}" as its hover note. It is checked again at every priority point of
  that turn from Main 1 on, with an empty stack: it goes once the seat is asked or has something to play, and comes back
  with the reason as it is then. It does not come back that turn once the seat passed up something it could play (owner's
  choice; worker `PriorityStops`). While the stack is not empty it is left as it is, and the page shows the waiting line.

### The zones

| Key | What it holds |
| --- | --- |
| `battlefield` | every permanent, phased-out ones too |
| `hand` | the viewer's own hand only |
| `otherHands` | other players' hand cards this viewer may see |
| `seenHands?` | hands this viewer was shown and can no longer be sure of |
| `graveyard`, `exile` | every player's; a face-down exiled card stays "Face-down" |
| `stack` | the stack, top first |
| `casting` | the card being cast: on the stack zone, its targets and costs not yet settled |
| `copying?` | the copies on their way onto the stack |
| `libraryTop?` | the top card of each library this viewer may see |
| `knownTop?` | the cards this viewer itself put on top of its library |
| `sideboard?` | the viewer's own sideboard |
| `companions?` | each chosen companion, waiting in the command zone; public |
| `commanders?` | each player's commanders, wherever they are; see "Commander" |
| `emblems?` | every emblem, with the card that made it |

- **`otherHands`** has the hands Forge lets this viewer see: the controlled player's under Mindslaver, an opponent's under
  "play with your hand revealed". `seat` says whose. Hidden cards are never sent, not even as blanks. It also has each
  card Forge **revealed** to this viewer from that hand (Duress, Thoughtseize, a reveal cost, a revealed draw), face up
  and `seen: true`. Such a card stays until it leaves that hand; any zone change forgets it, even one back into the hand
  (worker `SeenHands`). It is never sent to a seat it was not shown to, and never in the public view. Once a card leaves
  that hand in a way this viewer can't be sure of, the look moves to `seenHands`.
- **`seenHands`** is `[{seat, turn, of, cards, since}]`: whose hand, the turn of the look, how many cards it held, the cards
  as they were seen (ids `seen:SEAT:N`, which are no card on the table), and what everybody saw happen since. `since` is
  `[{what, count, name?, then?}]`: `what` is `played`, `put`, `cast`, `discarded`, `exiled`, `faceDown`, `exiledFaceDown`,
  `foretold`, `onLibrary`, `underLibrary`, `intoLibrary`, `left`, `drawn`, `taken`, `shown` or `returned`; `name` is there
  when everybody read it; `then` says what became of a hidden one (`up`, `graveyard`, `hand` ...). It is built only from
  what is public, so it never says which card it was. Never in the public view.
- **`exile`** is where delve's and Force of Will's payments go, and where an Adventure creature waits to be cast.
- **`casting`** is there only while something is still being asked for the spell. A spell with nothing to pay (Memnite, a
  free cast from exile) is first seen on the stack, so where it came from is read from its move to the stack. A suspended
  card cast at 0 leaves exile one board before its spell is on the stack; for that board it is only in `moves`.
- **`libraryTop`** is the top card of each library this viewer may see, as Forge says (`CardView#canBeShownTo`). Every
  player sees Courser of Kruphix's and Future Sight's revealed top card; only its owner sees Bolas's Citadel's and
  Vizier of the Menagerie's. It is described as any card (`seat` is its owner's), with `public` when every player may see
  it, and `uses` `[{seat, how: "cast"}]` for each player Forge lets play it from there (Courser: a land only). A viewer
  not allowed to see a top card is sent nothing of it, and its id is in no other key. The top card of a library that is
  only being searched is not here: a search is its own window.
- **`knownTop`** is the cards THIS viewer put on top of its own library in an order it chose (Brainstorm's put back, a
  scry or surveil kept on top, a look-and-reorder), top first, while they are still exactly its library's top cards. The
  worker keeps it from the player's own answers (`KnownTops`), since Forge does not remember it. It is the HID-002
  exception (`docs/game/MATCH_STATE_VISIBILITY.md`): in the owner's own snapshot only, never another seat's or the public
  view's. Each card has a stand-in id, `known:SEAT:I`, never its own. The top known card leaving (a draw, a mill) takes
  it off; another known card leaving, any other card moved into or within that library, or a shuffle, clears it.
- **`emblems`** is `[{id, seat, from, name, owner, printing?, known}]`. `id` is the emblem's, as in `commandIds`. `from`,
  `name`, `owner` and `printing` are the maker's, so the server can put that card's picture on the entry. When Forge does
  not know the maker, or it is face down, the entry is only `{id, seat, known: false}`. Public.
- **`sideboard`** and **`companions`**: see "The optional sideboard".

### A card

What every card carries:

- `id` (`card:51`, the same id a question uses), `seat` (who controls it), `owner` (whose deck it is from), `enteredAt`
  (Forge's timestamp: arrival order), `tapped`, `faceDown`, `known`, `token?`.
- `known: false` means the server did not send an identity. The page hides nothing.

What a card carries only when this viewer may identify it:

- `name`; `kind` (`creature`, `land` or `other`; `unknown` for one that may not be identified); `types`, its type line.
- `manaCost?` — the printed cost of the face that is up, `"{1}{R}"`. A land has none. A stack entry has its own.
- `printing?` — `"SET/NUMBER"`, the printing Forge built it from, such as `"M10/242"`. A token made from Forge's
  token database has its token edition's code and number; a card with no edition has none. Art is chosen by the printing first, then by name.
- `face?`, `faces?` — for a card with more than one face. `face` is Forge's state name: `Original`, `Backside`
  (transformed), `LeftSplit`, `RightSplit`, `Secondary` (an adventure), `Meld` ... `faces` is every face's name, front
  first: `["Delver of Secrets", "Insectile Aberration"]`. Never derive either from printed text.
- `keywords?` — the keywords it has NOW, by Forge's titles, after every continuous effect. Under Humility a Serra Angel has
  none. Never derive them from printed text. A face-down creature on the battlefield sends its public ones (a disguised
  card's Ward), never its face's.
- `rulesText?` — its words as Forge shows them now: its rules text, then the text of the abilities it has (a Rancor's
  Trample included). Mana symbols are in braces (`"{T}: Add {G}."`), lines are split by `\n`, and the card's name stands in
  place of CARDNAME. There is no double space, no space at a line's end, no "[Developer's note: ...]", and Forge's broken
  cost English is put right. Absent when Forge has no words for it (Grizzly Bears), and never on a face-down card, from
  either seat (HID-003). It is sent on every such card, pictured or not (owner's choice). The page shows it in the
  picture's place only when there is no picture or it fails to load, never while it loads. Worker `CardFacts.rulesText`;
  tests `RulesTextTest`, `MatchArtRulesTextTest`.
- `printedName?` — its printed name, when a name sticker changed `name`. The picture is found by it. Never on a face-down
  card.
- `rebalanced?` — true on MTG Arena's rebalanced version of a card ("A-Cauldron Familiar" in a deck file). `name`,
  `printedName` and every rules text carry the real name. Only the names offered for "name a card", and the name chosen,
  keep the "A-".

**A face-down permanent.** `faceDown` is true. Its controller gets the REAL name, and `known`. For anyone else `name` is
"Face-down", `known` is false, and only what the rules make public is sent: `kind: "creature"`, types, power, toughness,
damage, sick, attacking, blocking, counters, public keywords and public states. Those are the face-down 2/2's, never the
real card's.

**Pictures.** `art`, `crop` (the art crop, only beside `art`) and `backArt` (a two-faced card's other face) are content
addresses the server adds. Art follows the face SHOWN: a transformed card wears its back face's own picture when the deck
brought one, and no `art` rather than the front's when it did not.

- `flipped?` — true on a flipped card (Akki Lavarunner as Tok-Tok, Volcano Born; CR 710). Its name is the flipped name. It
  wears its own card's picture, which the page draws turned 180 degrees on the table, the stack and the close-up. Public,
  but never on a face-down card.
- `lying?` — true on a card printed lying down, that this viewer may identify: a Room, another split card (not one with
  aftermath) or a battle. The page turns its picture while it is cast and at the front of the stack.
- `whole?` — **worker to server only**: the whole printed card a card half is part of. An adventure ("Stomp":
  "Bonecrusher Giant"), a split card's half ("Ice": "Fire // Ice"), an omen, a prepared spell's copy ("Seething Song":
  "Blazing Firesinger"), a flipped card ("Tok-Tok, Volcano Born": "Akki Lavarunner"). The server's `MatchArt` uses that
  card's picture when the deck brought none for the half (a split card's one picture is filed under its first half), then
  drops `whole`. Only for a card this viewer may identify, never face down (HID-003). It is also on `stack[]`, `copying[]`
  and `casting` entries. Worker `CardNames.halfOf`; tests `CardHalvesTest`, `MatchArtHalvesTest`.
- `artOwner?` — a copy's seat whose deck has the copied card's picture, when that is not its own owner. A token copy wears
  the copied card's picture before any token picture.

**A creature.**

- `power`, `toughness`; `basePower`, `baseToughness` (before counters and effects); `damage`; `sick`; `attacking`;
  `blocking`.
- `colors?` — on a token this viewer may identify: its colors' letters (`"WB"`, `""` colorless), which the server
  chooses its picture by, and the page the color of its engraved plate when there is none.
- `idle?` — on a Vehicle that is no creature now: the size it has once crewed (`"3/3"`).
- `dies?` — `{at, left?}` on a creature whose lethal damage is counted from its power (Zilortha, Strength Incarnate) and
  whose power and toughness differ: the damage it dies at, and what is left to deal (absent when it can't be destroyed).
  Public, as her ability is.
- `pt?` — its size in parts, for the close-up: `counters` `[power, toughness]`, `own` (its own abilities'), `set`
  `{power?, toughness?, own?, from?, sticker?}`, `switched`, and `pumps` `[{power?, toughness?, keywords?, from?, until?,
  sticker?}]`, one for each change a resolved effect made. `from` and `until` are there only when the game recorded them.
  A sticker's says `from: "a sticker (<sheet>)"` and `sticker: true`. What other cards give is in `givenBy`.
- `hasty?` — true only on the turn haste matters: it came under its controller's control this turn and haste is why it is
  not sick. Public.
- `lostAbilities?` — true while Forge has removed all its abilities (Humility, Turn to Frog). Public.
- `pairedWith?` — its soulbond partner's id, from Forge's current pair. Only while both are on the battlefield and phased
  in; each names the other. Public and the same for every viewer, face down or not: an id is not an identity, and the page
  names the partner as the viewer may know it.
- `ringBearer?` — true on the Ring-bearer. Public.
- `prepared?` — a prepared creature's prepared spell, `card:N` (Forge's `Card#getPreparedSpell`). That spell waits face up
  in its owner's exile, `copy` with `copyOf` the creature, and stays a copy of it while it is cast. The worker keeps the
  link, because Forge drops it the moment the copy is cast. Public.
- `merged?` — a mutated creature's cards, top first: `[{id, name, known, seat, owner, printing?, token?, art?}]`. Each wears
  its own picture. Public.

**Any permanent.**

- `counters?` — `[{name, count}]`. `counterFrom?` — where they came from, oldest first: `[{counter, added, from}]`; absent
  when not known.
- `attachedTo?` — the card it is attached to. `attachedToPlayer?` — the seat an Aura on a player (a Curse) enchants;
  `attachedTo` is always a card's id. Public.
- `makes?` — on a land, the mana its own abilities make now, in the order W U B R G C (under Blood Moon, Hallowed Fountain
  makes R). Absent for a land with no mana ability, and for mana Forge works out only when it is made. Never a guess from
  the name or type. Public.
- `phasedOut?` — true on a phased-out permanent. It stays in its place, treated as though it doesn't exist. Forge's plain
  battlefield list leaves it out, so the worker asks for it. Public.
- `shields?` — the regeneration shields waiting (Forge's `Card#getShieldCount`). Public.
- `indestructible?` — true while it has indestructible. Public.
- `preventNext?` — the "prevent the next N damage" waiting on it, Forge's total. Also on a player. Public.
- `gained?` — the keywords it has that its face does not print, by Forge's titles (Run Amok's "Trample", Mother of Runes'
  "Protection from red"). Only on a card the viewer may identify.
- `givenBy?` — which other card gives it what, read from Forge's own records, never guessed: `[{id, name?, attached?,
  keywords?, power?, toughness?}]`, such as Rancor's `{"id":"card:34","name":"Rancor","attached":true,
  "keywords":["Trample"],"power":2}`. `attached` is for an Aura or Equipment on this card; power and toughness are what
  that source adds. A resolved pump (Giant Growth), the card's own abilities and its keyword counters name no source. A
  source in a hand or library is left out; a face-down one has no name. Public.
- `unblockable?` — true while a "can't be blocked" it was **given** applies to it (Distortion Strike, Rogue's Passage), not
  its own printed ability. Public.
- `holds?` — the exiled cards this permanent holds, `["card:N"]`, as the game links them: exiled until it leaves (Banishing
  Light), imprinted (Chrome Mox), or moved there by its own ability from anywhere but a graveyard (Oblivion Ring, Fiend
  Hunter, Hideaway). Each is in `exile`, named there as the viewer may know it. Bojuka Bog's graveyard and a spell's delve
  are not held. Public.
- `copy?` — true on a permanent that is a copy (a Clone, a token copy), for every viewer who may identify it. `copyOf?` —
  the card it copied; removed while that card is in a zone this viewer cannot see.
- `locked?` — on a Room, the names of its doors still locked; absent when both are open. Its `faces` name the whole card,
  then each door. Public.
- `sector?` (Alpha, Beta or Gamma, while a space sculptor is out), `sprocket?` (1 to 3, a Contraption's). Public.
- `states?` — see "A card's states".

**A card in a hand.**

- `seen?` — in your own hand: another seat has seen this card (the eye), until it leaves your hand.
- `costNow?`, `costWhy?` — in your own hand, on every snapshot, when casting it costs something other than printed right
  now: Forge's own reckoning (`"{1}{R}"`) and why (`"Costs {1} less (Goblin Warchief)"`; unnamed when the cards cannot be
  asked). Not for an X cost, nor for convoke, improvise or delve.

**A card in a graveyard or in exile.**

- `uses?` — who may still use it from there and how: `[{seat, how}]`.
  - `cast`: a spell or a land, by flashback, escape, jump-start, an adventure, foretell, plot, or any "you may play it"
    (Light Up the Stage; Gonti's or Hostage Taker's card in the other player's pile).
  - `ability`: only an ability from there (Unearth, Scavenge, Embalm, Encore).
  - `suspended`: counting down, not playable; also at 0, while its "cast it" trigger waits.

  It comes from Forge's `Player#getCardsActivatableInExternalZones`, kept where Forge lets a spell or ability be used from
  there, plus suspended and plotted cards. A card that may only be looked at (Hideaway) has none. Timing and mana are not
  asked. Public. For a card the viewer may NOT identify, only public reasons count (an effect lets that player play it, it
  is foretold or plotted) and `how` is always `cast` (a suspended card is face up), so a card standing in a fan never says
  what it is.
- `foretold?`, `plotted?` — in exile. Public. A foretold card is face down to the other player.
- `exiledBy?` — in exile: the name of the card that exiled it, for a viewer who may identify the card.
- `playable?` — in exile: true when THIS viewer may play it from there. Only in their own snapshot.

### A card's states

`card.states` is what the game holds about a permanent (not a phased-out one). Each key is absent when false, and the object
is absent when there is none. Public states are sent for a face-down card too.

Public:

- `cantAttack`, `cantBlock`, `mustAttack`, `detained`, `exerted`, `monstrous`, `renowned`, `suspected`, `saddled`.
- `lure` — how it must be blocked: `all`, `able`, `one`, `two` or `by`.
- `goadedBy` — `[seat]`.
- `noUntap` — `next` or `always`, only while tapped and not exerted.
- `borrowed` — `{until?, from?}`: `until` the effect's own LoseControl words, or `Static`; `from` a card's name. Both are set
  only from an effect seen resolving or a lasting effect whose source is face up, never guessed.
- `leaves` — `{at: "end", to: "exile" | "hand" | "sacrifice"}`.
- `mustBlock` — `{attackers?: ["card:N"], from?, each?: true}`: the attackers it must block this turn if able (Hunt Down;
  cleared at cleanup). `from` only when the effect was seen resolving; `each` when a static makes it block each combat
  (Spirespine).

Only for a viewer who may identify the card:

- `classLevel`, `chosenColors`, `chosenType`, `chosenNames` (the card names it named), `solved` (a Case), `harnessed`.
- `protector` — on a battle, the seat that protects it.
- `onceOnly` — its once-only abilities, `[{kind: "exhaust" | "powerUp", text, used}]`; absent until one is used.
- `perpetual` — its perpetual changes, oldest first: `[{kind, ..., from?}]`. The kinds are `pt` and `basePt` (power,
  toughness), `keywords` (add, remove, removeAll), `colors` (colors, also), `types` (add, remove), `cost` and `incorporate`
  (cost), `abilities` and `other`. `from` only when the effect was seen resolving. It stays with the card in every zone and
  is drawn on the battlefield.
- `changed` — `{words: [{was, now}], from?, how?}`: the words a text change replaced (Mind Bend); none on a card with no
  such word. `from` and `how` only when the effect was seen resolving and the words are still those.
- `stickers` — see "Stickers".

### Players

- `seat`, `name`, `life`, `handCount`, `libraryCount`, `graveyardCount`, `mulligans` (how many times, public as in paper
  Magic).
- `counters?` — every counter Forge keeps on a player (POISON, ENERGY, EXPERIENCE ...), `[{name, count}]`.
- `designations?` — `"monarch"`, `"initiative"`, `"city's blessing"`.
- `command?` — the emblems, dungeons and cards in the command zone, not Forge's internal effect pieces, and not a companion.
  A dungeon carries its room, `"Undercity (room: Lost Well)"`; `"The Ring"` is there once the Ring has tempted the player.
  - `commandWords?` — one entry per `command` entry, in its order: `{name, says}` for an emblem (Forge's card text, markup
    removed); `{name, rooms: [{name, says, next: [room names], here?}]}` for a dungeon; `{name}` alone for the Ring.
  - `commandIds?` — one `card:N` per `command` entry, in order. A room's or an emblem's trigger names that id as its stack
    `source`, so it rises from its map card or tile.
- `ringTempted?` — how many times the Ring has tempted the player.
- `dungeonsCompleted?` — one dungeon name per completion.
- `coolness?` — how cool the player is, in percent (Rainbow Dash: 20 for each of Forge's badges in their command zone). It
  is the player's, so it stays when she leaves. Fixture `fixtures/numbers/coolness.json`.
- `manaPool?` — floating mana by colour, `{"R": 1}`.
- `manaFrom?` — the same mana by colour AND the card that made it, in the pool's order: `[{colour, from?, n}]`. A Swamp's
  black is one run of 1; Dark Ritual's is one run of 3. `from` is absent when Forge names no card, or when that card is in
  a zone this viewer cannot see. Only with `manaPool`.
- `preventNext?` — as on a card.
- `controlledBy?` — the seat that controls this player now (Mindslaver). Absent for a control that lasts only for one search
  (Opposition Agent). `controlledFrom?` — the card that made it so, removed when the viewer cannot see that card now.
- `thisTurn` — what this player did this turn, Forge's own counts: `{spells, drawn (how many cards, never which),
  landPlayed, lifeGained, lifeLost, attacked, leftBattlefield (a permanent it controlled), crime}`. There is no mana spent,
  because Forge keeps none per player.
- `stickerSheets?` — see "Stickers".
- `states?` — the plate's player states (below).

Everything on a player is public.

**`player.states`** is `[{kind, n?, what?, from?, how?, until?, says?}]`. `from` is the name of the card the game links to it,
only when that card is face up in a public zone, never guessed (a pump on a player has none). `how` comes only with `from`:
`while` (its permanent stays), `eot`, `nextTurn` (until seat `until`'s next turn) or `game`.

| `kind` | Meaning |
| --- | --- |
| `hexproof`, `shroud`, `protection` | the keyword is on the player now; protection's `what` is its "from ..." (`"everything"`) |
| `cantLose` | a "can't happen" replacement stops the loss |
| `lifeCantChange`, `cantGainLife` | a static ability applies |
| `speed` | `n`, the player's speed 1 to 4, sent only once above 0; no `from` |
| `extraLand` | `n` extra land plays each turn; `what: "any"` and no `n` for unlimited |
| `noMaxHand`, `handLimit` | no maximum hand size; a maximum of `n`, under seven |
| `cantCast` | `what`: absent for every spell, its card types (`"creature"`, `"noncreature"`, `"instant,sorcery"`), or `"some"` when only the card's own condition tells which; its words are then in `says`, sent only with `from` |
| `castLimit`, `drawLimit` | `n` a turn; `castLimit` may have a `what` |
| `cantPlayLands` | |
| `skipTurn`, `extraTurn` | `n` turns waiting |
| `skipStep` | `what`: untap, upkeep, draw, main phase, combat or end step |
| `preventAll` | `what`: absent for all damage to the player, else `combat` or `noncombat` |

### The stack: `stack[]`

Per entry:

- `id` (`stack:N`), `description`, `source` (the `card:N` it came from), `name` (as this viewer may know it; "Face-down" for a
  face-down spell it may not identify), `owner`, `controller` (the seat that cast or activated it), `kind` (`spell`,
  `ability` or `trigger`), `art?`, `crop?`.
- `description` is "Face-down spell" when its source is a face-down card this viewer may not identify, since Forge's words
  begin with the card's name.
- `manaCost?`, `rulesText?`, `rebalanced?`, `flipped?`, `lying?`, `whole?` — as on a card. `rulesText` is a spell's only, never on an
  ability, a trigger or a hidden spell.
- `targets` — `[{object: "card:N"} | {object: "stack:N"} | {player: seat}]`, through every part of the spell. A spell
  targeted on the stack is named as its stack entry.
- `why?` — why a trigger triggered, from what Forge stored on it.
- `copy?` — true on a copy of a spell (Fork's, a storm copy) or of an ability (Strionic Resonator's), and on a copy that was
  cast (a prepared spell; it has no `copyOf`). `copyOf?` is the `stack:N` it copies, while that is on the stack.
  `artOwner?` as on a card.
- `group?` — on a copy put onto the stack, the batch it was made in (`copies:N`: storm's four, Fork's one). Stable while it
  lasts. `copyingId?` — the id it had in `copying` on its way.
- `counters?` — true on a spell that counters a spell or an ability, as Forge says
- `splitSecond?`, `cantBeCountered?` — true on a spell with split second, or one Forge says no counterspell can counter
  (Abrupt Decay). Only on a spell this viewer may identify.
- `ward?` — true on a ward trigger, from Forge's keyword origin, never its words.
- `from?` — `"monarch"` or `"initiative"` on a trigger that is that designation's own. The page raises it from the crown or
  token.
- `rest?` — `{ms, arriveMs}`, on the TOP entry alone, while the game holds the pass that lets it resolve because nobody was
  asked about it (`StackRests`). The worker waits `ms` after this board. `arriveMs` of it is the allowance for the card to
  reach the stack on the slowest screen: 3400 for a cast spell, 700 for an ability, trigger or copy, 0 in a run. `ms` is
  5900, 3200 or 800 to match. Against the computer a cast spell's are an ability's (700 and 3200), and the page's
  `REST_OVER` `{entry}` ends the rest at once. The same on every board; it names no card, reason or seat. Presentation only (PROTO-007): the
  page draws its ring, and the entry leaves with the next board.

What its caster chose, announced as it was cast (CR 601.2b-c) and so public. Only on a spell (copies too, in `copying`), and
never for one this viewer may not identify:

- `x?` — the X paid, when its cost has X.
- `modes?` — `[{text, chosen}]`, every mode of a modal spell in printed order.
- `extra?` — any of `kicked`, `overloaded`, `evoked`, `entwined`, `escalated` (escalated: the keyword, and more than one mode
  chosen, as Forge has no such check).
- `kicks?` — multikicker's count, when kicked.
- `hits?` — an overloaded spell's `["card:N"]`: the permanents its effect affects now, asked for each snapshot (none when
  its filter has X).
- `targets[].amount?` — the share the caster chose for that target, only for a spell divided as its caster chooses (Arc
  Lightning, not Fireball's even split).

**`copying`** has the copies on their way onto the stack (storm's, Fork's, a Resonator's), shaped as stack entries, top
first: id `copying:N`, and `aiming: true` on the one being asked "new target?". `targets` has none while they are being
chosen. Each is listed while it is asked, and while Forge holds it until its maker has resolved; then it is on the stack
with the same `group`. A copy put onto the stack is never in `casting`, since it is not cast. Public.

### Combat

- `combat?` — while there is one: `attackers` `[{id, target: {player: seat} | {object: "card:N"}}]` and `blocks`
  `[{blocker, attacker}]`. Forge's record. Public, except that attackers and blockers still being chosen are only on the
  chooser's own board until the declaration is done.
- `blockerCandidates?` — from the attack until the blocks, the creatures the game offers the defending player as blockers, and
  those blocking: `["card:N"]`, by the blockers question's own test. Public.
- `blockRefused?` — a lone block the game refused this round because the attacker has menace, when the defender says "done":
  `[{attacker, blockers: ["card:M"], why: "menace"}]`. The creatures are still in `combat.blocks`. Sent to every viewer once,
  so both pages pop the attacker's menace square. Any other refusal is the defender's `refused` alone. Public.

### What happened since the last board

These say what changed, so the page can show it. They are presentation hints, never authority: the board is.

**`moves?`** — the cards moved, as Forge moved them: `[{card?, from: {zone, seat?}, to: {zone, seat?}, why?, spent?, into?,
via?, where?, last?}]`.

- `zone` is `battlefield`, `hand`, `library`, `graveyard`, `exile`, `stack`, `command`, `sideboard`, `merged`, `other` or
  `nowhere`. A new token comes from `nowhere`. A copy of a spell ending on the stack, or a cast copy (a prepared spell), goes
  to `nowhere`: it ceases to exist, never into a graveyard.
- `card` is there only when the card is not now in a zone hidden from this viewer: never the other player's draw, nor a Bolt
  bounced back to its caster's hand. The page pairs such a move with the card gone from the board it drew.
- `why`, only with `card`:
  - `destroyed` or `sacrificed`: it left the battlefield that way.
  - `died`: a creature to a graveyard, neither destroyed nor sacrificed.
  - `cycled`, `discarded`: from a hand to a graveyard.
  - `countered`: off the stack, while another card's spell or ability resolves.
  - `fizzled`: a spell that did nothing, every target gone or no longer legal, wherever it goes.
  - `flickered`: a permanent exiled and returned in the same round (Ephemerate, Cloudshift). It is ONE move, from
    `battlefield` to `battlefield`, `via: {zone: "exile", seat}`. A return in a later round (Flickerwisp) keeps its two moves.
- `into` — the permanent this card merged into (a meld partner to exile, a mutating spell to `merged`). Only with `card`.
- `where` — on a move into a library: `top`, `bottom` or `shuffled` (Forge shuffled that library later in the same round,
  which replaces any place). Absent when it went elsewhere in it. Public, so sent with or without `card`.
- `last` — `{power, toughness}`, a creature's size as it last stood on the battlefield. Grasp of Darkness on a 4/4 says
  `{0, 0}`, though the card in the graveyard is a 4/4 again. Sent only for a move whose `card` was sent, and only from the battlefield;
  it stays if the `card` id is withheld later.
- `spent` — true on a sacrifice that used the card up and did not kill it: paid as a cost (a Treasure, a Clue, a fetch land,
  Village Rites' creature), by its own resolving ability (Ball Lightning), or by the rules ending a Saga. An edict (Diabolic
  Edict, Innocent Blood) is never `spent`. Only with `card`.

**`damage?`** — the damage dealt: ONE combat damage step or one spell. `{key, hits: [{source, target, amount}]}`; a new key
is a new wave. A combat step sends the board even when nobody is asked anything, so first strike and regular damage are
always separate waves. All public.

- A hit may carry `deathtouch: true`, and on a player `infect: true` (it gave poison counters, not life; CR 120.3b).
- Prevented damage (Fog, protection from a colour, "prevent the next N") is a hit of its own, `{source, target, amount: 0,
  prevented: N}`, where it would have landed in the wave. A wave is sent even when ALL of it was prevented. `by` is
  `"shield"` when a shield counter stopped it, `"prevent-next"` when a "prevent the next N" shield did.
- A combat step's wave adds `combat` (`"first-strike"` or `"regular"`), `fights` `[{attacker, defender: {player} |
  {object}, blockers: [...]}]` (Forge's combat as the step began, the dead included, blockers in the order they were declared) and `gains`
  `[{player, amount, source?}]` (life gained as it was dealt; the source only when the gain is exactly what it dealt).
- A fight or bite spell's wave (Prey Upon, Ram Through) adds `fight: true` and `fights` in the same shape: a fight has
  `blockers: [defender]` (both strike), a bite has none. Never with `combat`.
- Combat damage to a planeswalker or battle that is not a creature is read from Forge's damage history, since Forge sends no
  event for it. Prevented damage is read as Forge asks a controller which damage replacement to apply
  (by reflection: `Survivors.DAMAGE_LIST`, VEND-004).

**`life?`** — every change to a player's life or poison, in the order Forge made them: `{key: "life:REV", changes: [{player,
kind, amount, source?, combat?}]}`; a new key is a new round. Public.

- `kind`: `damage`; `loss` (any other life lost: Sign in Blood, Gray Merchant, paying life); `gain`; `poison` (counters
  given: infect, toxic; a removal is not told). An infect hit is never `damage`.
- `amount` is above 0.
- `source` is the damage's source; a lifelink gain's; for poison, the one card whose damage gave it all, and absent otherwise; for any
  other loss or gain, the card whose spell or ability was resolving. Absent when not known, and removed for a seat that cannot see that card now (HID-001).
- `combat: true` for a combat damage step's change: the page plays those with the fights.

**The rest**, each absent when there is none, and each public:

- `shuffles` — the seats whose library Forge shuffled. The game's opening shuffles come with the first boards.
- `crewed` — the vehicles crewed: `[{card, by: ["card:N"]}]`, `by` the creatures tapped for it.
- `phased` — `[{card, out}]`: `out` true when it phased out, false when it phased in.
- `survived` — `[{card, how, by?}]`:
  - `regenerated`: a regeneration shield was used.
  - `indestructible`: a destroy effect aimed at it, or it holds lethal damage, and Forge left it on the battlefield. Forge
    says nothing itself, so the worker asks its state after the effect.
  - `umbra`: the Aura `by`, whose umbra armor was destroyed instead. It is read from Forge's keyword record, never a name,
    and is told here only: no way of surviving gets a report window (owner's choice).
  - `shield`: a shield counter was removed instead.
- `left` — stack entries that left without resolving: `[{stack: "stack:N", why: "countered" | "ended", by?: "card:N"}]`. They
  were countered (a counterspell, Stifle, a ward trigger) or ended (Time Stop). Only entries an earlier board showed. A
  countered spell keeps its card move too.
- `pulse` — `{key: "pulse:N", cards: ["card:N"]}`: permanents whose identical replacement effects were applied without a
  question (two Leylines of the Void). The page pulses them gold once per key.

### History lists

- **`rolls?`** — the last six dice rolled: `[{n, seat, source, name, sides, results: [final]}]`. `n` only grows. Public.
- **`payments?`** — what each payment step paid, the last 24, to every seat: `[{n, seat (who paid), payment (shared by one
  payment's steps), for?, kind, cost?, owing?, mana, back?}]`.
  - `for` is the card paid for. `kind` is `cast`, `spell`, `ability`, `trigger` or `tax` (an attack or block tax; `for` is
    the creature).
  - `cost` is `"{2}{B}{B}"` as it began; `owing` is what is due after this step.
  - `mana` is `[{colour, shard?, from}]`: `colour` W, U, B, R, G or C; `shard` the symbol it paid (`"1"`, `"B"`, `"B/G"`,
    `"B/P"`); `from` a `card:N`, `"pool"` or `"life"`.
  - `back` — the `n` of a step this record takes back: a permanent tapped for the payment was untapped.
  - A spell still being cast, and a face-down card's ability, keep `cost`, `owing` and `shard` to their payer; a
    colour that was picked to fit the cost is `C` to the others.
  - A card now in a hidden zone has no `for`, and its mana says `from: "unseen"`.
- **`playLog?`** — this round's play log lines for THIS seat, written by the worker from Forge's events with only what the
  seat may identify at that moment, never from Forge's game log: `[{n, rev, turn, active, step, kind, parts, life?,
  private?}]`.
  - `n` is per seat and only grows. `rev` is this snapshot's revision. `active` is whose turn it is.
  - `step`: "Beginning", "Main 1", "Combat", "Main 2", "End", "Before the game".
  - `kind`: `turn`, `draw`, `land`, `spell`, `ability`, `trigger`, `combat`, `damage`, `death`, `life`, `move`, `reveal`,
    `other`.
  - `parts`: words, `{player}`, or `{name, known, id, owner, seat, label?, token?, faceDown?, printing?, art?}`.
  - `life`: `[{seat, total}]`. `private`: only this seat was told this much.
  - The server keeps each seat's last 2,000 lines, and puts the whole log in the board it sends a connection that just
    arrived.
  - The public view has only the lines every player may read alike ("Bob drew a card"), never one Forge showed one seat, and
    never `private`. Its first board brings the game's log so far (its last 2,000 lines).

**`kept`** (server to browser only). `payments` and `rolls` are sent once per connection. The worker still builds each whole,
and the server stores the whole board. But each connection remembers the lists its page holds, and a board carries only the
entries that page lacks, with `kept: {payments?: m, rolls?: m}`: "keep the last m of the list you hold, then add this
board's". No key at all means nothing new.

- A list not named in `kept` is whole.
- `kept` names `m` only when the last `m` entries the page holds ARE the first `m` of the new list, so the rebuild is the
  worker's list exactly. A changed entry (an id removed as its card goes into a hand) or a list that started again (Karn's
  restart) goes whole.
- A connection's first board has every list whole: on join, reconnect, a second tab, and for a spectator.
- A board older than one already sent on the connection goes whole and is not remembered; the page drops it.
- The page rebuilds the whole board before reading it (`frontend/src/match/history.ts`, `withHistory`; server
  `BoardHistory.kt`). Browser tests that re-send a board use `WholeBoards` (`test-boards.ts`). Lab traces, the worker's
  output, always carry the lists whole.

## Reports: `action` and `reveal`

A report window tells a player what somebody else did.

### `reveal`

The cards Forge last showed this viewer, face up: `{key, stamp, title, cards, by?, source?, said?, why?, marks?}`. Each card
may carry `to`, where it went once that is settled. A newer reveal replaces it; a new turn does not.

- A plain reveal of a seat's own cards that another seat was shown too is in the other seat's `reveal` only, unless a card
  went back into the library.
- A reveal before a game has begun has no window: the worker only logs it.
- A card revealed from an opening hand (Chancellor of the Annex) is the other player's `reveal`, with `by`, `source` and
  `said` ("Bob revealed Chancellor of the Annex from their opening hand."). It lasts through the first turn.
- A card that specialized, flipped or was turned face up is the other player's `reveal`, never shown to the player who did
  it: `by`, `source` (the card as it was, or the face-up card's name), `said` ("Skanos, Dragon Vassal specialized into
  Skanos, White Dragon Vassal.", "Bushi Tenderfoot flipped into Kenzo the Hardhearted.", "A face-down card was turned face
  up: Grizzly Bears."), the chosen colour's plate in `marks` for a Specialize card, and no card `to`.

### `action`

Who did what, in this reader's words, with only the cards that reader may know: `{key: "action:N", stamp, by, byWords?,
source, said, cards, marks?, gathered?, earlierCards?}`.

- It is **never told to the player who made the choice**; the table below has the few exceptions.
- `by` is the seat that acted. 0 is the game's own report: `byWords` is then "Your deck", drawn under the game's shield.
- `cards` may be empty. Each has the report's own id, `action:N:I`; a card hidden from the reader is a nameless back.
  - `to` — where it went: `hand`, `top`, `bottom`, `library`, `shuffled`, `graveyard`, `exile`,
    `battlefield`, `out`.
  - `table` — that card's id on the table, so pointing at a row lights it. Sent ONLY while this reader's own snapshot shows
    that card in a board list (battlefield, hand, otherHands, casting, graveyard, exile, command, libraryTop, sideboard,
    companions) and the reader may identify it. Never a card only on the stack, nor one in a hidden zone
    (`HiddenIds.keepTableLinks`).
  - `toSaid` — in a fizzle report, where a card the spell aimed at is now, in the reader's words ("in Bob's hand"). Only
    while the reader may see it.
- `marks` — pictures that are not cards, in order: `{kind: "color", color}` for a colour chosen, `{kind: "coin", won}` for a
  flip, `{kind: "dungeon", dungeon}` for a dungeon completed.
- `gathered` — the older reports this reader has not closed, oldest first, at most nine (`ReportBook.ROWS`). Each is a whole
  report of its own, never with a `gathered`.
- `earlierCards` — the names of the open reports older than those, for the column's footer ("Earlier: ...").

A report stays until its reader closes it; a new turn does not clear it. `ReportBook` keeps at most 40 in all, for every reader together, and the oldest
goes first. The page
sends `REPORTS_CLOSED {upTo}`, the server sends the worker `{seat, upTo}`, and the reports up to that stamp are gone for
that seat only. The same message closes the seat's plain `reveal` when its stamp is not newer. At a restart every open report
is forgotten for every seat before the restart's own report is made.

**What is reported.** The names in capitals are the worker's (`ActionReports.Kind`). They are not on the wire.

| Report | Said (example) | Told to |
| --- | --- | --- |
| library and hand actions, a mill | "Bob milled 10 cards." Counts in figures; one is "a card" | every seat but the one who chose |
| COUNTER, RETURN | "Bob countered your Giant Growth.", "Bob returned Grizzly Bears to their hand.", "Bob exiled ... from your graveyard." A card out of a graveyard or face-up exile is shown as it was there | every seat but the one who did it |
| BOUNCE | "Bob returned your Grizzly Bears to your hand.", "... put your Serra Angel on top of your library.", "... shuffled ... into your library." | only the owner of a card the OTHER player sent back |
| CYCLE | "Bob cycled Forgotten Cave and drew a card." The card drawn is never named | the other seat |
| CHOICE | "Bob chose white.", "Bob named Lightning Bolt.", else Forge's own words | the other seat; a coin flip goes to both ("You flipped a coin and won."): it is luck, not a choice (owner's choice) |
| EMPTY_LOOK | "You looked at Bob's hand. It has no cards." | the one shown it (Duress on an empty hand: both seats) |
| FIZZLE | "Alice's Lightning Bolt did nothing: its target was gone.", "Your Lightning Rift did nothing: you couldn't pay {1}." | both seats |
| COUNTER_ABILITY | "Bob countered Prodigal Pyromancer's ability with Stifle." No card moves for it; its card is the ability's source where it is now | the ability's controller, never the one who countered it |
| RETARGET | "Bob changed your Lightning Bolt's target to Spellskite." ("... to you."), when a stack entry's targets differ after a change-targets effect. Its cards: the spell, then the new target when it is a card | that spell's controller, never the one who changed it |
| PHASE | "Bob's permanents phased out until Bob's next turn." Named cards when not all. Plus "Bob's life can't change." when an effect the same spell made holds that static for them (Teferi's Protection) | the player it was not done by |
| EXTRA_TURN | "Extra turn: this is Alice's turn again.", at its start. `source` is the card whose AddTurn effect resolved for that player, newest first; the card is shown where it is now | everyone but the player who played that card |
| EXTRA_COMBAT | "Extra combat: Alice attacks again.", when a combat phase begins and the turn has had one (Aurelia, Relentless Assault). A player given one by someone else reads "you attack again." or "your turn again." | everyone but the player who played that card |
| END_TURN | "Bob ended the turn: the spells on the stack were exiled." ("Bob ended the turn." when nothing else was there). Its cards: every spell exiled off the stack, Time Stop too | every seat but its controller |
| SKIP | "Bob's Meditate: you skip your next turn.", "Bob's Fatespinner: you skip your next combat." ("Bob's Meditate: Bob skips their next turn." to another reader). Told when the effect resolves, since Forge says nothing when the turn or step is later skipped | every seat but its controller |
| RESTART | "Bob restarted the game. This is game 2." The card that did it, as it was | the other seat |
| CONTROL | "Bob is playing your turn.", when a turn began or control came during it; once per controlled turn | the controlled player |
| SEARCH_CONTROL | "Bob controls you while you search your library." (Opposition Agent). On no board after the search, closed or not. Not told to a player already told CONTROL | the searching player |
| SEARCHED_FOR | "Bob searched your library for you and exiled Grizzly Bears.", "... and found nothing.", "..., putting Grizzly Bears into your hand." What was found is named only where that player sees it now | the player whose library it was |
| HAND_EXILE | "Alice exiled your Hill Giant.", when another player chooses the card (Appetite for Brains, Castigate, Brain Maggot) | the hand's owner, never the one who chose |
| TRAMPLE_KEPT | "Bob put all 5 on your Grizzly Bears; none trampled over.", "Bob put 4 on your Grizzly Bears; one trampled over.", once that damage step is over, when a blocked trampler could trample over and its player kept the extra on the blockers. Its cards: the attacker, then each blocker (`to` `graveyard` for one that died) | the defending player, never the one who chose |
| DUNGEON | "Alice completed Tomb of Annihilation." No cards; its map is the mark | the other player |
| ANTE | "Ante isn't played, so every copy of ... was taken out of your deck." The game's own report: one card per name, face up by its printing, `to` `out` | that deck's owner, from the first turn (never over the opening hand) |
| COMPANION | "Pat's companion is Lurrus of the Dream-Den." | every other player, once the opening hands are kept |
| NO_COMPANION | "... can't be your companion: this deck has no sideboard." The game's own report; only for a deck with no sideboard and no chosen companion | that deck's owner, once the opening hands are kept |
| FOUND_NOTHING | "Burning Wish found nothing: your sideboard has no card it can take.", or "... this deck has no sideboard." | the player whose card it is, alone |
| CANT_PAY_YET | "Proxic can't do this yet: ... Nothing happened, and your {R} is back." | the player whose spell or ability it was, alone |
| STICKER | "Pat put a size sticker on Aerialephant. It's now 5/4." | every other player |

**A quiet result has no report.** A bounce, a return or a counter is told to nobody when the animation told it all: its spell
or ability on the stack aimed at every card shown; each went to a hand, a graveyard, face-up exile or the battlefield, all to
one place; nothing was shown, looked at, shuffled or chosen while it resolved; and nothing else moved but a draw and the
source (`ActionReports#quiet`). The play log keeps its line. A library (Griptide), no arrow (Evacuation) or another result
(Psychic Strike's mill) keeps the report.

A die roll is no report: it is in `rolls`, shown in its tumbling window on both boards.

## Questions: `DECISION_REQUEST`

A question goes to the asked seat only, and so does everything in it. Its plain fields are listed in `MATCH_PROTOCOL.md`;
this section explains the ones that need it.

### Options

`options` is `[{actionId, label, objectId?, payable?, cost?, types?, use?, fight?, role?}]`.

- `objectId` — what the option is about: `card:N`, `stack:N` or `player:SEAT`, so a board answers by clicking the object. The
  worker derives it. Players go by SEAT: Forge's number in `target:player:0` is not a seat. Several options may share an
  object (a card's abilities).
- `payable: false` — Forge says it cannot be paid right now (its mana solver in test mode, plus every other cost part). It is
  shown dimmed and can still be chosen: Forge refuses it. Absent means payable.
- `cost` — what it costs now, Forge's reckoning. `types` — a named card's type line.
- `use` — `{kind, title, line?, cost?}`, for a card that can be played or thrown away for something: `kind` is `land`,
  `spell`, `cycling`, `landcycling`, `channel` or `facedown`.
- `role` — `yes` or `no` on a yes/no question, so the page never reads a label.
- `fight` — on a **"Change split"** option (`split:card:N`), on the attacking player's own priority question at declare
  blockers: one per blocked attacker with trample whose damage beats its blockers' total lethal. It has the shape of
  `arrange.damage`, `{damage, attacker, blockers: [{card, lethal}], trample}`, plus `usual` `{blockers: [n...], player: n}`,
  the split made at damage when the player changes nothing. It has no `objectId`: the board draws it as its own button under
  `attacker`. When chosen, the damage question is asked at once, the worker keeps the answer for damage, and the same priority
  question comes again.

### The question kinds that need a word

Each is asked one at a time, and most are ports of Forge's own human controller.

| `kind` | What it asks |
| --- | --- |
| `chooseTargetsFor` | targets, spells ON THE STACK too, as `target:stack:N` with the snapshot's own id. For a copy (Krark) it offers NEW targets: the prompt starts "New target for", and passing keeps the ones it has |
| `divideAsYouChoose` | once every target of a divided spell is chosen: one share per target but the last, `divide:N`, from 1 up to what leaves 1 for each target after it. A share with one possible amount is not asked |
| `applyManaToCost` | mana for a cost; also `mana:life:phyrexian`, 2 life for a Phyrexian symbol, paid only when the whole cost is |
| `chooseCardsForConvokeOrImprovise` | a creature or artifact to tap, or pass when done; Forge decides what it pays |
| `chooseOptionalCosts` | entwine, kicker, spree ...: any number, pass when done |
| `chooseSingleStaticAbility` | which of several effects applies first |
| `CostDiscard` | the cards to discard as a cost (escalate) |
| `chooseEntitiesForEffect` | "up to N" cards, pass when done; delve and discarding by an effect too |
| `chooseNumber` | a number Forge allows, `number:N` (Harnessed Lightning's "pay any amount of energy") |
| `chooseSingleCardFace` | one face from Forge's list (which dungeon); one face alone is not asked |
| `chooseSingleSpellForEffect` | one of several abilities (which room of a dungeon next) |
| `chooseSpellAbilitiesForEffect` | N different abilities, one at a time (Mind Bend: a colour word or a land type) |
| `arrangeForScry` | scry 2 or more, in the card tray: first the cards for the BOTTOM ("... then Done"), then "Which goes on top of your library?" one at a time |
| `willPutCardOnTop` | one card, "Top" or "Bottom", as for scry 1: `arrange.to` is `bottom`, and `arrange.clash` is true for a clash (both top cards revealed to both players) |
| `chooseSingleEntityForEffect` | one card; also "Choose the card that keeps the stickers." (CR 123.5c), mandatory |

A cost paid while something resolves ("unless you pay", paying energy) uses the confirm, mana and `chooseEntitiesForEffect`
questions.

### Searchable questions

Naming any card (Pithing Needle, Meddling Mage) allows about 34,000 names, too many to send. So the player **searches, then
picks** (owner's choice), and the answer is still one of Forge's options.

```text
server → browser  DECISION_REQUEST         searchable: true, optionCount: 34334, options: []
browser → server  DECISION_SEARCH          decisionId, query
server → browser  DECISION_OPTIONS         decisionId, query, total, options: [{actionId, label, cost?, types?}]  (best 50)
browser → server  DECISION_RESPONSE        decisionId, actionId   (as for any question)
server → browser  DECISION_SEARCH_REFUSED  decisionId, reason
```

The server enforces these, so a client cannot get round them:

- Only the player being asked may search, and only the question outstanding. A search is not an answer: nothing in the game
  moves.
- **The answer must be a name this player was sent** in a `DECISION_OPTIONS`. A guessed id is refused before Forge sees it,
  even when Forge would allow the name.
- Results are ranked: an exact match, then a name that starts with the text, then a word that starts with it, then anywhere.
  A name is judged at the text's first place in it, so one where it first appears mid-word ranks "anywhere" even if a later
  word starts with it. Case and accents are ignored. `total` is how many matched; only the best 50 are sent.
- A query is trimmed and cut to 64 characters.

The worker holds every allowed name in its decision gate and checks the answer against them. The list is Forge's, filtered by
the effect's own rule.

### What a question is about: `about`

`{name, kind, from?, card?, seen?, act?, effect?, keyword?, copy?, copies?, untap?, kept?, cancel?, title?, line?, vote?, pay?,
then?, ...}`. On the wire from the worker every value is text.

- `name`, `kind` (`spell`, `ability`, `trigger`, `card` or `tax`), `from` (a spell's zone), `card` (the card itself),
  `keyword` ("Equip", "Fortify", "Foretell"), `effect` (what the ability does).
- `copy`, `copies` — copy N of so many copies of one trigger going on the stack together, so one answer can serve them all.
- `untap`, `kept` — what backing out gives back: some cards untap; the cards whose mana can't be undone.
- `cancel` — what backing out does: `stop` (only stops choosing new targets), `cast` (cancels the spell), `decline` (the Esc
  button is "Don't pay").
- `title`, `line` — a cost with several parts: the whole question ("Pay 1 life and sacrifice which creature?") and the line
  under it ("Click the creature. That pays both."). All parts are asked before any is paid, so a refusal at any of them has
  paid nothing. `act` is the button of a window with nothing to choose ("Pay both", "Pay all").
- `vote` — on a vote, the seat whose vote it is: not always the one asked (Illusion of Choice).
- `pay`, `then` — a payment for an activated ability (`applyManaToCost`): what it is for, after "Pay {R}" ("to cycle
  Forgotten Cave"), and the line under it ("Then Forgotten Cave goes to your graveyard and you draw a card.").
- **A tax** on an attack or a block (`kind: "tax"`): `name` the sources ("Propaganda and Ghostly Prison"), `tax` `attack` or
  `block`, `creature` its name, `card` and `seen` the creature, `source` the first source on the battlefield (the window's
  picture), `sources` every one, one `card:N` per line (lit), `pay` "for Grizzly Bears to attack". The prompt is
  "Propaganda: pay it, or pass and Grizzly Bears doesn't attack."
- **An "unless" cost**: `cancel: "decline"`, `unless` what is paid for ("Giant Growth"; absent when it is no one card),
  `decline` what passing does ("Giant Growth is countered."). The prompt is the asking card's sentence.

### Other fields of a question

- `owing` — on `applyManaToCost`: the mana still due, `"{1}{R}"`. The buttons do not repeat it.
- `refused` — why the game refused the answer just given, on the question asked again: an attack or block a rule forbids ("That
  attack breaks a rule: ..."; the combat button's note), a name the card won't take ("Forest can't be named here. Try another
  card."; red in the naming window), or a spell or ability taken back for its targets ("Shock wasn't cast: you must choose a
  Flagbearer if you can."; on the caster's next priority, the act button's note).
- `notNow` — on a priority question: `{objectId: [{label, why, use?}]}`, words only.
  - Each of the asked player's permanents' abilities NOT offered now ("Needs 7 loyalty (it has 3).").
  - A hand card whose every option throws it away (cycling, landcycling, channel): the play it can't make, first, with `use`
    `land` or `spell` (`{label: "Play it as your land", why: "You've already played a land this turn", use: "land"}`). A page
    never answers such a card on one click.
  - A spell left out for want of a target ("No spell to counter"), foretold in exile, or in hand on a card with something else
    offered. A hand card with nothing offered says why in `unavailable`.
- `earlier` — on `choosePermanentsToSacrifice` during an "each player" effect: `[{seat, cards: [{id, name}]}]`, each player asked
  before this one and the cards of their choice that are now in a graveyard, in the order chosen. A player who sacrificed
  nothing has no row. The window opens with it ("RudeLeft sacrificed Abattoir Ghoul and Makeshift Mauler.").
- `nextSeats` — **worker to server only**, on the same question (Barter in Blood, Innocent Blood): the seats the game asks after
  this one, in Forge's order, each with at least one card it could sacrifice. The server reads it for `MATCH_ASKING.doing` and
  never forwards it.
- `subjectFor` — **worker to server only**: `{seat: "card:N"}`, the question's card as each OTHER seat knows it, for that seat's
  waiting line.

### Cards picked one at a time: `picking`

`{word, tone, lean?, picked: [{objectId, actionId, label}], least?, most?}`, on a cost paid by picking cards one at a time:
CostTapType, CostUntapType, CostSacrifice, CostExile, CostCollectEvidence, CostForage, CostReturn, CostPutCardToLib,
CostReveal, CostBehold, CostDiscard, CostExiledMoveToGrave, CostUnattach, `chooseCardsForCost`,
`chooseCardsForConvokeOrImprovise`, `chooseCardsForSplice`, `enlistAttackers`, `exertAttackers`, `chooseContraptionsToCrank`,
`chooseCardsToRevealFromHand`.

- `word` is the ribbon: TAP, UNTAP, SACRIFICE, EXILE, TO HAND, TO LIBRARY, TO GRAVEYARD, REVEAL, BEHOLD, DISCARD, UNATTACH,
  GIVE, ENLIST, EXERT, CRANK, SPLICE; PAY for a cost not named. `tone` is `tap`, `untap`, `sacrifice`, `exile`, `hand`, `library`, `reveal`, `discard` or
  `other`.
- `lean: true` — picked to tap: the card leans as a tapped card does.
- `picked` is in the order picked. Each `actionId` (`unpick:card:N`) takes that card back. The question accepts it, but it is
  never listed in `options` (worker `CostPicks`; server `LiveMatch`).
- `least`, `most` — how many the question needs, when the game says.
- Except for mana (below), the other player and the spectators are told nothing until the cost is paid. Forge pays it at the end, and convoke's mana
  balls are sent once the picking is over, for the same reason (`scripts/lab/check-pay-picks.py`).
- It is also on `chooseEntitiesForEffect` when two or more CARDS may be picked one at a time (Escape, Delve, a search's "up to
  two", Brainstorm's "to the top"). `word` and `tone` then say where the cards go: EXILE/`exile`, TO HAND/`hand`, TO
  LIBRARY/`library`, TO GRAVEYARD or PICK/`other` (a plain dot). Not on a single pick, not when a player is among the options,
  and not on Fact or Fiction's split, whose window lays its picks out itself. Brainstorm's picks are gems on the hand's cards,
  then Done and the order window. Elsewhere the page keeps each picked card in the window, dimmed, with its sign, and a click
  sends its `actionId`.
- It is also on `applyManaToCost`: the permanents tapped for this payment that can still be taken back. `word` is TAP, `tone`
  `tap`, never `lean`, no `least` or `most`. These steps are not held back: each goes into `payments` at once.

### How a window lays a question out: `arrange`

Card trays:

- `to`, `first`, `shuffle` — where the cards go, which end the first pick lands at, and whether "you may shuffle" follows.
- `zone` — the hidden zone the cards are in: `library`, another player's `hand`, the chooser's own `sideboard`, or `other` when
  they share no one hidden zone and the player's board does not show them all (a spellbook's three, Turtles Forever). With
  `other`, all of them are in `looking`.
- `owner` — with zone `hand`: whose. The server reads both for that seat's waiting line, "Choosing from your hand".
- `why` — with zone `hand`: per card shown in `looking` but not offered, the reason in plain words ("mana value 1", "a land",
  else "can't be chosen"). Only cards Forge showed the chooser, and never in a snapshot.
- `split` — Fact or Fiction's cards are being split; `piles` `[{cards, count}]` the two to choose from; `says` the card's words.
- `companion` — see "The optional sideboard".
- `discard` — on `chooseCardsToDiscardToMaximumHandSize`: how many cards are still to go. The game asks one at a time; the page
  lets the player pick them all.
- `sources` — on `orderSimultaneousAbilities` for a mutated creature, by option id: `{card (one of its merged), name, place: "top"
  | "underneath", says}`.

Numbers and shares:

- `number` — on `announceRequirements`, `chooseNumberForKeywordCost` and `chooseNumber`: `values` (each option's number, in the
  options' order), `canMake?` (mana that can be made; absent when no mana is asked), `keyword?` and `each?` (multikicker,
  `"{2}"`), `says?` (the card's sentence), `counts?`. Each option's `cost` and `payable` say what it costs and whether it can be
  paid. `counts` is absent for an X, else:
  - `bid`: Pain's Reward's starting bid, asked as the spell resolves, mandatory.
  - `extra`: an optional extra cost paid that many times (Taste of Paradise, the Adversaries, Primitive Justice). The options
    are "None", "Pay it once", "Pay it twice", "Pay it 3 times", each priced; `each` is the cost paid once; it can be passed.
  - `energy`: how much energy to pay, for the 14 cards that ask it as they resolve (Harnessed Lightning). What is answered is
    paid, with no second question.
  - `votes`: two or more extra votes (Ballot Brokers); `says` names the cards that give them. One extra vote is a `confirmAction`.
- `divide` — on each share of a split: `total`, `what` (`damage`, `counters` or `amount`), `targets` `[{object, lethal}]` in the
  order chosen, `at` (this share's target), `values` (each option's amount). The last target takes the rest unasked.
- `damage` — combat damage to split among blockers: `{damage, attacker, blockers: [{card, lethal}], trample, divides?}`.

Targets and names:

- `named` — on a `chooseCardName` from a short list the card gives (The Duke of Midrange, a spellbook): `cards` `[{name, types, text}]`
  in the options' order, and `does?`, what the choice does: `cast`, `mayCast` (a free copy), `mayPay` (its cost is paid), `hand`,
  `battlefield`.
- `targets` — on every `chooseTargetsFor`:
  - `chosen` — the snapshot's ids of the targets chosen so far, in order. `back` — the answer that takes each one back, in the
    same order.
  - `enough` — a pass now goes on with them. `more` — how many more may be chosen. `least`, `most` — the game's own counts, the
    most held to what can be divided, so the window says "Choose up to 8 targets" and "2 chosen".
  - `cancel?` — the answer that backs out, `target:cancel`. It is always the LAST option and is not a target. It is there only
    where backing out is legal.
  - `may?` — a trigger the player may decline.
  - `mode?` — true when the target is for one mode of a modal spell (a charm, escalate). The page keeps that mode's line beside
    the big card.
  - `perTarget?` — what each target after the first adds to the cost (`"{1}"` for Fireball).
  - `afford?` — with `perTarget`: how many targets the player's mana pays for. The page says so when it is fewer than the card
    allows.
  - `usedUp?` — the chosen targets take all the player's mana, this much of it: no target is offered any more. `smallerX?` — a
    smaller X would leave mana for more. `evenly?` — the damage each chosen one takes, when it is divided evenly.
  - `earlier?` — how many targets were asked for before this one out of the same sentence (Rabid Bite's second: 1).
  - `damage?`, `other?` — this part's own fixed damage, and whether it must be another target (Arc Trail).
- `name` — on `chooseCardName` (searchable): `title` ("Name a nonland card"), `says`, `objects` (the cards this player can see
  whose names are allowed). Each search result carries `cost` and `types` ("Creature — Goblin Scout").

The rest:

- `attack` — what the creatures still offered can attack: `player:2`, `card:9`. `must?` — the name of a creature that must
  attack, while nobody attacks yet: no attack is not allowed.
- `block` — on `declareBlockers`: per creature offered, the attackers it can block: `{"card:4": ["card:9"]}`.
- `modes` — on `chooseModeForAbility`: `{num, min, repeat, budget?, spent?, chosen: [labels], paws: [per option], escalate?,
  cant?: [{at, text, why}]}`. `cant` has the printed modes the rules leave out now, greyed in their place with why; `at` is how
  many offered modes come before it.
- `dungeons` — the dungeons offered, each with its rooms.
- `dice` — on the roll questions: `{how: "reroll" | "nudge" | "swap" | "swapValue" | "ignore", sides, rolls, by: [{id, name}],
  price?, power?, toughness?}`.
- `binary` — on `chooseBinary`: Forge's BinaryChoiceType. `crankNext` — on `chooseSprocket`: the sprocket cranked next turn.
- `stickers`, `stickerName` — see "Stickers".

### What the others are told while one is asked: `MATCH_ASKING.doing`

A fixed word for what the asked seat is doing ("Splitting the cards", "Choosing"; absent for priority), never the question
itself. Spectators are sent it too.

- On `choosePermanentsToSacrifice` it is "Choosing what to sacrifice". A reader whose seat is in `nextSeats` reads "Choosing what
  to sacrifice. You choose next.", the same words however many creatures that reader has. Spectators, and the reconnect path, get
  the plain words.
- The other words are in `AskingWords.kt`. None says anything the other player could not already know.

## Watching

- `WATCHING` — to the players only: `count`, and `names`, who is watching by display name, each person once, sorted.
- `MATCH_ENDED` — to spectators only: `matchId, status, failureCode?, outcome?, winningSeat?, endedOnTurn?, reason?,
  concededSeat?, lossReason?`. The result fields are there only when there is a result: none on an abandon, a failed start or a
  server stop, only `outcome` `FAILED` and `endedOnTurn` when the worker failed, and no `winningSeat` on a draw. They are the lobby `MATCH`'s, by seat. The socket is closed next (1000 "game over").

## Only what changed

`/ws/matches/{id}?deltas=1`: the page says it takes deltas. It is a choice of format and nothing else. Without it (an older page,
a tool, a test) every board is a whole `MATCH_SNAPSHOT`. With it, each board after the connection's first is sent as what
changed since the board THIS connection was last sent:

```text
MATCH_DELTA   server -> browser, flat (envelope + these fields)
  gameEpoch   the game it belongs to (a new game is always a whole board)
  from        stateRevision of the board this connection was last sent (the base)
  to          stateRevision of the board it makes
  set?        {key: value}   top-level keys whose value changed or appeared, whole
  unset?      [key]          top-level keys the new board no longer has
  lists?      {key: {put?: [item], drop?: [key], order?: [key]}}
              a top-level list whose entries, old and new, are all objects with a unique `id` (the zones, the stack) or,
              with no `id`, a unique `seat` (`players`), patched by item: `put` each item new or changed, whole, in the
              new order; `drop` the keys of items gone; `order` every key in the new order, only when it is not "the kept
              items in their old order, then the new ones in put's order". Any other list goes whole in `set`.
  kept? payments? rolls?   the history lists, exactly as on a board
  whole?      TEST ONLY (PROXIC_TEST_DELTA_CHECK): the full board, to compare

MATCH_RESYNC  browser -> server: {have?: {gameEpoch, stateRevision}}
```

- Nothing is finer than one item: a changed card goes whole. Two values are equal when their JSON is equal, ignoring key order.
  The rule knows keys, lists and ids, never cards (ARCH-005). Server `BoardDelta.kt`, page `delta.ts` and the Lab gate
  `scripts/traces/check-deltas.py` are held together by `fixtures/delta/`.
- The page applies a delta only when its base (the last whole board it took, as sent; `MATCH_STEP` never changes it) has that
  `gameEpoch` and `stateRevision` = `from`. Revisions rise but are not consecutive for a seat, so "follows" means "builds on
  what I have", never "to = from + 1". Whatever the delta does not name is the base's own.
- A whole `MATCH_SNAPSHOT` goes instead on a connection's first board (join, reconnect, reload, second tab, a spectator
  arriving), a new game, every new turn (the checkpoint, its history lists whole too), a `MATCH_RESYNC`, a delta no shorter than
  the board, and whenever deltas are off. A board older than the base goes whole and is not remembered. The page takes a full
  board at any time.
- `MATCH_RESYNC`: a delta that does not fit is only ever a bug. The page asks once and drops deltas until a full board comes.
  With none in 3 s it closes the socket (`4000`) and the reconnect brings one. The server reads nothing from the message but
  that it came on this connection (`have` is logged and never acted on). It forgets the connection's memory and answers as to a
  new connection, without the hello: the stored board whole with the whole play log, the pending question, `MATCH_ASKING`. At
  most one a second; each is logged ("asked for a full board (had e/r, sent e/r)").
- Hidden information: a delta is made only from the connection's own last board and its new one, so every id it names is in one
  of them.
- Switches: `PROXIC_MATCH_DELTAS` and `PROXIC_SPECTATOR_DELTAS`, both on by default, are production settings.
  `PROXIC_TEST_DELTA_CHECK=true` is TEST ONLY, set in the local and CI overrides (`scripts/records/check-test-switch.py` keeps it
  out of the production files). It adds `whole` to every delta; the page compares it with what it rebuilt and logs
  `DELTA_MISMATCH` on a difference, which fails any browser test (`frontend/e2e/match-helpers.ts`).

## A connection that falls behind

Each match connection, a player's or a spectator's, has its own queue on the server. Whatever the game says goes into it at once,
and the connection's own coroutine sends it in order (the memory of what a page holds moves only as a board actually leaves). So
no page's socket ever holds up the game or another page.

- When a connection's oldest message has waited more than 10 s to go out, or 1,000 are waiting, it is closed with `4002`
  "behind" and nothing more is sent on it. The lobby's connections close the same way.
- The page treats 4002 as any lost connection (not as 1008): it reconnects, and its new connection's first board is whole.
- If even the close cannot be written within 2 s (a page that stopped reading), the server ends the connection without it. The
  page sees a dropped connection (1006) and reconnects the same way.
- It is logged as `match <id>: connection <c> fell behind (<n> waiting, the oldest for <ms> ms): closed`. Every connection's
  close line says how its queue went (`queue: most waiting <n>, longest wait <ms> ms`).

## Catch-up after a stall

A page whose line stalls (open, but nothing gets through) or drops and comes back is shown the moments it missed instead of
jumping to now.

```text
MATCH_SNAPSHOT, MATCH_DELTA, MATCH_STEP
              + sentAt          server -> browser: when this board or step was FIRST sent to the seat (ms, the server's
                                clock); kept with it, so a board resent on a resume carries the time it really happened
MATCH_BEAT    gameEpoch?, stateRevision?
                                server -> browser, players only: nothing else was sent on this connection for 2 s; the
                                board it was sent last (absent before one)
/ws/matches/{matchId}?deltas=1&resume=<gameEpoch>.<stateRevision>
                                browser -> server, on a RECONNECT only: the board the page holds (its delta base)
MATCH_CATCHUP from {gameEpoch, stateRevision}, count
                                server -> browser: the next `count` board and step messages are the ones missed after
                                `from`, oldest first, each with its own sentAt
CAUGHT_UP     (nothing)         browser -> server: the page's table is live again; no reply
```

- **Late.** The page keeps `skew`, the smallest (arrival - sentAt) over the connection, reset on each new connection. A board
  whose (arrival - sentAt) - skew is over 1,500 ms is late, and joins the catch-up instead of being drawn at once.
- **The beat** keeps a quiet line audible, so the page's silence check never fires on a healthy quiet game. The check: 5 s with
  nothing heard marks the connection stalled ("Reconnecting to the game…" shows after its 1.5 s settle), and 10 s closes it
  (`4001` "silent") to come back with `resume`. It starts only once the connection has been heard beating, so a spectator's,
  which is sent no beats, is never judged. A check that runs more than 2 s late (a hidden or frozen tab's timer) judges nothing.
  Giving up, the page treats the line as gone at once and does not wait for a frozen line's close.
- The page does not answer the beat. A beat naming a board newer than the one it holds (a board lost on the way) makes it send
  `MATCH_RESYNC`.
- **Resume.** The server keeps each seat's last 40 boards, and the steps between them, as they were sent (`SeatReplay.kt`), and
  the public view's. For `resume=e.r` it sends:
  - when the board is one of this seat's kept ones with newer messages after it: `MATCH_HELLO`, `MATCH_CATCHUP`, those messages
    (the first board whole, since a new connection has no base, then deltas), then the question and `MATCH_ASKING`;
  - when it is this seat's newest board: `MATCH_HELLO`, the question, `MATCH_ASKING`, and no board. The page sends `CAUGHT_UP`
    at once;
  - for anything else (older than the kept boards, another game, a number this seat was never sent, malformed): today's whole
    board with the whole play log, and the page goes straight to now.

  The numbers only ever choose among the seat's OWN kept boards, and the seat is the session's. A wrong one costs the page a whole
  board.
- A fresh page (a load or a refresh) never sends `resume`. It sends `CAUGHT_UP` once, when its first board is in.
- Spectators get the same from the public view's kept boards, only while `PROXIC_SPECTATOR_CATCHUP` is on (off by default, owner's
  choice).

## The game pauses while a player's connection is down

A player's game connection that drops pauses the game for everyone: nobody moves until the player is back and caught up (owner's
choice). A tab that is hidden or frozen still counts as connected while its connection is open, since the browser answers its
pings.

```text
(pings)       server -> browser, PLAYERS' match connections only: a WebSocket ping every 2 s; no pong 5 s after it closes
              the connection (Limits.MATCH_PING_MS, MATCH_PONG_WAIT_MS). The browser answers, never the page's script.
              Spectators and the lobby have 15 s / 30 s
MATCH_PAUSED  seat, since, awayAt, now, endNow?, back?
              server -> every page of the match, and every new connection right after MATCH_HELLO while it lasts: `seat`
              dropped at `since` (ms, the server's clock; `now` is that clock as it was sent, so the page can turn the
              times into its own). "End the game" opens at `awayAt`: the drop plus the away setting, or sooner once the
              seat's paused time this game reaches it. `endNow`: it is open already. `back`: the seat has a connection
              again and is catching up (the message is sent again then)
MATCH_RESUMED seat     server -> every page: `seat` is back, the game goes on
DECISION_REFUSED reason PAUSED
              server -> only the user who answered: the question stays and can be answered once the game goes on
HOLD / GO     server -> worker (no seat named): the game is paused / goes on. Only Arena's own waits stop (the not-asked
              pass, the passed step's 400 ms, the stack's rest), and run again in full after GO
              (a stack rest without its arrival allowance, so at most 2.5 s)
```

- **A seat drops** when its user has no open player connection to the match: the last tab closed, a refresh, the ping timeout. Of
  two tabs, either one open keeps it. A seat that never connected never drops, and spectators never count. The server pauses at
  once (`SeatLinks.kt`, `MatchPauses.kt`).
- **Refused first.** `LiveMatch.answer` refuses with `PAUSED` before every other check and before the claim that lets one answer
  through per question. So an answer read before the drop was forwarded once, and one read after is refused, never both.
  `DECISION_SEARCH`, `CONCEDE`, `REPORTS_CLOSED`, `END_FOR_AWAY` and chat stay allowed.
- **The game goes on** when every dropped seat has a connection again that is at least 2 s old and whose page said `CAUGHT_UP` at
  least 2 s ago, or one that is 8 s old. Then `GO` and `MATCH_RESUMED`.
- **The away clock** (`END_FOR_AWAY`) counts from the game connection's drop, not the lobby's. It is refused (`NOT_AWAY`) until
  `awayAt`.
- Hidden information: only a seat number and server times. Who dropped is public, and `HOLD`/`GO` name nobody.

## The game's connection, started early

A page load of `/game` or `/watch/<room>` opens its game connection beside "who am I", before the page knows its game, at an
address the server resolves:

```text
/ws/matches/current?deltas=1        a page load of /game: the game this user is seated in now (LAUNCHING or RUNNING);
                                    then exactly the id route's player connection
/ws/matches/watch/{roomId}?deltas=1 a page load of /watch/<room>: the game that room is playing, as a spectator
(close 4003 "no game")              nothing behind the address: no game, an unknown room, a game still starting, or the
                                    caller's own game on the watch address. Nothing is sent before it
```

- `resume` is not read on either address. Every reconnect uses `/ws/matches/{matchId}`.
- A room whose game just ended answers the watch address as the id route answers a spectator after the end: `MATCH_ENDED`, then a
  normal close.
- The page applies nothing until a `MATCH_HELLO` (or `MATCH_ENDED`) names its game. For another game, `4003`, or any close before
  that, it opens its own `/ws/matches/{matchId}` at once (without a reconnect's wait), and closes the early one once its own is
  open. So a seat is never left without a connection.
- What the early connection said before the page's code took it is replayed in order, and lateness is judged by each message's
  real arrival time.

## Close codes

| Code | Reason | Meaning |
| --- | --- | --- |
| `4000` | "no full board" | the page asked for a whole board and none came in 3 s |
| `4001` | "silent" | the page heard nothing for 10 s |
| `4002` | "behind" | the server: this connection fell too far behind (the lobby too) |
| `4003` | "no game" | the server: nothing behind an early address |

The standard ones used are `1000` "game over" (a spectator, after the end), `1013` "too many open pages" (a player's 21st open
connection: the page tries again) and `1008` (not signed in, or not a player in this
match: the page does not retry).

## Test-only: the Lab's deal

**Never in a real game.** The Mechanics Lab (`scripts/lab/lab.py`) may give a `START_GAME` seat a `labDeal`, so a scenario reaches
its moment in its first game instead of waiting on the shuffle. Every field is optional:

- `hand`, `top` — card names. After Forge shuffles the library and before it draws the opening hand, the hand gets `hand` (the
  rest of it from the top of the shuffle), and the draws after the opening hand are `top`, in order. Everything else stays as
  Forge shuffled it. The names are the deck's own, each copy named once.
- `battlefield` — taken out of the library after the shuffle, before the hand, and put onto that seat's battlefield before turn 1
  as if always there: no enters triggers, untapped, no summoning sickness. Counted with `hand` and `top` against the deck.
- `graveyard`, `counters` — cards put into the seat's graveyard the same way, and counters there before turn 1 as
  `"card:KIND:n"` (`"Ior Ruin Expedition:QUEST:3"`; `"me:ENERGY:4"` on the seat). Only `lab.py` sends them.
- `contraptions`, `attractions` — the top of the seat's Contraption or Attraction deck, in order, after Forge shuffled it. Counted
  against the deck sent.
- `dice` — `"dN:R"`: the game's next die results, in order, whoever rolls them (`"d6:6"`; seat 1's list, then seat 2's), then
  fair again. The worker puts its `LabDice` behind Forge's `MyRandom.setRandom`, only for a game whose deal names a die. Each
  fixed roll is checked against Forge's `GameEventRollDie`, and one that is not the planned one stops the game. A result no die
  shows (`"d6:7"`) is refused before the game.
- `cantPayYet` — cards whose cost the safety net takes back as "can't pay yet" (`GameHost.labCantPayYet`).
- `stickerSheets` — the sticker sheets, by name.

Why a player cannot use it:

- The worker accepts it only when started with `--lab-deal`. `lab.py` passes that. The server starts the worker as
  `java -jar <jar> [res]` (`workerCommand`) and adds `--lab-deal` only when the test switch below is on. Without the flag, a seat
  carrying a deal is refused: `ERROR LAB_DEAL_REFUSED`, no game.
- Nothing a player sends becomes the field. `WorkerFrames.startGameFrame` builds each seat field by field (`displayName`,
  `seatNumber`, `cards`, `stops`, and `labDeal` only from the server's own test-deal store). `WorkerFramesTest` "the start frame
  never carries the Lab's deal" checks it.
- A seat without it is dealt as in any game: no listener is even subscribed (`LabDealTest`). A deal the deck cannot make (a name
  it lacks, more than seven for the hand) is refused before the game.

## Test-only: exact test games

**Never set in production.** `PROXIC_TEST_DEALS=true` lets a browser test deal set cards, through the Lab's deal above. It is set
only in `docker-compose.local.yml` and `docker-compose.ci.yml`. CI's `scripts/records/check-test-switch.py` fails if
`docker-compose.yml`, `docker-compose.unraid.yml` or the `Dockerfile` names it at all.

With the switch on, and only then:

```text
POST /api/matches/test-deal        signed in + CSRF, like every /api/matches route
  {"players": [{"email": "<RudeLeft's>", "hand": [names], "top": [names], "battlefield": [names], "cantPayYet": [names],
                "contraptions": [names], "attractions": [names], "dice": ["d6:6", ...]},
               {"email": "<Pat's>", ...}]}
        each player by the email it signs in with; every list is optional
  204   queued for the NEXT match between exactly these two accounts (taken once; forgotten after 10 minutes)
  400   not two different players; more than 7 for a hand, 60 for the top, 40 for the battlefield, 10 that can't pay yet,
        15 Contraptions, 10 Attractions or 20 dice; a die that is not dN:R showing one of its faces; or a blank or
        over-200-character card name
  403   NOT_YOUR_MATCH: the caller is not one of the two
  422   NO_SUCH_PLAYER
```

When that match starts, each seat's deal becomes its `START_GAME` `labDeal` and the worker is started with `--lab-deal`. A deal the
deck cannot make fails the start (`LAB_DEAL_REFUSED`). The browser tests' helper is `startAMatch(..., { deal: { host, guest } })`
(`queueDeal` in `frontend/e2e/match-helpers.ts`).

With the switch off, as in production, the route is not mounted (404, nothing queued), the runtime has no store, and the worker has
no `--lab-deal` (`MatchRoutesTest` "a test deal is refused with the switch off", `TestDealLaunchTest`, `TestDealsTest`).

It is an endpoint of its own, not a field on `POST /api/matches`, because the browser supplies only the setup id when it starts a
match, never Forge options. A field there would sit in the production request body, switch or not; an unmounted route is no surface
at all. Hidden information is unchanged: what each seat is sent is still Forge's per-viewer answer.

## The computer opponent

A **`START_GAME`** seat with `"computer": "EASY"` or `"HARD"` is played by the worker itself (`computer-player/README.md`). It is
never asked a question, and what it reveals reaches the other seat as any player's would. A `CARD_POOL` card with
`computerAvoids: true` is one the engine marks as a card its computer player can't use well.

## Commander

The rules of a Commander deck and game are in `docs/game/OPEN_FORMAT.md` and `docs/features/0310-commander-two-players.md`.

- **Worker `RESOLVE_CARDS`** and **`START_GAME`** — a deck card with `section: "COMMANDER"` is dealt to Forge's Commander section.
  Every seat brings one or none does; when they do, the game is Forge's Commander (40 life, the tax, the damage rule).
- **`snapshot.commanders`** — `[{seat, place, id?, card, name, printing, manaCost, casts, damage}]`, for every viewer. `seat` is its owner,
  `card` the card as its deck brought it, described as any card but with no `id`, `manaCost` the cost printed on it, `casts` how
  often it was cast from the command zone (each adds {2}), `damage`
  `[{seat, dealt}]` the combat damage it dealt each player. `place` is `command`, `stack`, `battlefield`, `graveyard`, `exile`, and
  to its owner alone `hand` or `library`; to anyone who may not see where it is, `hidden`, the same for a hand, a library and a
  face-down card, with no `id`. A commander is left out of `command`.
- **A card's `commander: true`** — the card is a commander.
- **"Where does X go?"** — a yes-or-no question to its owner when it would leave for the graveyard, exile, a hand or a library:
  Command Zone, or Graveyard / Exile / Your Hand / Your Library.

## The optional sideboard

A deck may carry up to 15 sideboard cards; the rules are in `docs/game/OPEN_FORMAT.md`. Fixtures: `sideboard-deck` (a wish and a
companion, kept), `sideboard-unused-deck` (nothing uses it, left out) and `groups-5c` (the four sideboard groups).

- **Decklist** — a `// Sideboard` line, then card lines. `// Sideboard` and `// Tokens` each end the other's section.
- **Deck rules** (`DeckRules.kt`, pool revision 5) — a card that uses a sideboard carries `sideboard`: `"USES"` (it reaches outside
  the game, or puts a card there) or `"COMPANION"` (worker `CardPool`, `ForgeRuntime.Resolution.sideboardUse`).
- **Import answer** (`POST /api/decks/import`) — `sideboardCards` (how many were kept, 0 when left out) and `notes` ("Sideboard left
  out: nothing in this deck uses it.").
- **`GET /api/decks/{id}`** — `entries[i].sideboard` is true on a sideboard line.
- **Worker `RESOLVE_CARDS`** — each card may carry `section: "SIDEBOARD"`, and each answer carries `sideboard` when it uses one.
  **`START_GAME`** — a deck card with that section is dealt to Forge's Sideboard.
- **`snapshot.sideboard`** — this viewer's OWN sideboard cards, as any card. Never another seat's, not even their count; a spectator
  gets none. `HiddenIds` treats it as a hidden zone, like a hand.
- **`snapshot.companions`** — each player's chosen companion waiting in the command zone, face up to every viewer, and left out of
  `command`. A move from there names it.
- **The companion question**, before the opening hands: `arrange.companion: true`, zone `sideboard`, "Use Lurrus of the Dream-Den as
  your companion?", Use / Not this game. The other seat's waiting line stays "Choosing": naming a companion would tell them one was
  possible even when it is declined.
- **`chooseSaToActivateFromOpeningHand`** — `arrange.openingUse: true` when a card offered does something without starting on the battlefield
  (Chancellor of the Annex is only shown): the window asks "Use any of these from your opening hand?".
- **A wish's choice**: zone `sideboard`, only the cards it may take. The other seat's waiting line reads "Choosing a card from outside
  the game", whatever the sideboard holds.
- **`moves`** — `sideboard` as `from` or `to`: a wish's card out of it (named only to whoever may see it), Wizened Arbiter's into it (a
  back to the other seat).
- **Reports**: COMPANION, FOUND_NOTHING and NO_COMPANION, above.

## Stickers

A deck with a card that uses Unfinity's stickers gets 10 of the 48 sticker sheets from Arena at random, and the game deals 3
(`docs/game/OPEN_FORMAT.md`). Sheets are not cards: nothing about them is in a decklist, a package or an import answer. Sticker cards
are in the pool as any card. The worker gives the deck its ten sheets at `START_GAME` (`ForgeRuntime.giveStickerSheets`). Fixture:
`stickers-deck` (four _____ Goblin).

- **`players[i].stickerSheets`** — the three sheets the game dealt that player, public (CR 123.2c): `[{name, stickers: [{slot, kind:
  "name" | "art" | "ability" | "pt", word | text | power and toughness, tickets (ability and pt), used: true}]}]`. The page shows them in
  the sticker window and, to look at only, from the Stickers row on that player's plate.
- **`card.states.stickers`** — a KNOWN card's stickers in the order put on: `[{kind, word | text | power and toughness, tickets (when it has a cost), sheet}]`. Never on
  a face-down card or in a hidden zone, since a card going to a hidden zone loses them (CR 123.5).
- **`chooseSticker`** — `arrange.stickers` is `{target: "card:N", targetName, tickets, free (no ticket cost), only (the one kind
  allowed), sheets}`. The sheets are as above, each sticker with `option: "chooseSticker:i"` when offered, `used: true`, or `why`, the
  reason it is dimmed. The options are the offered stickers. Mandatory unless the engine says the sticker is optional.
- **`chooseStickerNamePosition`** — `arrange.stickerName` is `{word, target}`; each option is a finished name. Asked only when the name
  has no blank. Mandatory.
- **The waiting line** is "Choosing a sticker" for both.
- **The report** (STICKER) says "<player> put a <kind> sticker on <card>.", and for a name "It's now <new name>.", for a size "It's now
  P/T.", for an ability "It now has <ability>." Its card is the permanent as it is now, with no other card's id. A face-down permanent's is
  "A face-down permanent".
