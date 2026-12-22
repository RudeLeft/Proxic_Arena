# Feature specs

Since 1.0.0 (2026-10-22) new work is one feature at a time, each with a
short spec here. **An owner-approved spec is the authority for its
feature, as a locked phase is**: work starts only on an approved spec or
a locked phase (AGENTS PHASE-001; maintenance that changes nothing a
player or the owner sees needs no spec, AGENTS "Current work"), and
changing an approved spec is an explicit, dated, owner-approved
amendment (PHASE-002). A big feature simply has a longer spec.

Name: `NNNN-short-name.md`, numbered in order (`0001-sacrifice-and-surveil.md`).
List every spec in `ROADMAP.md`, with its status; the release a spec
shipped in is recorded there ("Done in 1.88.0") and in the spec itself (its Status line, a **Released:** line under it, or for specs 0079-0080 and 0082-0091 the "As built" note under its Amendments), not in AGENTS "Current work". A spec's long tables can sit beside it in a subfolder
(`wording/` holds the wording tables of specs 0113-0115 and 0244).

*(2026-12-07, a documentation check:)* specs since about 0100 write the
status as `**Approved by the owner YYYY-MM-DD (by prompt)**` followed
by the canvas or option chosen, often call the tests section "Checks",
and record what was built in an `## As built (YYYY-MM-DD) -- what was
built, not a change to the spec` section before any amendment; the
template below now has that section.

## Template

```markdown
# NNNN — <Feature name>

**Status:** Draft | Approved YYYY-MM-DD | Built in <version> | Dropped
**Owner decisions:** none yet

## What the player sees
A game example: "Your opponent casts Diabolic Edict; you are asked which
creature to sacrifice, and only your creatures are offered."

## Scope
In: …
Out (and why): …

## Rules and boundaries
Which AGENTS rules this touches (hidden information, Forge as upstream,
no rules workarounds, …), and how the design keeps them.

## Acceptance tests
| ID | Test | Evidence it needs (unit / real game / browser / owner) |
|---|---|---|
| F-NNNN-A | … | … |

## Decisions for the owner
Each in plain words, with a game example and a recommendation.

## As built (YYYY-MM-DD) -- what was built, not a change to the spec
What was built, the exact words chosen, the evidence, and anything left.

## Amendments
Dated, owner-approved changes after approval.
```
