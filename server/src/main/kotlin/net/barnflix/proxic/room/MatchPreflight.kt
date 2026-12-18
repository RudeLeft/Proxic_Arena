package net.barnflix.proxic.room

import net.barnflix.proxic.PlayerWords
import net.barnflix.proxic.deck.CardResolution
import net.barnflix.proxic.deck.CardResolver
import net.barnflix.proxic.deck.DeckEntry
import net.barnflix.proxic.deck.DeckViolation
import net.barnflix.proxic.deck.ForgeDeckBuild
import net.barnflix.proxic.deck.OpenFormat
import net.barnflix.proxic.deck.ParsedDeck
import net.barnflix.proxic.warnCoded
import org.slf4j.LoggerFactory
import java.util.UUID
import javax.sql.DataSource

// Pre-match deck validation — PHASE_05 §5.92, §5.95–§5.99.
//
// Two checks, and the split between them is the Forge boundary.
//
//   Open Format legality  →  PROXIC's, by the amended §2.45
//   the deck builds       →  FORGE's, and only Forge's
//
// §5.95 forbids Arena from implementing Magic deck-format rules and
// §5.96 requires a Forge preflight. The amended §2.45 settles which
// is which: Forge's `DeckFormat.Constructed` has no maximum deck
// size and permits a sideboard, so Open Format's 60–100-and-no-
// sideboard bounds CANNOT be delegated — they are Proxic's policy,
// not Magic's rules. Everything from the first untap step onward
// stays Forge's, exclusively.
//
// NO §5.97 CONFLICT TO REPORT. §5.97 asks for a stop-and-report if
// the accepted Forge boundary cannot do a required pre-match check
// without launching a real game. It can: the Phase 2 worker already
// answers BUILD_DECK, which constructs the deck from Forge's own
// card pool and names what it could not resolve, with no game
// started. What it costs is a JVM — see [validate].
//
// §2.45 says Open Format is enforced "at import and again at match
// setup". This is that second place, and it re-reads the stored
// deck rather than trusting the import verdict: a Forge pin can
// change between the two, and a deck that imported last year is not
// evidence about today.

/** §5.100 — the per-player answer, in that section's vocabulary. */
enum class DeckVerdict {
    VALID,

    /** Proxic's Open Format bounds. The detail says which one. */
    INVALID_FOR_PRESET,

    /** Forge could not build it: a card no longer resolves. */
    FORGE_RESOLUTION_ERROR,

    /** The deck is gone, or the share was revoked (§5.50). */
    ACCESS_REVOKED,
}

data class DeckCheck(
    val verdict: DeckVerdict,
    /**
     * For the OWNING player only.
     *
     * §5.101: other players learn that somebody needs attention,
     * never what is wrong with their deck. The routes enforce that
     * by where they send this, and the text here is written on the
     * assumption it reaches exactly one person.
     */
    val detail: String,
) {
    val ok: Boolean get() = verdict == DeckVerdict.VALID
}

/**
 * The seam, so the setup rules can be tested without a JVM.
 *
 * Narrow on purpose: one question, one answer. A wider interface
 * would invite a test double that disagrees with the real thing in
 * ways nobody notices.
 */
fun interface DeckPreflight {
    fun validate(deckId: UUID): DeckCheck
}

