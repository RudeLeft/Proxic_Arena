package net.barnflix.proxic.cards

import java.net.URI
import java.net.URLEncoder

// Spec 0268 (P13-01) -- the supertypes, read from the current Comprehensive
// Rules (Scryfall has no catalog of them), as the Windows Deck Builder reads
// them (its sync.py, DBS-014): Wizards' rules page names one TXT link, and
// rule "Supertypes" a lists them. No supertype is written in this code. Any
// doubt (no link, two links, no list, an odd word) is a failure, and the list
// keeps the supertypes it had.

const val WIZARDS_RULES_PAGE = "https://magic.wizards.com/en/rules"

/** The supertypes and the date the rules took effect. */
data class Supertypes(
    val values: List<String>,
    val rulesDate: String,
)

object ComprehensiveRules {
    private const val OFFICIAL_HOST = "media.wizards.com"
    private const val MAX_TERMS = 25
    private const val MAX_TERM_LENGTH = 80

    /** The one Comprehensive Rules TXT link on Wizards' rules [page] (or a stand-in's own page). */
    fun txtLink(
        page: String,
        pageUrl: String,
    ): String {
        val anchors =
            Regex("""<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>(.*?)</a>""", RegexOption.IGNORE_CASE)
                .findAll(page)
                .map { (it.groupValues[1] + it.groupValues[2]) to it.groupValues[3].replace(Regex("<[^>]*>"), "") }
                .toList()
        val exact =
            anchors
                .filter {
                    caseFold(
                        words(it.second),
                    ) == "txt"
                }.mapNotNull { official(it.first, pageUrl) }
                .distinct()
        if (exact.size == 1) return exact.single()
        if (exact.size > 1) throw SourceFailed("the rules page has more than one TXT link")
        val embedded =
            Regex("""https://media\.wizards\.com/[^\r\n\t"'<>]+?\.txt(?:\?[^\r\n\t"'<>]*)?""", RegexOption.IGNORE_CASE)
                .findAll(page.replace("\\/", "/").replace("\\u002F", "/").replace("\\u002f", "/"))
                .map { it.value }
        val candidates = (anchors.map { it.first } + embedded).mapNotNull { official(it, pageUrl) }.distinct()
        return candidates.singleOrNull()
            ?: throw SourceFailed("the rules page has no single Comprehensive Rules TXT link")
    }

    /** The supertypes in the rules' "Supertypes" section, rule a, and the effective date. */
    fun supertypes(text: String): Supertypes {
        val rules =
            text
                .replace("\ufeff", "")
                .replace("\r\n", "\n")
                .replace('\r', '\n')
                .replace('\u00a0', ' ')
        val headings = Regex("""(?mi)^(\d+\.\d+)\.\s+Supertypes\s*$""").findAll(rules).toList()
        val heading = headings.singleOrNull() ?: throw SourceFailed("the rules have no single Supertypes section")
        val prefix = heading.groupValues[1] + "a "
        val block = StringBuilder()
        var started = false
        for (line in rules.substring(heading.range.last + 1).lines().map { it.trim() }) {
            if (!started) {
                if (line.lowercase().startsWith(prefix)) {
                    block.append(line.substring(prefix.length))
                    started = true
                }
            } else if (Regex("""^\d+(?:\.\d+)+[a-z]?\b""", RegexOption.IGNORE_CASE).containsMatchIn(line)) {
                break
            } else if (line.isNotEmpty()) {
                block.append(' ').append(line)
            }
        }
        val sentences =
            listOf(
                """\bThe\s+supertypes\s+are\s*:?[ \t]*(.+?)\.""",
                """\bThe\s+following\s+are\s+supertypes\s*:?[ \t]*(.+?)\.""",
                """\bThere\s+are\s+(?:\d+|[A-Za-z-]+)\s+supertypes\s*:[ \t]*(.+?)\.""",
            ).flatMap { pattern ->
                Regex(pattern, RegexOption.IGNORE_CASE).findAll(block).map { words(it.groupValues[1]) }.toList()
            }.distinct()
        val list = sentences.singleOrNull() ?: throw SourceFailed("the Supertypes rule has no single list")
        val date =
            Regex(
                """(?mi)^These rules are effective as of ([^.]+)\.\s*$""",
            ).find(rules)?.groupValues?.get(1)?.let(::words)
        return Supertypes(terms(list), date.orEmpty())
    }

    /** "basic, legendary, ongoing, snow, and world" as five words; anything odd is a failure. */
    private fun terms(list: String): List<String> {
        var parts = list.split(",").map { it.trim() }
        parts =
            if (parts.size == 1) {
                parts[0].split(Regex("""\s+and\s+""", RegexOption.IGNORE_CASE), limit = 2).map { it.trim() }
            } else {
                val last = parts.last()
                val leading = Regex("""(?i)^and\s+(.+)$""").find(last)
                val tail =
                    leading?.let { listOf(it.groupValues[1].trim()) }
                        ?: last.split(Regex("""\s+and\s+""", RegexOption.IGNORE_CASE), limit = 2).map { it.trim() }
                parts.dropLast(1) + tail
            }
        val clean = parts.map { it.trim().trim('"', '\'', '“', '”') }
        val fine =
            clean.all { term ->
                term.isNotEmpty() && term.length <= MAX_TERM_LENGTH && term.any(Char::isLetter) &&
                    term.all { it.isLetter() || it in " -'’" }
            }
        val distinct = clean.map(::caseFold).toSet().size == clean.size
        if (!fine || !distinct || clean.size !in 1..MAX_TERMS) {
            throw SourceFailed("the Supertypes rule's list is not plain words")
        }
        return clean
    }

    /** An official Comprehensive Rules TXT address (Wizards' media host, or a stand-in's own), made safe to ask for. */
    private fun official(
        href: String,
        pageUrl: String,
    ): String? {
        val raw = href.trim()
        if (raw.isEmpty() || raw.any { it.code < SPACE || it.code == DELETE }) return null
        val page = runCatching { URI.create(pageUrl) }.getOrNull() ?: return null
        val absolute = runCatching { page.resolve(encodeSpaces(raw)) }.getOrNull() ?: return null
        val sameSite = absolute.scheme == page.scheme && absolute.authority == page.authority
        val wizards = absolute.scheme.equals("https", true) && absolute.host.equals(OFFICIAL_HOST, true)
        val path = absolute.rawPath.orEmpty().lowercase()
        val rulesFile = path.endsWith(".txt") && "magiccomprules" in path
        if (!(wizards || sameSite) || !rulesFile) return null
        return URI(absolute.scheme, absolute.rawAuthority, null, null, null).toString() + absolute.rawPath +
            (absolute.rawQuery?.let { "?$it" } ?: "")
    }

    /** Wizards' links hold plain spaces and other letters a browser encodes; so do we. */
    private fun encodeSpaces(href: String): String =
        href
            .map { c ->
                if (c == ' ' ||
                    c.code > ASCII_END
                ) {
                    URLEncoder.encode(c.toString(), Charsets.UTF_8).replace("+", "%20")
                } else {
                    c.toString()
                }
            }.joinToString("")

    private fun words(text: String) = text.split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" ")

    private const val SPACE = 0x20
    private const val DELETE = 0x7f
    private const val ASCII_END = 127
}
