package net.barnflix.proxic.auth.mail

import java.time.Instant
import kotlin.test.Test
import kotlin.test.assertEquals

/**
 * Spec 0232 (Phase 12 Decision 101 S3c, S3d) -- the emails write the game's one date and time
 * style, as the pages do (`frontend/src/base/dates.ts`): month first, the weekday for a deadline, the
 * 12-hour clock with no leading zero, in UTC.
 */
class AccountEmails0232Test {
    @Test
    fun `an email's date is month first with the 12-hour clock`() {
        assertEquals("Thu, Dec 17 at 8:19 PM UTC", EmailFrame.until(Instant.parse("2026-12-17T20:19:00Z")))
        assertEquals("Fri, Dec 18 at 7:05 AM UTC", EmailFrame.until(Instant.parse("2026-12-18T07:05:00Z")))
        assertEquals("Sat, Dec 19 at 12:00 PM UTC", EmailFrame.until(Instant.parse("2026-12-19T12:00:00Z")))
    }
}
