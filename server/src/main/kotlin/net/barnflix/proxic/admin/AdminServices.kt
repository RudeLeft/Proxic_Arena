package net.barnflix.proxic.admin

import net.barnflix.proxic.admin.update.UpdateDesk
import net.barnflix.proxic.admin.update.UpdateWaiting
import net.barnflix.proxic.auth.accounts.Renames
import net.barnflix.proxic.auth.links.InviteDesk
import net.barnflix.proxic.auth.links.ResetDesk
import net.barnflix.proxic.auth.mail.MailSettings
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.auth.signin.SignInLog
import net.barnflix.proxic.start.ServerConfig
import java.util.UUID

// What the Admin page's routes work with.

/** What is written down: admin actions, and the sign-in attempts the page reads. */
class AdminRecords(
    val actions: AdminActions,
    val signIns: SignInLog,
    /** Recent matches and their game records. */
    val matches: AdminMatches,
)

/** Everything an admin route needs, in one place, so the route table reads. */
class AdminServices(
    val config: ServerConfig,
    val sessions: Sessions,
    val adminAccounts: AdminAccounts,
    val rooms: AdminRooms,
    val records: AdminRecords,
    val serverState: () -> ServerStateView,
    /**
     * An account was created, disabled, enabled or renamed, or the Belt was
     * reset or records purged: the lobby's lists (Players, the Hall) change.
     */
    val accountsChanged: suspend () -> Unit = {},
    /** Invitations; none without a database. */
    val inviteDesk: InviteDesk? = null,
    /** The Email tab's settings. */
    val mailSettings: MailSettings? = null,
    /** Password resets by email; none without a database. */
    val resetDesk: ResetDesk? = null,
    /** Players' reports of problems and ideas; none without a database. */
    val reports: net.barnflix.proxic.report.Reports? = null,
    /** Admin → Reports, "Email new reports"; none without a database. */
    val reportEmails: net.barnflix.proxic.report.ReportEmailSwitch? = null,
    /** The Belt and records tab; none without a database. */
    val recordsDesk: AdminRecordsDesk? = null,
    /** Renaming a player; none without a database. */
    val renames: Renames? = null,
    /** A renamed player who is here is told at once. */
    val renamed: suspend (UUID) -> Unit = {},
    /**
     * "Update coming": the hold (in memory; off at every
     * start), the games and rooms it waits for, and the email when it is safe.
     */
    val updates: UpdateDesk = UpdateDesk(UpdateWaiting()),
    /** The Discord box (Server and Checks); none without a database. */
    val discord: net.barnflix.proxic.discord.DiscordSwitch? = null,
    /** The card list's state; none without a database. */
    val cardList: net.barnflix.proxic.cards.CardList? = null,
)
