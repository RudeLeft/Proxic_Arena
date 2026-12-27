package net.barnflix.proxic.report

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import net.barnflix.proxic.auth.mail.Delivery
import net.barnflix.proxic.auth.mail.InlineImage
import net.barnflix.proxic.auth.mail.Mailer
import java.io.File
import java.nio.file.Files
import java.time.Duration
import java.time.Instant
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Spec 0148 — the report emails, without a database: who gets one, what it
 * says (every answer with the form's question, the screenshot inside the
 * email, the link to the report in Admin), player words escaped, nothing
 * without an email account or with the switch off, a failing mailer never
 * reaching the caller, and the flood limit (10 an hour, then one summary).
 */
class ReportMailTest {
    private class Sent(
        val to: String,
        val subject: String,
        val text: String,
        val html: String,
        val images: List<InlineImage>,
    )

    /** Tasks for now run at once; later ones wait for [runDue]. */
    private class FakeLater(
        private val clock: () -> Instant,
    ) : Later {
        val waiting = mutableListOf<Pair<Instant, () -> Unit>>()

        override fun after(
            delay: Duration,
            task: () -> Unit,
        ) {
            if (delay.isZero) task() else waiting += clock().plus(delay) to task
        }

        fun runDue() {
            val due = waiting.filter { it.first <= clock() }
            waiting.removeAll(due)
            due.forEach { it.second() }
        }
    }

    private val jpeg = byteArrayOf(0xFF.toByte(), 0xD8.toByte(), 0xFF.toByte(), 0xE0.toByte(), 1, 2, 3)
    private val folder: File = Files.createTempDirectory("report-mail").toFile()

    private fun picture(bytes: ByteArray = jpeg): File = File(folder, Reports.PICTURE_JPEG).apply { writeBytes(bytes) }

    private fun problem(
        number: Int = 6,
        summary: String = "Cards overlap in my hand when I hold nine",
        files: List<String> = listOf(Reports.BROWSER_LOG, Reports.GAME_RECORD, Reports.PICTURE_JPEG),
    ) = ReportDetail(
        number = number,
        kind = "PROBLEM",
        status = "NEW",
        summary = summary,
        displayName = "Pat",
        createdAt = "2026-12-04T21:41:00Z",
        answers =
            JsonObject(
                mapOf(
                    "where" to JsonPrimitive("In a Game"),
                    "part" to JsonPrimitive("My hand"),
                    "cards" to JsonArray(listOf(JsonPrimitive("Lightning Bolt"), JsonPrimitive("Shock"))),
                    "happened" to JsonPrimitive(summary),
                    "expected" to JsonPrimitive("To see all nine.\nSide by side."),
                    "impact" to JsonPrimitive("A small thing"),
                ),
            ),
        context =
            JsonObject(
                mapOf(
                    "page" to JsonPrimitive("In a Game"),
                    "game" to JsonPrimitive("with Sam"),
                    "turn" to JsonPrimitive("7"),
                    "whose" to JsonPrimitive("Your turn"),
                    "step" to JsonPrimitive("Main 1"),
                    "version" to JsonPrimitive("1.83.0"),
                    "browser" to JsonPrimitive("Chrome 130 on Windows"),
                ),
            ),
        matchId = null,
        adminNote = "",
        files = files.map { ReportFile(it, 10) },
    )

    private fun idea(number: Int = 7) =
        ReportDetail(
            number = number,
            kind = "IDEA",
            status = "NEW",
            summary = "Show how many cards are left",
            displayName = "Ash",
            createdAt = "2026-12-04T21:50:00Z",
            answers =
                JsonObject(
                    mapOf(
                        "about" to JsonPrimitive("The game screen"),
                        "title" to JsonPrimitive("Show how many cards are left"),
                        "want" to JsonPrimitive("A number on my library."),
                    ),
                ),
            context = JsonObject(mapOf("page" to JsonPrimitive("Deck Depot"), "version" to JsonPrimitive("1.83.0"))),
            matchId = null,
            adminNote = "",
            files = emptyList(),
        )

    private class Desk(
        reports: Map<Int, ReportForEmail>,
        var on: Boolean = true,
        var ready: Boolean = true,
        var admins: List<String> = listOf("owner@example.com", "second@example.com"),
        var mailer: (Sent) -> Delivery = { Delivery.Sent },
    ) {
        var now: Instant = Instant.parse("2026-12-04T21:00:00Z")
        val sent = mutableListOf<Sent>()
        val later = FakeLater { now }
        val mail =
            ReportMail(
                load = { reports[it] },
                switchOn = { on },
                mailReady = { ready },
                addresses = { admins },
                mailer =
                    Mailer { to, subject, text, html, images ->
                        val one = Sent(to, subject, text, html, images)
                        mailer(one).also { if (it == Delivery.Sent) sent += one }
                    },
                origin = "https://arena.example.net/",
                clock = { now },
                later = later,
            )
    }

