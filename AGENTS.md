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

SIBLING PROJECT  (read only, permanently separate)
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

**Approved feature specs:** 0117 approved 2026-11-23 (Phase 11 P11-D4), built (on main, 3ab2135f); 0118 approved 2026-11-25 (owner), built (on main, af8c2ebe); 0119 approved 2026-11-26 (owner), built (on main); 0120 approved 2026-11-26 (owner), Amendments 1-2 2026-11-27, built (on main); 0121 approved 2026-11-27 (owner), built (on main, d452a56a); 0122 approved 2026-11-27 (owner), built; 0123 approved 2026-11-27 (owner, Phase 11 P11-A2 and A3), built; 0124 approved 2026-11-27 (owner, Phase 11 P11-A4 and A5), built; 0125 approved 2026-11-27 (owner, by prompt; Phase 11 P11-A6), built; 0126 approved 2026-11-28 (owner, by prompt; Phase 11 B3), built; 0127 approved 2026-11-29 (owner, by prompt; Phase 11, doc audit pass 14), built; 0128 approved 2026-11-29 (owner, by prompt, Option B; Phase 11, follows 0127), built. 0129 approved 2026-11-29 (owner, by prompt; Forge 2.0.16, GitHub issue #2), released in 1.78.0. 0130 approved 2026-12-01 (owner, by prompt; platform refresh, ten steps), all ten steps built and released in 1.79.0 (the live PostgreSQL 18.7 move done with the owner 2026-12-02); its Later item, the server's Java 25 bytecode, not built. 0131 approved 2026-12-02 (owner, by prompt; eslint-plugin-react-hooks 7.1.1 with the two 5.x rules, the 13 minor React risks, the "Yes to all" blink), released in 1.79.0. 0132-0139 approved 2026-12-03 (owner, by prompt; the pages outside the game: one style, Lobby, Hall layout, badges and records, game numbers, Deck Depot, Account, Admin; bound by Phase 11's limits, 0132); all eight built and released in 1.81.0. 0140 approved 2026-12-03 (owner, by prompt; page fixes after 1.81.0), released in 1.82.0. 0141 and 0142 approved 2026-12-03 (owner, by prompt; the Hall round two, and the Belt's three days with two-month seasons), both released in 1.82.0. 0143 and 0144 approved 2026-12-04 (owner, by prompt; Admin's Last seen, then one Last seen wording everywhere with a kept last-seen time), both released in 1.82.1. 0145 and 0146 approved 2026-12-04 (owner, by prompt; page fixes on the Hall, Deck Depot, Account and Admin; "Update coming": releases only, an automatic hold, a 2-hour wait on stop), both released in 1.83.0. 0147 approved 2026-12-04 (owner, by prompt; the Deck Builder sends WebP close-ups at quality 90, both halves built by the Deck Builder chat), Arena's half released in 1.83.0. 0148 approved 2026-12-04 (owner, by prompt; email the administrators each new report in full), released in 1.84.0. 0149 approved 2026-12-04 (owner, by prompt; the Hall's leaderboard full width with the Records box below it), released in 1.84.0. 0150 approved 2026-12-04 (owner, by prompt; pre-Phase 12 battlefield placement: D+F with tokens by the lands, Normal + Compact 75%), released in 1.85.0. 0151 approved 2026-12-04 (owner, by prompt; titles in title case, the owner's picture as the default avatar), released in 1.85.0. 0152 approved 2026-12-05 (owner, by prompt; faster testing: local preflight, 12 CI game machines, touched-only speed comparisons, match-speed budgets re-measured and enforced; Amendment 1 2026-12-05: the Lab dealt by time, page specs on two machines, game specs on eleven; Amendment 2 2026-12-05: server tests on two machines with the Lab timings after part 1, 20 jobs), released in 1.86.0. 0153 approved 2026-12-05 (owner, by prompt; "An update is coming" as the standard notice on every page until the update is done), released in 1.86.0. 0154 approved 2026-12-05 (owner, by prompt; sign in with an email address, usernames removed, display names unique), released in 1.86.0. 0155 approved 2026-12-05 (owner, by prompt; a Discord voice channel for each table; talking ring dropped and First time? line kept 2026-12-06; Amendment 1 2026-12-06: the settings in Admin's Discord box), released in 1.87.0 (owner's real-server check passed 2026-12-06). 0156 approved 2026-12-06 (owner, by prompt; Link Discord on the Account page, the Client Secret in Admin's Discord box, and Join voice at your own table moving a linked player from Lobby voice into the table's voice, only after their click, and back to Lobby when they leave), released in 1.88.0. 0157 approved 2026-12-06 (owner, by prompt; Voice Chat and Chat badges and words, JOIN ROOM VOICE CHAT, OPEN HALL OF CHAMPIONS, hourglass B, every button label on one line), released in 1.88.0. 0158 approved 2026-12-06 (owner, by prompt; the chat is kept -- the lobby's last 100 messages, a game's while it exists -- edit and delete your own messages, administrators delete any they can see, compact rows), released in 1.88.0. 0159 approved 2026-12-06 (owner, by prompt, option A; the room-name box and OPEN A ROOM move into the Open Rooms panel's title row, "Lobby" alone), released in 1.88.1. 0160 approved 2026-12-07 (owner, by prompt; one page frame: the five pages' titles and first boxes at one place, 24 px from the top and 32 px from each side, Account and Admin keeping their widths from the same left edge, the scrollbar's place always kept), released in 1.89.0; Amendment 1 2026-12-07 (owner, by prompt: the Lobby, Hall and Deck Depot back to 20 px sides with no width stop, Account and Admin centred), released in 1.89.1. 0161 approved 2026-12-07 (owner, by prompt: "Two steps", "Keep 30 days", "Everything needs to be webp format"; step 1 of 2: the server keeps WebP card pictures only, a one-time background job converts those stored before and keeps the old files 30 days, a PNG or JPEG that arrives is kept as WebP, WebP art crops accepted with `cropFormats` in the deck rules), released in 1.89.0. 0162 approved 2026-12-07 (owner, by prompt, "Add the choice"; trample over planeswalkers: "Change split" also when unblocked, the planeswalker in the split, asked once), released in 1.89.0. 0163 approved 2026-12-07 (owner, by prompt, option B "Nothing moves"; lands never move in combat: with no middle line, the noncreatures keep the front line's right end at Normal size), released in 1.89.0. 0164 approved 2026-12-07 (owner, by prompt, "B for both sides"; creatures that stay home step aside: in combat the lands keep their lines and the creatures not attacking or blocking stand at the front line's right end, attacking and defending alike), released in 1.89.1. 0165 approved 2026-12-07 (owner, by prompt: "Message A", "Refuse, same message"; step 2 of 0161: the deck rules list WebP only, a deck with any PNG or JPEG card picture or art crop is refused whole in one sentence asking for Deck Builder 1.4.9 or later, spec 0161's one-time job, its Admin row and the conversion on arrival removed), released in 1.90.0. 0166 approved 2026-12-07 (owner, by prompt, "Lock it on every page"; the page bar stays locked at the top of the Lobby, Hall of Champions, Deck Depot, Account and Admin while the page scrolls, with a soft shadow under it while scrolled), released in 1.90.0. 0167 approved 2026-12-07 (owner, by prompt, "B: Hall-size badges"; Account's Your Season badges at the Hall's own 22 px size, every badge still shown, so all 48 fit two lines and the page fits 1920x1080), released in 1.90.0. 0168 approved 2026-12-07 (owner, by prompt; one size standard for player pictures and deck icons: XS 28, S 40, M 56, L 80, XL 120, the picture itself, rank rings outside it, game-screen faces 56 / 40 at 1920x1080 growing with the table, the stack's "cast by" S 40 and every edge outside the picture, both by prompt the same day; AGENTS UI-008), released in 1.91.0. 0169 approved 2026-12-09 (owner, by prompt; Phase 12 Canvas 3, the first bug batch B1-B7), released in 1.92.0; Amendment 1 2026-12-09 (owner, by prompt, Canvas 5 C: the choose-one bubble says what the card says). Done in 1.1.0: 0001, 0002, 0003, 0005 (0004 dropped); in 1.2.0: 0006, 0007, 0008; in 1.3.0: 0009, 0010, 0011, 0012; in 1.4.0: 0013; in 1.5.0: 0014; in 1.6.0: 0015; in 1.7.0: 0016; in 1.8.0: 0017, 0018; in 1.9.0: 0019, 0020; in 1.10.0: 0021; in 1.11.0: 0022; in 1.12.0: 0025; in 1.13.0: 0023, 0024; in 1.15.0: 0026, 0027; in 1.16.0: 0028, 0029, 0030, 0031, 0032; in 1.17.0: 0033 (and 0031 Amendment 1); in 1.18.0: 0034, 0035; in 1.19.0: 0036, 0037; in 1.20.0: 0038; in 1.21.0: 0039; in 1.22.0: 0040; in 1.24.0: 0041, 0042, 0043; in 1.25.0: 0044, 0045, 0046, 0047; in 1.27.0: 0048, 0049; in 1.28.0: 0051; in 1.29.0: 0050; in 1.30.0: 0052; in 1.32.0: 0053; in 1.37.0: 0054; in 1.46.0: 0055, 0056, 0057; in 1.49.0: 0058, 0059; in 1.50.0: 0060; in 1.51.0: 0061, 0063, 0065; in 1.52.0: 0062, 0064; in 1.54.0: 0066; in 1.55.0: 0067, 0068; in 1.56.0: 0069, 0070; in 1.57.0: 0071, 0072; in 1.58.0: 0073; in 1.59.0: 0074; in 1.60.0: 0075; in 1.61.0: 0076; in 1.62.0: 0077; in 1.63.0: 0078; in 1.64.0: 0079; in 1.65.0: 0080; in 1.66.0: 0081; in 1.67.0: 0082; in 1.68.0: 0083, 0084; in 1.69.0: 0085, 0086; in 1.70.0: 0087, 0088, 0089, 0090, 0091; in 1.71.0: 0092, 0093, 0094, 0095, 0096, 0097, 0098; in 1.72.0: 0099; in 1.73.0: 0100, 0101, 0102, 0103; in 1.74.0: 0104, 0105, 0106, 0107; in 1.75.0: 0108, 0109, 0110, 0111, 0112, 0113, 0114, 0115; in 1.76.0: 0116; in 1.77.0: 0117-0128; in 1.78.0: 0129; in 1.79.0: 0130, 0131. 0170 approved 2026-12-09 (owner, by prompt; Phase 12 Gate 4, Canvas 4, Standard 1: one layer list, arrows over every card, chat on top, one-key-one-owner), built. 0171 approved 2026-12-10 (owner, by prompt; Phase 12 Gate 3, Canvas 6 A + Canvas 7 magenta, Standard 2: one window family in today's green, one colour one meaning), built. 0172 approved 2026-12-10 (owner, by prompt; Phase 12 Gate 5, Decisions 23 and 29-34, Standard 3: the reports column, short target windows, one copies window, one word list with AGENTS UI-011, the failed game's words and record), built. 0173 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 6, Decisions 35, 39, 41 D7, 43 and 44, Standard 4 step 1: every window points at its card with AGENTS UI-012, the waiting player's line names the decision's subject with a ring on it, the action button never says "Your choice is on the battlefield"), released in 1.96.0. 0174 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 7a, Canvas 11 E0, Decisions 45-48, Standard 5 step 1: the casting card and the stack's five plain bugs), released in 1.97.0. 0175 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 6, Decisions 36, 37, 39 and 44, Standard 4 step 2: the gold gem on picked cards with "1 of 2", take-back, one click for one pick and a gold Done for several, one "no" and Cancel only where legal), released in 1.97.0. 0176 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 6, Decisions 36, 37, 38, 40, 41, 44 and 53, Standard 4 step 3: a wrong click shakes and says why, Enter and Esc with no number keys, take-back of a chosen target, a "may" asked once as it resolves, truthful Cancel words, Done at the count for the other one-at-a-time questions, gems on combat choices and search trays), released in 1.97.0. 0177 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 6, Decisions 38, 39 and 42, Standard 4 step 4: ordering by clicking pictures with gold gems, damage dealt by clicking with orange damage gems, attackers and blockers private until sent, the wrong-click note clear of gems, "Two targets chosen" at the count), released in 1.97.0. 0179 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 7a, Decisions 45-48, Standard 5 step 2: one card, one journey; no fades; their back turns in place), released in 1.97.0. 0178 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 7, Decisions 49-52, Standard 6 step 1: sigils on cards -- one picture family, rims by group never gold, never under 20 px, a fixed order in the left column with a "+N" fold, a note when pointed at, attacking / blocking / tapped as state sigils, no word across a card, haste on the turn it matters), released in 1.97.0. 0180 approved 2026-12-11 (owner, by prompt, "A: no engine change"; Phase 12 Decisions 54 and 55: Cancel at a spell's first "Choose one", built in the worker with no Forge patch, back to the hand with nothing spent; modal triggers, an opponent's pick, spells cast by an effect, "choose up to" spells and later picks unchanged), released in 1.97.0. 0183 approved 2026-12-11 (owner, by prompt; Phase 12 Decision 54, "Both": take back one permanent tapped for mana while paying, by clicking it, with no Forge patch, and a reason at the card where it can't be; with two fixes: every legal mode a button, the Cancel's whole sentence), released in 1.97.0. 0182 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 7, Decision 50 D3 and D4, Standard 6 step (b): a plain "+" corner on given abilities, pointing lights the attachment's tab or the source card and a tab lights what it gives, the worker's `givenBy` from Forge's own records (never guessed, hidden cards never named, only on change), the current size only with damage in orange ("7/5"), rare counter kinds as a word, a battle's defense in its bottom bar, one keyword counter shown once), released in 1.97.0. 0181 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 7a, Decisions 45-48, Standard 5 step 3: the readable pile, theirs magenta, the plaque), released in 1.97.0. 0181b 2026-12-11 (a fix within 0181's owner approval, Decisions 46-48, found in review: the plaque at reading size, clear of arrows and agreeing with the act button; every stack number seen; the resting ring inside the card's corner), released in 1.97.0. 0187 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 7, Decision 50 D5 and Decision 49 D7/D8, Standard 6 step (c): the close-up as one page of fixed sections, one item per line -- Power and toughness with a total and damage on its own orange line, printed and given abilities with source and how long, counters with the rewritten source sentence, each attached card and the pair with a picture and what it gives, the sigils on the card, the owner, Turn over -- from the worker's `pt` (Forge's own parts, makers recorded as they resolve, never guessed, only on change) and the server's `backArt`), released in 1.97.0. 0184 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 7a, Decisions 46 E5 A and 47 E7 b, Standard 5 step 4: the same card leaves the stack -- resolved, countered or landing on the table, solid, no swap -- and an activated ability paid like a spell at 1.5 times), released in 1.97.0. 0185 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 7, Decision 50 D6, Standard 6 step (d): player sigils on the plate -- an ice shield for can't be targeted, a lock for can't lose, an ice heart for life can't change while it lasts, the crown as today -- each explaining itself when pointed at, and the tray list as the key with the card and how long; the worker sends the player states, the card only when the game links it and it is public), released in 1.97.0. 0186 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 7, Decisions 49-52, Standard 6 step (e): the states the game did not send -- can't / must, goaded, detained, doesn't untap, exerted, borrowed with its owner and how long (D8c, sigil only), monstrous, renowned, suspected, saddled, Class level, a chosen colour / type, leaves at end of turn, a face-down ward -- as sigils, sent only on change; the blue block clasp (D8b) replacing the shield-and-swords marks), released in 1.97.0. 0188 approved 2026-12-11 (owner, by prompt, Canvas 14 "A: blue tether"; Phase 12 Decision 56: the block clasp becomes a blue tether -- a short blue line from the foot of each blocker to one small blue shield just above its attacker, never over a card's name, for one, two or three blockers on either side; a wider gap during blocks, 28 px, approved by the owner by prompt the same day; replaces 0186's clasp), released in 1.98.0. 0189 approved 2026-12-11 (owner, by prompt, Canvas 15 A, Canvas 16 A, Canvas 17 A's pace with B's breathing; Phase 12 Decisions 57-61: the ring while the other player chooses is magenta, with none on their stack card or the card they are casting; no whose-only line on a stack card; "Wait for your turn to act" / "This card can't do anything right now" when a clicked card can't do anything and the game gives no reason; the choosable life shield glows in its own shape and swells, no box; no dotted thread from a stack card to its source, which lights in its owner's colour when pointed at; with the fix keeping the close-up picture's card shape), released in 1.99.0. 0190 approved 2026-12-11 (owner, by prompt, Canvas 18 "D: pointer above" and "Always, front card"; Phase 12 Decision 62: no beam from a stack card to its target -- the target wears a small glowing arrow bobbing above it and a thin outline, gold yours and magenta theirs, on the front stack card's targets and a lower card's while pointed at, above a player's life shield, gold on the targets you choose; replaces spec 0088's corners and spec 0069's stack beams), released in 1.99.0. 0191 approved 2026-12-11 (owner, by prompt, Canvas 19 B and "get rid of the X's"; Phase 12 Decision 63: the report column 440 px wide at 1920 x 1080, its sentences in the 16 px reading text, no small picture on a folded line, the cards centred, no × on any report -- CLOSE closes the column), released in 1.99.0. 0192 approved 2026-12-11 (owner, by prompt, Canvas 21 v2 "A, darken the purple a little more"; Phase 12 Decision 64: the other player's colour is dark red, their words a lighter red that reads on a dark window; something you lose is dark violet -- sacrifice and discard picks, the Discard act button, an empty library, the can't / must sigil rims), released in 1.99.0. 0193 approved 2026-12-11 (owner, by prompt, Canvas 20 v2 "Pair 1", "Build it"; Phase 12 Decision 65: every sigil a cut-corner tile with a silver frame whose rim light is its group's colour -- ice, orange, the lose violet, bone; blocking blue -- never gold or theirs, a raised ivory emblem with no ring, the simple tile on cards with the emblem 80% and the full tile in the close-up and the note; protection the ivory shield holding its mana symbol, hexproof H1, ward W1), released in 1.99.0. 0196 approved with Phase 12 Standard 6 (Decisions 49-52 and 65, the sigil sheet's "Chosen colour, type or name"; found open at Gate 9, Decision 66): a chosen card name on the chosen sigil and in the close-up, which now lists every state sigil, released in 1.100.0. 0197 approved 2026-12-13 (owner, by prompt, Canvas 23 "All four as sigils" and "A: a helm sigil"; Phase 12 Decision 69): Case solved, exhaust or power-up used (one battery per card, per game), harnessed and a battle's protector as bone sigils with close-up lines, released in 1.100.0. 0194 2026-12-13 (a fix for a regression found by Phase 12 Gate 9's speed comparison, under Phase 11's binding efficiency rules and Decision 66's Gate 9 evidence; no new look: an idle game screen draws nothing -- the repaint measure asks the host every run, waits for the quiet to hold and beats as the server does, and an idle stretch with a looping animation fails it), released in 1.100.0. 0195 approved 2026-12-13 (owner, by prompt, "Yes, test-only"; Phase 12 Decision 67: test games may put chosen cards onto the battlefield before turn 1, behind spec 0098's `--lab-deal` / `PROXIC_TEST_DEALS` locks, no Forge patch), released in 1.101.0. 0198 approved with Phase 12 Decisions 66 and 68 (owner, by prompt, Canvas 22): the component catalog `/dev/catalog` and the compliance matrix, released in 1.101.0. 0199 approved 2026-12-14 (owner; Phase 12 Gate 9 defect B1-D1, worker only, no new look, released on its own): Specialize asks its colour through the existing colour window instead of ending the game, released in 1.101.0. 0200 approved 2026-12-14 (owner; Phase 12 Gate 9 defect B5-D1, worker only, invisible except that the leak stops, released together with 0199): cards exiled face down and given back to a hand (Bottled Cloister, Necropotence) are no longer named to the other player in the report window or the play log, released in 1.101.0. 0201 approved 2026-12-14 (owner, by prompt; Phase 12 Decision 71, Canvas 26 A; Gate 9 defect G9-B2-D03, released together with 0199 and 0200): Pain's Reward's starting bid has no Pass while the spell resolves (a pass ended the game), reads "Your starting bid" with the card's own words, opens at 0 and confirms "Bid N life"; topping the bid stays optional, released in 1.101.0. 0202 approved 2026-12-14 (owner, by prompt, Canvas 24 "A: \"is choosing\""; Phase 12 Decision 70, Gate 9 defect G9-B3-D01, frontend only, no new look): while a resolving spell or ability asks its question, the stack plaque's second line reads "You are choosing" on the chooser's screen and "<name> is choosing" on the other, from the server's asking message instead of the priority seat, released in 1.101.0. 0203 approved 2026-12-14 (owner, by prompt; Phase 12 Decision 72, Canvas 25 v2 "A: under the Bears", and Decision 73's first bullet, Canvas 27 v1 A; Gate 9 defects B4-D3 and G9-B2-D06, no engine patch): an attack or block tax names its source (from-line, corner picture, the source lit, "Pay {2} for Grizzly Bears to attack", "Don't attack with Grizzly Bears", the coins at the creature's foot, no ABILITY card), and paying for an opponent's "unless" says what it is for ("Pay {2} for Giant Growth?", the asking spell's sentence, "Don't pay / Giant Growth is countered."), released in 1.101.0. 0204 approved 2026-12-14 (owner, by prompt; Phase 12 Decision 73's second and third bullets, Canvases 28 A and 29 A v1; Gate 9 defects G9-B2-D01 and G9-B2-D05, no engine patch): an optional extra cost paid any number of times (Taste of Paradise, the Adversaries, Primitive Justice) reads "Pay the extra cost how many times?" with the card's own line, opens at 0 with "Cast Taste of Paradise", then "Pay it once" / "Pay it twice", each count priced by the worker (`counts: "extra"`), Pass kept, real X spells unchanged; a clash's top or bottom reads "Clash: top or bottom?" and "<card>: both players saw these cards" with the game's own line (`arrange.clash`), released in 1.102.0. 0206 approved 2026-12-14 (owner, by prompt, "Rules & choices (2)"; Phase 12 Gate 9 defects B4-D4 and G9-B2-D02, no new look, no engine patch): a "must choose a Flagbearer if able" rule (Standard Bearer) offers only the targets the engine's own filter allows, a click on another says "You must choose Standard Bearer if you can.", and a target list the engine still refuses is told at the act button instead of dropped; "a source of your choice" (Harm's Way) never offers the engine's "--PERMANENTS:--" list headings, released in 1.102.0. 0205 approved 2026-12-14 (owner, by prompt, "Wrong words (4)" and "Windows & marks (2)"; Phase 12 Gate 9 defects B4-D2, B5-D3, B5-D2, G9-B2-D04, B4-D1 and the Petals of Insight observation; no new look, no engine patch): "Remove a counter from Boot Nipper." with its space, a Room with both doors locked named as the Room (never "Face-down"; real face-down cards still hidden), no "CARDNAME" or "NICKNAME" in player text (one helper, and check-wording's Lab-wide `placeholder` and `glued` rules), the put-back report says "on the bottom of" or "shuffled ... into", a lifted tray never runs off the screen and "Choose a type" is A to Z, a dashed or blitzed creature wears its hourglass (the engine's earlier "AtEOT" mark had hidden the dash; each state now read on its own), released in 1.102.0. 0209 approved 2026-12-15 (owner, by prompt, "Add all three"; Phase 12 Decision 80): AGENTS UI-013 (casting a card and the stack, Standard 5), UI-014 (card information and the sigils, Standard 6) and ARCH-007 (Magic rules fidelity), each with its gate -- `ci/check-stack-fades.mjs`, `ci/check-sigils.mjs` and `scripts/check-rules-fidelity.py` in CI's checks job, beside the spec tests the rules name -- released in 1.103.0. 0207 approved 2026-12-15 (owner, by prompt; Phase 12 Decisions 74, 75 (Arena half) and 76, Canvases 30 A and 31 c31-pic A / c31-window A / c31-sigil B; no engine patch): a trigger's words never carry the engine's bracketed note ("[Number Attackers: ...]"), cut where the words are made and checked by `check-wording.py`'s `note` rule; a card that specialized, flipped or was turned face up is the other player's standard report window ("Skanos, Dragon Vassal specialized into Skanos, White Dragon Vassal.", the new card, the chosen colour's plate, no tag), the player who did it gets none; a Specialize face's picture sent in a deck is worn with no Arena change (Deck Builder brief written); released in 1.103.0. 0208 approved 2026-12-15 (owner, by prompt, Phase 12 Decision 81 "make all 17 work + A", Canvas 32 v2 C, and Decision 79 "Prove it, then decide"; worker, test switch and one page line, no new look, no engine patch): the 17 cost forms that ended the game are asked as the engine's own screen asks them -- the top of a library as a yes or no ("Exile the top ten cards of your library?", "Exile ten"), a single graveyard you choose, the topmost black cards with nothing asked, totals counted as you pick with Done only once reached and a card past an exact total refused with the reason, shared card type, different names, same name, Jotun Grunt's upkeep with its cards required once a graveyard is chosen -- and a cost still unbuilt on a player's own spell or ability is taken back and refunded with the report "Proxic can't do this yet: ... Nothing happened, and your {W}{W} is back." to that player alone (an effect's or trigger's cost still fails loudly); RD-001 reproduced in the Lab (`check-cost-forms.py rd-001`), a Forge patch proposal to the owner, released in 1.103.0. 0210 approved 2026-12-15 (owner, by prompt, "Fix it in 1.103.0"; spec 0183's Decision 54 call kept after the question is gone, frontend only, no new look): a land, mana rock or mana creature tapped to pay mana never wears the numbered gold gem, only its TAP sign -- while the payment is asked, while the answer travels and after the payment ends; Convoke, Improvise and Waterbend unchanged, released in 1.103.0. 0210b approved 2026-12-15 (owner, by prompt, Phase 12 Decision 84, Canvas 33 B; frontend only, no new look): a creature or artifact tapped to help pay a cost's mana (Convoke, Improvise, Waterbend) also wears only its TAP sign and no numbered gem, the Done kept; the gem stays on targets, sacrifice, discard and "tap an untapped creature" cost picks, attackers and blockers, ordering and damage, released in 1.103.0. 0211 approved 2026-12-15 (owner, by prompt, Canvas 34 A, "Option A works but let's make sure it doesn't cover other sigils or icons"; Phase 12 Decision 85; frontend only, no new look): one grey tap sign on the top-left corner of every tapped card, however it was tapped, never over another mark and beside the gem when both are there; the middle tap sigil and the gold TAP pay sign on table cards go; AGENTS UI-014 amended, released in 1.104.0. 0212 approved 2026-12-15 (owner, by prompt, Canvas 35 A for F-A, F-B and F-D, F-C kept as it is; Phase 12 Decision 86; frontend only, no new look): the stack's plaque beside the stack's foot, level with the front card's foot, never over your bottom-right permanent, the stack, the casting card's place and pay row or the rail; the target pointer inside its table card, just under its name, never over the card above nor its own marks; the whole game screen laid out 1080 tall and drawn at screen height / 1080 (never under 1), so 3840x2160 is 1920x1080 twice as big; AGENTS UI-006 and UI-013 amended, released in 1.104.0. 0213 approved 2026-12-16 (owner, by prompt, Canvas 36 Q4-Q5 "All six, as drawn"; Phase 12 Decision 87; no Forge patch): must block (a violet sigil naming the attacker and the card), perpetual (a bone sigil naming each change), a text change as a "Changed" close-up line, speed (a plate gauge with its number), one more land each turn and no maximum hand size (plate sigils), a skipped step struck through on the turn bar with "Skipped", each read from the game's own state and naming its card only when the game links it, released in 1.105.0. 0214 approved 2026-12-16 (owner, by prompt, Canvas 36 Q2 "Sideboard later + report now"; Phase 12 Decision 88; worker only, no new look, no engine patch): a card that reaches outside the game and finds nothing (Burning Wish, Research, Mountain Mover, Wizened Arbiter) tells its own player in the standard report window, "Burning Wish found nothing: this deck has no sideboard.", and a companion in a deck tells its owner once that it can't be one; the other player is told nothing; released in 1.105.0. 0215 approved 2026-12-16 (owner, by prompt, Canvas 37: R1-R6, S1 A, S2 B, S3 A, S4 B and "Leave them out"; Phase 12 Decision 90; no Forge patch; FMT-002 amended): the optional sideboard -- up to 15 cards after `// Sideboard`, four copies across deck and sideboard, a companion one of them, kept only when something in the deck uses it (else left out, no pictures, "Sideboard left out: nothing in this deck uses it."); a Sideboard tile on your own plate only, a wish choosing in the choosing window from only what it can take, a companion offered before the opening hands and waiting face up beside its plate, {3} on a click; the other player sees neither sideboard nor wish window; released in 1.106.0. 0216 approved 2026-12-17 (owner, by prompt, Canvas 38, all four as recommended; Phase 12 Decision 91; frontend only, no engine patch): no casting or stack card goes see-through -- a stack card with nothing flying it in slides in solid, one under its own flying copy switches at once, a casting card rises solid out of the hand or its graveyard or exile tile, and a spell gone before it was shown glides, solid, to its owner's graveyard (or exile) tile, so `check-stack-fades.mjs`'s PENDING list is empty; a nearly empty library (3 or fewer) has a light violet edge and number, the full violet when empty, no gold; the combat act button is attack orange (choosing attackers) and block blue (choosing blockers), no red; the "seen" eye on a hand card is the cut-corner mark tile with a bone rim and no ring, never over another mark; AGENTS UI-013 and UI-014 amended, released in 1.106.0; 0217 approved 2026-12-15 (owner, by prompt, "Patch the engine"; Phase 12 Decision 82; Forge patch 0003, VEND-002): a declined attack or block tax gives back what was paid -- the attack taxes paid in a declaration that starts over (Propaganda, Mogg Flunkies) and the block taxes paid for a blocker that has to leave the block (Archangel of Tithes) are refunded with Forge's own ManaRefundService, `forge_patches/0003-combat-tax-refund.patch`, RD-001 fixed, Lab `check-cost-forms.py rd-001` and `rd-001-block` fail without it, released in 1.106.0. 0218 approved 2026-12-17 (owner, by prompt, Canvas 39: Q1 A, Q2 A, Q3 A, Q4 C, Q5 A, Q6 A, Q7 A; Phase 12 Decision 92; no engine patch): Unfinity's stickers -- a sticker deck is played and gets 10 of the 48 sheets from Arena at random, the game dealing 3 (FMT-002 amended, OPEN_FORMAT.md §4.2b); the sticker window with the three sheets as on paper, the name-position and keep-stickers questions, the name bar's sticker, the bone Stickers sigil, the close-up's Stickers section, the other player's report; Lab `check-stickers.py`, e2e `match-stickers.spec.ts`, released in 1.107.0. 0219 approved 2026-12-17 (owner, by prompt, "Build test dice (Recommended)"; Phase 12 Decision 93; test tooling only, no Forge patch): the Lab's deal (and the test-deal route, behind spec 0098's switch) may fix the top of a seat's Contraption and Attraction decks and the game's next die results, through the worker's `LabDice` behind Forge's public `MyRandom.setRandom`, each fixed roll checked against Forge's roll event; `scripts/check-test-switch.py` holds that only `LabDice` sets MyRandom and only `GameHost` installs it from a deal's dice; Gate 9's BG-205 and BG-291 checked and BG-183 re-verified, released in 1.107.0. 0221 approved 2026-12-17 (owner, by prompt, Canvas 40 sections 5-7: S5 A, S6 A, S7 A "now, inside Phase 12"; Phase 12 Decision 95; worker and page, no engine patch): the word leftovers reworded and "the line above" and "the table" added to `ci/check-words.mjs`, titles as questions or commands, the vague titles from the game's own question (`matchText.tsx` `askedTitle`), the attack refusal naming the card and rule (`CombatChoices` `refusalWords`), the play log in the active voice (`PlayLog` `actor`), a yes-or-no in our sentence per kind (`YesNoWords.java`; `confirmTitle` removed), "This choice" once and logged (`noLabel.ts`), missed moves in the play log (`MissedWindow` removed); closes F-WIN-03, F-WIN-04, F-WIN-06, F-WIN-09, F-WIN-16, F-WIN-17, F-WIN-20, F-WIN-22, F-WIN-24, F-WIN-25, N-1; built, released in 1.108.0; 0222 approved 2026-12-17 (owner, by prompt, Canvas 40 section 9 "A: fix all seven"; Phase 12 Decision 95 S9 A; frontend only): Tab held inside windows (`focusHold.ts`), the pointed attacker cleared when it leaves combat, marks ended by time as well as by animation (`goneAfter.ts`), the old question bar retired (`LookingWindow`, the naming window's fallback), floating mana a button that opens the status list, the window helpers in one place (`windowParts.tsx`, `PeekHint`), `/dev/board` loading `shell/app.css`; closes F-LAY-12, F-LAY-13, F-LAY-14, F-WIN-05, F-SCR-07, F-WIN-23, F-SCR-03; built, released in 1.108.0. 0220 approved 2026-12-17 (owner, by prompt, Canvas 40; Phase 12 Decision 95 S1-S4): a protection or hexproof sigil holds what it names (a colour's symbol; a claw, gear or star for creatures, artifacts, everything; `ci/check-sigils.mjs` `checkHolds`), several regeneration shields one sigil with the count, dungeons completed a map sigil with the count on the plate, and a card or token with no picture shows its name, type and rules text in the picture's place (the worker sends `rulesText`, the server drops it from every pictured card); built, released in 1.108.0. 0223 approved 2026-12-17 (owner, by prompt, Canvas 40 section 8, "B: tidy, nothing visible"; Phase 12 Decision 95 S8 B; frontend only, nothing visible changes): every shadow, time and easing curve in the battlefield's style sheets a name from one list, `frontend/src/battlefield/look-tokens.css` (one name per value, close values kept apart), with AGENTS UI-015 and its gate `ci/check-look-tokens.mjs`; the shared line icons written once (`iconPaths.ts`); the three mana looks and the painted tiles kept; closes L-16, keeps L-11 and L-14, L-15's shadows; built, released in 1.108.0. 0224 under Phase 12 Decision 95 S8 (owner, by prompt, 2026-12-17: the second analysis; its items that need no owner choice; worker words, frontend catalog and records, no engine patch): "chose", never "picked", in reveal titles and the engine's told values, sticker answers without a stray middle dot, `ci/check-words.mjs` reading every worker file by rule (UI-011 amended); six `/dev/catalog` entries with matrix rows and `catalogWindows.test.ts` failing a game window with no entry; the approved standards, context, findings closure (0 open) and release lines brought up to date; built, released in 1.108.0. 0225 approved 2026-12-17 (owner, by prompt, Canvas 41, "A: the four small fixes"; Phase 12 Decision 98 S1 A; frontend only, nothing visible changes): the middle strip mounted only on a card with a sigil for it, a name plain text unless a sticker is in it, `TableContexts` gone (its two providers in the game screen), `TapMark`, `Sigil` and `SigilTile` memoized (the tap mark takes what its clicks are made of, `cardClicks.ts`), `look-tokens.css` imported once; redraws per board change back to 1.92.0's plus the tap mark's own mount; built (on main), not released. 0227 approved 2026-12-17 (owner, by prompt, Canvas 41: S4 A, S5 A, S6 A, S7 B; Phase 12 Decision 98; frontend and test deck only, no engine patch): the pile fan's foretold, plotted and usable-from-there marks on the mark tile with the bone rim at the seen eye's size (was spec 0087's gold-rimmed square; `FanMark`, `ci/check-sigils.mjs` `checkFanMarks`, AGENTS UI-014 amended); a picture-less card's rules text at the table's size ending in "…" after the last whole word that fits, the close-up whole (`RulesWords` `fit`); the companion window asks "Use Lurrus of the Dream-Den as your companion?"; a card's question too long for a title gets a short one from its own words ("Choose a permanent card", the rest below; `matchText.tsx` `shortQuestion`), "Choose from these" only when none can be made; built (on main), not released. 0229 under Phase 12 Decision 99 (owner, by prompt, 2026-12-17: "Code-written looks + server errors", the server half; server only): one error-reply helper (`ErrorReplies.kt`) with the request id on every reply and the same codes, one sentence per situation (`ErrorWords`, 31 sentences changed), an error code on every warning and error log line (`warnCoded`/`errorCoded`), gated by `ErrorRepliesTest`; built (on main), not released.
**Approved feature specs:** 0117 approved 2026-11-23 (Phase 11 P11-D4), built (on main, 3ab2135f); 0118 approved 2026-11-25 (owner), built (on main, af8c2ebe); 0119 approved 2026-11-26 (owner), built (on main); 0120 approved 2026-11-26 (owner), Amendments 1-2 2026-11-27, built (on main); 0121 approved 2026-11-27 (owner), built (on main, d452a56a); 0122 approved 2026-11-27 (owner), built; 0123 approved 2026-11-27 (owner, Phase 11 P11-A2 and A3), built; 0124 approved 2026-11-27 (owner, Phase 11 P11-A4 and A5), built; 0125 approved 2026-11-27 (owner, by prompt; Phase 11 P11-A6), built; 0126 approved 2026-11-28 (owner, by prompt; Phase 11 B3), built; 0127 approved 2026-11-29 (owner, by prompt; Phase 11, doc audit pass 14), built; 0128 approved 2026-11-29 (owner, by prompt, Option B; Phase 11, follows 0127), built. 0129 approved 2026-11-29 (owner, by prompt; Forge 2.0.16, GitHub issue #2), released in 1.78.0. 0130 approved 2026-12-01 (owner, by prompt; platform refresh, ten steps), all ten steps built and released in 1.79.0 (the live PostgreSQL 18.7 move done with the owner 2026-12-02); its Later item, the server's Java 25 bytecode, not built. 0131 approved 2026-12-02 (owner, by prompt; eslint-plugin-react-hooks 7.1.1 with the two 5.x rules, the 13 minor React risks, the "Yes to all" blink), released in 1.79.0. 0132-0139 approved 2026-12-03 (owner, by prompt; the pages outside the game: one style, Lobby, Hall layout, badges and records, game numbers, Deck Depot, Account, Admin; bound by Phase 11's limits, 0132); all eight built and released in 1.81.0. 0140 approved 2026-12-03 (owner, by prompt; page fixes after 1.81.0), released in 1.82.0. 0141 and 0142 approved 2026-12-03 (owner, by prompt; the Hall round two, and the Belt's three days with two-month seasons), both released in 1.82.0. 0143 and 0144 approved 2026-12-04 (owner, by prompt; Admin's Last seen, then one Last seen wording everywhere with a kept last-seen time), both released in 1.82.1. 0145 and 0146 approved 2026-12-04 (owner, by prompt; page fixes on the Hall, Deck Depot, Account and Admin; "Update coming": releases only, an automatic hold, a 2-hour wait on stop), both released in 1.83.0. 0147 approved 2026-12-04 (owner, by prompt; the Deck Builder sends WebP close-ups at quality 90, both halves built by the Deck Builder chat), Arena's half released in 1.83.0. 0148 approved 2026-12-04 (owner, by prompt; email the administrators each new report in full), released in 1.84.0. 0149 approved 2026-12-04 (owner, by prompt; the Hall's leaderboard full width with the Records box below it), released in 1.84.0. 0150 approved 2026-12-04 (owner, by prompt; pre-Phase 12 battlefield placement: D+F with tokens by the lands, Normal + Compact 75%), released in 1.85.0. 0151 approved 2026-12-04 (owner, by prompt; titles in title case, the owner's picture as the default avatar), released in 1.85.0. 0152 approved 2026-12-05 (owner, by prompt; faster testing: local preflight, 12 CI game machines, touched-only speed comparisons, match-speed budgets re-measured and enforced; Amendment 1 2026-12-05: the Lab dealt by time, page specs on two machines, game specs on eleven; Amendment 2 2026-12-05: server tests on two machines with the Lab timings after part 1, 20 jobs), released in 1.86.0. 0153 approved 2026-12-05 (owner, by prompt; "An update is coming" as the standard notice on every page until the update is done), released in 1.86.0. 0154 approved 2026-12-05 (owner, by prompt; sign in with an email address, usernames removed, display names unique), released in 1.86.0. 0155 approved 2026-12-05 (owner, by prompt; a Discord voice channel for each table; talking ring dropped and First time? line kept 2026-12-06; Amendment 1 2026-12-06: the settings in Admin's Discord box), released in 1.87.0 (owner's real-server check passed 2026-12-06). 0156 approved 2026-12-06 (owner, by prompt; Link Discord on the Account page, the Client Secret in Admin's Discord box, and Join voice at your own table moving a linked player from Lobby voice into the table's voice, only after their click, and back to Lobby when they leave), released in 1.88.0. 0157 approved 2026-12-06 (owner, by prompt; Voice Chat and Chat badges and words, JOIN ROOM VOICE CHAT, OPEN HALL OF CHAMPIONS, hourglass B, every button label on one line), released in 1.88.0. 0158 approved 2026-12-06 (owner, by prompt; the chat is kept -- the lobby's last 100 messages, a game's while it exists -- edit and delete your own messages, administrators delete any they can see, compact rows), released in 1.88.0. 0159 approved 2026-12-06 (owner, by prompt, option A; the room-name box and OPEN A ROOM move into the Open Rooms panel's title row, "Lobby" alone), released in 1.88.1. 0160 approved 2026-12-07 (owner, by prompt; one page frame: the five pages' titles and first boxes at one place, 24 px from the top and 32 px from each side, Account and Admin keeping their widths from the same left edge, the scrollbar's place always kept), released in 1.89.0; Amendment 1 2026-12-07 (owner, by prompt: the Lobby, Hall and Deck Depot back to 20 px sides with no width stop, Account and Admin centred), released in 1.89.1. 0161 approved 2026-12-07 (owner, by prompt: "Two steps", "Keep 30 days", "Everything needs to be webp format"; step 1 of 2: the server keeps WebP card pictures only, a one-time background job converts those stored before and keeps the old files 30 days, a PNG or JPEG that arrives is kept as WebP, WebP art crops accepted with `cropFormats` in the deck rules), released in 1.89.0. 0162 approved 2026-12-07 (owner, by prompt, "Add the choice"; trample over planeswalkers: "Change split" also when unblocked, the planeswalker in the split, asked once), released in 1.89.0. 0163 approved 2026-12-07 (owner, by prompt, option B "Nothing moves"; lands never move in combat: with no middle line, the noncreatures keep the front line's right end at Normal size), released in 1.89.0. 0164 approved 2026-12-07 (owner, by prompt, "B for both sides"; creatures that stay home step aside: in combat the lands keep their lines and the creatures not attacking or blocking stand at the front line's right end, attacking and defending alike), released in 1.89.1. 0165 approved 2026-12-07 (owner, by prompt: "Message A", "Refuse, same message"; step 2 of 0161: the deck rules list WebP only, a deck with any PNG or JPEG card picture or art crop is refused whole in one sentence asking for Deck Builder 1.4.9 or later, spec 0161's one-time job, its Admin row and the conversion on arrival removed), released in 1.90.0. 0166 approved 2026-12-07 (owner, by prompt, "Lock it on every page"; the page bar stays locked at the top of the Lobby, Hall of Champions, Deck Depot, Account and Admin while the page scrolls, with a soft shadow under it while scrolled), released in 1.90.0. 0167 approved 2026-12-07 (owner, by prompt, "B: Hall-size badges"; Account's Your Season badges at the Hall's own 22 px size, every badge still shown, so all 48 fit two lines and the page fits 1920x1080), released in 1.90.0. 0168 approved 2026-12-07 (owner, by prompt; one size standard for player pictures and deck icons: XS 28, S 40, M 56, L 80, XL 120, the picture itself, rank rings outside it, game-screen faces 56 / 40 at 1920x1080 growing with the table, the stack's "cast by" S 40 and every edge outside the picture, both by prompt the same day; AGENTS UI-008), released in 1.91.0. 0169 approved 2026-12-09 (owner, by prompt; Phase 12 Canvas 3, the first bug batch B1-B7), released in 1.92.0; Amendment 1 2026-12-09 (owner, by prompt, Canvas 5 C: the choose-one bubble says what the card says). Done in 1.1.0: 0001, 0002, 0003, 0005 (0004 dropped); in 1.2.0: 0006, 0007, 0008; in 1.3.0: 0009, 0010, 0011, 0012; in 1.4.0: 0013; in 1.5.0: 0014; in 1.6.0: 0015; in 1.7.0: 0016; in 1.8.0: 0017, 0018; in 1.9.0: 0019, 0020; in 1.10.0: 0021; in 1.11.0: 0022; in 1.12.0: 0025; in 1.13.0: 0023, 0024; in 1.15.0: 0026, 0027; in 1.16.0: 0028, 0029, 0030, 0031, 0032; in 1.17.0: 0033 (and 0031 Amendment 1); in 1.18.0: 0034, 0035; in 1.19.0: 0036, 0037; in 1.20.0: 0038; in 1.21.0: 0039; in 1.22.0: 0040; in 1.24.0: 0041, 0042, 0043; in 1.25.0: 0044, 0045, 0046, 0047; in 1.27.0: 0048, 0049; in 1.28.0: 0051; in 1.29.0: 0050; in 1.30.0: 0052; in 1.32.0: 0053; in 1.37.0: 0054; in 1.46.0: 0055, 0056, 0057; in 1.49.0: 0058, 0059; in 1.50.0: 0060; in 1.51.0: 0061, 0063, 0065; in 1.52.0: 0062, 0064; in 1.54.0: 0066; in 1.55.0: 0067, 0068; in 1.56.0: 0069, 0070; in 1.57.0: 0071, 0072; in 1.58.0: 0073; in 1.59.0: 0074; in 1.60.0: 0075; in 1.61.0: 0076; in 1.62.0: 0077; in 1.63.0: 0078; in 1.64.0: 0079; in 1.65.0: 0080; in 1.66.0: 0081; in 1.67.0: 0082; in 1.68.0: 0083, 0084; in 1.69.0: 0085, 0086; in 1.70.0: 0087, 0088, 0089, 0090, 0091; in 1.71.0: 0092, 0093, 0094, 0095, 0096, 0097, 0098; in 1.72.0: 0099; in 1.73.0: 0100, 0101, 0102, 0103; in 1.74.0: 0104, 0105, 0106, 0107; in 1.75.0: 0108, 0109, 0110, 0111, 0112, 0113, 0114, 0115; in 1.76.0: 0116; in 1.77.0: 0117-0128; in 1.78.0: 0129; in 1.79.0: 0130, 0131. 0170 approved 2026-12-09 (owner, by prompt; Phase 12 Gate 4, Canvas 4, Standard 1: one layer list, arrows over every card, chat on top, one-key-one-owner), built. 0171 approved 2026-12-10 (owner, by prompt; Phase 12 Gate 3, Canvas 6 A + Canvas 7 magenta, Standard 2: one window family in today's green, one colour one meaning), built. 0172 approved 2026-12-10 (owner, by prompt; Phase 12 Gate 5, Decisions 23 and 29-34, Standard 3: the reports column, short target windows, one copies window, one word list with AGENTS UI-011, the failed game's words and record), built. 0173 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 6, Decisions 35, 39, 41 D7, 43 and 44, Standard 4 step 1: every window points at its card with AGENTS UI-012, the waiting player's line names the decision's subject with a ring on it, the action button never says "Your choice is on the battlefield"), released in 1.96.0. 0174 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 7a, Canvas 11 E0, Decisions 45-48, Standard 5 step 1: the casting card and the stack's five plain bugs), released in 1.97.0. 0175 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 6, Decisions 36, 37, 39 and 44, Standard 4 step 2: the gold gem on picked cards with "1 of 2", take-back, one click for one pick and a gold Done for several, one "no" and Cancel only where legal), released in 1.97.0. 0176 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 6, Decisions 36, 37, 38, 40, 41, 44 and 53, Standard 4 step 3: a wrong click shakes and says why, Enter and Esc with no number keys, take-back of a chosen target, a "may" asked once as it resolves, truthful Cancel words, Done at the count for the other one-at-a-time questions, gems on combat choices and search trays), released in 1.97.0. 0177 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 6, Decisions 38, 39 and 42, Standard 4 step 4: ordering by clicking pictures with gold gems, damage dealt by clicking with orange damage gems, attackers and blockers private until sent, the wrong-click note clear of gems, "Two targets chosen" at the count), released in 1.97.0. 0179 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 7a, Decisions 45-48, Standard 5 step 2: one card, one journey; no fades; their back turns in place), released in 1.97.0. 0178 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 7, Decisions 49-52, Standard 6 step 1: sigils on cards -- one picture family, rims by group never gold, never under 20 px, a fixed order in the left column with a "+N" fold, a note when pointed at, attacking / blocking / tapped as state sigils, no word across a card, haste on the turn it matters), released in 1.97.0. 0180 approved 2026-12-11 (owner, by prompt, "A: no engine change"; Phase 12 Decisions 54 and 55: Cancel at a spell's first "Choose one", built in the worker with no Forge patch, back to the hand with nothing spent; modal triggers, an opponent's pick, spells cast by an effect, "choose up to" spells and later picks unchanged), released in 1.97.0. 0183 approved 2026-12-11 (owner, by prompt; Phase 12 Decision 54, "Both": take back one permanent tapped for mana while paying, by clicking it, with no Forge patch, and a reason at the card where it can't be; with two fixes: every legal mode a button, the Cancel's whole sentence), released in 1.97.0. 0182 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 7, Decision 50 D3 and D4, Standard 6 step (b): a plain "+" corner on given abilities, pointing lights the attachment's tab or the source card and a tab lights what it gives, the worker's `givenBy` from Forge's own records (never guessed, hidden cards never named, only on change), the current size only with damage in orange ("7/5"), rare counter kinds as a word, a battle's defense in its bottom bar, one keyword counter shown once), released in 1.97.0. 0181 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 7a, Decisions 45-48, Standard 5 step 3: the readable pile, theirs magenta, the plaque), released in 1.97.0. 0181b 2026-12-11 (a fix within 0181's owner approval, Decisions 46-48, found in review: the plaque at reading size, clear of arrows and agreeing with the act button; every stack number seen; the resting ring inside the card's corner), released in 1.97.0. 0187 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 7, Decision 50 D5 and Decision 49 D7/D8, Standard 6 step (c): the close-up as one page of fixed sections, one item per line -- Power and toughness with a total and damage on its own orange line, printed and given abilities with source and how long, counters with the rewritten source sentence, each attached card and the pair with a picture and what it gives, the sigils on the card, the owner, Turn over -- from the worker's `pt` (Forge's own parts, makers recorded as they resolve, never guessed, only on change) and the server's `backArt`), released in 1.97.0. 0184 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 7a, Decisions 46 E5 A and 47 E7 b, Standard 5 step 4: the same card leaves the stack -- resolved, countered or landing on the table, solid, no swap -- and an activated ability paid like a spell at 1.5 times), released in 1.97.0. 0185 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 7, Decision 50 D6, Standard 6 step (d): player sigils on the plate -- an ice shield for can't be targeted, a lock for can't lose, an ice heart for life can't change while it lasts, the crown as today -- each explaining itself when pointed at, and the tray list as the key with the card and how long; the worker sends the player states, the card only when the game links it and it is public), released in 1.97.0. 0186 approved 2026-12-11 (owner, by prompt; Phase 12 Gate 7, Decisions 49-52, Standard 6 step (e): the states the game did not send -- can't / must, goaded, detained, doesn't untap, exerted, borrowed with its owner and how long (D8c, sigil only), monstrous, renowned, suspected, saddled, Class level, a chosen colour / type, leaves at end of turn, a face-down ward -- as sigils, sent only on change; the blue block clasp (D8b) replacing the shield-and-swords marks), released in 1.97.0. 0188 approved 2026-12-11 (owner, by prompt, Canvas 14 "A: blue tether"; Phase 12 Decision 56: the block clasp becomes a blue tether -- a short blue line from the foot of each blocker to one small blue shield just above its attacker, never over a card's name, for one, two or three blockers on either side; a wider gap during blocks, 28 px, approved by the owner by prompt the same day; replaces 0186's clasp), released in 1.98.0. 0189 approved 2026-12-11 (owner, by prompt, Canvas 15 A, Canvas 16 A, Canvas 17 A's pace with B's breathing; Phase 12 Decisions 57-61: the ring while the other player chooses is magenta, with none on their stack card or the card they are casting; no whose-only line on a stack card; "Wait for your turn to act" / "This card can't do anything right now" when a clicked card can't do anything and the game gives no reason; the choosable life shield glows in its own shape and swells, no box; no dotted thread from a stack card to its source, which lights in its owner's colour when pointed at; with the fix keeping the close-up picture's card shape), released in 1.99.0. 0190 approved 2026-12-11 (owner, by prompt, Canvas 18 "D: pointer above" and "Always, front card"; Phase 12 Decision 62: no beam from a stack card to its target -- the target wears a small glowing arrow bobbing above it and a thin outline, gold yours and magenta theirs, on the front stack card's targets and a lower card's while pointed at, above a player's life shield, gold on the targets you choose; replaces spec 0088's corners and spec 0069's stack beams), released in 1.99.0. 0191 approved 2026-12-11 (owner, by prompt, Canvas 19 B and "get rid of the X's"; Phase 12 Decision 63: the report column 440 px wide at 1920 x 1080, its sentences in the 16 px reading text, no small picture on a folded line, the cards centred, no × on any report -- CLOSE closes the column), released in 1.99.0. 0192 approved 2026-12-11 (owner, by prompt, Canvas 21 v2 "A, darken the purple a little more"; Phase 12 Decision 64: the other player's colour is dark red, their words a lighter red that reads on a dark window; something you lose is dark violet -- sacrifice and discard picks, the Discard act button, an empty library, the can't / must sigil rims), released in 1.99.0. 0193 approved 2026-12-11 (owner, by prompt, Canvas 20 v2 "Pair 1", "Build it"; Phase 12 Decision 65: every sigil a cut-corner tile with a silver frame whose rim light is its group's colour -- ice, orange, the lose violet, bone; blocking blue -- never gold or theirs, a raised ivory emblem with no ring, the simple tile on cards with the emblem 80% and the full tile in the close-up and the note; protection the ivory shield holding its mana symbol, hexproof H1, ward W1), released in 1.99.0. 0196 approved with Phase 12 Standard 6 (Decisions 49-52 and 65, the sigil sheet's "Chosen colour, type or name"; found open at Gate 9, Decision 66): a chosen card name on the chosen sigil and in the close-up, which now lists every state sigil, released in 1.100.0. 0197 approved 2026-12-13 (owner, by prompt, Canvas 23 "All four as sigils" and "A: a helm sigil"; Phase 12 Decision 69): Case solved, exhaust or power-up used (one battery per card, per game), harnessed and a battle's protector as bone sigils with close-up lines, released in 1.100.0. 0194 2026-12-13 (a fix for a regression found by Phase 12 Gate 9's speed comparison, under Phase 11's binding efficiency rules and Decision 66's Gate 9 evidence; no new look: an idle game screen draws nothing -- the repaint measure asks the host every run, waits for the quiet to hold and beats as the server does, and an idle stretch with a looping animation fails it), released in 1.100.0. 0195 approved 2026-12-13 (owner, by prompt, "Yes, test-only"; Phase 12 Decision 67: test games may put chosen cards onto the battlefield before turn 1, behind spec 0098's `--lab-deal` / `PROXIC_TEST_DEALS` locks, no Forge patch), released in 1.101.0. 0198 approved with Phase 12 Decisions 66 and 68 (owner, by prompt, Canvas 22): the component catalog `/dev/catalog` and the compliance matrix, released in 1.101.0. 0199 approved 2026-12-14 (owner; Phase 12 Gate 9 defect B1-D1, worker only, no new look, released on its own): Specialize asks its colour through the existing colour window instead of ending the game, released in 1.101.0. 0200 approved 2026-12-14 (owner; Phase 12 Gate 9 defect B5-D1, worker only, invisible except that the leak stops, released together with 0199): cards exiled face down and given back to a hand (Bottled Cloister, Necropotence) are no longer named to the other player in the report window or the play log, released in 1.101.0. 0201 approved 2026-12-14 (owner, by prompt; Phase 12 Decision 71, Canvas 26 A; Gate 9 defect G9-B2-D03, released together with 0199 and 0200): Pain's Reward's starting bid has no Pass while the spell resolves (a pass ended the game), reads "Your starting bid" with the card's own words, opens at 0 and confirms "Bid N life"; topping the bid stays optional, released in 1.101.0. 0202 approved 2026-12-14 (owner, by prompt, Canvas 24 "A: \"is choosing\""; Phase 12 Decision 70, Gate 9 defect G9-B3-D01, frontend only, no new look): while a resolving spell or ability asks its question, the stack plaque's second line reads "You are choosing" on the chooser's screen and "<name> is choosing" on the other, from the server's asking message instead of the priority seat, released in 1.101.0. 0203 approved 2026-12-14 (owner, by prompt; Phase 12 Decision 72, Canvas 25 v2 "A: under the Bears", and Decision 73's first bullet, Canvas 27 v1 A; Gate 9 defects B4-D3 and G9-B2-D06, no engine patch): an attack or block tax names its source (from-line, corner picture, the source lit, "Pay {2} for Grizzly Bears to attack", "Don't attack with Grizzly Bears", the coins at the creature's foot, no ABILITY card), and paying for an opponent's "unless" says what it is for ("Pay {2} for Giant Growth?", the asking spell's sentence, "Don't pay / Giant Growth is countered."), released in 1.101.0. 0204 approved 2026-12-14 (owner, by prompt; Phase 12 Decision 73's second and third bullets, Canvases 28 A and 29 A v1; Gate 9 defects G9-B2-D01 and G9-B2-D05, no engine patch): an optional extra cost paid any number of times (Taste of Paradise, the Adversaries, Primitive Justice) reads "Pay the extra cost how many times?" with the card's own line, opens at 0 with "Cast Taste of Paradise", then "Pay it once" / "Pay it twice", each count priced by the worker (`counts: "extra"`), Pass kept, real X spells unchanged; a clash's top or bottom reads "Clash: top or bottom?" and "<card>: both players saw these cards" with the game's own line (`arrange.clash`), released in 1.102.0. 0206 approved 2026-12-14 (owner, by prompt, "Rules & choices (2)"; Phase 12 Gate 9 defects B4-D4 and G9-B2-D02, no new look, no engine patch): a "must choose a Flagbearer if able" rule (Standard Bearer) offers only the targets the engine's own filter allows, a click on another says "You must choose Standard Bearer if you can.", and a target list the engine still refuses is told at the act button instead of dropped; "a source of your choice" (Harm's Way) never offers the engine's "--PERMANENTS:--" list headings, released in 1.102.0. 0205 approved 2026-12-14 (owner, by prompt, "Wrong words (4)" and "Windows & marks (2)"; Phase 12 Gate 9 defects B4-D2, B5-D3, B5-D2, G9-B2-D04, B4-D1 and the Petals of Insight observation; no new look, no engine patch): "Remove a counter from Boot Nipper." with its space, a Room with both doors locked named as the Room (never "Face-down"; real face-down cards still hidden), no "CARDNAME" or "NICKNAME" in player text (one helper, and check-wording's Lab-wide `placeholder` and `glued` rules), the put-back report says "on the bottom of" or "shuffled ... into", a lifted tray never runs off the screen and "Choose a type" is A to Z, a dashed or blitzed creature wears its hourglass (the engine's earlier "AtEOT" mark had hidden the dash; each state now read on its own), released in 1.102.0. 0209 approved 2026-12-15 (owner, by prompt, "Add all three"; Phase 12 Decision 80): AGENTS UI-013 (casting a card and the stack, Standard 5), UI-014 (card information and the sigils, Standard 6) and ARCH-007 (Magic rules fidelity), each with its gate -- `ci/check-stack-fades.mjs`, `ci/check-sigils.mjs` and `scripts/check-rules-fidelity.py` in CI's checks job, beside the spec tests the rules name -- released in 1.103.0. 0207 approved 2026-12-15 (owner, by prompt; Phase 12 Decisions 74, 75 (Arena half) and 76, Canvases 30 A and 31 c31-pic A / c31-window A / c31-sigil B; no engine patch): a trigger's words never carry the engine's bracketed note ("[Number Attackers: ...]"), cut where the words are made and checked by `check-wording.py`'s `note` rule; a card that specialized, flipped or was turned face up is the other player's standard report window ("Skanos, Dragon Vassal specialized into Skanos, White Dragon Vassal.", the new card, the chosen colour's plate, no tag), the player who did it gets none; a Specialize face's picture sent in a deck is worn with no Arena change (Deck Builder brief written); released in 1.103.0. 0208 approved 2026-12-15 (owner, by prompt, Phase 12 Decision 81 "make all 17 work + A", Canvas 32 v2 C, and Decision 79 "Prove it, then decide"; worker, test switch and one page line, no new look, no engine patch): the 17 cost forms that ended the game are asked as the engine's own screen asks them -- the top of a library as a yes or no ("Exile the top ten cards of your library?", "Exile ten"), a single graveyard you choose, the topmost black cards with nothing asked, totals counted as you pick with Done only once reached and a card past an exact total refused with the reason, shared card type, different names, same name, Jotun Grunt's upkeep with its cards required once a graveyard is chosen -- and a cost still unbuilt on a player's own spell or ability is taken back and refunded with the report "Proxic can't do this yet: ... Nothing happened, and your {W}{W} is back." to that player alone (an effect's or trigger's cost still fails loudly); RD-001 reproduced in the Lab (`check-cost-forms.py rd-001`), a Forge patch proposal to the owner, released in 1.103.0. 0210 approved 2026-12-15 (owner, by prompt, "Fix it in 1.103.0"; spec 0183's Decision 54 call kept after the question is gone, frontend only, no new look): a land, mana rock or mana creature tapped to pay mana never wears the numbered gold gem, only its TAP sign -- while the payment is asked, while the answer travels and after the payment ends; Convoke, Improvise and Waterbend unchanged, released in 1.103.0. 0210b approved 2026-12-15 (owner, by prompt, Phase 12 Decision 84, Canvas 33 B; frontend only, no new look): a creature or artifact tapped to help pay a cost's mana (Convoke, Improvise, Waterbend) also wears only its TAP sign and no numbered gem, the Done kept; the gem stays on targets, sacrifice, discard and "tap an untapped creature" cost picks, attackers and blockers, ordering and damage, released in 1.103.0. 0211 approved 2026-12-15 (owner, by prompt, Canvas 34 A, "Option A works but let's make sure it doesn't cover other sigils or icons"; Phase 12 Decision 85; frontend only, no new look): one grey tap sign on the top-left corner of every tapped card, however it was tapped, never over another mark and beside the gem when both are there; the middle tap sigil and the gold TAP pay sign on table cards go; AGENTS UI-014 amended, released in 1.104.0. 0212 approved 2026-12-15 (owner, by prompt, Canvas 35 A for F-A, F-B and F-D, F-C kept as it is; Phase 12 Decision 86; frontend only, no new look): the stack's plaque beside the stack's foot, level with the front card's foot, never over your bottom-right permanent, the stack, the casting card's place and pay row or the rail; the target pointer inside its table card, just under its name, never over the card above nor its own marks; the whole game screen laid out 1080 tall and drawn at screen height / 1080 (never under 1), so 3840x2160 is 1920x1080 twice as big; AGENTS UI-006 and UI-013 amended, released in 1.104.0. 0213 approved 2026-12-16 (owner, by prompt, Canvas 36 Q4-Q5 "All six, as drawn"; Phase 12 Decision 87; no Forge patch): must block (a violet sigil naming the attacker and the card), perpetual (a bone sigil naming each change), a text change as a "Changed" close-up line, speed (a plate gauge with its number), one more land each turn and no maximum hand size (plate sigils), a skipped step struck through on the turn bar with "Skipped", each read from the game's own state and naming its card only when the game links it, released in 1.105.0. 0214 approved 2026-12-16 (owner, by prompt, Canvas 36 Q2 "Sideboard later + report now"; Phase 12 Decision 88; worker only, no new look, no engine patch): a card that reaches outside the game and finds nothing (Burning Wish, Research, Mountain Mover, Wizened Arbiter) tells its own player in the standard report window, "Burning Wish found nothing: this deck has no sideboard.", and a companion in a deck tells its owner once that it can't be one; the other player is told nothing; released in 1.105.0. 0215 approved 2026-12-16 (owner, by prompt, Canvas 37: R1-R6, S1 A, S2 B, S3 A, S4 B and "Leave them out"; Phase 12 Decision 90; no Forge patch; FMT-002 amended): the optional sideboard -- up to 15 cards after `// Sideboard`, four copies across deck and sideboard, a companion one of them, kept only when something in the deck uses it (else left out, no pictures, "Sideboard left out: nothing in this deck uses it."); a Sideboard tile on your own plate only, a wish choosing in the choosing window from only what it can take, a companion offered before the opening hands and waiting face up beside its plate, {3} on a click; the other player sees neither sideboard nor wish window; released in 1.106.0. 0216 approved 2026-12-17 (owner, by prompt, Canvas 38, all four as recommended; Phase 12 Decision 91; frontend only, no engine patch): no casting or stack card goes see-through -- a stack card with nothing flying it in slides in solid, one under its own flying copy switches at once, a casting card rises solid out of the hand or its graveyard or exile tile, and a spell gone before it was shown glides, solid, to its owner's graveyard (or exile) tile, so `check-stack-fades.mjs`'s PENDING list is empty; a nearly empty library (3 or fewer) has a light violet edge and number, the full violet when empty, no gold; the combat act button is attack orange (choosing attackers) and block blue (choosing blockers), no red; the "seen" eye on a hand card is the cut-corner mark tile with a bone rim and no ring, never over another mark; AGENTS UI-013 and UI-014 amended, released in 1.106.0; 0217 approved 2026-12-15 (owner, by prompt, "Patch the engine"; Phase 12 Decision 82; Forge patch 0003, VEND-002): a declined attack or block tax gives back what was paid -- the attack taxes paid in a declaration that starts over (Propaganda, Mogg Flunkies) and the block taxes paid for a blocker that has to leave the block (Archangel of Tithes) are refunded with Forge's own ManaRefundService, `forge_patches/0003-combat-tax-refund.patch`, RD-001 fixed, Lab `check-cost-forms.py rd-001` and `rd-001-block` fail without it, released in 1.106.0. 0218 approved 2026-12-17 (owner, by prompt, Canvas 39: Q1 A, Q2 A, Q3 A, Q4 C, Q5 A, Q6 A, Q7 A; Phase 12 Decision 92; no engine patch): Unfinity's stickers -- a sticker deck is played and gets 10 of the 48 sheets from Arena at random, the game dealing 3 (FMT-002 amended, OPEN_FORMAT.md §4.2b); the sticker window with the three sheets as on paper, the name-position and keep-stickers questions, the name bar's sticker, the bone Stickers sigil, the close-up's Stickers section, the other player's report; Lab `check-stickers.py`, e2e `match-stickers.spec.ts`, released in 1.107.0. 0219 approved 2026-12-17 (owner, by prompt, "Build test dice (Recommended)"; Phase 12 Decision 93; test tooling only, no Forge patch): the Lab's deal (and the test-deal route, behind spec 0098's switch) may fix the top of a seat's Contraption and Attraction decks and the game's next die results, through the worker's `LabDice` behind Forge's public `MyRandom.setRandom`, each fixed roll checked against Forge's roll event; `scripts/check-test-switch.py` holds that only `LabDice` sets MyRandom and only `GameHost` installs it from a deal's dice; Gate 9's BG-205 and BG-291 checked and BG-183 re-verified, released in 1.107.0. 0221 approved 2026-12-17 (owner, by prompt, Canvas 40 sections 5-7: S5 A, S6 A, S7 A "now, inside Phase 12"; Phase 12 Decision 95; worker and page, no engine patch): the word leftovers reworded and "the line above" and "the table" added to `ci/check-words.mjs`, titles as questions or commands, the vague titles from the game's own question (`matchText.tsx` `askedTitle`), the attack refusal naming the card and rule (`CombatChoices` `refusalWords`), the play log in the active voice (`PlayLog` `actor`), a yes-or-no in our sentence per kind (`YesNoWords.java`; `confirmTitle` removed), "This choice" once and logged (`noLabel.ts`), missed moves in the play log (`MissedWindow` removed); closes F-WIN-03, F-WIN-04, F-WIN-06, F-WIN-09, F-WIN-16, F-WIN-17, F-WIN-20, F-WIN-22, F-WIN-24, F-WIN-25, N-1; built, released in 1.108.0; 0222 approved 2026-12-17 (owner, by prompt, Canvas 40 section 9 "A: fix all seven"; Phase 12 Decision 95 S9 A; frontend only): Tab held inside windows (`focusHold.ts`), the pointed attacker cleared when it leaves combat, marks ended by time as well as by animation (`goneAfter.ts`), the old question bar retired (`LookingWindow`, the naming window's fallback), floating mana a button that opens the status list, the window helpers in one place (`windowParts.tsx`, `PeekHint`), `/dev/board` loading `shell/app.css`; closes F-LAY-12, F-LAY-13, F-LAY-14, F-WIN-05, F-SCR-07, F-WIN-23, F-SCR-03; built, released in 1.108.0. 0220 approved 2026-12-17 (owner, by prompt, Canvas 40; Phase 12 Decision 95 S1-S4): a protection or hexproof sigil holds what it names (a colour's symbol; a claw, gear or star for creatures, artifacts, everything; `ci/check-sigils.mjs` `checkHolds`), several regeneration shields one sigil with the count, dungeons completed a map sigil with the count on the plate, and a card or token with no picture shows its name, type and rules text in the picture's place (the worker sends `rulesText`, the server drops it from every pictured card); built, released in 1.108.0. 0223 approved 2026-12-17 (owner, by prompt, Canvas 40 section 8, "B: tidy, nothing visible"; Phase 12 Decision 95 S8 B; frontend only, nothing visible changes): every shadow, time and easing curve in the battlefield's style sheets a name from one list, `frontend/src/battlefield/look-tokens.css` (one name per value, close values kept apart), with AGENTS UI-015 and its gate `ci/check-look-tokens.mjs`; the shared line icons written once (`iconPaths.ts`); the three mana looks and the painted tiles kept; closes L-16, keeps L-11 and L-14, L-15's shadows; built, released in 1.108.0. 0224 under Phase 12 Decision 95 S8 (owner, by prompt, 2026-12-17: the second analysis; its items that need no owner choice; worker words, frontend catalog and records, no engine patch): "chose", never "picked", in reveal titles and the engine's told values, sticker answers without a stray middle dot, `ci/check-words.mjs` reading every worker file by rule (UI-011 amended); six `/dev/catalog` entries with matrix rows and `catalogWindows.test.ts` failing a game window with no entry; the approved standards, context, findings closure (0 open) and release lines brought up to date; built, released in 1.108.0. 0225 approved 2026-12-17 (owner, by prompt, Canvas 41, "A: the four small fixes"; Phase 12 Decision 98 S1 A; frontend only, nothing visible changes): the middle strip mounted only on a card with a sigil for it, a name plain text unless a sticker is in it, `TableContexts` gone (its two providers in the game screen), `TapMark`, `Sigil` and `SigilTile` memoized (the tap mark takes what its clicks are made of, `cardClicks.ts`), `look-tokens.css` imported once; redraws per board change back to 1.92.0's plus the tap mark's own mount; built (on main), not released. 0227 approved 2026-12-17 (owner, by prompt, Canvas 41: S4 A, S5 A, S6 A, S7 B; Phase 12 Decision 98; frontend and test deck only, no engine patch): the pile fan's foretold, plotted and usable-from-there marks on the mark tile with the bone rim at the seen eye's size (was spec 0087's gold-rimmed square; `FanMark`, `ci/check-sigils.mjs` `checkFanMarks`, AGENTS UI-014 amended); a picture-less card's rules text at the table's size ending in "…" after the last whole word that fits, the close-up whole (`RulesWords` `fit`); the companion window asks "Use Lurrus of the Dream-Den as your companion?"; a card's question too long for a title gets a short one from its own words ("Choose a permanent card", the rest below; `matchText.tsx` `shortQuestion`), "Choose from these" only when none can be made; built (on main), not released; 0230 approved 2026-12-17 (owner, by prompt; Phase 12 Decision 100, the Arena half; worker, server and frontend, no engine patch): a card half on the stack or being cast (adventure, split half, omen, prepared spell) wears its whole card's picture (`ViewerSnapshot.halfOf` `whole`, read by `MatchArt` and never sent on), a flipped card its own card's picture upside down (`flipped`), every identified card keeps its rules text and the page shows it only when the picture fails to load (`artFailures.ts`); built (on main), not released.
Update this line when one is approved or done.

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
released 2026-11-29, and specs 0129-0224 since, in 1.78.0-1.108.0 (the
latest, 2026-12-17). **Phase 12 (Battlefield Standardization: one design,
layer, communication, language, interaction and inspection standard for
the game screen, every card accounted for) is LOCKED and ACTIVE** since
2026-12-08: `PHASE_12_BATTLEFIELD_STANDARDIZATION_LOCKED.md`; read
`docs/phase-12/PHASE_12_CONTEXT.md` first. Gate 1 approved 2026-12-08;
every change needs a numbered canvas and the owner's approval.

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
| `docs/operations/SOFTWARE_INDEX.md` | Every piece of software we use: version, where it is set, shipped or not, held and why, how to check for updates. Kept in step with the code (ENV-005). |
| `docs/decisions/` | Lasting decision records (`0001-phase1-toolchain-conflict.md`; `0002-forge-2-0-16.md`, the move to forge-2.0.16, spec 0129). |
| `docs/architecture/PHASE_00_ACCEPTED_DECISIONS.md` | **The locked architecture.** Read before any production code. |
| `docs/architecture/OPEN_FORMAT.md` | The only supported play mode. Read before anything format-related. |
| `docs/architecture/RULES_COVERAGE.md` | Who applies each Magic rule (Forge), what Arena enforces on Forge's behalf, every answer Arena gives without asking, and the proof of each. Change it with any change to how a rule is applied. |
| `docs/architecture/DECK_PACKAGE_AND_ART.md` | The Deck Builder ZIP contract and the card-art pipeline. |
| `docs/architecture/DECK_PACKAGE_FORMAT.md` | The deck package itself, as it really works between the Deck Builder and Arena. |
| `docs/architecture/DECK_IMPORT_PIPELINE.md` | What happens between a package arriving and a deck existing, and where each step's code lives. |
| `docs/architecture/LOBBY_ARCHITECTURE.md` | How a room works: who owns what, what is kept, what happens when things go wrong. |
| `docs/architecture/LOBBY_PROTOCOL.md` | The lobby wire: routes, socket events, snapshots and refusals. |
| `docs/architecture/MATCH_SETUP_CONTRACT.md` | The handoff from a room to a running match: the frozen match setup. |
| `docs/architecture/BATTLEFIELD_LAYOUT_CONTRACT.md` | Normative battlefield geometry. |
| `docs/architecture/BATTLEFIELD_RENDERING.md` | **How the board is rendered: React DOM + SVG overlays, one renderer.** PixiJS is a measured contingency, not the plan. Supersedes Phase 7 §7.15 (owner decision 2026-10-19, Phase 1 Amendment 3). Read before touching the battlefield. |
| `docs/architecture/AUTHENTICATION.md` | How identity works: hashing, sessions, cookies, CSRF, the admin tool. Read before touching anything in `auth/`. |
| `docs/architecture/AUTHORIZATION.md` | What an identity may do at the HTTP level. |
| `docs/architecture/DECK_DEPOT.md` | Deck ownership, private libraries and sharing. |
| `docs/architecture/DECK_AUTHORIZATION.md` | **The deck access rules.** The reference the lobby and match phases are told to use — `canUseDeck`, not a client's claim. |
| `docs/architecture/MATCH_RUNTIME.md` | How a match launches, runs, ends and fails; restarts; cleanup. |
| `docs/architecture/MATCH_PROTOCOL.md` | The browser ↔ server match wire. Field detail in `protocol/README.md`. |
| `docs/architecture/FORGE_WORKER_RUNTIME.md` | The Forge process: pin, build, launch, handshake, internal protocol, resources. |
| `docs/architecture/MATCH_STATE_VISIBILITY.md` | **Who may see what, decided by Forge.** Read before touching `ViewerSnapshot`. |
| `docs/architecture/MATCH_ACTION_MODEL.md` | How a player acts; selection vs action. |
| `docs/architecture/MATCH_ASSET_AUTHORIZATION.md` | Card pictures during a match: identity, authorization, retrieval. |
| `docs/architecture/PLAYER_WORDS.md` | How player-facing words are written (specs 0113-0115), with the exceptions; `scripts/check-wording.py` enforces them. |
| `docs/testing/MECHANICS_LAB_COVERAGE.md` | The card-by-card regression ledger (generated; edit `mechanics-lab-status.json`). |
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
  (OPEN_FORMAT.md §4.2a). Gate: `Sideboard0215Test` and
  `Sideboard0215ImportTest` (server), `Sideboard0215PoolTest` (worker).
  **AMENDED 2026-12-17 (owner decision, Phase 12 Decision 92, spec
  0218; ends spec 0129's sticker refusal).** A card that uses Unfinity's
  stickers is legal. A deck with one gets 10 of the 48 sticker sheets at
  random from Arena, the game dealing 3 (CR 123.2a); sheets are not cards
  -- not in the list, the 60-100, the copy count or the sideboard -- and a
  deck with no sticker card gets none (OPEN_FORMAT.md §4.2b). Gate:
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
  `local/notes/`. `scripts/check-integrity.py` no longer checks it.
  _REVIEW._
- **ISO-002 — MUST NOT:** Write into `Proxic_Deck_Builder`. It is a
  permanently separate project handled in its own session; no merge is
  planned or expected. Read and copy freely. _REVIEW._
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
  edited at all. Amendments to an approved spec are explicit, dated and
  owner-approved (see `PHASE_00 §0.85`). _USER._
- **PHASE-003 — MUST:** Escalate when reality contradicts a feature spec,
  an architecture document or a frozen phase document's rule, using
  `PHASE_00 §0.81`'s CONFLICT format: requirement, observed reality,
  evidence, impact, options, recommendation, question. Do not silently
  follow the document, and do not silently depart from it. _REVIEW._
- **PHASE-004 — MUST:** Give every deferred item a **trigger** — the
  condition that makes it blocking again — and record it: in the feature
  spec that defers it, or in `ROADMAP.md`. Phase 0B's register is frozen
  with the rest of the history, but its triggers still apply. A deferred
  question with a trigger is engineering; without one it is a bug with a
  long fuse. _REVIEW._
---

## EVID — Evidence discipline

Inherited from `PHASE_00 §0.3–0.5`, and binding on every phase.

- **EVID-001 — MUST:** Distinguish what we know, what we think, and what
  we have actually run. Label material findings
  `UPSTREAM-DOC` / `SOURCE` / `RUN` / `BENCHMARK` / `INFERENCE` / `USER`.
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
- **EVID-005 — MUST NOT:** Estimate a benchmark. Measure it. _AUTO._
- **EVID-006 — MUST:** Live docs name code by file and symbol (function,
  class, selector, constant, test), never by line number; a line number
  appears only inside dated or commit-pinned evidence. *(Owner decision
  2026-11-18: line numbers went stale with every code change, and the
  documentation audit could not reach a clean pass.)* Gate:
  `scripts/check-doc-refs.py`, in CI. _AUTO._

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
- **VEND-006 — MUST NOT:** Relicense away from GPL-3.0 while the project
  depends on Forge. _USER._

---

## ARCH — Architecture invariants

- **ARCH-001 — MUST NOT:** Call, import or run Forge code from the
  frontend or the Arena Server. Forge lives behind the worker boundary.
  _AUTO._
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
  _REVIEW._
- **ARCH-007 — MUST:** Keep every battlefield change faithful to the
  official Magic rules, and record any place where Forge, the worker or
  the page differs (owner, Phase 12 master prompt §1A Rule 2; with
  ARCH-002 and VEND-001..006, which hold Rule 1; this rule owner
  2026-12-15, Decision 80, spec 0209). The Comprehensive Rules are the
  standard for correctness; Forge stays the runtime authority. Every spec
  that changes a choice, a timing, a cost, a target, a zone, a reversal
  or what a player may see names the CR rules it touches, read from the
  dated copy on disk (never recalled), or says "presentation only", and
  adds its row to `docs/phase-12/register/RULES_FIDELITY.md` (after Phase
  12: the spec's own "Rules" line). A reversal is one Forge's own client
  offers and stays inside CR 734.1's limits, or it needs the owner's
  decision naming it a rules deviation. Any difference found -- by a
  spec, a test or a game -- is recorded in
  `docs/phase-12/register/RULES_DISCREPANCIES.md` with the card, the
  rule, expected and actual behaviour, evidence (RUN / SOURCE / THINK)
  and status, and is never hidden or worked around in the page or the
  worker (ARCH-002); a fix in Forge follows VEND-002. "None found" is a
  written statement of what was checked. **Gate:**
  `scripts/check-rules-fidelity.py` in CI's checks job (self-tested,
  spec 0209): every spec in `docs/features/` numbered 0169 or later has a
  row in RULES_FIDELITY.md naming at least one CR number or "presentation
  only" (and a spec with no row is told the row to add); every CR number
  cited in the two registers exists in the rules index the script reads,
  `docs/phase-12/register/CR_RULE_NUMBERS.txt` (rule numbers only,
  generated by its `--build-index` from the dated copy, which is not in
  git), and the registers name the index's rules version; every RD entry
  in RULES_DISCREPANCIES.md has the eight fields and a status from the
  list (open, owner asked, accepted with its Decision, fixed with its
  spec, Forge patch proposed). The rule's substance (is the citation
  right?) stays _REVIEW._ _AUTO._ / _REVIEW._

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
  (CR 713.4a). Both halves of the asymmetry are requirements. _AUTO._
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
  _AUTO._
- **PROTO-002 — MUST:** Send sufficient viewer state **before** an
  interaction that references a newly relevant object. _AUTO._
- **PROTO-003 — MUST:** Keep `objectId` and `actionId` distinct. One
  object may expose several actions; keying options by object id silently
  dropped a card's second ability for months, then became the normal case
  the moment alternative costs landed. _AUTO._
- **PROTO-004 — MUST:** Carry "the player being acted for" separately
  from "the player authorized to answer". Forge's
  `Player.getController()` already routes a controlled player's decisions
  to someone else's controller. _REVIEW._
- **PROTO-005 — MUST:** Reject wrong-player, duplicate and stale
  responses before they reach a synchronous Forge decision. _AUTO._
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
  design intent lives in the constants in the layout contract. _AUTO._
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
  1080 (`frontend/src/battlefield/uiScale.ts`, `zoom` on `.gs-screen`), so
  windows, plaques, words and the corner buttons grow with the board and
  the rail; 3840×2160 at 100% is 1920×1080 exactly twice as big. Below 1080
  tall the scale is 1 (today's sizes; the board alone keeps shrinking with
  the window, as it always has). Code that mixes window pixels
  (`getBoundingClientRect`, `clientX`) with the screen's own divides by
  `screenZoom`; a viewport unit in the game's style sheets is divided by
  `--ui-scale`. Gate: `fixes0212.test.tsx` F-0212-C. _AUTO._
- **UI-007 — MUST:** Build and test for the supported browsers (owner
  2026-11-19, Phase 11 decision 9), on the screens UI-006 names:
  - **Supported** (tested; a problem is a defect): Chrome, Edge, Firefox,
    and Safari on a Mac, each in its current and previous version.
  - **Best effort, checked by hand** before a phase is accepted (Phase
    11's P11-F2 checklist): Brave, Opera and Vivaldi. They share Chrome's
    engine, so the engine is tested; their own shields, savers and
    settings are what the hand check covers.
  - **Best effort, untested**, as UI-006 says: phones and tablets,
    including Safari on iPhone and iPad.

  The engines stand for the brands: Playwright's bundled Chromium for
  Chrome and Edge, its Firefox for Firefox, its WebKit for Safari. **Gate:**
  CI's engine smoke set (P11-F1: sign-in, every page loads, a game and
  spectate, plus the loading measure's subset) in Firefox and WebKit,
  beside the full Chromium suite. **Owed until P11-F1 lands:** today CI
  runs Chromium only; WebKit runs locally (the loading measure,
  `frontend/tools/measure/`); Firefox does not start on the owner's PC
  (side-by-side activation of its "mozglue" fails with the Visual C++
  runtimes installed, 2026-11-21), so its runs are CI's (Linux).
  *(As of 2026-11-28, a documentation check:* P11-F1's CI part landed
  2026-11-21: ci.yml's "Other engines" job runs the loading measure, the
  hidden tab and the WebP pictures in Firefox and WebKit, but it is
  `continue-on-error` and `publish` does not need it, so it is not yet the
  gate; still owed: a short game played to its end there.)
  _REVIEW until the gate lands, then AUTO._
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
  sizes are named once, in `frontend/src/pictureSizes.ts` (`PICTURE_XS` ...
  `PICTURE_XL`, `inRail()` for the game column) and as `--pa-picture-*` in
  `styles.css`; code and stylesheets use those names, never a number. A
  new size needs the owner's approval and a spec. **Gate:**
  `frontend/src/avatarSizes.test.ts` (F-0168-A) reads every file under
  `frontend/src` and fails on an `<Avatar>` or `<DeckIcon>` sized by a
  number, a face or deck icon `<img>` not sized by `--pa-picture-*`, a
  stylesheet rule sizing a picture any other way, or a picture rule with
  an edge inside its size (`border-box` with a border or padding). _AUTO._
- **UI-009 — MUST:** Give every layer number on the game screen a name
  from ONE list (owner 2026-12-09, Phase 12 Standard 1, Decisions 18-22,
  spec 0170): `frontend/src/battlefield/layers.ts` (`LAYER`, bottom to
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
  owner's approval and a spec. **Gate:** `node ci/check-layers.mjs` in
  CI's checks job (self-tested) fails any `z-index`/`zIndex` under
  `frontend/src/battlefield` that is a bare number or a name not in
  layers.ts; `layers.test.tsx` (F-0170-A..F) holds the list monotonic
  and complete, the one arrow drawing, the portal, the input rule and
  the key order; `fixes0176screen.test.tsx` (F-0176-C) Enter and Esc on
  a window. _AUTO._
- **UI-010 — MUST:** Give every colour on the game screen a name from
  ONE list (owner 2026-12-10, Phase 12 Standard 2, Decisions 24-27,
  spec 0171): `frontend/src/battlefield/colours.ts` (`COLOUR`: the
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
  ring on `:focus-visible` only. **Gate:** `node ci/check-colours.mjs`
  in CI's checks job (self-tested) fails any colour literal (hex,
  `rgb()`, `hsl()`, a colour word) in `frontend/src/battlefield/**`,
  `ReportDialog.tsx`, `report.css` and `Hourglass.tsx` outside
  colours.ts (tests, dev pages and pictures excepted);
  `look.test.ts` (F-0171-A..F) holds the meanings, the window family,
  the button set, the focus ring, the bubble, the one close mark and the
  corner list; `typeScale.test.ts` reads `battlefield.css` and every
  `font:` shorthand. _AUTO._
- **UI-011 — MUST:** Write the battlefield's words from ONE word list
  (owner 2026-12-10, Phase 12 Standard 3, Decisions 29-34, spec 0172):
  "Choose" for every decision ("Click" only to take a pick back),
  "battlefield" for the zone (never "board", "table" or "in play"), never
  "Seat N", "pick" or "select" for a choice, no tick boxes in playing
  windows, straight apostrophes, "…" never three dots, the middle dot only
  in a WHO · CARD line, "both" for two, a decline button "Don't …", and
  never "Forge"; a card's own rules text is never changed. **Gate:**
  `node ci/check-words.mjs` in CI's checks job (self-tested) reads every
  player string under `frontend/src/battlefield` and `matchText.tsx`
  and the string literals of every worker source file, by rule rather
  than by list (`workerFiles`: the whole worker source but the Lab's
  test-only `Lab*.java`; amended 2026-12-17, spec 0224, after the Phase 12
  second analysis found a "picked" and a stray middle dot in files the old
  list of three never read), and fails a word off the list (tests, dev
  pages, code words, exception and log text, and its own short allow list
  excepted); `targetWords.test.ts`, `triggers.test.ts` and
  `Words0172Test` hold the windows' words. _AUTO._
- **UI-012 — MUST:** Every pointing window points at its card (owner
  2026-12-11, Phase 12 Standard 4 item 1, Decisions 35 and 43, spec
  0173): the question, choice, number, name, choose-one, dice, sector,
  sprocket, crank, dungeon, yes/no and copies windows and the action
  pop-up are placed by ONE rule (`frontend/src/battlefield/pointing.ts`):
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
  Decision 80, spec 0209; the plaque's place and the target pointer on a
  table card, Decision 86, spec 0212; the six fades gone, Decision 91, spec
  0216). **One card**: the big casting card the mana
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
  it or its plaque; pointing over the stack fades nothing and brings
  nothing forward; the stack keeps one size for both players. **The other
  player's cast**: their back rises beside the stack, turns over in place
  once cast, and that card settles in; the face is not on the page while
  it is a back (HID-005). **A readable pile**: each item's strip says what
  it aims at ("yours → Raging Goblin"), no whose-only line; their items
  wear the `theirs` edge; too many fold into name bars with "+N", none
  hidden. **Targets** wear the target pointer in the item owner's colour
  -- inside a table card, just under its name and clear of its marks;
  above a stack card -- never a beam and never a source thread; never
  before their targets are sent or while their cast is hidden. **The
  plaque** beside the stack's foot, level with the front card's foot, never
  over your permanents, the stack, the casting card's place and pay row or
  the rail: "Next: <item>, at <target>", then whose move it is
  ("Your turn to respond", "<name> may respond", "Resolving. Nobody can
  respond.", and "You are choosing" / "<name> is choosing" from the
  server's asking message while a resolving item asks, never from the
  priority seat). **Abilities** are paid like spells, their card at 1.5
  times; a trigger asking for mana keeps the "Still to pay" pill. No
  timing here delays priority, the countdown or the worker's stack rests
  (`StackRests`), which are re-measured with any change; motion uses
  transform and opacity only (Phase 10, Phase 11). A change to any of
  this needs the owner's approval and a spec. **Gate:** frontend unit
  tests `fixes0174screen.test.tsx`, `fixes0179screen.test.tsx`,
  `fixes0181.test.tsx`, `fixes0181b.test.tsx`, `fixes0184.test.tsx`,
  `fixes0189screen.test.tsx`, `fixes0190.test.tsx`,
  `fixes0202screen.test.tsx` (F-0202, "is choosing"),
  `fixes0212.test.tsx` (F-0212-A the plaque, F-0212-B the pointer) and
  `fixes0216.test.tsx` (F-0216-A the six, solid); browser specs
  `match-stack-hand-off`, `match-stack-leave`, `match-stack-read`,
  `match-cast-landing`, `match-cast-step-aside` (the journey measured
  frame by frame, steps per frame time, spec 0184c); the Lab's
  `check-stack-rests.py` and `check-hidden-information.py` (no face
  before it is cast); and `node ci/check-stack-fades.mjs` in CI's checks
  job (self-tested, spec 0209), which fails an `opacity` transition,
  fading keyframes or a dim on a stack card's or the casting card's own
  selector, and a Web Animation of the casting card below full strength,
  outside the exceptions it names (the see-through over a card you can
  choose; the ash, embers and flash are parts round the card). Its
  `PENDING` list held the six fades it found when it was written
  (2026-12-15); the owner decided them (Decision 91, spec 0216) and it is
  empty: it only shrinks, a new fade fails, and its self-test plants each
  of the six as it was and fails unless it is caught. _AUTO._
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
  sigil. **The sigils** (`frontend/src/battlefield/sigils.tsx`,
  `SigilTile.tsx`): a cut-corner tile whose rim light is its group (ice
  protection, orange combat, the `lose` violet for can't / must, bone the
  rest and the seen eye; blocking blue, tapped grey), never gold (`COLOUR.gold` means "you
  can choose") and never `theirs`; they grow with the card, never under
  20 px; one left column in the fixed group order with a "+N" fold
  (counters never fold). **Given abilities** wear a plain "+" and name
  their source only when the game names one ("Given by an effect"
  otherwise); **the size** is the current size only, damage taking the
  toughness down in orange ("7/5"); the breakdown and the mark key live
  in the close-up's fixed sections; **players** wear their own sigils on
  the plate, each explaining itself, with the tray list as the key.
  **Never guessed**: a source, a state, a duration or an owner the worker
  did not send is not shown; nothing stale after an effect ends; a
  face-down card shows only what the rules make public (708.2, 708.5;
  HID-001); new per-snapshot data only on change and measured (Phase 11).
  A new sigil, group or picture needs the owner's approval and a canvas.
  **Gate:** `fixes0178.test.tsx` (F-0178-A rims by group and never gold,
  -C the order, -D never under 20 px, -E the fold, -F no words across a
  card, -G haste), `fixes0193.test.tsx` (F-0193-B nothing gold or
  theirs), `fixes0182.test.tsx` (sources never guessed),
  `fixes0185.test.tsx`, `fixes0186.test.tsx`, `fixes0187.test.tsx`,
  `fixes0196.test.tsx`, `fixes0197.test.tsx`, `fixes0211.test.tsx`
  (F-0211-B the tap mark's box against every other mark at every card
  size, tilted), `fixes0216.test.tsx` (F-0216-D the seen eye's box against
  the hand's gem at every card size); worker `States0186Test` and
  `PlayerStatesTest`; the Lab's `check-states.py`,
  `check-player-sigils.py` and `check-hidden-information.py` (only public
  states on a face-down card); and `node ci/check-sigils.mjs` in CI's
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
  `.bf-fan-mark` draws no rim of its own; `fixes0227.test.tsx` (F-0227-A).
  _AUTO._
- **UI-015 — MUST:** Name every shadow, time and easing curve in the
  battlefield's style sheets from ONE list (owner 2026-12-17, Phase 12
  Decision 95 S8 B, spec 0223): `frontend/src/battlefield/look-tokens.css`,
  a `:root` block each sheet `@import`s -- `--t-<N>` (N milliseconds;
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
  `lookTokens.ts` `withLookTokens`. **Gate:** `node ci/check-look-tokens.mjs`
  in CI's checks job (self-tested) fails, in `frontend/src/battlefield/*.css`,
  a `box-shadow` or `text-shadow` that is not `none` or one name, a
  `drop-shadow()`, a time other than zero, a curve, a name not in the list;
  and in the list, two names with one value, a time not `--t-<N>: <N>ms` and
  a name no sheet uses; `fixes0223.test.ts` (F-0223-A, -B). _AUTO._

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
  by hand.)* _AUTO._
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
  machine-checkable. _AUTO._
- **TEST-006 — MUST:** Still get the owner's eyes on anything that changes
  what the board looks like. Automation covers correctness, not whether it
  looks right. This comes AFTER TEST-011, never instead of it: the owner
  is judging whether the thing is good, not discovering whether it runs.
  _MANUAL._
- **TEST-007 — MUST:** Prove a viewport test actually changed the
  geometry. A layout test once looped over three window sizes while
  silently rendering the same one; it passed, and a human screenshot
  caught it. _AUTO._
- **TEST-008 — MUST:** Test across card **counts**, not just viewports —
  0, 1, 8, 9, 23, 60 permanents in a zone. The old battlefield fixture
  filled every zone to exactly its capacity and broke on the ninth land.
  _AUTO._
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
     `scripts/play-a-game.py` for anything Forge decides,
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
  games would have.)* _AUTO._
- **TEST-013 — MUST:** Run checks in proportion, and treat a random
  failure as a defect. *(added 2026-11-15, owner.)*
  1. **Per spec, locally:** the new Lab script three times, the hidden
     checks over its own traces, the Lab and browser specs whose code was
     touched, TEST-012's game, tsc/eslint/prettier/vitest, and the
     worker or server gates if touched. Re-run tsc/eslint/vitest after
     every amendment edit, before pushing. **Before every push, run
     `node ci/preflight.mjs`** (`docs/testing/PREFLIGHT.md`): the whole
     gate (worker and server tests, the frontend checks, and every script
     check of CI's checks job, the wording and doc-reference checks
     included), every deck CI builds, every page spec and the game specs
     its touch map selects for the change, over four local test stacks,
     the speed specs alone at the end, and a skip CI would not make fails
     it. *(amended 2026-12-05, owner, by prompt: spec 0152)*
  2. **Full Lab and full browser suite:** CI runs them on every pushed
     commit, and CI's run of that commit is the current RUN for them
     (EVID-004). Locally, run the full browser suite once per release,
     not per spec: `node ci/preflight.mjs --all`. *(amended 2026-12-05,
     owner, by prompt: spec 0152)*
  3. **Clips** (Phase 10): one normal-speed clip per new moment from the
     seat that sees the change; the other seat only where what it may
     see differs; quarter speed and stills only for the part being
     inspected.
  4. **Flakes:** a test that fails at random is a defect. Record it in
     ROADMAP's flake list with its failing line, and fix it or quarantine
     it with a reason — never just rerun it and move on. *(amended
     2026-11-28, owner, by prompt: "Sweep + one logged retry".)* CI gives
     a browser test ONE retry; locally it gets none, and the Lab and unit
     tests get none. Every pass on the retry is a flake, never a pass: CI
     lists it in the job summary and as a warning at its failing line,
     with the first attempt's error, and uploads that attempt's trace and
     screenshot. The coordinator records it in ROADMAP's flake list with
     its failing line from the job summary, then fixes or quarantines it.
     A test that fails both attempts fails the job. **Gate:**
     `ci/flaky-report.mjs` after every browser run in CI, and its
     `--self-test` in CI's checks; `retries` in
     `frontend/playwright.config.ts` is 1 only when `CI` is set.

  **Gate (items 1-2, spec 0152):** in CI's checks job,
  `node ci/preflight.mjs --self-test` (its gate runs every script step of
  that job and everything the local gate ran; `--all` deals every game
  spec, the speed specs alone), `node ci/touch.mjs --self-test` (the touch
  map selects every board spec for a battlefield change, `bench-scenes`
  included, none for documentation, every game spec for an unmapped file),
  `node ci/ci-decks.mjs --self-test` and
  `node ci/check-browser-skips.mjs --self-test`; and on every CI browser
  machine, `ci/check-browser-skips.mjs` over its own report, so the list of
  skips CI makes stays true.
  _REVIEW._

---

## ENV — Environment and build

- **ENV-001 — MUST:** Set toolchain environment variables explicitly in
  the same shell invocation that uses them. A fresh tool call does not
  inherit a variable set earlier in the session. _AUTO._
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
  2026-12-02. Gate: `ci/check-os-fixes.sh` on every candidate image (CI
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
  `scripts/check-software-index.py` (and its `--self-test`), in CI's
  "Static analysis and unit tests". _AUTO._

---

## GIT — Repository

- **GIT-001 — MUST NOT:** Commit card artwork. The Mechanics Lab corpus is
  defined by its TXT and CSV, which are versioned; the 275 images
  (about 303 MB, 289 MiB) are Wizards artwork delivered at runtime and git keeps every
  byte forever. _AUTO._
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
