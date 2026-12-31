package net.barnflix.proxic.room

import net.barnflix.proxic.base.PlayerWords
import net.barnflix.proxic.deck.DeckAuthorization
import java.sql.Connection
import java.time.Instant
import java.util.UUID
import java.util.concurrent.ExecutionException
import java.util.concurrent.Executors
import javax.sql.DataSource

// Preparing and cancelling a match.
//
// Preparation does NOT start Forge. It validates, freezes a snapshot, and
// moves the room to READY_FOR_MATCH. MatchLauncher turns that snapshot into
// a match.
//
// THE SHAPE OF THIS FILE IS "CHECK EVERYTHING AGAIN" PLUS A JVM.
//
// Preparation must revalidate everything from authoritative state rather
// than trusting an earlier answer. That argues for one transaction doing
// all of it. But the Forge preflight spawns a worker — ~611 MB and ~2.8 s
// per deck — and holding a row lock across a JVM start is how a lobby
// becomes unresponsive for six seconds because somebody clicked Prepare.
//
// So preparation is three steps:
//
//   1. locked  — every cheap check, and capture the revision
//   2. unlocked — the Forge preflight, which is slow
//   3. locked  — the revision must be UNCHANGED, then write
//
// Step 3's revision check is what makes step 2 safe to run outside a lock.
// If anything moved the room while Forge was thinking — somebody left,
// changed a deck, was removed — the preparation is refused as stale rather
// than written from facts that have since expired. Nothing validated in
// step 1 is trusted at step 3 without the revision agreeing.

