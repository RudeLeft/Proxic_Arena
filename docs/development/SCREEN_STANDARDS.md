# Screen standards (approved in Phase 12)

Only what the owner has approved, by prompt, with the decision that approved it. Proposals live in
`standards/`; nothing here is a proposal.

Brought up to date with Decisions 56-65 on 2026-12-12 (Gate 9), with Decisions 66-95 on
2026-12-17 (spec 0224, the second analysis Decision 95 S8 asks for), and with Decisions 98 and 99
on 2026-12-18 (spec 0226): where a later decision changed
an item, the item says what holds now and names the decision; "was ..." keeps what it replaced.
Each later item is the decision's own words, shortened only; the decision in
`PHASE_12_DECISIONS.md` is the authority.
*(2026-12-21, a documentation check: later specs wrote in Decisions 101-119 and 124 as they were built; Decisions 120-123
(the arrow, the tap sign, paying under the card, "This turn", the act button, the Next label, Chat & Log, tapping lands) were
missing and are added below, each marked with its decision.)*
*(2026-12-22, a documentation check: specs 0258 and 0261 wrote in Decisions 125 and 126; Decision 127 (a picture-only card's
name note) and the end of the controls' `aria-label` (Decision 125) are added to Standard 2 item 12.)*
*(2026-12-22, a later documentation check: game-screen parts of Decisions 122, 124 and 125 that were still missing are
added, each marked with its decision: the hover notes' 12 px corners and the act button's kept lines and held buttons
(Standard 2 items 12 and 22), the other-abilities note (Standard 6 item 2), the pile fan's "Open pile" card (Standard 6 item 8), the notices' "Waiting"
line (Standard 3 item 9), a choice that can't be picked (Standard 4 item 9), and paid circles for spells (Standard 5
item 9). Decision 125's page items (spec 0259: the badge wall, the pages' corners, the deck check)
and spec 0260's tests and code, and Decision 124's Lobby Voice Chat strip, are not battlefield standards and stay in
`PHASE_12_DECISIONS.md` only.)*
*(2026-12-22, spec 0262: Decision 128 (Canvas 60, deep dive 6) written into Standard 2 items 12, 13 and 23, Standard 5
item 5 and Standard 6 items 6 and 7.)*
*(2026-12-22, spec 0263: Decision 129 Q4 A gives the pages their own short section, Standard 7, which lists the page
decisions already made; the page items the note above left in `PHASE_12_DECISIONS.md` are now there too.)*
*(2026-12-22, Phase 12 closed (Decision 129 Q1): this file moved from `docs/phase-12/` to `docs/standards/` and stays
live; AGENTS cites its standards. The bare names in it -- `PHASE_12_DECISIONS.md`, `standards/` (the proposals) and
`inventory/` -- are in `docs/history/phases/phase-12/`; `register/` is `docs/register/`. A decision after 129 that
changes a standard is in `docs/decisions/DECISIONS.md`, and the item names it.)*
*(2026-12-22, spec 0265: Decisions 132 and 133 (Canvases 63 and 64; no words over card pictures, the trigger popup)
written into Standard 2 item 12, Standard 5 items 5, 6 and 9, Standard 6 item 5 and Standard 7 item 4.)*
*(2026-12-25, Decisions 165 and 166: fonts and sizes are in `FONTS.md`, capital letters in `CAPITALS.md`. A button or
window title quoted below in small letters is drawn in main words: "Keep This Hand?".)*

## Standard 1 — Battlefield layers and input (Gate 4; Decisions 18-22, 2026-12-09)

Source proposal: `standards/GATE_4_LAYERS_PROPOSAL.md` (Canvas 4 v1). Built as spec 0170.

1. **One list, same tree (direction A).** Every layer number on the game screen is a name from one
   list: a module (`layers.ts`) that also writes CSS custom properties (`--layer-...`) on the game
   screen. The screen's tree stays as it is: no new stacking context on any card, no bands. A CI
   check fails the build on any game-screen `z-index` or `zIndex` that is not a name from the list.
2. **The list** (bottom to top, as `layers.ts` has it): table, rail, cards, table light,
   raised cards, stack, pile fans, hand, arrows, flights and effects, player marks, rail pop-outs,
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
   game; players move or close it. **Its button (Decision 123 S3 A, Canvases 54 and 55, spec 0256):** the side tab becomes
   "Chat & Log", a button beside List choices in the small buttons' look, the unread count in gold; the chat still opens on top.
6. **Input:** arrows, table light, flights and effects, player marks, notices and the replay never
   take the pointer; windows, cards and pop-outs take it on their own shapes; a required decision
   is never covered below the close-ups except by a game-state window; a window faded by Peek takes
   no clicks; a stack card under its own flight takes none until it lands; the reading card's click
   goes to its own card.
7. **One key, one owner (Decision 22):** Escape closes only the top-most thing: close-up, game
   menu, plate pop-out, action pop-up, cancel a target or payment, unselect attackers. Space: typing
   in chat, then "resolve now", then Peek. Enter: the Concede or Abandon question, then the game's
   window (Decision 105 S2 A, Canvas 44, spec 0242: they ask in the normal game window beside the
   gear; Escape, Enter and the gold "Keep playing" all keep playing).
8. **Behind-the-scenes fixes (Decision 95 S9 A, Canvas 40 section 9):** "the seven
   behind-the-scenes problems are fixed in one small spec" (built as spec 0222: Tab stays inside an
   open window; a pointed-at attacker that leaves combat lets go; marks end in their own time; the
   old question bar is gone; floating mana opens the status list; the window helpers written once;
   `/dev/board` loads the game's style sheet).
   **Redraws (Decision 98 S1 A, Canvas 41, spec 0225):** "the four small speed fixes (parts drawn
   for every card only when they show something, and no redraws that change nothing)", bringing
   redraws per board change back to about the 1.92.0 level with nothing visible changing.
   **The sweep (Decision 99, spec 0226):** dead code, doc drift after 1.108.0 and one `cardOf` (the
   card lookup every window and the game screen share), with nothing visible changing.
9. **Protections:** `layout()` and every card transform untouched (Phase 10); Phase 11 touched
   measures compared with the 1.91.1 baseline; targeted jump check on the Lab scenarios that open a
   status list, aim a spell, fight and venture; the AC-01..08 scenarios on the real screen from both
   seats before "done".
10. **Earlier decisions amended by this standard** (Decision 7): spec 0066 "the stack is over the
    lines" (now under; routing kept); BATTLEFIELD_RENDERING §5.5 "below the hand" (now above); spec
    0086's rail lift (mechanism replaced by the portal, intent kept). Kept: specs 0069/0070 looks,
    0063 timing, 0128 away window, 0110 casting card, Phase 9 W-00 rule 5, Amendment 12, Canvas 3 B4.

### More rules of this standard

