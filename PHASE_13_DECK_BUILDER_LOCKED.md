# Phase 13 — The Deck Builder in Arena

**Status: LOCKED and ACTIVE, 2026-12-23** (owner, in chat: "lock it. and start building"; Decision 143).
Written 2026-12-23 and settled by Decisions 136, 137 and 140-142. Step 0 (P13-00) amended ISO-002 at
the lock; every other rule change below (R2-R8) is made by the spec this paper names for it, in the
same commit as its gate, and until then the rule stands as written. Any change to this paper from here
is a dated amendment (PHASE-002).

This page is the top-level paper an active phase has (AGENTS "Current work"). Its companions are in
`docs/phase-13/`:

- `docs/phase-13/PHASE_13_PLAN.md` — the specs in order, their rough sizes, what can run side by side,
  and which ones need a canvas from the owner first.
- `docs/phase-13/PHASE_13_OPEN_QUESTIONS.md` — the paper's 19 questions for the owner, each in plain
  English with a game example. All answered by prompt on Canvas 70 (Decision 140, 2026-12-23); this
  paper follows the answers.

When the phase closes, this page and that folder move to `docs/history/phases/phase-13/`.

The research behind this paper is the owner's git-ignored pack `local/notes/deck-builder-in-arena/`
(features, card data, pictures, search, Arena today, risks, online checks), Canvas 67
(`local/notes/canvases/canvas-67-deck-builder/`) and Canvas 70 (`canvas-70-phase-13-questions/`). Evidence marks follow EVID-001: SOURCE (read in code or
docs), RUN (measured), THINK (an estimate that must be measured before a spec relies on it), USER (the
owner's words).

**Amendment, 2026-12-26 (what later decisions changed; a documentation audit).** Where this paper says otherwise:

- **`/api/deck-rules` is gone** (spec 0291). The page's checks read the same rules document through the server.
- **The PDF maker uses no library** (spec 0279): the server writes the PDF itself, so the software list has no row.
- **The one-time rebuild (Step 2a) is done** (2026-12-25; spec 0289, Decision 167). The owner then had its Admin
  panel and the old pictures' backup removed (Decision 170, spec 0293), so exit gate 3a's backup is no longer kept.
- **Step 16 is done** (Decision 171; specs 0291 and 0295): the Windows app is retired.
- The sentence Decision 145 removes (below) stands in R4, How work runs and Risks, not R3.

**Amendment, 2026-12-23 (owner, Decision 145).** The owner: "any rules that says arena cannot talk to
scryfall or use deck builder files gets removed so that you can build what is needed". So, below:
CARD-002's sentence "No test, CI run or preflight talks to Scryfall" (R3 and How work runs) is removed:
the server, the GitHub checks and the local stacks may talk to Scryfall within its published rules, and
the unit tests keep a fixed card file as a test-design choice; R2's "never fetches images from
Scryfall" is gone; ISO-002 (R1) lets Arena read and use the Windows Deck Builder's files, and only
writing into its folder stays forbidden. The daily card list check runs at 4 AM Mountain Time
(America/Denver), and the weekly check for new Scryfall words is a weekly GitHub job (spec 0268).

**Amendment, 2026-12-23 (owner, Decision 147, Canvas 75).** The picture mirror's pictures **keep
Scryfall's see-through corners**; they are not filled in a border colour (q1 E). Instead every frame
that holds a card picture on a page (Deck Depot's tiles, the close-up, the Deck Builder's tiles and its
picked ring) rounds to the card's own curve, `4.3% / 3.1%`, so its edge, rings and shadow hug the card;
the game's cards keep their own rounding. WebP 90 / 80 stays (q2 A). A printing not copied yet shows an
empty card frame with a small spinning ring while it is fetched (q3 B). The Admin picture part shows
its three extra lines in full words (q4 A). So, below, "with filled corners" and "filled in the border
colour" in Step 2 and the mirror's list read "with its see-through corners kept", and Step 2's check
compares with the Windows app's pictures inside the card, its corners apart (spec 0270).

---

## In plain English

Today a deck is made in the Windows Proxic Deck Builder and sent to Arena. Phase 13 builds a **Deck
Builder page inside Arena**, with its own button next to Deck Depot. A player searches every Magic card
ever printed, sees the pictures, puts a deck together, and saves it. The deck is in Deck Depot at once,
with nothing to send.

To do that, Arena's server keeps three things it has never kept before:

1. **Its own copy of Scryfall's card list** (every printing, about 118,000), refreshed when Scryfall
   publishes a new one. This is what search reads.
2. **A picture of every printing** (about 35 GB), each fetched once from Scryfall and turned into
   Arena's own WebP pictures. Searching, the close-up and the decks in Deck Depot all use these.
3. **Every working deck in the Deck Builder**, finished or not, saved automatically as the player works
   and with its changes tracked, so nothing is lost. Deck Depot shows only playable decks the player
   has sent there with the **Put in Deck Depot** button.

It also prints proxy decks, as the Windows app does, from the first version.

The core page comes first. The extras the owner uses come next, one at a time. The format and
Commander Game Changer filters, the other-format checks and the .json export come last, reworked. When
a check against the Windows app finds nothing missing, the Windows app is retired.

**A game example.** Pat clicks **Deck Builder**, types "goblin" and ticks Red. The Creature box says
"201" before Pat clicks it. Pat clicks Goblin Chieftain, sees its 9 printings, picks the one with the
art Pat likes, and adds four. Pat stops for dinner with 41 cards: the deck is already saved in the Deck
Builder. After dinner Pat finishes it, presses **Put in Deck Depot**, and picks it in a room against
RudeLeft. The night before the game Pat presses **Print proxies** and gets a PDF of 3 x 3 card sheets.

---

## The owner's decisions this paper follows

Decision 136 (2026-12-23):

- The page: a new Arena page rebuilt from the Windows Deck Builder, its own menu button next to Deck
  Depot; decks land straight in Deck Depot, with nothing to send.
- The Windows app: owner, "I will retire it when the one in arena works". It keeps working, and
  sending, until then.
- Phase order: owner, "make the deck build our next phase and push the others up a phase number". Phase
  13 is the Deck Builder, Phase 14 sound effects, Phase 15 the full audit, refactor and security review
  (which also takes Gate 10 and the jump check by hand).
- The standing rules the page contradicts are amended **when this paper is locked**.

Decision 137 (Canvas 67, 2026-12-23):

| Question | Owner's answer |
|---|---|
| Proxies and every printing | Kept. Owner: "the reason the desktop app shows all of the prints is because it is also used to print proxic decks. since this app is only used by my family i would like to keep that function." |
| Q1 The button | A: its own "Deck Builder" button, right of Deck Depot |
| Q2 The layout | B: Arena's own style. Filters on the left (the Windows app's filters, same order), card pictures in the middle with a Pictures / List switch (List is one row per printing), the deck on the right |
| Q3 Printings in search | B: one result per card; a click opens every printing of it to pick the one to play or print |
| Q4 Pictures | B: a full copy on the server for **every printing** (about 118,000; about 35 GB), each fetched once from Scryfall's PNG at a pace inside Scryfall's limits, turned into Arena's WebP pictures (close-up, table picture, art crop), the PNG deleted; new sets topped up as they arrive. **Printing a proxy deck** fetches that deck's PNGs, makes the print sheet, and the daily clean-up removes them |
| Q5 Changing a Depot deck | C: two choices, now on the **Put in Deck Depot** button (Decision 140): update the Depot deck itself, or add it as a new one. Owner: "if you edit a deck it loses it record since its not the same deck anymore. There should be a notes that states this in case the player cares." |
| Q6 Unfinished decks | *Replaced by Decision 140 (below).* Was: A, drafts in Deck Depot. Still stands: owner, "there should be an autosave mechanism we dont want people to lose their work" |
| Q7 Order | B: the core first, then the extras one at a time; **proxy printing in the first version**. Extras the owner uses: comparison, deck tabs, the Results Gallery, list columns. Format filter, Game Changer filter, other-format checks, .json export: owner, "I still use theses but they can wait. we will need to rework the format and game changer filters. we can wait to the end to do these" |

