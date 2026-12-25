package net.barnflix.proxic.admin

import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.client.statement.readRawBytes
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import net.barnflix.proxic.Database
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.Limits
import net.barnflix.proxic.ServerConfig
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.AccountStatus
import net.barnflix.proxic.auth.Accounts
import net.barnflix.proxic.auth.CSRF_COOKIE
import net.barnflix.proxic.auth.CSRF_HEADER
import net.barnflix.proxic.auth.Role
import net.barnflix.proxic.auth.SESSION_COOKIE
import net.barnflix.proxic.auth.Sessions
import net.barnflix.proxic.createUser
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.findByName
import net.barnflix.proxic.module
import net.barnflix.proxic.room.RoomService
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * The Admin API — PHASE_07 §7.67, §7.68, Amendment 9.
 *
 * §7.68 asks two things of these tests in particular: that a player
 * cannot reach ANY admin route, and that the last-admin rule holds
 * against the API, not only the page.
 */
class AdminApiTest {
    private var container: FreshDatabase? = null
    private val password = "a perfectly fine passphrase"

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        // The database is fresh each run, so the report folders must be
        // too: report 3 of an earlier run otherwise lends its files to
        // this run's report 3.
        java.io.File("build/test-admin/bug-reports").deleteRecursively()
        container =
            TestPostgres.fresh()
        database().use { db ->
            val accounts = Accounts(db.dataSource())
            accounts.createUser("RudeLeft", password, Role.ADMIN)
            accounts.createUser("Pat", password, Role.PLAYER)
        }
    }

    @AfterTest
    fun stop() = container!!.stop()

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = "build/test-admin",
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    private fun database(): Database = Database.connect(config())!!.also { it.migrate() }

    private fun userId(username: String): UUID {
        database().use { return Accounts(it.dataSource()).findByName(username)!!.userId }
    }

    private fun <T> sql(
        query: String,
        read: (java.sql.ResultSet) -> T,
    ): T =
        database().use { db ->
            db.dataSource().connection.use { c -> c.createStatement().executeQuery(query).use(read) }
        }

    private class Session(
        val token: String,
        val csrf: String,
    )

    private suspend fun ApplicationTestBuilder.signIn(
        username: String,
        secret: String = password,
        from: String? = null,
    ): HttpResponse =
        client.post("/api/auth/login") {
            contentType(ContentType.Application.Json)
            from?.let { header("X-Forwarded-For", it) }
            setBody("""{"email":"${emailOf(username)}","password":"$secret"}""")
        }

    private suspend fun ApplicationTestBuilder.session(username: String): Session {
        val response = signIn(username)

        fun cookie(name: String) =
            response.headers
                .getAll(HttpHeaders.SetCookie)!!
                .first { it.startsWith("$name=") }
                .substringAfter("=")
                .substringBefore(";")
        return Session(cookie(SESSION_COOKIE), cookie(CSRF_COOKIE))
    }

    private suspend fun ApplicationTestBuilder.call(
        session: Session?,
        method: String,
        path: String,
        json: String? = null,
        csrf: Boolean = true,
    ): HttpResponse {
        val build: io.ktor.client.request.HttpRequestBuilder.() -> Unit = {
            session?.let {
                header(HttpHeaders.Cookie, "$SESSION_COOKIE=${it.token}; $CSRF_COOKIE=${it.csrf}")
                if (csrf) header(CSRF_HEADER, it.csrf)
            }
            json?.let {
                contentType(ContentType.Application.Json)
                setBody(it)
            }
        }
        return when (method) {
            "GET" -> client.get(path, build)
            "PUT" -> client.put(path, build)
            "DELETE" -> client.delete(path, build)
            else -> client.post(path, build)
        }
    }

    @Test
    fun `a player reaches no admin route, and nobody signed out does either`() =
        testApplication {
            application { module(config()) }
            val pat = session("Pat")
            val target = userId("RudeLeft")
            for ((method, template) in everyRoute) {
                val path = template.replace("{id}", target.toString()).replace("{room}", UUID.randomUUID().toString())
                val asPlayer = call(pat, method, path, """{"status":"DISABLED","role":"PLAYER","password":"x"}""")
                assertEquals(HttpStatusCode.Forbidden, asPlayer.status, "$method $path as a player")
                assertEquals(HttpStatusCode.Unauthorized, call(null, method, path).status, "$method $path anonymous")
            }
            // And nothing happened to the administrator Pat aimed at.
            assertEquals(
                "ACTIVE",
                sql("SELECT status FROM app_user WHERE display_name = 'RudeLeft'") {
                    it.next()
                    it.getString(1)
                },
            )
        }

    @Test
    fun `the last active administrator cannot be disabled or demoted, by themselves either`() =
        testApplication {
            application { module(config()) }
            val admin = session("RudeLeft")
            val me = userId("RudeLeft")

            val disable = call(admin, "PUT", "/api/admin/accounts/$me/status", """{"status":"DISABLED"}""")
            assertEquals(HttpStatusCode.Conflict, disable.status)
            assertTrue(disable.bodyAsText().contains("LAST_ADMIN"))
            val demote = call(admin, "PUT", "/api/admin/accounts/$me/role", """{"role":"PLAYER"}""")
            assertEquals(HttpStatusCode.Conflict, demote.status)

            // With a second administrator, either may go -- and then the
            // other is the last one.
            val pat = userId("Pat")
            val promote = call(admin, "PUT", "/api/admin/accounts/$pat/role", """{"role":"ADMIN"}""")
            assertEquals(HttpStatusCode.OK, promote.status)
            val stepDown = call(admin, "PUT", "/api/admin/accounts/$me/role", """{"role":"PLAYER"}""")
            assertEquals(HttpStatusCode.OK, stepDown.status)
            val patSession = session("Pat")
            val last = call(patSession, "PUT", "/api/admin/accounts/$pat/status", """{"status":"DISABLED"}""")
            assertEquals(HttpStatusCode.Conflict, last.status)
            // The demoted administrator lost the API on the very next request (§3.19).
            assertEquals(HttpStatusCode.Forbidden, call(admin, "GET", "/api/admin/accounts").status)
        }

    @Test
    fun `two administrators disabling each other at once cannot leave none`() {
        database().use { db ->
            val source = db.dataSource()
            val sessions = Sessions(source)
            val accounts = Accounts(source, sessions)
            accounts.createUser("Sam", password, Role.ADMIN)
            val admin = AdminAccounts(source, accounts, sessions)
            val ids = listOf(userId("RudeLeft"), userId("Sam"))
            repeat(20) {
                for (id in ids) admin.setStatus(id, AccountStatus.ACTIVE)
                val start = CountDownLatch(1)
                val pool = Executors.newFixedThreadPool(2)
                val results =
                    ids.map { target ->
                        pool.submit<AdminChange> {
                            start.await()
                            admin.setStatus(target, AccountStatus.DISABLED)
                        }
                    }
                start.countDown()
                val outcomes = results.map { it.get() }
                pool.shutdown()
                assertEquals(1, outcomes.count { it is AdminChange.Done }, outcomes.toString())
                assertEquals(
                    1,
                    sql("SELECT count(*) FROM app_user WHERE role = 'ADMIN' AND status = 'ACTIVE'") {
                        it.next()
                        it.getInt(1)
                    },
                )
            }
        }
    }

    @Test
    fun `an administrator creates an account, and the rules of Phase 3 still apply`() =
        testApplication {
            application { module(config()) }
            val admin = session("RudeLeft")
            val created =
                call(
                    admin,
                    "POST",
                    "/api/admin/accounts",
                    """{"email":"${emailOf("kwil")}","displayName":"Kwil","password":"$password","role":"PLAYER"}""",
                )
            assertEquals(HttpStatusCode.Created, created.status, created.bodyAsText())
            val listed = call(admin, "GET", "/api/admin/accounts").bodyAsText()
            assertTrue(listed.contains("\"email\":\"${emailOf("kwil")}\""), listed)
            assertEquals(HttpStatusCode.OK, signIn("kwil").status)

            val accounts = "/api/admin/accounts"
            val twin = """{"email":"${emailOf("KWIL").uppercase()}","displayName":"Kwil 2","password":"$password"}"""
            val again = call(admin, "POST", accounts, twin)
            assertEquals(HttpStatusCode.Conflict, again.status)
            val short = """{"email":"${emailOf("oxbow")}","displayName":"Oxbow","password":"short"}"""
            val weak = call(admin, "POST", accounts, short)
            assertEquals(HttpStatusCode.UnprocessableEntity, weak.status)
            // Spec 0041: a display name is required, at most 12 characters.
            val unnamed = call(admin, "POST", accounts, """{"email":"${emailOf("nameless")}","password":"$password"}""")
            assertEquals(HttpStatusCode.UnprocessableEntity, unnamed.status)
            assertTrue(unnamed.bodyAsText().contains("INVALID_DISPLAY_NAME"), unnamed.bodyAsText())
            // CSRF, like every other change (§3.52).
            val forged =
                call(
                    admin,
                    "POST",
                    "/api/admin/accounts",
                    """{"email":"${emailOf("forged")}","displayName":"","password":"$password"}""",
                    csrf = false,
                )
            assertEquals(HttpStatusCode.Forbidden, forged.status)
        }

    @Test
    fun `no administrator can set a password, and an email address is the player's to have (spec 0026)`() =
        testApplication {
            application { module(config()) }
            val admin = session("RudeLeft")
            val pat = userId("Pat")
            // Owner 2026-10-28: the route that set a password is gone.
            val gone = "/api/admin/accounts/$pat/password"
            val old = call(admin, "POST", gone, """{"password":"anything at all here"}""")
            assertEquals(HttpStatusCode.NotFound, old.status)
            assertEquals(HttpStatusCode.OK, signIn("Pat").status, "the password is unchanged")

            val bad = call(admin, "PUT", "/api/admin/accounts/$pat/email", """{"email":"not an address"}""")
            assertEquals(HttpStatusCode.UnprocessableEntity, bad.status)
            val saved = call(admin, "PUT", "/api/admin/accounts/$pat/email", """{"email":" Pat@Example.com "}""")
            assertEquals(HttpStatusCode.OK, saved.status, saved.bodyAsText())
            val listed = call(admin, "GET", "/api/admin/accounts").bodyAsText()
            assertTrue(listed.contains("\"email\":\"pat@example.com\""), listed)

            // An address, but no email account in a test: refused, and no link anywhere.
            val notSetUp = call(admin, "POST", "/api/admin/accounts/$pat/password-reset")
            assertEquals(HttpStatusCode.UnprocessableEntity, notSetUp.status)
            assertTrue(notSetUp.bodyAsText().contains("EMAIL_NOT_SET_UP"), notSetUp.bodyAsText())
            assertFalse(notSetUp.bodyAsText().contains("/reset#"))

            val recorded =
                sql("SELECT action || ' ' || target FROM admin_action") { rows ->
                    buildList { while (rows.next()) add(rows.getString(1)) }
                }
            assertEquals(listOf("EMAIL_CHANGED pat@example.com"), recorded)
        }

    @Test
    fun `the Computers tab lists every linked computer with its address, and Remove ends the link (spec 0027)`() =
        testApplication {
            application { module(config()) }
            val token =
                database().use { db ->
                    val devices =
                        net.barnflix.proxic.auth
                            .DeviceLinks(db.dataSource())
                    val code = devices.makeCode(userId("Pat")).code
                    val token = devices.link(code, "PAT-PC")!!.token
                    assertNotNull(devices.authenticate(token, "203.0.113.7"))
                    token
                }
            val admin = session("RudeLeft")
            val listed = call(admin, "GET", "/api/admin/computers").bodyAsText()
            assertTrue(listed.contains("\"name\":\"PAT-PC\""), listed)
            assertTrue(listed.contains("\"email\":\"${emailOf("Pat")}\",\"displayName\":\"Pat\""), listed)
            assertTrue(listed.contains("\"lastUsedFrom\":\"203.0.113.7\""), listed)
            assertFalse(listed.contains(token), "never the link's token")
            val accounts = call(admin, "GET", "/api/admin/accounts").bodyAsText()
            assertTrue(Regex("\"displayName\":\"Pat\"[^}]*\"computers\":1").containsMatchIn(accounts), accounts)

            val deviceId = Regex("\"deviceId\":\"([^\"]+)\"").find(listed)!!.groupValues[1]
            val removed = call(admin, "POST", "/api/admin/computers/$deviceId/remove")
            assertEquals(HttpStatusCode.OK, removed.status, removed.bodyAsText())
            assertEquals(HttpStatusCode.NotFound, call(admin, "POST", "/api/admin/computers/$deviceId/remove").status)
            assertFalse(call(admin, "GET", "/api/admin/computers").bodyAsText().contains("PAT-PC"))
            database().use { db ->
                val devices =
                    net.barnflix.proxic.auth
                        .DeviceLinks(db.dataSource())
                assertNull(devices.authenticate(token), "the link is dead")
            }
            val recorded =
                sql("SELECT action || ' ' || target || ' ' || coalesce(detail, '') FROM admin_action") { rows ->
                    buildList { while (rows.next()) add(rows.getString(1)) }
                }
            assertEquals(listOf("COMPUTER_REMOVED ${emailOf("Pat")} computer=PAT-PC"), recorded)
        }

    @Test
    fun `sign-in activity shows every attempt with its address, and never a password`() =
        testApplication {
            application { module(config()) }
            signIn("Pat", "a wrong password", from = "203.0.113.7")
            signIn("nobody-here", "whatever it is", from = "203.0.113.8")
            signIn("Pat", from = "198.51.100.2")
            val admin = session("RudeLeft")

            val body = call(admin, "GET", "/api/admin/sign-ins").bodyAsText()
            val pat = emailOf("Pat")
            val failed = "\"kind\":\"FAILED\",\"email\":\"$pat\",\"known\":true,\"address\":\"203.0.113.7\""
            assertTrue(body.contains(failed), body)
            val nobody = emailOf("nobody-here")
            assertTrue(body.contains("\"email\":\"$nobody\",\"known\":false,\"address\":\"203.0.113.8\""), body)
            val signedIn = "\"kind\":\"SIGNED_IN\",\"email\":\"$pat\",\"known\":true,\"address\":\"198.51.100.2\""
            assertTrue(body.contains(signedIn), body)
            // Spec 0139 (review #19): the account's own name when the name matched one; none otherwise.
            assertTrue(body.contains("\"address\":\"198.51.100.2\",\"displayName\":\"Pat\""), body)
            assertFalse(body.contains("\"address\":\"203.0.113.8\",\"displayName\":\""), body)
            assertFalse(body.contains("wrong password") || body.contains("whatever it is"))
        }

    /**
     * P11-E2 — the admin list and the Hall's lookup carry an active account's
     * avatar, so their faces don't wait for the lobby connection; never a
     * disabled one's, which the lobby's Players list (and so the page) has
     * always shown as the default face.
     */
    @Test
    fun `an active account's avatar comes with the accounts list and the Hall's lookup, a disabled one's never`() =
        testApplication {
            application { module(config()) }
            database().use { db ->
                db.dataSource().connection.use { c ->
                    c.createStatement().use {
                        it.executeUpdate("UPDATE app_user SET avatar = 'avatar-07' WHERE display_name = 'Pat'")
                        it.executeUpdate("UPDATE app_user SET avatar = 'avatar-01' WHERE display_name = 'RudeLeft'")
                    }
                }
                Accounts(db.dataSource()).createUser("Gone", password, Role.PLAYER)
                db.dataSource().connection.use { c ->
                    c.createStatement().use {
                        it.executeUpdate(
                            "UPDATE app_user SET avatar = 'avatar-05', status = 'DISABLED' WHERE display_name = 'Gone'",
                        )
                    }
                }
            }
            val admin = session("RudeLeft")
            val body = call(admin, "GET", "/api/admin/accounts").bodyAsText()
            val accounts =
                kotlinx.serialization.json.Json
                    .parseToJsonElement(body)
                    .let { it as kotlinx.serialization.json.JsonObject }["accounts"]
                    .let { it as kotlinx.serialization.json.JsonArray }
                    .associate {
                        val o = it as kotlinx.serialization.json.JsonObject
                        o["displayName"].toString().trim('"') to o["avatar"].toString().trim('"')
                    }
            assertEquals("avatar-07", accounts["Pat"], body)
            assertEquals("avatar-01", accounts["RudeLeft"], body)
            assertEquals("null", accounts["Gone"], body)

            val ids = listOf(userId("Pat"), userId("Gone"), userId("RudeLeft"), UUID.randomUUID())
            val looked =
                database().use {
                    net.barnflix.proxic.lobby
                        .AccountNames(it.dataSource())
                        .avatarsOf(ids)
                }
            assertEquals(mapOf(userId("Pat") to "avatar-07", userId("RudeLeft") to "avatar-01"), looked)

            // And "who am I" names your own.
            val me = call(admin, "GET", "/api/auth/me").bodyAsText()
            assertTrue(me.contains("\"avatar\":\"avatar-01\""), me)
            assertTrue(signIn("Pat").bodyAsText().contains("\"avatar\":\"avatar-07\""))
        }

    @Test
    fun `sign out everywhere ends that account's sessions`() =
        testApplication {
            application { module(config()) }
            val pat = session("Pat")
            val admin = session("RudeLeft")
            val done = call(admin, "POST", "/api/admin/accounts/${userId("Pat")}/sign-out")
            assertEquals(HttpStatusCode.OK, done.status)
            // Spec 0115 (W3-018): a sentence, never the audit text "sessions=1".
            assertTrue(done.bodyAsText().contains("\"detail\":\"Signed Pat out of one device.\""), done.bodyAsText())
            assertFalse(done.bodyAsText().contains("sessions="), done.bodyAsText())
            assertEquals(HttpStatusCode.Unauthorized, call(pat, "GET", "/api/rooms/current").status)
        }

    @Test
    fun `the purge and the Belt reset do nothing without the typed word, and are recorded when done (spec 0048)`() =
        testApplication {
            application { module(config()) }
            val admin = session("RudeLeft")
            // F-0048-D: preview first, then only with PURGE.
            val before = """{"scope":"before","before":"2026-10-01"}"""
            val preview = call(admin, "POST", "/api/admin/purge/preview", before)
            assertEquals(HttpStatusCode.OK, preview.status, preview.bodyAsText())
            assertTrue(preview.bodyAsText().contains("\"games\":0"), preview.bodyAsText())
            val unconfirmed = call(admin, "POST", "/api/admin/purge", before)
            assertEquals(HttpStatusCode.BadRequest, unconfirmed.status)
            assertTrue(unconfirmed.bodyAsText().contains("TYPE_TO_CONFIRM"))
            assertEquals(
                HttpStatusCode.BadRequest,
                call(admin, "POST", "/api/admin/purge/preview", """{"scope":"player","userId":"nobody"}""").status,
                "a scope it cannot read",
            )
            val confirmed = """{"scope":"before","before":"2026-10-01","confirm":"PURGE"}"""
            val done = call(admin, "POST", "/api/admin/purge", confirmed)
            assertEquals(HttpStatusCode.OK, done.status, done.bodyAsText())

            // Reset the Belt: RESET typed, a dated row, recorded.
            val bare = call(admin, "POST", "/api/admin/belt/reset", """{"scope":"belt"}""")
            assertEquals(HttpStatusCode.BadRequest, bare.status)
            val reset = call(admin, "POST", "/api/admin/belt/reset", """{"scope":"belt","confirm":"RESET"}""")
            assertEquals(HttpStatusCode.OK, reset.status, reset.bodyAsText())
            assertEquals(
                1,
                sql("SELECT count(*) FROM belt_reset") {
                    it.next()
                    it.getInt(1)
                },
            )
            assertEquals(
                listOf("BELT_RESET", "PURGE"),
                sql("SELECT action FROM admin_action WHERE action IN ('PURGE', 'BELT_RESET') ORDER BY action") {
                    buildList { while (it.next()) add(it.getString(1)) }
                },
            )
        }

    @Test
    fun `an administrator force closes a room they are not in, and it is recorded`() =
        testApplication {
            application { module(config()) }
            val roomId =
                database().use { db ->
                    val source = db.dataSource()
                    val rooms =
                        RoomService(
                            source,
                            net.barnflix.proxic.deck
                                .DeckAuthorization(source),
                        )
                    val created = rooms.create(userId("Pat"), "Pat's table")
                    assertTrue(created is net.barnflix.proxic.room.RoomResult.Ok)
                    created.room.roomId
                }
            val admin = session("RudeLeft")
            assertTrue(call(admin, "GET", "/api/admin/rooms").bodyAsText().contains("Pat's table"))

            val closed = call(admin, "POST", "/api/admin/rooms/$roomId/close")
            assertEquals(HttpStatusCode.OK, closed.status, closed.bodyAsText())
            val status =
                sql("SELECT status FROM room WHERE room_id = '$roomId'") {
                    it.next()
                    it.getString(1)
                }
            assertEquals("CLOSED", status)
            assertNotNull(
                sql("SELECT target FROM admin_action WHERE action = 'FORCE_CLOSE_ROOM'") {
                    if (it.next()) it.getString(1) else null
                },
            )
            // Closing it again is "no such room", not a second record.
            assertEquals(HttpStatusCode.NotFound, call(admin, "POST", "/api/admin/rooms/$roomId/close").status)
        }

    @Test
    fun `the server state names the version, the database and the worker`() =
        testApplication {
            application { module(config()) }
            val body = call(session("RudeLeft"), "GET", "/api/admin/server").bodyAsText()
            assertTrue(body.contains("\"database\":\"PostgreSQL 18"), body)
            assertTrue(body.contains("\"forgeWorker\":\"unconfigured\""), body)
            assertTrue(body.contains("\"gamesRunning\":0"), body)
        }

    /** Spec 0268 — the card list's state, before the first list: nothing yet, no check yet; Check now. */
    @Test
    fun `the card list's state says there is no list yet`() =
        testApplication {
            application { module(config()) }
            val got = call(session("RudeLeft"), "GET", "/api/admin/card-list")
            assertEquals(HttpStatusCode.OK, got.status)
            val body = got.bodyAsText()
            assertTrue(body.contains("\"listDate\":null") && body.contains("\"lastCheck\":null"), body)
            assertTrue(body.contains("\"updating\":false"), body)
            // Check now, with the checks off (as in tests): it says so.
            val check = call(session("RudeLeft"), "POST", "/api/admin/card-list/check")
            assertEquals(HttpStatusCode.Conflict, check.status)
            assertTrue(check.bodyAsText().contains("switched off in its settings"), check.bodyAsText())
        }

    /**
     * PHASE_07 §7.56, P7-U — a game record holds both players' hidden
     * information, so only an administrator can download one (the player
     * case is in the every-route test above).
     */
    @Test
    fun `an administrator downloads a match's game record, and none kept is a 404`() =
        testApplication {
            application { module(config()) }
            val matchId = UUID.randomUUID()
            val record =
                net.barnflix.proxic.match.GameRecord.open(
                    config().gameRecords(),
                    matchId,
                    org.slf4j.LoggerFactory.getLogger("test"),
                )
            record.fromWorker("""{"type":"DECISION_REQUEST","decisionId":"1"}""")
            record.close()
            val admin = session("RudeLeft")

            val got = call(admin, "GET", "/api/admin/matches/$matchId/record")
            assertEquals(HttpStatusCode.OK, got.status)
            assertTrue(got.headers[HttpHeaders.ContentDisposition].orEmpty().contains("attachment"))
            val bytes = got.readRawBytes()
            val text =
                java.util.zip
                    .GZIPInputStream(bytes.inputStream())
                    .bufferedReader()
                    .readText()
            assertTrue(text.contains("\"from\":\"worker\""), text)
            assertTrue(text.contains("DECISION_REQUEST"), text)

            assertEquals(
                HttpStatusCode.NotFound,
                call(admin, "GET", "/api/admin/matches/${UUID.randomUUID()}/record").status,
            )
            val list = call(admin, "GET", "/api/admin/matches").bodyAsText()
            assertTrue(list.contains("\"keepDays\":30"), list)
        }

    /**
     * Spec 0039 (F-0039-B, D, E, F) — a player's report reaches the
     * administrators, its zip holds the report and its files, and only an
     * administrator reads any of it.
     */
    @Test
    fun `a player's report reaches the admins, and its zip holds it all`() =
        testApplication {
            application { module(config()) }
            val pat = session("Pat")
            val admin = session("RudeLeft")
            val png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="

            // Refused whole: nothing said about what happened.
            val empty = call(pat, "POST", "/api/reports", """{"kind":"PROBLEM","answers":{"happened":"  "}}""")
            assertEquals(HttpStatusCode.UnprocessableEntity, empty.status)
            assertTrue(empty.bodyAsText().contains("Say what happened"))
            // Not a picture: refused, and not saved.
            val notPng =
                call(
                    pat,
                    "POST",
                    "/api/reports",
                    """{"kind":"PROBLEM","answers":{"happened":"x"},"picture":"data:,aGVsbG8="}""",
                )
            assertEquals(HttpStatusCode.UnprocessableEntity, notPng.status)

            val sent =
                call(
                    pat,
                    "POST",
                    "/api/reports",
                    """
                    {"kind":"PROBLEM",
                     "answers":{"where":"Lobby and rooms","happened":"The rooms list did not update.",
                                "expected":"My room to show.","impact":"Small thing","cards":["Lightning Bolt"]},
                     "context":{"page":"Lobby","version":"1.20.0","browser":"Chrome","screen":"1920×1080"},
                     "matchId":"${UUID.randomUUID()}",
                     "picture":"data:image/png;base64,$png",
                     "browserLog":"{\"t\":1,\"kind\":\"click\",\"text\":\"Open a room\"}\n"}
                    """.trimIndent(),
                )
            assertEquals(HttpStatusCode.Created, sent.status, sent.bodyAsText())
            val number = Regex("\"number\":(\\d+)").find(sent.bodyAsText())!!.groupValues[1]
            // A game Pat did not play in is not attached: no record.
            val idea =
                call(pat, "POST", "/api/reports", """{"kind":"IDEA","answers":{"title":"A sound on my turn"}}""")
            assertEquals(HttpStatusCode.Created, idea.status)
            // F-0039-C (owner 2026-11-04): an idea keeps its words, picture,
            // page and version, whatever else the page sends with it.
            val fullIdea =
                call(
                    pat,
                    "POST",
                    "/api/reports",
                    """
                    {"kind":"IDEA","answers":{"title":"Card sleeves"},
                     "context":{"page":"Lobby","version":"1.41.0","browser":"Chrome","screen":"1920×1080",
                                "game":"with Sam","turn":"3"},
                     "matchId":"${UUID.randomUUID()}",
                     "browserLog":"{\"t\":1,\"kind\":\"click\"}\n"}
                    """.trimIndent(),
                )
            assertEquals(HttpStatusCode.Created, fullIdea.status, fullIdea.bodyAsText())
            val ideaNumber = Regex("\"number\":(\\d+)").find(fullIdea.bodyAsText())!!.groupValues[1]

            // A player cannot read them, even their own.
            assertEquals(HttpStatusCode.Forbidden, call(pat, "GET", "/api/admin/reports").status)

            val list = call(admin, "GET", "/api/admin/reports").bodyAsText()
            assertTrue(list.contains("The rooms list did not update."), list)
            assertTrue(list.contains("\"newCount\":3"), list)
            val ideaDetail = call(admin, "GET", "/api/admin/reports/$ideaNumber").bodyAsText()
            assertTrue(ideaDetail.contains("\"version\":\"1.41.0\""), ideaDetail)
            for (left in listOf("Chrome", "1920×1080", "with Sam", "browser-log", "server-log")) {
                assertFalse(ideaDetail.contains(left), "an idea kept $left: $ideaDetail")
            }
            assertTrue(list.contains("\"where\":\"Lobby\""), list)
            val detail = call(admin, "GET", "/api/admin/reports/$number").bodyAsText()
            assertTrue(detail.contains("screen.png") && detail.contains("browser-log.jsonl"), detail)
            assertTrue(detail.contains("\"matchId\":null"), detail)
            assertFalse(detail.contains("game-record"), detail)

            val seen = call(admin, "PUT", "/api/admin/reports/$number", """{"status":"SEEN","adminNote":"Looking"}""")
            assertEquals(HttpStatusCode.OK, seen.status)
            assertTrue(seen.bodyAsText().contains("\"status\":\"SEEN\""))
            val badStatus = call(admin, "PUT", "/api/admin/reports/$number", """{"status":"LATER"}""")
            assertEquals(HttpStatusCode.NotFound, badStatus.status)

            val picture = call(admin, "GET", "/api/admin/reports/$number/files/screen.png")
            assertEquals(HttpStatusCode.OK, picture.status)
            assertEquals(
                HttpStatusCode.NotFound,
                call(admin, "GET", "/api/admin/reports/$number/files/..%2F..%2Fsecret").status,
            )

            val zip = call(admin, "GET", "/api/admin/reports/$number/zip")
            assertEquals(HttpStatusCode.OK, zip.status)
            val entries = mutableMapOf<String, String>()
            java.util.zip.ZipInputStream(zip.readRawBytes().inputStream()).use { input ->
                generateSequence { input.nextEntry }.forEach { entries[it.name] = input.readBytes().decodeToString() }
            }
            val folder = "proxic-report-$number/"
            assertTrue(
                entries.keys.containsAll(
                    listOf("README.md", "report.json", "screen.png", "browser-log.jsonl").map { folder + it },
                ),
                entries.keys.toString(),
            )
            val readme = entries[folder + "README.md"]!!
            assertTrue(readme.contains("## What happened") && readme.contains("The rooms list did not update."), readme)
            assertTrue(readme.contains("**From**") || readme.contains("From **Pat**"), readme)
            assertTrue(readme.contains("Looking"), readme)

            assertEquals(HttpStatusCode.NoContent, call(admin, "DELETE", "/api/admin/reports/$number").status)
            assertEquals(HttpStatusCode.NotFound, call(admin, "GET", "/api/admin/reports/$number").status)
        }

    /**
     * Spec 0086, Amendment 2 (owner 2026-11-14) -- the screen comes as a JPEG
     * and the report route takes up to 5 MB: a 3 MB report is kept (its
     * picture as screen.jpg, served as a JPEG), one over the route's limit
     * is refused before it is read. (The limit is 32 MiB since 2026-12-06.)
     */
    @Test
    fun `a 3 MB report with a JPEG screen is kept, one over the route's limit is refused`() =
        testApplication {
            application { module(config()) }
            val pat = session("Pat")
            val admin = session("RudeLeft")

            fun jpeg(bytes: Int): String {
                val body = ByteArray(bytes).also { java.util.Random(7).nextBytes(it) }
                body[0] = 0xFF.toByte()
                body[1] = 0xD8.toByte()
                body[2] = 0xFF.toByte()
                return java.util.Base64
                    .getEncoder()
                    .encodeToString(body)
            }

            fun report(picture: String) =
                """{"kind":"PROBLEM","answers":{"happened":"Big board."},"picture":"data:image/jpeg;base64,$picture"}"""

            val three = report(jpeg(2_250_000))
            assertTrue(three.length in 2_900_000..3_200_000, "about 3 MB: ${three.length}")
            val sent = call(pat, "POST", "/api/reports", three)
            assertEquals(HttpStatusCode.Created, sent.status, sent.bodyAsText().take(300))
            val number = Regex("\"number\":(\\d+)").find(sent.bodyAsText())!!.groupValues[1]
            val detail = call(admin, "GET", "/api/admin/reports/$number").bodyAsText()
            assertTrue(detail.contains("screen.jpg") && !detail.contains("screen.png"), detail)
            val picture = call(admin, "GET", "/api/admin/reports/$number/files/screen.jpg")
            assertEquals(HttpStatusCode.OK, picture.status)
            assertEquals("image/jpeg", picture.headers[HttpHeaders.ContentType]?.substringBefore(";"))

            // A body over the route's limit is still refused before it is read.
            val tooBig = report(jpeg(4_000_000)).padEnd((Limits.REPORT_BODY_BYTES + 1).toInt(), ' ')
            val refused = call(pat, "POST", "/api/reports", tooBig)
            assertEquals(HttpStatusCode.PayloadTooLarge, refused.status)
            // Spec 0114 (W2-138): the page shows these words; the limit is in the log.
            assertTrue(refused.bodyAsText().contains("That was too much to send at once."), refused.bodyAsText())
        }
}

