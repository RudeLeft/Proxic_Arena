# 0301 — The page files in folders, and the largest ones split

**Status:** Built, released in 1.140.0 (2026-12-27). Approved by the owner 2026-12-27, by prompt ("Approve the layout", Canvas 97; Decision 179). Phase 15, Epics 3 and 6.

**Rules:** Presentation only -- where the page code lives; no Magic rule changes and players see no change.

Today 136 files sit loose in `frontend/src`. Each goes to the folder of the page or part it serves; each test goes with its
file. `battlefield/`, `search/` and `assets/` stay as they are; the game screen and the server get their own plan.

## 1. The folders

| Folder | What it holds | Files |
|---|---|---|
| `lobby/` | the Lobby: players, rooms, chat, voice | `activity.ts`, `alertReading.ts`, `chatEmoji.ts`, `lobby.ts`, `LobbyChat.tsx`, `LobbyPage.tsx`, `lobbyView.ts`, `LobbyVoice.tsx`, `status.ts`, `voice.ts`, `voiceClick.ts` |
| `match/` | a game's news from the server, before it is drawn | `delta.ts`, `GamePage.tsx`, `history.ts`, `match.ts`, `matchText.tsx`, `WatchPage.tsx` |
| `hall/` | Hall of Champions, badges, the Belt (joins the folder there) | `BeltMark.tsx`, `hall.ts`, `hallBadges.ts`, `hallChips.css`, `hallChips.tsx`, `hallSymbols.tsx` |
| `depot/` | Deck Depot | `DeckIconPicker.tsx`, `deckIcons.tsx`, `decks.ts`, `DecksPage.tsx` |
| `builder/` | the Deck Builder and proxy printing | `BuilderCompare.tsx`, `BuilderDeck.tsx`, `BuilderDeckLines.tsx`, `BuilderDeckMenus.tsx`, `BuilderFilters.tsx`, `BuilderFromList.tsx`, `BuilderList.tsx`, `BuilderPrintings.tsx`, `BuilderResults.tsx`, `BuilderStats.tsx`, `BuilderTabs.tsx`, `BuilderWindow.tsx`, `ColumnsMenu.tsx`, `compare.ts`, `CompareMark.tsx`, `DeckBuilderPage.tsx`, `decklists.ts`, `deckStats.ts`, `FilterNote.tsx`, `filterNotes.ts`, `HeadingFilter.tsx`, `listColumns.ts`, `printingPick.ts`, `PrintProxies.tsx`, `proxyPrint.ts`, `TickMark.tsx`, `Under.tsx`, `usePutAway.ts`, `workingDecks.ts` |
| `account/` | Account, Sign In, Join, Reset | `AccountDiscord.tsx`, `AccountEmail.tsx`, `AccountPage.tsx`, `auth.ts`, `AuthContext.tsx`, `ConfirmEmailPage.tsx`, `discordApp.ts`, `fieldChecks.tsx`, `JoinPage.tsx`, `linkCheck.ts`, `LinkNotChecked.tsx`, `LoginPage.tsx`, `ResetPage.tsx` |
| `admin/` | every Admin panel | `admin.ts`, `adminCall.ts`, `AdminCards.tsx`, `AdminDiscord.tsx`, `AdminEmail.tsx`, `AdminInvites.tsx`, `AdminOnly.tsx`, `AdminPage.tsx`, `AdminRecords.tsx`, `adminReports.css`, `AdminReports.tsx`, `AdminUpdate.tsx`, `cardList.ts`, `pictureCopy.ts` |
| `report/` | Report a Problem | `report.css`, `ReportDialog.tsx`, `reportLog.ts` |
| `shell/` | the frame around every page (joins the folder there) | `ErrorBoundary.tsx`, `notices.ts`, `NoticeStack.tsx`, `pageLife.ts`, `routes.tsx`, `tabTitle.ts`, `updateReload.ts` |
| `early/` | loading pages ahead of time | `early.ts`, `earlyPages.ts`, `kept.ts`, `lazyPage.tsx` |
| `cards/` | card pictures and close-ups that several pages use | `cardNames.ts`, `cardPicture.tsx`, `cardSize.ts`, `cardStates.ts`, `CardZoom.tsx`, `closeUp.tsx`, `PrintingArt.tsx` |
| `ui/` | small shared parts: windows, marks, avatars | `arrowKeys.ts`, `Ask.tsx`, `avatars.tsx`, `DropArrow.tsx`, `FitName.tsx`, `Hourglass.tsx`, `knownAvatars.ts`, `LoadState.tsx`, `Notice.tsx`, `pageWindow.ts`, `pictureSizes.ts`, `Sign.tsx`, `useMinute.ts`, `useSettled.ts`, `WindowClose.tsx` |
| `base/` | words, dates, sounds and small readers | `dates.ts`, `people.ts`, `protocol.ts`, `read.ts`, `shownTimer.ts`, `sounds.ts`, `words.ts` |
| `testing/` | test helpers | `test-boards.ts`, `test-css.ts`, `test-env.ts`, `test-hall.ts`, `test-renders.ts`, `test-screen.ts`, `test-setup.ts` |
| (loose) | stay in `frontend/src`: the app starts from them | `main.tsx`, `styles.css`, `vite-env.d.ts` |

`base` and `ui` know nothing of a page; where one still does (an avatar's name from the lobby), the shared piece moves down.

## 2. The splits, after the folders

| File | Parts |
|---|---|
| `match/match.ts` | board and question types, their readers, the play log, state, the catch-up queue, the connection, words |
| `lobby/lobby.ts` | state, reducer, chat, readers, words, connection, room and game requests |
| `lobby/LobbyPage.tsx` | layout, room requests, players, rooms, Around the Arena, your room |
| `admin/AdminPage.tsx`, `admin/admin.ts` | one part for each Admin section |
| `builder/BuilderFilters.tsx` | the shell and one file a filter |
| `match/matchText.tsx` | results, questions, targets, Cancel |
| `depot/DecksPage.tsx` | library, open deck, sharing, cards |
| `builder/BuilderDeck.tsx` | saving, the list, the name, Put in Deck Depot |

`early/early.ts` is split only if it can be done with no change in order or timing; alone, with the slow-link tests.

## What proves it

- One folder or one file a commit, with no other change in it, so each can be undone.
- After each: types, ESLint, Prettier, the source checks and the whole page suite, with the same tests as before.
- At the end: the browser tests, the size of what a first visit loads, and pictures of the pages before and after.