class MatchSetupService(
    dataSource: DataSource,
    private val deckAuthorization: DeckAuthorization,
    private val preflight: DeckPreflight,
    private val presence: Presence = EveryoneOnline,
    private val clock: () -> Instant = Instant::now,
) {
    private val rooms = RoomStore(dataSource)
    private val setups = MatchSetupStore(dataSource)

    /**
     * The checks running now, one a room: a room changed meanwhile is told so by
     * the check it joins. A
     * browser sends a request again when its connection is dropped, and an
     * unanswered one is dropped after [net.barnflix.proxic.web.Limits.REQUEST_READ_TIMEOUT_SECONDS]:
     * the same Start joins the check it already began.
     */
    private val running = SharedRuns<UUID, PrepareResult>()

    /** Host-only. Validates and freezes; starts nothing. */
    fun prepare(
        roomId: UUID,
        hostUserId: UUID,
        expectedRevision: Long? = null,
    ): PrepareResult {
        val checked = firstPass(roomId, hostUserId, expectedRevision)
        if (checked !is FirstPass.Proceed) return (checked as FirstPass.Answer).result

        return running.joinOrRun(roomId) {
            // Step 2 — slow, and outside every lock.
            val problems = checkDecks(preflight, checked.decks)

            if (problems.isNotEmpty()) {
                // The room stays OPEN, no setup is created, and
                // the readiness that was based on a deck Forge has just
                // rejected is cleared. Leaving it set would show a
                // table that is ready and cannot start.
                return@joinOrRun notReady(roomId, checked.revision, problems)
            }

            secondPass(roomId, checked.revision)
        }
    }

    /**
     * The host cancels, and the room goes back to OPEN.
     *
     * Readiness resets. Deck selections stay: the section
     * says they may remain if still valid, and making two people
     * re-pick a deck they already picked is a cost with no benefit.
     */
    fun cancel(
        roomId: UUID,
        hostUserId: UUID,
    ): RoomResult =
        setups.inTransaction { connection ->
            val room =
                rooms.lockedRoomFor(connection, roomId, hostUserId)
                    ?: return@inTransaction RoomResult.Refused(RoomError.NotFound)
            if (!room.isHost(hostUserId)) {
                return@inTransaction RoomResult.Refused(RoomError.HostRequired)
            }
            // THE ONE THAT HAD NO GUARD AT ALL.
            //
            // Cancelling sets the room back to OPEN and clears
            // readiness. Called while a match was running it would
            // have unlocked a room whose game was still being
            // played, letting the host prepare and launch a SECOND
            // match with the same two players -- two Forge JVMs,
            // two games, and the first one orphaned. Nothing in the
            // UI offered it; the endpoint did.
            if (room.status != RoomStatus.READY_FOR_MATCH) {
                return@inTransaction RoomResult.Refused(
                    if (room.status == RoomStatus.IN_MATCH) {
                        RoomError.MatchInProgress
                    } else {
                        RoomError.NotOpen
                    },
                )
            }

            setups.invalidate(connection, roomId)
            rooms.clearReadiness(connection, roomId)
            // Not `touch`: setRoomStatus bumps the revision and the
            // activity stamp itself, and doing both would move the
            // revision twice for one action.
            setups.setRoomStatus(connection, roomId, RoomStatus.OPEN)
            RoomResult.Ok(rooms.load(connection, roomId)!!)
        }

    /** The live snapshot for a room, for the launch and for the page. */
    fun readySetup(roomId: UUID): MatchSetupView? =
        setups.inTransaction { connection -> setups.readySetup(connection, roomId) }

    // --- step 1 ------------------------------------------------------------

    private sealed interface FirstPass {
        data class Answer(
            val result: PrepareResult,
        ) : FirstPass

        data class Proceed(
            val revision: Long,
            val decks: List<Pair<UUID, UUID>>,
        ) : FirstPass
    }

    private fun firstPass(
        roomId: UUID,
        hostUserId: UUID,
        expectedRevision: Long?,
    ): FirstPass =
        setups.inTransaction { connection ->
            val room =
                rooms.lockedRoomFor(connection, roomId, hostUserId)
                    ?: return@inTransaction refuse(RoomError.NotFound)

            if (expectedRevision != null && expectedRevision != room.revision) {
                alreadyFrozen(connection, room, hostUserId, expectedRevision)
                    ?.let { return@inTransaction FirstPass.Answer(it) }
                return@inTransaction refuse(RoomError.StaleRevision(room.revision))
            }
            if (!room.isHost(hostUserId)) return@inTransaction refuse(RoomError.HostRequired)

            // Preparing a room that is already prepared,
            // from the same revision, is the same preparation. The
            // partial unique index would refuse a second READY row
            // anyway; answering with the existing one turns a race
            // into an idempotent success instead of an error the
            // host cannot act on.
            if (room.status == RoomStatus.READY_FOR_MATCH) {
                val existing = setups.readySetup(connection, roomId)
                return@inTransaction if (existing != null) {
                    FirstPass.Answer(PrepareResult.Prepared(existing, room))
                } else {
                    // READY_FOR_MATCH with no setup is a state
                    // nothing should produce. Saying NotOpen is
                    // honest: it is not open, and it is not
                    // launchable either.
                    refuse(RoomError.NotOpen)
                }
            }

            if (room.status != RoomStatus.OPEN) return@inTransaction refuse(RoomError.NotOpen)

            // The preset must still be one this server
            // supports. Not trusted from the browser's list.
            if (RoomFormat.of(room.presetId) == null) {
                return@inTransaction refuse(
                    RoomError.InvalidConfiguration("That game type is no longer offered."),
                )
            }

            // The exact required number of members. A
            // room-level fact, not one seat's problem.
            if (room.members.size != room.desiredPlayerCount) {
                return@inTransaction refuse(
                    RoomError.InvalidConfiguration(
                        "This room needs ${PlayerWords.number(room.desiredPlayerCount)} players " +
                            "and has ${PlayerWords.number(room.members.size)}.",
                    ),
                )
            }

            val problems = seatProblems(connection, room)
            if (problems.isNotEmpty()) {
                return@inTransaction FirstPass.Answer(PrepareResult.NotReady(problems))
            }

            FirstPass.Proceed(
                revision = room.revision,
                decks = room.members.map { it.userId to it.selectedDeckId!! },
            )
        }

    /** The answer to a Start sent again after its own check froze the room; null for any other. */
    private fun alreadyFrozen(
        connection: Connection,
        room: Room,
        hostUserId: UUID,
        expectedRevision: Long,
    ): PrepareResult? {
        if (room.status != RoomStatus.READY_FOR_MATCH || !room.isHost(hostUserId)) return null
        val existing = setups.readySetup(connection, room.roomId) ?: return null
        return if (existing.sourceRoomRevision == expectedRevision) PrepareResult.Prepared(existing, room) else null
    }

    /**
     * The per-seat preconditions, in the order a player would want to hear
     * them: the thing you can fix first, first.
     */
    private fun seatProblems(
        connection: Connection,
        room: Room,
    ): List<SeatProblem> =
        room.members.mapNotNull { member ->
            val deckId = member.selectedDeckId
            when {
                deckId == null -> {
                    SeatProblem(member.userId, "DECK_REQUIRED", "Choose a deck.")
                }

                // Asked again here, because a share
                // revoked since the selection is revoked now.
                !deckAuthorization.canUseDeck(connection, room.deckUserOf(member), deckId) -> {
                    SeatProblem(
                        member.userId,
                        DeckVerdict.ACCESS_REVOKED.name,
                        "That deck is no longer available to you. Choose another.",
                    )
                }

                !room.takes(connection, deckId) -> {
                    SeatProblem(member.userId, DeckVerdict.INVALID_FOR_PRESET.name, room.wrongDeck)
                }

                !room.isReady(member) -> {
                    SeatProblem(member.userId, "NOT_READY", "Mark yourself ready.")
                }

                // Present, not merely seated. A player who
                // closed the tab cannot answer Forge's first prompt.
                member.computer == null && !presence.isOnline(member.userId) -> {
                    SeatProblem(
                        member.userId,
                        "NOT_CONNECTED",
                        "You are not connected. Reload the lobby.",
                    )
                }

                else -> {
                    null
                }
            }
        }

    // --- step 3 ------------------------------------------------------------

    private fun secondPass(
        roomId: UUID,
        expectedRevision: Long,
    ): PrepareResult =
        setups.inTransaction { connection ->
            val room =
                rooms.lockedRoom(connection, roomId)
                    ?: return@inTransaction PrepareResult.Refused(RoomError.NotFound)

            // The whole reason step 2 could run unlocked. Anything
            // at all moved the room: refuse rather than write a
            // snapshot of facts that have expired.
            if (room.revision != expectedRevision) {
                // The same Start again, begun as the first one finished.
                alreadyFrozen(connection, room, room.hostUserId, expectedRevision)
                    ?.let { return@inTransaction it }
                return@inTransaction PrepareResult.Refused(RoomError.StaleRevision(room.revision))
            }

            setups.create(connection, room, clock())
            setups.setRoomStatus(connection, roomId, RoomStatus.READY_FOR_MATCH)

            val stored =
                setups.readySetup(connection, roomId)
                    ?: return@inTransaction PrepareResult.Refused(
                        RoomError.InvalidConfiguration("The game setup could not be stored."),
                    )
            PrepareResult.Prepared(stored, rooms.load(connection, roomId)!!)
        }

    /** The seats with [problems] un-readied, unless the room moved while their decks were checked. */
    private fun notReady(
        roomId: UUID,
        checkedRevision: Long,
        problems: List<SeatProblem>,
    ): PrepareResult =
        setups.inTransaction { connection ->
            // Locked, so this does not race a player who is
            // readying up at the same moment.
            val room =
                rooms.lockedRoom(connection, roomId)
                    ?: return@inTransaction PrepareResult.Refused(RoomError.NotFound)
            if (room.revision != checkedRevision) {
                return@inTransaction PrepareResult.Refused(RoomError.StaleRevision(room.revision))
            }
            clearSeats(connection, roomId, problems.map { it.userId })
            PrepareResult.NotReady(problems)
        }

    private fun clearSeats(
        connection: Connection,
        roomId: UUID,
        userIds: List<UUID>,
    ) {
        connection
            .prepareStatement(
                "UPDATE room_member SET ready = FALSE WHERE room_id = ? AND user_id = ?",
            ).use { statement ->
                for (userId in userIds) {
                    statement.setObject(1, roomId)
                    statement.setObject(2, userId)
                    statement.addBatch()
                }
                statement.executeBatch()
            }
        rooms.touch(connection, roomId)
    }

    private fun refuse(error: RoomError): FirstPass = FirstPass.Answer(PrepareResult.Refused(error))
}