- The floating game chat never covers your hand or the column with the act button: the chat
  moves, never the table. In its own browser window it is still drawn by the game page, so it
  closes when that page is refreshed or left (owner's choice).
- The loading screen never holds the table up. It shows only when loading takes longer than 0.4
  s, the table is drawn under its ending at once, and it ends on a timer, not on animation
  frames, because a tab in the background draws no frames.
- A list opened to look at closes by its cross or by a click outside it, and that click does
  nothing else: it never also plays or picks the card under it. (owner's choice)
- The rail (`.gs-rail`) is scaled with a transform, so it is its own stacking context: a layer
  number set inside it only orders things inside the rail and can never lift a piece over the
  cards. That is why everything that opens from a plate goes through the portal (`PopOut.tsx`).
- An open question window never blocks the table: cards, hand and plates stay clickable, because
  many questions are answered there. Only the Tab key is held inside the window; do not make the
  table inert.

## Standard 2 — The look of the game screen (Gate 3; Decisions 24-26, 2026-12-10)

Source: `inventory/look.md` (the look inventory), Canvas 6 v1 and Canvas 7 v1. Built.

1. **One window family, today's green (Decision 24).** Every game window uses today's question
   window: green surface `#121a17`, 1 px `#3a4a42` edge, 12 px corners, the thin gold inner line,
   the same shadow. The close-up, the game menu and the fallback question move from slate to it.
2. **One WHO line.** The same size, weight and gold in questions and reports (the report's blue
   goes). Titles in the card face and one size in every window, the close-up included.
3. **One button set.** One main button (today's window gold), one second button (outlined gold;
   CLOSE is one of these), one "unavailable" look. Today's five golds and four greys go.
4. **One colour, one meaning (Decision 26):**

   | Colour | Means | On |
   |---|---|---|
   | Gold | You can click or choose it | Choosable and playable cards, the act button, a window's main answer, your aim and your TARGET gem (the gold gem with a tick; was the TARGET tag), "Your turn" and the step now |
   | Orange | Attack and damage | The attack sword, attacker glow, the attacking sigil (an orange sword; was the ATTACKING tag, gold before that), the attacked life circle, damage numbers; the act button while choosing attackers (Decision 91 Q3 A: "the attack button is attack orange"; was red) and any side button with a sword (Decision 119) |
   | Blue | Block | The block tether (Decision 56) and a block line where a blocker is not in line, the blocking sigil (a blue shield; was the BLOCKING tag), the blocker's glow (paying from the hand stops borrowing it); the act button while choosing blockers (Decision 91 Q3 A: "the choose-blockers button block blue"; was red) and any side button with a shield (Decision 119) |
   | Dark red (Decision 25; dark red since Decision 64, was magenta) | The other player's | Their aim, the target pointer on what their stack item aims at (Decision 62; was the TARGET mark and their stack beams), their stack card's edge, the ring while they choose (Decision 57), their source lit on the table (Decision 61) (was periwinkle, then magenta); their words in a lighter red that reads on a dark window |
   | Dark violet (Decision 64, was crimson) | Something you lose | Picked to discard or sacrifice, the Discard act button, an empty library, the can't / must sigil rims (never like attack or theirs); a nearly empty library (3 or fewer) in a light violet edge and number, then the full violet when empty (Decision 91 Q2 A; "no gold", which was its warning before) |
   | Green | Gains and growth | Life gained, +1/+1, power and toughness up, a player back |
   | Ice | Protection | Shield, ward, prevented damage, phased out |
   | White ring + dark halo | Keyboard focus only | Whatever the Tab key reaches: cards, the act button, window buttons, options, menu rows, chat. Replaces seven looks; never colour alone |

   **The Tab order (Decision 125, spec 0258 item 1, as built):** Tab and Shift+Tab move through the table's cards in
   the order they stand on screen, row by row from the top, left to right in a row (`tabOrder.ts`), then on to what
   follows the table; never in the order the cards came into play.

   Hover, count bubbles and other non-meanings move off gold; count bubbles become one light
   bubble with dark figures. No red on the combat act buttons (Decision 91 Q3 A: "dark red is 'the
   other player's'", Decision 64).
5. **One named colour list.** Every game-screen colour is a name from one list; a CI check (like
   `ci/look/check-layers.mjs`) fails the build on a loose colour on the game screen.
6. **Fixed in every direction (Canvas 6 "common"):** one number bubble (today ten), close drawn one
   way (today five), corners from a short list (today 39), the never-shipped "Inter" font removed (Decision 165, spec 0288: Inter is now the reading font; `FONTS.md`),
   the type-size check extended to `battlefield.css` and `font:` shorthands.
7. **Kept:** the medallion faces, PEEK and "or hold Space", the bubble pointer, the act pill and
   its coin, the picture sizes (UI-008), the card-type frame colours, counters' colour plus
   symbol, match speed and reduced motion. (The word tags were kept here; no word is written across a
   card since D8a, Standard 6 item 8.)
8. **Not in this standard:** the icon family and ability icons (Gate 7, card information); where
   windows point (Gate 6).
9. **The game screen grows as one (Decision 86 F-D, Canvas 35 A, spec 0212):** "windows, plaques,
   words and the corner buttons grow with the screen by screen height / 1080, as the board and side
   rail already do; 3840x2160 at 100% looks like 1920x1080 twice as big." (AGENTS UI-006.)
10. **The look tidied, nothing visible changing (Decision 95 S8 B, Canvas 40 section 8, spec
    0223):** "tidy the look behind the scenes with nothing visible changing (the three mana looks
    and the painted tiles stay)". Built as one named list of every shadow, time and easing curve in
    the battlefield's style sheets (`look-tokens.css`, AGENTS UI-015); close values stay separate
    names until the owner merges them on a canvas. **Spacing and the rest of the look list
    (Decision 98 S2 A, Canvas 41, and Decision 99, spec 0226; closes L-15):** "every spacing value in
    the battlefield sheets gets one shared name, with nothing visible changing and a gate", and
    "names for corner radii, opacity, font weights, line heights and border widths (with the spacing
    names)": each named by its value in the same list (`--space-8`, `--radius-round`, `--o-60`,
    `--weight-700`, `--lh-1-15`, `--border-1`), proved pixel-identical before and after; lengths
    that follow the card stay proportions (AGENTS UI-015). **The looks written in the code
    (Decision 99, spec 0235):** "the code-written looks moved onto the shared names (proved by
    recording every animation's keyframes and options before and after)": every time, curve,
    shadow, opacity and distance the battlefield's code hands the browser is a name from the same
    list, read through its TypeScript mirror `lookValues.ts` (written from `look-tokens.css`, never
    by hand); proved pixel-identical, and every animation's timing and keyframes equal, before and
    after (AGENTS UI-015).
11. **One window shell (Decision 99, spec 0231):** "every game window is built from one shell ...
    nothing visible changes". Built as `WindowShell` (`GameWindow.tsx`): the frame (one of
    `FRAMES`), kicker and title, Peek, Tab held inside, Escape, a close-up's click-away and the
    placement beside its card are drawn once; the question bubble and tray and the eleven windows
    once built by hand are drawn by it, and every window button is `WindowButton` (where Decision
    101's hover note and Decision 102's one button look attach). Proved pixel-identical before and
    after; the game menu stays a menu (AGENTS UI-016, `ci/look/check-windows.mjs`).
12. **One note (Decision 101 S2 A, Canvas 42 section 2, spec 0234):** "the game's own note on all 28
    controls that show the browser's grey tooltip today, and one for the companion card on the
    plate". Built as `ControlNote.tsx`: a control carries its title and line (`noteAttrs`), and the
    screen's one `ControlNotes` draws the sigils' note window beside it on pointing and on the Tab
    key's focus (not a click's, not a touch), at `LEVEL.note` (the close-ups' family, over windows
    and the chat). No `title` on the game screen (AGENTS UI-017, `ci/look/check-notes.mjs`). Controls kept
    their `aria-label` until spec 0260 took every screen-reader name out (Decision 125, AGENTS
    TEST-014): a control that is only a picture is named by its note. **A card drawn only as its
    picture names itself (Decision 127, Canvas 59 A, spec 0260 part 2c):** a card in a choice list, a
    whole card on the stack, an opening-hand card and the pile viewer's cards carry this note with the
    card's name, shown while pointed at; none where the name is written beside the picture. As built,
    the card being cast has none: the pointer passes through it (spec 0068), so a note could never
    show. **Every hover note has the windows' 12 px corners** (Decision 122, spec 0255), so they stay
    one. **Since Decision 128 S6 A (spec 0262):** the card's note is on the button that holds it, so
    the Tab key's focus shows it too; the ability being paid for has none (the pointer passes through
    it, as the card being cast); the four × buttons say "Close", and the game's report coin uses the
    note, not the browser's box; a choice drawn only in mana symbols needs no note, the symbols are its
    words (Decision 128 S5 A). **A note about the card it points at (Decision 133, Canvas 64, spec 0265):** a
    note about the card it points at (choice lists, the opening hand, the pile viewer, the library top, the stack) is
    drawn in the trigger popup's look, the side column's box with a heading, the name in its owner's colour and a
    pointer 8 px clear of the card; other notes keep the sigils' note. Built in the one drawer (`ControlNotes`,
    `cardNoteAttrs`, `CardNote`, `cardNotePlace`): beside the card toward the table, drawn at the side column's
    scale, never over the card, the side column or the Next label. AGENTS UI-017 is unchanged.
13. **One button set (Decision 102 S2 A, Canvas 42 section 1 A, Canvas 43 section 2, spec 0234):**
    "the game's button look (its gold, 8 px corners, the white focus ring with its dark halo, the
    outlined second button, its letter spacing) on every page and in the game chat, whose five old
    slate buttons join the game's set. The pages keep their own two button sizes (40 px and 32
    px)." The page family (`pa-btn` in `shell/base.css`) reads the game's own names
    (`look-tokens.css`, `colours.ts`), one source for game and pages; the game chat's buttons are
    the game's `gs-win-btn`. Re-measured on 17 page views and 84 buttons: nothing wraps, clips,
    overlaps or changes height. **The last old ones (Decision 105 S5 B, Canvas 44, spec 0242):**
    the pile tabs take it "with the open tab softly tinted", never solid gold; List choices, Stop,
    Switch sides and the card pop-up's Look closer and Close are the outlined button. **The six left
    out (Decision 128 S1 A, Canvas 60, spec 0262):** "the card and dice filter chips take the pile
    tabs' soft tint when on, never solid gold; the gear, the number dial's − and +, and the chat's
    head buttons take the outlined second-button look, still round where they were round; 'Jump to
    latest' is a small outlined button; the opening-hand button moves onto the main button's rule."
    One soft tint means "this one is on" (`gs-btn-on`).
    **Two looks, two names (2026-12-23, Decision 138 Q6, spec 0267 item 15):** a window button is `main` (gold) or
    `second` (outlined, the default); the decline button (Escape's) is the second look with its `decline` flag, not
    a third look. The pages' hover rule no longer reaches the game's window buttons and tiles: the gold button stays
    gold when pointed at (Decision 138 Q1, spec 0267 item 2).
14. **The plate's lines (Decision 105 S1 A, Canvas 44, spec 0242; the plate since Decisions 115 and
    117, spec 0250):** a name, and under it this turn's counts (a "This turn" button since Decision 120,
    spec 0254 item 8: one click opens the turn's list, which stays until the button, a click elsewhere or Esc); "Dropped" or "Away 12 min" takes
    their place while the game is paused; a long name shrinks and is never cut. The plate shows a
    plain picture and no hand count; pointing at the picture says who it is, their place in the Hall
    of Champions and the Belt. Nothing on it overlaps, with Bigger text too (`plate-lines.spec.ts`).
15. **Faint small words (Decision 105 S4 A, Canvas 44, spec 0242):** "the smallest lift that passes
    4.5 to 1": the colour `quiet` in `colours.ts`, for passed and skipped steps, zero counts, the
    waiting button's second line and the chat's step lines (`look.test.ts`).
