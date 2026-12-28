# 0304 — The server's files in folders, and the largest ones split

**Status:** Built, released in 1.141.0 (2026-12-27). Approved by the owner 2026-12-27, by prompt ("Approve the layout", Canvas 98; Decision 180). Phase 15, Epics 3 and 6.

**Rules:** Presentation only -- where the server's code lives; no Magic rule changes and players see no change. No table,
saved file, address or message changes.

Paths are under `server/src/main/kotlin/net/barnflix/proxic/`. A Kotlin folder is also a package: each file's package line and
the imports of it change with the move, and a test goes with its file. `room/`, `lobby/`, `cards/`, `discord/`, `report/` and
`hall/` stay one folder each.

## 1. The splits, first

| File | Parts | What must stay as it is |
|---|---|---|
| `Application.kt` | start; plugins; health routes; static files; database routes; the system connection | the signed-in gate before every route; the order things start in |
| `deck/DeckRoutes.kt` | shapes; reading; upload; routes | the upload's own size limit stays on its route |
| `deck/DeckImporter.kt` | import; pictures; refusals; names | the order of the checks |
| `auth/Accounts.kt` | names and rules; accounts; passwords; sessions | a password, its links and its sessions change in one transaction |
| `lobby/LobbySocketHandler.kt` | interfaces; arriving and leaving; announcements; the session | the order of the messages on connecting |
| `cards/CardLookup.kt` | the printings window; a pasted list; finding a name; types; routes | one database connection for a whole list |
| `cards/PictureCopy.kt` | the job; first look; the numbers; copying one | the job and the first look share one copier |
| `match/MatchProtocol.kt` | questions; outcomes; announcing | types only |
| `match/MatchRecords.kt` | status; decks and pictures; numbers | the numbers are saved in the ending's transaction |
| `match/MatchWorker.kt` | the process; commands; starting it | writes stay behind one lock |
| `room/RoomService.kt` | seats; deck and ready | each action is one transaction |
| `report/Reports.kt` | shapes; checking; rows; files | number, files, then the row |

Smaller files that do several jobs follow the same rule.

## 2. The folders, after the splits

A new part goes where its file goes, unless its job belongs to another folder of the table.

