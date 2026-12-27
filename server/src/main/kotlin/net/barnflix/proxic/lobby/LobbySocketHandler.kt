package net.barnflix.proxic.lobby

import io.ktor.websocket.Frame
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.SendChannel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.auth.User
import net.barnflix.proxic.room.Room
import net.barnflix.proxic.room.RoomAnnouncer
import net.barnflix.proxic.room.RoomService
import net.barnflix.proxic.room.RoomStatus
import net.barnflix.proxic.room.directoryEntry
import net.barnflix.proxic.slowWork
import net.barnflix.proxic.warnCoded
import org.slf4j.LoggerFactory
import java.time.Duration
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

// The lobby's half of the authenticated socket.
// PHASE_05 §5.66–§5.70, AMENDMENTS 1 and 2.
//
// The socket owns authentication and revalidation; this owns what a
// signed-in connection may say. The split keeps Phase 3's security
// in one place and stops this file from growing a second copy of it.
//
// One rule runs through everything here: the connection's identity
// comes from the session the socket already authenticated, and
// never from the message. §5.67 says so for authentication, and the
// same applies to every action -- a message asking to invite
// somebody cannot also claim who is doing the inviting.

/** What the socket calls. Kept small so auth does not depend on much. */
interface LobbySocketHandler {
    suspend fun open(
        connectionId: String,
        user: User,
        outgoing: SendChannel<Frame>,
        /** Spec 0236 -- this page stopped reading: nothing more is sent on it; close it. */
        behind: (waiting: Int, oldestMillis: Long) -> Unit = { _, _ -> },
    ): LobbySession

    suspend fun close(
        connectionId: String,
        user: User,
    )
}

/** One connection's view of the lobby. */
interface LobbySession {
    fun handles(type: String?): Boolean

    suspend fun handle(
        type: String,
        message: JsonObject,
    )
}

