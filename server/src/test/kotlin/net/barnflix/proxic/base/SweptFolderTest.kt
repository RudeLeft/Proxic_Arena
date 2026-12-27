package net.barnflix.proxic.base

import java.io.File
import java.nio.file.Files
import java.time.Instant
import java.util.concurrent.TimeUnit
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/** A folder at [link] that leads to [target]: a symbolic link, or a junction on Windows (which needs no rights). */
internal fun linkFolder(
    link: File,
    target: File,
) {
    if (File.separatorChar == '/') {
        Files.createSymbolicLink(link.toPath(), target.toPath())
    } else {
        val made = ProcessBuilder("cmd", "/c", "mklink", "/J", link.path, target.path).redirectErrorStream(true).start()
        val said = made.inputStream.bufferedReader().readText()
        assertTrue(made.waitFor(10, TimeUnit.SECONDS) && made.exitValue() == 0, said)
    }
    assertTrue(link.isDirectory, "$link leads to $target")
}

/** Spec 0246 -- deletion stays inside the one folder, and follows no link out of it. */
class SweptFolderTest {
    private val root = Files.createTempDirectory("swept").toFile()
    private val elsewhere = Files.createTempDirectory("elsewhere").toFile()
    private val precious = File(elsewhere, "precious.txt").apply { writeText("a deck") }

    @Test
    fun `a link in the folder is neither listed, followed nor deleted`() {
        val folder = File(root, "temp/uploads").apply { mkdirs() }
        File(folder, "one.zip").writeText("x")
        val unpacked = File(folder, "unpacked").apply { mkdirs() }
        File(unpacked, "in.txt").writeText("x")
        linkFolder(File(folder, "away"), elsewhere)
        linkFolder(File(unpacked, "away"), elsewhere)

        val found = SweptFolder(root, "temp", "uploads").entries()
        assertEquals(setOf("one.zip", "unpacked"), found.map { "${it.fileName}" }.toSet())
        // Deleting a folder a link is in: the link is left, so the folder is too.
        assertFalse(SweptFolder.delete(unpacked.toPath()))
        assertFalse(File(unpacked, "in.txt").exists())
        assertFalse(SweptFolder.delete(File(folder, "away").toPath()))
        assertTrue(precious.exists(), "what the link leads to is untouched")
    }

    @Test
    fun `a link on the way to the folder is not followed, and a missing folder is empty`() {
        linkFolder(File(root, "temp"), elsewhere)
        File(elsewhere, "uploads").mkdirs()
        File(elsewhere, "uploads/one.zip").writeText("x")
        assertEquals(emptyList(), SweptFolder(root, "temp", "uploads").entries())
        assertEquals(emptyList(), SweptFolder(root, "nothing", "here").entries())
        assertEquals(emptyList(), SweptFolder(File(root, "no-such-root"), "temp").entries())
    }

    @Test
    fun `the data folder itself may be a link, as the owner may have placed it`() {
        val placed = File(root, "data")
        File(elsewhere, "match-logs").mkdirs()
        File(elsewhere, "match-logs/a.log").writeText("x")
        linkFolder(placed, elsewhere)
        assertEquals(1, SweptFolder(placed, "match-logs").entries().size)
    }

    @Test
    fun `a folder was last written when anything in it was`() {
        val folder = File(root, "deep/er").apply { mkdirs() }
        val file = File(folder, "in.txt").apply { writeText("x") }
        val hour = Instant.now().plusSeconds(3600)
        file.setLastModified(hour.toEpochMilli())
        val last = assertNotNull(SweptFolder.lastWritten(File(root, "deep").toPath()))
        assertEquals(hour.epochSecond, last.epochSecond)
    }
}