Decision 140 (Canvas 70, 2026-12-23), the paper's open questions:

- **Where decks live (replaces Decision 137 Q6).** Owner: "the deck builder needs to track changes to
  decks. saves to decks are strored there. there should be a button or something that makes it obvious
  to push changes to the deck to deck depot. Deck depot should only be used to show real playable decks
  in arena once someone confirms in the deck builder that they want it to show in deck depot." So the
  **Deck Builder keeps every working deck** (autosaved, changes tracked, unfinished ones included);
  **Deck Depot shows only playable decks** sent there with an obvious **Put in Deck Depot** button
  (passing the deck check); sending a changed deck either **updates** the Depot deck (its record
  restarts, with a note first) or **adds it as a new one**. Changes not yet sent stay in the builder;
  the Depot deck stays as it was.

| Question | Owner's answer |
|---|---|
| Q1 Who sees it while built | B: only the owner until Gate A. Owner: "if its easier set it as an admin only feature since im the only admin. once its ready we make it accessible for all users" |
| Q2 Live counts | A: worked out in the player's browser (the card list downloads once per card update) |
| Q3 The first picture fill | C: as fast as Scryfall's rules allow. Owner: "once the first pull is done it should [not] slow anything down. if you see issues with this let me know". The WebP conversion runs at low priority so games always get the processor first; the fill stops itself below **50 GB** free and says so on the Admin page |
| Q4 A printing not fetched yet | A: fetched there and then, and kept |
| Q6 Sending while picked in a room | A: the room takes the new list; a running game finishes with the old one |
| Q7 What restarts the record | A: any card change (main deck or sideboard); a new name or icon keeps it |
| Q8 A shared deck | A: look at it, or "Edit a copy" (a working deck of one's own) |
| Q9 Names and keeping | A: no repeated names (the page suggests "Goblins 2"); working decks kept until deleted |
| Q10 The print sheet | B: every main-deck copy, then the sideboard, both faces of two-faced cards, **plus the tokens and Role sheets the deck makes**; **US Letter** |
| Q11 A Fan Content / Scryfall notice | C: none (the site is private) |
| Q12 Cards Arena can't play | A: shown and marked "Can't be played yet"; an "Only cards Arena can play" filter, off at first |
| Q13 Several filter picks | B: each pick a small removable tag under the picker |
| Q14 Deck warnings | A: at once beside the deck, and the full check again on Put in Deck Depot |
| Q15 A printing with no picture | *Replaced by Decision 141 (below).* Was: name on colour and a plain printed card; the plain printed card goes away |
| Q16 The weekly new-values check | A: Arena checks weekly and opens one GitHub issue (email), moving from the Windows app |
| Q17 A trial before retiring | B: none; retire once the "nothing missing" checklist is signed |
| Q18 The extras' order | A: comparison, deck tabs, Results Gallery, list columns (the Gallery became a card-size slider on the Pictures view, Decision 142) |
| Q19 Retirement | A: one release removes it all; decks already sent keep working |

Decision 141 (Canvas 71, 2026-12-23), printings with no picture (replaces Decision 140 Q15). Owner: "if
there is a usable print that has a picture we need to make the player pick from those … if someone wants
to print it we need to let them know the one they picked doesnt have an image and to pick a print that
has an image." Today the 162 picture-less printings (of 118,467) are all signed Art Series art cards;
every playable printing, token and emblem has a picture, so the rule matters for brand-new printings
Scryfall lists before their pictures. Scryfall's "missing" and "placeholder" pictures count as no picture.

- **Every card stays visible** (owner: "I still want players to see all of the cards scryfall has"). A
  picture-less printing, the Art Series cards included, is greyed, marked "No picture", and can't be
  picked for an Arena deck or a print sheet; clicking it says "No picture — pick one that has one" (Q1).
- **The default printing** for a card added without choosing: the newest English paper printing that has
  a picture (Q2).
- **A pasted or opened decklist** naming a picture-less printing: swapped for one with a picture (the
  same set if one there has one, else the newest English paper one), and a note lists every swap (Q3).
- **A card with no picture on any printing yet**: allowed in working decks only, shown by its name on its
  colour; Put in Deck Depot and printing wait until its picture arrives, with a note saying why (Q4).
- **Decks already in Deck Depot**: owner, "Can we create a one time scripts that takes all of the decks
  that currently exist in proxic arena and recreate them … it will also fix an issue with cards that had
  webp copies converted from jpeg while we were developing … this will put everything in line with
  current standards." Once the picture copy is filled, a one-time rebuild of every Depot deck (Step 2a),
  with a dry run to the owner first and the old pictures backed up (Q5).
- **The print warning**: "Mogg Fanatic (PMEI 1) has no picture — pick a printing that has one", with that
  card's pictured printings right there; picking one updates the deck and prints (Q6). Printing never goes
  ahead without a picture.

---

## Built with

Arena's own languages; none of the Windows app's Python is carried over. The page and the live counts:
**TypeScript + React** in the browser (the counts in a background worker). The card list, the picture
copy and its WebP conversion, working decks, "Put in Deck Depot", the one-time rebuild and the proxy
PDF: **Kotlin** in Arena's server, with Arena's **PostgreSQL** database and the WebP tool Arena already
runs (a PDF library gets its row in the software list). Whether a card is playable and what it does:
Arena's **Java** game engine, unchanged. From the Windows app come its rules (the "nothing missing"
checklist), its search tests (as expected answers) and its print-sheet rules — knowledge, not code.

## Scope

### In

- A **Deck Builder** menu button right of Deck Depot, and its own page (its own lazy download, so no
  other page gets heavier). Admin only until Gate A, then every player (Decision 140 Q1).
- **Card data on the server**: Scryfall's `default_cards` bulk file (every printing), its catalogs
  (card types, subtypes, keywords) and the Comprehensive Rules supertypes; refreshed when Scryfall
  publishes a new file; status on the Admin page.
- **The picture mirror**: Arena's three WebP pictures for every printing (close-up with filled corners,
  table picture, art crop), fetched once from Scryfall's PNG, the PNG deleted; topped up after each card
  update; also the back faces, tokens, Specialize faces, meld results and Role sheets.