| Folder | What it holds | Files |
|---|---|---|
| `start/` | puts the parts together when the server starts | `AdminWiring`, `DeckBuilderWiring`, `DiscordWiring`, `RoomWiring`, `DataKeeping`, `BuildInfo`, `ServerConfig`, `HealthChecks` |
| `web/` | what every request and answer goes through | `ErrorReplies`, `HttpEfficiency`, `Limits`, `Protocol`, `RoutedPath`, `SecurityHeaders`, `SlowWork`, `SocketCompression` |
| `base/` | the database, the log and the wording | `Database`, `Transactions`, `PlayerWords`, `SweptFolder`, `LogAddresses`, `LogContext` |
| the root (loose) | stay | `Application` |
| `deck/depot/` | Deck Depot: the library, sharing, icons, changing a printing | `DeckRoutes`, `DeckIconRoutes`, `DeckRenameRoutes`, `DeckShareRoutes`, `DeckSharing`, `DeckReprint`, `DeckCategoryFill` |
| `deck/builder/` | The Deck Builder and Put in Deck Depot | `WorkingDecks`, `WorkingDeckRoutes`, `WorkingDeckTabs`, `WorkingDeckPut`, `WorkingDeckCheck`, `BuilderCards`, `BuiltPictures`, `BroughtCards`, `BroughtPictures`, `CheckCards`, `CardFormats`, `DeckFormats`, `FormatCheck`, `ListColumns`, `TokenPictures` |
| `deck/check/` | is this deck allowed in Open Format | `CardResolver`, `CheckerProcess`, `DeckRules`, `DeckPool`, `OpenFormat`, `SideboardUse` |
| `deck/pack/` | reading a deck file | `DeckImporter`, `PackageInspector`, `PackageLimits`, `OldPictures`, `UploadCleanup` |
| `deck/pictures/` | deck pictures, kept and cleaned up | `ArtStore`, `WebpEncoder`, `ZoomCopy`, `PictureCopies`, `PictureCleanup`, `PictureRoutes`, `CopyPictures`, `PrintingPictures` |
| `deck/print/` | the proxy PDF | `ProxyPdf`, `ProxyPrints`, `ProxyRoutes`, `ProxySheet` |
| `deck/` (loose) | stay | `DeckList`, `DeckNames`, `DeckIcons`, `DeckAccess`, `DeckAccessListener`, `DeckRows` |
| `match/launch/` | from Start Game to a running game | `MatchLaunch`, `MatchLauncher`, `MatchRoutes`, `TestDeals` |
| `match/live/` | a game while it is played, and how it ends | `LiveMatch`, `MatchRuntime`, `MatchEndings`, `MatchDecisions`, `MatchRequests`, `MatchReports`, `MatchPauses`, `SeatLinks`, `ServerStopping`, `AskingWords` |
| `match/socket/` | each player's and spectator's connection | `MatchSocket`, `EarlyMatchSockets`, `PlayerOpen`, `Spectating`, `MatchHub`, `SendQueue`, `MatchResume`, `SeatReplay` |
| `match/board/` | the board as it is sent | `BoardDelta`, `BoardHistory`, `BoardStream`, `MatchArt` |
| `match/worker/` | talking to the rules engine | `MatchWorker`, `WorkerFrames`, `WorkerReading`, `MatchProtocol`, `DecisionLayout`, `MatchTiming`, `ForgeWorker` |
| `match/records/` | what is kept of a game | `MatchRecords`, `MatchStore`, `MatchRecovery`, `GameRecord`, `GameNumbers` |
| `auth/signin/` | signing in and staying signed in | `AuthEvents`, `AuthGates`, `AuthRoutes`, `LoginThrottle`, `PasswordHasher`, `SessionMaintenance`, `SignedInGate`, `SignInLog`, `UserSocket` |
| `auth/accounts/` | the accounts themselves | `AccountChanges`, `AccountRoutes`, `Accounts`, `AdminTool`, `EmailAddresses`, `LastSeen`, `NoEmailYet`, `Renames` |
| `auth/links/` | invitations, password resets, email changes | `EmailChanges`, `InviteRoutes`, `Invites`, `OldLinks`, `PasswordResets`, `ResetRoutes` |
| `auth/mail/` | sending email | `AccountEmails`, `Mailer`, `MailSettings` |
| `admin/update/` | "Update coming" and the wait for running games | `AdminUpdateRoutes`, `ReleaseCheck`, `UpdateDesk`, `UpdateWaiting` |
| `admin/` (loose) | stay | `AdminAccounts`, `AdminActions`, `AdminCardListRoutes`, `AdminDiscordRoutes`, `AdminEmailRoutes`, `AdminInviteRoutes`, `AdminMatches`, `AdminOverview`, `AdminPictureRoutes`, `AdminPurge`, `AdminPurgeRoutes`, `AdminRenameRoutes`, `AdminResetRoutes`, `AdminRooms`, `AdminRoutes`, `ChatDeletions` |

`ForgeWorker` moves from the root to `match/worker/`. `Application` stays because the server is started from it by name.

- `AdminTool` is started by name too (`server/build.gradle.kts`): that line, and every script or paper naming a moved file, changes
  in the same commit.
- A logger named by text keeps its name.

`MatchRuntime`, `MatchEndings`, `MatchRecords` and the tests of starting, ending and connecting are being repaired elsewhere:
they are split and moved last, once those repairs are on main.

## What proves it

- One folder or one file a commit, with no other change in it, so each can be undone.
- After each: the whole server suite with the same tests as before, ktlint, detekt and the source checks.
- At the end: a real start of the server, the browser tests of the pages and of a game, and an account made by the operator's tool.
