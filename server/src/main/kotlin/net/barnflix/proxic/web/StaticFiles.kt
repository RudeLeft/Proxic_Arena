package net.barnflix.proxic.web

import java.io.File

// Finding a built file of the pages, and the mark on a 404 that has its own words.

/** Set on a 404 whose words the global 404 handler must not replace. */
internal val OWN_NOT_FOUND_WORDS: io.ktor.util.AttributeKey<Unit> = io.ktor.util.AttributeKey("proxic.own-404-words")

/**
 * Resolve a request path to a file INSIDE the static root, or null.
 *
 * Canonical paths are compared rather than the requested string: a
 * request for `/../../etc/passwd` or an encoded equivalent must not
 * escape the directory, and string prefix checks on the raw path miss
 * that. Returning null for anything that escapes means a traversal
 * attempt degrades to the SPA fallback rather than serving a file.
 */
internal fun resolveStaticFile(
    root: File,
    requestPath: String,
): File? {
    if (!root.isDirectory) return null
    val relative = requestPath.trimStart('/')
    if (relative.isEmpty()) return null
    val candidate = File(root, relative)
    val canonicalRoot = root.canonicalFile
    val canonical = runCatching { candidate.canonicalFile }.getOrNull() ?: return null
    if (!canonical.toPath().startsWith(canonicalRoot.toPath())) return null
    return if (canonical.isFile) canonical else null
}
