package net.barnflix.proxic.setup

import io.ktor.http.HttpHeaders
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.header
import net.barnflix.proxic.base.inTransaction
import java.net.URI
import java.util.Locale
import javax.sql.DataSource

// The address this server goes by.
//
// Normally its settings say it (PUBLIC_BASE_URL), and nothing here changes
// it. A server started by one of the files in install/ (PROXIC_HOME_INSTALL)
// has no address yet: until an administrator saves an https one, people on
// the home network sign in over plain http, and links name the address the
// administrator uses. Once it is saved, sign-in works only there.

class WebAddress(
    private val configured: String,
    private val configuredSecure: Boolean,
    /** Started by one of the files in install/. */
    val home: Boolean,
) {
    /** Asks an address whether it reaches this server. */
    val check by lazy { AddressCheck() }

    /** The https address an administrator saved; null until then. */
    @Volatile
    var saved: String? = null
        private set

    @Volatile
    private var atHome: String = "http://localhost:8765"

    @Volatile
    private var store: DataSource? = null

    /** What invitations, emails and Discord name, and the one other origin a request may come from. */
    val origin: String get() = if (home) saved ?: atHome else configured

    /** Whether sign-in cookies are Secure, which a browser keeps only over https. */
    val secure: Boolean get() = if (home) saved != null else configuredSecure

    /** Reads what was saved; before the first request. */
    fun load(dataSource: DataSource) {
        if (!home) return
        store = dataSource
        dataSource.connection.use { connection ->
            connection.prepareStatement("SELECT origin, home_origin FROM web_address").use { statement ->
                statement.executeQuery().use { rows ->
                    if (rows.next()) {
                        saved = rows.getString(1)
                        rows.getString(2)?.let { atHome = it }
                    }
                }
            }
        }
    }

    /** An administrator is here: until an https address is saved, links name the address they use. */
    fun usedAt(call: ApplicationCall) {
        if (!home || saved != null) return
        val here = call.homeOrigin() ?: return
        // "localhost" is this computer only, so it never replaces an address others can open.
        if (here == atHome || isThisComputer(here)) return
        write("home_origin", here)
        atHome = here
    }

    /** Saves the https address and ends every sign-in made over plain http. */
    fun save(origin: String) {
        write("origin", origin, thenRun = "UPDATE user_session SET revoked_at = now() WHERE revoked_at IS NULL")
        saved = origin
    }

    private fun write(
        column: String,
        value: String,
        thenRun: String? = null,
    ) = checkNotNull(store).inTransaction { connection ->
        connection
            .prepareStatement(
                "INSERT INTO web_address (id, $column) VALUES (1, ?) " +
                    "ON CONFLICT (id) DO UPDATE SET $column = excluded.$column, updated_at = now()",
            ).use {
                it.setString(1, value)
                it.executeUpdate()
            }
        thenRun?.let { sql -> connection.prepareStatement(sql).use { it.executeUpdate() } }
    }

    companion object {
        private val HOST = Regex("""[A-Za-z0-9.-]{1,253}(:\d{1,5})?|\[[0-9A-Fa-f:.]{2,45}](:\d{1,5})?""")
        private val NAME = Regex("""(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]""")

        private fun ApplicationCall.homeOrigin(): String? {
            val host = request.header(HttpHeaders.Host)?.takeIf(HOST::matches) ?: return null
            val scheme = if (request.header(HttpHeaders.XForwardedProto) == "https") "https" else "http"
            return "$scheme://$host"
        }

        private fun isThisComputer(origin: String) =
            URI(origin).host?.trim('[', ']').orEmpty().let {
                it == "localhost" || it == "::1" || it.startsWith("127.")
            }

        /**
         * What an administrator typed, as an https origin; null when it can't
         * be one. A name, never a bare number address: a certificate is made
         * for a name. "https://" may be left out.
         */
        fun parse(typed: String): String? {
            val text = typed.trim().let { if ("://" in it) it else "https://$it" }
            val uri = runCatching { URI(text) }.getOrNull() ?: return null
            val host = uri.host?.lowercase(Locale.ROOT) ?: return null
            val bare = uri.rawUserInfo == null && uri.rawQuery == null && uri.rawFragment == null
            val plainPath = uri.rawPath.isNullOrEmpty() || uri.rawPath == "/"
            val port = if (uri.port == -1 || uri.port == HTTPS) "" else ":${uri.port}"
            return "https://$host$port".takeIf {
                uri.scheme.equals("https", ignoreCase = true) && bare && plainPath && NAME.matches(host)
            }
        }

        private const val HTTPS = 443
    }
}
