import java.util.Properties

// Arena Server — Kotlin / Ktor.
//
// The server owns HTTP, WebSocket,
// sessions and worker lifecycle. It is NEVER a second Magic rules
// engine, and it does not depend on Forge (AGENTS ARCH-001).

plugins {
    kotlin("jvm")
    kotlin("plugin.serialization")
    application
    id("org.jlleitschuh.gradle.ktlint")
    id("io.gitlab.arturbosch.detekt")
}

// The pins in gradle.properties. (`val x: String by project` is deprecated
// from Gradle 9.x on, removed in 10.)
fun pinned(name: String): String = providers.gradleProperty(name).get()

val ktorVersion = pinned("ktorVersion")
val logbackVersion = pinned("logbackVersion")
val slf4jVersion = pinned("slf4jVersion")
val typesafeConfigVersion = pinned("typesafeConfigVersion")
val jansiVersion = pinned("jansiVersion")
val junitVersion = pinned("junitVersion")
val hikariVersion = pinned("hikariVersion")
val postgresVersion = pinned("postgresVersion")
val flywayVersion = pinned("flywayVersion")
val testcontainersVersion = pinned("testcontainersVersion")
val bouncycastleVersion = pinned("bouncycastleVersion")
val nettyVersion = pinned("nettyVersion")
val angusMailVersion = pinned("angusMailVersion")

dependencies {
    implementation("io.ktor:ktor-server-core-jvm:$ktorVersion")
    implementation("io.ktor:ktor-server-netty-jvm:$ktorVersion")
    implementation(platform("io.netty:netty-bom:$nettyVersion"))
    implementation("io.ktor:ktor-server-content-negotiation-jvm:$ktorVersion")
    implementation("io.ktor:ktor-serialization-kotlinx-json-jvm:$ktorVersion")
    implementation("io.ktor:ktor-server-websockets-jvm:$ktorVersion")
    implementation("io.ktor:ktor-server-call-logging-jvm:$ktorVersion")
    implementation("io.ktor:ktor-server-call-id-jvm:$ktorVersion")
    implementation("io.ktor:ktor-server-auto-head-response-jvm:$ktorVersion")
    implementation("io.ktor:ktor-server-status-pages-jvm:$ktorVersion")
    // Gzip for the built files and the JSON lists (HttpEfficiency.kt).
    implementation("io.ktor:ktor-server-compression-jvm:$ktorVersion")
    implementation("ch.qos.logback:logback-classic:$logbackVersion")
    // Not used directly: a constraint, so the transitive SLF4J API (logback,
    // Ktor) resolves to the pinned patch.
    constraints {
        implementation("org.slf4j:slf4j-api:$slf4jVersion")
        // Ktor's config reader and console colours, same reason (second
        // audit follow-up).
        implementation("com.typesafe:config:$typesafeConfigVersion")
        implementation("org.fusesource.jansi:jansi:$jansiVersion")
    }

    // Database. The driver and Flyway are
    // present even when no database is configured: an unconfigured
    // server must report "unconfigured", not fail to start.
    implementation("com.zaxxer:HikariCP:$hikariVersion")
    implementation("org.postgresql:postgresql:$postgresVersion")
    implementation("org.flywaydb:flyway-core:$flywayVersion")
    implementation("org.flywaydb:flyway-database-postgresql:$flywayVersion")

    // Argon2id. BouncyCastle is pure JVM, so there is no native library to
    // ship in the image or to go missing on a different architecture. The
    // primitive is never implemented by hand: a hand-rolled KDF is the
    // single worst thing in this server to get subtly wrong.
    implementation("org.bouncycastle:bcprov-jdk18on:$bouncycastleVersion")

    // The invitation email. Jakarta Mail (its Angus
    // implementation) speaks SMTP to any ordinary email account; the
    // owner approved adding it.
    implementation("org.eclipse.angus:angus-mail:$angusMailVersion")

    testImplementation("io.ktor:ktor-server-test-host-jvm:$ktorVersion")
    testImplementation("io.ktor:ktor-client-content-negotiation-jvm:$ktorVersion")
    testImplementation(kotlin("test"))
    testImplementation("org.junit.jupiter:junit-jupiter:$junitVersion")
    // The launcher must match the engine. Without it Gradle runs its own
    // bundled launcher, and JUnit 5.12+ then fails discovery with
    // "OutputDirectoryCreator not available" (seen on 5.14.5).
    testRuntimeOnly("org.junit.platform:junit-platform-launcher:${junitVersion.replaceFirst("5.", "1.")}")
    // A throwaway PostgreSQL per run, so migrations are proven
    // against a clean database and never against dev data.
    testImplementation("org.testcontainers:testcontainers-postgresql:$testcontainersVersion")
    testImplementation("org.testcontainers:testcontainers-junit-jupiter:$testcontainersVersion")
}

