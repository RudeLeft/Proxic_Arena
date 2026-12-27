package net.barnflix.proxic.match.launch

import kotlinx.serialization.Serializable
import java.util.UUID

// What the match routes send and read.

@Serializable
data class LaunchRequest(
    val setupId: String = "",
)

@Serializable
data class MatchParticipantView(
    val userId: String,
    val seatNumber: Int,
    val displayName: String,
    /**
     * §5.47's rule, carried into the match: your own deck by name,
     * everybody else's as a fact. The lobby settled this and a
     * match is not a reason to unsettle it — if anything the stakes
     * are higher, because this is the moment somebody would most
     * like to know what they are about to face.
     */
    val deckName: String? = null,
)

@Serializable
data class MatchView(
    val matchId: String,
    val roomId: String,
    val status: String,
    val presetId: String,
    val participants: List<MatchParticipantView>,
    /** Why it stopped, when it failed: spec 0056's SERVER_RESTARTED is said as the update. */
    val failureCode: String? = null,
)

@Serializable
data class MatchResponse(
    val match: MatchView,
)

/** §6.114 — null is a real answer: you are in no match. */
@Serializable
data class CurrentMatchResponse(
    val match: MatchView? = null,
)

/** Built per viewer, for the reason [MatchParticipantView] gives. */
internal fun Match.viewFor(viewerId: UUID): MatchView =
    MatchView(
        matchId = matchId.toString(),
        roomId = roomId.toString(),
        status = status.name,
        presetId = presetId,
        participants =
            participants.map { participant ->
                MatchParticipantView(
                    userId = participant.userId.toString(),
                    seatNumber = participant.seatNumber,
                    displayName = participant.displayName,
                    deckName = participant.deckName.takeIf { participant.userId == viewerId },
                )
            },
        failureCode = failureCode,
    )
