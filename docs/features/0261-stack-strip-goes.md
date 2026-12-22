# 0261 — The stack card's line of words goes

**Status:** **Approved by the owner 2026-12-22 (Decision 126, by prompt on Canvas 58).** Built (branch p0260c), released in 1.118.0 (2026-12-22).

The drawing is the target: `local/notes/phase-12/canvases/canvas-58-stack-target-names/` (index.html,
section-1.png, section-2.png, ANSWERS.md).

## What changes

1. **The strip under a stack card's name goes** (`stackRead.ts` `stripSaid`, its drawing in `Board.tsx` and its looks):
   "yours → Raging Goblin", "Pat's → you", "yours → 3 targets" are no longer drawn, for one target or many. The stack
   card shows its picture under its name bar.
2. **Nothing replaces it.** The target pointer and outline show what the front stack item aims at, and a lower item's
   while it is pointed at (Decision 62, unchanged); the Next label names the front item's targets (Decision 123,
   unchanged). No line from a stack item to its targets; no numbered pointers.
3. **Unchanged:** "2 Grizzly Bears" in the Next label for two targets with one name (Canvas 58 S2 A).

PHASE_12_APPROVED_STANDARDS.md Standard 6 item 5 ("a strip says what the item aims at") is updated, marked Decision 126.

## Proof

A board test, on what a player sees: a spell on the stack aiming at one target and one aiming at three draws no words
under its name bar, while its targets wear the pointer and the Next label names them; it fails on the code before this
spec. The e2e checks that read the strip read the pointer or the Next label instead.

## As-built note (branch p0260c)

1. **The strip is gone:** `stripSaid` (stackRead.ts), its drawing and `SaidParts` (Board.tsx), its looks
   (`.bf-stack-aim`, `.bf-stack-aim-words`, battlefield.css), the catalog's "stack-strip" entry and its compliance-matrix
   row. The tests that held the strip went with it (F-0181-B, the strip checks of F-0189-D, nextLabel's strip test);
   `ci/check-stack-fades.mjs`' self-test samples now use another stack class.
2. **Nothing replaces it:** the pointer, outline and Next label are untouched.
3. **The standard:** the item is **Standard 5 item 5** in PHASE_12_APPROVED_STANDARDS.md (this spec called it Standard 6);
   it now says no line of words is drawn on a stack card, marked Decision 126.

*Proof:* `fixes0261.test.tsx` (F-0261-A) draws a Board with Fireball aimed at three creatures over Shock aimed at one: the
stack slots carry their names and no "→" or target names, the three wear the pointer, the Next label names them, and
pointing at Shock moves the pointer to its one target. On the code before this spec it fails (the slot read
"Fireball… → 3 targets"). The e2e checks `match-stack-read` and `match-next-label` now check that no stack card carries a
line of words and that the pointer is on the targets.
