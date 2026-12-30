package net.barnflix.proxic.base

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class ChildProgramTest {
    @Test
    fun `a program the server starts is given no secret, and still what it needs`() {
        val program = childProgram(listOf("tool", "-x"))
        assertEquals(listOf("tool", "-x"), program.command())
        // Set by server/build.gradle.kts, so there is always one to leave out.
        assertEquals("x", System.getenv("PROXIC_TEST_SECRET"))
        assertTrue(program.environment().keys.any { it.equals("PATH", ignoreCase = true) })
        assertTrue(program.environment().keys.none { secret(it) }, program.environment().keys.toString())
    }

    @Test
    fun `no part of the server starts a program any other way`() {
        val others =
            java.io
                .File("src/main/kotlin")
                .walkTopDown()
                .filter { it.extension == "kt" && it.name != "ChildProgram.kt" }
                .filter { file -> file.readLines().any { "ProcessBuilder(" in it.substringBefore("//") } }
                .map { it.name }
                .toList()
        assertEquals(emptyList(), others, "use childProgram()")
    }

    private fun secret(name: String) =
        Regex("PASSWORD|SECRET|TOKEN|POSTGRES|DATABASE|SMTP").containsMatchIn(name.uppercase())
}
