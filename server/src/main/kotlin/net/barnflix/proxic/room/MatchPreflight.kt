package net.barnflix.proxic.room

import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.deck.DeckEntry
import net.barnflix.proxic.deck.ParsedDeck
import net.barnflix.proxic.deck.check.CardResolver
import net.barnflix.proxic.deck.check.DeckLegality
import net.barnflix.proxic.deck.check.DeckViolation
import net.barnflix.proxic.deck.check.ForgeDeckBuild
import net.barnflix.proxic.deck.linesAsPlayed
import org.slf4j.LoggerFactory
import java.util.UUID
import javax.sql.DataSource

// Pre-match deck validation.
//
// Two checks, and the split between them is the Forge boundary.
//
//   Open Format legality  →  PROXIC's own policy
//   the deck builds       →  FORGE's, and only Forge's
//
// Arena never implements Magic's deck-format rules, and Forge builds each
// deck before a match. Which is which: Forge's `DeckFormat.Constructed` has
// no maximum deck size, so Open Format's bounds (60–100 cards, a sideboard
// of up to 15) CANNOT be delegated — they are Proxic's policy, not Magic's
// rules. Everything from the first untap step onward stays Forge's,
// exclusively.
//
// Forge's check needs no real game: the worker answers BUILD_DECK, which
// constructs the deck from Forge's own card pool and names what it could
// not resolve, with no game started. What it costs is a JVM — see
// [validate].
//
// Open Format is enforced "at import and again at match setup". This is
// that second place, and it re-reads the stored deck rather than trusting
// the import verdict: a Forge pin can change between the two, and a deck
// that imported last year is not evidence about today.

/** The per-player answer, in that section's vocabulary. */
enum class DeckVerdict {
    VALID,

    /** The rules of the deck's format, Open Format or Commander. The detail says which one. */
    INVALID_FOR_PRESET,

    /** The deck could not be checked right now (no answer, even asked again). */
    FORGE_RESOLUTION_ERROR,

    /**
     * The rules engine could not build some of its cards.
     * Those lines are marked in Deck Depot (`deck_entry.not_playable`), and
     * the Lobby's card says so and opens Deck Depot on the deck. Was
     * FORGE_RESOLUTION_ERROR, with the cards named in the detail.
     */
    NOT_PLAYABLE_YET,

    /** The deck is gone, or the share was revoked. */
    ACCESS_REVOKED,
}

data class DeckCheck(
    val verdict: DeckVerdict,
    /**
     * For the OWNING player only.
     *
     * Other players learn that somebody needs attention,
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
    private val legality = DeckLegality(dataSource)

    /**
     * Check one player's deck, from stored state only.
     *
     * Spawns a Forge worker, which costs ~611 MB and ~2.8 s. That is a real
     * price and it is paid deliberately: this runs once when a host
     * prepares a match, not per request, and preparation must check again
     * rather than trust an earlier answer.
     */
    override fun validate(deckId: UUID): DeckCheck {
        val entries = dataSource.connection.use { linesAsPlayed(it, deckId) }
        if (entries.isEmpty()) return gone()

        // Proxic's free half first: a deck illegal whatever Forge says
        // does not need a JVM to be told so.
        // The stored lines split into the deck and its sideboard.
        val deck = ParsedDeck.of(entries)
        legality.certain(deck).takeIf { it.isNotEmpty() }?.let { certain ->
            return DeckCheck(DeckVerdict.INVALID_FOR_PRESET, sentences(certain))
        }

        // Then Forge's: which cards are Contraptions or Attractions --
        // outside the 60–100 -- is Forge's reading of the card. The message
        // that reaches a browser is ours; Forge's own diagnostics, paths
        // and traces are not forwarded.
        val built = buildWithOneRetry(deckId, entries) ?: return notChecked()

        val violations = legality.violations(deck, built.sections, built.names)
        if (violations.isNotEmpty()) {
            return DeckCheck(
                DeckVerdict.INVALID_FOR_PRESET,
                sentences(violations),
            )
        }

        // The card checker could not be asked, said once.
        if (!built.checked) return notChecked()

        // The answer marks the deck's lines, cleared or set.
        markNotPlayable(deckId, built.unresolved.toSet())
        if (built.unresolved.isNotEmpty()) {
            return DeckCheck(DeckVerdict.NOT_PLAYABLE_YET, NOT_PLAYABLE_YET)
        }

        return DeckCheck(DeckVerdict.VALID, "")
    }

    /**
     * The deck built in Forge, asked once more by itself when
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
        // What it threw was dropped here, so the lines below said "no answer" with no reason.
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

    /** One sentence per problem, joined with a space, never a semicolon chain. */
    private fun sentences(violations: List<DeckViolation>) = violations.joinToString(" ") { it.detail }

    /**
     * Each line of [deckId] marked not playable when the
     * engine could not build its card ([unresolved], by the names the deck
     * sent it), and unmarked otherwise; Deck Depot reads the mark.
     */
    private fun markNotPlayable(
        deckId: UUID,
        unresolved: Set<String>,
    ) {
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    "UPDATE deck_entry SET not_playable = (card_name = ANY(?)) WHERE deck_id = ?",
                ).use { statement ->
                    statement.setArray(1, connection.createArrayOf("text", unresolved.toTypedArray()))
                    statement.setObject(2, deckId)
                    statement.executeUpdate()
                }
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

    companion object {
        /**
         * The Lobby's card names no cards; Deck Depot marks them.
         */
        const val NOT_PLAYABLE_YET = "Some cards in this deck can't be played yet. They're marked in Deck Depot."
    }
}
