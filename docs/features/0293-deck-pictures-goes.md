# 0293 — Deck Pictures goes

**Status:** Built, released in 1.136.0 (2026-12-26). Approved (Decision 170, 2026-12-26).

Spec 0289's Deck Pictures panel gave every deck in Deck Depot the sharp pictures, once. That is done, so it is removed:

- Admin, Cards and Pictures shows the Card List and Card Pictures panels only.
- The server's job, its six addresses and its three tables (`V061__no_deck_picture_job.sql`) are gone, and with them
  Put the Old Pictures Back. The old pictures' files go with the weekly clean-up of unused pictures.
- No deck changes: its cards, pictures, record and shares stay as they are.

## Checks

| Id | What | Where |
|---|---|---|
| F-0293-A | The addresses are gone and the tables with them | `AdminApiTest`, `DatabaseTest` |
| F-0293-B | Cards and Pictures shows its other two panels as before | `admin-cards.spec.ts` |