private val everyRoute =
    listOf(
        "GET" to "/api/admin/accounts",
        "POST" to "/api/admin/accounts",
        "PUT" to "/api/admin/accounts/{id}/status",
        "PUT" to "/api/admin/accounts/{id}/role",
        "POST" to "/api/admin/accounts/{id}/password-reset",
        "PUT" to "/api/admin/accounts/{id}/email",
        // Spec 0041 Amendment 3 — renaming a player.
        "PUT" to "/api/admin/accounts/{id}/display-name",
        "POST" to "/api/admin/accounts/{id}/sign-out",
        "GET" to "/api/admin/rooms",
        "POST" to "/api/admin/rooms/{room}/close",
        "GET" to "/api/admin/computers",
        "POST" to "/api/admin/computers/{room}/remove",
        "GET" to "/api/admin/server",
        "GET" to "/api/admin/card-list",
        "POST" to "/api/admin/card-list/check",
        // Spec 0270 -- the picture copy's panel, Stop and Resume.
        "GET" to "/api/admin/pictures",
        "GET" to "/api/admin/deck-pictures",
        "POST" to "/api/admin/deck-pictures/check",
        "POST" to "/api/admin/deck-pictures/start",
        "POST" to "/api/admin/deck-pictures/stop",
        "POST" to "/api/admin/deck-pictures/put-back",
        "POST" to "/api/admin/deck-pictures/delete-old",
        "POST" to "/api/admin/pictures/stop",
        "POST" to "/api/admin/pictures/resume",
        // P11-E7 — the tiles' and tabs' numbers.
        "GET" to "/api/admin/overview?since=2026-01-01T00:00:00Z",
        "GET" to "/api/admin/sign-ins",
        "GET" to "/api/admin/matches",
        "GET" to "/api/admin/matches/{room}/record",
        // Spec 0039 — the Reports tab.
        "GET" to "/api/admin/reports",
        "GET" to "/api/admin/reports/1",
        "PUT" to "/api/admin/reports/1",
        "DELETE" to "/api/admin/reports/1",
        "GET" to "/api/admin/reports/1/files/screen.png",
        "GET" to "/api/admin/reports/1/zip",
        // Spec 0148 — "Email new reports".
        "PUT" to "/api/admin/report-emails",
        // Spec 0048 — the Belt and records tab.
        "GET" to "/api/admin/belt",
        "POST" to "/api/admin/belt/reset",
        "POST" to "/api/admin/purge/preview",
        "POST" to "/api/admin/purge",
        // Spec 0056 — "Update waiting".
        "GET" to "/api/admin/update-waiting",
        "POST" to "/api/admin/update-waiting",
        // Spec 0014 — invitations (added 2026-12-07).
        "GET" to "/api/admin/invites",
        "POST" to "/api/admin/invites",
        "POST" to "/api/admin/invites/{room}/resend",
        "POST" to "/api/admin/invites/{room}/cancel",
        // Spec 0014 — the Email box (added 2026-12-07).
        "GET" to "/api/admin/email",
        "PUT" to "/api/admin/email",
        "DELETE" to "/api/admin/email",
        "POST" to "/api/admin/email/test",
        // Spec 0155 Amendment 1 — the Discord box (added 2026-12-07).
        "GET" to "/api/admin/discord",
        "PUT" to "/api/admin/discord",
        "DELETE" to "/api/admin/discord",
    )
