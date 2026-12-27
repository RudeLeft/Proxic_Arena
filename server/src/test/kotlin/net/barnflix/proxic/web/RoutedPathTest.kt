package net.barnflix.proxic.web

import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

/** Spec 0241 item 1 -- how an address is read, and that nobody reads it another way. */
class RoutedPathTest {
    @Test
    fun `an address is read as the routes read it, decoded once`() {
        val read =
            mapOf(
                "/" to "/",
                "" to "/",
                "/api/version" to "/api/version",
                "/%61pi/version" to "/api/version",
                "/%61%70%69/%76ersion" to "/api/version",
                "//api///version" to "/api/version",
                "/./api/%2e/version" to "/api/version",
                "/%2561pi/version" to "/%61pi/version",
                "/API/Version" to "/API/Version",
                "/api/version/" to "/api/version/",
                "/api/version//" to "/api/version/",
                "/api%2Fversion" to "/api%2Fversion",
                "/api%5cversion" to "/api%5Cversion",
                "/x/%2E%2e/api" to "/x/../api",
                "/room/a%20b+c" to "/room/a b+c",
                "/caf%C3%A9" to "/caf\u00e9",
            )
        for ((sent, expected) in read) assertEquals(expected, routedPath(sent), sent)
        for (unreadable in listOf("/%zz", "/api/%", "/api/%4")) assertNull(routedPath(unreadable), unreadable)
    }

    @Test
    fun `nothing decides by the address as it was sent`() {
        // The body limit reads it as sent on purpose: an address written
        // another way gets the smaller limit, never the larger one.
        val mayRead = setOf("RoutedPath.kt", "BodySizeLimit.kt", "DeckUpload.kt")
        val others =
            File("src/main/kotlin")
                .walkTopDown()
                .filter { it.extension == "kt" && it.name !in mayRead }
                .filter { file -> file.readLines().any { "request.path()" in it.substringBefore("//") } }
                .map { it.name }
                .toList()
        assertEquals(emptyList(), others, "these read the address as sent: use routedPath()")
    }
}
