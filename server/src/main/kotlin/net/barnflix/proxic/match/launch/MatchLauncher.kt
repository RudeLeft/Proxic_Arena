package net.barnflix.proxic.match.launch

import net.barnflix.proxic.base.inTransaction
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.room.ComputerLevel
import net.barnflix.proxic.room.RoomFormat
import net.barnflix.proxic.room.RoomStatus
import net.barnflix.proxic.room.TheComputer
import net.barnflix.proxic.start.BuildInfo
import java.sql.Connection
import java.time.Instant
import java.util.UUID
import javax.sql.DataSource

// Claiming a setup and creating a match.
//
// THE WHOLE FILE IS ONE TRANSACTION AND ONE UPDATE.
//
// A setup may create at most one match, and a race between duplicate launch
// requests must not start two Forge runtimes. The way that is achieved is
// the conditional update in `claimSetup`: READY → CONSUMED, and the launch
// proceeds only if it changed a row. Reading the status and then updating
// is the race this is written to lose, and losing it costs a second JVM and
// a second game nobody is watching.
//
// The checks are made again INSIDE the same transaction, before the claim.
// Doing it outside would be checking facts that can change before they are
// used. The preflight of a room (MatchPreflight) is slow, so it checks the
// revision again afterwards; here that is not needed, because none of these
// checks is slow enough to need the room unlocked.
//
// What is NOT here: starting Forge. A match record exists in
// LAUNCHING before any JVM is asked for, so a worker that fails to
// start has somewhere to record that it failed.

