# Phase 12 — approved standards

Only what the owner has approved, by prompt, with the decision that approved it. Proposals live in
`standards/`; nothing here is a proposal.

## Standard 1 — Battlefield layers and input (Gate 4; Decisions 18-22, 2026-12-09)

Source proposal: `standards/GATE_4_LAYERS_PROPOSAL.md` (Canvas 4 v1). Built as spec 0170.

1. **One list, same tree (direction A).** Every layer number on the game screen is a name from one
   list: a module (`layers.ts`) that also writes CSS custom properties (`--layer-...`) on the game
   screen. The screen's tree stays as it is: no new stacking context on any card, no bands. A CI
   check fails the build on any game-screen `z-index` or `zIndex` that is not a name from the list.
2. **The list** (bottom to top, from the proposal's section 1): table, rail, cards, table light,
   raised cards, arrows, stack, flights and effects, pile fans, hand, player marks, rail pop-outs,
   casting, notices, prompts, replay, report windows, decision windows, game-state windows (result,
   pause, away), gear, chat, close-ups, loading, dev-only. Marks on a card are part of the card.
3. **The six moves:** the aiming beam joins the settled arrows (one drawing); the plate pop-outs
   (status list, watching list, this-turn list, known cards, dungeon map) render through a portal
   above cards, arrows and the stack, and spec 0086's rail-lift rule goes; the pause and result
   windows join the away window's place; the turn sweep and the "nothing to do" note rise to the
   notices; the Report dialog mounts at the close-ups; dead numbers are removed.
4. **The arrow place (place 2, Decision 21):** one arrow drawing, never changing level between
   aiming and settled; over the table's cards, the stack, pile fans and hand; under windows,
   prompts, pop-outs and the casting card. A card never hides an arrow. Routing round the stack
   (spec 0066) stays. **A window wins over an arrow (Decision 19)**; Peek shows the arrow through it.
5. **The chat stays on top (Decision 20):** docked or floating, above every game window including
   decision windows; only close-ups and loading above it. It is a communication tool outside the
   game; players move or close it.
6. **Input:** arrows, table light, flights and effects, player marks, notices and the replay never
   take the pointer; windows, cards and pop-outs take it on their own shapes; a required decision
   is never covered below the close-ups except by a game-state window; a window faded by Peek takes
   no clicks; a stack card under its own flight takes none until it lands; the reading card's click
   goes to its own card.
7. **One key, one owner (Decision 22):** Escape closes only the top-most thing: close-up, game
   menu, plate pop-out, action pop-up, cancel a target or payment, unselect attackers. Space: typing
   in chat, then "resolve now", then Peek.
8. **Protections:** `layout()` and every card transform untouched (Phase 10); Phase 11 touched
   measures compared with the 1.91.1 baseline; targeted jump check on the Lab scenarios that open a
   status list, aim a spell, fight and venture; the AC-01..08 scenarios on the real screen from both
   seats before "done".
9. **Earlier decisions amended by this standard** (Decision 7): spec 0066 "the stack is over the
   lines" (now under; routing kept); BATTLEFIELD_RENDERING §5.5 "below the hand" (now above); spec
   0086's rail lift (mechanism replaced by the portal, intent kept). Kept: specs 0069/0070 looks,
   0063 timing, 0128 away window, 0110 casting card, Phase 9 W-00 rule 5, Amendment 12, Canvas 3 B4.
