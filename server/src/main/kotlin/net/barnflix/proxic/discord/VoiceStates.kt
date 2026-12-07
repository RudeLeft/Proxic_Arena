package net.barnflix.proxic.discord

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicLong

// Spec 0155 — who is in voice in the owner's server, as the live connection
// (DiscordGateway) tells it: Guild Create's voice_states and members, then
// each Voice State Update. Discord's names and pictures only: nobody here is
// matched to an Arena account (spec 0156's linked players are matched in
// VoicePlayers).

/** One person in a voice channel of the owner's server. */
data class VoiceState(
    val userId: String,
    val channelId: String,
    val name: String,
    /** Their picture on Discord's picture server. */
    val avatarUrl: String,
    /** When they came into this channel, in arrival order: the list keeps it. */
    val order: Long,
)

class VoiceStates(
    private val config: DiscordConfig,
) {
    private val states = ConcurrentHashMap<String, VoiceState>()
    private val arrivals = AtomicLong()

    /** Everybody in [channelId], in the order they came in. */
    fun inChannel(channelId: String): List<VoiceState> =
        states.values.filter { it.channelId == channelId }.sortedBy { it.order }

    /** Spec 0156 — the voice channel [userId] is in now; null when not in voice. */
    fun channelOf(userId: String): String? = states[userId]?.channelId

    /** The face of [userId] if they are in voice now (for the picture route). */
    fun avatarOf(userId: String): String? = states[userId]?.avatarUrl

    /** Guild Create: everybody in voice now, with the members Discord sends for them. */
    fun load(guild: JsonObject) {
        val members =
            (guild["members"] as? JsonArray)
                .orEmpty()
                .mapNotNull { it as? JsonObject }
                .associateBy { it.obj("user")?.str("id") }
        states.clear()
        for (state in (guild["voice_states"] as? JsonArray).orEmpty()) {
            val voice = state as? JsonObject ?: continue
            update(voice, members[voice.str("user_id")])
        }
    }

    /** One Voice State Update; true when what the list shows changed. */
    fun update(
        d: JsonObject,
        memberFromGuild: JsonObject? = null,
    ): Boolean {
        val userId = d.str("user_id") ?: return false
        val channelId = d.str("channel_id") ?: return states.remove(userId) != null
        val member = d.obj("member") ?: memberFromGuild
        val user = member?.obj("user")
        if (user?.bool("bot") == true) return false
        val before = states[userId]
        val name =
            member?.str("nick") ?: user?.str("global_name") ?: user?.str("username") ?: before?.name ?: "Someone"
        val next =
            VoiceState(
                userId = userId,
                channelId = channelId,
                name = name,
                avatarUrl = avatarUrl(userId, member, user, before),
                order = if (before?.channelId == channelId) before.order else arrivals.incrementAndGet(),
            )
        states[userId] = next
        return next != before
    }

    /** The member's server picture, else their own, else Discord's default for their ID. */
    private fun avatarUrl(
        userId: String,
        member: JsonObject?,
        user: JsonObject?,
        before: VoiceState?,
    ): String {
        val cdn = config.cdnBase
        member?.str("avatar")?.let { return "$cdn/guilds/${config.guildId}/users/$userId/avatars/$it.png?size=64" }
        user?.str("avatar")?.let { return "$cdn/avatars/$userId/$it.png?size=64" }
        if (user == null && before != null) return before.avatarUrl
        val index = ((userId.toLongOrNull() ?: 0L) ushr DEFAULT_SHIFT) % DEFAULT_PICTURES
        return "$cdn/embed/avatars/$index.png"
    }

    private companion object {
        const val DEFAULT_SHIFT = 22
        const val DEFAULT_PICTURES = 6
    }
}

/** The live connection's own messages (op codes 1, 2 and 6). */
internal object GatewayPayloads {
    const val OP_DISPATCH = 0
    const val OP_HEARTBEAT = 1
    const val OP_IDENTIFY = 2
    const val OP_RESUME = 6
    const val OP_RECONNECT = 7
    const val OP_INVALID_SESSION = 9
    const val OP_HELLO = 10
    const val OP_ACK = 11

    /** GUILDS (1 << 0) + GUILD_VOICE_STATES (1 << 7); neither privileged. */
    const val INTENTS = 1 or (1 shl 7)

    fun heartbeat(sequence: Long): JsonObject =
        buildJsonObject {
            put("op", OP_HEARTBEAT)
            if (sequence >= 0) put("d", sequence) else put("d", JsonNull)
        }

    fun identify(token: String?): JsonObject =
        buildJsonObject {
            put("op", OP_IDENTIFY)
            putJsonObject("d") {
                put("token", token)
                put("intents", INTENTS)
                putJsonObject("properties") {
                    put("os", "linux")
                    put("browser", "proxic-arena")
                    put("device", "proxic-arena")
                }
            }
        }

    fun resume(
        token: String?,
        sessionId: String?,
        sequence: Long,
    ): JsonObject =
        buildJsonObject {
            put("op", OP_RESUME)
            putJsonObject("d") {
                put("token", token)
                put("session_id", sessionId)
                put("seq", sequence)
            }
        }
}

internal fun JsonObject.str(key: String): String? = (this[key] as? JsonPrimitive)?.contentOrNull

internal fun JsonObject.int(key: String): Int? = (this[key] as? JsonPrimitive)?.intOrNull

internal fun JsonObject.bool(key: String): Boolean? = (this[key] as? JsonPrimitive)?.booleanOrNull

internal fun JsonObject.obj(key: String): JsonObject? = this[key] as? JsonObject
