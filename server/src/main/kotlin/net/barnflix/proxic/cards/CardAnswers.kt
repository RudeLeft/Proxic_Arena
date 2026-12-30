package net.barnflix.proxic.cards

import kotlinx.serialization.Serializable
import net.barnflix.proxic.deck.builder.CardFormats

// What the exact look-ups answer: a card's printings, and a pasted list line by line.

@Serializable
data class FoundPrinting(
    val id: String,
    val name: String,
    val set: String,
    val number: String,
    val lang: String,
    val released: String?,
    /** Scryfall gives it a picture (the owner's choice: not "missing" or "placeholder"). */
    val hasPicture: Boolean,
)

/** One printing in the Deck Builder's printings window. */
@Serializable
data class WindowPrinting(
    val id: String,
    val set: String,
    val setName: String?,
    val number: String,
    val released: String?,
    val artist: String,
    val lang: String,
    val paper: Boolean,
    /** Scryfall gives it a picture (the owner's choice: not "missing" or "placeholder"). */
    val hasPicture: Boolean,
    /** Its second face has a picture of its own (a two-faced card): Flip shows it. */
    val backFace: Boolean,
    val layout: String?,
)

@Serializable
data class CardPrintings(
    val name: String,
    /** Newest first. */
    val printings: List<WindowPrinting>,
    /** The formats it can be played in, by how many copies. */
    val formats: List<CardFormats>,
)

/** What one card line of a pasted list read as. */
sealed interface ReadLine

/** A line of a pasted list that named a card. */
@Serializable
data class ListLine(
    /** Its place in the list, counted from 0 (the page marks it in the box). */
    val line: Int,
    val quantity: Int,
    /** "main", "side" or "commander". */
    val board: String,
    val printing: FoundPrinting,
    /** The printing the line named had no picture: that one (and [printing] is the swap). */
    val swappedFrom: FoundPrinting? = null,
) : ReadLine

/** A line that named no card, as it was typed. */
@Serializable
data class MissingLine(
    val line: Int,
    val text: String,
    val quantity: Int,
    val board: String,
) : ReadLine

/** A section not read (Maybeboard and the like): its heading as typed and how many lines it had. */
@Serializable
data class SkippedSection(
    val line: Int,
    val heading: String,
    val lines: Int,
)

@Serializable
data class ReadList(
    /** The deck's name from a "// Name" first line; null when there is none. */
    val name: String?,
    /** The format in brackets after that name ("// Burn (modern)"). */
    val format: DeckFormat?,
    val lines: List<ListLine>,
    /** Every line that named no card (all of them, never only the first 30). */
    val notFound: List<MissingLine>,
    val skipped: List<SkippedSection>,
)

@Serializable
data class PastedList(
    val text: String,
)
