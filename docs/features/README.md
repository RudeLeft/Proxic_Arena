# Feature specs

Since 1.0.0 (2026-10-22) new work is one feature at a time, each with a
short spec here. **An owner-approved spec is the authority for its
feature, as a locked phase is**: work starts only on an approved spec or
a locked phase (AGENTS PHASE-001; maintenance that changes nothing a
player or the owner sees needs no spec, AGENTS "Current work"), and
changing an approved spec is an explicit, dated, owner-approved
amendment (PHASE-002). A big feature simply has a longer spec.

Name: `NNNN-short-name.md`, numbered in order; the next free number stands in `docs/decisions/DECISIONS.md`.
List every spec in `ROADMAP.md` "Ahead", with its status. When it ships, what still applies goes into the guide for
its subject, its row leaves `ROADMAP.md`, its file leaves this folder once a Git tag holds it
(AGENTS "Current work"), and the release's `CHANGELOG.md` entry says what came.

Write the status as `**Approved by the owner YYYY-MM-DD (by prompt)**` followed by the canvas or option chosen.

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