// Compiled against, and tested on, Java 25 (the
// toolchain; gradle.properties says where Gradle finds it). The bytecode
// stays Java 17's, like the worker's: Kotlin 1.9 can emit at most Java 21
// bytecode and Kotlin 2.0 at most 22, so neither can say 25, and without
// these two lines the build refuses ("Inconsistent JVM-target
// compatibility ... (25) and (21)"). The image runs it on 25.
kotlin {
    jvmToolchain(25)
    compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) }
}

tasks.withType<JavaCompile>().configureEach { options.release.set(17) }

// The Forge pin comes from ONE file, shared with the Maven worker
// build. Generating a resource rather than hardcoding a
// constant means the server and the worker cannot claim different
// commits because someone edited one of them.
val forgePin = Properties().apply {
    rootProject.file("forge-pin.properties").inputStream().use { load(it) }
}

// The app's release number lives in VERSION, not in the pin
// file: it changes every release, and the image build copies the pin file
// in before downloading the libraries, so a version there made every
// release re-download them (and rebuild the worker, which filters the same
// file). Read when the task runs, not while Gradle configures, so the image
// can copy VERSION in after that download: a release only rebuilds the
// server's own code.
val appVersion = providers.fileContents(rootProject.layout.projectDirectory.file("VERSION")).asText.map { it.trim() }

val generateBuildInfo = tasks.register<WriteProperties>("generateBuildInfo") {
    destinationFile.set(layout.buildDirectory.file("generated/resources/build-info.properties"))
    forgePin.forEach { k, v -> property(k.toString(), v.toString()) }
    property("proxic.version", appVersion)
}

sourceSets.main {
    resources.srcDir(layout.buildDirectory.dir("generated/resources"))
}
tasks.named("processResources") { dependsOn(generateBuildInfo) }

application {
    mainClass.set("net.barnflix.proxic.ApplicationKt")
}

// The account administration tool, shipped beside the server so it can be
// run in the deployed container:
//
//   docker compose exec arena-server /app/bin/arena-admin list
//
// Its own start script rather than a flag on the server, so running
// it cannot accidentally start an HTTP listener.
val arenaAdmin = tasks.register<CreateStartScripts>("arenaAdmin") {
    mainClass.set("net.barnflix.proxic.auth.accounts.AdminToolKt")
    applicationName = "arena-admin"
    outputDir = layout.buildDirectory.dir("scripts").get().asFile
    classpath = tasks.named<Jar>("jar").get().outputs.files + configurations.runtimeClasspath.get()
}

tasks.named<Sync>("installDist") {
    into("bin") {
        from(arenaAdmin)
        // The script must be executable. (`fileMode = 493` is deprecated
        // from Gradle 8.14 on.)
        filePermissions { unix("rwxr-xr-x") }
    }
    // The scripts are regenerated on every build, so a re-run finds
    // the previous copy already in place.
    duplicatesStrategy = DuplicatesStrategy.INCLUDE
}

// The image build (Dockerfile) runs this before the source is copied in,
// so every library the server is compiled and run with is downloaded
// into a layer that only rebuilds when the build scripts change.
// `dependencies` alone fetched the list but not the jars, so every
// server edit downloaded them all from Maven Central again, and a 429
// there failed the image build (run 46098892635).
tasks.register("resolveLibraries") {
    description = "Downloads the libraries the image build compiles and runs with."
    val wanted =
        listOf("compileClasspath", "runtimeClasspath", "kotlinCompilerClasspath", "kotlinCompilerPluginClasspathMain")
            .mapNotNull { configurations.findByName(it) }
    val libraries = files(wanted)
    doLast { logger.lifecycle("libraries: ${libraries.files.size}") }
}

ktlint {
    // The ktlint itself, pinned (ENV-003) rather than the plugin's default
    // (1.5.0 for plugin 14.2.0): 1.8.0 is the newest stable.
    version.set("1.8.0")
    // ktlint 1.x cannot PARSE this build script (it fails on
    // `runKtlintFormatOverKotlinScripts`, not on a style rule), so
    // linting .kts here would mean a permanently red task that says
    // nothing about the code. Kotlin SOURCE is still fully checked,
    // which is what 1.87 is for.
    filter {
        exclude { it.file.path.endsWith(".kts") }
    }
}

detekt {
    buildUponDefaultConfig = true
    config.setFrom(rootProject.file("config/detekt.yml"))
    // The generated build-info source set is not ours to style.
    source.setFrom("src/main/kotlin", "src/test/kotlin")
}

// detekt takes its JVM target from the toolchain (25), which its Kotlin
// cannot read (detekt 1.23.6 on Kotlin 1.9: "Invalid value (25) passed to
// --jvm-target"; 1.23.8 is on Kotlin 2.0, whose highest
// is 22); it analyses for the bytecode the build emits (above).
tasks.withType<io.gitlab.arturbosch.detekt.Detekt>().configureEach { jvmTarget = "17" }
tasks.withType<io.gitlab.arturbosch.detekt.DetektCreateBaselineTask>().configureEach { jvmTarget = "17" }

