# AGENTS.md — Proxic Arena operating contract

**Read this file before your first change in any session**, before
inspecting, planning, editing, testing, building or playing.

When the project owner's explicit instruction changes a boundary or
decision below, update the affected rule **in the same change**. This file
is only useful if it describes current reality rather than a snapshot of
it.

Each rule carries an enforcement marker:

```text
_AUTO._     a test or tool can catch a violation
_REVIEW._   caught by a human or agent reading the diff
_USER._     only the project owner may change this
_MANUAL._   only a human can judge it
```

---

## Project locations

```text
CURRENT PROJECT  (build here)
C:\Users\Eric\Desktop\Claude Working Folder\Proxic_Arena

RETIRED  (the Windows Deck Builder: read only, never written into)
C:\Users\Eric\Desktop\Claude Working Folder\Proxic_Deck_Builder
```

The old implementation (`Proxic_Arena_OLD`) was deleted by the owner on
2026-12-02 (ISO-001); its lessons live on in `docs/history/` and in the
rules below. Only its Complete Build Plan was kept, in the owner's
git-ignored `local/notes/`.

---

## Current work

**The main build is COMPLETE (version 1.1.0, 2026-10-24).** Phase 0A was
ACCEPTED 2026-10-15 and Phases 1–8 each passed their exit gate; Phase 8
was accepted by the owner 2026-10-24
(`docs/history/phases/phase-08/PHASE_08_EXIT_GATE.md`). The phase papers
are frozen history in `docs/history/phases/`.

**From here, work is one feature at a time** (owner decision
2026-10-22): production work is authorized only on a feature spec the
owner has approved (`docs/features/`, listed in `ROADMAP.md`).
Maintenance that changes no behaviour a player or the owner sees — a
security fix, a dependency refresh, a failing test — needs no spec, but
is still reported and verified as any change is. *(amended 2026-10-22 —
this section was "Current phase".)*

**Approved feature specs:** `ROADMAP.md` lists every one: what it is, who
approved it and when, and the release it shipped in. Add or change its row
when one is approved, built or released; nothing is listed here.