class LobbyService(
    private val hub: LobbyHub,
    private val rooms: RoomService,
    private val invitations: Invitations = Invitations(),
    private val chat: ChatLimiter = ChatLimiter(),
    /** Every active account, for the Players list (Amendment 11). */
    private val accounts: () -> List<PresenceEntry> = { emptyList() },
    /**
     * How long somebody may be gone before their invitations end
     * (Amendment 11: "until either of you signs out"). A reload or a
     * dropped connection is back well inside it; a closed browser is
     * not.
     */
    private val offlineGrace: Duration = Duration.ofSeconds(60),
    /** Spec 0006 — a name or an avatar changed: everybody's Players list again. */
    val accountChanges: net.barnflix.proxic.auth.AccountChanges? = null,
    /** Spec 0011 — the Hall of Champions; none without a database. */
    private val standings: () -> Standings? = { null },
    /**
     * The server's kept Hall (the Hall page and the Belt tab read it too).
     * When something it is counted from changes here (a game ended, an
     * account was switched) it is dropped before [standings] is asked again.
     */
    val hall: net.barnflix.proxic.hall.HallCache? = null,
    /** Spec 0013 — a player's game and its players, for the game chat; none without a database. */
    private val gameTables: GameTables = GameTables.None,
    /**
     * Spec 0054 — a chat line from somebody in a room waiting in the
     * lobby keeps it open. True when its clock moved.
     */
    private val chatted: (UUID) -> Boolean = { false },
    /**
     * Spec 0041 Amendment 3 — the name an administrator gave this player
     * that they have not been told yet, taken (told once); null with none.
     */
    private val renameNotice: (UUID) -> String? = { null },
    /** Spec 0056 — "Update waiting": everybody hears it change; a newcomer hears it is on. */
    private val updateWaiting: net.barnflix.proxic.admin.UpdateWaiting? = null,
    /** Spec 0158 — where the chat is kept (the database; in memory without one). */
    chatStore: ChatStore = MemoryChat(),
    /** Spec 0158 — an administrator deleted somebody else's chat line: the Admin records. */
    adminDeletedChat: (User, StoredLine) -> Unit = { _, _ -> },
) : LobbySocketHandler,
    RoomAnnouncer,
    net.barnflix.proxic.match.MatchAnnouncer {
    private val live = ConcurrentHashMap<String, LobbyConnection>()

    /**
     * Spec 0067 — whether a room's game can be spectated now (running here,
     * past its opening hands). Set once the match runtime exists, which is
     * built after the lobby; until then no game is spectatable.
     */
    @Volatile
    var spectatable: (UUID) -> Boolean = { false }

    /**
     * Spec 0155 — Discord's voice channels, when set up (DiscordWiring): what
     * every page is told ([voice], on connect), and the nudge each room change
     * gives it ([roomsMoved], which never waits and never throws).
     */
    @Volatile
    var voice: () -> net.barnflix.proxic.discord.VoiceView? = { null }

    @Volatile
    var roomsMoved: () -> Unit = {}

    /** Spec 0156 — where a linked player is in voice (theirs alone, on connect); null when not linked. */
    @Volatile
    var voiceYou: (UUID) -> net.barnflix.proxic.discord.VoiceYou? = { null }

    /**
     * Spec 0156 — a player chose to leave their room (Discord: back to Lobby). Never waits.
     * Amendment 1: the third value is true when that closed the room (everyone in its voice goes).
     */
    @Volatile
    override var leftRoom: (UUID, UUID, Boolean) -> Unit = { _, _, _ -> }

    /** Spec 0156 — one player's place in voice changed: their pages only, in turn, each the newest. */
    val voiceYouChanged: (UUID, net.barnflix.proxic.discord.VoiceYou) -> Unit = { userId, you ->
        scope.launch { voiceTurns.withLock { hub.sendTo(userId, voiceYouMessage(voiceYou(userId) ?: you)) } }
    }

    /**
     * Spec 0155 — the voice list or a table's channel changed: every page
     * hears it. One send at a time, each reading the newest view: two sends
     * launched together could otherwise arrive in the wrong order and leave
     * a page on the older list (found by e2e/match-voice: "9 in voice" of 11).
     */
    val voiceChanged: (net.barnflix.proxic.discord.VoiceView) -> Unit = {
        // Spec 0155 Amendment 1 — with Discord turned off there is no view: the
        // one told (available false) takes the box and the buttons away.
        scope.launch { voiceTurns.withLock { hub.broadcast(voiceMessage(voice() ?: it)) } }
    }
    private val voiceTurns = kotlinx.coroutines.sync.Mutex()

    /** A display name for anybody with an account, online or not. */
    private val nameOf: (UUID) -> String? = { userId ->
        hub.entryFor(userId)?.displayName ?: accounts().firstOrNull { it.userId == userId }?.displayName
    }
    private val desk =
        InvitationDesk(hub, rooms, invitations, nameOf = nameOf, changed = { publishRooms() }, activity = chatted)

    /** The chat: lines, reactions, edits and deletes, and the kept history (spec 0158). */
    private val chatDesk =
        ChatDesk(hub, chatStore, gameTables, chat, chatted, roomsMoved = { publishRooms() }, adminDeletedChat)

    /**
     * The room list as everybody sees it: the rooms, and (spec 0016 R2)
     * who each open seat is held for.
     */
    private val listed: () -> kotlinx.serialization.json.JsonObject = {
        roomsMessage(
            rooms.list.active().map { room ->
                room.directoryEntry().copy(
                    held = invitations.holdIn(room, nameOf),
                    spectatable = room.status == RoomStatus.IN_MATCH && spectatable(room.roomId),
                    // Spec 0146 — a room with no game, while an update is coming.
                    updateClosesAt =
                        updateWaiting
                            ?.takeIf { room.status != RoomStatus.IN_MATCH }
                            ?.roomClosesAt(room.roomId)
                            ?.toString(),
                )
            },
        )
    }

    /**
     * The lobby's timers (an invitation's offline grace, [departed]),
     * cancelled when the server stops, before the database closes
     * (Application.kt). A timer that fails (its database gone mid-query)
     * is logged here rather than left to the thread's default handler.
     * Found at spec 0130 step 4: a grace timer outliving its server read
     * the closed pool, and Ktor 3's test host reports any such uncaught
     * failure as a later test's.
     */
    val timers: Job = SupervisorJob()
    private val scope =
        CoroutineScope(
            timers + Dispatchers.Default +
                CoroutineExceptionHandler { _, failure ->
                    LoggerFactory
                        .getLogger(
                            LobbyService::class.java,
                        ).warnCoded("LOBBY_TIMER_FAILED", "a lobby timer failed", failure)
                },
        )
    private val goneSince = ConcurrentHashMap<UUID, Job>()

    /**
     * Spec 0128 — a game that ended before its first turn while this player
     * had no lobby connection: its MATCH message, sent on their next connect
     * and then dropped. One per player (the latest); kept in memory only, so
     * a server restart forgets it (the game is over either way).
     */
    private val untold = ConcurrentHashMap<UUID, JsonObject>()

    private val presenceOf = PresenceTurns()

    private val standingsDesk = StandingsDesk(hub, hall, standings) { playersMessage(accounts()) }

    /** Starts the one timer that tells the standings when only time or `arena-admin` changed them. */
    val watchStandings: () -> Unit = { scope.launch { standingsDesk.watch() } }

    override val resultSaved: () -> Unit = { hall?.invalidate() }

    init {
        // A name or avatar changed, or an administrator created, disabled
        // or enabled an account: the Players list, and the Hall (spec 0011
        // leaves disabled accounts out), change for everybody.
        accountChanges?.onChange(standingsDesk::accountsChanged)
        // Spec 0041 Amendment 3 — renamed by an administrator while here:
        // told at once. Not here: the notice waits for their next connect.
        accountChanges?.onRenamed { userId ->
            if (hub.entryFor(userId) != null) renameNotice(userId)?.let { hub.sendTo(userId, renamedMessage(it)) }
        }
        // Spec 0056 — switched on or off: every open page, the lobby's and
        // the game's (the game page keeps this socket), at once.
        // Spec 0146 — and the room list again: each room with no game now
        // says when the update closes it (or no longer does).
        updateWaiting?.onChange { on ->
            hub.broadcast(updateWaitingMessage(on))
            publishRooms()
        }
    }

    /**
     * PHASE_07 §7.64 — the room list, to everybody, whenever any room
     * changes (and, spec 0016, whenever a seat is held or freed). The
     * same list for every viewer: it carries seats and never decks
     * (RoomDirectory), so there is nothing to tailor.
     */
    private val publishRooms: suspend () -> Unit = {
        hub.broadcast(listed())
        // Spec 0155 — Discord's table channels follow the rooms, on their own thread.
        runCatching { roomsMoved() }
    }

    // --- RoomAnnouncer: what the HTTP routes cannot say themselves ----
    //
    // §5.76 and §5.81 both describe people OTHER than the caller
    // learning that a room changed. An HTTP response reaches one
    // client; this reaches the rest of them.

    override suspend fun roomChanged(room: Room) {
        // A room that just filled is no longer inviting anybody
        // (§5.22): leaving its invitations live would let somebody
        // accept into a room with no seat, and be refused for a
        // reason they could not have known about.
        if (room.isFull()) desk.endAll(invitations.forgetRoom(room.roomId), InvitationEnd.SEAT_FILLED)
        // One message PER MEMBER, not one message to all of them:
        // §5.47 and §5.140 make the room a personalized snapshot,
        // so each player's copy names only their own deck.
        for (member in room.members) hub.sendTo(member.userId, roomMessage(rooms.views.of(room, member.userId)))
        publishRooms()
    }

    override suspend fun roomClosed(
        roomId: UUID,
        formerMembers: Collection<UUID>,
        reason: String,
    ) {
        // The gap this closes: an invitation outlives the room it
        // points at, and accepting it fails with ROOM_NOT_FOUND --
        // correct, and baffling to the person who was invited
        // thirty seconds ago.
        desk.endAll(invitations.forgetRoom(roomId), InvitationEnd.ROOM_CLOSED)
        hub.sendToAll(formerMembers, roomClosedMessage(roomId, reason))
        publishRooms()
    }

    /**
     * PHASE_06 §6.17 — the match moved, and its players hear it.
     *
     * Per participant, so a deck name only reaches the player it
     * belongs to. The audit that followed the "leave room" bug
     * found this path missing entirely: launching announced
     * nothing, and RUNNING announced nothing to anybody.
     *
     * Spec 0128 -- [awaySeat]: ended with no winner before the first turn
     * by "End the game" for that seat. Each player hears their own side of
     * it: the one left waiting AWAY_BEFORE_START, the away player
     * ENDED_WHILE_AWAY, both with the away seat (the page names them from
     * its own list). A player with no lobby connection now (their page
     * closed) is told on their next connect, once ([untold]).
     */
    override suspend fun matchChanged(
        match: net.barnflix.proxic.match.Match,
        failureCode: String?,
        outcome: net.barnflix.proxic.match.GameOutcome?,
        awaySeat: Int?,
    ) {
        for (viewer in match.participants) {
            if (awaySeat == null) {
                hub.sendTo(viewer.userId, matchFor(match, viewer.userId, failureCode, outcome))
                continue
            }
            val code = if (viewer.seatNumber == awaySeat) "ENDED_WHILE_AWAY" else "AWAY_BEFORE_START"
            val message =
                JsonObject(
                    matchFor(match, viewer.userId, code, null) +
                        ("awaySeat" to kotlinx.serialization.json.JsonPrimitive(awaySeat)),
                )
            // In the player's turn: one who connects just now is told here or on that connect, never both.
            presenceOf.take(viewer.userId) {
                if (hub.entryFor(viewer.userId) == null) untold[viewer.userId] = message
                hub.sendTo(viewer.userId, message)
            }
        }
        // A match starting or ending changes a room's line in the list.
        publishRooms()
        // A result moves the Hall of Champions: dropped when it was saved
        // ([resultSaved]), and here for an ending told any other way.
        if (match.status == net.barnflix.proxic.match.MatchStatus.ENDED) {
            hall?.invalidate()
            standingsDesk.tell()
        }
    }

    override suspend fun setupProblem(
        userId: UUID,
        roomId: UUID,
        code: String,
        detail: String,
    ) {
        hub.sendTo(userId, setupProblemMessage(roomId, code, detail))
    }

    override suspend fun roomChecking(
        room: Room,
        checking: Boolean,
    ) {
        for (member in room.members) hub.sendTo(member.userId, roomCheckingMessage(room.roomId, checking))
    }

    override suspend fun removedFromRoom(
        roomId: UUID,
        userId: UUID,
        reason: String,
    ) {
        hub.sendTo(userId, removedFromRoomMessage(roomId, reason))
    }

    override suspend fun open(
        connectionId: String,
        user: User,
        outgoing: SendChannel<Frame>,
        behind: (waiting: Int, oldestMillis: Long) -> Unit,
    ): LobbySession =
        // Spec 0241 -- off the request threads: it reads the rooms, the accounts, the Hall and the chat.
        slowWork {
            val connection = LobbyConnection(connectionId, user, outgoing, behind)
            live[connectionId] = connection
            presenceOf.take(user.userId) {
                val wasAway = hub.entryFor(user.userId)?.awaySince
                val firstConnection = hub.register(connection)
                // Spec 0009 — a new tab is someone at the keyboard.
                if (wasAway != null) hub.broadcast(awayMessage(user.userId, null))

                // Back inside the grace period: nothing of theirs ends.
                goneSince.remove(user.userId)?.cancel()

                // This connection learns who is here, who could be, and which
                // rooms are open (Amendment 11, §7.64)...
                hub.sendTo(user.userId, presenceMessage(hub.online()))
                hub.sendTo(user.userId, playersMessage(accounts()))
                hub.sendTo(user.userId, listed())
                // Spec 0056 — whether an update waits, on or off: a page that
                // reconnects after the update hears it is over.
                updateWaiting?.let { hub.sendTo(user.userId, updateWaitingMessage(it.on)) }
                // Spec 0155 — the voice box and buttons, when Discord is set up.
                voice()?.let { hub.sendTo(user.userId, voiceMessage(it)) }
                // Spec 0156 — and, to them alone, where they are in voice (when linked).
                voiceYou(user.userId)?.let { hub.sendTo(user.userId, voiceYouMessage(it)) }
                standings()?.let { hub.sendTo(user.userId, standingsMessage(it)) }
                // Spec 0041 Amendment 3 — renamed while away: told now, once.
                renameNotice(user.userId)?.let { hub.sendTo(user.userId, renamedMessage(it)) }
                // Spec 0128 — a game ended while their page was closed: told now, once.
                untold.remove(user.userId)?.let { hub.sendTo(user.userId, it) }
                // Spec 0158 — the kept chat, to this page alone (another tab of theirs
                // has it already, with what it has seen). A failure costs the history,
                // never the connection.
                runCatching { chatDesk.history(user) }
                    .onFailure {
                        LoggerFactory
                            .getLogger(
                                LobbyService::class.java,
                            ).warnCoded("CHAT_FAILED", "chat history not sent: {}", it.toString())
                    }.getOrNull()
                    ?.forEach { history -> connection.offer(history.toString()) }

                // ...and everybody learns about it, but only if the user was
                // not already here in another tab (§5.6).
                if (firstConnection) {
                    hub.broadcastExcept(
                        user.userId,
                        presenceChange(
                            PresenceEntry(user.userId, user.displayName),
                            online = true,
                        ),
                    )
                }
            }

            // A refresh should land you back where you were, not outside
            // it (§5.119): the room survived, so send it.
            rooms.roomOf(user.userId)?.let { hub.sendTo(user.userId, roomMessage(rooms.views.of(it, user.userId))) }
            // ...and so should an invitation, either way round.
            desk.resend(user.userId)

            Session(connection)
        }

    override suspend fun close(
        connectionId: String,
        user: User,
    ) {
        val connection = live.remove(connectionId) ?: return
        // Also when the socket was cancelled, or a player who left would show as online until a restart.
        withContext(NonCancellable) { presenceOf.take(user.userId) { departed(connection, user) } }
    }

    private suspend fun departed(
        connection: LobbyConnection,
        user: User,
    ) {
        val wasAway = hub.entryFor(user.userId)?.awaySince
        val last = hub.unregister(connection)
        // Spec 0009 — the tab still in use closed; the ones left are idle.
        val nowAway = hub.entryFor(user.userId)?.awaySince
        if (!last && wasAway == null && nowAway != null) hub.broadcast(awayMessage(user.userId, nowAway))
        if (last) {
            // D2 — an invitation waiting for somebody who has gone
            // is not waiting for anything. Amendment 11: "gone" means
            // gone for [offlineGrace], so a reload does not end one.
            goneSince[user.userId] =
                scope.launch {
                    delay(offlineGrace.toMillis())
                    if (!hub.isOnline(user.userId)) {
                        desk.endAll(invitations.forgetUser(user.userId), InvitationEnd.OFFLINE)
                    }
                    goneSince.remove(user.userId)
                }
            hub.broadcastExcept(
                user.userId,
                presenceChange(
                    PresenceEntry(user.userId, user.displayName),
                    online = false,
                ),
            )
        }
    }

    /**
     * Housekeeping, on the room sweep's timer.
     *
     * `ChatLimiter.evictIdle` said in its own comment that it was
     * "called by the same sweep as session cleanup", and nothing
     * called it at all — the §5.228 audit's third instance of code
     * that exists, is tested and is wired to nothing (AGENTS
     * TEST-010). The leak was small, one map entry per user who
     * ever spoke, and small is not the same as fixed.
     */
    fun sweep() {
        chat.evictIdle()
        // Spec 0158 — a game's chat is kept through its end screen, then deleted for good.
        val log = LoggerFactory.getLogger(LobbyService::class.java)
        runCatching { chatDesk.sweep() }
            .onSuccess { if (it > 0) log.info("game chat lines deleted: {}", it) }
            .onFailure { log.warnCoded("CHAT_FAILED", "game chat lines not deleted; will retry", it) }
    }

    private inner class Session(
        private val connection: LobbyConnection,
    ) : LobbySession {
        override fun handles(type: String?): Boolean = type in HANDLED

        override suspend fun handle(
            type: String,
            message: JsonObject,
        ) = slowWork { act(type, message) }

        /** Spec 0241 -- off the request threads ([handle]); still one message after another, as they came. */
        private suspend fun act(
            type: String,
            message: JsonObject,
        ) {
            when (type) {
                "INVITE" -> invite(message)

                "INVITE_ACCEPT" -> accept(message)

                "INVITE_DECLINE" -> desk.drop(connection.user, asHost = false, asked = false)

                "INVITE_WITHDRAW" -> desk.drop(connection.user, asHost = true, asked = false)

                // Spec 0016 R3 — Ask to join, and the host's answer.
                "JOIN_ASK" -> ask(message)

                "JOIN_CANCEL" -> desk.drop(connection.user, asHost = false, asked = true)

                "JOIN_ACCEPT" -> desk.admit(connection.user, ::reply, ::roomChanged)

                "JOIN_DECLINE" -> desk.drop(connection.user, asHost = true, asked = true)

                // Spec 0158 — CHAT, REACT, CHAT_EDIT, CHAT_DELETE.
                in ChatDesk.TYPES -> chatDesk.handle(type, connection.user, message, ::reply)

                "ACTIVITY" -> activity(message)
            }
        }

        private val me get() = connection.user.userId

        private suspend fun invite(message: JsonObject) {
            val targetId =
                message.uuid("userId") ?: return reply(
                    errorMessage("INVALID_REQUEST", "Which player?"),
                )
            desk.invite(connection.user, targetId, ::reply)
        }

        private suspend fun ask(message: JsonObject) {
            val roomId = message.uuid("roomId") ?: return reply(errorMessage("INVALID_REQUEST", "Which room?"))
            desk.ask(connection.user, roomId, ::reply)
        }

        private suspend fun accept(message: JsonObject) {
            val roomId =
                message.uuid("roomId") ?: return reply(
                    errorMessage("INVALID_REQUEST", "Which room?"),
                )
            desk.accept(connection.user, roomId, ::reply, ::roomChanged)
        }

        /**
         * Spec 0009 — this tab went idle (5 minutes without a move, or
         * hidden that long) or came back. The page reports only a change;
         * everybody is told only when the PLAYER's state changes.
         */
        private suspend fun activity(message: JsonObject) {
            val away = runCatching { message["away"]?.jsonPrimitive?.booleanOrNull }.getOrNull() ?: return
            presenceOf.take(me) {
                val before = hub.entryFor(me)?.awaySince
                connection.awaySince =
                    if (away) {
                        java.time.Instant
                            .now()
                            .minus(IDLE)
                    } else {
                        null
                    }
                val after = hub.entryFor(me)?.awaySince
                if ((before == null) != (after == null)) hub.broadcast(awayMessage(me, after))
            }
        }

        private fun reply(message: JsonObject) = connection.offer(message.toString())
    }

    private companion object {
        val HANDLED =
            setOf(
                "INVITE",
                "INVITE_ACCEPT",
                "INVITE_DECLINE",
                "INVITE_WITHDRAW",
                "JOIN_ASK",
                "JOIN_CANCEL",
                "JOIN_ACCEPT",
                "JOIN_DECLINE",
                "ACTIVITY",
            ) + ChatDesk.TYPES

        /** Spec 0009 — how long a page waits before it says it is idle: away began that long ago. */
        val IDLE: Duration = Duration.ofMinutes(5)
    }
}

internal fun JsonObject.text(key: String): String? = runCatching { this[key]?.jsonPrimitive?.content }.getOrNull()

internal fun JsonObject.uuid(key: String): UUID? = text(key)?.let { runCatching { UUID.fromString(it) }.getOrNull() }

/** §6.17 -- the MATCH message as [viewer] sees it: their own deck by name, nobody else's. */
private fun matchFor(
    match: net.barnflix.proxic.match.Match,
    viewer: UUID,
    failureCode: String?,
    outcome: net.barnflix.proxic.match.GameOutcome?,
): JsonObject =
    matchMessage(
        match.matchId.toString(),
        match.status.name,
        failureCode,
        match.participants.map { seat ->
            Triple(seat.userId.toString(), seat.seatNumber, seat.deckName.takeIf { seat.userId == viewer })
        },
        outcome,
    )