class MatchPreflight(
    private val dataSource: DataSource,
    private val resolver: CardResolver,
) : DeckPreflight {
    private val log = LoggerFactory.getLogger(MatchPreflight::class.java)

    /**
     * Check one player's deck, from stored state only.
     *
     * Spawns a Forge worker, which costs ~611 MB and ~2.8 s (Phase
     * 0A). That is a real price and it is paid deliberately: this
     * runs once when a host prepares a match, not per request, and
     * §5.93 is explicit that preparation must revalidate rather
     * than trust an earlier answer. Phase 6 owns per-match worker
     * lifecycle and will have one running anyway.
     */
    override fun validate(deckId: UUID): DeckCheck {
        val entries = entriesOf(deckId) ?: return gone()
        if (entries.isEmpty()) return gone()

        // Proxic's free half first: a deck illegal whatever Forge says
        // does not need a JVM to be told so.
        // Spec 0215 -- the stored lines split into the deck and its sideboard.
        val deck = ParsedDeck.of(entries)
        OpenFormat.certainViolations(deck).takeIf { it.isNotEmpty() }?.let { certain ->
            return DeckCheck(DeckVerdict.INVALID_FOR_PRESET, sentences(certain))
        }

        // Then Forge's, since Phase 8 Amendment 3: which cards are
        // Contraptions or Attractions -- outside the 60–100 -- is Forge's
        // reading of the card. §5.99 — the message that reaches a
        // browser is ours; Forge's own diagnostics, paths and traces are
        // not forwarded.
        val built = buildWithOneRetry(deckId, entries) ?: return notChecked()

        val violations = OpenFormat.validate(deck, built.sections)
        if (violations.isNotEmpty()) {
            return DeckCheck(
                DeckVerdict.INVALID_FOR_PRESET,
                sentences(violations),
            )
        }

        // Spec 0114 (W2-100): the card checker could not be asked, said once.
        if (!built.checked) return notChecked()

        if (built.unresolved.isNotEmpty()) {
            return DeckCheck(DeckVerdict.FORGE_RESOLUTION_ERROR, refused(built))
        }

        return DeckCheck(DeckVerdict.VALID, "")
    }

    /**
     * Spec 0126 -- the deck built in Forge, asked once more by itself when
     * the first checker gave no answer (no DECK_BUILT: it died, stayed
     * silent or threw). A real answer, refusal or not, is never re-asked.
     * When the second try gets nothing too, its unchecked build (or null,
     * if it threw) goes on exactly as one silent try always did: Open
     * Format's sizes first, then [notChecked]. Why the first was silent is logged by
     * [CardResolver]; the retry's outcome is logged here.
     */
    private fun buildWithOneRetry(
        deckId: UUID,
        entries: List<DeckEntry>,
    ): ForgeDeckBuild? {
        // Spec 0241 -- what it threw was dropped here, so the lines below said "no answer" with no reason.
        val ask = {
            runCatching { resolver.buildDeck(entries) }
                .onFailure {
                    log.warnCoded("DECK_CHECK_FAILED", "deck check failed: deck={} {}", deckId, it.toString())
                }.getOrNull()
        }
        val first = ask()
        if (first != null && first.checked) return first
        log.warnCoded("DECK_CHECK_SILENT", "deck check gave no answer: deck={}; asking once more", deckId)
        val second = ask()
        val answered = second != null && second.checked
        log.warnCoded(
            "DECK_CHECK_SILENT",
            "deck check retry: deck={} {}",
            deckId,
            if (answered) "answered" else "no answer again",
        )
        return second ?: first
    }

    /** Spec 0114 (W2-106): one sentence per problem, joined with a space, never a semicolon chain. */
    private fun sentences(violations: List<DeckViolation>) = violations.joinToString(" ") { it.detail }

    /**
     * The refused cards as spec 0114 has them. (Spec 0129's sentence for a
     * card that uses stickers went with spec 0218: such a deck plays.)
     */
    private fun refused(built: ForgeDeckBuild): String =
        built.unresolved
            .takeIf { it.isNotEmpty() }
            ?.let(::notSupported)
            .orEmpty()

    /** Spec 0114 (W2-107): "These cards are not supported yet: A, B, C and 2 more." */
    private fun notSupported(unresolved: List<String>): String {
        val named = unresolved.take(MAX_NAMED)
        val more = unresolved.size - named.size
        val list =
            when {
                more > 0 -> "${named.joinToString(", ")} and ${PlayerWords.number(more)} more"
                named.size == 1 -> named.single()
                else -> "${named.dropLast(1).joinToString(", ")} and ${named.last()}"
            }
        return if (unresolved.size == 1) {
            "This card is not supported yet: $list."
        } else {
            "These cards are not supported yet: $list."
        }
    }

    private fun notChecked() =
        DeckCheck(
            DeckVerdict.FORGE_RESOLUTION_ERROR,
            "The deck could not be checked right now. Try again in a moment.",
        )

    private fun gone() =
        DeckCheck(
            DeckVerdict.ACCESS_REVOKED,
            "That deck is no longer available to you. Choose another.",
        )

    /**
     * Null when the deck does not exist at all.
     *
     * The printing import agreed with Forge, as the match itself sends it
     * (`MatchRecords.entriesOf`, §6.33) -- spec 0024. A card kept in the
     * player's own printing plays as the one Forge recorded at import;
     * asking again with the player's printing would refuse it here and the
     * game would never start.
     */
    private fun entriesOf(deckId: UUID): List<DeckEntry>? =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    SELECT quantity, card_name, resolved_set, resolved_number,
                           source_text, line_number, section
                      FROM deck_entry
                     WHERE deck_id = ?
                     ORDER BY line_number
                    """.trimIndent(),
                ).use { statement ->
                    statement.setObject(1, deckId)
                    statement.executeQuery().use { rows ->
                        buildList {
                            while (rows.next()) {
                                add(
                                    DeckEntry(
                                        quantity = rows.getInt(1),
                                        name = rows.getString(2),
                                        setCode = rows.getString(3),
                                        collectorNumber = rows.getString(4),
                                        sourceText = rows.getString(5),
                                        lineNumber = rows.getInt(6),
                                        // Spec 0215 -- a sideboard line goes to the engine's sideboard.
                                        sideboard = rows.getString(7) == "SIDEBOARD",
                                    ),
                                )
                            }
                        }
                    }
                }
        }

    private companion object {
        /** Enough to act on, short enough not to be a wall of text. */
        const val MAX_NAMED = 3
    }
}