**Phases:** large work may still be a phase, locked and closed at an exit
gate as Phases 1–8 were; its document lives at the top level while
active and moves to `docs/history/phases/` at its close. Phase 8 (every
Forge question, answered and proven) closed 2026-10-24. Phase 9 (every
window, popup and prompt in a game) closed 2026-11-06 with version
1.45.0 (`docs/history/phases/phase-09/PHASE_09_EXIT_GATE.md`). Phase 10
(animation polish and graphical improvements: nothing on the battlefield
jumps, P10-R1) closed 2026-11-19 with version 1.73.0
(`docs/history/phases/phase-10/PHASE_10_EXIT_GATE.md`). Phase 11
(efficiency: the screen redraws only what changed, the game sends only
what changed, every page loads fast, in every major browser; plus
catch-up after a stall and a hard pause while a player is away) was
accepted by the owner 2026-11-29, with the items its exit gate lists as
not met still open
(`docs/history/phases/phase-11/PHASE_11_EXIT_GATE.md`). 1.77.0 (specs 0117-0128 and Phase 11's work since 1.76.0)
released 2026-11-29, and specs 0129-0307 since (and spec 0184's fix d), in
1.78.0-1.144.0 (the latest, 2026-12-28). **Phase 12 (Battlefield Standardization: one design,
layer, communication, language, interaction and inspection standard for
the game screen, every card accounted for) is COMPLETE**: accepted by the
owner 2026-12-22 (Decision 129 Q1), version 1.119.0, Gates 1-9 passed
(`docs/history/phases/phase-12/PHASE_12_EXIT_GATE.md`, which says where
its live files went). **Phase 13 (the Deck Builder in Arena) is COMPLETE**:
accepted by the owner 2026-12-26 (Decision 174), version 1.138.0, with two
loading targets missed and accepted
(`docs/history/phases/phase-13/PHASE_13_EXIT_GATE.md`). **Phase 15 (the
full audit, refactor and security review) is LOCKED and ACTIVE** since
2026-12-26 (Decision 175): `PHASE_15_FULL_AUDIT_LOCKED.md`. A pilot on the
Hall of Champions comes first, and the full read only once the owner has
seen its results. It also takes the second tidy-up
(Decision 174), Gate 10, the owner's play-through, and the jump check by
hand (Decisions 96, 97, 129 and 136). Phase 14 (sound effects) follows it.
The automatic jump tests keep running on every change. Phase 12's
approved standards stay binding (`docs/development/SCREEN_STANDARDS.md`);
its registers are `docs/register/`; owner decisions carry on from
Decision 130 in `docs/decisions/DECISIONS.md`, canvases from Canvas 62 in
`docs/decisions/CANVAS_INDEX.md`.

Read `docs/architecture/PHASE_00_ACCEPTED_DECISIONS.md` first: it
carries the locked architectural facts (pin, adapter, process model,
typed ids, visibility, bootstrap, resources).

Check this section before implementing anything. If it disagrees with what
you were asked to do, stop and say so.

---

## Document map

| Document | What it is |
| --- | --- |
| `ROADMAP.md` | What is built, what is next, and how new work happens. |
| `CHANGELOG.md` | Plain-English notes per release; the GitHub release carries the same. |
| `docs/features/` | One spec per feature (`README.md` has the template). An owner-approved spec is the authority for its feature, as a locked phase was. |
| `docs/history/phases/phase-NN/` | **Frozen.** The main build's phase documents (specifications, amendments, deliverables, audits, exit gates, research). Never edited (PHASE-002). The code cites them by section, e.g. "PHASE_06 §6.17". Phase 0's **rules** still bind (`PHASE_00_..._SUPERSEDED.md`); Phase 0B's deferred-question triggers still apply (PHASE-004). |
| `docs/operations/` | Installing, updating and rolling back on Unraid (`UNRAID_INSTALL.md`, `UPDATING.md`), the Discord voice setup (`DISCORD_SETUP.md`, specs 0155-0156) and the one-time PostgreSQL 16 to 18 move (`POSTGRES_18_UPGRADE.md`, done 2026-12-02); `troubleshooting/` when something misbehaves. |
| `docs/development/SCREEN_STANDARDS.md` | Phase 12's approved standards (Standards 1-7, each with its decisions): binding on the game screen and the pages. |
| `docs/build-and-test/TESTING.md` | The testing standard (spec 0280 stage 2): rules T1-T11, each with its check, and the shrink-only offender lists (TEST-015). |
| `docs/development/CAPITALS.md` | The capitals standard (spec 0290): what has its main words capitalized, what only its first (UI-022). |
| `docs/development/CODE_MAP.md` | Where new code goes, and the few traps in moving it. |
| `docs/development/FONTS.md` | The font standard (spec 0288): two fonts, eight sizes, and which one goes where (UI-021). |
| `docs/register/` | The live registers Phase 12 began: `RULES_FIDELITY.md` and `RULES_DISCREPANCIES.md` (ARCH-007), the rules index `CR_RULE_NUMBERS.txt`, the card register's behaviour groups and their evidence, and the compliance matrix, each kept up to date by the scripts and checks that read it. |
| `docs/decisions/DECISIONS.md`, `docs/decisions/CANVAS_INDEX.md` | Owner decisions from Decision 130 (1-129 are in `docs/history/phases/phase-12/PHASE_12_DECISIONS.md`) and every canvas, Canvas 1 on. |
| `docs/build-and-test/PREFLIGHT.md` | The local preflight run before every push (`node ci/run/preflight.mjs`, TEST-013). |
| `docs/operations/SOFTWARE_INDEX.md` | Every piece of software we use: version, where it is set, shipped or not, held and why, how to check for updates. Kept in step with the code (ENV-005). |
| `docs/decisions/` | Lasting decision records (`0001-phase1-toolchain-conflict.md`; `0002-forge-2-0-16.md`, the move to forge-2.0.16, spec 0129). |
| `docs/architecture/PHASE_00_ACCEPTED_DECISIONS.md` | **The locked architecture.** Read before any production code. |
| `docs/game/OPEN_FORMAT.md` | The only supported play mode. Read before anything format-related. |
| `docs/game/RULES_COVERAGE.md` | Who applies each Magic rule (Forge), what Arena enforces on Forge's behalf, every answer Arena gives without asking, and the proof of each. Change it with any change to how a rule is applied. |
| `docs/architecture/DECK_PACKAGE_AND_ART.md` | The Deck Builder ZIP contract and the card-art pipeline. |
| `docs/architecture/DECK_PACKAGE_FORMAT.md` | The deck package itself, which the retired Windows app sent and Arena's import still reads. |
| `docs/architecture/DECK_IMPORT_PIPELINE.md` | What happens between a package arriving and a deck existing, and where each step's code lives. |
| `docs/architecture/LOBBY_ARCHITECTURE.md` | How a room works: who owns what, what is kept, what happens when things go wrong. |
| `docs/architecture/LOBBY_PROTOCOL.md` | The lobby wire: routes, socket events, snapshots and refusals. |
| `docs/architecture/MATCH_SETUP_CONTRACT.md` | The handoff from a room to a running match: the frozen match setup. |
| `docs/architecture/BATTLEFIELD_LAYOUT_CONTRACT.md` | Normative battlefield geometry. |
| `docs/architecture/BATTLEFIELD_RENDERING.md` | **How the board is rendered: React DOM + SVG overlays, one renderer.** PixiJS is a written contingency, not installed (spec 0260). Supersedes Phase 7 §7.15 (owner decision 2026-10-19, Phase 1 Amendment 3). Read before touching the battlefield. |
| `docs/architecture/AUTHENTICATION.md` | How identity works: hashing, sessions, cookies, CSRF, the admin tool. Read before touching anything in `auth/`. |
| `docs/architecture/AUTHORIZATION.md` | What an identity may do at the HTTP level. |
| `docs/game/DECK_DEPOT.md` | Deck ownership, private libraries and sharing. |
| `docs/game/DECK_BUILDER.md` | The Deck Builder page's rules: searching, printings, working decks, stats, formats, and what was left out on purpose. |
| `docs/game/HALL_OF_CHAMPIONS.md` | The Hall's rules: rating, seasons, the Belt, badges, records and the page. |
| `docs/architecture/DECK_AUTHORIZATION.md` | **The deck access rules.** The reference the lobby and match phases are told to use — `canUseDeck`, not a client's claim. |
| `docs/architecture/MATCH_RUNTIME.md` | How a match launches, runs, ends and fails; restarts; cleanup. |
| `docs/architecture/MATCH_PROTOCOL.md` | The browser ↔ server match wire. Field detail in `protocol/README.md`. |
| `docs/architecture/FORGE_WORKER_RUNTIME.md` | The Forge process: pin, build, launch, handshake, internal protocol, resources. |
| `docs/game/MATCH_STATE_VISIBILITY.md` | **Who may see what, decided by Forge.** Read before touching `ViewerSnapshot`. |
| `docs/architecture/MATCH_ACTION_MODEL.md` | How a player acts; selection vs action. |
| `docs/architecture/MATCH_ASSET_AUTHORIZATION.md` | Card pictures during a match: identity, authorization, retrieval. |
| `docs/game/PLAYER_WORDS.md` | How player-facing words are written (specs 0113-0115), with the exceptions; `scripts/traces/check-wording.py` enforces them. |
| `docs/build-and-test/MECHANICS_LAB_COVERAGE.md` | The card-by-card regression ledger (generated; edit `mechanics-lab-status.json`). |
| `Test Deck/` | Mechanics Lab corpus. Read-only test input. |

---

## FORMAT — the only supported play mode

- **FMT-001 — MUST NOT:** Implement or offer any play mode other than
  **Open Format**: 100-card deck maximum (65 until spec 0051, owner
  2026-11-01), no more than 4 copies of a
  specific card, unrestricted card pool, 2 players. Commander and
  Two-Headed Giant were removed from SCOPE by owner decision on
  2026-10-15.
  **AMENDED 2026-10-17 (owner decision).** "or plan for" is gone.
  Commander and Two-Headed Giant are now intended FUTURE phases
  (see ROADMAP.md), so the runtime must be designed for them rather
  than merely not blocking them — see FMT-005 for exactly how far
  that goes. What stays forbidden is unchanged: nothing offers,
  exposes or enables either mode today. The preset catalogue has one
  entry, the player count is bounded at 2, and no UI presents a
  choice. _USER to change._
  **Note (owner, Decision 137, Phase 13):** the Deck Builder page's
  format filter, Commander Game Changer filter and other-format checks
  help a player build a deck to play **elsewhere**. They offer no game, no
  room choice and no deck rule in Arena; every Arena game is still Open
  Format.
- **FMT-005 — MUST:** Keep multiplayer reachable without rework, and
  stop there. The boundary is the point of this rule: "design for"
  became licence to build Commander inside Phase 6 the moment it was
  left vague.
  **Required:** carry "the player being acted for" separately from
  "the connection authorised to answer" (Phase 0A binding
  constraint); keep seat and team identity representable end to end;
  take decision sequencing from Forge, never from Ktor; keep the
  preset catalogue a server-side list rather than a constant; keep
  player-count bounds configuration rather than an assumption.
  **MUST NOT**, until the phase that owns that format: add a command
  zone, shared life totals, singleton or colour-identity deck rules,
  mulligan variants, or any runtime player count above 2. A seat
  model that can hold four is in scope; a game that seats four is
  not. _USER to change._
  **Note 2026-10-23 (owner, Phase 8 Amendment 3):** the one-copy rule
  for Contraption and Attraction decks (FMT-002) is those Un-set side
  decks' own rule, not a singleton rule for the deck.
- **FMT-002 — MUST:** Enforce deck legality in Proxic, not Forge.
  `DeckFormat.Constructed` is min 60 with **no maximum**; Open Format
  is **max 100**. They are different rules, so the check cannot be
  delegated. Deck-construction legality is format policy; everything
  after the game starts is still Forge's. Open Format: max 100 cards,
  60-100 cards inclusive, max 4 copies of a card, **basic lands
  unlimited**, **an optional sideboard** (amended 2026-12-16, below). The floor agrees with Forge's
  Constructed (min 60); only the 100 ceiling differs (Constructed has no
  maximum). (Wording corrected 2026-11-04; the rule is unchanged.)
  _REVIEW._
  **AMENDED 2026-10-23 (owner decision, Phase 8 Amendment 3).**
  Contraptions and Attractions (the Un-sets) go to their own small
  decks, sorted by card type as Forge reads the card, and are not in
  the 60-100 or the copy count; each such deck follows Forge's
  Constructed rule: at least 15 Contraptions or 10 Attractions, one
  copy of each. The card pool includes the silver-bordered sets (Forge
  is started with its non-legal cards loaded).
  **AMENDED 2026-11-01 (owner decision, spec 0051).** The deck size is
  60 to 100 cards (was 60-65); the copy limit and everything else are
  unchanged.
  **AMENDED 2026-12-16 (owner decision, Phase 12 Decision 90, spec
  0215; supersedes "no sideboard", 2026-10-15).** A deck may carry a
  sideboard after `// Sideboard`: up to 15 cards, a companion one of them,
  at most four of a card in the deck and sideboard together (basic lands
  unlimited), outside the 60-100. It is kept only when something uses it --
  a main-deck card that reaches outside the game or puts cards there, or a
  companion in it -- and otherwise left out with no pictures and the
  sender told "Sideboard left out: nothing in this deck uses it."
  (docs/game/OPEN_FORMAT.md §4.2a). Gate: `SideboardTest` and
  `SideboardImportTest` (server), `SideboardPoolTest` (worker).
  **AMENDED 2026-12-17 (owner decision, Phase 12 Decision 92, spec
  0218; ends spec 0129's sticker refusal).** A card that uses Unfinity's
  stickers is legal. A deck with one gets 10 of the 48 sticker sheets at
  random from Arena, the game dealing 3 (CR 123.2a); sheets are not cards
  -- not in the list, the 60-100, the copy count or the sideboard -- and a
  deck with no sticker card gets none (docs/game/OPEN_FORMAT.md §4.2b). Gate:
  `CardPoolTest` `aStickerDeckIsGivenTenSheets` and
  `cardsThatUseStickersPlay` (worker), `MatchPreflightTest` (server).
- **FMT-004 — MUST NOT:** Use `DeckFormat.canHaveAnyNumberOf()` as the
  copy-limit exemption test. It exempts basic lands *and* cards
  keyworded "A deck can have any number of cards named CARDNAME"
  (Relentless Rats, Shadowborn Apostle, …). The owner exempted basic
  lands only, so that helper would silently permit a deck nobody
  authorised. Test the card's name against the basic land names
  (`OpenFormat.BASIC_LAND_NAMES`: the five, Wastes and their
  Snow-Covered forms); wording corrected 2026-11-04 (owner), the rule
  unchanged. _REVIEW._
- **FMT-003 — MUST:** Enumerate playable actions from **every zone
  Forge can offer them from**, not just hand and battlefield. A
  Commander in the command zone was never offered because the
  enumerator never looked there — no error, the game just never cast
  it. Open Format allows any card, so graveyard, exile and library
  actions are all reachable. _REVIEW._

## ISO — Isolation boundaries

- **ISO-001 — RETIRED 2026-12-02 (owner, by prompt):** `Proxic_Arena_OLD`, the
  previous implementation, was deleted once nothing in it was needed
  ("if none of the contents benefits us right now don't save an archive
  just delete it"). Its lessons are in `docs/history/` and in these rules;
  its Complete Build Plan is kept in the owner's git-ignored
  `local/notes/`. `scripts/records/check-integrity.py` no longer checks it.
  _REVIEW._
- **ISO-002 — RETIRED 2026-12-26 (owner, by prompt):** the Windows Deck
  Builder (`Proxic_Deck_Builder`) is retired: the owner signed the check
  of its 366 rules against Arena's Deck Builder page ("Signed: nothing is
  missing", Decision 171; `docs/history/phases/phase-13/NOTHING_MISSING.md`). Decks are
  made on the page. Its folder and its own repository are the owner's to
  archive: never write into them or delete them. Arena's builds and tests
  need nothing from it; only `scripts/upkeep/search-windows-expected.py`, which
  made a test's stored answers, reads it. _REVIEW._
- **ISO-003 — MUST NOT:** Treat copied code as correct because it worked
  before. Ask whether it still matches current Forge, still matches the
  new architecture, carries a workaround no longer needed, or carries a
  proven safety mechanism worth keeping. _REVIEW._

---

## PHASE — Work discipline

*(amended 2026-10-22, owner decision: the main build is complete and work
is now one approved feature at a time. These were "phase" rules; each
keeps its number and its substance.)*

- **PHASE-001 — MUST:** Check the **Current work** section above before
  implementing. Build only what an owner-approved feature spec or a LOCKED
  phase covers (or maintenance as that section defines it); do not start
  unapproved work because the approved work is blocked or boring.
  _REVIEW._
- **PHASE-002 — MUST NOT:** Silently change an approved feature spec, or
  anything in `docs/history/` — the frozen phase documents are never
  edited at all. An amendment to an approved spec states the reason, the
  requirement it affects, the old decision, the new decision, the
  evidence, the owner's approval and the date. _USER._
- **PHASE-003 — MUST:** Escalate when reality contradicts a feature spec,
  an architecture document or a frozen phase document's rule, in this
  order: requirement, observed reality,
  evidence, impact, options, recommendation, question. Do not silently
  follow the document, and do not silently depart from it. _REVIEW._
- **PHASE-004 — MUST:** Give every deferred item a **trigger** — the
  condition that makes it blocking again — and record it: in the feature
  spec that defers it, or in `ROADMAP.md`. Phase 0B's register is frozen
  with the rest of the history; the one trigger of it still open: voting
  among more than two players has never been run, and must be tested
  before any mode with more than two players is offered. A deferred
  question with a trigger is engineering; without one it is a bug with a
  long fuse. _REVIEW._
---

## EVID — Evidence discipline

Inherited from `PHASE_00 §0.3–0.5`, and binding on every phase.

- **EVID-001 — MUST:** Distinguish what we know, what we think, and what
  we have actually run. Label material findings
  `UPSTREAM-DOC` (Forge's official documents say so), `SOURCE` (read in
  Forge's code at the pinned commit), `RUN` (a real test against the
  pinned build did it), `BENCHMARK` (measured), `INFERENCE` (reasoned,
  not yet verified) or `USER` (the owner decided it). Documents and
  source do not prove how Forge behaves when it runs.
  _REVIEW._
- **EVID-002 — MUST NOT:** Write "Forge supports X" when the evidence is
  "a class related to X exists". An `INFERENCE` may never satisfy a gate
  requiring `RUN`. _REVIEW._
- **EVID-003 — MUST NOT:** Claim a test exercised a branch without
  showing that it did. "The test completed" is not "the test tested it".
  _REVIEW._
- **EVID-004 — MUST NOT:** Carry a prior `RUN` result forward as current
  evidence. Old results set the expectation; current Forge sets the
  answer. Say plainly which results were re-confirmed, which changed, and
  which were accepted without re-running. _REVIEW._
- **EVID-005 — MUST NOT:** Estimate a benchmark. Measure it. _REVIEW._
- **EVID-006 — MUST:** Live docs name code by file and symbol (function,
  class, selector, constant, test), never by line number; a line number
  appears only inside dated or commit-pinned evidence. *(Owner decision
  2026-11-18: line numbers went stale with every code change, and the
  documentation audit could not reach a clean pass.)* Gate:
  `scripts/records/check-doc-refs.py`, in CI. _AUTO._

---

## VEND — Forge as upstream

- **VEND-001 — MUST NOT:** Edit vendored Forge source. Proxic behaviour
  belongs in the Proxic-owned adapter, outside the Forge tree. _REVIEW._
- **VEND-002 — MUST:** Stop and ask the owner before applying any Forge
  patch. If approved it must be minimal, isolated, documented in
  `forge_patches/`, and covered by a regression test. _USER._
- **VEND-003 — MUST NOT:** Solve an integration problem by copying a
  Forge class into Proxic and modifying it. Prefer subclassing,
  composition, adapters and published interfaces. _REVIEW._
- **VEND-004 — MUST:** Document every reflective dependency on Forge
  internals: class, member, why, failure behaviour if Forge changes, and
  the test that covers it. Reflection breaks silently across updates.
  _REVIEW._
- **VEND-005 — MUST NOT:** Update the pinned Forge commit silently or as
  a side effect of other work. A Forge update is a deliberate operation
  with a before/after report. Compiling is not compatibility. _USER._

---

## ARCH — Architecture invariants

- **ARCH-001 — MUST NOT:** Call, import or run Forge code from the
  frontend or the Arena Server. Forge lives behind the worker boundary.
  _REVIEW._
- **ARCH-002 — MUST NOT:** Implement Magic rules anywhere except Forge.
  No legality, cost, timing, targeting or combat logic in TypeScript,
  Kotlin or Python — including to make a test pass, and including to work
  around an engine defect. _REVIEW._
- **ARCH-003 — MUST NOT:** Create a second source of truth for game
  state. Forge's state is authoritative; everything else is a view.
  _REVIEW._
- **ARCH-004 — MUST NOT:** Let the browser speak Forge's protocol or
  depend on Forge class names, packet shapes or Java object ids.
  _REVIEW._
- **ARCH-005 — MUST NOT:** Put Magic knowledge in the transport layer. It
  may know connections, sessions, seats, decision owners, message ids and
  state versions. It may not know whether a target is legal. _REVIEW._
- **ARCH-006 — MUST NOT:** Parse Scryfall Oracle text into gameplay
  behaviour. Scryfall supplies identity and artwork; Forge supplies rules.
  *(Phase 13, owner Decision 137; spec 0268.)* Showing and searching
  Scryfall's words (Oracle text, type lines, keywords, legalities) on the
  Deck Builder page is identity, not behaviour, and is allowed. Nothing a
  game or a deck check decides reads them (CARD-001). _REVIEW._
- **ARCH-007 — MUST:** Keep every battlefield change faithful to the
  official Magic rules, and record any place where Forge, the worker or
  the page differs (owner, Phase 12 master prompt §1A Rule 2; with
  ARCH-002 and VEND-001..005, which hold Rule 1; this rule owner
  2026-12-15, Decision 80, spec 0209). The Comprehensive Rules are the
  standard for correctness; Forge stays the runtime authority. Every spec
  that changes a choice, a timing, a cost, a target, a zone, a reversal
  or what a player may see names the CR rules it touches, read from the
  dated copy on disk (never recalled), or says "presentation only", and
  adds its row to `docs/register/RULES_FIDELITY.md`, also after Phase
  12 (owner 2026-12-22, Decision 130). A reversal is one Forge's own client
  offers and stays inside CR 734.1's limits, or it needs the owner's
  decision naming it a rules deviation. Any difference found -- by a
  spec, a test or a game -- is recorded in
  `docs/register/RULES_DISCREPANCIES.md` with the card, the
  rule, expected and actual behaviour, evidence (RUN / SOURCE / THINK)
  and status, and is never hidden or worked around in the page or the
  worker (ARCH-002); a fix in Forge follows VEND-002. "None found" is a
  written statement of what was checked. **Gate:**
  `scripts/records/check-rules-fidelity.py` in CI's checks job (self-tested,
  spec 0209): every spec in `docs/features/` numbered 0169 or later has a
  row in RULES_FIDELITY.md naming at least one CR number or "presentation
  only" (or "see the careful rows" when its careful row names one; a spec
  with no row is told the row to add); every CR number
  cited in the two registers exists in the rules index the script reads,
  `docs/register/CR_RULE_NUMBERS.txt` (rule numbers only,
  generated by its `--build-index` from the dated copy, which is not in
  git), and the registers name the index's rules version; every RD entry
  in RULES_DISCREPANCIES.md has the eight fields and a status from the
  list (open, owner asked, accepted with its Decision, fixed with its
  spec, Forge patch proposed). The rule's substance (is the citation
  right?) stays _REVIEW._ _AUTO._ / _REVIEW._

---

## CARD — Card data and pictures on the server (Phase 13)

*(Added by spec 0268, Phase 13 P13-01; owner, Decisions 137 and 143.
CARD-003 came with P13-02 (spec 0270), CARD-004 with P13-09 (spec 0279).)*

- **CARD-001 — MUST:** Keep the server's card list (Scryfall's
  `default_cards`, its catalogs, and the Comprehensive Rules supertypes)
  for **search and deck building only**. Nothing in a game, a deck check
  or a refusal reads it: the engine decides what is playable and what a
  card does (ARCH-002, ARCH-006). A new card list replaces the old one in
  one step only after it is complete and checked; a failed or partial
  download leaves the old one in place, and a schema change upgrades the
  list in place, never by emptying it. **Gate:** the card-update tests of
  spec 0268 (`cards/CardListUpdateTest`: a new date downloads and
  switches, the same date downloads nothing, a broken, short or cut-off
  file or a missing catalog leaves the old list in place and says so,
  readers see the old list whole until the switch; `cards/CardRowTest`:
  every worked-out field equals the Windows Deck Builder's importer's on
  the same cards). _AUTO._