class MatchLauncher(
    private val dataSource: DataSource,
    private val deckAuthorization: DeckAuthorization,
    private val clock: () -> Instant = Instant::now,
    /**
     * "Update coming" is on: no new game starts. The
     * whole launch runs inside [NewGames.admitting], so the hold cannot
     * switch on between the check and the claim.
     */
    private val newGames: net.barnflix.proxic.room.NewGames = net.barnflix.proxic.room.NewGames.OPEN,
) {
    /**
     * The host claims a prepared setup.
     *
     * The browser supplies ONLY the setup id. Participants,
     * seats, decks, the player count and the preset all come from
     * the immutable setup, because a client that can name its own
     * seat can name somebody else's.
     */
    fun launch(
        setupId: UUID,
        requesterId: UUID,
    ): LaunchResult = newGames.admitting { launchNow(setupId, requesterId) }

    private fun launchNow(
        setupId: UUID,
        requesterId: UUID,
    ): LaunchResult =
        dataSource.inTransaction { connection ->
            val setup =
                lockedSetup(connection, setupId)
                    ?: return@inTransaction refuse(LaunchError.SetupNotFound)

            // And before anything else, because a non-host
            // must not learn whether a setup is launchable.
            if (setup.hostUserId != requesterId) {
                return@inTransaction refuse(LaunchError.HostRequired)
            }

            // Before the claim, so the setup stays as it was
            // and the room can start once the update is done.
            if (newGames.held) return@inTransaction refuse(LaunchError.UpdateWaiting)

            when (setup.status) {
                "CONSUMED" -> return@inTransaction refuse(LaunchError.AlreadyLaunched)
                "READY" -> Unit
                else -> return@inTransaction refuse(LaunchError.SetupNotReady)
            }

            if (setup.roomStatus != RoomStatus.READY_FOR_MATCH.name) {
                return@inTransaction refuse(LaunchError.SetupNotReady)
            }

            revalidate(connection, setup)?.let { return@inTransaction refuse(it) }

            if (gamesOn(connection) >= MOST_GAMES) {
                return@inTransaction refuse(
                    LaunchError.RevalidationFailed("$MOST_GAMES games are on already. Try again when one ends."),
                )
            }

            // The claim. Everything above is a precondition;
            // THIS is the thing that makes a second launch lose.
            if (!claimSetup(connection, setupId)) {
                return@inTransaction refuse(LaunchError.AlreadyLaunched)
            }

            val match = createMatch(connection, setup)
            setRoomStatus(connection, setup.roomId, RoomStatus.IN_MATCH)
            LaunchResult.Launched(match)
        }

    // --- Checked again before claiming --------------------------------

    /**
     * Everything a launch needs, re-read rather than trusted.
     *
     * Returns null when the setup is still launchable. The order is
     * deliberate: the cheap structural facts first, the per-seat
     * authorization last, so a setup that is simply stale does not
     * cost a round of deck queries.
     */
    private fun revalidate(
        connection: Connection,
        setup: StoredSetup,
    ): LaunchError? {
        // The preset must still be one this server
        // supports. Not trusted from the setup either: it was
        // recorded when the room was prepared, and a server upgrade
        // between then and now could have withdrawn it.
        val format =
            RoomFormat.of(setup.presetId)
                ?: return LaunchError.RevalidationFailed("That game type is no longer offered.")

        if (setup.seats.isEmpty()) {
            return LaunchError.RevalidationFailed("Something changed. Press Start Game again.")
        }

        for (seat in setup.seats) {
            if (!seat.accountActive) {
                return LaunchError.RevalidationFailed(
                    "${seat.displayName} can no longer play. Press Start Game again.",
                )
            }
            if (seat.deckId == null) {
                return LaunchError.RevalidationFailed(
                    "${seat.displayName}'s deck is gone. Press Start Game again.",
                )
            }
            // Asked again HERE, because a share revoked between preparation
            // and launch is revoked. The host is told which seat, never
            // why.
            val deckUser = if (seat.computer == null) seat.userId else setup.hostUserId
            if (!deckAuthorization.canUseDeck(connection, deckUser, seat.deckId)) {
                return LaunchError.RevalidationFailed(
                    "${seat.displayName} can no longer use their deck. " +
                        "Press Start Game again.",
                )
            }
            // Its owner may have put a deck for the other format in its place since.
            if (!format.takes(connection, seat.deckId)) {
                return LaunchError.RevalidationFailed(
                    "${seat.displayName}'s deck has changed. Press Start Game again.",
                )
            }
        }
        return null
    }

    // --- the claim ---------------------------------------------------------

    /**
     * READY → CONSUMED, and report whether this caller did it.
     *
     * The claim is atomic: one statement, one row count, no window between
     * deciding and doing.
     */
    private fun claimSetup(
        connection: Connection,
        setupId: UUID,
    ): Boolean =
        connection
            .prepareStatement(
                "UPDATE match_setup SET status = 'CONSUMED' " +
                    "WHERE setup_id = ? AND status = 'READY'",
            ).use {
                it.setObject(1, setupId)
                it.executeUpdate() == 1
            }

    private fun gamesOn(connection: Connection): Int =
        connection
            .prepareStatement("SELECT count(*) FROM match WHERE status IN ('LAUNCHING', 'RUNNING')")
            .use { s -> s.executeQuery().use { it.next().let { _ -> it.getInt(1) } } }

    private companion object {
        /** Each game's engine takes up to 940 MB. */
        const val MOST_GAMES = 16
    }

    // --- writing the record --------------------------------------------------

    private fun createMatch(
        connection: Connection,
        setup: StoredSetup,
    ): Match {
        val seats = setup.named()
        val matchId = UUID.randomUUID()
        connection
            .prepareStatement(
                """
                INSERT INTO match
                    (match_id, setup_id, room_id, status, preset_id,
                     forge_commit, forge_release, worker_protocol_version,
                     public_protocol_version, created_at)
                VALUES (?, ?, ?, 'LAUNCHING', ?, ?, ?, ?, ?, ?)
                """.trimIndent(),
            ).use {
                it.setObject(1, matchId)
                it.setObject(2, setup.setupId)
                it.setObject(3, setup.roomId)
                it.setString(4, setup.presetId)
                // What RAN, from the server's own build facts.
                it.setString(5, BuildInfo.FORGE_COMMIT)
                it.setString(6, BuildInfo.FORGE_RELEASE)
                it.setInt(7, BuildInfo.PROTOCOL_VERSION)
                it.setInt(8, BuildInfo.PROTOCOL_VERSION)
                it.setTimestamp(9, java.sql.Timestamp.from(clock()))
                it.executeUpdate()
            }

        connection
            .prepareStatement(
                """
                INSERT INTO match_participant
                    (match_id, user_id, seat_number, team_id, deck_id,
                     deck_name_snapshot, display_name_snapshot, deck_version,
                     played_deck_id, played_colors, computer)
                VALUES (?, ?, ?, ?, ?, ?, ?,
                        -- The deck's version as the game starts, for its record.
                        coalesce((SELECT version FROM imported_deck WHERE deck_id = ?), 1),
                        -- The deck as played, for the Hall's badges: kept when the deck changes or goes.
                        ?, (SELECT colors FROM imported_deck WHERE deck_id = ?), ?)
                """.trimIndent(),
            ).use { statement ->
                for (seat in seats) {
                    statement.setObject(1, matchId)
                    statement.setObject(2, seat.userId)
                    statement.setInt(3, seat.seatNumber)
                    statement.setNull(4, java.sql.Types.INTEGER)
                    statement.setObject(5, seat.deckId)
                    statement.setString(6, seat.deckName)
                    statement.setString(7, seat.displayName)
                    for (at in 8..10) statement.setObject(at, seat.deckId)
                    statement.setString(11, seat.computer?.name)
                    statement.addBatch()
                }
                statement.executeBatch()
            }

        // THE SETUP'S SEATS ARE NOW REDUNDANT, so they go.
        //
        // A CONSUMED setup must not keep blocking deck deletion. Its seats
        // would, through match_setup_player's RESTRICT: playing one game
        // would make a deck permanently undeletable (V008 and V009 repair
        // the same fault in other tables).
        //
        // The rule is now uniform: a setup's seats exist only while
        // the setup is live. V008 already deletes them when a setup
        // is INVALIDATED; this does the same when it is CONSUMED,
        // at the moment match_participant has captured everything
        // that mattered -- including the deck's NAME, which is what
        // anybody reading an old match actually wants.
        //
        // The match_setup row itself survives, status CONSUMED,
        // as proof the preparation happened.
        connection
            .prepareStatement("DELETE FROM match_setup_player WHERE setup_id = ?")
            .use {
                it.setObject(1, setup.setupId)
                it.executeUpdate()
            }

        return Match(
            matchId = matchId,
            setupId = setup.setupId,
            roomId = setup.roomId,
            status = MatchStatus.LAUNCHING,
            presetId = setup.presetId,
            participants =
                seats.map {
                    MatchParticipant(
                        userId = it.userId,
                        seatNumber = it.seatNumber,
                        deckId = it.deckId,
                        deckName = it.deckName,
                        displayName = it.displayName,
                        computer = it.computer,
                    )
                },
        )
    }

    private fun setRoomStatus(
        connection: Connection,
        roomId: UUID,
        status: RoomStatus,
    ) {
        connection
            .prepareStatement(
                "UPDATE room SET status = ?, revision = revision + 1, " +
                    "last_activity_at = now() WHERE room_id = ?",
            ).use {
                it.setString(1, status.name)
                it.setObject(2, roomId)
                it.executeUpdate()
            }
    }

    // --- reading ---------------------------------------------------------------

    private data class StoredSeat(
        val userId: UUID,
        val seatNumber: Int,
        val deckId: UUID?,
        val deckName: String,
        val displayName: String,
        /** The computer's account is no player's, and always may. */
        val accountActive: Boolean,
        val computer: ComputerLevel?,
    )

    private data class StoredSetup(
        val setupId: UUID,
        val roomId: UUID,
        val hostUserId: UUID,
        val presetId: String,
        val status: String,
        val roomStatus: String,
        val seats: List<StoredSeat>,
    ) {
        /** With 3 or 4 at the table, each computer has a name of its own for this game. */
        fun named(): List<StoredSeat> {
            val (computers, people) = seats.partition { it.computer != null }
            if (seats.size < 3) return seats
            val names = TheComputer.namesFor(computers.size, people.map { it.displayName }).iterator()
            return seats.map { if (it.computer == null) it else it.copy(displayName = names.next()) }
        }
    }

    /**
     * The setup and its room, locked together.
     *
     * `FOR UPDATE OF s, r` rather than a plain read: two launches
     * racing must serialise here, so the second one sees CONSUMED
     * rather than the READY its predecessor is halfway through
     * changing.
     */
    private fun lockedSetup(
        connection: Connection,
        setupId: UUID,
    ): StoredSetup? {
        val header =
            connection
                .prepareStatement(
                    """
                    SELECT s.room_id, s.preset_id, s.status, r.status, r.host_user_id
                      FROM match_setup s
                      JOIN room r ON r.room_id = s.room_id
                     WHERE s.setup_id = ?
                       FOR UPDATE OF s, r
                    """.trimIndent(),
                ).use { statement ->
                    statement.setObject(1, setupId)
                    statement.executeQuery().use { rows ->
                        if (!rows.next()) {
                            null
                        } else {
                            Header(
                                roomId = rows.getObject(1, UUID::class.java),
                                presetId = rows.getString(2),
                                status = rows.getString(3),
                                roomStatus = rows.getString(4),
                                hostUserId = rows.getObject(5, UUID::class.java),
                            )
                        }
                    }
                } ?: return null

        return StoredSetup(
            setupId = setupId,
            roomId = header.roomId,
            hostUserId = header.hostUserId,
            presetId = header.presetId,
            status = header.status,
            roomStatus = header.roomStatus,
            seats = seatsOf(connection, setupId),
        )
    }

    private data class Header(
        val roomId: UUID,
        val presetId: String,
        val status: String,
        val roomStatus: String,
        val hostUserId: UUID,
    )

    /**
     * The seats, joined to what they depend on.
     *
     * A LEFT JOIN to the deck on purpose: a deck deleted since preparation
     * leaves the row with a null name, and that is reported as a
     * revalidation failure rather than hidden by an inner join dropping the
     * seat entirely. A missing seat and a seat with a missing deck are very
     * different facts.
     */
    private fun seatsOf(
        connection: Connection,
        setupId: UUID,
    ): List<StoredSeat> =
        connection
            .prepareStatement(
                """
                SELECT p.user_id, p.seat_number, p.deck_id, p.display_name,
                       d.display_name, u.status, p.computer
                  FROM match_setup_player p
                  JOIN app_user u ON u.user_id = p.user_id
                  LEFT JOIN imported_deck d ON d.deck_id = p.deck_id
                 WHERE p.setup_id = ?
                 ORDER BY p.seat_number
                """.trimIndent(),
            ).use { statement ->
                statement.setObject(1, setupId)
                statement.executeQuery().use { rows ->
                    buildList {
                        while (rows.next()) {
                            val computer = rows.getString(7)?.let(ComputerLevel::valueOf)
                            add(
                                StoredSeat(
                                    userId = rows.getObject(1, UUID::class.java),
                                    seatNumber = rows.getInt(2),
                                    deckId = rows.getObject(3, UUID::class.java),
                                    deckName = rows.getString(5) ?: "a deck that no longer exists",
                                    displayName = rows.getString(4),
                                    accountActive = computer != null || rows.getString(6) == "ACTIVE",
                                    computer = computer,
                                ),
                            )
                        }
                    }
                }
            }

    private fun refuse(error: LaunchError): LaunchResult = LaunchResult.Refused(error)
}