- **Search**: every filter of the Windows app, in its order (standard and Advanced), with the live
  counts beside every choice; results as Pictures (one per card) or List (one row per printing); every
  printing of a card on a click; the close-up with flip and rotate; name suggestions as you type; each
  filter pick a removable tag; cards Arena can't play marked "Can't be played yet", with an "Only cards
  Arena can play" filter, off at first.
- **The deck**: main deck and sideboard, quantities, move, remove, change printing; deck name; the deck
  checks at once as you build (from Arena's own deck rules), with the final word on Put in Deck Depot
  (the server's checks, as today); tokens, Specialize faces, meld results and Role sheets brought automatically; deck stats
  (types, symbols against sources, curve, opening-hand and draw odds, sample hand).
- **Saving**: every working deck kept in the Deck Builder, saved automatically with its changes
  tracked, unfinished ones included; **Put in Deck Depot** sends a playable deck to Deck Depot, either
  updating the Depot deck it came from (its record starts again at 0-0, with a note first) or adding it
  as a new one; opening any Depot deck (including every deck sent from the Windows app) in the builder,
  and "Edit a copy" of a deck shared with you.
- **Decklists**: paste a list, upload a `.txt`, download a `.txt`, in every style the Windows app reads
  (including `4 Lightning Bolt (M11) 146`).
- **Proxy printing** in the first version: a PDF print sheet on US Letter made from the deck's PNGs
  (main deck, sideboard, both faces, plus the tokens and Role sheets the deck makes), by the Windows
  app's print rules.
- **Then, one spec each**: comparison (2-7 printings side by side), several decks open as tabs, the
  a card-size slider on the Pictures view (in place of the Results Gallery; Decision 142), choosing the
  list's columns.
- **Last, reworked**: the format filter, the Commander Game Changer filter, the other-format checks,
  the .json export.
- **A one-time rebuild** of every Deck Depot deck from the mirror once it is filled (Decision 141).
- **The "nothing missing" check** against the Windows app, then **retiring** it: the device link, the
  Account panel, the Admin Computers tab, the `/api/deck-builder/*` routes and Deck Depot's install
  steps removed.

### Out

- Any play mode other than Open Format (FMT-001). A "legal in Commander" filter or a Commander deck
  check is a search aid for decks played elsewhere, never a game Arena offers.
- Magic rules outside the engine (ARCH-002). The page's quick checks read the engine's own deck rules
  document; the server's check on Put in Deck Depot stays the authority.
- Anything a game reads from Scryfall data (ARCH-006). A game still gets every card's words and
  behaviour from the engine.
- Phones and tablets (UI-006): 1920 x 1080 and up, Chrome, Edge and Firefox (Decision 113).
- Writing into `Proxic_Deck_Builder` (ISO-002, until amended, and afterwards too: retirement is the
  owner's own act there).
- Selling, paywalls, or keeping card data behind Discord (Scryfall's rules: card data reachable with a
  free account).
- Sound (Phase 14) and the full audit (Phase 15).

---

## The standing rules this paper changes

Each change is made in the spec named, in the same commit as its gate (AGENTS: "update the affected rule
in the same change"). Rule numbers in brackets are the Windows app's own, from its `AGENTS.md`.

### R1. AGENTS ISO-002 (the two projects are separate)

Today:

> **ISO-002 — MUST NOT:** Write into `Proxic_Deck_Builder`. It is a permanently separate project handled
> in its own session; no merge is planned or expected. Read and copy freely. _REVIEW._

Proposed (at lock, spec P13-00; **made 2026-12-23**, Decision 143):

> **ISO-002 — MUST NOT:** Write into `Proxic_Deck_Builder`. **AMENDED (owner, Decisions 136 and 137,
> Phase 13 locked 2026-12-23; Decisions 140 and 143).** Its features are being rebuilt as Arena's own Deck Builder page (Phase 13);
> no code is merged and nothing in Arena runs or imports it. It is still a separate project, handled in
> its own session, until the owner retires it after Phase 13's "nothing missing" check. Read and copy
> freely (ISO-003 still applies to what is copied: a copied rule or test is re-checked against Arena, not
> trusted because it worked there). _REVIEW._

At retirement (spec P13-16), ISO-002 becomes **RETIRED** in the same way as ISO-001, with the owner's
words and date.

Also amended at lock, to say the same: `CLAUDE.md`'s paragraph on `../Proxic_Deck_Builder`, and the
Deck Builder row of `README.md`'s project-locations table.

### R2. "Arena never fetches pictures from Scryfall while running"

Today, `docs/architecture/DECK_PACKAGE_AND_ART.md` §1 (owner, 2026-10-15):

> Card art is **player-supplied, via the deck package**. Proxic Arena never fetches images from Scryfall
> or anywhere else at runtime.

Proposed (spec P13-02, the picture mirror):

> Card art is **player-supplied, via the deck package**. Proxic Arena never fetches images from Scryfall
> or anywhere else at runtime.
>
> **AMENDED (owner, Decision 137 Q4, Phase 13).** Arena's server keeps its own copy of every printing's
> picture, fetched from Scryfall once per printing by one background job that follows Scryfall's rules
> (AGENTS CARD-002), and topped up when new cards arrive. A player's browser still loads pictures only
> from Arena (`img-src 'self'`); nothing a game does waits on Scryfall; a game uses the deck's own
> pictures, as before. Printing proxies fetches the deck's PNGs from Scryfall at the player's request,
> and the daily clean-up deletes them. Decks still sent from the Windows app keep working, with their
> own pictures, until it is retired.

### R3. "The server owns no card database"

Today, `docs/architecture/DECK_IMPORT_PIPELINE.md` ("Forge resolution"):

> The server owns no card database and never will. Resolution is a question asked of a worker process:

and the same claim in code comments (`deck/CardResolver.kt`, `deck/DeckCategoryFill.kt`, the test
`Words0233Test`, citing ARCH-001).

Proposed (spec P13-01, card data):

> **Whether a card is playable, and what it does, is never answered from the server's own data.** Since
> Phase 13 (owner, Decision 137) the server keeps a copy of Scryfall's card list for searching and
> building decks (AGENTS CARD-001). That copy names cards, printings and pictures; it is never asked
> whether a card is playable, which printing the engine accepts, or what a card does. Resolution is
> still a question asked of a worker process:

The three code comments are corrected in the same spec to say "the engine decides what is playable; the
card list is for search only (CARD-001)".

### R4. A new AGENTS section: CARD — the card list and the pictures

Proposed (spec P13-01 adds CARD-001 and CARD-002; P13-02 adds CARD-003; P13-09 adds CARD-004):

> ## CARD — Card data and pictures on the server (Phase 13)
>
> - **CARD-001 — MUST:** Keep the server's card list (Scryfall's `default_cards`, its catalogs, and the
>   Comprehensive Rules supertypes) for **search and deck building only**. Nothing in a game, a deck check
>   or a refusal reads it: the engine decides what is playable and what a card does (ARCH-002, ARCH-006).
>   A new card list replaces the old one in one step only after it is complete and checked; a failed or
>   partial download leaves the old one in place, and a schema change upgrades the list in place, never
>   by emptying it. _AUTO._ (Gate: the card-update tests in P13-01.)
> - **CARD-002 — MUST:** Talk to Scryfall only as its published rules allow: an accurate `User-Agent`
>   (Arena's name and version) and an `Accept` header on every request; card data from the bulk files,
>   never card by card from the API; the bulk file fetched at most once a day and only when Scryfall's
>   date for it has changed; at most 2 search-type requests a second and 10 others; a `429` answer stops
>   every request for at least 30 seconds; a failed check of Scryfall is "could not check", never "nothing
>   new". No test, CI run or preflight talks to Scryfall: tests use a fixed card file and a stand-in
>   picture server. _AUTO._
> - **CARD-003 — MUST:** Keep card pictures as Scryfall's rules ask: never cover, crop or cut off a
>   card's artist and copyright line (art crops are shown only beside the whole card); never stretch,
>   blur, sharpen or recolour; resizing and WebP are allowed. Each printing's PNG is fetched once, turned
>   into Arena's three WebP pictures, and deleted; nothing in the mirror is committed to git (GIT-001).
>   _REVIEW._ / _AUTO._ (the size and corner checks in P13-02.)
> - **CARD-004 — MUST:** Make proxy print sheets only for a signed-in player, from that player's own
>   working deck or Depot deck, or a deck shared with them, and delete the fetched PNGs and the finished
>   PDF in the daily clean-up. Proxy printing exists because the site is a private, invitation-only family
>   site (owner, Decisions 137 and 140). _REVIEW._

### R5. AGENTS ARCH-006 (Scryfall text is never game behaviour)

ARCH-006 stands as written. Proposed addition (spec P13-01), to close a gap the page opens:

> *(Phase 13, owner Decision 137.)* Showing and searching Scryfall's words (Oracle text, type lines,
> keywords, legalities) on the Deck Builder page is identity, not behaviour, and is allowed. Nothing a
> game or a deck check decides reads them (CARD-001).

### R6. The escalation list

"Changing the Scryfall / Forge responsibility boundary" and "adding a second source of game legality"
are on the escalation list. This paper is that escalation. The boundary after Phase 13: **Scryfall
supplies names, printings, words to search and pictures; the engine supplies rules and decides what
is playable; the server's check on Put in Deck Depot (and on an import) is the only deck authority.** The page's warnings while building
read the engine's own deck rules document (`/api/deck-rules`), so they are a preview of the one source,
not a second one. No wording change to the list itself.

### R7. Deck Depot: decks that change; working decks live in the Deck Builder

Today (`docs/architecture/DECK_DEPOT.md`, `DECK_IMPORT_PIPELINE.md`; SOURCE): a deck is an imported
package whose cards never change; every deck in Deck Depot has passed the deck check; decks come from
the Windows app. The first and third stay true in spirit; only the second sentence's "never change"
changes.

Proposed (spec P13-03), in `DECK_DEPOT.md`:

> **Since Phase 13** (owner, Decisions 137 and 140) decks reach Deck Depot from the Deck Builder page's
> **Put in Deck Depot** button, as well as from the Windows Deck Builder until it is retired. **Deck
> Depot holds only playable decks**: a deck gets there only by passing the deck check, as an import
> does. Working decks, finished or not, live in the Deck Builder (saved automatically, changes tracked)
> and are never offered for a game, shared, or counted in the Hall. Sending a changed deck either
> **updates** the Depot deck it came from (it keeps its name, icon, shares and id; its record starts
> again at 0-0 after any card change, with a note first: owner, "it's not the same deck anymore") or
> **adds it as a new deck**. Until it is sent, the Depot deck stays exactly as it was. A room that has the
> deck picked takes the new list; a game already running keeps the list it started with (the frozen
> match setup).

### R8. AGENTS FMT-001 (one play mode) — at the last step only

Proposed note (spec P13-14, the reworked format filters):

> **Note (owner, Decision 137, Phase 13):** the Deck Builder page's format filter, Commander Game Changer
> filter and other-format checks help a player build a deck to play **elsewhere**. They offer no game, no
> room choice and no deck rule in Arena; every Arena game is still Open Format.

### R9. Wording rules the page meets as written (no change)

- **No "N more"** (owner, 2026-12-21). The Windows app's picker summaries ("Goblin, Elf +3", its
  SRCH-023) do not come across; each pick is a small removable tag under the picker (Decision 140 Q13).
- **Hover notes, not tooltips** (Phase 12 Standard 7): the Windows app's help text on every filter (its
  SRCH-035) becomes the page's hover notes.
- **No "Forge" in player text** (`PLAYER_WORDS.md`, `scripts/check-wording.py`), no screen-reader code,
  one button look, icon sizes 28/40/56/80/120 (UI-008).
- **ENV-005**: every new library (a PDF maker, any image or list library) gets its row in
  `docs/operations/SOFTWARE_INDEX.md` in the same commit.
- **ARCH-007**: every spec gets its row in `docs/register/RULES_FIDELITY.md`. Most are "presentation
  only"; the saving spec names CR 100.2a and 100.4a (deck size and the sideboard) and says the Open
  Format policy (FMT-002) is unchanged.

---

## The steps, in order

Each step is one spec (or a few), approved by the owner before it is built, numbered when it is written
(fetch main first: the checkout is shared). Names here are placeholders: P13-00 to P13-16. Sizes and
parallel tracks are in `docs/phase-13/PHASE_13_PLAN.md`.

Every check is a real one (AGENTS TEST-011, the owner's "real tests, tight code"): what a player sees
and clicks on the real page, or what the server really stored, never hidden words in the page.

### Step 0 — Lock the paper and amend the rules (P13-00)

*Done 2026-12-23 (Decision 143).*

**What.** The owner locks this paper. The same commit amends ISO-002 (R1), `CLAUDE.md`, `README.md`,
AGENTS "Current work" (Phase 13 active), `ROADMAP.md`, and records the lock as a Decision. R2-R8 are
amended later, each by the spec that makes it true.

**Check.** `scripts/check-doc-refs.py` and the CI documentation checks pass; the owner's Decision is
quoted.

### Step 1 — Card data on the server, and its update (P13-01)

**What.**

- A server job asks Scryfall once a day for the date of its `default_cards` file. When the date has
  changed it downloads the file (about 500 MB, SOURCE) to `/data/temp/` (never `/tmp`, which is memory
  in the container), reads it a piece at a time (never the whole file in memory), and fills **new**
  tables beside the live ones. It then checks them (at least 100,000 rows, every required field present,
  the catalogs present) and switches to them in one step. The old tables are kept until the switch.
- Also refreshed: the catalogs (card types, every subtype list, keyword abilities and actions, ability
  words) and the supertypes from the current Comprehensive Rules.
- Worked out once per card at import, as the Windows app does: the name with accents and joined letters
  folded ("eowyn" finds Éowyn), the rules text normalized over every face, colour and identity and
  produced-mana masks, coloured pip counts, trait flags, and the back-face fields for two-faced cards (a
  filter matches when either face fits, its SRCH-052).
- The Admin page shows the card list's date, the last check, and any failure, in plain words.
- The weekly check of new Scryfall values (new layouts, legality words, subtypes, picture coverage)
  moves into Arena's CI as the Windows app has it (its VER-009, VER-015), telling the owner by one
  GitHub issue, which emails him (Decision 140 Q16).
- Rules: CARD-001, CARD-002, R3, R5.

**Check.**

- Tests read a fixed slice of a real Scryfall file (a few thousand rows, committed; card text, no
  pictures) and a stand-in Scryfall: a new date downloads and switches; the same date downloads nothing;
  a broken, short or cut-off file leaves the old list in place and says so on the Admin page; a `429`
  waits 30 seconds; every request carries the two headers.
- Measured on the Unraid box (EVID-005, never estimated): import time, disk used, database size, and
  that a game running during the import keeps its speed (the match-speed numbers before and after).
- Counts checked against the Windows app's own library from the same Scryfall file: the same number of
  printings, cards, tokens, emblems and art series.

### Step 2 — The picture mirror and its first fill (P13-02)

**What.**

- For every printing with a picture (118,305 of 118,467 in the October file, RUN), and every face with
  its own picture: fetch Scryfall's PNG once, make Arena's three WebP pictures (the close-up at WebP 90
  with its see-through corners filled in the border colour, as the Windows app does today; the 384 px
  table picture at WebP 80; the art crop at WebP 80), store them in Arena's picture store, and delete the
  PNG. About 300 KB per printing (RUN-based, spec 0121's sizes), so about 35 GB in all.
- **The first fill** (Decision 140 Q3): one background job, **as fast as Scryfall's rules allow**, all
  day. Scryfall's rate-limit page says its picture and bulk-file hosts (`*.scryfall.io`) have no rate
  limit (the 10-a-second and 2-a-second limits are for `api.scryfall.com`); owner, by prompt, 2026-12-23:
  "Do it as fast as scryfall will let us without violating the API rules. I have a 2 GB connection with
  unlimited data", and 250 GB free on the appdata drive. So the downloads run only as fast as the
  conversion keeps up (a small fixed number at once, measured first), with the headers on every request,
  stopping at once on any `429` (30 s) or burst of errors. Only a handful of PNGs are on disk at any
  moment: each is deleted as soon as its WebP pictures are made, so the copy peaks at about 35 GB plus a
  few hundred MB in flight. The downloads keep going while the
  **WebP conversion runs at low priority**, so a game always gets the processor first; conversion, not
  download, is expected to set the real length (measured first). It can be stopped and resumes where it
  left off. The Admin page shows how far it has got ("61,204 of 118,305 printings") and the disk it
  uses. It **stops itself below 50 GB free** on the share and says so on the Admin page.
- **Topping up**: after each card update, only the new printings are fetched, and a printing whose
  picture Scryfall has changed (its picture date) is fetched again.
- **Before the fill is done, or the day a new set arrives**: a printing not yet in the mirror is fetched
  there and then the first time someone looks at it, and kept (Decision 140 Q4).
- **A printing Scryfall has no picture for** (162 of 118,467 today, all signed Art Series cards; also
  any printing whose Scryfall picture is marked "missing" or "placeholder"): the mirror holds nothing for
  it and records it as "No picture", so the page can grey it (Decision 141). When its picture appears, a
  top-up fetches it and it becomes pickable. A card none of whose printings has a picture yet shows by its
  name on its colour, as a picture-less card already is in a game.
- Decks put in Deck Depot take their pictures from the mirror. A deck sent from the Windows app still brings its
  own, until retirement.
- The weekly picture clean-up never deletes a mirror picture (they are kept on purpose); it keeps
  deleting unused pictures that only a deck brought.
- Rules: CARD-003, R2.

**Check.**

- A "missing" or "placeholder" picture on the stand-in server is recorded as "No picture" and kept out
  of the mirror; when a real picture replaces it, the next top-up fetches it.
- Against the stand-in picture server: a printing is fetched once, never twice; the PNG is gone after;
  a `429` pauses the job; a stopped job resumes at the next printing; a changed picture date fetches
  again; a printing looked at before the fill reaches it is fetched at once and not again; free space
  under the floor stops the job and shows the Admin notice.
- The pictures match what players see today: a test compares the server's close-up and crop for a fixed
  set of cards (a two-faced card, a split card, a borderless card, a token, an old white-bordered card)
  with what the Windows app makes from the same PNG, by size and by pixels, corners included.
- Measured on the Unraid box: time per printing (download plus three conversions), so the first fill's
  real length is known before it starts; disk used after 1,000 printings; game speed during the fill
  (the match-speed numbers with and without the fill running: the owner's "if you see issues with this
  let me know").
- By eye: the close-up shows the artist and copyright line, uncut, on a dozen printings of different
  frames.

### Step 2a — Rebuilding every Deck Depot deck, once (P13-02a)

**What** (Decision 141 Q5). A one-time job, run **after the first fill is complete** and once the
server's way of building a deck from the mirror exists (the server half of P13-03):

- For every deck in Deck Depot (every owner, every deck sent from the Windows app): keep its id, cards,
  quantities, sideboard, name, icon, record, sharing and room picks.
- Swap any picture-less printing by the decklist rule (the same set if a printing there has a picture,
  else the newest English paper printing with one).
- Redo every picture the deck uses (close-up, table picture, art crop; back faces, tokens, Specialize
  faces, meld results, Role sheets) from the mirror's PNG-made WebP copies, replacing the old copies
  converted from JPEG during the Deck Builder's development. Nothing about the deck a player sees changes
  but sharper pictures and any listed swap.
- **A dry run first**: the job writes a report of every deck, every picture it would replace and every
  swap, and changes nothing. The owner reads it and says go.
- **The old pictures are backed up** before anything is replaced (inside `/data`, kept until the owner
  says to delete them), so the rebuild can be undone.
- A deck in a running game is left until its game ends. A card the engine no longer plays is reported,
  not changed (the existing "Not playable yet" mark already covers it).
- One deck at a time, at low priority, like the fill; the Admin page shows progress and the result.

**Check.**

- On a copy of the test server's decks: the dry run changes nothing (the database and picture folder
  compared before and after); the report lists each deck, each replaced picture and each swap.
- The real run on that copy: every deck keeps its id, name, icon, record (the Hall's numbers before and
  after), shares and room picks; each picture now comes from the mirror; the backup restores the old
  pictures exactly.
- A deck holding a picture-less printing comes out with the swapped printing, named in the report.
- By eye: a few decks in Deck Depot and in a game, before and after.
- Then on the live server: the dry-run report to the owner, his go, the run, and the result on the
  Admin page.

### Step 3 — Working decks, autosave, and Put in Deck Depot (P13-03)

**What** (Decision 140, which replaces Decision 137 Q6).

- **Working decks live in the Deck Builder.** Every deck a player is building, finished or not, is kept
  on the server as a working deck of the Deck Builder, with its changes tracked. Working decks are never
  in Deck Depot, never offered for a game, shared, or counted in the Hall. They are kept until the player
  deletes them. No two of a player's decks (working or in Deck Depot) share a name; the page suggests
  "Goblins 2".
- **Autosave**: every change is saved to the server a moment after the player stops (THINK: about 2
  seconds), and on leaving the page. A small line on the page says "Saved" or "Saving..." or "Not saved:
  no connection, trying again". Autosave never needs the engine.
- **Changes tracked**: a working deck opened from Deck Depot knows which Depot deck it came from and shows
  what differs from it ("2 cards changed since it was put in Deck Depot"). The Depot deck stays exactly as
  it was until the player sends the changes.
- **Put in Deck Depot**: an obvious button on the page. The server builds the deck from the mirror's
  pictures and runs **the same checks as an import** (Open Format's size and copies, the sideboard rule,
  the engine's resolve, unique name; the engine check costs about 3 s and 611 MB, SOURCE). A deck that
  fails stays in the builder, with the reasons in player words ("41 cards: a deck needs at least 60").
  For a working deck that came from a Depot deck, the button offers two choices (Decision 137 Q5, moved
  here):
  - **Update "Red Burn"**: keeps the deck's id, name, icon and shares and replaces its cards. Any card
    change (main deck or sideboard) starts its record again at 0-0; a new name or icon does not (Decision
    140 Q7). Before it sends, a note says so: "Updating Red Burn changes the deck itself. Its record
    (12-4) starts again at 0-0, because it is not the same deck any more. To keep the record, add it as a
    new deck."
  - **Add as a new deck**: a new Depot deck beside the original, which keeps its record.
- **A room or a game**: a room that has the deck picked takes the new list; a game already running
  finishes with the old one (Decision 140 Q6; the frozen match setup).
- **The record restart**: each Depot deck gets a version number; the Hall keeps its games as they are,
  and the deck's record counts only games played with its current version (the Hall's history is not
  edited).
- **Opening decks in the builder**: "Edit" on one's own Depot deck makes (or reopens) its working deck;
  every deck's lines already carry the Scryfall set and number (SOURCE), so any deck, including every
  deck sent from the Windows app, opens with its printings. On a deck shared with you: look at it, or
  **Edit a copy**, a working deck of your own; the owner's deck is untouched (Decision 140 Q8).
- **Pictures** (Decision 141): Put in Deck Depot refuses a printing with no picture, naming it; a card
  none of whose printings has a picture yet stays in the working deck, and the button says it waits for
  that card's picture.
- Rules: R7. RULES_FIDELITY row: CR 100.2a, 100.4a, Open Format unchanged.

**Check.**

- Server tests for each refusal, in the player words the import uses today.
- A browser test, real clicks: build 41 cards, close the tab, open the page again: all 41 are there; Deck
  Depot does not show the deck, and no room offers it. Pull the network mid-change: the page says it is
  not saved, then saves when the network returns.
- Open "Red Burn" (12-4) from Deck Depot, swap two cards, close the tab: Deck Depot still shows the old
  list and 12-4; the builder shows the two changes.
- Put in Deck Depot, Update: the note appears with the record in it; after sending, Deck Depot shows 0-0
  and the same name, icon and shares; a shared friend sees the new list; a room that had it picked shows
  the new list. Rename only: the record stays. Add as a new deck: two decks, the original's record
  unchanged.
- A game started before the update keeps the old list to its end.
- RudeLeft's Edit a copy of Pat's shared deck: a working deck of his; Pat's deck unchanged.
- A new working deck named like an existing deck: the page offers "Goblins 2".

### Step 4 — Search and the live counts (P13-04)

**What.**

- Every filter of the Windows app, in its order: the standard ones (Card Name with suggestions,
  Supertype, Card Type, Subtype, Mana Color with identity or colours, Power and Toughness) and the
  Advanced groups (Search Scope; Mana: value, produced, symbols in cost, cost features; Card: loyalty,
  defense, mechanics, rules text, card form, special properties; Printing & Status: printings, rarity,
  released, product and status). The format filter and the Game Changer status wait for Step 14.
- **Live counts** (the Windows app's SRCH-045): about 200 ms after each change, every choice shows how
  many cards it would leave with everything else as it is; a choice that would leave nothing is crossed
  out and can't be picked; one already picked stays removable; number boxes show the range still
  possible. The count always equals what picking it returns (its SRCH-050).
- **Results** on Search (not live): one result per card in Pictures, one row per printing in List, no
  cap and no paging the player sees (a long list draws only what is on screen).
- **The counts are worked out in the player's browser** (Decision 140 Q2): the page downloads a compact
  card file made from the server's card list once per card update (kept by the browser until the next
  one) and builds the in-memory index the Windows app proved (a bitset per filter value, about 1 ms a
  pick, RUN) in a background worker; its traps are carried over exactly (`search.md`). The server serves
  the file, the pictures and the exact look-ups (a pasted list, a deck opened, every printing of a
  card), all from the same card list.
- Each filter pick shows as a small removable tag under its picker (Decision 140 Q13).
- Cards Arena can't play are shown, marked "Can't be played yet", with an "Only cards Arena can play"
  filter that starts off (Decision 140 Q12); the playable list comes from the engine's deck rules.
- The word lists in the pickers come from Scryfall's catalogs and the Comprehensive Rules, never a
  hand-kept list.

**Check.**

- **Differential tests**, ported from the Windows app's harness (`tests/search_diff_harness.py`,
  `tests/test_search_differential.py`; copying is allowed): for every filter and a fixed set of
  combinations, every count shown equals the number of results that choice returns; run with the page's
  **real default settings** (the Windows app's index sat unused for weeks because its tests did not use
  the screen's defaults).
- The same fixed set of searches run in the Windows app and in Arena over the same Scryfall file give
  the same results (the list of printings, in order).
- **Speed pass marks** (owner, by prompt, 2026-12-23; the Windows app takes 3-4 seconds): with the card
  file already kept by the browser, the filters are ready within **1 second** of opening the page, and
  each filter click updates every count within **0.2 seconds**, at 1920 x 1080 in Chrome, Edge and
  Firefox. The first open after a card update may take longer; it is measured and shown, not hidden.
- Measured, not estimated: the time from a click to the counts on the page at 1920 x 1080 in Chrome,
  Edge and Firefox; the card file's size and its first download time on Phase 11's "slow 4G" link; the
  tab's memory with the index built; that only the Deck Builder page downloads it.

### Step 5 — The page: layout, results, printings, close-up (P13-05)

**What.** The **Deck Builder** button right of Deck Depot, shown only to admins (the owner is the
only admin) until Gate A, then to every player (Decision 140 Q1). The page in Arena's style (Decision 137 Q2):
filters on the left, results in the middle with the Pictures / List switch, the deck on the right. A
card's printings open on a click (one strip of every printing, with set, year and artist) to pick one
to add or to swap in the deck; a printing with no picture is greyed and marked "No picture", and a click
on it says "No picture — pick one that has one"; a card added without choosing gets its newest English
paper printing with a picture (Decision 141 Q1, Q2). The close-up as in Deck Depot and games: flip, rotate (split and battle
cards turn by themselves), and the full card always shown beside any art crop. Exact sizes, the
printings strip and the close-up's place come from a canvas first.

**Check.** A browser test with real clicks at 1920 x 1080 and in a browser window (about 1920 x 947):
type "goblin", tick Red, read the count beside Creature, click it, press Search, open Goblin Chieftain's
printings, pick one, see its close-up. Screenshots compared by eye with the approved canvas (the owner's
"screenshot before claiming done"). The page's first visit and revisits measured against Phase 11's
loading targets; the other pages' loading numbers unchanged.

### Step 6 — Building the deck: the deck column, checks, tokens (P13-06)

**What.** Main deck and sideboard lists with `+` / `–`, Remove, Move to sideboard / main deck, change
printing, the deck's name. Checks shown at once beside the deck as you build, and the full check again
on Put in Deck Depot (Decision 140 Q14), read from Arena's own deck rules (`/api/deck-rules`):
size, copies (basic lands unlimited), sideboard 15 and kept only when used, side decks for Contraptions
and Attractions, cards Arena can't play yet, printings that matter, more than one copy of a legendary
permanent (its ARN-009, a warning). Tokens, Specialize faces, meld results and Role sheets the deck needs
are worked out and brought automatically, and listed, as the Windows app's Tokens list does.

**Check.** Browser tests, real clicks: a 101-card deck shows the size warning at once, and Put in Deck
Depot refuses it with the same reason, leaving it in the builder; five Lightning Bolts warns; a Brisela piece brings Brisela; a Role maker brings its Role
sheet; a Specialize card brings its five faces. The page's warning and the server's refusal agree on a
fixed set of decks (one source: the engine's deck rules).

### Step 7 — Deck stats (P13-07)

**What.** The Windows app's Deck Stats: card types (a two-faced card counted by its front face), mana
symbols against sources per colour, the mana curve (total, by type, by colour), opening-hand land odds
and a card's draw odds, a sample hand of seven with big pictures.

**Check.** The numbers for a fixed set of decks equal the Windows app's for the same lists (its
`deck/analysis.py` tests ported); the sample hand is seven cards from the main deck only; checked by eye
on the canvas layout.

### Step 8 — Decklists in and out (P13-08)

**What.** Paste a list, upload a `.txt`, download a `.txt`, in every style the Windows app reads (its
DECK-002, DECK-007, DUI-015, DUI-017): `4 Lightning Bolt`, `4x`, `[M11]`, `[M11:146]`, `(M11) 146` with
`*F*` / `*E*`, the exact printing first, else one from the set, else the whole line as a name ("Hazmat
Suit (Used)"); a picture-less printing swapped for one with a picture (the same set if one there has
one, else the newest English paper one) and every swap listed back (Decision 141 Q3); section headings; byte-order marks and UTF-16 files. A line that names nothing is listed
back to the player, not dropped silently.

**Check.** The Windows app's reader tests ported and passing against Arena's reader over the same card
file; a browser test uploads a Moxfield-style file and the deck appears with the right printings; a
downloaded list pasted back gives the same deck.

### Step 9 — Proxy printing (P13-09)

**What.** A **Print proxies** button on the page (for any working deck, finished or not) and on the
deck's Deck Depot page. The server fetches the deck's PNGs from Scryfall: every main-deck copy, then
the sideboard, each face of a two-faced card printed as its own proxy, **plus the tokens and Role sheets
the deck makes** (Decision 140 Q10). Printing never goes ahead without a picture (Decision 141 Q6): if a
printing in the deck has none, the page says "Mogg Fanatic (PMEI 1) has no picture — pick a printing that
has one", with that card's pictured printings right there; picking one updates the deck and prints. A
card with no pictured printing yet waits, with a note saying why (Q4). It makes the PDF by the Windows app's print rules (its PRN-001 to
PRN-008: US Letter, 2.5 x 3.5 in cards, a 3 x 3 grid of nine per page, a 0.04 in cutting gap, rounded
hairline borders, pictures never stretched), and offers it to download. A progress line while it works;
Cancel. The fetched PNGs and the finished PDF go in the daily clean-up. Rules: CARD-004.

**Check.** The PDF for a fixed deck has the right number of pages and card places, at the right sizes in
points, both faces of a two-faced card, its tokens and Role sheet, measured from the file (as the Windows app's renderer tests do);
printed once by the owner on paper and cut, to check the size against a real card. A browser test: a
deck holding a picture-less printing gets the warning with the pictured printings; picking one changes
the deck's printing and the PDF follows. The clean-up removes
the files the next day. The PDF maker has its row in the software list.

### Gate A — the core play-through

Before any extra starts: the owner builds a deck from nothing on the page, stops halfway (the working
deck is there when he comes back, and not in Deck Depot), finishes it, puts it in Deck Depot, plays a
game with it, changes it and sends the change both ways (Update, with the note and 0-0; Add as a new
deck), prints its proxies, and says the core works. Owner's words recorded as a Decision. Then the
Deck Builder button is opened to every player (Decision 140 Q1).

### Steps 10-13 — The extras, one spec each (P13-10 to P13-13)

Each with its own canvas, in the owner's order (Decision 140 Q18):

- **P13-10 Comparison**: 2 to 7 printings side by side at full size, add one straight to a board (its
  CMP-001 to CMP-016).
- **P13-11 Deck tabs**: several working decks open at once as tabs inside the page, each saved
  automatically, with the + menu, a tab's menu, Close and Close Others, and a mark on a tab with changes
  not yet in Deck Depot (its WSP rules, less what only a Windows program needs; Decision 142 Q1).
- **P13-12 Card-size slider** (replaces the Results Gallery; Decision 142 Q2): a slider on the Pictures
  view sizes the result pictures, the deck and filters staying in view. Owner: "Make sure its smooth at
  sizing the images no clipping or glitching." Check: dragging the slider end to end keeps every card
  whole (none clipped), with no jump or flicker, measured frame by frame in the jump-check style.
- **P13-13 List columns**: choose, order and size the list's columns; sort and filter by each heading
  (its TBL rules), remembered per player.

**Check (each).** The Windows app's rules for the feature listed and each one shown met by a real
browser test or by eye; screenshots against the canvas.

### Step 14 — Last: the reworked format filters, other-format checks, .json export (P13-14)

**What.** Owner: "we will need to rework the format and game changer filters". A canvas first shows how
they work today in the Windows app and the options for the rework. Then the format filter, the Commander
Game Changer filter, the other-format checks (Commander, Brawl, Oathbreaker and the 60-card formats)
and the .json export. Rule note: R8.

**Check.** Decided by the rework's canvas; at least a fixed set of decks checked against Scryfall's own
legalities in the card file.

### Step 15 — The "nothing missing" check (P13-15)

**What.** A checklist of every feature and rule of the Windows app (`features.md` and its `AGENTS.md`
"Rule → enforcing test map"), each marked: on the page (with the test or screenshot that shows it), not
needed in a browser (with why: a Windows window, the updater, device linking), or dropped by the owner
(with the Decision). A fixed set of searches and decks run in both apps over the same Scryfall file gives
the same answers.

**Check.** The owner reads the checklist and signs it off item by item. There is no trial period: the
Windows app retires once it is signed (Decision 140 Q17).

### Step 16 — Retiring the Windows app (P13-16)

**What.** Only after the owner says the Windows app is retired, **one release** removes it all
(Decision 140 Q19; Decision 168 moved this step's removals, but for the
register and ISO-002, forward: spec 0291): device linking
(`/api/auth/device-link`, the device tokens), the Account page's "Deck Builder computers" panel, the
Admin **Computers** tab, the `/api/deck-builder/*` routes, the device-token path of `/api/deck-rules`, and
Deck Depot's "Get the newest Deck Builder" box and install steps (replaced by a button to the page). The
deck-package import stays for Arena's own tests, or the tests move to the page's Put in Deck Depot path. Docs
amended (`DECK_PACKAGE_AND_ART.md`, `DECK_PACKAGE_FORMAT.md`, `DECK_DEPOT.md`, `README.md`). ISO-002
retired (R1). The owner archives the Windows app's own repository himself.

**Check.** Every removed route answers "not found"; the Account and Admin pages and Deck Depot load with
nothing missing but the removed parts (screenshots); every deck sent from the Windows app still opens,
plays, and opens in the Deck Builder.

---

## Risks

| Risk | What could happen | How it is kept small |
|---|---|---|
| **Disk** | About 35 GB for the mirror (THINK, from RUN sizes), plus the card list (THINK: 300-500 MB in the database), plus a 500 MB download while importing, plus print PNGs (about 1.2 MB each, a 100-card deck about 120 MB until the clean-up). Back faces add more. Unraid's free space is not known to us | The owner's 35 GB decision; the Admin page shows the mirror's size and the share's free space; the fill stops by itself below 50 GB free and says so on the Admin page (Decision 140 Q3); measured after the first 1,000 printings |
| **Load on Scryfall** | The first fill downloads about 118,000 PNGs (about 145 GB in all, THINK). Too fast could get Arena's address banned, which would stop every top-up | CARD-002: one job, as fast as Scryfall's rules allow (no limit on its picture host; downloads paced by the conversion), a hard stop on `429`, resumable, the headers on every request; card data from the bulk file only; never a test against Scryfall |
| **Fill length and CPU** | Three WebP conversions per printing on the Unraid box: a slow box could take days, and could slow games while the fill runs all day (Decision 140 Q3) | Measure the time per printing first (Step 2); conversion at low priority so games get the processor first; game speed measured with and without the fill; any slowdown reported to the owner (his "if you see issues with this let me know") |
| **Memory and download of search** over about 118,000 printings | The counts run in the player's browser (Decision 140 Q2): a card file of several MB (THINK) to download once per card update, and an index in the tab (THINK: 100-200 MB; the Windows app's was about 60 MB plus 50-60 MB of rows, RUN, Python) | Only the Deck Builder page downloads it; kept by the browser until the next update; size, first download on "slow 4G" and tab memory measured (Step 4); desktop browsers only (UI-006) |
| **Search counts drift** from results | The bug class that took weeks in the Windows app | The ported differential harness, with the page's real defaults, in CI |
| **The import disturbs games** | A 500 MB file read and written while a game runs | Read a piece at a time into new tables; switch in one step; measure game speed during it |
| **Losing work** | A working deck lost to a closed tab or a dropped connection | Autosave a moment after each change and on leaving; the page says when it is not saved; a test pulls the network mid-change |
| **A changed deck in a room** | Put in Deck Depot (Update) while the deck is picked in a room or in a game | The id stays, so the room takes the new list; a running game keeps its frozen list (Decision 140 Q6) |
| **Two answers to "is this legal"** | The page's warning and the server's refusal disagree | Both read the engine's deck rules; the server stays the authority; a fixed set of decks compared in CI |
| **Proxies on a website** | Wizards' Fan Content Policy, as read online 2026-12-23, does not cover making proxies; the site is reachable from the internet | Owner's choice for a family-only site (Decisions 137 and 140; no notice is shown, Q11); proxies only for signed-in players on their own or shared decks (CARD-004); the site stays invitation-only. Not legal advice |
| **Scryfall's image rules** | An art crop or a cut picture without the artist line | CARD-003; the art crop always beside the whole card; checked by eye |
| **Retiring too early** | The owner loses a feature he relies on | The checklist signed item by item, every Windows feature on it (no trial period, Decision 140 Q17) |
| **Size of the work** | The Windows app is about 35,000 lines and 280 rules; search alone about 9,000 lines | A phase with Gate A; one spec at a time; the lean build brief |
| **Test time** | More browser tests and CI time | The lean build brief: targeted checks per spec, the full suite on CI and once per release |

---

## How work runs

- **One spec at a time**, each approved before it is built, with a canvas first when players will see
  something new (the owner approves looks on canvases: `docs/phase-13/PHASE_13_PLAN.md` lists which).
  Questions go by prompt (ESC-001), in plain English with a game example and a canvas example for every
  option.
- **The lean build brief** (TEST-012/013): per spec, its own tests, its browser specs, tsc, eslint,
  prettier, vitest and the server gates; one real-click session when a player clicks something new; the
  full suites on CI and once per release. `node ci/preflight.mjs` before every push.
- **Real tests, tight code**: tests check what players see and what the server stored; no unrequested
  extras.
- **Code and eyes** before saying it works (TEST-011): a screenshot of the real page for every visible
  change.
- **No test touches Scryfall** (CARD-002): a fixed card file and a stand-in picture server.
- **Each spec's RULES_FIDELITY row** (ARCH-007).
- **The Windows app stays read-only** until retirement (ISO-002).

---

## Exit gate

Phase 13 passes when all of these hold:

1. **Every step built and released**, each with its spec's As built and evidence; only the owner drops
   one, with the reason recorded.
2. **Card data**: the daily check runs on the live server; at least one real Scryfall update has arrived
   and switched in by itself; the Admin page shows it; a deliberately broken file was refused in a test.
3. **The mirror**: every printing with a picture on Scryfall has its three pictures (the Admin count
   equals the card list's count), measured disk recorded; a new set's printings arrived by themselves
   after a card update; printings with no picture greyed and never in a deck or on a print sheet.
3a. **The rebuild**: every Deck Depot deck rebuilt once from the mirror (Step 2a), after the owner read
   its dry-run report; every deck's record, shares and room picks unchanged; the old pictures' backup
   kept until the owner says to delete it.
4. **Search**: the differential harness passes in CI for every filter; the fixed search set gives the
   Windows app's answers; click-to-counts time, the card file's size and the tab's memory measured in
   Chrome, Edge and Firefox.
5. **Saving**: working decks kept in the builder with autosave and tracked changes; Put in Deck Depot
   (Update, with the note and the 0-0 restart, and Add as a new deck) proven by browser tests with real
   clicks; Deck Depot shows only playable decks; no work lost when the tab closes or the network drops.
6. **Proxies**: a printed sheet measured against a real card by the owner.
7. **Gate A passed** (the owner's core play-through), the page opened to every player, and **each
   extra** seen by the owner.
8. **Loading**: the Deck Builder page measured against Phase 11's loading targets; no other page slower
   than before Phase 13.
9. **Nothing missing**: the checklist signed by the owner, item by item.
10. **Retired**: the Windows app's link removed (Step 16), ISO-002 retired, the docs say decks are made
    on the Deck Builder page.
11. **CI green** on main for the release that closes the phase, no re-runs.
12. **The owner accepts** the phase.

On acceptance: this paper, `docs/phase-13/` and the exit gate move to `docs/history/phases/phase-13/`
unedited, and Phase 13 is marked complete in `AGENTS.md`, `CLAUDE.md`, `ROADMAP.md` and `README.md`.

---

## Not in Phase 13

- Sound (Phase 14); the full audit, refactor and security review, Gate 10 and the jump check by hand
  (Phase 15).
- Commander or any other way to play (FMT-001, FMT-005).
- A phone or tablet layout (UI-006).
- Anything in the Windows app itself (ISO-002).