- **CARD-002 — MUST:** Talk to Scryfall only as its published rules
  allow: an accurate `User-Agent` (Arena's name and version) and an
  `Accept` header on every request; card data from the bulk files, never
  card by card from the API; the bulk file fetched at most once a day and
  only when Scryfall's date for it has changed; at most 2 search-type
  requests a second and 10 others; a `429` answer stops every request for
  at least 30 seconds; a failed check of Scryfall is "could not check",
  never "nothing new". These are the only limits: the server, the GitHub
  checks (the weekly check for new Scryfall words,
  `.github/workflows/scryfall-weekly.yml`) and the local stacks may all
  talk to Scryfall (owner, Decision 145). The unit tests use a fixed card
  file and a stand-in Scryfall so they give the same answer every run (a
  test-design choice, not a ban). **Gate:** `cards/ScryfallTest` (the
  headers, the 100 ms spacing, the 30 seconds after a 429),
  `cards/CardListUpdateTest` (once a day, "could not check", 04:00 in
  `PROXIC_CARD_LIST_ZONE`), `scripts/upkeep/scryfall-weekly.py --self-test` in CI
  (the weekly check's spacing, headers and new-word report), and
  `scripts/records/check-test-switch.py` (the stand-in's switch
  `PROXIC_TEST_SCRYFALL_URL` is never set for production). _AUTO._
- **CARD-003 — MUST:** Keep card pictures as Scryfall's rules ask: never
  cover, crop or cut off a card's artist and copyright line (art crops are
  shown only beside the whole card); never stretch, blur, sharpen or
  recolour; resizing and WebP are allowed. Each printing's PNG (and art
  crop) is fetched once, turned into Arena's three WebP pictures (the
  close-up at 90 and the 384-wide table picture at 80, both keeping the
  card's see-through corners, Decision 147; the art crop at 80), and
  deleted; nothing in the picture copy is committed to git (GIT-001).
  **Gate:** `cards/PictureMakerTest` (the real `cwebp`: the close-up keeps
  the PNG's size and every see-through and opaque pixel, the table picture
  is 384 wide and not stretched, the crop keeps its size, and inside the
  card each matches the Windows Deck Builder's from the same PNG: drawn
  test cards standing for a two-faced, a split, a borderless, a token and a
  white-bordered card, as GIT-001 keeps card artwork out of git) and
  `cards/PictureCopyTest` (each printing fetched once, its downloads
  deleted). _AUTO._ / _REVIEW._ (the artist line by eye, spec 0270's As
  built).
- **CARD-004 — MUST:** Make proxy print sheets only for a signed-in
  player, from that player's own working deck or Depot deck, or a deck
  shared with them, and delete the fetched PNGs and the finished PDF in
  the daily clean-up. Proxy printing exists because the site is a
  private, invitation-only family site (owner, Decisions 137 and 140).
  **Gate:** `deck/WorkingDeckApiTest` (signed out is refused, a player
  who is not an administrator prints since Gate A (spec 0282), another
  player's working deck or unshared Depot deck is not found, a deck
  shared with them prints) and `deck/UploadCleanupTest` (the sheets'
  pictures and PDFs a day old go, today's stay). _AUTO._ / _REVIEW._
  (spec 0279).

---

## STUB — Forge integration

Bought with real bugs in the old project. Do not re-derive them.

- **STUB-001 — SHOULD:** Implement a controller/adapter method when a real
  run reaches it, not speculatively. An unreached stub is not a bug.
  _REVIEW._
- **STUB-002 — MUST:** Make an unimplemented decision **loud**. Forge
  catches exceptions in places this project does not control:
  `CountersPutEffect.resolve` wraps its `chooseCounterType` call in
  `try/catch`, so one stub silently disabled every counter in the game —
  planeswalkers died on arrival, creatures entered undersized — while
  printing a single line to stderr 48 times. _REVIEW._
- **STUB-003 — MUST:** When something in a real game silently does not
  happen, grep the run's stderr for **Forge's own** diagnostics before
  theorising about engine internals. Two rounds of investigation once
  theorised past a message already in the log. _REVIEW._
- **STUB-004 — MUST:** Confirm a Forge method answers the question you
  are asking, not one with a similar name. `CardView.canBeShownTo` is
  zone-level and returns true unconditionally for the battlefield;
  `canFaceDownBeShownTo` governs whether a viewer may know *what a
  face-down permanent is*. Asking only the first leaked every face-down
  creature's name and power/toughness. Read the method body — a plausible
  name is not evidence. _REVIEW._
- **STUB-005 — SHOULD:** Prefer the simplest correct behaviour over a
  clever one until a real card needs otherwise, and comment the known
  limit when you simplify. _REVIEW._
- **STUB-006 — MUST:** Force rare paths with stacked decks rather than
  hoping for a draw. The old project reached the legend rule with 24×
  Krenko, ETB triggers with 20× Acidic Slime, and morph with 24× Ainok
  Tracker. A singleton corpus reaches none of them reliably. _REVIEW._

---

## HID — Hidden information

Release-blocking. Treat every rule here as security, not presentation.

- **HID-001 — MUST NOT:** Send a viewer information they are not entitled
  to and filter it in the UI. Filtering after transmission is a leak.
  _REVIEW._
- **HID-002 — MUST:** Ask Forge, per viewer, rather than hand-implementing
  visibility rules. Ask **both** visibility questions (STUB-004).
  _REVIEW._
- **HID-003 — MUST:** Assert hidden-information tests from **both** seats.
  A guard that blanks the card for everyone passes a leak-only check and
  is also wrong: a player may look at their own face-down permanents
  (CR 708.5). Both halves of the asymmetry are requirements. Gates:
  `scripts/lab/check-face-down.py` in CI's Mechanics Lab (a face-down
  creature: its controller is shown the card, the other player
  nothing that names it) and `scripts/traces/check-hidden-information.py`
  over every Lab game, each seat's board and the public one. _AUTO._
- **HID-004 — MUST NOT:** Call a hidden-information guard verified by a
  run in which it never fired. A filter that blanks nothing and a filter
  never reached look identical from outside. _REVIEW._
- **HID-005 — MUST:** Consider presentation a leak surface. Zone
  placement, animation timing and card-back choice can disclose what the
  protocol correctly withheld — see Phase 7 §7.12. _REVIEW._

---

## PROTO — Protocol invariants

- **PROTO-001 — MUST:** Give a decision candidate the same id the
  snapshot uses for the same object. The client must never match by name.
  Gate: `scripts/traces/check-snapshot-first.py` over every Mechanics Lab game
  in CI: each card a question's options name is in that seat's board
  under the same id. _AUTO._
- **PROTO-002 — MUST:** Send sufficient viewer state **before** an
  interaction that references a newly relevant object. Gate:
  `scripts/traces/check-snapshot-first.py` over every Mechanics Lab game in CI
  (and over the boards as the page rebuilds them). _AUTO._
