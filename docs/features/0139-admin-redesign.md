# 0139 — Admin: full width, sections down the side, Status folded in, accepted invitations gone

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas
`local/canvases/redesign-1203-5-admin.html`. Built on spec 0132's style, and bound by its
**Phase 11 limits** section. It includes the review items picked on 2026-12-03:
#7 (Status into Admin), #12, #13, #14 and #19.

**Owner decisions** (2026-12-03, by prompt):

1. The brief, verbatim: "I think this page needs to have a through analysis to make sure its
   standardized. MTG font is used properly and the styling matches the other pages. Invitation:
   people i invite once they accept the invitation don't need to be displayed in this section once
   they accept the invitation."
2. **"Yes, as shown"** for the layout.

## What the administrator sees

RudeLeft opens Admin:

- **Top:** "Admin" with "Healthy · version 1.80.0 · up 3 days" on the right, and the five number
  tiles in plainer words ("4 games, and 15 that never started").
- **Left:** the sections in four titled groups:

  | Group | Sections |
  |---|---|
  | People | Accounts (with "1 invite waiting" in gold), Sign-ins ("9 names"), Computers |
  | Play | Rooms, Games, Belt and records |
  | Help | Reports |
  | Server | Server and checks, Email account |

**Accounts** uses the full width:
- status is a dot and a word, the role is a flat tag;
- disabled accounts are always listed, greyed, under their own label;
- there is a "Find a player" box.

**Invitations**, under Accounts, lists only Waiting and Expired. Once Finn accepts his invitation,
it leaves the list: he is in Accounts now.

## Scope

In:
1. Full width (up to 1,800 px) and the left-hand section list, which replaces the tab row. The
   sections and what each does are unchanged. The address keeps the open section (`?tab=` as today).
2. **Invitations:** JOINED ones are no longer shown (`AdminInvites.tsx` filter: WAITING and EXPIRED;
   CANCELLED is already hidden). The database keeps them.
3. **Status words and tags everywhere** (review #12): Rooms' "Choosing decks" etc. as a dot and a
   word on one line, never boxed like a button.
4. **Server and checks** (review #7):
   - the Status page's rows (server, database, live connection, rules engine, version and build)
     join the Server section;
   - the board-drawing check is a **Run check** button that loads the check only when pressed;
   - `/status` stays as an unlinked developer page, restyled in the shell's look, and is still
     where the renderer lifecycle check lives (`BATTLEFIELD_RENDERING.md` §1).
5. **The update switch** (review #13): "Hold new games", with "Running games finish; nobody can
   start a new one. Switch this on, wait for 'Safe to update', then update the server." It replaces
   "UPDATE WAITING · Switch on before updating…".
6. **Games** (review #14):
   - "Hide games that never started", on by default;
   - a **Lasted** column ("12 turns · 18 min");
   - a concession shown in the result ("Ash won · Cole conceded").
7. **Sign-ins** (review #19):
   - the account's own name (RudeLeft, Pat);
   - what was typed, in grey, only when no account matches;
   - the count reads "9 names".
8. Panel titles and section names in the card-title font, and buttons from 0132's family.

Out: nothing an administrator can do is added or removed.

## Phase 11 limits (from 0132), and what this spec adds

- **P11-E7, unchanged:**
  - each section reads only its own lists, drawn as each lands;
  - nothing is read while the page is hidden;
  - section clicks ≤ 50 ms, the first ≤ 300 ms;
  - the early reads are only the open section's (`earlyPages.ts` `adminOpening`, which follows
    the new section names).
- **PixiJS never loads into Admin.** The board-drawing check's code is imported only on
  "Run check" (a dynamic import), so Admin's own code size doesn't grow by it. This is checked on
  the built files: no PixiJS chunk is requested on opening Admin.
- "Hide games that never started" filters the list already read, with no second read.
- The Server section's extra rows come from the reads Status makes today (`/api/version`, health).
  Each is read once per opening and not on a timer while hidden. The Update poll keeps its own
  Phase 11 behaviour.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0139-A | An accepted invitation leaves the list; waiting and expired stay | e2e (`admin.spec.ts`) |
| F-0139-B | Every section still does what it did (existing admin tests pass, with the new section names) | e2e |
| F-0139-C | Section click ≤ 50 ms, first ≤ 300 ms. Nothing read while hidden. No PixiJS chunk requested until Run check | measure, network log |
| F-0139-D | Run check runs the board-drawing check and reports Ready | browser |
| F-0139-E | Games: never-started games hidden by default, Lasted column, concession shown. Sign-ins show account names | browser |
| F-0139-F | `/status` still works unlinked, in the shell's look | browser |
| F-0139-G | Loading compare against the baseline, and screenshots beside canvas 5 | `ci/measure.mjs compare`, owner |

## Amendments

None.
