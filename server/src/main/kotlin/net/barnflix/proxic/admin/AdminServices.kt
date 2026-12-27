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
    /** PHASE_07 §7.56 — recent matches and their game records. */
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
    /** Spec 0014 — invitations; none without a database. */
    val inviteDesk: InviteDesk? = null,
    /** Spec 0014 amendment 1 — the Email tab's settings. */
    val mailSettings: MailSettings? = null,
    /** Spec 0026 — password resets by email; none without a database. */
    val resetDesk: ResetDesk? = null,
    /** Spec 0039 — players' reports of problems and ideas; none without a database. */
    val reports: net.barnflix.proxic.report.Reports? = null,
    /** Spec 0148 — Admin → Reports, "Email new reports"; none without a database. */
    val reportEmails: net.barnflix.proxic.report.ReportEmailSwitch? = null,
    /** Spec 0048 — the Belt and records tab; none without a database. */
    val recordsDesk: AdminRecordsDesk? = null,
    /** Spec 0041 Amendment 3 — renaming a player; none without a database. */
    val renames: Renames? = null,
    /** Spec 0041 Amendment 3 — a renamed player who is here is told at once. */
    val renamed: suspend (UUID) -> Unit = {},
    /**
     * Spec 0056, 0146 — "Update coming": the hold (in memory; off at every
     * start), the games and rooms it waits for, and the email when it is safe.
     */
    val updates: UpdateDesk = UpdateDesk(UpdateWaiting()),
    /** Spec 0155 Amendment 1 — the Discord box (Server and Checks); none without a database. */
    val discord: net.barnflix.proxic.discord.DiscordSwitch? = null,
    /** Spec 0268 — the card list's state; none without a database. */
    val cardList: net.barnflix.proxic.cards.CardList? = null,
)