- **PROTO-003 — MUST:** Keep `objectId` and `actionId` distinct. One
  object may expose several actions; keying options by object id silently
  dropped a card's second ability for months, then became the normal case
  the moment alternative costs landed. Gate:
  `frontend/src/battlefield/board/interaction.test.ts` (Vitest, CI's "Static
  analysis and unit tests"): one card's two actions are both offered.
  _AUTO._
- **PROTO-004 — MUST:** Carry "the player being acted for" separately
  from "the player authorized to answer". Forge's
  `Player.getController()` already routes a controlled player's decisions
  to someone else's controller. _REVIEW._
- **PROTO-005 — MUST:** Reject wrong-player, duplicate and stale
  responses before they reach a synchronous Forge decision. Gate:
  the worker's `DecisionGateTest` (wrong seat, duplicate, closed
  decision, stale state), run by the image build's `mvn package` (CI
  "Build the candidate image"). _AUTO._
- **PROTO-006 — MUST NOT:** Make client behaviour depend on parsing
  English prompt text. Prompts are for humans. _REVIEW._
- **PROTO-007 — MUST:** Treat events as presentation hints. The snapshot
  is authoritative; a dropped event costs an animation, never
  correctness, and reconnect rebuilds from snapshot alone. _REVIEW._

---

## UI — Presentation

- **UI-001 — MUST NOT:** Infer a legal action in the browser from card
  type, rules text, zone, mana cost, name or position. Actions come from
  the server. The shortcut `if type == CREATURE: click = attack` is
  prohibited in every form. _REVIEW._
- **UI-002 — MUST:** Keep every action Forge exposes reachable. Never
  silently pick one and hide the rest behind a default. _REVIEW._
- **UI-003 — MUST NOT:** Store generated layout coordinates as a source
  artifact. Layout is a pure function of state and viewport; the owner's
  design intent lives in the constants in the layout contract. _REVIEW._
- **UI-004 — MUST:** Render a usable generic fallback for any decision or
  action kind without bespoke UI. Never a dead end. _REVIEW._
- **UI-005 — MUST:** Derive card characteristics from the Forge-supplied
  current values, never printed ones and never a hardcoded list. The old
  client guessed land-ness from basic-land names and put every nonbasic
  land in the wrong row. _REVIEW._
- **UI-006 — MUST:** Build and test for the supported screens: a desktop
  or laptop at **1920×1080 and above** (owner 2026-10-30) -- 1920×1080
  full screen and in a browser window (about 1920×947), and bigger
  screens (2560×1440, 3440×1440 ultrawide, 3840×2160). Below 1920×1080,
  and phones and tablets, are best effort: not tested, not designed for,
  and a problem there is not a defect unless the owner asks for it. This
  supersedes PHASE_01 §1.19's 1366×768 minimum (frozen; not edited).
  Browser tests run at 1920×1080 unless they say otherwise. **The game
  screen grows as one** (owner 2026-12-15, Phase 12 Decision 86 F-D, spec
  0212): it is laid out for a screen 1080 tall and drawn at screen height /
  1080 (`frontend/src/battlefield/board/uiScale.ts`, `zoom` on `.gs-screen`), so
  windows, labels, words and the corner buttons grow with the board and
  the rail; 3840×2160 at 100% is 1920×1080 exactly twice as big. Below 1080
  tall the scale is 1 (today's sizes; the board alone keeps shrinking with
  the window, as it always has). Code that mixes window pixels
  (`getBoundingClientRect`, `clientX`) with the screen's own divides by
  `screenZoom`; a viewport unit in the game's style sheets is divided by
  `--ui-scale`. Gate: `layoutPlaces.test.tsx` F-0212-C. _AUTO._
- **UI-007 — MUST:** Confirm the game works in the main browsers before a
  release, on the screens UI-006 names *(amended 2026-12-19, owner, in
  chat: Phase 12 Decision 113; was Phase 11 decision 9)*:
  - **Main** (tested; a problem is a defect): Chrome, Edge and Firefox,
    each in its current and previous version.
  - **Best effort:** Safari, Brave, Opera, Vivaldi and anything else. A
    problem is written down, and never holds a release.

  The engines stand for the brands: Playwright's bundled Chromium for
  Chrome and Edge, its Firefox for Firefox, its WebKit for Safari. Firefox
  starts on the owner's PC since 2026-12-21 (browsers in the working folder's `tools\ms-playwright` since 2026-12-22,
  `PLAYWRIGHT_BROWSERS_PATH`; frontend/playwright.config.ts); its gate
  runs are CI's. **Gate:** CI's
  full browser suite in Chromium and its "Other engines (firefox)" job:
  every page loads, a hidden tab keeps its connection, WebP pictures draw,
  and a game is played to its end. `publish` needs both. The same job in
  WebKit stops nothing. _AUTO._