    @Test
    fun `a problem goes in full to every administrator with an address, and nobody else`() {
        val desk = Desk(mapOf(6 to ReportForEmail(problem(), picture())))
        desk.mail.reported(6)

        assertEquals(listOf("owner@example.com", "second@example.com"), desk.sent.map { it.to })
        val email = desk.sent.first()
        assertEquals("New problem report: Cards overlap in my hand when I hold nine", email.subject)
        val html = email.html
        // Who, what, when, from where, version and browser.
        assertTrue(html.contains("<strong>Pat</strong> reported a <strong>problem</strong>"), html)
        assertTrue(html.contains("Fri, Dec 4 at 9:41 PM UTC, from a game (Proxic Arena 1.83.0, Chrome 130 on Windows)"))
        assertTrue(
            html.contains("with Sam, turn 7, Pat&#39;s turn, Main 1") ||
                html.contains("with Sam, turn 7, Pat's turn, Main 1"),
        )
        // Every answer, under the form's own question; the player's line breaks kept.
        for (label in listOf(
            "Where were you?",
            "What part of the game?",
            "Which cards?",
            "What did you expect?",
            "How much did it get in the way?",
        )) {
            assertTrue(html.contains(label), "missing $label")
            assertTrue(email.text.contains(label), "text part missing $label")
        }
        // What happened is the heading, not said twice.
        assertFalse(html.contains("What happened?"), html)
        assertTrue(html.contains(">Cards overlap in my hand when I hold nine</h1>"), html)
        assertTrue(html.contains("Lightning Bolt and Shock"))
        assertTrue(html.contains("To see all nine.<br>Side by side."))
        // The screenshot inside the email, as the stored file.
        assertTrue(html.contains("src=\"cid:${ReportEmail.PICTURE_ID}\""))
        val shot = assertNotNull(email.images.find { it.contentId == ReportEmail.PICTURE_ID })
        assertContentEquals(jpeg, shot.bytes)
        assertEquals("image/jpeg", shot.mimeType)
        // The button to the report in Admin, on the Arena's own address.
        assertTrue(html.contains("href=\"https://arena.example.net/admin?tab=reports&amp;report=6\""), html)
        assertTrue(html.contains("Open report #6 in Admin"))
        assertTrue(email.text.contains("https://arena.example.net/admin?tab=reports&report=6"))
        // The zip stays in Admin.
        assertTrue(
            html.contains("The page log and the game record are in the report&#39;s zip") ||
                html.contains("The page log and the game record are in the report's zip"),
        )
    }

    @Test
    fun `an idea is emailed with its own questions, and no picture when it has none`() {
        val desk = Desk(mapOf(7 to ReportForEmail(idea(), null)))
        desk.mail.reported(7)

        assertEquals(2, desk.sent.size)
        val email = desk.sent.first()
        assertEquals("New idea: Show how many cards are left", email.subject)
        for (label in listOf("What is it about?", "What would you like?")) {
            assertTrue(email.html.contains(label), "missing $label")
        }
        assertTrue(email.html.contains("reported an <strong>idea</strong>"))
        assertTrue(email.html.contains(", from Deck Depot (Proxic Arena 1.83.0)."), email.html)
        assertFalse(email.html.contains("cid:${ReportEmail.PICTURE_ID}"))
        assertNull(email.images.find { it.contentId == ReportEmail.PICTURE_ID })
        assertTrue(email.html.contains("href=\"https://arena.example.net/admin?tab=reports&amp;report=7\""))
    }

    @Test
    fun `what happened is said in full when the heading had to cut it short`() {
        val long = "word ".repeat(60).trim()
        val cut = problem(10, summary = long.take(200))
        val report = cut.copy(answers = JsonObject(cut.answers + ("happened" to JsonPrimitive(long))))
        val desk = Desk(mapOf(10 to ReportForEmail(report, null)))
        desk.mail.reported(10)
        val html = desk.sent.first().html
        assertTrue(html.contains("What happened?"), html)
        assertTrue(html.contains(long), html)
    }

    @Test
    fun `player words are text in the email, never markup`() {
        val words = "<img src=x onerror=alert(1)> & \"quotes\""
        val desk = Desk(mapOf(8 to ReportForEmail(problem(8, summary = words), null)))
        desk.mail.reported(8)

        val html = desk.sent.first().html
        assertFalse(html.contains("<img src=x"), html)
        assertTrue(html.contains("&lt;img src=x onerror=alert(1)&gt; &amp; &quot;quotes&quot;"), html)
        // A line break in the player's words never reaches the subject.
        val broken = Desk(mapOf(9 to ReportForEmail(problem(9, summary = "one\r\nBcc: x@example.com"), null)))
        broken.mail.reported(9)
        assertEquals("New problem report: one Bcc: x@example.com", broken.sent.first().subject)
    }

