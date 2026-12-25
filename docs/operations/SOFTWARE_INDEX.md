# Software index

**The one place that lists every piece of software Proxic Arena uses**,
so nothing is lost again. Three platform audits on 2026-12-02 each found
something the one before had missed; this page holds what all three
found, and how to check each layer again.

**Last checked: 2026-12-02** (the third audit, against Maven Central, the
Gradle Plugin Portal, services.gradle.org, npm, nodejs.org, Adoptium,
Docker Hub, Alpine's package index, GitHub releases and the GitHub
Advisory Database).

**Kept in step with the code.** `scripts/check-software-index.py` (CI,
"Static analysis and unit tests"; AGENTS ENV-005) reads the versions set
in the code and fails if this page does not say the same. A version
change updates this page in the same commit. How the check reads the
tables is at the end.

How to read the tables:

- **Version we use** is what the code sets. Images also show the first
  12 characters of their digest (`@` `69c2a26e9894` means
  `sha256:69c2a26e9894...`).
- **Where it's set** names the file and the setting.
- **Shipped?** "Yes" means it is inside the image players are served
  (the server, the web pages, the rules engine, the operating system
  under them). "Build" means it only builds or checks the code. "Test"
  means it only runs in tests. "PC" means a developer's own computer.
- **Status:** *Current* (the newest stable), *Held* (on purpose, with the
  reason and what lifts it), *Waiting* (on someone else's release),
  *Behind* (no reason recorded: needs a decision), *Forge's* (chosen by
  the rules engine, not by us: AGENTS VEND rules), *Follows X* (comes with
  something else and moves with it).

---

## 1. The live server's operating system (runtime image)

The image players are served: `ghcr.io/rudeleft/proxic_arena`, built by
the `Dockerfile`'s `runtime` stage.