- **UI-008 — MUST:** Size every player picture (avatar) and deck icon
  anywhere in the frontend, a new page or window included, at one of the
  five standard sizes (owner 2026-12-07, spec 0168): **XS 28** (chat,
  report-window rows), **S 40** (every list, the stack's "cast by"),
  **M 56** (featured faces, Deck Depot rows), **L 80** (the pickers),
  **XL 120** (the profile picture, the open deck's header). The size is
  the picture itself; every edge, border, ring or badge goes outside it,
  never inside the standard size (owner: "the edge should always be on
  the outside"). On the
  game screen, which scales with the screen's height, a face is its
  standard size at 1920×1080 and grows with the table above that. The
  sizes are named once, in `frontend/src/ui/pictureSizes.ts` (`PICTURE_XS` ...
  `PICTURE_XL`, `inRail()` for the game column) and as `--pa-picture-*` in
  `styles.css`; code and stylesheets use those names, never a number. A
  new size needs the owner's approval and a spec. **Gate:**
  `frontend/src/testing/avatarSizes.test.ts` (F-0168-A) reads every file under
  `frontend/src` and fails on an `<Avatar>` or `<DeckIcon>` sized by a
  number, a face or deck icon `<img>` not sized by `--pa-picture-*`, a
  stylesheet rule sizing a picture any other way, or a picture rule with
  an edge inside its size (`border-box` with a border or padding); since
  spec 0262 it finds a face by what draws it (the classes `<Avatar>` and
  `<DeckIcon>` draw and the box each sits in alone), not only by its name.
  **Small icons (spec 0262, Phase 12 Decision 128 S2 A):** every other icon
  (an `<svg>` sized in code, an icon component's `size`, a stylesheet rule
  sizing an svg, img or a `-mark`/`-eye`/`-icon`/`-sign`/`-tick`/`-medal`/
  `-pic`/`-pause`/`-badge`/`-tile`) is 16, 20, 24, 28 or 40 px; mana symbols
  are words and follow the text. Gate: F-0262-I in the same file. _AUTO._
- **UI-009 — MUST:** Give every layer number on the game screen a name
  from ONE list (owner 2026-12-09, Phase 12 Standard 1, Decisions 18-22,
  spec 0170): `frontend/src/battlefield/look/layers.ts` (`LAYER`, bottom to
  top: table, rail, cards, table light, raised cards, stack, pile fans,
  hand, arrows, flights and effects, player marks, rail pop-outs,
  casting, notices, prompts, replay, report windows, decision windows,
  game-state windows, gear, chat, close-ups, loading, dev-only; `LEVEL`
  for the named places inside a family; `INSIDE` for order inside one
  piece), written as `--layer-*` custom properties for the style sheets.
  Code and sheets use those names, never a number; the tree stays one
  flat `.gs-screen` context (no new stacking context on a card). The
  rules the list carries: **the arrows** (settled and aiming) are ONE
  drawing at `LAYER.arrows`, over every card (table, stack, fans, hand)
  and under the casting card, pop-outs, notices, prompts and every
  window (a window wins over an arrow; Peek shows it through); **the
  chat** stays above every game window, decision windows included (only
  close-ups and loading above it); **the plate pop-outs** render through
  the portal (`PopOut.tsx`), never inside the rail; **one key, one
  owner** (`keys.ts`): Escape goes to the first open of close-up, game
  menu, plate pop-out, action pop-up, cancel a target or payment (or
  the asking window's decline or Start over, spec 0176), unselect
  attackers; Space to typing in chat, then "resolve now", then Peek;
  Enter to the asking window's lit gold button (a focused button keeps
  its own, a table card or life total not; no number keys, Decision 41); nothing listens for those keys
  on its own. A new layer needs the
  owner's approval and a spec. **Gate:** `node ci/look/check-layers.mjs` in
  CI's checks job (self-tested) fails any `z-index`/`zIndex` under
  `frontend/src/battlefield` that is a bare number or a name not in
  layers.ts; `layers.test.tsx` (F-0170-A..F) holds the list monotonic
  and complete, the one arrow drawing, the portal, the input rule and
  the key order; `choosingScreen.test.tsx` (F-0176-C) Enter and Esc on
  a window. **Since spec 0238 (Decision 103)** the gate also reads a layer
  that is chosen, kept in a constant, set by `setProperty` or written on the
  next line, and the page sheets' rules for the game's pieces (the chat, the
  Belt mark: `ci/look/game-scope.mjs`), whose older layer numbers are counted in `ci/look/page-looks.json` and only
  shrink (since spec 0260 part 2 finished spec 0259 item 2, their colours and spacing are
  gated: UI-010, UI-015). An opening window takes the keyboard
  and a closing one gives it back to what had it (`focusHold.ts`; never from
  someone typing, nor from the chat): `castingFaults.test.tsx` (F-0238-C). **Since
  spec 0258 (Decision 125):** a card picked to attack or block stands one step
  above the raised cards (`LEVEL.picked`, `LAYER.raised + 1`), over the steal
  tether and the wash; `boardPlaces.test.tsx` (F-0258-L) holds it there. _AUTO._
- **UI-010 — MUST:** Give every colour on the game screen a name from
  ONE list (owner 2026-12-10, Phase 12 Standard 2, Decisions 24-27,
  spec 0171): `frontend/src/battlefield/look/colours.ts` (`COLOUR`: the
  meanings first -- gold = you can click or choose it, orange = attack
  and damage, blue = block, dark red = the other player's (their aim,
  edges and ring; their words in the lighter `theirsText`), dark violet =
  something you lose (both Decision 64, spec 0192), green = gains and growth, ice = protection, the
  white ring with a dark halo = keyboard focus only -- then the window
  family, the button set, the number bubble, and the named palette),
  written as `--c-<name>` and `--c-<name>-rgb` custom properties for the
  style sheets. One colour, one meaning: a new meaning, or a meaning's
  colour used for something else, needs the owner's approval and a
  spec. Every game window takes the one window family; buttons are the
  one set (main, second, unavailable); keyboard focus is the one white
  ring on `:focus-visible` only. **Gate:** `node ci/look/check-colours.mjs`
  in CI's checks job (self-tested) fails any colour literal (hex,
  `rgb()`, `hsl()`, a colour word) in `frontend/src/battlefield/**`,
  `ReportDialog.tsx`, `report.css` and `Hourglass.tsx` outside
  colours.ts (tests, dev pages and pictures excepted);
  `look.test.ts` (F-0171-A..F) holds the meanings, the window family,
  the button set, the focus ring, the bubble, the one close mark and the
  corner list; `typeScale.test.ts` reads `battlefield.css` and every
  `font:` shorthand. Since spec 0238 the gate also reads every shared piece the game draws
  and `oklch()`, `hwb()`, `lab()`, `lch()` and `color()`. Since spec 0260
  part 2 (spec 0259 item 2's leftover, Decision 125) every colour in the page sheets (`shell/*.css`,
  the page folders' sheets that `shell/app.css` brings in, `report.css`,
  `styles.css`) is gated, not counted: every rule names a
  colour from the list, a page's own `--pa-*` name holds a `var(--c-…)`, and
  the pages' own colours are named in the palette at their exact values;
  `ci/look/page-looks.json` no longer counts colours. Since spec 0260 part 2c the
  custom properties are a sheet, `colours.css`, written from colours.ts by
  `node ci/look/check-colours.mjs --write-css` and read by `styles.css` (no script
  writes them, so the first paint has them); the gate fails a stale one.
  **Since spec 0262 (Decision 128):** the gate also reads every page component
  (each `.tsx` under `frontend/src`) and fails a name in the list that no code
  or sheet draws; palette colours a player cannot tell apart (a CIE76
  difference under 3) share one name, held by `look.test.ts`; the pages' main
  button is the game's (`mainTop`, `mainBottom`, `mainEdge`). _AUTO._
- **UI-011 — MUST:** Write the battlefield's words from ONE word list
  (owner 2026-12-10, Phase 12 Standard 3, Decisions 29-34, spec 0172):
  "Choose" for every decision ("Click" only to take a pick back),
  "battlefield" for the zone (never "board", "table" or "in play"), never
  "Seat N", "pick" or "select" for a choice, no tick boxes in playing
  windows, straight apostrophes, "…" never three dots, the middle dot only
  in a WHO · CARD line, "both" for two, a decline button "Don't …", and
  never "Forge"; a card's own rules text is never changed. Every number in
  our own words is a digit ("Draw 2 cards?", "3 triggers at once"; amended
  2026-12-18, spec 0232, Phase 12 Decision 102 S1 A): "a"/"an" and "one"
  for one thing, "once", "twice", "first" to "tenth", "both" and "no cards"
  stay words, and quoted card text stays as printed
  (`docs/game/PLAYER_WORDS.md`); `scripts/traces/check-wording.py
  --source` holds the same number rule for the other pages and the
  server's messages. **Gate:**
  `node ci/look/check-words.mjs` in CI's checks job (self-tested) reads every
  player string under `frontend/src/battlefield`, in the match's words
  (`cancelWords.ts`, `questionWords.ts`, `resultWords.ts` and
  `targetWords.ts` in `frontend/src/match`)
  and the string literals of every worker source file, by rule rather
  than by list (`workerFiles`: the whole worker source but the Lab's
  test-only `Lab*.java`; amended 2026-12-17, spec 0224, after the Phase 12
  second analysis found a "picked" and a stray middle dot in files the old
  list of three never read), and fails a word off the list (tests, dev
  pages, code words, exception and log text, and its own short allow list
  excepted; a number word from "two" up is off the list since spec 0232);
  `targetWords.test.ts`, `triggers.test.ts` and `CombatWordsTest` hold the
  windows' words. Since spec 0238 it reads every shared piece the game draws
  too (the game chat, the Belt mark, the report window, the dates). _AUTO._
- **UI-012 — MUST:** Every pointing window points at its card (owner
  2026-12-11, Phase 12 Standard 4 item 1, Decisions 35 and 43, spec
  0173): the question, choice, number, name, choose-one, dice, sector,
  sprocket, crank, dungeon, yes/no and copies windows and the action
  pop-up are placed by ONE rule (`frontend/src/battlefield/casting/pointing.ts`):
  a hand card (lifted), the casting card, the resolving stack card, a
  trigger's source; no card, the middle of the table with no notch. In
  order: beside the card, above or below it, over cards it isn't asking
  about (your lands, the other player's lands, the rest), then the far
  spot above the action button with a gold ring on the card and a dashed
  gold line. Never over the card, a card or life total you can choose
  now, or the stack with its caption and badges; placed at its measured
  height; the notch on the edge facing the card with ONE tip-to-card gap
  on every side; never off the table. **Gate:** `pointing.test.ts` in
  the frontend unit tests (CI): every family at eight places with no
  wrong cell, a crowded table (steps 3 and 4), the equal gap measured on
  all four sides, and a scan that every window places by `placeWindow`.
  _AUTO._
- **UI-013 — MUST:** Cast and resolve every spell, ability and trigger
  by ONE journey (owner 2026-12-11, Phase 12 Standard 5, Decisions 45-48,
  amended by Decisions 58, 61, 62, 64 and 70; specs 0174, 0179, 0181,
  0181b, 0184, 0189, 0190, 0192, 0202; this rule owner 2026-12-15,
  Decision 80, spec 0209; the target pointer on a table card, Decision 86,
  spec 0212 (its plaque removed for the Next label, Decision 123, spec 0256); the six fades gone, Decision 91, spec
  0216; one card on a cast and a cancel too, the box about the card once it
  is at its place, Decision 114, spec 0249; paying for an ability on its own
  card, Decision 120, spec 0254; no line of words on a stack card,
  Decision 126, spec 0261). **One card**: the big casting card the mana
  pops into is the card that glides, at full strength, onto its exact
  stack spot and later leaves to where it goes (graveyard, battlefield
  with its face, grey ash when countered); no swap, dim, swell, vanish or
  fade-in, nothing blank between, and the rest of the stack moves down
  only after it lifts off. It rises solid, out of the hand or out of the
  graveyard, exile or library tile it was cast from; a spell gone before
  this screen showed it on the stack glides solid to its owner's
  graveyard (or exile) tile, where the board says its card is (gone at
  once when the board puts it on neither); a stack card with nothing
  flying it in slides in solid, and one under its own flying copy
  switches at once. The countdown and its ring start when the card
  lands. **Answering** floats the big card beside the stack, never over
  it; pointing over the stack fades nothing and brings
  nothing forward; the stack keeps one size for both players. **The other
  player's cast**: their back rises beside the stack, turns over in place
  once cast, and that card settles in; the face is not on the page while
  it is a back (HID-005). **A readable pile**: no line of words on a stack
  card (Decision 126; was a strip, "yours → Raging Goblin"): what an item
  aims at is shown by the target pointer and named by the Next label; their items
  wear the `theirs` edge; a long stack rolls, its arrow marks saying how many
  are out of sight (Decision 107 S8, spec 0245), none hidden. *(2026-12-22,
  a documentation check: since spec 0265 (Decisions 132 and 133) no words
  are drawn over a stack card's picture at all, no mode lines and no
  TRIGGER / ABILITY panel, nor as it leaves or while an ability is paid
  for; the Next label names a modal spell's chosen modes, and pointing at
  a stack card opens its popup; Standard 5 items 5, 6 and 9.)* **Targets** wear the target pointer in the item owner's colour
  -- inside a table card, just under its name and clear of its marks;
  above a stack card -- never a beam and never a source thread; never
  before their targets are sent or while their cast is hidden. **The Next
  label** under the act button (Decision 123, spec 0256): "Next", whose
  spell, trigger or ability, and every target by name, never "N more"; it
  never moves the act button or covers a plate; the act button says whose
  move it is. **Abilities** are paid like spells, their card at 1.5
  times, at the stack's next spot also over a stack that is not empty (where
  a spell being cast waits, never on another card), for both players; the
  cost is small circles under that card, a casting spell's cost row with no
  words, each paid circle showing the symbol of the mana that paid it; a
  trigger asking for mana has the same circles under its own stack card, a
  tax at its creature's foot. No
  timing here delays priority, the countdown or the worker's stack rests
  (`StackRests`), which are re-measured with any change; motion uses
  transform and opacity only (Phase 10, Phase 11). A change to any of
  this needs the owner's approval and a spec. **Gate:** frontend unit
  tests `castingScreen.test.tsx`, `oneCardJourney.test.tsx`,
  `readableStack.test.tsx`, `stackNumbers.test.tsx`, `stackLeaves.test.tsx`,
  `waitingRing.test.tsx`, `targetPointer.test.tsx`,
  `whoIsChoosing.test.tsx` (F-0202, "is choosing"),
  `layoutPlaces.test.tsx` (F-0212-B the pointer), `nextLabel.test.tsx`,
  `stackCardNoWords.test.tsx` (F-0261-A, no words on a stack card),
  `solidCards.test.tsx` (F-0216-A the six, solid) and
  `abilityPayment.test.tsx` (F-0254-F..I, paying on its own card); browser specs
  `match-stack-hand-off`, `match-stack-leave`, `match-stack-read`, `match-next-label`,
  `match-cast-landing`, `match-cast-moves`, `match-cast-step-aside` (the
  journey measured frame by frame, steps per frame time, spec 0184c); the Lab's
  `check-stack-rests.py` and `check-hidden-information.py` (no face
  before it is cast); and `node ci/look/check-stack-fades.mjs` in CI's checks
  job (self-tested, spec 0209), which fails an `opacity` transition,
  fading keyframes or a dim on a stack card's or the casting card's own
  selector, and a Web Animation of the casting card below full strength,
  outside the exceptions it names (the see-through over a card you can
  choose; the ash, embers and flash are parts round the card). Its
  `PENDING` list held the six fades it found when it was written
  (2026-12-15); the owner decided them (Decision 91, spec 0216) and it is
  empty: it only shrinks, a new fade fails, and its self-test plants each
  of the six as it was and fails unless it is caught. Since spec 0238 it
  reads a dim by its name (`var(--o-60)`, `O[60]`), in %, in `calc()` and as
  `filter: opacity()`, in the sheets and in all the battlefield's code. _AUTO._
- **UI-014 — MUST:** Show what a card and a player have only from what
  the game sent, in ONE sigil language (owner 2026-12-11, Phase 12
  Standard 6, Decisions 49-52, amended by Decisions 56, 64, 65 and 69;
  specs 0178, 0182, 0185, 0186, 0187, 0188, 0193, 0196, 0197; this rule
  owner 2026-12-15, Decision 80, spec 0209; Decision 85, spec 0211;
  Decision 91, spec 0216; Decision 98 S4 A, spec 0227).
  **What shows**: every combat
  ability and every can't / must state all the time, printed or given;
  haste only on the turn it matters, where the zZz would be; the moment
  abilities share one "more abilities" sigil with a number; every card
  state (goaded, detained, exerted, borrowed, chosen, solved, exhausted,
  ...) a state sigil; attacking and blocking state sigils in the middle
  strip; tapped ONE grey tap mark on the card's top-left corner, however
  it was tapped (no gold TAP sign on a table card), just right of the
  gem when both are there, never over another mark and the name starting
  after it; a hand card the other player has seen ONE "seen" eye on the
  mark tile (bone rim, no ring, never the round pay sign), top-left in
  your hand and bottom-left in theirs, left of the hand's pick gem, its
  bar starting after it; a pile-fan card's foretold, plotted or
  usable-from-there mark the same mark tile (bone rim, the seen eye's
  size, never spec 0087's gold-rimmed square; Decision 98 S4 A). **No words across a card**; picks are gold gems, never a
  sigil. **The sigils** (`frontend/src/battlefield/sigils/sigils.tsx`,
  `SigilTile.tsx`): a cut-corner tile whose rim light is its group (ice
  protection, orange combat, the `lose` violet for can't / must, bone the
  rest and the seen eye; blocking blue, tapped grey), never gold (`COLOUR.gold` means "you
  can choose") and never `theirs`; they grow with the card, never under
  20 px; one left column in the fixed group order with a "…" fold whose
  note names each (Decision 124, spec 0257; counters never fold). **Given abilities** wear a plain "+" and name
  their source only when the game names one ("Given by an effect"
  otherwise); **the size** is the current size only, damage taking the
  toughness down in orange ("7/5"); the breakdown and the mark key live
  in the close-up's fixed sections; **players** have a row on
  their plate for every mark (spec 0250), each explaining itself, with
  their list for all of them.
  **Never guessed**: a source, a state, a duration or an owner the worker
  did not send is not shown; nothing stale after an effect ends; a
  face-down card shows only what the rules make public (708.2, 708.5;
  HID-001); new per-snapshot data only on change and measured (Phase 11).
  A new sigil, group or picture needs the owner's approval and a canvas.
  **Gate:** `sigilFamilies.test.tsx` (F-0178-A rims by group and never gold,
  -C the order, -D never under 20 px, -E the fold, -F no words across a
  card, -G haste), `sigilTiles.test.tsx` (F-0193-B nothing gold or
  theirs), `givenAbilities.test.tsx` (sources never guessed),
  `stateSigils.test.tsx`, `closeUpSections.test.tsx`,
  `chosenNames.test.tsx`, `statusSigils.test.tsx`, `tapMark.test.tsx`
  (F-0211-B the tap mark's box against every other mark at every card
  size, tilted), `solidCards.test.tsx` (F-0216-D the seen eye's box against
  the hand's gem at every card size); worker `CardStatesTest` and
  `PlayerStatesTest`; the Lab's `check-states.py`,
  `check-player-sigils.py` and `check-hidden-information.py` (only public
  states on a face-down card); and `node ci/look/check-sigils.mjs` in CI's
  checks job (self-tested, spec 0209): the rims are the six and each
  sigil's rim is its group's; no sigil file or sigil style rule reads a
  gold or theirs colour (protection's mana rounds excepted, the mana's
  own colour); `SIGIL_MIN_PX` is 20 and `sigilH` floors with it, `.bf-mark`
  grows by `--sigil-h`, and no sigil rule is under 20 px; the card and
  full tiles keep their frame, face and rim light on the cut-corner
  shapes, the card emblem 80%, every sigil an emblem and no ring; no
  state word in capitals, `content:` word or old word tag across a card;
  and no sigil file reads a card's rules text (states come from the
  wire); `checkTapMark`: the middle strip leaves tapped out, the table
  draws the tap mark at `--tap-left` / `--tap-top` and no TAP pay sign;
  `checkSeenMark`: no round seen sign (`PaySign` takes no `seen`), the hand
  draws `<SeenMark`, `.bf-seen` is placed by `--seen-left` / `--seen-edge`
  with no ring, and the `seen` sigil's rim is bone; `checkFanMarks` (spec
  0227): the pile fan (`FanCards.tsx`) reads no gold or theirs colour, draws
  `<FanMark` and no `bf-fan-square`, no `.bf-fan-square` rule is left and
  `.bf-fan-mark` draws no rim of its own; `pileFanMarks.test.tsx` (F-0227-A).
  Since spec 0238: a gold under another name, a sigil shrunk by `scale`, a
  state word in any letters, and rules text read in any file that draws one.
  _AUTO._
- **UI-015 — MUST:** Name every shadow, time and easing curve in the
  battlefield's style sheets from ONE list (owner 2026-12-17, Phase 12
  Decision 95 S8 B, spec 0223): `frontend/src/battlefield/look/look-tokens.css`,
  a `:root` block `battlefield.css` `@import`s once for both battlefield
  sheets (spec 0225) -- `--t-<N>` (N milliseconds;
  `0.15s` and `150ms` one name), `--ease-<name>` (every `cubic-bezier()` and
  `steps()`; the keywords `ease`, `ease-out`, `linear` ... are names
  already), `--shadow-<name>`, `--text-shadow-<name>`, `--drop-<name>` (a
  `drop-shadow()` for a filter list) and `--gs-window-shadow` (spec 0171).
  One value, one name: a value already in the list is used by its name, a
  new one is added to the list, never written in a rule. Close values stay
  separate names until the owner merges them on a canvas (merging changes a
  look). The one exception: a shadow that reads the element's own variables
  (the card's height, a pointer or merge colour) stays in its rule, as a
  root name can't see them. Code that reads a sheet's text reads it through
  `lookTokens.ts` `withLookTokens`. **Gate:** `node ci/look/check-look-tokens.mjs`
  in CI's checks job (self-tested) fails, in `frontend/src/battlefield/*.css`,
  a `box-shadow` or `text-shadow` that is not `none` or one name, a
  `drop-shadow()`, a time other than zero, a curve, a name not in the list;
  and in the list, two names with one value, a time not `--t-<N>: <N>ms` and
  a name no sheet uses; `lookTokens.test.ts` (F-0223-A, -B). **Since spec 0226
  (Decision 98 S2 A, Decision 99):** every spacing (`--space-<N>`,
  `--space-n<N>` negative, a dash for a decimal point), corner radius
  (`--radius-<N>`, `--radius-round`), opacity (`--o-<N>` hundredths), font
  weight (`--weight-<N>`), line height (`--lh-<N>`, `-<N>px`, `-<N>em`) and
  border width (`--border-<N>`) is named by its value in the same list, one
  value one name within a family; lengths that follow the card, em and %
  spacing, `var()` fallbacks, 0 and 1 opacity and SVG presentation
  attributes stay as written. The gate also fails a px spacing, radius or
  border width or a numeric opacity, weight or line height written in a
  rule, a family name whose value is not what it says, and an inline
  `style={{ }}` in a battlefield `.tsx` (tests, `Dev*Page`s and `catalog/`
  aside) that types one; `spacingTokens.test.ts` (F-0226-A). **Since spec 0235
  (Decision 99, "the code-written looks moved onto the shared names"):** the
  battlefield's code names every time, easing curve, shadow, opacity and
  distance it hands the browser (`.animate()` keyframes and options, inline
  styles, the motion tables) from `lookValues.ts`, the list's TypeScript
  mirror (`T[450]`, `EASE.glide`, `SHADOW.badge`, `DROP.breath`, `O[60]`,
  `SPACE.n5`; `curveOf(EASE.glide)` where code samples a curve itself). The
  mirror is WRITTEN from `look-tokens.css` (`node ci/look/check-look-tokens.mjs
  --write-mirror`), never by hand: a new value goes into the list first.
  Colours stay COLOUR's names (UI-010). Left as written: a value worked out
  at run time, a shadow layer whose colour or size is worked out at run time
  (as a sheet's shadow that reads the element's own variables), 0 and 1, the
  keywords, zero-size shadows, a colour's alpha (`tint()`), % and em, filter
  amounts, an SVG drawing's JSX attributes, timers (`setTimeout`,
  `useSettled`), and a limit or estimate whose line says so (`// not paced:
  a limit`). The gate also fails, in the battlefield's `.ts`/`.tsx` (tests,
  `Dev*Page`s, `catalog/` aside), a number in `paced()`; a number for
  `duration`, `delay` or `endDelay`, or a time typed into one or into an
  `offset`; a `..._MS` constant typed as a number; a time, curve or
  `cubicBezier(<numbers>)` in a string or call; an opacity other than 0 or
  1; a shadow, drop shadow or `translate()` that types a px length; a mirror
  that differs from the list; a mirror name the list lacks; and a list name
  neither a sheet nor the code reads; `lookValues.test.ts` (F-0235-A). Since spec 0238: an opacity in %, and the page sheets' rules for the game's
  pieces (their older shadows, border widths, weights and line heights
  counted in `ci/look/page-looks.json`, only shrinking).
  Since spec 0259 (Decision 125, item 2) every corner radius in the page
  sheets (`shell/*.css`, the page folders' sheets that `shell/app.css` brings in, `report.css`,
  `styles.css`) is gated, not counted:
  named `var(--radius-…)` from the list (`pageCornerFaults`). Since spec 0260
  part 2 (spec 0259 item 2's leftover, Decision 125) every spacing in the page sheets is gated the same
  way: named `var(--space-…)` from the list (`pageSpacingFaults`), and a list
  name only a page sheet uses counts as used. _AUTO._
- **UI-016 — MUST:** Draw every game window with ONE shell (owner
  2026-12-17, Phase 12 Decision 99, spec 0231): `WindowShell` in
  `frontend/src/battlefield/windows/GameWindow.tsx`. The shell owns the frame (its
  classes are the `FRAMES` list there: question bubble and tray, away, pause,
  action pop-up, close-up, zone viewer, game over, spectator's game over,
  opening hand, status list, reports column), the kicker and title
  (`WindowHead`, `WindowKicker`), the footer with Peek (`WindowActions`,
  `PeekFoot`), the window's buttons (`WindowButton`, one name per look
  drawn: `main` (gold) and `second` (outlined, the default), a decline
  marked by its `decline` flag and drawn as the second (spec 0267,
  Decision 138) -- where the later hover note and page button look
  attach), Tab held inside (spec 0222), Escape at its place in
  `ESCAPE_ORDER`, a close-up's click-away, and the placement beside its card
  (spec 0173). A new window is a `frame` in `FRAMES` and a `<WindowShell`,
  never a copy of its markup. The game menu (a menu of buttons, no title,
  footer or Peek) is not a window. **Gate:** `node ci/look/check-windows.mjs` in
  CI's checks job (self-tested) fails, in `frontend/src/battlefield` (tests,
  `Dev*Page`s and `catalog/` aside) outside `GameWindow.tsx`, a frame class
  or one of the shell's parts (`gs-win-btn`, `gs-win-peek`, `gs-win-head`,
  `gs-backdrop` ...) written in a string (a selector reading one passes),
  and a call
  of `useHoldsFocus`, `usePeek`, `useMeasuredHeight` or `placeWindow` or a
  `<FarMarks`; and it fails the shell itself if it stops drawing `FRAMES`,
  fading, holding Tab, owning Escape or placing, if Bubble or Tray is not
  drawn by it, or if a frame is drawn by no window; `windowShell.test.tsx`
  (F-0231-A..C), `catalogWindows.test.ts` (every `<WindowShell` window has
  a catalog entry, with no exception since spec 0263). Since spec 0238: the
  browser's `<dialog>`, a window built by hand under its own class, and the
  shared pieces the game draws, with an `ALLOW` list naming each and why
  (empty since spec 0260, which took every role out). A role or `aria-*`
  mark is TEST-014's gate (`check-spoken.mjs`) since spec 0262. _AUTO._
