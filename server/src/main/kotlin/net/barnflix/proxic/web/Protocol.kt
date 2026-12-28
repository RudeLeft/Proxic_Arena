package net.barnflix.proxic.web

import kotlinx.serialization.Serializable
import net.barnflix.proxic.start.BuildInfo

/**
 * Infrastructure protocol only — no Magic concepts.
 *
 * Every message of every socket uses this envelope, and two of its parts
 * are structural rather than game-specific:
 *
 *   - `protocolVersion` on every message, so a mismatch fails loudly
 *     instead of being interpreted.
 * - `messageId` on every message. The worker's decision gate rejects
 *   duplicate and stale responses by identity, and that only works if
 *   identity exists from the first message.
 *
 * Canonical JSON fixtures live in `protocol/fixtures/` and are parsed
 * by BOTH the Kotlin and TypeScript test suites, so the two
 * sides cannot drift.
 */
@Serializable
data class Envelope(
    val protocolVersion: Int = BuildInfo.PROTOCOL_VERSION,
    val type: String,
    val messageId: String,
    val payload: Map<String, String> = emptyMap(),
)

/** `GET /api/health/live` */
@Serializable
data class Liveness(
    val status: String = "ok",
    val service: String = "arena-server",
)

/**
 * `GET /api/health/ready`
 *
 * Deliberately separate from liveness: liveness must NOT fail because
 * a dependency is down, readiness must.
 */
@Serializable
data class Readiness(
    val status: String,
    val checks: Map<String, String>,
)

/** `GET /api/version` */
@Serializable
data class VersionInfo(
    val proxicVersion: String = BuildInfo.PROXIC_VERSION,
    val protocolVersion: Int = BuildInfo.PROTOCOL_VERSION,
    val forgeCommit: String = BuildInfo.FORGE_COMMIT,
    val forgeRelease: String = BuildInfo.FORGE_RELEASE,
    val javaVersion: String = BuildInfo.javaVersion,
    val buildId: String? = BuildInfo.buildId,
)

/**
 * `GET /api/version` as a player gets it: no engine fields
 * (release, commit, Java), which only an administrator sees (Admin's
 * Server and Checks). The player pages need only these: the build id for the
 * "a new version is ready" check, the version for the report dialog.
 */
@Serializable
data class PlayerVersionInfo(
    val proxicVersion: String = BuildInfo.PROXIC_VERSION,
    val protocolVersion: Int = BuildInfo.PROTOCOL_VERSION,
    val buildId: String? = BuildInfo.buildId,
)

/** `GET /api/system/status` Never carries secrets or traces. */
@Serializable
data class SystemStatus(
    val server: String,
    val database: String,
    val forgeRuntime: String,
)

/**
 * The single error shape.
 *
 * `detail` is for humans and must never carry a stack trace, a connection
 * string or any other server internals. Clients branch on `errorCode`,
 * never on `detail` (AGENTS PROTO-006).
 */
@Serializable
data class ErrorResponse(
    val errorCode: String,
    val detail: String,
    val requestId: String? = null,
)
