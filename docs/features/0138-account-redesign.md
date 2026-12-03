# 0138 — Account in two columns: you on the left, keeping your account safe on the right

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas
`local/canvases/redesign-1203-4-account.html`. Built on spec 0132's style, and bound by its
**Phase 11 limits** section. It includes review #10.

**Owner decisions** (2026-12-03, by prompt):

1. The brief, verbatim: "I like account overall but we should make sure it matches the style of the
   other pages … the MTG font needs to get involved in this page just like the others."
2. **"Your season"** is kept (question G).
3. **"Yes, as shown"** for the layout.

## What the player sees

Pat opens Account and sees everything without scrolling at 1920×1080.

**Left column:**
- **Profile**: his avatar large, "Pat" in the card-title font, a Player tag, "username: Pat (doesn't change)",
  Change avatar, and the display name box with the hint "Up to 12 letters. Shown in the lobby, at
  the table and in chat."
- **Your season**: place, rating and badges, with "Open the Hall →".
- **Sounds**.

**Right column:** Email, Password (the two new-password boxes side by side, and the "!" warning),
Deck Builder computers, and Sign out everywhere (red).

## Scope

In:
1. Title row: "Account", with "Signed in as Pat · Player".
2. Two columns as above. Every section keeps exactly today's behaviour; only its place and look change.
3. The display-name hint changes to "Up to 12 letters…", replacing "Needed, up to 12 characters"
   with a green tick.
4. Your season: place (or "Playing their way in · 3 of 5"), rating and badge count, from `/api/hall`.

Out: nothing about sign-in, sessions or linking changes.

## Phase 11 limits (from 0132), and what this spec adds

- **Avatars (P11-E2):**
  - one avatar fetched on arrival, as today;
  - the picker loads its pictures only when opened, on-screen first, ≤ 40 up front;
  - on-screen avatars ≤ 500 ms.
- **Your season's read:** `/api/hall` is read once, through the Hall's own kept entry (`useKept`), so
  a player who has been to the Hall this tab reads nothing new. It is not added to Account's early
  reads (`earlyPages.ts`), so it never delays Account being usable. It is drawn when it lands, in a
  space kept for it, so nothing jumps.
- Account usable time stays inside the baseline's band.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0138-A | Every section works as before: display name, avatar, email, password, link, sounds, sign out everywhere (the existing Account tests pass unchanged, except for wording) | e2e |
| F-0138-B | At 1920×1080 the page's content fits without scrolling | browser |
| F-0138-C | Your season reads `/api/hall` once, not at all after a Hall visit in the same tab, and nothing moves when it lands | network log, layout check |
| F-0138-D | Avatar measures (P11-E2) and loading compare against the baseline | `ci/measure.mjs compare` |
| F-0138-E | Screenshots beside canvas 4 | owner |

## Amendments

None.