| Software | Version we use | Where it's set | Shipped? | Status |
| --- | --- | --- | --- | --- |
| Java runtime (Temurin JRE on Alpine) | `25.0.5.1_2-jre-alpine` @ `69c2a26e9894` | `Dockerfile` `runtime` stage, `eclipse-temurin` image | Yes | Current. Temurin 25.0.5.1+2 (2026-11-17), the newest Java 25. Java 25 is supported to 2033. |
| Alpine Linux | 3.24.4 | comes with the JRE image | Yes | Current. Supported to 2028-06-01. |
| Alpine's packages (55: OpenSSL 3.5.10, zlib 1.4, expat 2.11.0, BusyBox 1.37.0-r35 (Alpine's 2026-12-17 fix), musl 1.2.6, fontconfig, freetype, libpng, libjpeg-turbo, tzdata 2026f and the rest) | newest Alpine 3.24 builds at build time | `Dockerfile` `runtime` stage, `apk upgrade` (AGENTS ENV-003's exception) | Yes | Current: `ci/check-os-fixes.sh` fails CI if any is left `apk list --upgradable`. |
| WebP picture tools (`cwebp`, `dwebp`) | `1.6.0-r0` | `Dockerfile` `apk add` `libwebp-tools` | Yes | Current (libwebp 1.6.0). Since spec 0165 `dwebp` is required: every card picture is a WebP, and a server without it takes no deck with pictures (it logs an error at start). `cwebp` makes the table copies. |
| Java's own trusted certificates | the JRE's own list (2026-11-17) | comes with the JRE image | Yes | Follows the JRE. Java's mail and web connections trust this list, not Alpine's `ca-certificates`, so `apk upgrade` does not refresh it; a new JRE does. |

## 2. The database

| Software | Version we use | Where it's set | Shipped? | Status |
| --- | --- | --- | --- | --- |
| PostgreSQL (image) | `18.7-alpine` @ `0115267ab5a5` | `docker-compose.yml`, `docker-compose.dev.yml` and `server/src/test/kotlin/net/barnflix/proxic/TestPostgres.kt`: `postgres` image | Yes (it holds the players' data) | Held on 18 (owner decision 3, spec 0130: "the most recent version that is stable and supported"; 19.0 came out 2026-11-23 and has no bug-fix release yet). Lifts when PostgreSQL 19.1 is out; a major move is a runbook, `POSTGRES_18_UPGRADE.md`. |
| Alpine's packages in the database image (53) | as Docker built them on 2026-11-21 | comes with the image | Yes | **Waiting** on Docker's rebuild of the tag. 11 are behind Alpine 3.24 today: OpenSSL 3.5.9-r0 (3.5.10 has 10 more CVE fixes), libxml2 2.13.9-r2 (r5 has 13), zstd, BusyBox, apk-tools, libffi. None reachable here: the database is on the private Docker network without TLS, and we use no XML functions. We use the image as published (no `apk upgrade`). |
| gosu (inside the database image) | 1.20, built with Go 1.24.6 | comes with the image | Yes | **Waiting** on Docker. It only switches the database to its own user at start. Go 1.24 is no longer supported by the Go team (1.26 and 1.27 are), so an image scanner will list Go library CVEs against it. Nothing we can change. |
| Live Unraid database | 18.7 | the host's compose files | Yes | Current (moved 2026-12-02). |

## 3. The game server (Kotlin)

### Build tools

| Software | Version we use | Where it's set | Shipped? | Status |
| --- | --- | --- | --- | --- |
| Gradle (build tool) | `9.9.3` | `gradle/wrapper/gradle-wrapper.properties` `distributionUrl` | Build | Current. |
| Gradle download checksum | `4f2135b741f2` | `gradle/wrapper/gradle-wrapper.properties` `distributionSha256Sum` | Build | Matches services.gradle.org. The wrapper jar itself (`gradle/wrapper/gradle-wrapper.jar`) also matches Gradle's published 9.9.3 checksum. |
| Kotlin (compiler and Gradle plugin) | `2.0.21` | `build.gradle.kts` `org.jetbrains.kotlin.jvm` | Build | **Held** (owner decision 2, spec 0130): detekt has no stable release for newer Kotlin. Kotlin 2.5.0 is out (2026-12-02); JetBrains no longer fixes 2.0. Lifts when detekt 2.0 is stable (only 2.0.0-alpha.7 today). |
| Kotlin serialization plugin | `2.0.21` | `build.gradle.kts` `org.jetbrains.kotlin.plugin.serialization` | Build | Held, with Kotlin. |
| ktlint Gradle plugin | `14.2.0` | `build.gradle.kts` `org.jlleitschuh.gradle.ktlint` | Build | Current. |
| ktlint (Kotlin formatting check) | `1.8.0` | `server/build.gradle.kts` `ktlint.version` | Build | Current. It brings its own logback-core 1.3.16 (3 low advisories, never shipped; nothing for us to pin). |
| detekt (Kotlin code check) | `1.23.8` | `build.gradle.kts` `io.gitlab.arturbosch.detekt` | Build | Current stable. |
| Java the server is compiled with | `25` | `server/build.gradle.kts` `jvmToolchain` | Build | Current. |
| Java level of the server's compiled code | `17` | `server/build.gradle.kts` `jvmTarget` (Kotlin and detekt) and `options.release` (Java) | Build | **Held** (spec 0130 "Later"): Kotlin 2.0 cannot produce Java 25 code. Moves to 25 with Kotlin. |
| Java that Gradle itself runs on | `17.0.21.1_2-jdk-alpine` @ `c4ca466f9ff2` | `Dockerfile` `server` stage, `COPY --from=` `eclipse-temurin` image; CI `java-version` | Build | **Held** with Kotlin: Kotlin 2.0.21 cannot run inside Java 25. Java 17 is supported to 2029. |
| Server build image | `25.0.5.1_2-jdk-alpine` @ `22edbb102142` | `Dockerfile` `server` stage, `eclipse-temurin` image | Build | Current. |
| Kotlin compiler's own parts (compiler, daemon, scripting; also Gson 2.8.9 and trove4j in the Gradle plugin) | 2.0.21 | `server/gradle.lockfile` (the plugins' own parts are not locked: no buildscript lockfile) | Build | Follows Kotlin. |

### Libraries in the server (`/app/lib`, 64 jars)

Direct versions are in `gradle.properties`; the whole graph is locked in
`server/gradle.lockfile` (233 coordinates).

| Software | Version we use | Where it's set | Shipped? | Status |
| --- | --- | --- | --- | --- |
| Ktor (web server: pages, API, game sockets; 22 jars) | `3.2.4` | `gradle.properties` `ktorVersion` | Yes | **Held**: Ktor 3.3+ needs Kotlin 2.2 (spec 0130 step 4). 3.6.2 is newest. 3.2.4 is JetBrains' security back-port of the 3.2 line. Ktor lists its security fixes in its own tracker (YouTrack), not as GitHub advisories. Lifts with Kotlin. |
| Netty (network engine under Ktor; 14 jars) | `4.2.21.Final` | `gradle.properties` `nettyVersion` | Yes | Current. The two macOS-only `kqueue` jars ride along unused. |
| Kotlin standard library and reflection (at run time) | 2.1.21 | `server/gradle.lockfile`, through Ktor | Yes | Held, follows Ktor. |
| kotlinx-coroutines | 1.10.2 | `server/gradle.lockfile`, through Ktor | Yes | Held: 1.11 needs Kotlin 2.2. |
| kotlinx-serialization | 1.8.1 | `server/gradle.lockfile`, through Ktor | Yes | Held: 1.9+ needs Kotlin 2.2. |
| kotlinx-io | 0.7.0 | `server/gradle.lockfile`, through Ktor | Yes | Held: 0.8+ needs Kotlin 2.2. |
| Logback (the server's log) | `1.6.8` | `gradle.properties` `logbackVersion` | Yes | Current. |
| SLF4J API (logging interface) | `2.0.20` | `gradle.properties` `slf4jVersion` (a constraint) | Yes | Current. |
| Typesafe Config (Ktor's config reader; shipped but never loaded) | `1.4.10` | `gradle.properties` `typesafeConfigVersion` (a constraint) | Yes | Current. |
| Jansi (console colours) | `2.4.3` | `gradle.properties` `jansiVersion` (a constraint) | Yes | Current. |
| HikariCP (database connection pool) | `7.1.0` | `gradle.properties` `hikariVersion` | Yes | Current. |
| PostgreSQL JDBC driver | `42.7.15` | `gradle.properties` `postgresVersion` | Yes | Current. Brings checker-qual 3.55.1 (newest 3.x; 4.5.0 is a new major, follows the driver). |
| Flyway (database changes; core, PostgreSQL, CockroachDB jars) | `13.13.0` | `gradle.properties` `flywayVersion` | Yes | Current. |
| BouncyCastle (password hashing) | `1.87` | `gradle.properties` `bouncycastleVersion` | Yes | Current. |
| Angus Mail (invitation and reset emails; with Jakarta Mail 2.1.5, Activation 2.1.4) | `2.0.5` | `gradle.properties` `angusMailVersion` | Yes | Current. |
| JetBrains annotations | 23.0.0 | `server/gradle.lockfile`, through Kotlin | Yes | Follows Kotlin (26.1.0 exists; markers only, no code runs). |
| alpn-api | 1.1.3.v20160715 | `server/gradle.lockfile`, through Ktor | Yes | The last one ever made; unused on Java 9+. |

### Server tests

| Software | Version we use | Where it's set | Shipped? | Status |
| --- | --- | --- | --- | --- |
| JUnit Jupiter (and platform launcher 1.14.5) | `5.14.5` | `gradle.properties` `junitVersion` | Test | **Held**: JUnit 6 needs Kotlin 2.2 (spec 0130 step 6). Lifts with Kotlin. |
| Testcontainers (real PostgreSQL in Docker for tests) | `2.0.5` | `gradle.properties` `testcontainersVersion` | Test | Current. |
| Ryuk (Testcontainers' clean-up container, `testcontainers/ryuk`) | 0.14.0, by tag | chosen by Testcontainers 2.0.5 | Test | Current (newest). Pulled by tag, not digest: Testcontainers picks it. |
| Docker API version the tests ask for | 1.44 | `server/build.gradle.kts` `api.version` | Test | 1.44 is the oldest API Docker 29 still accepts. |
| Test-only libraries through Testcontainers and Ktor's test host (docker-java 3.7.1, Jackson annotations 2.20, commons-compress 1.28.0, commons-io 2.20.0, commons-lang3 3.18.0, httpclient 4.5.13, JNA 5.18.1, byte-buddy 1.10.9 and others) | as locked | `server/gradle.lockfile` | Test | Follow their parents. Several are old (byte-buddy is from 2020); none has an advisory. |

## 4. The rules engine (Forge worker)

The worker is one jar, `/app/forge/forge-worker.jar`, with Forge and its
libraries packed inside it, plus Forge's data files in `/app/forge/res`.

| Software | Version we use | Where it's set | Shipped? | Status |
| --- | --- | --- | --- | --- |
| Forge (the rules engine) | `forge-2.0.16` | `forge-pin.properties` `forge.release` | Yes | Current (the newest release, 2026-11-11). Moves only by owner decision (AGENTS VEND-005); `forge-watch.yml` opens an issue when Forge releases. |
| Forge commit | `583714b8bfbd` | `forge-pin.properties` `forge.commit` | Yes | The image build refuses any other commit. |
| Forge's Maven version | `2.0.16` | `forge-pin.properties` `forge.maven.version` | Yes | With the pin. |
| Forge patches | `2` | `forge_patches/` `forge_patches` | Yes | Owner-approved (VEND-002): 0001 (a leyline's last known state), 0003 (a declined attack or block tax is refunded). |
| Gson (the worker's message format) | `2.15.0` | `forge-worker/pom.xml` `gson` | Yes | Current. |
| Java level of the worker's compiled code | `25` | `forge-worker/pom.xml` `maven.compiler.release` | Yes | Current. Forge's own jars stay Java 17 code. |
| Worker build image (Maven 3.10.2, Temurin 25.0.5.1+2, Ubuntu 26.04, git 2.53.0) | `3.10.2-eclipse-temurin-25` @ `b4410cb65ff3` | `Dockerfile` `worker` stage, `maven` image | Build | Current. |
| maven-surefire-plugin (runs the worker's tests) | `3.6.1` | `forge-worker/pom.xml` `maven-surefire-plugin` | Build | Current. |
| maven-shade-plugin (packs the worker jar) | `3.6.2` | `forge-worker/pom.xml` `maven-shade-plugin` | Build | Current. |
| properties-maven-plugin (reads the Forge pin) | `1.4.0` | `forge-worker/pom.xml` `properties-maven-plugin` | Build | Current. |
| Maven's built-in plugins (compiler 3.16.0, jar 3.5.1, resources 3.5.0, install 3.2.0) | Maven 3.10.2's defaults | the Maven image | Build | Current (the newest of each 3.x). |
| JUnit Jupiter (worker tests) | `5.14.5` | `forge-worker/pom.xml` `junit-jupiter` | Test | Held with the server's JUnit. |
| Forge's own build plugins (compiler 3.8.1, checkstyle 10.18.2 and others, used when the image builds Forge) | Forge's | Forge's `pom.xml` | Build | Forge's. |
| **Guava** (inside the worker jar, from forge-core) | 33.3.1-android (2024) | Forge's `forge-core/pom.xml` | Yes | Forge's. **Has a high-rated advisory, GHSA-xxph-c9ww-hj94** (fixed in 33.7.2). Not reachable: it needs Java-serialized input, and the worker reads only JSON. Report only (VEND rules). |
| Other libraries inside the worker jar: commons-lang3 3.18.0, commons-text 1.12.0, commons-math3 3.6.1, rssreader 3.8.2, tinylog 2.7.0 (with SLF4J API 2.0.11), Sentry 8.21.1 (never started, sends nothing), jgrapht 1.5.2, jheaps 0.14, apfloat 1.10.1, failureaccess 1.0.2, and annotation jars (jsr305, j2objc, checker-qual 3.43.0, error_prone 2.50.0) | Forge's | Forge's `pom.xml` files | Yes | Forge's. All behind their newest; none has an advisory. Forge's own `master` has not moved them. |
| Forge's data files (`/app/forge/res`: card scripts, editions, tokens; also Forge's fonts, music and sounds the server never uses) | 479 MB, with the pin | `Dockerfile` `worker` stage | Yes | Forge's. |

## 5. The web pages

### Shipped to players

| Software | Version we use | Where it's set | Shipped? | Status |
| --- | --- | --- | --- | --- |
| React | `19.3.1` | `frontend/package.json` `react` | Yes | Current. |
| React DOM | `19.3.1` | `frontend/package.json` `react-dom` | Yes | Current. |
| React Router (page addresses) | `8.5.3` | `frontend/package.json` `react-router` | Yes | Current. Brings `@remix-run/route-pattern` 0.22.1 (1.0.0 exists; React Router asks for 0.22) and `cookie-es` 3.1.1. |
| html-to-image (page parts as pictures) | `1.11.13` | `frontend/package.json` `html-to-image` | Yes | Current. |
| Barlow Condensed (the display font; 10 files) | Google Fonts' files | `frontend/src/assets/fonts/`, licence `OFL-barlow.txt` | Yes | Stored in the repository; Barlow has not changed since 2017. |
| Card-title font (Beleren 2016 Bold, `card-title.woff2`) | the owner's file | `frontend/src/assets/fonts/` | Yes | The owner's choice (spec 0032), with Wizards of the Coast's notice kept inside it. |
| Mana symbol pictures (68) | copied from the Proxic Deck Builder | `frontend/src/assets/mana/` | Yes | Ours. |

### Building and checking the pages

| Software | Version we use | Where it's set | Shipped? | Status |
| --- | --- | --- | --- | --- |
| Node.js (builds the pages; runs the checks) | `24.23.0` | `.nvmrc`, CI `node-version` | Build | **Held** on 24 (owner decision 5). Node 24 is in maintenance to 2028-04-30; Node 26 is the active LTS. |
| Node build image (with npm 11.21.3) | `24.23.0-alpine` @ `da569d43a16b` | `Dockerfile` `frontend` stage, `node` image | Build | Current. |
| Vite (builds and bundles the pages) | `8.4.1` | `frontend/package.json` `vite` | Build | Current. Brings Rolldown 1.3.4 (1.4.0 exists; Vite 8.4.1 asks for 1.3), lightningcss and PostCSS. |
| @vitejs/plugin-react | `6.3.1` | `frontend/package.json` `@vitejs/plugin-react` | Build | Current. |
| TypeScript | `5.9.3` | `frontend/package.json` `typescript` | Build | **Held** on 5.9 (owner decision 4). 7.0.2 is newest; typescript-eslint 8.74.0 also accepts only TypeScript below 6.1. |
| @types/node | `24.19.4` | `frontend/package.json` `@types/node` | Build | Held: matches Node 24. |
| @types/react | `19.3.3` | `frontend/package.json` `@types/react` | Build | Current. |
| @types/react-dom | `19.3.0` | `frontend/package.json` `@types/react-dom` | Build | Current. |
| ESLint | `10.16.0` | `frontend/package.json` `eslint` | Build | Current. |
| @eslint/js | `10.0.1` | `frontend/package.json` `@eslint/js` | Build | Current. |
| typescript-eslint | `8.74.0` | `frontend/package.json` `typescript-eslint` | Build | Current. |
| eslint-plugin-react-hooks | `7.1.1` | `frontend/package.json` `eslint-plugin-react-hooks` | Build | Current; two rules only (owner, spec 0131). Brings Babel 7.29.17 (Babel 8 exists; the plugin takes 7). |
| Prettier (formatting) | `3.10.1` | `frontend/package.json` `prettier` | Build | Current. |
| Vitest (page unit tests) | `5.1.2` | `frontend/package.json` `vitest` | Test | Current. |
| jsdom (fake browser for unit tests) | `31.0.1` | `frontend/package.json` `jsdom` | Test | Current. |
| @testing-library/react | `16.3.3` | `frontend/package.json` `@testing-library/react` | Test | Current. |
| @testing-library/dom | `10.4.2` | `frontend/package.json` `@testing-library/dom` | Test | Current. |
| Playwright (drives real browsers) | `1.64.1` | `frontend/package.json` `@playwright/test` | Test | **Held**: 1.65.x's Firefox crashes our pages in CI on Linux (spec 0130, step 1 follow-up). 1.65.2 (2026-12-01) ships the same Firefox (159, rev 1572) and was tried on CI 2026-12-02 (owner, by prompt): same crash (spec 0130, step 8e). Lifts with a Playwright whose Firefox passes the "Other engines" job. The weekly version watch opens an issue for any Playwright newer than 1.65.2 (`scripts/version-watch.py` `PLAYWRIGHT_TRIED`; raise it after each refused trial). |
| Playwright's browsers | Chromium 156, Firefox 157, WebKit 27.2 | follow Playwright | Test | Held with Playwright. **Behind the browsers players use**: Chrome is at 159 and Firefox at 161 today, and AGENTS UI-007 supports each one's current and previous version, so CI's Chromium and Firefox are older than any supported version. 1.65.2 would bring Chromium 159 (Firefox still 159). |
| The rest of `frontend/package-lock.json` (229 packages) | as locked | `frontend/package-lock.json` | mostly Build | Follow their parents. `npm audit`: 0. |

## 6. CI (GitHub Actions)

Workflows: `.github/workflows/ci.yml` (every push),
`.github/workflows/release.yml` (a published release: moves `latest`, spec 0146),
`.github/workflows/forge-watch.yml` (Mondays: is there a newer Forge?),
`.github/workflows/scryfall-weekly.yml` (Mondays: does Scryfall use a word
Arena doesn't know? Spec 0268) and
`.github/workflows/version-watch.yml` (Mondays: has a pinned image been
rebuilt or got a newer tag, or is there a newer Playwright? See "How to
check each layer for updates").
Actions are pinned by exact tag, not by commit.

| Software | Version we use | Where it's set | Shipped? | Status |
| --- | --- | --- | --- | --- |
| Runner machine | `ubuntu-26.04` | every workflow, `runs-on` | Build | Current. GitHub rolls new builds of it out gradually, so two jobs of one run can sit on different builds (seen 2026-12-02: 20261122.9 and 20261129.15). |
| actions/checkout | `v7.0.1` | `actions/checkout` | Build | Current. |
| actions/setup-java | `v6.3.0` | `actions/setup-java` | Build | Current. |
| actions/setup-node | `v7.2.0` | `actions/setup-node` | Build | Current. |
| actions/cache (and its `restore` and `save` halves) | `v6.1.0` | `actions/cache`, `actions/cache/restore`, `actions/cache/save` | Build | Current. The browser's system packages are restored and saved in two steps (`ci/browser-deps.sh`), so a job that later runs out of time still keeps them. |
| actions/upload-artifact | `v7.0.2` | `actions/upload-artifact` | Build | Current. |
| actions/download-artifact | `v8.0.2` | `actions/download-artifact` | Build | Current. |
| docker/setup-buildx-action | `v4.4.1` | `docker/setup-buildx-action` | Build | Current. |
| docker/build-push-action | `v7.4.0` | `docker/build-push-action` | Build | Current. |
| Java in CI | `25`, `17` | `ci.yml` `java-version` | Build | Major only: setup-java takes the runner's cached Temurin (25.0.5.1+2 and 17.0.21.1+2 today). |
| Node in CI | `24.23.0` | `ci.yml` `node-version` | Build | Held on 24 (above). |
| Python 3 (runs `scripts/` and `ci/` checks; standard library only) | the runner's, 3.14.4 | not set | Build | Unpinned on purpose: every script uses only Python's own library. |
| `webp` (apt, for the server's picture tests) | the runner's, 1.5.0 | `ci.yml` `apt-get install webp` | Test | Unpinned. Older than the image's libwebp 1.6.0; the browser tests use the image, so 1.6.0 is still tested end to end. |
| Playwright's system libraries and fonts | Ubuntu's | `ci/browser-deps.sh` (`npx playwright install-deps`, the packages cached between runs) | Test | Unpinned (Ubuntu's packages). |
| Docker Engine, Compose, Buildx | the runner's (29.4.2, 5.1.3, 0.39.1 on 20261122.9) | not set | Build | Follow the runner. |
| BuildKit (`moby/buildkit:buildx-stable-1`) | floating tag | setup-buildx-action's default | Build | Floating by design of the action. |
| GitHub CLI (`gh`, the Forge and version watches) | the runner's | not set | Build | Follows the runner. |

## 7. Deployment (Unraid and other compose files)

| Software | Version we use | Where it's set | Shipped? | Status |
| --- | --- | --- | --- | --- |
| Our app image | `latest` | `docker-compose.yml` and `docker-compose.ci.yml` (default), `ghcr.io/rudeleft/proxic_arena` | Yes | Floating on purpose: `latest` moves only when a release is published (`.github/workflows/release.yml`, spec 0146 "Releases only"), to the image CI tested on that release's commit; every fully green push to main moves `main` and `<sha>` instead. |
| Folder-owner helper (`init-data`, Unraid only) | `3.24.4` @ `f59abe656b69` | `docker-compose.unraid.yml` `alpine` image | Yes (runs on the host at each start) | Current tag and digest. Docker rebuilds `alpine` only at point releases, so its own packages lag Alpine's fixes (it only runs `chown`, then stops). |
| Cloudflare tunnel (optional, profile `edge`, not used live) | `2026.11.2` @ `55c7e3e8d89d` | `docker-compose.yml` `cloudflare/cloudflared` image | No | Current. The live tunnel runs outside this stack, on the host. |
| Local stacks (a, the owner's, on 8080, `docker-compose.local.yml`; test stacks b-z on 8081 up, `ci/test-stack.sh`, the same `docker-compose.ci.yml` as GitHub's, spec 0280) | built from the tree | `docker-compose.local.yml`, `docker-compose.ci.yml` | PC | Built locally (`proxic-arena-local`). |
| Unraid and its Docker Compose Manager plugin | the host's | not in the repository | Yes (the host) | Not checkable from here; `UNRAID_INSTALL.md` was verified on Unraid 6.12/7.x. |
| Email (SMTP), Discord and Cloudflare (DNS, tunnel) | services, not software we version | Admin's Email Account tab and Discord box (or `.env`, `PROXIC_SMTP_*`, `PROXIC_DISCORD_*`) | Yes | Outside services. |

## 8. Scripts and tools in the repository

| Software | Version we use | Where it's set | Shipped? | Status |
| --- | --- | --- | --- | --- |
| Python scripts (`scripts/*.py`, `ci/*.py`) | any Python 3 with its standard library | run with `python -I` | Build | No third-party modules (checked 2026-12-02). |
| Node scripts (`ci/*.mjs`, `scripts/*.mjs`) | Node 24 | | Build | Node's own modules, plus the project's TypeScript and Playwright. |
| `scripts/run-production-check.ps1` | PowerShell 7 | | PC | |
| `scripts/unraid-setup.sh` | the host's shell | | Host | Uses `openssl` if the host has it. |
| Phase 0A harnesses (`spikes/forge-phase0a/*/pom.xml`: shade 3.5.3, Java 17) | historical | `spikes/` | No | Not built by anything; kept as evidence. Only the folder's `forge-upstream` path is still used, as where local tools look for Forge's files. |

## 9. A developer's PC

Read-only facts about the owner's PC on 2026-12-02; installing is the
owner's call. Nothing here ships.

| Software | Version on the PC | Newest | Note |
| --- | --- | --- | --- |
| Java 25 (local JDK, for the server toolchain and the worker) | 25.0.5.1+2 | 25.0.5.1+2 | In `local/jdk/` (git-ignored); point `JAVA_HOME_25_X64` at it. |
| Java 17 (Gradle runs on it; `JAVA_HOME`) | 17.0.20.1 | 17.0.21.1 | One security update behind. |
| Maven | 3.9.16 | 3.10.2 | A 3.9 still builds the worker. |
| Node.js / npm | 24.21.0 / 11.19.0 | 24.23.0 / 11.21.3 | **Misses two Node security releases** (24.22.1, 24.22.3). |
| Python | 3.14.6 | 3.14.10 | |
| Docker Desktop (engine, Compose, Buildx) | 29.9.3, 5.7.1, 0.38.1 | 29.10.1, 5.8.1, 0.39.1 | |
| Git / GitHub CLI | 2.55.0 / 2.102.0 | 2.56.1 / 2.106.0 | |
| Browser for local browser tests | Microsoft Edge 158 | (Chrome 159 is current) | `PROXIC_E2E_CHANNEL` defaults to `msedge`; updates itself. |
| Local Forge checkout (`spikes/forge-phase0a/forge-upstream`) | forge-2.0.15 | forge-2.0.16 | The main checkout's copy is one release behind the pin, so `scripts/check-integrity.py` reports it; `local/forge-2.0.16-src` is the 2.0.16 copy. |

---

## Deliberate holds, and what lifts them

| Hold | Why | What lifts it |
| --- | --- | --- |
| Kotlin 2.0.21 (and with it: Ktor 3.2.4, kotlinx, Kotlin stdlib 2.1.21, JUnit 5, the server's Java 17 code level, Gradle on Java 17) | Owner decision 2 (spec 0130): detekt 1.23.8, the newest stable, reads only Kotlin 2.0; JetBrains no longer fixes Kotlin 2.0. | A stable detekt for newer Kotlin (2.0.0-alpha.7 on 2026-11-29). Then all of it moves together, with the proof spec 0130 describes. |
| PostgreSQL 18.7 (not 19) | Owner decision 3: the newest that is stable and supported; 19 has no bug-fix release. | PostgreSQL 19.1, then a runbook like `POSTGRES_18_UPGRADE.md`. |
| Node 24 | Owner decision 5. | The owner's word. |
| TypeScript 5.9 | Owner decision 4; typescript-eslint also stops below 6.1. | The owner's word and a typescript-eslint for the newer TypeScript. |
| Playwright 1.64.1 | 1.65.x's Firefox crashes our pages in CI; 1.65.2 tried 2026-12-02, same crash (CI run 47018973597, spec 0130 step 8e). Its cost: CI tests older browsers than players use (above). | A Playwright whose Firefox passes the "Other engines" job. |
| The database image's packages | We use Docker's image as published. | Docker rebuilding `postgres:18.7-alpine`, then its new digest here. |
| Guava and Forge's other libraries | Forge's choice (VEND rules). | A Forge release that moves them, taken by owner decision. |

## How to check each layer for updates

**Every week, by itself:** `.github/workflows/version-watch.yml`
(`scripts/version-watch.py`, Mondays) does part of steps 1 and 5 below
and opens one GitHub issue per new thing it finds: an image pinned by
digest (the `Dockerfile`, every `docker-compose*.yml`) whose tag now
points at a new build; a newer tag of the same variant and major version
for those images (Temurin 25.0.x, Node 24.x, PostgreSQL 18.x and the
rest); and an `@playwright/test` newer than our pin and the last one
tried, with the Firefox build it ships. Each is reported once (an issue
with that title, open or closed, is enough). It does not cover the
images' packages, the libraries, the Actions or Java: those stay manual.
To test it: run the workflow by hand with its `image` or `playwright`
input (a fake old digest or version).

Run these from the repository folder. None of them installs or changes
anything; the image ones need an image built on a local stack
(`bash ci/local-stack-b.sh`, port 8081).

1. **Base images.** For each image in the `Dockerfile` and the compose
   files, compare our digest with what the tag points at now:
   `docker buildx imagetools inspect postgres:18.7-alpine | head -3`, or
   Docker Hub's `https://hub.docker.com/v2/repositories/library/<name>/tags/<tag>`
   (`digest`, `last_updated`). A newer tag (Temurin patch, Node patch)
   is on the same page's tag list.
2. **Operating-system packages in the images.** A current digest is not
   current packages:
   `docker run --rm -u root --entrypoint sh <image> -c 'apk update -q; apk list --upgradable'`
   (empty means current), or `sh ci/check-os-fixes.sh <image>`. To see
   what a fix is for, Alpine's security database
   (`https://secdb.alpinelinux.org/v3.24/main.json`). Also look for
   programs that are not Alpine packages: `ls /usr/local/bin` (in the
   database image that found gosu and its Go version, `gosu --version`).
3. **The server's libraries.** What ships:
   `docker run --rm --entrypoint ls <image> /app/lib`. What is locked:
   `server/gradle.lockfile`. Newest of each: Maven Central's
   `https://repo1.maven.org/maven2/<group path>/<artifact>/maven-metadata.xml`
   (Gradle plugins: `https://plugins.gradle.org/m2/...`). Gradle itself:
   `https://services.gradle.org/versions/current`. The plugins' own
   parts: `./gradlew --offline buildEnvironment`.
4. **The rules engine's libraries.** Copy the jar out
   (`docker run --rm --entrypoint cat <image> /app/forge/forge-worker.jar > worker.jar`)
   and list each library's `pom.properties`:
   `unzip -l worker.jar | grep pom.properties`, then
   `unzip -p worker.jar <path>`. Libraries without one (Sentry, tinylog,
   rssreader, jheaps) are named in Forge's `pom.xml` files.
   Forge's newest release:
   `gh api repos/Card-Forge/forge/releases/latest --jq .tag_name`.
5. **The web pages.** In `frontend/`: `npm view <package> version` for
   each entry in `package.json`, `npm audit --package-lock-only`, and
   `npm outdated` (needs `npm ci` first). Node: `https://nodejs.org/dist/index.json`
   (it marks security releases). Playwright's browsers:
   `node_modules/playwright-core/browsers.json`; the browsers players use:
   Chrome's `https://versionhistory.googleapis.com/v1/chrome/platforms/win/channels/stable/versions`
   and Firefox's `https://product-details.mozilla.org/1.0/firefox_versions.json`.
6. **CI.** `gh api repos/<owner>/<action>/releases/latest --jq .tag_name`
   for each `uses:`; the runner build and its tools are in each job's
   "Set up job" log (`gh run view <id> --log`).
7. **Security advisories.** `gh api "advisories?ecosystem=maven&affects=<group>:<artifact>@<version>"`
   (`ecosystem=npm` for pages). Ktor also lists fixes in its own
   tracker (YouTrack) and release notes, not only as advisories.
8. **Java.** Adoptium:
   `https://api.adoptium.net/v3/assets/latest/25/hotspot?image_type=jre&os=alpine-linux&architecture=x64`.

## How the check reads this page

`scripts/check-software-index.py` reads the versions from the code:
`gradle.properties`; the plugins in `build.gradle.kts`; the server's
toolchain, code level and ktlint in `server/build.gradle.kts`; the
Gradle wrapper; `frontend/package.json` (`dependencies`,
`devDependencies`, `engines`); `.nvmrc`; every image in the
`Dockerfile`, the compose files and `TestPostgres.kt`, with its digest;
the `Dockerfile`'s pinned `apk` package; `forge-worker/pom.xml`;
`forge-pin.properties`'s Forge lines; and in the workflows every `uses:`,
`runs-on`, `java-version` and `node-version`.

For each one it needs a row here whose **Where it's set** cell names that
setting in backticks (`ktorVersion`, `react-router`, `postgres`,
`actions/checkout`, ...) and whose **Version we use** cell holds the same
value in backticks (a digest as its first 12 characters). It also fails
when such a row's version cell holds a backticked value the code does not
set, so an old version cannot linger. Our own release number
(`VERSION`; spec 0152 moved it out of `forge-pin.properties`) is not listed: it
changes with every release. Versions in the code that the check does not
read (the lockfiles' transitive versions, CI's unpinned tools) are kept
here by hand at each audit.

```text
python -I scripts/check-software-index.py              check the tree
python -I scripts/check-software-index.py --self-test  the check's own cases
```