- **UI-017 — MUST:** Explain a game-screen control with the game's OWN
  note, never the browser's tooltip (owner 2026-12-17, Phase 12 Decision
  101 S2 A, spec 0234): `noteAttrs(title, line?)` in
  `frontend/src/battlefield/sigils/ControlNote.tsx` writes `data-hover-note` (and
  `data-hover-note-line`) on the control, and the screen's one
  `ControlNotes` draws the sigils' note window beside it on pointing and on
  the Tab key's focus (not a click's, not a touch). *(2026-12-22, a
  documentation check: since spec 0265 (Decision 133, Standard 2 item 12)
  a note about the card it points at, written by `cardNoteAttrs` on top of
  `noteAttrs`, is drawn by the same `ControlNotes` in the trigger popup's
  look, its pointer aimed at the card.)* A control that is only
  a picture is named by its note (spec 0260: no `aria-label`), and so is a
  card drawn only as its picture: a choice list's card, a whole stack card,
  an opening-hand card, the pile viewer's cards (Decision 127, spec 0260
  part 2c; `nameNotes.test.tsx`, F-0260-N; not the card being cast
  nor the ability being paid for, which the pointer passes through, spec
  0068, spec 0262). A card in a button carries its note on the button
  (`cardNote`), so the Tab key's focus shows it (spec 0262, F-0262-N). A piece shared with the pages (`FitName`, `BeltMark`,
  `Avatar`, `LobbyChat`) takes the note when the game draws it and keeps
  its `title` on the pages. **Gate:** `node ci/look/check-notes.mjs` in CI's
  checks job (self-tested) fails a `title=` on an element (or on
  `WindowButton`), a `title` key in a spread object,
  `setAttribute("title", ...)`, `.title =` and an SVG `<title>` in
  `frontend/src/battlefield` (tests, `Dev*Page`s and `catalog/` aside) and
  the shared pieces the game draws; its `ALLOW` list names each page-side
  exception and why, and a stale entry fails; `hoverNotes.test.tsx`
  (F-0234-A..C: the note's behaviour, no `title` in any catalog drawing,
  one button look on the pages). Since spec 0238: `createElement` with a
  title, a props object kept in a name, sub-folders, every shared piece the
  game draws, and a button that says nothing at all (since spec 0260 an
  `aria-label` does not count: words or a note). **Since spec 0258
  (Decision 125):** a note that only repeats the control's own words is not
  drawn ("Next / To attacks" on the button "Next / To attacks");
  `gameScreenPlaces.test.tsx` (F-0258-A) points at the act button in those
  moments and at one whose note adds something. **Since spec 0262 (Decision
  128):** a component that draws only a picture (`PICTURES`: `CloseMark`,
  `BigCard`, `Avatar` ...) is not words, and a spread names a button only
  when it is a note (`noteAttrs`, `hint`, a `*Note` helper, or a name set
  from one); mana symbols are words (Decision 128 S5 A); and on the pages
  (every other component) a button with no words, no title and no note
  fails, its `ALLOW` entries named. _AUTO._
