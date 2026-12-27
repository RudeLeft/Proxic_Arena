package net.barnflix.proxic.base

import java.io.File
import java.io.IOException
import java.nio.file.Files
import java.nio.file.LinkOption.NOFOLLOW_LINKS
import java.nio.file.Path
import java.nio.file.attribute.BasicFileAttributes
import java.time.Instant

/**
 * Spec 0246 -- one folder under the data folder that a clean-up may delete
 * from, and nothing outside it.
 *
 * Deleting by age on the owner's server is done here only, so what keeps it
 * inside is in one place:
 * - the folder is named in code ([inside]), never from the data;
 * - a folder that is a link (or a Windows junction) is not opened, at any
 *   level below the data folder, and a link found inside is left alone;
 * - a file is what listing the folder found, never a path made from a name
 *   in the database or the request;
 * - a name the clean-up does not know is not deleted ([File] predicates).
 *
 * The data folder itself may be a link: that is how the owner placed it.
 */
internal class SweptFolder(
    private val dataRoot: File,
    private vararg val inside: String,
) {
    /** The plain files and folders directly inside; empty when there is no such folder. */
    fun entries(): List<Path> {
        val folder = open() ?: return emptyList()
        return Files.newDirectoryStream(folder).use { it.toList() }.filter { isFile(it) || isFolder(it) }
    }

    private fun open(): Path? {
        var at = runCatching { dataRoot.toPath().toRealPath() }.getOrNull() ?: return null
        for (name in inside) {
            at = at.resolve(name)
            if (!isFolder(at)) return null
        }
        return at
    }

    companion object {
        private fun attributes(path: Path): BasicFileAttributes? =
            try {
                Files.readAttributes(path, BasicFileAttributes::class.java, NOFOLLOW_LINKS)
            } catch (_: IOException) {
                // Gone since it was listed, or unreadable: not ours to delete.
                null
            }

        /** A plain file: not a link to one. */
        fun isFile(path: Path): Boolean = attributes(path)?.isRegularFile == true

        /** A plain folder: not a link to one, nor a Windows junction (which Java calls a folder AND "other"). */
        fun isFolder(path: Path): Boolean = attributes(path)?.let { it.isDirectory && !it.isOther } == true

        /** When [path], or anything in it, was last written; null when it is gone. */
        fun lastWritten(path: Path): Instant? {
            val own = attributes(path)?.lastModifiedTime()?.toInstant() ?: return null
            if (!isFolder(path)) return own
            return children(path).mapNotNull(::lastWritten).plus(own).max()
        }

        /** Delete [path] and what is in it, a link left where it is; whether all of it went. */
        fun delete(path: Path): Boolean {
            if (isFolder(path)) {
                children(path).forEach(::delete)
            } else if (!isFile(path)) {
                return false
            }
            return try {
                Files.deleteIfExists(path)
            } catch (_: IOException) {
                // In use, or a folder a link is still in: the next clean-up tries again.
                false
            }
        }

        private fun children(folder: Path): List<Path> =
            try {
                Files.newDirectoryStream(folder).use { it.toList() }
            } catch (_: IOException) {
                emptyList()
            }
    }
}