16. **Coolness (Decision 105 S6 A, Canvas 44, spec 0242; Decision 115, spec 0250):** Rainbow Dash's coolness
    is a Coolness row on the plate, its number "60%", for both players (Decision 115; was "as '60% cool' in the
    player's status row", Decision 105 S6 A); its note says what it means. It is the
    player's, so it stays when she leaves.
17. **The pages (Decision 107 S1 to S7, Canvas 45, spec 0244):**
    - **Asking first (S1 A):** Sign out everywhere, Make admin, Disable account,
      Remove email settings, and Close room when somebody else is in it (Remove a computer went with linked computers, spec 0291). "'No' comes first and says
      what you keep; 'yes' comes last and says what it does, red when risky, gold when not." One
      piece, `Ask.tsx`. The game's Concede window keeps its Canvas 44 look.
    - **Emails (S2 A):** "all nine emails in the one look, dark words on the gold button, a darker
      bottom line" (`EmailFrame`, `EmailLookTest`).
    - **Every page matches (S3):** the error page and the sign-in titles have today's look; a tab is
      named page first ("Deck Depot - Proxic Arena", `tabTitle.ts`). There is no Server check page:
      Admin's Server and Checks has the checks. Admin is no option for a player: its address lands
      in the Lobby, with no notice.
    - **The chosen one (S6 A):** "a softly gold button, with one keyboard ring, one drop-down arrow,
      brighter faint words and one title lettering": `.pa-choice`, on every page.
    - **A waiting email change (S5 A)** has one line until it is confirmed or runs out. **The room's
      orange line (S7 A)** keeps the box's margin.
    - **In place, one close, one arrow (2026-12-23, Decision 138 Q6, spec 0267 item 7):** Remove a player and
      "You need a room" are asked in place with `Ask.tsx`, and Admin's Invite someone shows in place under its
      title; no page has a floating box. Every page closes with the game's `CloseMark` and draws one drop-down
      arrow (`DropArrow`).
18. **The damage that kills (Decision 106 S8 D, Canvas 44 v2, spec 0243):** while Zilortha is out, a
    creature of yours whose power and toughness differ "shows its true size and the damage it takes:
    '7/3 7 to kill', then '4 to kill' after 3 damage": gold, orange once damaged. The card's details
    say "Dies at 7 damage (its power)".
19. **A long stack (Decision 107 S8, Canvas 45, spec 0245):** "no '+N' button. The mouse wheel rolls
    the name strips; the front card, the next to happen, stays." A drag and a click on an arrow mark
    ("8 more") roll too; the mark is gold while one out of sight there can be chosen; it rolls back
    by itself when the stack changes, never under a pressed pointer; strips glide. The card being cast stands
    left of the marks, clear of them (Decision 110).
    - **Graveyard targets with the spell (Decision 125, Canvas 57 S13 C, spec 0258 item 6, as built):** while the front
      spell or ability aims at cards in a graveyard, it steps down to its 1.5 size at the top of the space its big card
      takes, and those cards stand beside it at table-card size, each saying whose graveyard ("Your graveyard", "Bob's
      graveyard") on the line above it: two under it, the third left of it; four or more overlap down its left, each name
      bar showing (`stackPlaces.ts` `withSpellBoxes`). Nothing new is covered and no row moves. While a card under the column
      may be chosen, they stand in the strip by the plate as before (spec 0256), and so do exile targets.
20. **Even windows (Decision 116, Canvas 48, spec 0251):** every game window has the same space on its
    left and its right. Its cards, piles, dice, colors and short answers stand in the middle, each
    wrapped row too; words start at the left and wrap, and never widen the window, which is as wide
    as its cards (with a least width). Peek is at the bottom left, the buttons at the bottom right
    (`WindowActions`, one footer for trays and bubbles). What scrolls keeps its scrollbar's width on
    both sides. No search box over card pictures: All, Spells and Lands, and scrolling; a long list
    of words has the box, ready to type in. A new window's catalog entry is measured with no change
    to the test (`e2e/window-margins.spec.ts`).
21. **The game's answers are the standard note (Decision 116, Canvas 48, spec 0251):** a refusal
    beside the act button, "This card can't do anything right now" and a wrong click's reason are
    drawn by one `MessageNote` (`ControlNote.tsx`) in item 12's note: a title, and the reason below
    it when there is one. A problem line inside a window or menu is the orange `orange-78`.
22. **The act button (Decisions 121 and 122, Canvases 52 and 53, specs 0254 item 9 and 0255; AGENTS UI-020):** one place,
    one size (216 x 58), one shape, always there. It says what pressing it does, or whose move it is, and one short fact; no
    card names, no sentences: the details are in its hover note. While a window holds the choice it reads "Your move" with what
    the window asks under it (replacing Decision 41 D7's "or nothing"). Its coin is dark, its ring in the button's own colour
    (gold; attack orange, block blue, discard violet, cancel and waiting grey), holding the owner's pictures, each inside its
    circle. **Kept (Decision 122):** "Attack with everything" and "Let it all resolve" above the button, never moving it.
    With List choices open, the combat and Cancel buttons are held (greyed); Next and Pass stay live. **No note that only
    repeats the button** (Decision 125 S14 A, spec 0258): "To attacks", "Your turn next" and the like have none; notes that
    say more stay.
23. **One small-icon scale (Decision 128 S2 A, Canvas 60, spec 0262; AGENTS UI-008):** "small icons
    outside UI-008 follow one scale, 16, 20, 24, 28 and 40 px; each moves to the nearest step, and a
    check keeps new ones on it." Faces and deck icons keep UI-008's five sizes; mana symbols are words
    and follow the text.

### More rules of this standard

- Every dropped connection has one and the same pause look, whichever player drops and whatever
  the game was doing: a dimmed table, "Game paused" with a clock on the act button, the plate's
  sign, and a window shown once per drop. It names the player and never uses a pronoun (owner's
  choice).
- The pause look appears 1.5 s after the drop, so a quick refresh shows nothing, but at once
  when the player tries a move. A click during "is back" only ends the look and never acts.
  Spectators get the act button's words and the plate's sign only, with no dim and no window
  (owner's choice).
- The away window stands in front of the waiting player's own windows, so before turn 1 they can
  end the game without first answering their opening-hand question. "Keep waiting" puts it away
  again (owner's choice).
- The top right of the table holds only connection and site notices. What the game itself has to
  tell a player is a report window, never a notice there (owner's choice).

## Standard 3 — Messages and words on the battlefield (Gate 5; Decisions 23, 29-33, 2026-12-10)

Source: `standards/GATE_5_WORDS_PROPOSAL.md` (research), Canvas 9 v1, v2 and v3. Built, first as
spec 0172. Number words became digits since: Decision 102, spec 0232.

1. **Say what the card says, and no more (Decision 23).** Card-printed headers are titles as
   printed; a sentence or two only where the choices are confusing. **Trigger text (Decision 74,
   Canvas 30 A, spec 0207):** "A trigger's text on the stack and in its windows is the card's own
   words"; the engine's bracketed note after it ("[Number Attackers: ...]") is never shown, and the
   word check fails such a note. No keyword lines of our own and no "what set it off" line.
2. **The word list (Decision 29).** The writing rules, terminology and before/after pairs in the
   proposal's section 3 (3a, 3b, 3c) are binding for all new battlefield text; a CI word check
   flags the old words. **Since Decision 95 S5 A (Canvas 40, spec 0221):** "every word leftover in
   the canvas table is reworded, and 'the line above' joins the word check." (Spec 0224: the word
   check reads every worker file by rule, AGENTS UI-011.)
3. **Reports (Decision 30).** Every report kind waits for CLOSE, in one column at the top left of
   the battlefield: WHO · CARD once, one sentence, small pictures; newest open, older folded, at
   most three, the oldest then to the play log with a link; CLOSE closes the column, PEEK; pointing
   at a picture shows the card big; clicking lights where it is now; the medallion replays.
   **Since Decision 63 (Canvas 19 B, spec 0191):** no × on any report (was "× one, CLOSE all"); the
   column is 440 px wide at 1920 x 1080 (was 340), scaling as before; every report sentence, open
   or folded, in the 16 px reading text in the windows' text font (was 14 px bold card font); no
   small card picture on a folded line; the cards centred in the window, wrapping in centred lines.
   **Since Decision 125 (spec 0258 item 23, owner's version):** the column holds the last 10 (was
   three); the older ones are named in its footer, "Earlier: Ponder and Opt, in the play log" (was
   "N earlier · in the play log").
   The owner kept 440 px knowing it covers the left half of the other player's first land at
   1920 x 1080 (Decision 63). **Decision 86 F-C (Canvas 35, kept as it is):** "It can stay the way
   it is. It should only be open long enough for the player to read it then close it." A report
   may cover the other player's land row while it is open; Peek (or holding Space) shows the table
   under it, and only Close ends it.
   - **A card that changes into another (Decision 76, Canvas 31 c31-window A, spec 0207):** when a
     card specializes, the other player gets the standard report window ("Skanos, Dragon Vassal
     specialized into Skanos, White Dragon Vassal.", the new card and the chosen colour's plate, no
     "-> battlefield" tag); the same for flip cards and a face-down card turned face up by an
     effect. The player who did it gets no window.
   - **Nothing found outside the game (Decision 88 Q2, spec 0214):** "a card that reaches outside
     the game and finds nothing says so in the standard report window (e.g. 'Burning Wish found
     nothing: this deck has no sideboard')".
   - **Another player searches for you (Decision 105 S9 B, Canvas 44, spec 0242):** with Opposition
     Agent the searching player reads "Controls you while you search your library." while the search
     lasts, "then what was found and where it went, until closed" ("Searched your library for you
     and exiled Grizzly Bears.", or "... and found nothing.").
   - **A hand you have seen (Decision 107 S9 B, Canvas 45, spec 0245):** it "stays as it was seen, with
     a 'Since then' line of what everybody saw", from the first card that leaves unseen; the hand
     itself is card backs again. The line never says more than everybody at the table knows.
   - **Small words (Decision 107 S10, spec 0245):** "Choosing who goes first"; the piles window names
     the caster when another player splits or chooses; a rebalanced card goes by its real name, and
     only its window says it is "MTG Arena's rebalanced version of this card".
   - **Stickers (Decision 92 Q6 A, spec 0218):** "the other player gets a report for every sticker
     put on, art stickers included."
4. **Target windows (Decision 31).** No card sentence when the card is big on screen; never repeat
   the title; the sentence stays for triggers and abilities of battlefield cards. A "may", "up
   to", "target", each target's own amount and "Next, you'll pay its cost" always stay visible;
   "any target" includes battles; the small picture opens the close-up.
   **What and how many (2026-12-23, Decision 134 Q3-Q4, spec 0266 items 3-4):** the heading names what is chosen
   and how many, from the game's counts and the card's words: "Choose up to 8 targets", "Choose 2 targets", "Choose a
   creature card", "Choose a creature to enchant"; never a plain "Choose a target" when the words give the noun. A
   line is said once (the hint under the heading only says what the heading doesn't). An "up to" window counts "None
   chosen yet", "2 chosen"; a window needing an exact number keeps "1 of 2" (item 6). "Cast with no target" is the
   second (outlined) button while nothing is picked, where the game allows no target; the gold button comes with the
   first pick. A modal spell's every target window is headed by its mode's words, whole.
   **Whose, one per line, and the extra cost (2026-12-23, Decision 138 Q4 B, spec 0267 item 5):** "Chosen so far:"
   lists each target on its own line with whose it is ("RudeLeft's Grizzly Bears"); a spell whose extra targets cost
   more says so from the game's own cost rule: "Each target after the first costs 1 more mana."
5. **Buttons, never tick boxes (Decision 32)** in windows for playing cards on the battlefield.
   Copies of one trigger: one window, clicking aims all, "Choose each one", "Don't ..." declines
   all; yes/no copies: "Yes to both", "Choose each one", "No to both".
6. **Numbers (Decision 33).** Words for counts, digits for game values and progress ("1 of 2"),
   "both" for two.
   *(2026-12-22, a documentation check: since Decision 102 S1 A (spec 0232) every number in our own words is a digit
   ("Draw 2 cards?"); a card's printed text stays as printed, and "a"/"an", "once"/"twice", "first" to "tenth" and
   "no cards" stay words; `ci/look/check-words.mjs` catches slips.)*
   **The minus (2026-12-23, Decision 138 Q6, spec 0267 item 6):** a minus in our own words is the true minus "−"
   ("Perpetually +1/−1"); a card's own words keep the game's hyphen.
   **No count of what is left unsaid (2026-12-23, Decision 138 Q3 A, spec 0267 items 8 and 14):** a search too long
   to name sends no "You are looking at" sentence, and the play log's overflow line is "Lots more happened this
   round, too much to list here."
   **Rows without reminders (2026-12-23, Decision 139, spec 0267 items 18 to 20):** a row of ways to play leaves out
   a bracketed reminder (the close-up keeps it); a tray where every pick is made shows Done only; every row in a
   card's pop-up starts at the left.
   - **Titles (Decision 95 S6 A, Canvas 40, spec 0221):** "label titles become a question or a
     command ('Heads or tails?', 'Keep this hand?')."
   - **Long questions (Decision 98 S7 B, Canvas 41, spec 0227):** "a card's question too long for a
     title gets a short title made from it ('Choose a permanent card') with the rest below; 'Choose
     from these' only when no short title can be made." The title is the question's own command
     verb and the card it asks for, never a word the question doesn't say.
   - **The companion window (Decision 98 S6 A, spec 0227):** "the companion window asks 'Use Lurrus
     of the Dream-Den as your companion?'"
   - **The later words work, now (Decision 95 S7 A, not the recommended B):** done inside Phase 12:
     "Mogg Flunkies' refusal explained, the play log, a card's own yes/no sentences, missed moves
     into the play log" (spec 0221).
7. **Game over for a failed game (Decision 33):** "Something went wrong, so this game has no
   winner. The admins have the details." The failure record names the card, the engine question,
   turn, step and stack, and the Admin page shows it.
8. **Kept (Decision 33):** "Resolves in 5"; "Passing. Nothing to play"; no explaining window for
   the one who did it (with its exceptions); word tags until Gate 7.
   *(2026-12-22, spec 0263: on screen the act place says "Passing" with "Nothing to play" under it, and its note
   "Nothing to play:" with the reason, `GameScreen.tsx`.)*
   **Mulligans (Decision 95 S3):** "mulligans stay shown before turn one only (A)."
9. **Safe fallbacks** (proposal 3d rules 2, 4, 5 now): yes and no told by the worker as roles,
   every engine-text fallback recorded, a rewrite by pattern only with a test pinning named cards.
   **"Game", never "match" (Decision 107 S4 A, Canvas 45, spec 0244):** in the game screen too
   ("End this game for both players?", "Abandon game"); see `docs/game/PLAYER_WORDS.md`.
   **Whose vote (Decision 106 S7 A, Canvas 44 v2, spec 0243):** "a vote's window says whose it is:
   'Your vote', or 'Pat's vote' with 'You choose how Pat votes.' One extra vote is a yes or no ('Vote
   one more time?'); two or more show the counter."
   **Notices past three (Decision 124, spec 0257):** one small line names the waiting ones
   ("Waiting: Update coming · ..."), no count.
10. **Not in this standard:** where windows point (Gate 6); card states, tags and icons (Gate 7);
    the Report dialog and other pages.

### More rules of this standard

- As a rule a report never goes to the player who made the choice or played the card, because
  they already know; it goes to the other player, so they understand what happened. This covers
  extra turns and extra combats too: whoever played the card gets no window, and a player given
  a turn by someone else does (owner's choice).
- The exceptions are told to the one who did it as well: a spell or ability that did nothing
  (its targets gone, or its cost not paid), a coin flip (luck, not a choice), and a look at a
  hand or library with no cards in it (owner's choice).
- A creature that survives (umbra armor, a shield, indestructible) never gets a report window:
  the table shows it (owner's choice).
- The colour of mana an ability or spell makes is never shown as a window or notice to anyone.
  Real choices (a named colour, a coin flip, a named card) still are (owner's choice).
- A report can be replayed (its medallion or the R key, at half speed) only while the table is
  still the board that report came with. The next board removes the offer, so a replay always
  ends on what the table already shows (owner's choice).
- A choice of a card or player is asked in the card's own words only where Forge's title is
  generic (a card moved between zones, a card or a player chosen). Elsewhere Forge's title
  stays, because it names the choice better ("Choose your Ring-bearer").
- A bounce, a return or a counter gets no report window when the table already showed all of it:
  every card shown was a target of the resolving spell or ability, all landed face up in one
  kind of place (hand, graveyard, exile or battlefield), nothing hidden was looked at, revealed
  or shuffled, and nothing else moved but a draw or the source itself. Anything else keeps its
  window, and the play log always keeps its line (owner's choice).
- A report window dims the table only after a click on one of its pictures. Clicking that
  picture again, clicking the table or closing the window brings the table back; pointing at a
  picture never dims (owner's choice).
- Triggers count as copies of each other only when player, card, words and targets all match.
  The worker removes Forge's "(Targeting: ...)" note from the words, so the page must compare
  the `targets` field to tell two copies with different targets apart.

## Standard 4 — Clicks and choices on the battlefield (Gate 6; Decisions 35-44, 2026-12-11)

Canvas 10 v1-v4. Research: `standards/GATE_6_CLICKS_PROPOSAL.md`. Binding on every battlefield
question, window and choice, now and in future.

1. **Windows point at their card** (Decision 35): the hand card before casting, the casting card, the
   stack card while resolving, a trigger's source while choosing; no card = fixed mid-table spot.
   Placement order beside → above/below → over cards not asked about (your lands first) → the fixed
   spot above the action button. Never covers its card, choosable cards, the stack and its caption.
   The notch sits on the edge facing the card with **one fixed notch-to-card gap on every side**; a
   dashed gold line only at the fixed spot. The action pop-up follows the same rule (Decision 43).
   **A leaning card (2026-12-23, Decision 134 Q11, spec 0266 item 11):** the gap is measured from the card's outline as
   drawn, turned by its lean (an attacking card), not its upright box.
2. **One choosing look** (Decision 36): soft gold glow = choosable; gold edge + a **gold gem** number =
   chosen, "N of M" in the window; no glow + a reason on pointing = can't. A second click takes back,
   targets and undoable mana included. **Except a card tapped to pay mana (Decision 84, Canvas 33 B,
   "tap sign, no number"; specs 0210, 0210b):** a land, mana rock or mana creature tapped to pay
   mana, and "a creature or artifact tapped to help pay a cost's mana (Convoke, Improvise,
   Waterbend) looks exactly like a land paying mana: the tap sign and no numbered pick gem. ... The
   Done button stays. The numbered gem (Decision 36) stays only where order or count matters:
   targets, sacrifice and discard picks, attackers and blockers being chosen, ordering windows,
   damage." The tap sign is the one grey tap mark (Decision 85, Standard 6 item 8). **A choosable life shield (Decision 60, Canvas 17, spec
   0189):** no square box; a gold glow that follows the shield's own outline, about twice a card's
   brightness at its peak, one breath every 1.8 s with the shield swelling about 8% and back; with
   reduced motion a still, bright glow.
   **A cost is one move (Decision 106 S3 C, Canvas 44 v2, spec 0243):** "Several parts with nothing to
   choose: one window naming them all", **Pay both** or, for three or more, **Pay all**. "Parts and
   one choice: one question that names the rest, and the pick pays everything. Two choices: one
   question each, and the last pays everything. Cancel at any point has paid nothing."
3. **Confirming** (Decision 37): one pick = the click answers; several or "up to" = Done with the
   count, never automatic; one decline named for the effect, only for a "may"; Cancel only where
   legal, saying what comes back; no Cancel on a mandatory trigger; a "may" asked once; never
   auto-choose (countdown and auto-pass unchanged). A "you may" trigger with a target keeps the
   rules' order (Decision 53): the target when it goes on the stack, the one "no" when it resolves.
   **A starting bid (Decision 71, Canvas 26 A):** "the caster must open (0 is allowed); only topping
   the bid is optional. The starting-bid question has no Pass while the spell resolves, reads 'Your
   starting bid', opens at 0 and confirms 'Bid N life'."
   **Choose X opens at 0 (2026-12-23, Decision 134 Q2 A, spec 0266 item 2):** like the starting bid; "Most you can pay"
   sets the most. Nothing is sent until the button is pressed.
4. **Table or window** (Decision 38): cards on the table are chosen on the table (targets, costs,
   attackers, blockers, damage); hidden cards, ordering, modes, numbers, names, dice, piles, scry and
   yes/no stay windows. Damage and divided damage: click a card to add 1, shown as an **orange damage
   gem**; − on a gem takes one back; Start over; Done only when all is assigned; the game checks it.
5. **The waiting player** (Decision 39): the card ringed and the right card named; unfinished picks
   private until sent. **The ring (Decision 57, Canvas 15 A, spec 0189):** in the other player's
   colour, dark red since Decision 64 (was gold, then magenta), and none on a card shown on the stack
   or on the card they are casting. **No target pointer ahead of the table (spec 0190):** never
   while their cast is still hidden on its way, never on their targets before they are sent.
6. **Wrong clicks** (Decision 40): a shake, then the game's reason at the card; picks kept. **When
   the game gives no reason (Decision 59, Canvas 16 A, spec 0189):** "Wait for your turn to act"
   while the other player has the move; "This card can't do anything right now" on your own move
   (was "Nothing to do with this card right now").
7. **Action button and keys** (Decision 41): no misleading words while a window holds the answer;
   Enter = main button, Esc = decline/cancel/start over; no number keys. Esc presses every
   window's "no" (the owner, 2026-12-26): an optional cost's "No" and a "Pass" too; a "Done" is not one.
8. **Ordering** (Decision 42): click pictures in turn in a window, gold gem numbers, take back from a
   number on, Start over, Done when all are numbered.
9. **Rules safety:** the game alone decides legality, counts and refunds; nothing is skipped, chosen
   for the player, hidden or re-timed; hidden cards stay hidden; Standards 1-3 apply.
   - **A choice that can't be picked (Decision 125 S3 A, spec 0258):** it shows greyed in its place,
     with why (Cryptic Command with nothing on the stack: "Counter target spell", "No spell to
     counter"); the same for any card's choice that can't be picked right now.
   - **The take-backs stay (Decision 78):** "Cancel during a cast (including at 'Choose one', spec
     0180) and taking back a land just tapped for mana (spec 0183) are kept. They go beyond CR 734.1
     ... both end exactly as a legal take-back would." Recorded as RD-003 and listed in
     `forge_patches/README.md` under "Proxic's rule exceptions"; so is the engine's mode-before-stack
     order (Decision 83, RD-002, "Accept it, recorded").
   - **A cost Proxic can't pay yet (Decision 81, Canvas 32 v2 C, spec 0208):** the 17 costs that
     ended the game "each get the question the game already knows how to ask"; "a player's own
     spell or ability with a cost Proxic can't pay yet is taken back with the report 'Proxic can't
     do this yet: ... Nothing happened, and your {R} is back.' instead of ending the game. A cost the
     game itself asks for keeps failing loudly."
   - **Engine faults are fixed in the engine (Decisions 79 and 82):** "Prove it, then decide"; then
     "Patch the engine": a declined attack or block tax refunds what was paid (Forge patch 0003,
     spec 0217, VEND-002). No page or worker workaround. Every change names the rules it touches
     (AGENTS ARCH-007, Decision 80).
10. **Paying for something, said plainly (Decisions 72 and 73):**
    - **A tax (Decision 72, Canvas 25 v2 "A: under the Bears", spec 0203):** "An attack or block tax
      (Propaganda, Ghostly Prison, War Cadence) is no longer drawn as the creature's own ability: no
      ABILITY stack card. The window comes from the tax's source, with that permanent's small
      picture in its corner ... and the source lit in its controller's colour (Decision 61)": "Pay
      {2} for Grizzly Bears to attack" ("to block"), "Propaganda: pay it, or pass and Grizzly Bears
      doesn't attack.", "Don't attack with Grizzly Bears / Nothing is spent." The "still to pay"
      coins sit at the foot of the creature being paid for.
    - **"Unless", the extra-cost dial and clash (Decision 73, Canvases 27-29 v1 A):** no corner
      picture (the window points at the asking spell). "Pay {2} for Giant Growth?", the asking
      spell's sentence, and "Don't pay / Giant Growth is countered."; "Pay the extra cost how many
      times?", the dial opening at 0 ("Cast Taste of Paradise" / "Pay it twice"), real X spells
      keeping "Choose X"; "Clash: top or bottom?" with "both players saw these cards" on both seats.
11. **The sideboard's windows (Decision 90, Canvas 37):** "S1 A: a wish asks in today's choosing
    window (the library-search window), showing only the sideboard cards it can take." "S2 B: ... At
    game start: 'Lurrus can be your companion' (Use Lurrus / Not this game); the other player gets a
    report." The sideboard is hidden from the other player (R4).
    *(2026-12-22, spec 0263: since spec 0227 (Decision 98 S6 A, Standard 3 item 6) the window asks "Use Lurrus of the
    Dream-Den as your companion?"; the buttons are still Use Lurrus / Not this game, `CardTrays.tsx`.)*
    *(2026-12-22, a documentation check: the button carries the card's full name, "Use Lurrus of the Dream-Den",
    `CardTrays.tsx`, `sideboard.test.tsx`.)*
12. **Stickers (Decision 92, Canvas 39):** "Q1 A: the sticker window shows your three sheets as on
    paper; usable stickers glow, used ones say 'used', too dear or the wrong kind are dimmed with the
    reason when pointed at; 'Don't put a sticker' only when the card says 'may'." "Q2 A: where a name
    word goes (names with no blank only): the finished names as buttons." "Q3 A: which card of a
    mutated pile keeps its stickers: today's choosing window." **Sheets on the plate (Decision 115,
    was Q4 C):** a player with sheets has a Stickers row; a click shows them to either player, the
    used ones marked, to look at only. "Q7 A: the player
    selects nothing": a sticker deck gets 10 of the 48 sheets from Arena at random, the game dealing
    3 (CR 123.2a).
13. **Attacking and blocking on the board (Decisions 120 and 123, Canvases 51 and 54, specs 0254 and 0256):** a fire arrow
    follows the mouse from the attackers you pick and snaps to what you point at; several going to one place join in smooth
    curves into one arrow with one head. After you choose it strikes, then fades; pointing at an attacker shows it again.
    Blocking the same way, in blue. Tapping lands never moves your other permanents: the tapped lands overlap each other, and
    the row tidies at your next untap. No zZz on an attacking creature; swords on the part of an attacker that shows; a token
    entering attacking isn't asked about when only one defender is possible; tapping one creature of a pile leaves the rest in
    place.
14. **Not in this standard:** card states, tags, icons and the close-up (Gate 7).

### More rules of this standard

- The discard down to hand size at the end of the turn is an exception to "one pick = the click
  answers": a click on a hand card only picks it, and only the act button ("Discard Elvish
  Warrior") discards. A wrong click costs nothing (owner's choice).
- The game's refusal of the last answer, and "Playing for <player>" when you answer for the
  other seat, are drawn by the shared window frame (`WindowFactLines`), not by each window. A
  window that draws its own shell must include it, as the opening hand does.
- The graveyard and exile viewer lists cards newest first, and shows copies as one only when
  nothing tells them apart: same name and picture, no counters, not exiled by something, not
  playable from there.
- The reason shown on a wrong click is read off the game's own facts and never decides anything:
  what is offered stays Forge's answer, whatever the note says. When no fact explains it, the
  note says so plainly instead of guessing. It never names a face-down or hidden card. (owner's
  choice)
- A creature that can't block says which rule stops it, in that card's own words; with more than
  two different reasons it says "It can't block any of the attackers." (owner's choice)
- Cancel at "Choose one" is offered only on the caster's own first, required mode pick of a
  spell or ability being cast from priority. It is never offered on a triggered ability, a copy,
  modes another player chooses, a later pick, or a "choose up to" pick, where passing already
  means no mode. (owner's choice)

## Standard 5 — Casting a card and the stack (Gate 7a; Decisions 45-48, 2026-12-11)

Canvas 11 and 11 v2. Research and film: `standards/GATE_7A_CASTING_STACK_PROPOSAL.md`. Binding on
every spell, ability and trigger from the hand or table to the stack and off it, now and in future.
Amended by Decisions 58, 61, 62 and 64 (specs 0189, 0190, 0192), and 66, 70, 86 and 91 (specs 0202,
0212, 0216), and 126 (spec 0261). Binding as AGENTS UI-013 (Decision 80, "Add all three", spec 0209).

1. **Kept:** the big casting card the mana pops into, and its floating while casting (Decision 45).
2. **One card, one journey** (Decision 47 E1): no swap, dim, swell, vanish or fade-in. After paying,
   the same card calms and glides at full strength onto its exact stack spot; nothing is blank between.
   The countdown and its ring start when the card lands, never before. **No card goes see-through
   (Decision 91 Q1, Canvas 38, spec 0216):** "F1 a stack card with nothing flying it in slides in
   solid; F2 a stack card under its own flying copy switches at once; F3 a casting card not cast from
   the hand rises solid from its graveyard or exile tile; F4 a card leaving the hand rises solid; F5
   and F6 a spell that resolved before it was shown glides to its owner's graveyard." The stack-fade
   check's pending list is empty.
3. **Answering a stack item** (E1 A+): the big card floats beside the stack, never over it or its
   caption; an aim line to the target while choosing; after landing the target wears the target
   pointer (Decision 62; was "the arrow after landing"; the stack card's strip naming it is gone
   since Decision 126, item 5).
4. **No fades, no jumps, one size** (Decision 46 E2): pointing over the stack fades nothing and brings
   nothing forward; the big card steps aside only when a stack card must be chosen; the stack keeps
   one size for both players.
5. **A readable pile** (E3 A): **no line of words on a stack card (Decision 126, Canvas 58 A, spec 0261; was
   "a strip says what the item aims at", "yours → Raging Goblin"):** what an item aims at is shown by the target
   pointer and outline below and named by the Next label (item 6); no line from an item to its targets, no numbered
   pointers. No item is hidden: on a long stack the name strips behind the front card roll, the front card staying (Decision 107 S8, spec 0245, `stackRoll.ts`; Standard 2 item 19; was "many items fold into name bars with '+N'"), and its arrow mark keeps "8 more" (Canvas 56, kept by Decision 128). The other player's items have a **dark red**
   edge (magenta until Decision 64).
   - **The X coin (2026-12-23, Decision 134 Q5, spec 0266 item 5):** over the stack card's top-right corner, its
     size unchanged, its outer edge 8 px (1080 units) short of the side column; nothing hangs over the column.
   - **No words over a stack card's picture (Decision 132 Q1 B, Decision 133, spec 0265):** a trigger or ability is
     its card's whole picture, on the stack and as it leaves it (the orange TRIGGER / ABILITY panel is gone; Decision
     132 Q2 B's strip was never built); a modal spell is its picture alone (spec 0100 item 2's mode lines are gone).
     Pointing at any stack card, or Tab, opens its popup (Standard 2 item 12): TRIGGER, ABILITY or the keyword, the
     Next label's name in its owner's colour, the game's words (a spell: no heading, its chosen modes). A card with no
     picture keeps its plain face. Nothing marks a trigger tucked behind its own spell (Decision 133 C).
   - **No whose-only line (Decision 58, spec 0189):** an item that aims at nothing has no strip and
     no empty band (was "yours trigger", "Pat's trigger"); its edge and the plaque say whose it is (the plaque is gone
     since Decision 123; see item 6). Since Decision 126 no item has a strip at all.
   - **The target pointer, no beams (Decision 62, Canvas 18 D "pointer above", "Always, front card";
     spec 0190):** nothing is drawn from a stack item to what it targets (was "every item's arrow is
     drawn, the front bright, the rest faint"). The target wears a small glowing arrow bobbing just
     above it and a thin outline, in the item's owner's colour (gold yours, dark red theirs): always
     the front item's targets, a lower item's instead while it is pointed at; above a player's life
     shield; above a stack card a counterspell aims at; the targets you choose for your own spell
     wear it gold. With reduced motion the arrow does not bob. **On a table card the arrow stands
     inside the target (Decision 86 F-B, Canvas 35 A, spec 0212):** just under its name bar, within
     its outline, never over the card in the row above nor over the target's own sigils or gems.
     **On a stack card, kept (Decision 66, "Leave it"):** the pointer above a stack card may sit on
     the card behind (spec 0190, As built; its strip text is gone since Decision 126).
   - **No source thread (Decision 61, spec 0189):** no dotted thread from a stack item to the card
     it came from; pointing at the stack item lights its source in the item's owner's colour (gold
     yours, dark red theirs).
6. **The plaque** (Decision 47 E4): beside the stack's foot since Decision 86 F-A (Canvas 35 A, spec
   0212; was under the stack), level with the front card's foot, never over your permanents, the
   stack, the casting card's place and its pay row or the rail: "Next: <item>, at <target>" and
   whose move it is, in the window style, names in their owner's colour, a white countdown ring.
   **While someone answers mid-spell (Decision 70, Canvas 24 A, spec 0202):** "the stack plaque's
   second line reads 'You are choosing' / '<name> is choosing', the same words as the side panel,
   instead of naming whoever passed priority last."
   **The Next label (Decision 123, Canvas 55 A "Tidy box", spec 0256; replaces the plaque and Decision 86 F-A's place):** on
   the plate column under the act button, never over a card: a small "Next", the spell or ability in its owner's colour, then
   its targets by name. "Your turn to respond" and its countdown go: the act button says both. No "N more" wording.
   **Since Decision 125 (spec 0258 item 4, as built):** a label short of room takes smaller words and wraps, then shows
   its targets' first names, as many as fit ("→ Grizzly Bears, Hill Giant, …", down to the first one); pointing at it
   then shows every target in a note. Never a count, never gone (`NextLabel.tsx`, `fitOf`; was "says its targets as a
   count, then is not drawn"). **A modal spell's chosen modes (Decision 132 Q1 B, spec 0265):** under its name, each
   after the mode gem in the card's words ("◆ Counter target spell."), then the targets; a mode longer than two lines
   ends in "…" and pointing at the label shows it whole.
   **Whose each target is (2026-12-23, Decision 134 Q10, spec 0266 item 10):** every target is named with whose it is
   and drawn in its owner's colour ("your Grizzly Bears" gold, "Pat's Serra Angel" red, "you" / "Pat"); a copy on the
   stack is "a copy of your Grapeshot", never the card itself. No verb line ("deals 3 damage to …"): the arrow
   stays for every spell (Decision 135 Q2, 2026-12-23; the measure found 1 targeted spell in 4 clean). **Resolve with the label
   (Decision 134 Q7):** while the front item is still arriving the act button offers no Resolve for it; both appear on
   the same board (spec 0086 Amendment 3 kept: the label names only a card that has landed).
7. **Leaving the stack** (E5 A): the resolving card's own card goes to where it goes (graveyard,
   battlefield with its face, ash when countered), then the rest moves down.
8. **The other player's cast** (E6 C): their back rises beside the stack (never over your spell),
   turns over in place, and that same card settles in. Hidden cards stay hidden (spec 0044 kept).
   **Their red from the first frame (2026-12-23, Decision 134 Q6 A, spec 0266 item 6):** the rising, turning and
   settling card wears their dark red edge (and glow) throughout, the edge it keeps on the stack; gold only for yours.
9. **Abilities and triggers** (E7 b): a small card paid like a spell at about 1.5× today's size, one
   face throughout, then the same glide. **Paid under its own card (Decision 120, Canvas 51 A, spec 0254 item 6):** also when
   the stack is not empty; no "Still to pay" words; each mana symbol lands in its circle. **Spells too (Decision 125 S16 A,
   spec 0258):** paying for a spell, each paid circle shows the symbol of the land that paid it. **No words on the
   card being paid for (Decision 133, spec 0265):** the pay window explains it; the card has no popup (the pointer
   passes through it), and the other player sees the clean card until it is on the stack.
10. **Plain bugs fixed regardless** (Canvas 11 E0): blank frames, the late countdown, their back over
    your spell, Abrade's missing big card while choosing a mode, fades over cards you can't choose.
11. **Safety:** timings never delay priority or the countdown wrongly (the worker's stack-rest
    timings are re-measured with any change); transform/opacity only; no new per-snapshot data unless
    measured (Phase 11); nothing jumps (Phase 10); Gate 6's far spot beside the stack stays clear;
    Standards 1-4 apply.

### More rules of this standard

- When a permanent leaves while a spell or ability on the stack still aims at it, its place
  stays on the table as a dashed outline with its name until that spell or ability is done. The
  outline has its own id, never the card's, so nothing can be done with it (owner's choice).
- While a card under the casting card is spent, sacrificed or tapped to pay for the spell, the
  casting card slides just far enough to uncover it, on both players' screens, then returns to
  its place at the stack. With reduced motion it goes see-through for that moment instead
  (owner's choice).
- The whole game screen has one pointer; it does not change with the action. Text boxes keep the
  text cursor and resizing the chat keeps its arrows (owner's choice).
- When a spell's target changes, the board is held for a moment so its pointer is seen on the
  new target before the spell resolves (owner's choice).
- The question box that waits for a cast card to reach its place waits 1.8 seconds at most
  (`RISE_CAP_MS`), then shows anyway, so a hidden tab or a card that is never drawn can't hold a
  question back.

## Standard 6 — Card information (Gate 7; Decisions 49-51, 2026-12-11)

Canvas 12, 12 v2 and 12 v3. Research and real games: `standards/GATE_7_CARD_INFO_PROPOSAL.md`.
Binding on every card on the battlefield, its close-up and the player plates, now and in future.
Amended by Decisions 56, 64 and 65 (specs 0188, 0192, 0193), and 69, 77, 85, 87, 90-92 and 95
(specs 0197, 0207, 0211, 0213, 0215, 0216, 0218, 0220). Binding as AGENTS UI-014 (Decision 80, spec
0209).

1. **Names** (Decision 51): ability sigils, state sigils and player sigils; counters; aim marks (the
   gold gem for picks; the target pointer, gold yours and dark red theirs, spec 0190); attachment tabs. A pick is never called or drawn like a
   state.
2. **At a glance** (Decision 49 D1): every combat ability and every can't / must state shows all the
   time, printed or given (the 31 glance kinds and the card states). Haste shows only on the turn it
   matters, where the zZz would be. Abilities that matter at one moment share one "more abilities"
   sigil with a number; its note is titled "Other abilities", no count, and names each (Decision 124,
   spec 0257).
   - **Five more statuses (Decision 69, Canvas 23, spec 0197):** "Case solved (a case-file folder
     with a tick), Exhaust used and Power-up used (one shared empty-battery sigil, one per card; the
     close-up and note name which ability), and Harnessed (an infinity sign with an over-under
     crossing) are bone-rimmed sigils in the card's left column in the 0193 tile style, with a line
     in the close-up"; a battle's protector "A: a helm sigil" (a knight's helm with a T-shaped slit,
     its note naming the protector).
   - **Six states that did not show (Decision 87, Canvas 36 Q4-Q5, "All six, as drawn", spec
     0213):** "Must block ... a 'must block' state sigil on the creature"; "Perpetual ... a
     'perpetual' sigil on a card changed for the rest of the game, the change named in its
     close-up"; "Lasting text change ... a 'Changed ... for the rest of the game' line in the
     close-up"; Speed, extra land plays and no maximum hand size are rows on the player plate (item 7);
     a skipped step is hatched on the turn bar, its note showing the card that skipped it
     (Decisions 115 and 117).
   - **No mark for a specialized card's colour (Decision 77, c31-sigil B):** "no 'Chosen: white'
     sigil is added"; the card's name, picture and cost already say its colour. Its picture is its
     own, sent by the Deck Builder (Decision 75, c31-pic A).
3. **The sigils** (Decision 50 D2; the look since Decision 65): rims by group (ice protection
   and survival, orange combat and evasion, violet can't / must (crimson until Decision 64), bone the rest), never gold; they grow
   with the card, never under 20 px; the left column; a fixed order in 6 groups; overflow folds into a
   "…" mark you can point at, its note "Also on this card" naming each (Decision 124, spec 0257; was "+N"); with room for one mark the first mark shows, never a lone "…", its note also naming the rest (Decision 125, spec 0258 item 22). Each evasion kind has its own picture, never a letter as the meaning.
   **The tile (Decision 65, Canvas 20 v2 "Pair 1", spec 0193; was "one original outline picture
   family"):** every card sigil is a cut-corner tile with a silver metal frame whose rim light is its
   group's colour (the blocking sigil blue, tapped grey; never gold, never theirs), and a raised ivory
   emblem with **no ring** round it. On cards the simple tile (emblem 80% of the sigil); in the
   close-up and the pointing note the full tile. Protection from a colour is the ivory shield holding
   that colour's mana symbol; **hexproof** is a hexagon with a crossed-out aim mark (H1); **ward** a
   dome barrier with a coin (W1). The rows on a player's plate (item 7) wear the same tile
   (Decision 115).
   **What a protection holds (Decision 95 S1 A, Canvas 40, spec 0220):** "a protection or hexproof
   sigil holds what it names (a colour's symbol inside; a claw for creatures, a gear for artifacts, a
   star for everything), extending the colour rule." **Regeneration (S2 A):** "several regeneration
   shields show one sigil with the count, like prevent and sprocket." **Stickers (Decision 92 Q5
   A, spec 0218):** "a stickered card shows the name word as a small sticker on its name bar and one
   sticker sigil with the count (Standard 6); the close-up gets a Stickers section, the printed name,
   and size and ability lines naming the sticker as their source."
4. **Given abilities** (D3): a plain "+" corner; pointing lights the attachment tab that gives it, or
   the source card itself when there's no tab ("Trample. From Rancor, while attached"); pointing at a
   tab lights everything it gives. A source is never guessed.
5. **Power and toughness** (D4, the owner's rule): the card shows only its current size; damage shows
   the toughness taken down, in orange ("7/5"); cleanup resets it. Printed numbers and the breakdown
   live in the close-up only. Counters as pictures (rare kinds as a plain counter picture, named on pointing;
   Decision 132 Q3 A, spec 0265; was "as a word"); a battle's defense in its
   bottom bar.
6. **The close-up** (D5): one page with fixed sections: "Power and toughness" (one line per source,
   a total, damage on its own orange line), printed abilities, given abilities (source and how long),
   counters (where they came from), each attached card and the pairing on its own line with what it
   gives, the sigils on this card (the mark key, D7), the owner, and Turn over for two-faced cards.
   **A picture that fails to load (Decision 128 S3 A, spec 0262):** the close-up shows the card's name
   and type on the block; with a picture, nothing changes.
7. **Players** (Decision 115, Canvas 47, spec 0250; was Decision 50 D6's signs, crown, badges and
   tray): every mark of a player is a row on their plate, one look and one order. A row is one box:
   the tile, the name, and the number in its shaded end. Violet hurts the player (poison, rad, a
   Curse), ice protects them, bone is the rest, never gold. Counts first, then titles, then rules.
   At most six rows, five while mana floats; past that the most important stay and the last row is a
   "See all" button naming the marks behind it (Decision 124, spec 0257; was "+N more, See all"). Pointing at a row says what it means, its card and how long; a click opens the
   player's list, every mark explained in the same order. Floating mana has its own line at the
   plate's inner edge. The shield holds only the life. Rows grow toward the middle: life, the piles,
   the turn bar and the main button never move.
   **The turn is a bar:** whose turn, the day or night medal and the turn number; eight pieces; the
   step in words with combat's part, or the next step; "Game 2" and who is watching on a line below,
   with "Extra combat next" while another combat waits (Decision 117, spec 0252).
   **"This turn" (Decision 128 S4 A, spec 0262):** the button appears when turn 1 begins, in its
   place, not while opening hands are chosen.
   **The rules on a player** (Decision 117, Canvas 49, spec 0252): can't gain life, can't cast, one
   spell or draw a turn, no lands, a skipped turn or step, a smaller hand limit (violet), an extra turn,
   all damage prevented (ice), each a row while the game says so. "This turn" lists all the game keeps.
   **A Curse landing** runs a thin gold light once from its card to its row's picture (Decision 118).
   **Dungeons:** one row for the dungeon and the ones completed, its note naming them. **The sideboard
   (Decision 90, Canvas 37):** a Sideboard pile on the player's own plate only, in the one row of
   piles; "S2 B: a chosen companion waits as a small face-up card beside its player's plate, seen by
   both; clicking it pays {3} to put it into the hand."
8. **No words across cards** (D8a): attacking and blocking are state sigils where the word was;
   every other state is a sigil in the left column; TARGET and CHOSEN are gold gems. **Tapped
   (Decision 85, Canvas 34 A, spec 0211; was a state sigil in the middle strip):** one grey tap
   mark on the top-left corner of every tapped card, however it was tapped, never over another
   mark (the gem stands on the picture since Decision 125, spec 0258 item 13: off the name bar, at
   the picture's right, 0.19 of the card's height; the tap mark no longer steps right of it); no gold TAP sign on a table card. Its picture is the owner's Tapped.svg
   inside the silver tile (Decision 120 D, Canvas 51, spec 0254 item 4). **The "seen" eye
   (Decision 91 Q4 A, spec 0216):** "the 'seen' eye sits on the cut-corner mark tile like every other
   card mark, no ring (Decision 65)." **The pile fan's marks (Decision 98 S4 A, Canvas 41, spec
   0227; were spec 0087's gold-rimmed squares):** "the foretold, plotted and usable-from-there marks
   in the pile fan move ... to the sigil tile every other card mark uses": the bone rim, the seen
   eye's size; the suspend teal count stays. **Its last place (Decision 124, spec 0257):** an "Open
   pile" card, no count; its note, "Also playable", names each card behind it.
9. **Blocks** (D8b): blockers line up with their attacker. **The blue tether (Decision 56, Canvas 14
   A, spec 0188; was "a blue clasp ties each pair, forked for two blockers"):** a short blue line from
   the foot of each blocker curving to its attacker, the lines of one fight meeting at one small blue
   shield in the gap just above the attacker, never over a card's name; the same for one, two or
   three blockers, on either side. **The 28 px block gap (Decision 56, by prompt after the 0188 shots;
   approved without a numbered canvas):** while blocks are set, each fight's blockers and its attacker
   glide apart to about a 28 px gap (12 px before), using only spare room, and glide back after
   combat. **Borrowed cards** (D8c): they cross to their controller's side and back; a violet
   "borrowed" sigil names the owner and how long.
10. **Plain fixes:** goad names the creature that must attack; one keyword counter shows once; "life
    can't change" stays on the plate while it lasts; counter-source sentences rewritten; protection
    wording and duration; the close-up says what attachments give.
    **A card with no picture (Decision 95 S4 A, closes Canvas 12 sub-question 5b, spec 0220):** "a
    card or token with no picture shows its name, type and rules text, with mana symbols, in the
    picture's place; cards with pictures do not change." **Cut words (Decision 98 S5 A, spec 0227):**
    "rules text on a card with no picture keeps its table size and ends in an ellipsis when cut; the
    close-up shows it all."
    **On the table, its name (2026-12-23, Decision 134 Q9, spec 0266 item 9; replaces Decision 95 S4 A and Decision
    98 S5 A for table faces):** a table card with no picture (or whose picture fails) shows its name across the picture's
    place in the card-title letters, on a face of its colour (several colours or none: the look's own face), and wears
    its keyword marks as any table card; no printed words and no popup. The close-up keeps its name, type and words; the
    stack, the hand and a window's small picture keep their words.
11. **Safety:** the game alone decides what a card has; no source is inferred; nothing stale after an
    effect ends; hidden cards stay hidden (a face-down card shows only what the rules make public);
    new per-snapshot data only on change and measured (Phase 11); nothing jumps (Phase 10); Standards
    1-5 apply.

### More rules of this standard

- A close-up never shows a half-painted card: the table's small picture stays until the sharp
  one has arrived whole. During a game the close-ups of cards in view are fetched ahead, each
  once and two at a time, so they never crowd out the game.
- Pointing at a hand card shows the whole printed card at 2.6 times its size, clear above the
  hand; the hand card itself only rises a little, so every card stays under the pointer. The
  other player's revealed cards do the same below their hand (owner's choice).
- The pile fan shows at most seven places, whole cards that never overlap. Past seven, the
  newest six show and the last place is "Open Pile", which opens the pile viewer; the cards you
  may play glow there and a click plays them, so no play is out of reach (owner's choice).
- Every save looks the same way: the shield is fully up 0.15 seconds before the hit (on the
  canvas clock), and a grey number rises, 0 or the damage lived through (owner's choice).
- "Bigger text" in the game menu is kept in this browser only (`proxic.biggerText`); there are
  no player preferences on the server (owner's choice).
- Both cards of a soulbond pair wear a link mark, pointing at one lifts its partner, and the
  close-up says "Paired with" and the partner's name. A face-down partner the viewer may not
  identify is "a face-down creature" (owner's choice).
- When a card's marks do not all fit, they fold in this order: "more abilities" first, then what
  the card is, then combat, then can't and must; protection and survival fold last (owner's
  choice).
- These are left off a player's plate on purpose: graveyard and devotion counts, the cost of
  attacking you, doubled damage, cards playable from a pile, and starting life (owner's choice).
- Every frame that holds a card picture on a page rounds by the printed card's own curve,
  `--pa-card-curve`, never by a radius of its own. (owner's choice)
- A card drawn in a game window shows its whole name, wrapped to a second line if needed, and
  only power and toughness at its foot. (owner's choice)

## Standard 7 — Pages (Decision 129 Q4 A, 2026-12-22, spec 0263)

The pages around the game: the Lobby, Deck Depot, Account, the Hall, sign-in, watching and the rest. Only page decisions
the owner had already made, each with its decision and spec; nothing new is decided here. Each is checked by its own
spec's gates; the records under "How the standards are checked" cover Standards 1-6.

1. **The game's button look (Decision 102 S2 A, Canvas 42 S1 A, spec 0234):** the game's button look (its gold, 8 px
   corners, the white focus ring with its dark halo, the outlined second button, its letter spacing) on every page and
   in the game chat. The pages keep their own two button sizes (40 px and 32 px).
2. **The pages' corners and colours (Decision 125 S9 A, spec 0259 item 2):** the pages take the game's look rules
   (corners of 2, 4, 8 or 12; the game's colour names) and the same checks; only corners changed, a point or two
   rounder.
3. **The keyboard on the pages (Decision 125 S2 A and S12 items 15-16, spec 0259 items 1, 3 and 4):** one Tab stop for
   the whole badge wall; the arrow keys move inside it, each badge showing its note. The header tabs get the white focus
   ring; the Proxic logo is never a Tab stop (still clickable to the Lobby), the owner's change. During a game, Tab skips
   the hidden page header.
4. **The "Not playable yet" mark (Decision 125 S12 item 22 and S17 A, A, the owner's own design; spec 0259 item 9):**
   the Lobby's red "Your deck needs attention" card says "Some cards in this deck can't be played yet. They're marked in
   Deck Depot." with an Open Deck Depot button, and names no cards. Deck Depot marks each such card under its greyed
   picture, in the card's name line, in red: "Not playable yet" (Decision 132 Q3 A, spec 0265; was a red "NOT
   PLAYABLE YET" tag on the picture), and a red line under the deck's name names every one: "Can't be played yet:
   Oracle of the Alpha and Faceless Agent".
5. **Lists name everything (Decision 124, spec 0257):** the owner: "Whenever we can avoid it we need to stay away from
   N+ wording/options". The Lobby's Voice Chat faces strip ends "See All 11" (everyone, not "more"); Deck Depot's
   "Can't be played yet" line names every card, never "and N more" (item 4).

### More rules of this standard

- Every notice is the same card, top right, on the pages and the table: newest on top, three at
  a time, and none replaces another. News goes after 8 seconds and waits while pointed at; a
  question or a problem stays until it is answered or closed (owner's choice).
- A notice never takes the keyboard focus. On the table, one with nothing to click lets clicks
  through to the card under it.
- The notice that a new version is ready waits until the player's game is over.
- The only sound is a soft chime when a question arrives (an invitation or a request to join).
  The Sounds switch on the Account page turns it off for that browser.
- A player's picture that fails to load shows a grey outline, never a broken-image sign, and
  tries again by itself: after 1, 2, 4 and 8 seconds, then every 30, and at once when the page
  reconnects or is looked at again.
- Outside the game, a title stands alone: no explanation or count beside or under it. The one
  exception is the chat's unread count (owner's choice).
- A page draws what it read last time at once and reads again behind it (`useKept`); kept data
  belongs to one signed-in person, lives in memory only and goes at sign-out. What a page reads
  on opening is listed once, in `early/earlyPages.ts`, and starts beside the sign-in check: a
  new page, or a new opening read, is added there.
- A page does no repeated work while its tab is hidden: use `everyWhileShown`, and `useMinute`
  for words that move with the clock ("Last seen", "Away"), never `Date.now()` while drawing.
  Admin reads only its open section, not every list.
- The Lobby's Online and Offline groups are always open, and a player who can't be invited shows
  a word ("In a game") or nothing, never a greyed button (owner's choice).
- Account fits 1920x1080 without scrolling.
- The pages share one frame (`main.pa-frame`): the title and the first box sit at the same
  height on the Lobby, the Hall of Champions, Deck Depot, Account and Admin, so nothing jumps
  when you switch pages. The Lobby, the Hall and Deck Depot fill the window inside 20 px sides,
  with no maximum width; Account (1,400 px) and Admin (1,800 px) are centred (owner's choice).
- The scrollbar's place is always kept, so a page that scrolls is as wide as one that does not.
  On the Hall, in a window 1,100 px wide or more, the app element scrolls and not the window:
  anything that reads or keeps the scroll position must handle both.
- The page bar stays locked at the top of every page that has the page frame, with a soft shadow
  only while the page is scrolled; the game screen, `/watch` and the sign-in pages do not lock
  it (owner's choice). Whatever is scrolled to or reached with Tab must stop below the bar: the
  bar's measured height is `--pa-bar-height`, used as the scroll padding.
- A button's label stays on one line, uncut, with room for it to be 20% wider (owner's choice).
  The browser tests measure this with `expectOneLine` (`frontend/e2e/oneLine.ts`); use it for a
  new long label.
- Two stand-in avatars are never mixed up: a player who has chosen none gets the owner's picture
  (`no-avatar.webp`), and the grey outline (`default.svg`) shows only while a chosen picture is
  still loading (owner's choice).
- The notice that an update is coming has no close mark and never fades: it stays until the
  update hold ends (owner's choice).
- Every window on a page uses `usePageWindow`: the focus goes into it, Tab stays in it, Escape
  closes it, and the focus returns to what opened it. A row of tabs, a set of choices or a menu
  uses `arrowKeys`. The game's own windows use `GameWindow` and `focusHold.ts` instead, where
  the window itself takes the focus and not a button, because a focused button would take Enter
  and Space from the act button and Peek.
- After an Admin action the open section's list and the numbers are read again before the page
  says how it went, reads begun before the action are dropped, and the other sections' kept
  lists are forgotten. The page never shows the old list as if it were the new one (owner's
  choice).
- Only timers that refresh what is on screen stop in a hidden tab. Clocks that decide something
  keep running: going away, the lobby connection's beat, the game connection's silence check.
- An answer that names a person carries their avatar, and the page passes it to `learnAvatars`,
  so the right face is there at the first draw. A person whose avatar is not known has the
  default face, never an empty circle (owner's choice).

## How the standards are checked (Gate 9; Decisions 66-68, 80, 93)

Not a look: the records that prove the six standards hold.

1. **Every behaviour group (Decision 66):** "All 389 groups": every behaviour group in
   `register/behaviour-groups.json` is checked by machine and one card from each is seen on
   screen, with a screenshot, before the Gate 10 play-through. A group with no question, target,
   cost or click may be seen through a recorded Lab board replayed into the real game page,
   labelled "replay"; every other group gets a live real-click game; test games may put chosen
   cards onto the battlefield before turn 1, behind the test-deal switch only (Decision 67). The
   Lab may fix die rolls and random picks in test games only (Decision 93, spec 0219). **The nine
   replay groups with a target or cost reshot live (Decision 98 S3 A):** "the nine Gate 9 groups
   seen by replay although they have a target or cost ... are reshot in live games" (with BG-125 and
   BG-177, whose cost is clicked). Since spec 0226 `scripts/card-groups/evidence.py` also reads each
   group's recipe, so a replay of a group whose own card targets, answers a question, activates an
   ability or is plotted fails the check.
2. **The component catalog (Decisions 66 and 68, Canvas 22, spec 0198):** `/dev/catalog` draws every
   on-screen piece with the game's own components, each with its "meets its standard" box read from
   the compliance matrix (`register/compliance-matrix.json`), never typed into the page. Since spec
   0224, a test fails a game window with no catalog entry (`catalog/catalogWindows.test.ts`); since spec
   0263 (Decision 129 Q6 A) with no exception, the Deal, Sector, Sprocket and Dungeon windows having joined.
3. **AGENTS rules (Decision 80, "Add all three", spec 0209):** Standard 5 is AGENTS UI-013, Standard 6
   UI-014, and Magic rules fidelity ARCH-007, each with its gate.