- **UI-018 — MUST:** Every movement on the game screen obeys the player's
  reduced-motion setting (owner 2026-12-18, Phase 12 Decision 103, spec
  0238): with it on, what would glide, turn, grow, shake or loop is at its
  end at once, and what is held for reading is held as long; with it off,
  nothing differs. Code asks ONE helper, `reducedMotion()`
  (`frontend/src/battlefield/motion/reducedMotion.ts`); a sheet stops a movement
  in `@media (prefers-reduced-motion: reduce)`. A fade that moves nothing, a
  light and a countdown may stay. **Gate:** `node ci/look/check-motion.mjs` in
  CI's checks job (self-tested) fails a moving animation or transition in a
  battlefield sheet that no reduced rule stops, an `.animate()` that moves
  in a function that never asks, and a second reading of the setting; its
  lists name each exception and why, and a stale one fails.
  `frontend/e2e/reduced-motion.spec.ts` holds the developer board and the
  catalog still in a real browser; `castingFaults.test.tsx` (F-0238-A). _AUTO._
- **UI-019 — MUST:** A style name on the game screen means ONE thing (owner
  2026-12-18, Phase 12 Decision 103, spec 0239): two pieces that share a
  class get each other's look (the known cards on top of the library were
  cut off by the chat window's `overflow: hidden`). A second piece gets a
  name of its own. **Gate:** `node ci/look/check-style-names.mjs` in CI's checks
  job (self-tested) fails a class that has rules of its own in two places
  of the battlefield's sheets and that two files put on an element; its
  `ALLOW` list names each exception and why, and a stale one fails. _AUTO._
- **UI-020 — MUST:** The act button is ONE box, always there (owner
  2026-12-20, Phase 12 Decision 122, spec 0255): every kind stands at the
  same place at 216 x 58 with 12 px corners and never grows; it says what
  pressing it does (or whose move it is) in one heading line and one short
  line, with no card names or sentences (the details are its hover note,
  UI-017); and some act button shows in every moment of a game ("Your move"
  while a window holds the choice). **Gate:**
  `frontend/src/battlefield/plate/actButton.test.tsx` (every kind's box and
  every sentence's width) and `frontend/e2e/match-act-button.spec.ts` (a
  real game: one act button in every frame, one box). _AUTO._
- **UI-021 — MUST:** Use two fonts, on every page, in the game and in new
  emails (owner 2026-12-25, Decision 165, spec 0288): Beleren gives
  something its name; Inter is for everything read, counted or typed. Eight
  sizes, Regular and Semibold (Bold for life totals alone), capitals only for
  12 px labels, a sign neither font has drawn (`Sign.tsx`). The table is
  `docs/development/FONTS.md`. **Gate:** `frontend/src/testing/typeScale.test.ts` and
  `frontend/src/battlefield/look/look.test.ts`. _AUTO._
- **UI-022 — MUST:** Capitalize the main words of what names a thing or does
  something (titles, buttons, menus, settings, labels), and only the first
  word of what is read (notes, statuses, messages, emails) (owner
  2026-12-25, Decision 166, spec 0290). Players', decks' and cards' names
  and a card's printed words stay as written. A game window's title and
  buttons go through `Titled`. The table is `docs/development/CAPITALS.md`.
  **Gate:** `node ci/look/check-capitals.mjs` in CI's checks job, and
  `frontend/src/testing/mainWords.test.ts`. _AUTO._

---

## TEST — Verification

- **TEST-001 — MUST NOT:** Claim something works based on a test that
  never exercises it. Check what the scripted driver answers for each
  decision kind, not merely that the run finished. _REVIEW._
- **TEST-002 — SHOULD:** Prefer real end-to-end verification — real
  processes, real sockets, real UI events — over mocks. _REVIEW._
- **TEST-003 — MUST:** Drive the real event path. Calling a handler
  directly is not a click; the old project's headless tests passed while
  real clicks were being swallowed by an overlay. A test that claims a
  click works may not hand the board its clickable state (`choosable`,
  `act`) as props; it renders the real game screen from a real board, or
  it is not evidence for the click. *(amended 2026-11-15, owner: spec
  0087's fan click was dead on main while its test passed `choosable`
  by hand.)* _REVIEW._
- **TEST-004 — MUST:** Prove a regression test fails against the
  un-fixed code before trusting it. Scope *(amended 2026-11-15, owner)*:
  one bite test per acceptance test or new rule — not one per line —
  and always one for every hidden-information guard (HID-004). About a
  dozen page and half a dozen worker mutations per spec is the norm, not
  forty to sixty. _REVIEW._
- **TEST-005 — MUST:** Automate UI verification. **This supersedes the old
  project's rule that UI checking was manual-only** — that rule existed
  because nothing here could drive a native Tk window. A browser can be
  driven and screenshotted, and Playwright is in the stack. Layout
  properties, interaction, and hidden-information asymmetry are all
  machine-checkable. _REVIEW._
- **TEST-006 — MUST:** Still get the owner's eyes on anything that changes
  what the board looks like. Automation covers correctness, not whether it
  looks right. This comes AFTER TEST-011, never instead of it: the owner
  is judging whether the thing is good, not discovering whether it runs.
  _MANUAL._
- **TEST-007 — MUST:** Prove a viewport test actually changed the
  geometry. A layout test once looped over three window sizes while
  silently rendering the same one; it passed, and a human screenshot
  caught it. _REVIEW._
- **TEST-008 — MUST:** Test across card **counts**, not just viewports —
  0, 1, 8, 9, 23, 60 permanents in a zone. The old battlefield fixture
  filled every zone to exactly its capacity and broke on the ninth land.
  Gate: `frontend/src/battlefield/board/layout.test.ts` (Vitest, in CI) lays
  out 0, 1, 8, 9, 23, 31 and 60 per kind at each of its viewports,
  from both seats. _AUTO._
- **TEST-009 — MUST NOT:** Assert that a snapshot arrived when the claim
  is that the game continued. The relay replays the last snapshot on
  resume whether or not the match is alive. _REVIEW._
- **TEST-010 — MUST:** Prove that production **calls** the rule, not only
  that the rule works. A unit test shows a function does what it says and
  says nothing about whether anything invokes it. This has now shipped
  three times: `purgeExpiredSessions()` and `LoginThrottle.evictExpired()`
  at the Phase 3 gate, `RoomDeckWatch` and `RoomRecovery` at the Phase 5
  gate — every one written, tested, green, and wired to nothing. An
  unused class compiles perfectly. Grep for the call site, or drive the
  real system and watch the effect. _REVIEW._
- **FORGE-RULE — MUST:** Let the rules enforce, and let the player
  decide. Owner's framing, 2026-10-18: "we don't want to take decisions
  away from the player, we want the rules to enforce them."

  Where Forge says what is LEGAL, use its answer and never compute a
  rival one — candidates, payability, which abilities can pay a cost.
  Where the rules leave a genuine choice, ask: which land to tap, which
  target, which of a card's abilities. The engine narrows; the person
  picks.

  Forge itself draws this line and is worth copying rather than
  second-guessing. Its human mana input asks for permanents one at a
  time; automatic payment is a BUTTON, implemented by temporarily
  swapping in the AI controller. Its "express mana" rule decides when a
  choice inside one card is immaterial — and stops guessing when the
  amounts differ, the ability is not undoable or renewable, it has a
  sub-ability, the spell tracks mana spent, or the card declares
  `ManaNeededToAvoidNegativeEffect`. Those tests are the rules
  speaking. Reimplementing them is §6.50's second rules engine; the
  first thing it would get wrong is the mana base somebody built a deck
  around. _REVIEW._
- **TEST-011 — MUST:** Verify it myself, by code AND by eye, before
  handing it over. The owner reviews the work; the owner is not the
  detector.

  Written after Phase 6's decision slice shipped four separate faults
  that were each found by the owner playing a game and describing what
  happened: a prompt left on screen for a question that no longer
  existed, a ghost match from before a restart, a room that could not be
  closed, and a game that stopped on an unimplemented interaction with
  the evidence discarded. Every one was findable here. Unit tests were
  green for all four.

  Concretely, before saying something works:

  1. **A test that fails without the fix** (TEST-004). Green on its own
     proves the test runs, not that it bites.
  2. **Drive the real thing.** Not the test suite — the application:
     `scripts/engine/play-a-game.py` for anything Forge decides,
     `frontend/e2e/match.spec.ts` against the local stack for anything a
     player sees. Both run in about a minute and neither needs a second
     person.
  3. **Look at it.** A screenshot that nobody reads is not evidence. For
     a UI change, read the image and say what is in it.
  4. **Say how the claim could have been wrong.** "Tests pass" is not a
     finding; "I removed the guard and three tests failed" is.

  And when something genuinely cannot be verified here — a real
  opponent's judgement, a device not available — say so explicitly in
  the handover rather than letting "done" imply it was checked.
  _REVIEW._
- **TEST-012 — MUST:** Every feature spec that changes something a
  player clicks or answers gets one real-game browser test (`match-*`
  on the local stack) where the player really does it — clicks the new
  thing, sees the effect. Lab replays and clips prove the look, not the
  interaction. *(added 2026-11-15, owner: the expensive per-spec checks
  caught almost none of the owner-found faults; real clicks in real
  games would have.)* _REVIEW._
