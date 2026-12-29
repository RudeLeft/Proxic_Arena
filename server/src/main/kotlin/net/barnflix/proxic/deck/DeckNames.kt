package net.barnflix.proxic.deck

import java.sql.Connection
import java.util.UUID

// Deck names (the owner's choice).
//
// A player's deck names are unique to that player: an import or a
// rename that would repeat one of their names is refused and asks for
// another. "Burn" and "burn " are the same name to a person reading a
// list, so the comparison ignores case and surrounding spaces.
//
// Not a database constraint, deliberately: duplicates that already exist
// are left as they are, and a unique index cannot be added over rows that
// break it. The check runs inside the writing transaction under a per-owner
// lock instead, so two imports racing each other cannot both take the same
// name.

object DeckNames {
    /** Long enough for any real deck name, short enough for a list row. */
    const val MAX_LENGTH = 80

    /** What a deck name may be, as a player reads it. */
    const val RULE = "A deck name can be up to $MAX_LENGTH characters, on one line."

    /**
     * A name a player typed, cleaned, or null when it cannot be one:
     * empty after trimming, too long, or carrying control characters
     * (a newline in a name breaks every list that shows it).
     */
    fun typed(raw: String): String? {
        val name = raw.trim()
        if (name.isEmpty() || name.length > MAX_LENGTH) return null
        if (name.any { it.isISOControl() }) return null
        return name
    }

    /**
     * A name taken from the package (its declared name, or the file
     * name), which nobody typed: cleaned the same way, and shortened
     * rather than refused, because the player did not choose it.
     */
    fun derived(raw: String): String {
        val name =
            raw
                .filterNot { it.isISOControl() }
                .trim()
                .take(MAX_LENGTH)
                .trim()
        return name.ifEmpty { "Imported deck" }
    }

    /**
     * Serialises name-claiming for one owner until the transaction
     * ends. An advisory lock rather than a row lock: nothing else
     * waits on it, and it needs no row that might not exist yet.
     */
    fun lockOwner(
        connection: Connection,
        ownerUserId: UUID,
    ) {
        connection.prepareStatement("SELECT pg_advisory_xact_lock(hashtextextended(?, 18))").use {
            it.setString(1, "deck-names:$ownerUserId")
            it.executeQuery().close()
        }
    }

    /**
     * Whether [ownerUserId] already has a deck called [name]: a Deck Depot
     * deck other than [except], or (the owner's choice) a working
     * deck of the Deck Builder other than [exceptWorking]. A Depot deck and
     * its own working deck are one deck to the player, so a caller names
     * both when it renames either.
     */
    fun taken(
        connection: Connection,
        ownerUserId: UUID,
        name: String,
        except: UUID? = null,
        exceptWorking: UUID? = null,
    ): Boolean =
        connection
            .prepareStatement(
                """
                SELECT 1 FROM imported_deck
                 WHERE owner_user_id = ?
                   AND lower(btrim(display_name)) = lower(btrim(?))
                   AND (?::uuid IS NULL OR deck_id <> ?::uuid)
                UNION ALL
                SELECT 1 FROM working_deck
                 WHERE owner_user_id = ?
                   AND lower(btrim(display_name)) = lower(btrim(?))
                   AND (?::uuid IS NULL OR working_deck_id <> ?::uuid)
                 LIMIT 1
                """.trimIndent(),
            ).use { statement ->
                statement.setObject(1, ownerUserId)
                statement.setString(2, name)
                statement.setObject(3, except)
                statement.setObject(4, except)
                statement.setObject(5, ownerUserId)
                statement.setString(6, name)
                statement.setObject(7, exceptWorking)
                statement.setObject(8, exceptWorking)
                statement.executeQuery().use { it.next() }
            }

    /**
     * The owner's choice: the name a page offers when [name] is
     * taken: "Goblins 2", "Goblins 3"... the first one free ([name] itself
     * when it is free). A name that already ends in a number counts on from it.
     */
    fun nextFree(
        connection: Connection,
        ownerUserId: UUID,
        name: String,
        except: UUID? = null,
        exceptWorking: UUID? = null,
    ): String {
        if (!taken(connection, ownerUserId, name, except, exceptWorking)) return name
        val numbered = NUMBERED.matchEntire(name.trim())
        val base = numbered?.groupValues?.get(1) ?: name.trim()
        var n = (numbered?.groupValues?.get(2)?.toIntOrNull() ?: 1) + 1
        val used = names(connection, ownerUserId)
        while (true) {
            val suffix = " $n"
            val candidate = base.take(MAX_LENGTH - suffix.length).trimEnd() + suffix
            val free =
                candidate.lowercase() !in used || !taken(connection, ownerUserId, candidate, except, exceptWorking)
            if (free) return candidate
            n++
        }
    }

    /**
     * Every name [ownerUserId] uses, as [taken] compares them: asked one by
     * one, a thousand decks took a thousand looks.
     */
    private fun names(
        connection: Connection,
        ownerUserId: UUID,
    ): Set<String> =
        connection
            .prepareStatement(
                """
                SELECT lower(btrim(display_name)) FROM imported_deck WHERE owner_user_id = ?
                UNION
                SELECT lower(btrim(display_name)) FROM working_deck WHERE owner_user_id = ?
                """.trimIndent(),
            ).use { statement ->
                statement.setObject(1, ownerUserId)
                statement.setObject(2, ownerUserId)
                statement.executeQuery().use { rows -> buildSet { while (rows.next()) add(rows.getString(1)) } }
            }

    private val NUMBERED = Regex("^(.*\\S) (\\d{1,6})$")

    /** Whether [ownerUserId] already has a deck called [name] — its own connection. */
    fun taken(
        dataSource: javax.sql.DataSource,
        ownerUserId: UUID,
        name: String,
    ): Boolean = dataSource.connection.use { taken(it, ownerUserId, name) }

    /** The words a refusal carries, the same for import and rename. */
    fun takenMessage(name: String): String = "You already have a deck called \"$name\". Choose another name."
}
