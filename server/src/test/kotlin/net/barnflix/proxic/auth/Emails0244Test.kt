package net.barnflix.proxic.auth

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import net.barnflix.proxic.report.ReportDetail
import net.barnflix.proxic.report.ReportEmails
import net.barnflix.proxic.report.ReportFile
import java.io.File
import java.time.Instant
import kotlin.math.pow
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * Spec 0244 (Phase 12 Decision 107 S2) -- all nine emails in the one look: the logo and the frame,
 * dark words on the gold button, a bottom line that can be read, and the same small words. Each is
 * also written to `build/emails/` so it can be looked at; nothing is sent.
 */
class Emails0244Test {
    private val origin = "https://arena.example"
    private val at = Instant.parse("2026-12-18T20:19:00Z")
    private val link = "$origin/reset#made-up"

    private fun report() =
        ReportDetail(
            number = 12,
            kind = "PROBLEM",
            status = "NEW",
            summary = "The card I chose went to the wrong pile and then the window stayed open",
            displayName = "Pat",
            createdAt = "2026-12-18T20:41:00Z",
            answers =
                JsonObject(
                    mapOf(
                        "where" to JsonPrimitive("In a game"),
                        "cards" to JsonArray(listOf("Opt", "Shock", "Duress").map(::JsonPrimitive)),
                    ),
                ),
            context = JsonObject(mapOf("page" to JsonPrimitive("In a game"), "version" to JsonPrimitive("1.110.0"))),
            matchId = null,
            adminNote = "",
            files = listOf(ReportFile("browser-log.jsonl", 10)),
        )

    private val emails: Map<String, AccountEmail> =
        linkedMapOf(
            "1-reset" to AccountEmails.passwordReset(link, at, origin),
            "2-password-changed" to AccountEmails.passwordChanged(at, origin),
            "3-email-changed" to AccountEmails.emailChanged("new.address@example.com", at, origin),
            "4-confirm" to AccountEmails.confirmEmail("new.address@example.com", link, origin),
            "5-invitation" to
                AccountEmail(
                    InviteEmail.SUBJECT,
                    InviteEmail.text(link, at, origin),
                    InviteEmail.html(link, at, origin),
                ),
            "6-report" to ReportEmails.of(report(), null, null, origin),
            "7-more-reports" to ReportEmails.more(3, origin),
            "8-safe-to-update" to AccountEmails.updateReady("1.111.0", origin),
            "9-test" to AccountEmails.test(origin),
        )

    @Test
    fun `every email has the logo, the frame and the server's address`() {
        val folder = File("build/emails").apply { mkdirs() }
        File(folder, "logo.png").writeBytes(EmailFrame.logo.bytes)
        for ((name, email) in emails) {
            File(folder, "$name.html").writeText(email.html)
            assertTrue(email.html.startsWith("<!DOCTYPE html>"), name)
            assertTrue(email.html.contains("cid:${EmailFrame.LOGO_ID}"), "$name has no logo")
            assertTrue(email.images.any { it.contentId == EmailFrame.LOGO_ID }, "$name does not carry the logo")
            assertTrue(email.html.contains("Proxic Arena &middot; arena.example"), "$name has no bottom line")
            assertTrue(email.html.contains("<h1 "), "$name has no heading")
            // The last row of the card has the frame's round corners.
            assertTrue(email.html.contains("border-radius:0 0 6px 6px"), "$name ends square")
        }
    }

    @Test
    fun `no email says runs out, my account, Arena alone or an arrow`() {
        for ((name, email) in emails) {
            for (old in listOf("runs out", "my account", "→", "&rarr;", "(Arena ", "match")) {
                assertFalse(email.html.contains(old), "$name still has \"$old\"")
                assertFalse(email.text.contains(old), "$name's text still has \"$old\"")
                assertFalse(email.subject.contains(old), "$name's subject still has \"$old\"")
            }
        }
        assertTrue(emails.getValue("5-invitation").html.contains(">Create your account</a>"))
        assertTrue(emails.getValue("6-report").html.contains("Opt, Shock and Duress"))
        val more = emails.getValue("7-more-reports").html
        assertEquals(1, Regex("3 more reports came in this hour").findAll(more.substringAfter("<h1")).count())
        assertTrue(more.contains(">Open Reports</a>"))
        assertTrue(
            emails.getValue("8-safe-to-update").html.contains(">Update 1.111.0 is ready, safe to update now</h1>"),
        )
        assertTrue(emails.getValue("9-test").html.contains(">Test email</h1>"))
    }

    @Test
    fun `the words on the gold button and the bottom line can be read`() {
        assertTrue(contrast(EmailFrame.INK, EmailFrame.GOLD) >= 4.5)
        for ((name, email) in emails) {
            val foot = Regex("font-size:12px;color:(#[0-9a-f]{6})\">Proxic Arena &middot;").find(email.html)
            assertTrue(contrast(foot!!.groupValues[1], "#eceef1") >= 4.5, "$name's bottom line")
            for (button in Regex(
                "background:(#[0-9a-f]{6});border-radius:4px\"><a [^>]*[;\"]color:(#[0-9a-f]{6})",
            ).findAll(email.html)) {
                assertTrue(contrast(button.groupValues[2], button.groupValues[1]) >= 4.5, "$name's button")
            }
            assertFalse(email.html.contains("color:#ffffff"), "$name has white words")
        }
    }

    private fun contrast(
        a: String,
        b: String,
    ): Double {
        fun light(hex: String): Double {
            val parts =
                listOf(1, 3, 5).map { i ->
                    val v = hex.substring(i, i + 2).toInt(16) / 255.0
                    if (v <= 0.03928) v / 12.92 else ((v + 0.055) / 1.055).pow(2.4)
                }
            return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2]
        }
        val (high, low) = listOf(light(a), light(b)).sortedDescending()
        return (high + 0.05) / (low + 0.05)
    }
}
