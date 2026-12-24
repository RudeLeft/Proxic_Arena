package net.barnflix.proxic

/**
 * Configuration from the environment (PHASE_01 §1.45).
 *
 * No secret is ever defaulted to a working value (§1.46): a missing
 * secret must fail loudly at startup rather than silently running with
 * something insecure. Non-secret settings get sensible defaults so a
 * developer can run the server with no setup.
 *
 * Secret-bearing fields are declared `private` and read through
 * accessors, and `toString` is overridden, because the generated
 * data-class `toString` would otherwise print every secret the moment
 * anyone logged the config — the most common way secrets escape.
 */
data class ServerConfig(
    val host: String,
    val port: Int,
    val databaseUrl: String?,
    val forgeWorkerJar: String?,
    val dataRoot: String,
    val appEnv: String = "development",
    /** Directory holding the built Vite output (§1.27). */
    val staticRoot: String = "frontend/dist",
    /** Forge's own data files; absent rather than guessed (§1.64). */
    val forgeResRoot: String? = null,
    /**
     * Concurrent /ws/system ceiling (§1.100).
     *
     * Configurable so the REFUSAL path can be tested. A guard whose
     * trigger cannot be reached in a test is a guard nobody has ever
     * seen work.
     */
    val maxSystemConnections: Int = Limits.MAX_SYSTEM_CONNECTIONS,
    /**
     * PHASE_02 §2.21 / AMENDMENT 1.
     *
     * The owner enabled import in production, so this defaults to
     * true — but the switch exists because the endpoint is
     * unauthenticated until Phase 3, and turning it off should not
     * require deploying a different build.
     */
    val deckImportEnabled: Boolean = true,
    /**
     * The public origin, for the CSRF origin check (PHASE_03 §3.53).
     *
     * Configured rather than scattered through the code, because
     * the hostname changed once already: the specification said
     * arena.barnflix.net and the deployment is proxic.barnflix.net
     * (PHASE 2 AMENDMENT 1... actually AMENDMENT 1 of Phase 1's
     * sibling set — see docs/history/phases/phase-01/PHASE_01_AMENDMENTS.md).
     */
    val publicOrigin: String = "https://proxic.barnflix.net",
    /**
     * Whether auth cookies carry `Secure` (§3.22, §3.23).
     *
     * True everywhere by default, INCLUDING behind the tunnel whose
     * origin leg is plain HTTP — §3.23 is explicit that the
     * attribute must not be dropped for that reason.
     *
     * The consequence, decided by the owner as D2: logging in over
     * `http://<unraid-ip>:8765` cannot work, because a Secure
     * cookie is not sent over HTTP. That LAN port stays for
     * diagnostics; sessions are tunnel-only.
     *
     * Tests set this false, because the Ktor test engine is not
     * HTTPS and would otherwise drop every cookie.
     */
    val secureCookies: Boolean = true,
    private val sessionSecretValue: String? = null,
    private val databasePasswordValue: String? = null,
    val databaseUserValue: String? = null,
    /** PHASE_07 §7.56 — how many days a match's game record is kept. */
    val matchRecordDays: Long = net.barnflix.proxic.match.GameRecords.DEFAULT_DAYS,
    /** Spec 0054 — how long a room in the lobby may sit, in minutes. */
    val roomTimeouts: net.barnflix.proxic.room.RoomTimeouts =
        net.barnflix.proxic.room
            .RoomTimeouts(),
    /**
     * TEST ONLY -- spec 0098 (PROXIC_TEST_DEALS=true). Browser tests may
     * deal set cards (match/TestDeals.kt). Set only by the local and CI
     * compose overrides; never in production (scripts/check-test-switch.py).
     */
    val testDeals: Boolean = false,
    /**
     * TEST ONLY -- spec 0154 (PROXIC_TEST_MAIL_DIR=<a folder>). Every email
     * the server would send is written there as a file instead (TestMailer),
     * for the real-click run to follow a confirmation link. Named only by
     * docker-compose.local.yml, empty unless the shell sets it; never in
     * production (scripts/check-test-switch.py).
     */
    val testMailDir: String? = null,
    /**
     * TEST ONLY -- Phase 11 P11-D0 (PROXIC_TEST_TIMING=true). Timing marks
     * in the server's log and the worker's (match/MatchTiming.kt, the
     * worker's game/Timing.java, which reads the same variable): nothing a
     * player is sent changes. Set only by docker-compose.local.yml; never
     * in production (scripts/check-test-switch.py).
     */
    val testTiming: Boolean = false,
    /**
     * Phase 11 P11-D4 (spec 0117) -- PROXIC_MATCH_DELTAS, default true: a
     * player's page that asks (`?deltas=1`) is sent only what changed
     * (MATCH_DELTA). False turns it off for every new board, with no new
     * build: every board goes whole, exactly as after P11-D3.
     */
    val matchDeltas: Boolean = true,
    /**
     * P11-D4 -- PROXIC_SPECTATOR_DELTAS, default true: spectators the same
     * way (spec 0246, owner 2026-12-18; off until then). False sends them
     * every board whole again, with no new build.
     */
    val spectatorDeltas: Boolean = true,
    /**
     * Phase 11 P11-D6 (spec 0119) -- PROXIC_SPECTATOR_CATCHUP, default FALSE:
     * a spectator's page that comes back is caught up from the public view's
     * kept boards, as a player's is; switched on in a later release once the
     * players' catch-up is proven (owner decision 2).
     */
    val spectatorCatchup: Boolean = false,
    /**
     * TEST ONLY -- P11-D4 (PROXIC_TEST_DELTA_CHECK=true). Every delta also
     * carries the whole board, which the page compares with what it rebuilt
     * (DELTA_MISMATCH in its console). Set only by the local and CI compose
     * overrides; never in production (scripts/check-test-switch.py).
     */
    val testDeltaCheck: Boolean = false,
    /**
     * Spec 0146 -- PROXIC_RELEASE_CHECK_MINUTES: how often the server asks
     * GitHub for the newest published release (admin/ReleaseCheck.kt). 0 is
     * never: the default here, so tests never ask; [fromEnvironment] makes it
     * 10, and the local and CI compose overrides set 0.
     */
    val releaseCheckMinutes: Long = 0,
    /** Spec 0146 -- PROXIC_RELEASE_CHECK_URL: where it asks (GitHub's latest release). */
    val releaseCheckUrl: String = net.barnflix.proxic.admin.RELEASES_LATEST_URL,
    /**
     * Spec 0146 -- PROXIC_STOP_WAIT_MINUTES: told to stop while games run,
     * the server holds and waits up to this long for them to end before
     * today's stop (match/ServerStopping.kt). 0 is no wait: the default
     * here, so tests stop at once; [fromEnvironment] makes it 120 (the
     * owner's "Up to 2 hours"), and the local and CI overrides set 0.
     * docker-compose.yml's stop_grace_period is a little longer.
     */
    val stopWaitMinutes: Long = 0,
    /**
     * Spec 0155 — the Discord bot's settings (PROXIC_DISCORD_*); not set up
     * by default. Its own toString never prints the key.
     */
    val discord: net.barnflix.proxic.discord.DiscordConfig =
        net.barnflix.proxic.discord
            .DiscordConfig(null, null, null),
    /**
     * Spec 0268 -- PROXIC_CARD_LIST_HOURS: how often the server asks Scryfall
     * whether its card file is new, counted from 04:00 (cards/CardListUpdate.kt).
     * 0 is never: the default here, so a Kotlin test starts no check of its own
     * (a test-design choice: the unit tests use a fixed card file and a
     * stand-in, Decision 145); [fromEnvironment] makes it 24. The CI and local
     * stacks set 0 unless told otherwise, and may turn it on.
     */
    val cardListHours: Long = 0,
    /** Spec 0268, Decision 145 -- PROXIC_CARD_LIST_ZONE: the zone of the daily 04:00 (America/Denver). */
    val cardListZone: String = DEFAULT_CARD_LIST_ZONE,
    /**
     * TEST ONLY -- spec 0268 (PROXIC_TEST_SCRYFALL_URL=<a stand-in>). Scryfall,
     * and the Comprehensive Rules page (its /rules), at a stand-in. Named
     * only by docker-compose.local.yml, empty unless the shell sets it; never
     * in production (scripts/check-test-switch.py).
     */
    val testScryfallUrl: String? = null,
    /**
     * Spec 0270 -- PROXIC_PICTURE_COPY: the server keeps its own copy of every
     * printing's picture (cards/PictureCopy.kt). Off here, so a Kotlin test
     * starts no copy of its own; [fromEnvironment] makes it on. The CI and
     * local stacks set it off unless the shell turns it on.
     */
    val pictureCopy: Boolean = false,
    /** Spec 0270 -- PROXIC_PICTURE_FLOOR_GB: the copy stops itself below this much free space (Decision 140 Q3). */
    val pictureFloorGb: Long = net.barnflix.proxic.cards.PictureCopy.FLOOR_GB,
) {
    /** Where match game records live (§7.56). */
    fun gameRecords(): net.barnflix.proxic.match.GameRecords =
        net.barnflix.proxic.match
            .GameRecords(dataRoot, java.time.Duration.ofDays(matchRecordDays))

    val isProduction: Boolean get() = appEnv.equals("production", ignoreCase = true)

    fun sessionSecret(): String? = sessionSecretValue

    fun databasePassword(): String? = databasePasswordValue

    /** Not a secret on its own, but it belongs with the rest. */
    fun databaseUser(): String? = databaseUserValue

    /**
     * Problems that must stop startup, as a list rather than a throw,
     * so every one is reported in a single run instead of one per
     * restart.
     *
     * Only production is gated. Phase 1 development legitimately runs
     * with nothing configured, and that state is reported honestly by
     * readiness (§1.69) rather than hidden behind a fake default.
     */
    fun startupProblems(): List<String> {
        if (!isProduction) return emptyList()
        val problems = mutableListOf<String>()
        if (sessionSecretValue.isNullOrBlank()) {
            problems += "PROXIC_SESSION_SECRET is not set"
        }
        if (databaseUrl.isNullOrBlank()) {
            problems += "PROXIC_DATABASE_URL is not set"
        }
        // A secret that exists but is the example value is worse than
        // a missing one: it looks configured.
        if (sessionSecretValue != null && sessionSecretValue in PLACEHOLDERS) {
            problems += "PROXIC_SESSION_SECRET still holds the .env.example placeholder"
        }
        return problems
    }

    /** Redacted on purpose — see the class comment. */
    override fun toString(): String =
        "ServerConfig(host=$host, port=$port, appEnv=$appEnv, " +
            "databaseUrl=${redactUrl(databaseUrl)}, " +
            "forgeWorkerJar=$forgeWorkerJar, dataRoot=$dataRoot, " +
            "staticRoot=$staticRoot, testDeals=$testDeals, testMailDir=$testMailDir, " +
            "matchDeltas=$matchDeltas, spectatorDeltas=$spectatorDeltas, testDeltaCheck=$testDeltaCheck, " +
            "spectatorCatchup=$spectatorCatchup, " +
            "releaseCheckMinutes=$releaseCheckMinutes, stopWaitMinutes=$stopWaitMinutes, discord=$discord, " +
            "cardListHours=$cardListHours, cardListZone=$cardListZone, " +
            "testScryfallUrl=${testScryfallUrl ?: "<unset>"}, " +
            "pictureCopy=$pictureCopy, pictureFloorGb=$pictureFloorGb, " +
            "sessionSecret=${mask(sessionSecretValue)}, " +
            "databasePassword=${mask(databasePasswordValue)})"

    companion object {
        private val PLACEHOLDERS = setOf("changeme", "replace-me", "example", "secret")

        fun fromEnvironment(getenv: (String) -> String? = System::getenv): ServerConfig =
            ServerConfig(
                host = getenv("PROXIC_HOST") ?: "0.0.0.0",
                port = getenv("PROXIC_PORT")?.toIntOrNull() ?: 8080,
                // Absent rather than defaulted: readiness reports the
                // dependency as unconfigured instead of pretending.
                databaseUrl = getenv("PROXIC_DATABASE_URL"),
                forgeWorkerJar = getenv("PROXIC_FORGE_WORKER_JAR"),
                dataRoot = getenv("PROXIC_DATA_ROOT") ?: "data",
                appEnv = getenv("APP_ENV") ?: "development",
                staticRoot = getenv("PROXIC_STATIC_ROOT") ?: "frontend/dist",
                forgeResRoot = getenv("PROXIC_FORGE_RES"),
                maxSystemConnections =
                    getenv("PROXIC_MAX_CONNECTIONS")?.toIntOrNull()
                        ?: Limits.MAX_SYSTEM_CONNECTIONS,
                deckImportEnabled =
                    getenv("DECK_IMPORT_ENABLED")?.toBooleanStrictOrNull() ?: true,
                publicOrigin = getenv("PUBLIC_BASE_URL") ?: "https://proxic.barnflix.net",
                secureCookies =
                    getenv("PROXIC_SECURE_COOKIES")?.toBooleanStrictOrNull() ?: true,
                sessionSecretValue = getenv("PROXIC_SESSION_SECRET"),
                databasePasswordValue = getenv("POSTGRES_PASSWORD"),
                databaseUserValue = getenv("POSTGRES_USER"),
                testDeals = getenv("PROXIC_TEST_DEALS")?.toBooleanStrictOrNull() ?: false,
                testMailDir = getenv("PROXIC_TEST_MAIL_DIR")?.takeIf { it.isNotBlank() },
                testTiming = getenv("PROXIC_TEST_TIMING")?.toBooleanStrictOrNull() ?: false,
                matchDeltas = getenv("PROXIC_MATCH_DELTAS")?.toBooleanStrictOrNull() ?: true,
                spectatorDeltas = getenv("PROXIC_SPECTATOR_DELTAS")?.toBooleanStrictOrNull() ?: true,
                spectatorCatchup = getenv("PROXIC_SPECTATOR_CATCHUP")?.toBooleanStrictOrNull() ?: false,
                testDeltaCheck = getenv("PROXIC_TEST_DELTA_CHECK")?.toBooleanStrictOrNull() ?: false,
                matchRecordDays =
                    getenv("PROXIC_MATCH_RECORD_DAYS")?.toLongOrNull()?.takeIf { it > 0 }
                        ?: net.barnflix.proxic.match.GameRecords.DEFAULT_DAYS,
                roomTimeouts = roomTimeouts(getenv),
                discord =
                    net.barnflix.proxic.discord.DiscordConfig
                        .fromEnvironment(getenv),
            ).withUpdateSettings(getenv)

        /** Spec 0146 -- the release check and the stop's wait, from the environment. */
        private fun ServerConfig.withUpdateSettings(getenv: (String) -> String?): ServerConfig {
            fun minutes(
                name: String,
                otherwise: Long,
            ) = getenv(name)?.toLongOrNull()?.takeIf { it >= 0 } ?: otherwise
            return copy(
                releaseCheckMinutes =
                    minutes("PROXIC_RELEASE_CHECK_MINUTES", net.barnflix.proxic.admin.ReleaseCheck.DEFAULT_MINUTES),
                releaseCheckUrl =
                    getenv("PROXIC_RELEASE_CHECK_URL")?.takeIf { it.isNotBlank() }
                        ?: net.barnflix.proxic.admin.RELEASES_LATEST_URL,
                stopWaitMinutes = minutes("PROXIC_STOP_WAIT_MINUTES", DEFAULT_STOP_WAIT_MINUTES),
                // Spec 0268 -- the card list's daily check, and (test only) a stand-in Scryfall.
                cardListHours =
                    getenv("PROXIC_CARD_LIST_HOURS")?.toLongOrNull()?.takeIf { it >= 0 }
                        ?: net.barnflix.proxic.cards.CardListUpdate.DEFAULT_HOURS,
                cardListZone =
                    getenv("PROXIC_CARD_LIST_ZONE")?.trim()?.takeIf { it.isNotEmpty() } ?: DEFAULT_CARD_LIST_ZONE,
                testScryfallUrl = getenv("PROXIC_TEST_SCRYFALL_URL")?.takeIf { it.isNotBlank() }?.trimEnd('/'),
                // Spec 0270 -- the picture copy, on unless switched off; its free-space floor.
                pictureCopy = getenv("PROXIC_PICTURE_COPY")?.trim()?.lowercase() != "false",
                pictureFloorGb = minutes("PROXIC_PICTURE_FLOOR_GB", net.barnflix.proxic.cards.PictureCopy.FLOOR_GB),
            )
        }

        /** Spec 0146 -- the owner's "Up to 2 hours". */
        const val DEFAULT_STOP_WAIT_MINUTES = 120L

        /** Decision 145: the daily card list check is at 4 AM in the owner's time. */
        const val DEFAULT_CARD_LIST_ZONE = "America/Denver"

        /** Spec 0054 — each limit, in whole minutes; unset or not a number keeps the default. */
        private fun roomTimeouts(getenv: (String) -> String?): net.barnflix.proxic.room.RoomTimeouts {
            val defaults =
                net.barnflix.proxic.room
                    .RoomTimeouts()

            fun minutes(
                name: String,
                otherwise: java.time.Duration,
            ) = getenv(name)?.toLongOrNull()?.takeIf { it > 0 }?.let(java.time.Duration::ofMinutes) ?: otherwise
            return net.barnflix.proxic.room.RoomTimeouts(
                alone = minutes("PROXIC_ROOM_ALONE_MINUTES", defaults.alone),
                together = minutes("PROXIC_ROOM_TOGETHER_MINUTES", defaults.together),
                away = minutes("PROXIC_AWAY_MINUTES", defaults.away),
                warning = minutes("PROXIC_ROOM_WARNING_MINUTES", defaults.warning),
            )
        }

        private fun mask(value: String?): String = if (value.isNullOrBlank()) "<unset>" else "<set>"

        /**
         * A connection string carries a password. The host is useful
         * in a log line; the credentials are not.
         */
        internal fun redactUrl(url: String?): String {
            if (url.isNullOrBlank()) return "<unset>"
            val at = url.lastIndexOf('@')
            val scheme = url.indexOf("://")
            if (at < 0 || scheme < 0 || at < scheme) return url
            return url.substring(0, scheme + 3) + "<redacted>" + url.substring(at)
        }
    }
}
