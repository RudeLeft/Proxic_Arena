# 0202 — The stack plaque says who is choosing

**Status:** **Approved by the owner 2026-12-14 (by prompt)**, Canvas 24 "A: \"is choosing\""
(Phase 12 Decision 70). **Built (on main), not released.** *(2026-12-17, a documentation check: released in 1.101.0.)*
*(2026-12-21, a documentation check: spec 0256 (Phase 12 Decision 123, released in 1.116.0) took
the stack's plaque away; the Next label under the act button says what resolves next, and the act
button says whose move it is -- "Your move" on the asked player's screen, "<name>'s move" on the
other -- still from the server's asking message, never the priority seat. `stackRead.ts`'s
`whoIsChoosing` and `choosingSaid` and `Board.tsx`'s `data-stack-move` line are gone;
`fixes0202screen.test.tsx` now checks the act button. The body below is the spec as it was built.)*
**Follows:** Phase 12 Gate 9, batch 3's defect G9-B3-D01
(`local/notes/phase-12/gate-9/defects-batch3.md`), researched in
`local/notes/phase-12/gate-9/fix-research-screen.md` item 1; spec 0181 (the plaque, Decision 47
E4 a) and spec 0181b (the resting words).

## Why

While a spell or ability resolves and asks its question (scry, surveil, search, discard,
proliferate, an energy number...), the plaque under the stack said "<name> may respond" -- and
each screen named a different player. Nobody may respond then: the spell is resolving and one
player is answering it. The words came from the board's priority seat, which the engine leaves on
whoever passed last for the whole resolution; the side panel, which reads the server's "who is
being asked" message, already said the right thing ("RudeLeft's move -- Making a choice for their
Opt").

## What the player sees

RudeLeft casts Opt and both players pass. As it resolves, RudeLeft's Scry 1 window opens. Under
the Opt, RudeLeft's plaque reads **"Next: your Opt / You are choosing"**; Pat's reads
**"Next: RudeLeft's Opt / RudeLeft is choosing"** (Canvas 24 A). A spectator reads the name. Once
the scry is answered the plaque goes on as before.

When no one is answering a resolving spell's question, the plaque is unchanged: "Your turn to
respond" (with the countdown), "<name> may respond", or "Resolving. Nobody can respond." while the
top card rests (spec 0181b).

## Scope

In: the plaque's second line while the top of the stack is resolving with a question out, on both
seats and for a spectator.
Out: the first line ("Next: ..."), the plaque's look (same frame, font, size, colours: Decision 47
E4 a), the side panel's waiting line, a question asked while a spell is being cast (choosing its
targets: not a resolving entry's question, so the plaque is as before).

## Rules and boundaries

- **Who is choosing comes from the server, never guessed** (UI-001, PROTO-006): the server's
  `MATCH_ASKING` (`seat`, `doing` -- null only for a priority question, `AskingWords.kt`
  `doingWord` -- and `subject`, "stack:N" only for a question asked while that entry resolves,
  `subjectWord`), and on the asked player's own screen the question itself (its `resolving`
  entry, not a priority question). No prompt text is read. The board's `prioritySeat` is no longer
  read for this line while someone is choosing.
- **Words** (UI-011, Decision 29): "choosing", the word list's word for every decision, the same
  as the side panel's waiting line (Decision 39). `ci/check-words.mjs` passes.
- **Hidden information** (HID-001): nothing new travels; the `subject` is a stack entry everyone
  sees, and the name is the asked player's.
- No server, worker or Forge change.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0202-A | The asked player's screen reads "You are choosing" (no "may respond", no countdown ring), with priority left on either seat | `frontend/src/battlefield/fixes0202screen.test.tsx` (the real game screen, its socket replaced) |
| F-0202-B | The other player's screen reads "Alice is choosing", with priority left on either seat | the same |
| F-0202-C | A priority question is unchanged: "Your turn to respond" on the asked screen, "Alice may respond" on the other; nobody choosing for a casting question, a priority question or nobody asked; a spectator reads the name | the same |
| F-0202-D | In a real game by real clicks (stack C), EF-SCRY's Preordain: both seats' plaques while the scry window is open | `frontend/e2e/match-groups.spec.ts` (batch 3, `PROXIC_GROUP_ONLY=EF-SCRY`), shots below |

## As built (2026-12-14) -- what was built, not a change to the spec

- **Frontend.** `stackRead.ts` `whoIsChoosing` (who answers the resolving entry's question, from
  `MATCH_ASKING` and the viewer's own question) and `choosingSaid` ("You are choosing" /
  "<name> is choosing"); `StackMove.choosing`, read first by `moveSaid` after the resting words.
  `GameScreen.tsx` passes it in the `stackMove` prop; `Board.tsx` marks the line
  `data-stack-move="choosing"` and draws no countdown ring or "mine" style on it.
- **Bite (TEST-004).** With `choosing` forced to null in `GameScreen.tsx`, F-0202-A and B failed
  four times ("Expected: You are choosing / Received: Bob may respond", "Expected: Alice is
  choosing / Received: Alice may respond", and the other pass order with no line at all) -- the
  defect as seen at Gate 9; with the `subject` test loosened to any subject, F-0202-C failed
  (a casting question counted). Restored, all seven pass.
- **Real clicks (stack C, 8082, rebuilt from this branch; the served bundle checked for the new
  words).** `match-groups.spec.ts` batch 3, `PROXIC_GROUP_ONLY=EF-SCRY`, deck
  `local/group-decks/b3a/groups-3-pictures.zip`: passed. Shots read
  (`local/notes/phase-12/shots/gate-9-groups/EF-SCRY--p0202-question--seat{1,2}.png`): seat 1, with
  Preordain's Scry 2 window open, reads "Next: your Preordain / You are choosing"; seat 2 at the
  same moment reads "Next: RudeLeft's Preordain / RudeLeft is choosing", agreeing with its side
  panel ("RudeLeft's move -- Making a choice for their Preordain"). Same frame and size as before;
  neither says "may respond". After the scry the plaque is gone with the stack. The plain priority
  case was not shot live; F-0202-C holds it.
- **Evidence.** `batch-3.json`: the ten groups whose `defectRef` was G9-B3-D01 (EF-DISCARD-CHOOSE,
  EF-DISCARD-UNLESS, EF-SCRY, EF-SURVEIL, EF-REORDER, EF-SEARCH, EF-PLAY, EF-COUNTERS-PUT,
  EF-PROLIFERATE, EF-TEXT) have it cleared with a note, their other evidence unchanged; EF-SCRY
  gains the two shots above, the other nine were not re-shot (the same code path). No batch-2
  group carried G9-B3-D01 as its `defectRef` (CH-NUMBER and CH-BID mention it only in a shot
  line), so batch-2.json is unchanged.