    @Test
    fun `a missing or oversized screenshot is left out, and the email still goes`() {
        val gone = Desk(mapOf(6 to ReportForEmail(problem(), File(folder, "missing.jpg"))))
        gone.mail.reported(6)
        assertEquals(2, gone.sent.size)
        assertNull(
            gone.sent
                .first()
                .images
                .find { it.contentId == ReportEmail.PICTURE_ID },
        )

        val big = picture(ByteArray((ReportMail.MAX_PICTURE + 1).toInt()))
        val huge = Desk(mapOf(6 to ReportForEmail(problem(), big)))
        huge.mail.reported(6)
        assertEquals(2, huge.sent.size)
        assertNull(
            huge.sent
                .first()
                .images
                .find { it.contentId == ReportEmail.PICTURE_ID },
        )
    }

    @Test
    fun `no email account, or nobody with an address, sends nothing and fails nothing`() {
        val desk = Desk(mapOf(6 to ReportForEmail(problem(), null)), ready = false)
        desk.mail.reported(6)
        assertTrue(desk.sent.isEmpty())

        desk.ready = true
        desk.admins = emptyList()
        desk.mail.reported(6)
        assertTrue(desk.sent.isEmpty())
    }

    @Test
    fun `a failing mailer never reaches the caller, and the other administrators still get theirs`() {
        val desk =
            Desk(
                mapOf(6 to ReportForEmail(problem(), null)),
                mailer = {
                    if (it.to.startsWith(
                            "owner",
                        )
                    ) {
                        error("smtp is down")
                    } else {
                        Delivery.Sent
                    }
                },
            )
        desk.mail.reported(6) // does not throw
        assertEquals(listOf("second@example.com"), desk.sent.map { it.to })

        desk.mailer = { Delivery.Failed("refused") }
        desk.mail.reported(6)
        assertEquals(1, desk.sent.size)
    }

    @Test
    fun `with the switch off nothing is sent, and nothing counts toward the hour`() {
        val reports = (1..12).associateWith { ReportForEmail(problem(it), null) }
        val desk = Desk(reports, on = false, admins = listOf("owner@example.com"))
        for (n in 1..5) desk.mail.reported(n)
        assertTrue(desk.sent.isEmpty())

        desk.on = true
        for (n in 6..12) desk.mail.reported(n)
        assertEquals(7, desk.sent.size, "the five sent while off did not use up the hour")
    }

    @Test
    fun `eleven reports in an hour are ten emails, then one saying 1 more came in when the hour is up`() {
        val reports = (1..14).associateWith { ReportForEmail(problem(it), null) }
        val desk = Desk(reports, admins = listOf("owner@example.com"))
        for (n in 1..11) {
            desk.mail.reported(n)
            desk.now = desk.now.plusSeconds(60)
        }
        assertEquals(10, desk.sent.size)
        assertEquals(
            (1..10).map {
                "New problem report: Cards overlap in my hand when I hold nine"
            },
            desk.sent.map { it.subject },
        )
        assertTrue(desk.sent.none { it.html.contains("report=11\"") })

        // Not before the hour is up.
        desk.later.runDue()
        assertEquals(10, desk.sent.size)

        desk.now = Instant.parse("2026-12-04T22:00:01Z")
        desk.later.runDue()
        assertEquals(11, desk.sent.size)
        val summary = desk.sent.last()
        assertEquals("Proxic Arena: 1 more report came in", summary.subject)
        assertTrue(summary.html.contains(">1 more report came in this hour</h1>"), summary.html)
        assertTrue(summary.html.contains("href=\"https://arena.example.net/admin?tab=reports\""))

        // A new hour: reports are emailed one by one again.
        desk.mail.reported(12)
        assertEquals(12, desk.sent.size)
        assertTrue(
            desk.sent
                .last()
                .html
                .contains("report=12\""),
        )
    }

    @Test
    fun `a full hour with no extra reports ends without a summary, and the summary counts every one held`() {
        val reports = (1..30).associateWith { ReportForEmail(problem(it), null) }
        val quiet = Desk(reports, admins = listOf("owner@example.com"))
        for (n in 1..10) quiet.mail.reported(n)
        quiet.now = quiet.now.plus(ReportMail.HOUR).plusSeconds(2)
        quiet.later.runDue()
        assertEquals(10, quiet.sent.size)

        val busy = Desk(reports, admins = listOf("owner@example.com"))
        for (n in 1..14) busy.mail.reported(n)
        busy.now = busy.now.plus(ReportMail.HOUR).plusSeconds(2)
        busy.later.runDue()
        assertEquals(11, busy.sent.size)
        assertEquals("Proxic Arena: 4 more reports came in", busy.sent.last().subject)
        assertTrue(
            busy.sent
                .last()
                .text
                .startsWith("4 more reports came in this hour\n\nOnly 10 reports are emailed"),
        )
    }
}