/** How many decks Forge checks at once at preparation (a JVM each, ~611 MB). */
private const val PREFLIGHT_PARALLEL = 2

/**
 * Step 2's Forge check, seat by seat: each DISTINCT
 * deck is checked once -- two seats playing one shared deck get the same
 * verdict, as the same deck in the same Forge always would -- and
 * different decks are checked at the same time, at most
 * [PREFLIGHT_PARALLEL]. Each seat still gets its own problem. A check
 * that throws fails preparation exactly as it did one at a time.
 */
internal fun checkDecks(
    preflight: DeckPreflight,
    decks: List<Pair<UUID, UUID>>,
): List<SeatProblem> {
    val distinct = decks.map { it.second }.distinct()
    val verdicts: Map<UUID, DeckCheck> =
        if (distinct.size <= 1) {
            distinct.associateWith { preflight.validate(it) }
        } else {
            val pool = Executors.newFixedThreadPool(minOf(distinct.size, PREFLIGHT_PARALLEL))
            try {
                distinct
                    .associateWith { deckId -> pool.submit<DeckCheck> { preflight.validate(deckId) } }
                    .mapValues { (_, pending) ->
                        try {
                            pending.get()
                        } catch (e: ExecutionException) {
                            throw e.cause ?: e
                        }
                    }
            } finally {
                pool.shutdownNow()
            }
        }
    return decks.mapNotNull { (userId, deckId) ->
        val check = verdicts.getValue(deckId)
        if (check.ok) null else SeatProblem(userId, check.verdict.name, check.detail)
    }
}
