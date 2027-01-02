package net.barnflix.proxic.match.records

import net.barnflix.proxic.cards.NamedPictures
import net.barnflix.proxic.cards.namedPicture
import net.barnflix.proxic.deck.frontFaceOf
import net.barnflix.proxic.deck.linesAsPlayed
import net.barnflix.proxic.deck.pictures.printingKey
import net.barnflix.proxic.match.board.CommonPictures
import net.barnflix.proxic.match.board.MatchArt
import net.barnflix.proxic.match.board.commonPictures
import net.barnflix.proxic.match.launch.Match
import net.barnflix.proxic.match.worker.WorkerSeat
import java.sql.Connection
import java.util.UUID

// Each seat's deck and its pictures, read for the game that is starting.

/**
 * Each seat's deck, as card entries.
 *
 * Null when ANY seat's deck cannot be read, rather than a partial list:
 * starting a game with one player's deck missing is worse than not
 * starting. The launch already refused this, so reaching here means
 * something changed in between.
 */
internal fun MatchRecords.seatsFor(match: Match): List<WorkerSeat>? =
    dataSource.connection.use { connection ->
        match.participants.map { participant ->
            val deckId = participant.deckId ?: return@use null
            val cards = linesAsPlayed(connection, deckId)
            if (cards.isEmpty()) return@use null
            // The seat NUMBER is what the worker routes on,
            // and it travels from the frozen setup rather than
            // being an index into this list.
            WorkerSeat(
                participant.displayName,
                participant.seatNumber,
                cards,
                // Every player follows the one stops rule.
                stops = true,
                computer = participant.computer?.name,
            )
        }
    }

/**
 * Seat → (card name → content hash)
 *
 * The art each seat's OWN deck carries, which is what an
 * opponent ends up looking at when that seat plays a card.
 * Entries without art are left out rather than carried as
 * nulls: the exporter omits art it could not fetch and the
 * import succeeds anyway, so "no art" is ordinary.
 */
internal fun MatchRecords.artFor(match: Match): Map<Int, Map<String, String>> =
    dataSource.connection.use { connection ->
        match.participants
            .mapNotNull { participant ->
                val deckId = participant.deckId ?: return@mapNotNull null
                participant.seatNumber to artOf(connection, deckId)
            }.toMap()
    }

/** Arena's own pictures of tokens and markers, for what neither deck has a picture of. */
internal fun MatchRecords.commonPictures(): CommonPictures = dataSource.connection.use { it.commonPictures() }

/** The real card's picture by name, for a card neither deck has a picture of. */
internal fun MatchRecords.realPictures() = NamedPictures { name -> dataSource.connection.use { it.namedPicture(name) } }

/**
 * The art rows of one deck, keyed by the name Forge will use.
 */
private fun artOf(
    connection: Connection,
    deckId: UUID,
): Map<String, String> =
    connection
        .prepareStatement(
            """
            SELECT card_name, art_sha256, resolved_set, resolved_number
              FROM deck_entry
             WHERE deck_id = ? AND art_sha256 IS NOT NULL
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, deckId)
            statement.executeQuery().use { rows ->
                buildMap {
                    while (rows.next()) {
                        put(rows.getString(1), rows.getString(2))
                        // And by the printing Forge resolved, which
                        // is what a snapshot names ("M10/242"), so two
                        // printings of one card keep their own pictures.
                        val set = rows.getString(3)
                        val number = rows.getString(4)
                        if (set != null && number != null) {
                            put("${MatchArt.PRINTING}$set/$number|${rows.getString(1)}", rows.getString(2))
                        }
                    }
                }
            }
        } + faceArtOf(connection, deckId) + tokenArtOf(connection, deckId) +
        cropArtOf(connection, deckId).let {
            it + printingCropsOf(connection, deckId, it)
        }

/**
 * Each picture's art crop, by the picture's name (a front
 * face, a back face, a token), lowercase, under a prefix of its own: the
 * table shows it in a card's art window when the card wears that picture.
 */
private fun cropArtOf(
    connection: Connection,
    deckId: UUID,
): Map<String, String> =
    connection.prepareStatement("SELECT face_name, art_sha256 FROM deck_crop_art WHERE deck_id = ?").use { statement ->
        statement.setObject(1, deckId)
        statement.executeQuery().use { rows ->
            buildMap {
                while (rows.next()) put(MatchArt.CROP + rows.getString(1), rows.getString(2))
            }
        }
    }

/**
 * A printing's own art crop, filed by the printing Forge built,
 * as [artOf] files its picture, so each Mountain's art window matches its
 * picture. The importer keeps it by the line's own printing
 * (`mountain [dd1-59]`); this finds the line and files it under
 * `crop:printing:DD1/59|mountain`.
 */
private fun printingCropsOf(
    connection: Connection,
    deckId: UUID,
    crops: Map<String, String>,
): Map<String, String> =
    connection
        .prepareStatement(
            """
            SELECT card_name, set_code, collector_number, resolved_set, resolved_number
              FROM deck_entry
             WHERE deck_id = ? AND set_code IS NOT NULL AND collector_number IS NOT NULL
               AND resolved_set IS NOT NULL AND resolved_number IS NOT NULL
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, deckId)
            statement.executeQuery().use { rows ->
                buildMap {
                    while (rows.next()) {
                        val front = frontFaceOf(rows.getString(1))
                        val crop = crops[MatchArt.CROP + printingKey(front, rows.getString(2), rows.getString(3))]
                        if (crop != null) {
                            val printing = "${rows.getString(4)}/${rows.getString(5)}"
                            put(MatchArt.cropOfPrinting(printing, front), crop)
                        }
                    }
                }
            }
        }

/**
 * The other faces' pictures (a back face, by its own name,
 * lowercase): what a card that has turned over shows. Filed under a
 * prefix of their own, so they never stand in for a front face.
 */
private fun faceArtOf(
    connection: Connection,
    deckId: UUID,
): Map<String, String> =
    connection.prepareStatement("SELECT face_name, art_sha256 FROM deck_face_art WHERE deck_id = ?").use { statement ->
        statement.setObject(1, deckId)
        statement.executeQuery().use { rows ->
            buildMap {
                while (rows.next()) put(MatchArt.FACE + rows.getString(1), rows.getString(2))
            }
        }
    }

/**
 * The token pictures a deck brought, by the token's front face
 * name, lowercase, under a prefix of their own: they dress only tokens.
 */
private fun tokenArtOf(
    connection: Connection,
    deckId: UUID,
): Map<String, String> =
    connection
        .prepareStatement(
            "SELECT token_name, art_sha256 FROM deck_token " +
                "WHERE deck_id = ? AND art_sha256 IS NOT NULL ORDER BY line_number",
        ).use { statement ->
            statement.setObject(1, deckId)
            statement.executeQuery().use { rows ->
                buildMap {
                    while (rows.next()) {
                        val name = frontFaceOf(rows.getString(1)).lowercase()
                        // The first line of a name wins, as a deck lists it.
                        putIfAbsent(MatchArt.TOKEN + name, rows.getString(2))
                    }
                }
            }
        }