- **TEST-013 — MUST:** Run checks in proportion, and treat a random
  failure as a defect. *(added 2026-11-15, owner.)*
  1. **Per spec, locally:** the new Lab script three times, the hidden
     checks over its own traces, the Lab and browser specs whose code was
     touched, TEST-012's game, tsc/eslint/prettier/vitest, and the
     worker or server gates if touched. Re-run tsc/eslint/vitest after
     every amendment edit, before pushing. **Before every push, run
     `node ci/run/preflight.mjs`** (`docs/build-and-test/PREFLIGHT.md`), the quick
     check: the whole gate (worker and server tests, the frontend checks,
     and every script check of CI's checks job, the wording and
     doc-reference checks included), then the browser spec files the change
     itself edits on one local test stack, and a skip CI would not make
     fails it. *(amended 2026-12-05, owner, by prompt: spec 0152; cut to
     the quick check 2026-12-24, owner, by prompt: spec 0280, Decision 156.)*
  2. **One path to main:** every change reaches main through
     `node ci/run/test-first.mjs`: the commit waits its turn in the line for
     main (one change tests at a time, whichever chat sent it; `--status`
     shows the line, `--leave` gives up a place), is rebased on origin/main
     if main moved, runs the whole of CI's `ci.yml` on a test branch
     `test/<sha>`, and main is fast-forwarded to that same commit only when
     every part passed. Never push to main around the line: it throws away
     the run in progress. Main's own run then only promotes the image that
     passed (`ci.yml` "What changed": `ci/run/tested.py`), so nothing runs
     twice. Documentation alone (ci/run/changes.py's rule) needs no run, and
     lands as soon as nobody is testing. GitHub and this PC
     start every test stack the same way (`ci/run/test-stack.sh`,
     `docker-compose.ci.yml`). The speed test (match-speed) runs on no
     push: `.github/workflows/speed-daily.yml` plays it on 5 machines once
     a day and judges the median of each number against the same limits
     (`ci/speed/speed-median.mjs`, `frontend/e2e/speed-budgets.ts`); a red day is
     a defect to fix (item 4), never a block on a push or a release. CI's
     run of a commit is the current RUN for the full Lab and browser suite
     (EVID-004). `node ci/run/preflight.mjs --full [--all]` replays it locally
     only on a day GitHub cannot run. *(amended 2026-12-05, owner, by
     prompt: spec 0152; replaced 2026-12-24, owner, by prompt: spec 0280,
     Decision 156; it folds in spec 0269's Lab-first run.)*
  3. **Clips** (Phase 10): one normal-speed clip per new moment from the
     seat that sees the change; the other seat only where what it may
     see differs; quarter speed and stills only for the part being
     inspected.
  4. **Flakes:** a test that fails at random is a defect. Record it in
     ROADMAP's flake list with its failing line, and fix it or quarantine
     it with a reason — never just rerun it and move on. *(amended
     2026-11-28, owner, by prompt: "Sweep + one logged retry".)* CI gives
     a browser test ONE retry; locally it gets none, and unit tests get
     none. A Lab game that never reached its moment proves nothing, so CI
     plays that scenario once more on a fresh shuffle and lists it in the
     job summary; a crash or a wrong answer is never replayed *(amended
     2026-12-19, owner, by prompt: Phase 12 Decision 111)*. Every pass on the retry is a flake, never a pass: CI
     lists it in the job summary and as a warning at its failing line,
     with the first attempt's error, and uploads that attempt's trace and
     screenshot. The coordinator records it in ROADMAP's flake list with
     its failing line from the job summary, then fixes or quarantines it.
     A failure seen once gets a dated row the same day; seen a second time
     within 2 weeks, it is fixed before other test work. A passed test that
     used half or more of its time (or of its longest step's) is a close
     call: CI lists it in the job summary and keeps the rows 30 days
     (`ci/tests/close-calls.mjs`, report only). *(amended 2026-12-24, owner, by
     prompt: spec 0280, Decision 156.)* A test that fails both attempts
     fails the job. **Gate:**
     `ci/tests/flaky-report.mjs` after every browser run in CI, and its
     `--self-test` in CI's checks; `retries` in
     `frontend/playwright.config.ts` is 1 only when `CI` is set.
  5. **No scripted game left to luck:** a test game that needs a card or a
     seat first gets it from a deal, never from the shuffle or the opening
     roll. Every browser `startAMatch` names its cards (`deal`) or says in a
     `// luck:` comment just above it why any shuffle will do; every Lab
     scenario deals its games or says why in a `# luck:` comment; the Lab's
     seat 1 plays first unless a game says otherwise (`lab.py` `Game.first`);
     and no Lab scenario replays its own games (`tries=`). *(added
     2026-12-23, owner, by prompt: spec 0271, Decision 148; gate:
     `node ci/tests/check-luck.mjs` and its `--self-test` in CI's checks job.)*

  **Gate (items 1-2, specs 0152 and 0280):** in CI's checks job,
  `node ci/run/preflight.mjs --self-test` (its gate runs every script step of
  that job and everything the local gate ran; the quick plan runs only the
  change's own spec files on one stack; `--all` deals every game spec but
  match-speed), `node ci/run/test-first.mjs --self-test` and
  `python3 -I ci/run/tested.py --self-test` (the test branch's verdict: every
  part present and passed), `node ci/tests/browser-shard.mjs --check` (match-speed
  on no push machine, and the daily workflow runs it),
  `node ci/speed/speed-median.mjs --self-test`, `node ci/tests/close-calls.mjs
  --self-test`, `python3 -I scripts/records/check-test-switch.py` (GitHub's and
  this PC's stacks set the same switches), `node ci/tests/touch.mjs --self-test` (the touch
  map selects every board spec for a battlefield change, `bench-scenes`
  included, none for documentation, every game spec for an unmapped file),
  `node ci/tests/ci-decks.mjs --self-test` and
  `node ci/tests/check-browser-skips.mjs --self-test`; and on every machine of CI's
  browser-tests job, `ci/tests/check-browser-skips.mjs` over its own report, so the list of
  skips CI makes stays true.
  _REVIEW._
- **TEST-014 — MUST:** Test what the player sees. A test reads what is on
  the screen (words, numbers, pictures, marks, hover notes), never a hidden
  word or sentence, and finds a control by its visible words, its picture or
  its hover note. Add no screen reader words, marks or announcements, and
  remove all that exist (`aria-*`, `role`, picture descriptions -- a picture
  takes `alt=""` --, visually hidden text). Keyboard play stays: Tab order,
  focus rings, arrow keys, Enter and Space. *(added 2026-12-18, owner, by
  prompt: Phase 12 Decision 109, spec 0247; since 2026-12-21 none at all,
  Decision 125, spec 0260)* **Gate:** `node ci/look/check-spoken.mjs` in CI's
  checks job (self-tested) fails any such piece in `frontend/src` (tests
  aside); since spec 0262 a role however it reaches an element (in a
  constant, a choice, an object spread onto it, or `createElement`), and
  an SVG's `focusable`; `alt={""}` passes as `alt=""` does. _AUTO (no pieces); REVIEW (what a test reads)._
- **TEST-015 — MUST:** Follow the testing standard,
  `docs/build-and-test/TESTING.md`: rules T1-T11, each with its check. Where
  today's tests break a rule, `ci/tests/testing-offenders.json` lists them and
  may only shrink: a new offender is refused, and a cleaned file lowers
  its list (`node ci/tests/check-testing.mjs --shrink`). The deadline rules (a
  close call for a week, a flake seen twice and still open, a run over its
  time budget) turn the daily run red and never block a push. *(added
  2026-12-25, owner, by prompt: spec 0280 stage 2, Decision 156, Canvas
  74 section 11 option A.)* **Gate:** `node ci/tests/check-testing.mjs
  --self-test && node ci/tests/check-testing.mjs` in CI's checks job (and so in
  the preflight gate); `node ci/tests/check-testing.mjs --overdue` in
  `.github/workflows/speed-daily.yml`. _AUTO._

---

## ENV — Environment and build

- **ENV-001 — MUST:** Set toolchain environment variables explicitly in
  the same shell invocation that uses them. A fresh tool call does not
  inherit a variable set earlier in the session. Gate: `ci/run/preflight.mjs`
  stops (exit 2) when `JAVA_HOME_25_X64` or `GRADLE_OPTS` is not set in
  its own shell. _AUTO._
- **ENV-002 — MUST NOT:** Hardcode one machine's absolute paths, or
  assume Windows path separators, in anything that ships. _REVIEW._
- **ENV-003 — MUST:** Pin dependency versions. No floating `latest` in
  production dependencies or base images. _REVIEW._
  **One exception** *(owner 2026-12-02, by prompt: "Update them in our
  build")*: the runtime image's stage runs `apk upgrade`, so it takes
  Alpine's newest security builds at build time instead of only what the
  pinned digest held. The base digest still fixes the Alpine release
  (3.24) and the JRE; `libwebp-tools` stays pinned. Why: a current digest
  is not current packages — the Temurin JRE image was rebuilt 2026-11-20,
  before Alpine's late-November fixes (OpenSSL 3.5.10 with high-rated
  CVEs, expat, zlib, BusyBox), found by the second platform audit of
  2026-12-02. Gate: `ci/run/check-os-fixes.sh` on every candidate image (CI
  "Server tests (1/2)", the step before the Lab timings; their own job
  until spec 0152 Amendment 2) fails if anything in it is still
  `apk list --upgradable`. _AUTO._
- **ENV-004 — MUST NOT:** Write code containing backslash escapes through
  a shell heredoc; heredocs eat them. Use the file-writing tools.
  _REVIEW._
- **ENV-005 — MUST:** Keep `docs/operations/SOFTWARE_INDEX.md` saying
  what the code says. Every version set in the code (a pin, a plugin, a
  package, an image's tag and digest, an Action, the Forge pin) matches
  the index, and a commit that changes a version updates the index in
  the same commit. *(Owner 2026-12-02, by prompt: "Yes, add the check";
  three platform audits that day each found software the last had
  missed, and the index is the one list of all of it.)* Gate:
  `scripts/records/check-software-index.py` (and its `--self-test`), in CI's
  "Static analysis and unit tests". _AUTO._

---

## GIT — Repository

- **GIT-001 — MUST NOT:** Commit card artwork. The Mechanics Lab corpus is
  defined by its TXT and CSV, which are versioned; the 275 images
  (about 303 MB, 289 MiB) are Wizards artwork delivered at runtime and git keeps every
  byte forever. Gate: `.gitignore` ignores every `real_cards/` folder at
  any depth, and `*.zip`. _AUTO._
- **GIT-002 — MUST:** Commit or push only when the owner asks. _USER._
- **GIT-003 — MUST:** Write commit messages that explain *why*, including
  what was tried and rejected. The old project's history is usable as a
  bug archive because of this. _REVIEW._
- **GIT-004 — MUST NOT:** Report a result more favourably than the
  evidence supports. If tests fail, say so with the output; if a step was
  skipped, say so. _REVIEW._

---

## Escalation

Stop and ask the project owner before:

```text
editing upstream Forge
implementing Magic rules outside Forge
adding a second source of game legality
coupling the browser directly to Forge
dropping or adding a supported format
changing the Scryfall / Forge responsibility boundary
discarding a proven safety mechanism from the old project
changing an approved feature spec, or anything in docs/history/
abandoning process-per-match isolation without evidence
locking geometry that has not been observed rendering
any major architecture decision not covered by an approved feature spec
```

- **ESC-001 — MUST:** Every question for the owner is asked as a prompt —
  the question tool, with the choices, a recommendation and a game
  example in plain English — never only in the text of a reply, where it
  can be missed. That covers decisions, approvals, "which do you
  prefer" and anything waiting on the owner. A reply that ends on a
  question in prose is unfinished. (Owner, 2026-10-22: "Anytime you
  have a question you have to ask it as a prompt … We don't want to miss
  questions.")

---

## The one-line version

```text
Forge decides the game.
The server decides who may act.
The browser decides nothing.
Evidence decides what we claim.
```