tasks.test {
    useJUnitPlatform()
    testLogging { events("passed", "failed", "skipped") }

    // A secret for ChildProgramTest: with none set, leaving them out proves nothing.
    environment("PROXIC_TEST_SECRET", "x")

    // ErrorRepliesTest (and SessionsOffLoopTest) read the server's
    // source text, so the text is an input: a changed comment or sentence
    // must run them again, never come back from the build cache.
    inputs.dir("src/main/kotlin").withPropertyName("serverSource").withPathSensitivity(PathSensitivity.RELATIVE)

    // Windows + Docker Desktop: Testcontainers probes the DEFAULT
    // named pipe, which Docker Desktop answers with an empty 400 stub
    // pointing at its CLI pipe. The probe therefore reports "no
    // Docker" on a machine whose engine is running fine, and the
    // database tests skip forever -- a permanent, silent skip, which
    // is the failure mode those tests exist to prevent.
    //
    // The engine lives on the desktop-linux context pipe. Guarded, so
    // Linux, CI, and anyone who sets DOCKER_HOST themselves are
    // untouched.
    // NOTE: do not add a File(...).exists() check on the pipe -- the
    // JVM reports false for a Windows named pipe that exists and
    // works, which silently disabled this whole block.
    if (System.getProperty("os.name").startsWith("Windows") &&
        System.getenv("DOCKER_HOST") == null
    ) {
        environment("DOCKER_HOST", "npipe:////./pipe/dockerDesktopLinuxEngine")
    }

    // docker-java negotiates API 1.32 by default. Docker Engine 29
    // refuses anything below 1.40 and answers 400 with an EMPTY,
    // Info-shaped body -- which Testcontainers reports as "could not
    // find a valid Docker environment", i.e. it looks like Docker is
    // missing when it is running and the CLI works fine.
    //
    // 1.44 is supported by every engine we target (Docker 25+).
    systemProperty("api.version", "1.44")

    // The Hall's measure (hall/HallMeasure.kt) runs only when
    // asked: -PmeasureHall=0,500,2000 (the numbers of finished games).
    project.findProperty("measureHall")?.let { systemProperty("proxic.measure.hall", it.toString()) }
    project.findProperty("measureHallNumbers")?.let { systemProperty("proxic.measure.hall.numbers", it.toString()) }
    // The server's time per board (match/board/BoardMeasure.kt), only
    // when asked: -PmeasureBoards=<a folder of Mechanics Lab traces>.
    project.findProperty("measureBoards")?.let { systemProperty("proxic.measure.boards", it.toString()) }

    // The suite runs in three parts (-PtestShard=1, 2 or 3; the owner's
    // choice, to save time), on two CI machines: part 1 on one, parts 2 and
    // 3 one after the other on the other. Split by package. Part 3 is
    // "everything NOT in parts 1 and 2", so a new package can never fall
    // between them. No property: the whole suite, as always.
    val shardOne = listOf("**/proxic/deck/**", "**/proxic/admin/**")
    val shardTwo = listOf("**/proxic/match/**", "**/proxic/room/**")
    when (project.findProperty("testShard")?.toString()) {
        "1" -> include(shardOne)
        "2" -> include(shardTwo)
        "3" -> exclude(shardOne + shardTwo)
        null -> Unit
        else -> throw GradleException("testShard is 1, 2 or 3")
    }
    // The local preflight (ci/run/preflight.mjs) runs the three parts
    // at once, as three Gradle runs of one checkout, after one run compiled
    // everything. Each part then needs its own results folders, or each run
    // would clear and overwrite the others' (-PtestResults=shard-1, ...). CI
    // does the same with -PtestResults=part-N, so its second part on a
    // machine cannot clear the first's.
    project.findProperty("testResults")?.toString()?.let { name ->
        require(Regex("[A-Za-z0-9-]+").matches(name)) { "testResults is a folder name" }
        binaryResultsDirectory.set(layout.buildDirectory.dir("test-results/$name/binary"))
        reports.junitXml.outputLocation.set(layout.buildDirectory.dir("test-results/$name"))
        reports.html.outputLocation.set(layout.buildDirectory.dir("reports/tests/$name"))
    }

    // The tests' temporary folders stay in the build folder, a folder for
    // each part, emptied before a run and removed after a green one. In the
    // system's own they were never removed (12,000 on the owner's PC).
    val scratch =
        layout.buildDirectory
            .dir("scratch/${project.findProperty("testResults") ?: "all"}")
            .get()
            .asFile
    systemProperty("java.io.tmpdir", scratch.path)
    doFirst {
        scratch.deleteRecursively()
        scratch.mkdirs()
    }
    doLast { scratch.deleteRecursively() }
}
