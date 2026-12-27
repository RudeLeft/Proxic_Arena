package net.barnflix.proxic.report

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject

// What a report's pages send and read.

/** What the page sends. */
@Serializable
data class ReportSubmission(
    /** "PROBLEM" or "IDEA". */
    val kind: String = "",
    /** The form's answers, as the page names them; strings, or lists of strings. */
    val answers: JsonObject = JsonObject(emptyMap()),
    /** What the page knew: the page, the game and its moment, version, browser, screen. */
    val context: JsonObject = JsonObject(emptyMap()),
    /** The game being played, when there is one. */
    val matchId: String? = null,
    /** Attach that game's record (the player may untick it). */
    val includeRecord: Boolean = true,
    /** The picture, as a data URL ("data:image/png;base64,..."), or none. */
    val picture: String? = null,
    /** The page's log: one JSON object a line. */
    val browserLog: String? = null,
)

@Serializable
data class ReportSent(
    val number: Int,
)

@Serializable
data class ReportListItem(
    val number: Int,
    val kind: String,
    val status: String,
    val summary: String,
    /** Spec 0154 — who sent it: their display name, and their email where the username was. */
    val displayName: String,
    val email: String? = null,
    val createdAt: String,
    /** "In a game · turn 7 · Main 1", "Lobby"... */
    val where: String,
    val attached: List<String>,
)

@Serializable
data class ReportsResponse(
    val reports: List<ReportListItem>,
    val newCount: Int,
    /** Spec 0148 -- Admin's "Email new reports" switch, as the server keeps it. */
    val emailNew: Boolean = true,
)

@Serializable
data class ReportFile(
    val name: String,
    val bytes: Long,
)

@Serializable
data class ReportDetail(
    val number: Int,
    val kind: String,
    val status: String,
    val summary: String,
    /** Spec 0154 — see [ReportListItem.displayName]. */
    val displayName: String,
    val email: String? = null,
    val createdAt: String,
    val answers: JsonObject,
    val context: JsonObject,
    val matchId: String?,
    val adminNote: String,
    val files: List<ReportFile>,
)

@Serializable
data class ReportChange(
    val status: String? = null,
    val adminNote: String? = null,
)
