# 0209 — AGENTS rules for casting and the stack, the sigils, and rules fidelity

**Status:** **Approved by the owner 2026-12-15** (by prompt, "Add all three"; Phase 12 Decision 80).
**Built (on main), not released.** *(2026-12-17, a documentation check: released in 1.103.0.)*
**Follows:** the Gate 9 draft `local/notes/phase-12/gate-9/agents-rules-draft.md`; Phase 12
Standards 5 and 6 (`docs/phase-12/PHASE_12_APPROVED_STANDARDS.md`, Decisions 45-52, 56-65, 69, 70)
and the master prompt's §1A Rule 2 (rules fidelity).

## Why

Standards 1-4 each have an AGENTS rule with a gate (UI-009 to UI-012). Standards 5 (casting a card
and the stack) and 6 (card information: the sigils) were held only by their spec tests, and the
rules-fidelity work of Gate 9 (`docs/phase-12/register/RULES_FIDELITY.md`,
`RULES_DISCREPANCIES.md`) by nothing at all: a new spec could skip its row, cite a rule number that
does not exist, or record a discrepancy without its evidence or status, and no check would say so.
The owner approved the three drafted rules with their gates.

## What changes

Nothing a player sees. AGENTS.md gains three rules and CI three gates:

- **UI-013 (Standard 5):** one card, one journey from the hand to the stack and off it; no fades;
  the readable pile; the target pointer; the plaque's words. Gate: the spec tests it names, plus
  **`ci/check-stack-fades.mjs`** (new).
- **UI-014 (Standard 6):** sigils only from what the game sent, in one tile language. Gate: the spec
  tests it names, plus **`ci/check-sigils.mjs`** (new).
- **ARCH-007 (rules fidelity):** the Comprehensive Rules are the yardstick; each spec names the CR
  rules it touches; any difference is recorded and brought to the owner. Gate:
  **`scripts/check-rules-fidelity.py`** (new), with a committed index of CR rule numbers.

The rule texts are the draft's, with the gates' "new" parts written as built.

## The gates

**`ci/check-sigils.mjs`** reads `frontend/src/battlefield` (tests and dev pages excepted). It fails:
a rim outside the six (`SigilRim`: ice, orange, violet, bone, block, tapped); a rim coloured other
than its own (`RIM_COLOUR`, the `.bf-rim-*` rules); a sigil whose rim is not its group's (group 2
ice, 3 violet, 4 orange or bone, 5 and 6 bone, the middle strip orange, block or tapped); a gold or
theirs colour in a sigil file (`sigils.tsx`, `SigilTile.tsx`, `SigilParts.tsx`, `sigilEmblems.tsx`,
`PlayerSigils.tsx`) or a sigil style rule; `SIGIL_MIN_PX` under 20 or `sigilH` not flooring with it;
`.bf-mark` not grown by `--sigil-h`, a `--sigil-h` set from anything but `sigilH`, a sigil rule
under 20 px; a tile without its frame, face and rim light on the cut-corner `oct()` shapes, a card
emblem other than 80%, a sigil with no emblem, a ring round an emblem's middle; a card sigil drawn
without `SigilTile`; a state word in capitals as text, a `content:` state word, or the old
`bf-state` / `bf-zone` word tags; a sigil file reading rules text (`oracle`, `rulesText`, `.text`).
Protection's mana rounds (`sigils.tsx` `MANA`, white mana's pale gold) are the mana's own colour,
not a rim, and pass. The player sigils keep their round look (spec 0193 kept them; Standard 6 item
3), so the tile check covers card sigils only; their rims and 20 px floor are checked.

**`ci/check-stack-fades.mjs`** reads the two style sheets and `CastingCard.tsx`. It fails a rule whose
subject is a stack card (`.bf-stack-slot`, `.bf-stack-card`, `.bf-stack-top`, `.bf-stack-whole`) or
the casting card (`.gs-cast` and its face, back, sway and turn) that transitions `opacity`, runs
keyframes that change `opacity`, or sets an `opacity` under 1; a Web Animation of the casting card
itself (`el.animate`) at an opacity other than 1 or `FLIGHT_END_OPACITY`; and `FLIGHT_END_OPACITY`
other than 1. Allowed by name: the see-through over a card you can choose (`.gs-cast.gs-cast-see`
and the `.gs-cast` opacity transition; specs 0068, 0174, 0179). The ash, embers, cost line and
turning flash are parts round the card and are not selected. Its `PENDING` list holds the six fades
found when it was written (below), printed as warnings: the self-test fails when one no longer
exists, so the list only shrinks, and any new fade fails. Board.tsx's own Web Animations of the
stack are not scanned; `fixes0174screen`, `fixes0179screen` and the match-stack specs hold them.
It is its own script rather than part of `check-layers.mjs`: layers and fades are different rules.

