package net.barnflix.proxic.start

import net.barnflix.proxic.admin.update.UpdateDesk
import net.barnflix.proxic.admin.update.UpdateWaiting
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.auth.signin.SignInLog
import net.barnflix.proxic.match.live.MatchRuntime

// What the Admin API needs of what is already built.

/** What databaseRoutes already built, that the Admin API also needs. */
internal class AdminParts(
    val sessions: Sessions,
    val accounts: Accounts,
    val signIns: SignInLog,
    val rooms: net.barnflix.proxic.room.RoomService,
    val runtime: MatchRuntime,
    val lobby: net.barnflix.proxic.lobby.LobbyService,
    /** Spec 0056, 0146 — the hold the lobby, the rooms and the launcher also read, and what it waits for. */
    val updates: UpdateDesk =
        UpdateDesk(
            UpdateWaiting(),
        ),
    /** Spec 0155 — Discord's tables: the Server and Checks line, and (Amendment 1) the Discord box. */
    val discord: net.barnflix.proxic.discord.DiscordSwitch? = null,
    /** Spec 0268 — the card list and its daily check. */
    val cardList: net.barnflix.proxic.cards.CardList? = null,
)