**`scripts/check-rules-fidelity.py`** checks: every `docs/features/NNNN*-*.md` from 0169 has a row in
RULES_FIDELITY.md's "Every spec" table naming a CR rule number or "presentation only" (or "see the
careful rows" with a careful row that names one); a spec with no row is told the row to add; every
dotted rule number cited anywhere in the two registers, and a bare section inside a rules cell,
exists in the dated rules (each end of a range); both registers name the index's rules version;
every RD entry has the format's eight fields, RUN / SOURCE / THINK evidence, a status from the list
(open, owner asked, accepted with its Decision, fixed with its spec, Forge patch proposed), and RD
numbers are unique and in order.

**The rules index.** The Comprehensive Rules are on the owner's PC (`local/notes/phase-12/rules/`,
git-ignored), not in CI. The gate therefore reads
`docs/phase-12/register/CR_RULE_NUMBERS.txt`: the rule NUMBERS of the 2026-11-06 rules (1,330
lines, no rules text), generated by `check-rules-fidelity.py --build-index <MagicCompRules-*.txt>`.
When the rules are updated, the index is regenerated and both registers' "Rules version" lines
change in the same commit. The gate checks that a cited number exists, not that it is the right
rule; that stays review (ARCH-007).

## What the gates found on the tree (2026-12-15)

- **Rules fidelity (fixed here, form only):** RD-002 and RD-003 had no "Coverage records" line (added
  from what each entry already names); RD-002's status "recorded, no action proposed" was off the
  list (now "open: recorded, no action proposed", which is what it is: not yet put to the owner);
  spec 0198's row said "None" (now "Presentation only (a dev page, not a game)", the register's own
  meaning of the words). Every cited rule number exists.
- **Sigils:** none.
- **Stack fades (reported, not changed; `PENDING`):**
  1. `battlefield.css` `.bf-stack-slot` runs `bf-stack-in`, which fades a stack card in from
     opacity 0 when it appears without a casting flight;
  2. `battlefield.css` `.bf-stack-slot` transitions `opacity` (160 ms);
  3. `game.css` `.gs-cast` runs `gs-cast-in`, a 0.3 s fade-in from opacity 0 as your casting card
     appears;
  4. `CastingCard.tsx`, the rise from the hand starts at opacity 0.6;
  5. and 6. `CastingCard.tsx` (the casting card and its flight), a spell already resolved before
     this viewer saw it on the stack fades to 0 where it stands ("gone where it stands").

  Whether these break Standard 5 ("no swap, dim, swell, vanish or fade-in"; item 1 keeps the big
  casting card's floating) is the owner's call; each is one line to change once decided.
  *(2026-12-21, a documentation check: the owner decided (Phase 12 Decision 91) and spec 0216,
  released in 1.106.0, removed all six; `check-stack-fades.mjs`'s `PENDING` is empty.)*

*(2026-12-21, a documentation check, later changes to what the gates read: `PlayerSigils.tsx` was
removed by spec 0250 (the player plate) and `check-sigils.mjs`'s `SIGIL_FILES` now names
`plateMarks.tsx` in its place; the plaque UI-013 named was taken away by spec 0256 (Decision 123),
whose Next label under the act button UI-013 now names.)*

## Checks

| ID | Check | Where |
|---|---|---|
| F-0209-A | `check-sigils` self-test: the real sigil files pass; each planted fault (a gold rim, a rim off its group, gold or theirs in a sigil file or rule, rules text read, a 16 px floor, a sigil 18 px or not grown, no rim light, a round face, a 60% emblem, a missing emblem, a ring, TAPPED / TARGET as words, a word tag, a sigil without its tile, a fixed `--sigil-h`) fails; the repository is clean | `node ci/check-sigils.mjs --self-test` (CI checks job) |
| F-0209-B | `check-stack-fades` self-test: fading keyframes found; a stack card fading in, an opacity transition, `all`, a dim on pointing, another casting-card dim, the floating card fading, a fade-in rise, a vanish and a faded flight each fail; a slide, the see-through, the parts round the card, comments and the embers pass; the repository has no fault outside `PENDING` and every `PENDING` entry still exists | `node ci/check-stack-fades.mjs --self-test` (CI checks job) |
| F-0209-C | `check-rules-fidelity` self-test: the index is built from a rules text (704.5aa included); ranges and versions read right; a spec with no row (told the row to add), a rule or section that does not exist, a prose citation that does not exist, a rules cell with no rule, a careful row with no rule, a spec twice, an RD missing a field, off-list status, accepted without a Decision, evidence of no kind, a reused or out-of-order RD number, an RD citing a missing rule, a register on another rules version each fail; the repository is clean | `python -I -X utf8 scripts/check-rules-fidelity.py --self-test` (CI checks job) |

## Scope

In: the three AGENTS rules, the three gates in CI's checks job (so `ci/preflight.mjs` runs them
too), the rules index, the register form fixes above, this spec's row in RULES_FIDELITY.md.
Out: any change to what the game screen draws (the six fades wait for the owner); Standard 4 items
2-9 (still no AGENTS rule, as the draft noted); the player sigils' look.

## Rules (ARCH-007)

Presentation only: rules and checks for the code and the registers; no game change.
