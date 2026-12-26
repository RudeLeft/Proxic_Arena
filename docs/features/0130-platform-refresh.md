# 0130 — Platform refresh: every library, tool and base image brought current

**Status:** **Approved by the owner 2026-12-01 (by prompt)**; steps 1-7 and 3b built 2026-12-01 (As built, at the end; step 7 held `eslint-plugin-react-hooks` at 5.2.0 for an owner decision, decided 2026-12-02: 7.1.1 with the two rules 5.x had, spec 0131). Step 8 built 2026-12-02 (Vite 8, ESLint 10, jsdom 31; Playwright stays 1.64.1; 1.65.2 tried on CI 2026-12-02, same Firefox crash, step 8e). Step 9 built 2026-12-02 (GitHub Actions; a retry for pulling the candidate image; its proof is CI's run of the pushed commit). Step 10 built and rehearsed 2026-12-02 (PostgreSQL 18.7; the Unraid runbook `docs/operations/POSTGRES_18_UPGRADE.md`, rehearsed with its rollback on stack B); the live move waits for the owner *(2026-12-06, a documentation check: the live move was done with the owner 2026-12-02, 60e00fdc, "The live move" at the end of step 10)*. Then the server's Java 25 bytecode (Later, below the steps), one at a time. *(2026-12-22, a documentation check: released in 1.79.0, its two audit follow-ups in 1.80.0 (ROADMAP).)*

**Owner decisions** (2026-12-01, by prompt), verbatim as given:

1. **Java 25.**
2. **Kotlin 2.0.x for now** (detekt has no stable release for newer Kotlin; move to the newest Kotlin when detekt ships a stable one).
3. **PostgreSQL 18.7 at the end.** The owner's rule for the whole refresh: "the most recent version of software that is stable and supported".
4. **TypeScript 5.9.x.**
5. **Node stays 24.**
6. **Downloads are approved for this refresh only, from official sources:** JDK (Adoptium), Gradle distributions (services.gradle.org), Maven Central, npm, Playwright browsers, Docker Hub base images. Nothing else may be downloaded or installed (no global npm, no pip, no npx-fetched tools, no system installs).

## Why

Two ROADMAP rows, both from the owner 2026-11-26 and planned for Phase 14, moved forward by the owner 2026-12-01 to before Phase 12:

- **Platform refresh** — the big moves, each tested on its own: Java 17 to the current long-term version, Ktor 2 to 3 with Kotlin 2 and Gradle 9, React 18 to 19; then every smaller library and base image brought current.
- **PostgreSQL 19** — the database moved off 16 with a tested backup and restore of the Unraid data first. The owner's target is now **PostgreSQL 18.7** (decision 3: the newest that is stable and supported; 19 has no bug-fix release yet).

Nothing a player sees. AGENTS "Current work" lets a dependency refresh go without a spec; this one has a spec because it is ten steps, several of them majors with known breaking changes, and the order and each step's proof are worth agreeing once.

## What a player notices

Nothing. Every step's proof includes one real-click game on the local stack (AGENTS TEST-011), so "nothing" is checked, not assumed.

## The ten steps, in order

Each step is its own commit (or commits), with all local gates PASS, the image built and one real-click game played on the second local stack (port 8081) before the next step starts. A step that needs an owner decision stops and asks (ESC-001).

| # | Step | Proof |
| --- | --- | --- |
| 1 | **Patch and minor updates, no majors.** Server libraries within their lines, the worker's test library, the frontend's tools and libraries within their majors, Node 24's newest release, Temurin 17's newest patch, the other base images' newest patch. Prettier's formatting changes in their own commit. | Gates; image on stack B; `match.spec.ts`. |
| 2 | **Java 25**: Temurin 25 images, CI `setup-java`, the Gradle toolchain. The worker's bytecode stays `release 17` unless something needs more. | Gates on 25; the worker plays a game (`scripts/play-a-game.py`); image on stack B; a real-click game. |
| 3 | **Kotlin 2.0.x + ktlint-gradle + detekt 1.23.8, on Gradle 8.14.x**, still Ktor 2. | ktlint and detekt clean with no new suppressions; gates; a real-click game. |
| 3b | **The worker's bytecode to Java 25** (owner 2026-12-01, by prompt: "Worker now, server later"): `forge-worker/pom.xml` `maven.compiler.release` 17 → 25. Forge 2.0.16's own jars stay release 17. No worker code changes in this step; from here on the worker MAY use Java 25 language features. Everything that runs the worker jar must be Java 25 (it already is in the image and CI's Lab jobs; developers' Lab scripts need a Java 25 `java`). | The jar's own classes are class-file major version 69; gates; every Lab scenario CI plays on Java 25 (+ `check-token-speed`); image on stack B; a real-click game. |
| 4 | **Ktor 3** (the newest 3.x that works with Kotlin 2.0.x) + Netty 4.2 + kotlinx. Ktor 3 limits a multipart upload to 50 MiB by default; our deck limit is 150 MB (`PackageLimits.MAX_ARCHIVE_BYTES`), so `DeckRoutes.kt`'s `receiveMultipart` sets `formFieldLimit` from it. | A test that sends a 50-150 MB package and is accepted (and fails without `formFieldLimit`); WebSocket and deck routes green; a real-click game. |
| 5 | **Gradle 9.x.** | Gates; lockfile rewritten; CI's server shards green. |
| 6 | **Flyway, HikariCP, Testcontainers 2** (the newest stable of each). | Every migration from empty on a clean database; database tests green; a real-click game. |
| 7 | **React 19** + `@types/react`/`@types/react-dom` + Testing Library + `eslint-plugin-react-hooks`. | `e2e/speed-kit.ts` and `tools/measure/timeline-probe.ts` (they walk React's fibers) re-proved to measure, not to read nothing; `fixes0096.test.tsx`; the full vitest suite; a real-click game. |
| 8 | **Vite 8 + `@vitejs/plugin-react`**, then **ESLint 10**, **TypeScript 5.9** (if step 1 did not already), **jsdom**, each pushed separately. | `earlyFiles()` and `early.test.ts` re-proved (the built file names the early loader reads); the loading measure; a real-click game. |
| 9 | **GitHub Actions majors** (checkout, setup-java, setup-node, cache, upload/download-artifact, docker actions). | A full CI run green on the pushed commit. |
| 10 | **PostgreSQL 18.7**, last. A written and rehearsed Unraid backup and restore runbook in `docs/operations/` first; the image's data path changes from 18 on (`/var/lib/postgresql`, not `/var/lib/postgresql/data`), so the Unraid volume mapping changes with it. The owner is present for the live move. | The runbook rehearsed on a copy of real data (dump, restore on 18.7, row counts match); every suite green on 18.7; the live move with the owner. |

**Later, not one of the ten: the server's bytecode to Java 25** (owner 2026-12-01, "Worker now, server later"). The server stays Java 17 bytecode (`server/build.gradle.kts`: Kotlin `jvmTarget` and Java `release`) because Kotlin 2.0.x, the newest detekt 1.23.8 can analyse, emits at most Java 22 bytecode. When detekt has a stable release for Kotlin 2.3+ (the first Kotlin that targets Java 25), Kotlin moves up (owner decision 2) and the server's `jvmTarget`, Java `release` and detekt `jvmTarget` go to 25 together, with the same proof as a step (gates, image on stack B, a real-click game).

## Rules and boundaries

- AGENTS ENV-003: every version exact, every base image by digest, each checked against its official registry when chosen.
- The server's dependency lock (`server/gradle.lockfile`) is rewritten with `--write-locks` whenever a version changes, and committed with it.
- No major version in step 1. A minor that changes our code or config (a removed API, a new default we rely on) is held to the step that owns that area, and said so.
- VEND-005 is untouched: Forge's pin does not move in this spec.

## Acceptance tests

Per step, the Proof column above. For the whole spec: every step's As built entry filled in with the versions moved (old → new), what was held and why, the gates, and the real-click result.

## As built

### Step 1 — patch and minor updates (2026-12-01)

Versions checked against Maven Central, the Gradle Plugin Portal, npm, nodejs.org, Adoptium and Docker Hub on 2026-12-01 (RUN).

**Server** (`gradle.properties`, `build.gradle.kts`, lock rewritten):

| | Old | New |
| --- | --- | --- |
| Kotlin (and the serialization plugin) | 1.9.24 | 1.9.25 |
| PostgreSQL JDBC driver | 42.7.14 | 42.7.15 |
| Logback | 1.5.38 | 1.6.8 |
| JUnit Jupiter | 5.10.2 | 5.14.5 |
| Netty (BOM) | 4.1.139.Final | 4.1.141.Final |
| Testcontainers | 1.21.3 | 1.21.4 |
| BouncyCastle | 1.86 | 1.87 |
| Angus Mail | 2.0.3 | 2.0.5 |
| `kotlinxSerializationVersion` pin | 1.6.3 | removed (declared in `gradle.properties`, read by nothing) |

JUnit 5.14 needed one line: the first server run failed every test at discovery ("OutputDirectoryCreator not available; probably due to unaligned versions of the junit-platform-engine and junit-platform-launcher jars", RUN), because Gradle 8 supplies its own older launcher. `server/build.gradle.kts` now declares `junit-platform-launcher` at the matching 1.14.5 (`testRuntimeOnly`), as Gradle's own JUnit guidance says.

Logback 1.6.0 only removed deprecated members (its `release_1.6.0.txt`); none is used here (`logback.xml`, `RecentLogLines`, two tests that read `ListAppender`), and it still runs on Java 11+ with SLF4J 2.0.

**Worker** (`forge-worker/pom.xml`): JUnit Jupiter 5.10.2 → 5.14.5. The Maven plugins (surefire 3.2.5, shade 3.5.3, properties 1.2.1) are already the newest of their lines.

**Frontend** (`package.json`, exact pins; `npm audit fix` moved two transitive packages, cross-spawn 7.0.6 → 7.1.2 and ws 8.22.0 → 8.23.1, for GHSA-ghv9-86vm-4v8m and GHSA-37g9-w4hg-h9qr; `npm audit` now finds 0):

| | Old | New |
| --- | --- | --- |
| @playwright/test | 1.64.1 | 1.65.2 |
| vitest | 5.0.5 | 5.1.2 |
| prettier | 3.3.3 | 3.10.1 (its formatting in its own commit) |
| pixi.js | 8.22.0 | 8.23.0 |
| react-router-dom | 7.18.4 | 7.18.7 |
| typescript-eslint | 8.72.0 | 8.74.0 |
| @testing-library/react | 16.0.1 | 16.3.3 |
| @testing-library/dom | 10.4.0 | 10.4.2 |
| typescript | 5.5.4 | 5.9.3 |
| eslint, @eslint/js | 9.9.1 | 9.39.5 |
| eslint-plugin-react-hooks | 5.1.0 | 5.2.0 |
| jsdom | 25.0.0 | 25.0.1 |
| vite | 7.3.7 | 7.3.8 |
| @types/node | 24.19.2 | 24.19.4 |
| @types/react | 18.3.3 | 18.3.32 |
| @types/react-dom | 18.3.0 | 18.3.7 |
| html-to-image | 1.11.11 | 1.11.13 |

TypeScript 5.9's DOM types give an element's `textContent` as `string` (no longer `string | null`), so typescript-eslint's `no-unnecessary-type-assertion` flagged four `textContent!` in tests (`StatusTray.test.tsx`, `fixes0057.test.tsx`, `fixes0106screen.test.tsx`, `wording0113b.test.tsx`); the `!` is gone (`eslint --fix`), nothing else changed.

**Node and images:**

| | Old | New |
| --- | --- | --- |
| Node (`.nvmrc`, CI `setup-node` ×3) | 24.22.1 | 24.23.0 |
| `node:*-alpine` (Dockerfile) | 24.22.1 | 24.23.0, by digest |
| `eclipse-temurin:*-jdk-alpine`, `*-jre-alpine` | 17.0.20.1_1 | 17.0.21.1_2, by digest |
| `postgres:*-alpine` (compose, dev compose, Testcontainers) | 16.15 | 16.16, by digest (a minor release: same data files, no dump) |
| `alpine` (Unraid `init-data`) | 3.24.3 | 3.24.4, by digest |
| `cloudflare/cloudflared` (profile `edge`, not used live) | 2026.10.0 | 2026.11.2, by digest |
| `maven:3.9.16-eclipse-temurin-17` | unchanged: its digest is still the newest | |

**Proof (RUN 2026-12-01, on 4b66925d + b959b241):**

- Local gates all PASS: worker tests forward and reversed (Forge 2.0.16 card data), server ktlint + detekt + tests (919 tests, 0 failures; the 66 skipped are the ones that need Forge's card data or a built worker, as before; the database tests ran on `postgres:16.16-alpine`), `npm ci`, tsc, eslint, prettier, vitest, vite build, doc refs, check-deltas, as-sent traces, test switch.
- The image built on the second local stack (port 8081): Java 17.0.21.1 in the runtime image, with logback 1.6.8, Netty 4.1.141, the 42.7.15 driver and Kotlin 1.9.25 in `/app/lib`; PostgreSQL 16.16 healthy.
- `e2e/match.spec.ts` against it: "two players reach a real Forge game and one of them is asked to act" passed (both seats: 3 deltas, 2 whole boards, 0 resyncs, 0 mismatches); its second test is `test.fixme`, as on main. A frame from the run's trace shows the opening hand: seven card pictures, "Keep these seven" and "Mulligan", both players at 20 life with 58 cards in library.

**Held, and why:**

- Gradle 8.10.2 → 8.14.x, ktlint-gradle 12.1.1 → 12.3.0, detekt 1.23.6 → 1.23.8: step 3 moves them together with Kotlin 2.0 (detekt 1.23.7+ is built on Kotlin 2.0, and ktlint-gradle 12.2+ brings a newer ktlint with new rules).
- Ktor 2.3.13, HikariCP 5.1.0, Flyway 10.22.0: already the newest of their lines; their next lines are steps 4 and 6.
- Worker gson 2.14.0 → 2.15.0: a runtime library beside Forge's own; not a plugin, so outside step 1's worker scope.
- Every major (React 19, Vite 8, ESLint 10, jsdom 26+, `@vitejs/plugin-react` 5+, `eslint-plugin-react-hooks` 6+, TypeScript 6/7, JUnit 6, Java 25, Ktor 3, Gradle 9, Testcontainers 2, PostgreSQL 18): their own steps.
- The local PC's Node is 24.21.0; installing a newer one is a system install, which the owner's download rule excludes. CI and the image use 24.23.0.

**Step 1 follow-up, 2026-12-01: Playwright held at 1.64.1.** CI run 46751831166 (6c7e9dc2), "Other engines (firefox)": four tests crashed the page in Firefox at `frontend/e2e/helpers.ts` `shareOpenDeckWith`'s `evaluateAll` (via `match-helpers.ts` `sharedDeck`), and the loading measure the same way; "Page crashed" on both attempts; WebKit and Chromium passed. Playwright 1.65.0-1.65.2 all ship Firefox 159 (rev 1572), whose main-world script handling changed from 1.64.1's Firefox 157 (rev 1555). Proof, on Linux in CI with no other change: branch `ff-bisect-1641` with only `@playwright/test` at 1.64.1, run 46759345755: the Firefox job passed. Not reproducible on Windows. A player's own Firefox never runs Playwright's injected script, so this is the test tool, not the game. `@playwright/test` stays 1.64.1 until a Playwright release with a fixed Firefox; re-check at step 8.

### Step 2 — Java 25 (2026-12-01)

Temurin 25.0.5.1+2 (2026-11-17) is the newest Java 25, checked against Adoptium's API and Docker Hub on 2026-12-01 (RUN).

| | Old | New |
| --- | --- | --- |
| Runtime image | `eclipse-temurin:17.0.21.1_2-jre-alpine` | `eclipse-temurin:25.0.5.1_2-jre-alpine`, by digest |
| Server build image | `eclipse-temurin:17.0.21.1_2-jdk-alpine` | `eclipse-temurin:25.0.5.1_2-jdk-alpine`, by digest, with the 17 JDK image's `/opt/java/openjdk` copied in for Gradle to run on (below) |
| Worker build image | `maven:3.9.16-eclipse-temurin-17` | `maven:3.9.16-eclipse-temurin-25`, by digest (it carries Temurin 25.0.4.1; below) |
| Server toolchain (`jvmToolchain`) | 17 | 25 |
| Server bytecode | 17 (from the toolchain) | 17, now stated: Kotlin `jvmTarget` and Java `release` |
| Worker bytecode (`maven.compiler.release`) | 17 | 17, unchanged (Forge 2.0.16 is release 17; nothing needed more) |
| CI `setup-java` | 17 (×4) | 25 + 17 for the two Gradle jobs (17 last, so it stays `JAVA_HOME`); 25 for the two Lab jobs *(2026-12-06, a documentation check: three since spec 0152 Amendment 2, b571ecad, which moved the Lab timings into the server tests job: 25 + 17 for the checks and server tests, 25 for the Mechanics Lab)* |

**What Java 25 needed, and why the bytecode stays 17's:**

- **Kotlin 1.9.25 cannot emit Java 25 bytecode** (its newest target is 21; Kotlin 2.0's is 22), so a bare `jvmToolchain(25)` fails: "Inconsistent JVM-target compatibility detected for tasks 'compileJava' (25) and 'compileKotlin' (21)" (RUN). It does compile against Java 25's library and its tests run on 25, so `server/build.gradle.kts` keeps the toolchain at 25 and states the bytecode, 17, for both compilers. Moving step 3 (Kotlin 2.0) first would not change this: no Kotlin the owner chose (2.0.x) targets 25.
- **detekt 1.23.6** took its target from the toolchain and refused it ("Invalid value (25) passed to --jvm-target"); its tasks now say 17, the bytecode it analyses.
- **Gradle 8.10.2 cannot run on Java 25**: its build-script compiler (Kotlin 1.9) fails parsing the version, `IllegalArgumentException: 25.0.5.1` in `JavaVersion.parse` (RUN). Gradle 9.1 is the first to run on 25 (step 5). Until then Gradle runs on a Java 17 and finds the 25 toolchain through `JAVA_HOME_25_X64` (`gradle.properties` `org.gradle.java.installations.fromEnv`; auto-download off): setup-java sets that variable in CI, the Dockerfile's server stage sets it, a developer sets it by hand (README Prerequisites).
- `server/gradle.lockfile`: `--write-locks` changed nothing (the toolchain is not a dependency).
- The maven image: the newest `3.9.16-eclipse-temurin-25` (2026-09-26) carries Temurin 25.0.4.1, one patch behind; the images with 25.0.5.1 are Maven 3.10.x (3.10.0 on 2026-11-20, 3.10.2 on 2026-12-01), a minor Maven move outside this step. It only compiles release-17 bytecode; the worker runs on the runtime image's 25.0.5.1.

**Warnings on Java 25 (recorded; none stops anything, no `--add-opens` is needed):**

- Server (`docker logs`, once at start): Netty 4.1.141's `PlatformDependent0` calls `sun.misc.Unsafe::allocateMemory` ("terminally deprecated ... will be removed in a future release"), and Netty's `NativeLibraryUtil` calls `System::loadLibrary` ("restricted method ... Use --enable-native-access=ALL-UNNAMED"). Netty 4.2 is step 4.
- Worker (its stderr, which the server discards; seen in a Lab trace's stderr log): Guava's `AbstractFuture$UnsafeAtomicHelper` (inside Forge) calls `sun.misc.Unsafe::objectFieldOffset`, same wording. Not printed on Java 17.
- Gradle's own client, when started on 25: `System::load` by `net.rubygrapefruit.platform` (native access). Gradle runs on 17 anyway.

**Proof (RUN 2026-12-01, on 9b154556 + this change):**

- Local gates all PASS, with Java 25 really compiling and testing: Maven on `JAVA_HOME` = Temurin 25.0.5.1 (every one of the worker's 42 surefire reports says `java.version` 25.0.5.1); Gradle's daemon on Temurin 17.0.20.1, its Kotlin compile's `jdkHome` the 25 JDK and its "Gradle Test Executor" started with the 25 JDK's `java.exe` (`--debug`). Server: 919 tests, 0 failures, 66 skipped (the same 66 as step 1); compiled classes are major version 61 (Java 17).
- The image on the second local stack (port 8081): `java -version` in the container says Temurin 25.0.5.1+2; the worker jar's manifest says `Build-Jdk-Spec: 25`, `Java-Version: 17`. The worker JVM the server starts is the image's own java (`ForgeWorker.kt` `javaExecutable`), and the image has no other.
- `e2e/match.spec.ts` against it: "two players reach a real Forge game and one of them is asked to act" passed (both seats: 3 deltas, 2 whole boards, 0 resyncs, 0 mismatches); its second test is `test.fixme`, as on main. A frame from the run's trace: turn 1, both players at 20 life with 58 cards in library, seven card pictures in hand.
- The Mechanics Lab with that image's worker jar and resources, on Temurin 25.0.5.1: all 79 scenarios CI plays (the 48 required among them, `check-leyline` too) exit 0, none needed its second game; then over their 447 traces, snapshot-first, hidden hands, hidden log, kinds, hidden mulligans, hidden information, hidden tops and wording all OK; `check-start-budget` OK. `scripts/play-a-game.py` played a whole game (10 turns, 1,842 decisions, `LifeReachedZero`). Its two "play log skipped GameEventCardChangeZone: NullPointerException" lines are printed on Java 17 too, with the same jar.
- `check-token-speed`: 2,048 Goblin tokens in **33.8 s** on Java 25; the same jar on Java 17 on the same PC the same afternoon, 37.4 s (38.9 s when Forge 2.0.16 went in). (By mistake the Lab's first pass ran on the PC's Java 17; its 79 scenarios also all passed, so the 25-built jar runs on 17 as well.)

### Step 3 — Kotlin 2.0, detekt 1.23.8, ktlint, Gradle 8.14 (2026-12-01)

Versions checked against Maven Central, the Gradle Plugin Portal and services.gradle.org on 2026-12-01 (RUN). Still Ktor 2.3.13, toolchain 25, bytecode 17.

| | Old | New |
| --- | --- | --- |
| Kotlin and the serialization plugin | 1.9.25 | 2.0.21 (the last 2.0 patch, and the Kotlin detekt 1.23.8 is built on; owner decision 2), K2 compiler |
| detekt | 1.23.6 | 1.23.8 (config unchanged; its `jvmTarget` stays `"17"`: Kotlin 2.0 targets at most 22) |
| ktlint-gradle | 12.1.1 | 14.2.0 (the newest; runs on Gradle 8.14.8 with Kotlin 2.0.21) |
| ktlint itself | 1.0.1 (the plugin's default) | 1.8.0, the newest stable, now pinned in `server/build.gradle.kts` (14.2.0's default would be 1.5.0) |
| Gradle wrapper | 8.10.2 | 8.14.8 (the newest 8.x), with `distributionSha256Sum` from services.gradle.org; jar and scripts regenerated by `gradle wrapper` |

`server/gradle.lockfile` rewritten with `--write-locks`: the server's runtime `kotlin-stdlib` is 2.0.21; ktlint 1.8.0 brings its own Kotlin 2.2.21 compiler, in the `ktlint*` configurations only.

**What it needed:**

- **K2**: everything compiled. Two new warnings, fixed: `UserSocket.kt`'s `message != null` after `type != null` is always true (type is read from message), removed; a test name with double quotes (`Words0114Test`, "can cause problems on Windows") renamed. Gradle 8.14 deprecates `fileMode`; `installDist` uses `filePermissions { unix("rwxr-xr-x") }`.
- **Gradle 8.14.8 still cannot run on Java 25** (it fails on the version "25.0.5.1", as 8.10.2 did, RUN), so step 2's arrangement stays: Gradle on 17, the 25 toolchain through `JAVA_HOME_25_X64`. The comments in `gradle.properties`, the Dockerfile and CI now say so.
- **ktlint 1.8.0's formatting**, in its own commit (`ktlintFormat` only, 200 files): call chains continue on their own line, signatures wrap one parameter per line, trailing commas, expression bodies, import order. One setting with it: `.editorconfig` `max_line_length = 120` for Kotlin. ktlint's own default is 140 and its newer rules join lines up to that, while detekt's `MaxLineLength` is 120, so the first pass made detekt fail on lines ktlint had made; one limit now, detekt's.
- **Then ten findings the formatter could not fix**, fixed in the code; no detekt rule, threshold or suppression changed, no new `@Suppress`: five string literals the deeper indent pushed past 120, split with `+` (same text); `LongMethod` in `Application.databaseRoutes` (the formatter had broken every fully qualified name over two lines: they are imports now) and `DeckImporter.persist` (the back-face picture insert is its own `insertFaceArt`, beside `insertTokens` and `insertCrops`); `LargeClass` in three test classes the wrapping took just past 600 lines (stateless helpers moved to file level; no test changed).
- detekt 1.23.8: no new findings of its own.

**Proof (RUN 2026-12-01, on 856c77c2):**

- Local gates all PASS: worker tests forward and reversed (Maven on Temurin 25.0.5.1), server ktlint + detekt + tests (Gradle's daemon on Temurin 17.0.20.1, toolchain 25): 919 tests, 0 failures, 66 skipped (the same 66 as steps 1 and 2); `npm ci`, tsc, eslint, prettier, vitest, vite build, doc refs, check-deltas, as-sent traces, test switch.
- The image on the second local stack (port 8081): `kotlin-stdlib-2.0.21`, Ktor 2.3.13 and logback 1.6.8 in `/app/lib`, Temurin 25.0.5.1; no error in the server's log.
- `e2e/match.spec.ts` against it: "two players reach a real Forge game and one of them is asked to act" passed (both seats: 3 deltas, 2 whole boards, 0 resyncs, 0 mismatches); its second test is `test.fixme`, as on main.

### Step 3b — the worker's bytecode to Java 25 (2026-12-01)

Owner decision 2026-12-01, by prompt: "Worker now, server later". The server's half is the "Later" item under the steps.

| | Old | New |
| --- | --- | --- |
| Worker bytecode (`forge-worker/pom.xml` `maven.compiler.release`) | 17 (class-file major version 61) | 25 (major version 69) |
| Forge 2.0.16's own jars inside the worker jar | 17 | 17, unchanged (Forge's own build) |
| maven-shade-plugin | 3.5.3 | 3.5.3, unchanged (below) |
| Worker code | | unchanged; from here on it MAY use Java 25 language features |

**What it needed:**

- **Nothing in the code.** The worker already ran on Java 25 everywhere (the image, CI's two Lab jobs, and the server tests' worker where CI runs it, which the Gradle test JVM starts from its own `java.home`, the 25 toolchain); only its bytecode moves. A Java 17 `java` now stops it at once with `UnsupportedClassVersionError`.
- **maven-shade-plugin 3.5.3 is enough**: it copies the worker's classes unread, because the worker has no relocation and no `minimizeJar`. Its ASM 9.7 cannot read Java 25 class files ("Unsupported class file major version 69"; ASM 9.8 reads them, RUN), so adding either needs a shade built on ASM 9.8+; `pom.xml` says so beside the release.
- Everything that runs the jar says Java 25: CI's two Lab jobs (`java-version: "25"` since step 2; their comments now say it MUST be 25), the Dockerfile's worker stage comment, `FORGE_WORKER_RUNTIME.md`, the README (Worker row, and Prerequisites: Maven and the Lab scripts `scripts/check-*.py`, `scripts/play-a-game.py` need a Java 25 `java`; one shell for both with Gradle pointed at the 17 by `GRADLE_OPTS`), and the troubleshooting page's "run the worker by hand". *(2026-12-06, a documentation check: one Lab job since spec 0152 Amendment 2, b571ecad: the "Mechanics Lab timings" job is gone and its two timings run on "Server tests (1/2)" with Java 25 first on the PATH; the Mechanics Lab job's comment in `ci.yml` still says it MUST be 25.)* The Lab scripts call `java` from `PATH` and assume nothing about its version; nothing in `ci/` runs the jar.

**Proof (RUN 2026-12-01, on 38c37112 + this change):**

- The jar: all 113 of the worker's own classes (`net/barnflix/**`) are major version 69 (`javap -v .../WorkerMain.class`: "major version: 69"); Forge's (`forge/game/Game.class`) stay 61. Manifest `Build-Jdk-Spec: 25`, `Java-Version: 25`. The same in the image's `/app/forge/forge-worker.jar`.
- Local gates all PASS: worker tests forward and reversed (Maven on Temurin 25.0.5.1; all 42 surefire reports say `java.version` 25.0.5.1), server ktlint + detekt + tests (Gradle's daemon on Temurin 17.0.20.1, toolchain 25): 919 tests, 0 failures, 66 skipped (the same 66 as steps 1-3); `npm ci`, tsc, eslint, prettier, vitest, vite build, doc refs, check-deltas, as-sent traces, test switch.
- The image on the second local stack (port 8081): its worker stage compiled and tested the worker (`mvn package`); `java -version` in the container says Temurin 25.0.5.1+2; the match's worker log shows Forge's start and no error. `e2e/match.spec.ts` against it: "two players reach a real Forge game and one of them is asked to act" passed (both seats: 3 deltas, 2 whole boards, 0 resyncs, 0 mismatches); its second test is `test.fixme`, as on main.
- The Mechanics Lab with that image's worker jar and resources, on Temurin 25.0.5.1 (the run refuses to start unless `java -version` says 25): all 79 scenarios CI plays (the 48 required among them, `check-leyline` too) exit 0, none needed its second game; then over their 447 traces (111,386 boards), snapshot-first, hidden hands, hidden log, hidden tops, hidden mulligans, hidden information, kinds and wording all OK, each saying the same over the boards as `check-deltas.py` rebuilt them (0 boards rebuilt differently); every answered question was asked; `check-start-budget` OK.
- `check-token-speed`: 2,048 Goblin tokens in **38.8 s** and 39.3 s (the image's jar), 38.1 s (a local release-25 build), against 37.1 s and 37.5 s for the same source built to release 17, all on Java 25, one after another on the same PC: the same within noise. (Step 2's 33.8 s was the same PC on another afternoon; a first run straight after the 79 scenarios took 58.3 s, which the runs alone did not repeat.)

### Step 4 — Ktor 3, Netty 4.2, kotlinx (2026-12-01)

Versions checked against Maven Central and Ktor's GitHub releases on 2026-12-01 (RUN). Kotlin stays 2.0.21 (owner decision 2), and a Kotlin 2.0 compiler reads library metadata at most one version ahead (2.1), so the Kotlin each Ktor release is built with decides (its `kotlin-stdlib` dependency, RUN): 3.0.x Kotlin 2.0.21, 3.1.x 2.1.20, **3.2.x 2.1.21**, 3.3.x 2.2.10-2.2.21, 3.4.x-3.6.x 2.3.x. **Ktor 3.2.4** (published 2026-11-26, a security back-port on the 3.2 line: KTOR-9477, 9905, 9906, 10051 and others) is therefore the newest Ktor that Kotlin 2.0.21 can use; it compiles with no metadata error (RUN). Ktor 3.3+ follows when Kotlin moves up.

| | Old | New |
| --- | --- | --- |
| Ktor (`ktorVersion`) | 2.3.13 | 3.2.4 |
| Netty (`nettyVersion`, the `netty-bom` pin, kept: Ktor 3.2.4 brings 4.2.2) | 4.1.141.Final | 4.2.21.Final, the newest 4.2 |
| kotlinx-coroutines (from Ktor, locked) | 1.7.1 | 1.10.2 (1.11.0 is built on Kotlin 2.2) |
| kotlinx-serialization (from Ktor, locked) | 1.5.1 | 1.8.1 (1.9.0+ is built on Kotlin 2.2) |
| kotlinx-io (new with Ktor 3, locked) | — | 0.7.0 (0.8.0+ is built on Kotlin 2.2) |
| kotlin-stdlib at run time (Ktor's, locked) | 2.0.21 | 2.1.21 (the compiler stays 2.0.21; it reads 2.1) |
| kotlin-reflect, jansi (Ktor's) | 1.8.22, 2.4.1 | 2.1.21, 2.4.2 |

All exact, in `gradle.properties` and `server/gradle.lockfile` (rewritten with `--write-locks`). The kotlinx versions are Ktor's own and each is the newest built on Kotlin 2.1, so they need no separate pin.

**What Ktor 3 needed** (everything else compiled unchanged):

- **Deck uploads (player-facing).** Ktor 3 caps one multipart part at 50 MiB (`DEFAULT_FORM_FIELD_LIMIT`, 52,428,800 bytes) and fails past it with an `IOException`: a 500. `DeckRoutes.kt` `handleImport` now calls `receiveMultipart(formFieldLimit = Limits.bodyLimitFor(path))`, the route's own body limit (150 MiB for `/api/decks/import` and `/api/deck-builder/decks`). The whole body is counted against that limit (`BodySizeLimit`, spec 0118), so no part can reach Ktor's cap, and the limits that refuse an upload stay ours, with today's words. `part.streamProvider()` (deprecated, blocking) is `part.provider()`, read with `readAvailable` a piece at a time as before.
- **Request decompression.** Ktor 3's `Compression` also unpacks gzipped *request* bodies by default (`Mode.All`); Ktor 2.3.13's never did, and spec 0118 relies on that (the bytes counted are the bytes a route reads). `HttpEfficiency.kt` `installHttpEfficiency` sets `mode = CompressionConfig.Mode.CompressResponse`.
- **Route handlers** are `RoutingContext`: `Handler` in `MatchRoutes.kt` and `RoomRouteSupport.kt`; `ImportContext`, `deckIdOrNull` and `callerId` in `DeckRoutes.kt`; the five handlers in `AdminRoutes.kt`.
- **`environment.monitor` → `application.monitor`** (Application.kt, `AdminWiring.kt`, `RoomWiring.kt`, `PictureCleanup.kt` `startPictureCleanup`, `ServerStopping.kt` `stopMatchesWithServer`). Ktor 3's Netty engine still raises `ApplicationStopPreparing` before it closes its channels, so spec 0056's warning to players still goes first (proof below).
- **`embeddedServer`** (Application.kt `main`): Ktor 3 has no overload taking a port and host together with an engine configuration; the port and host are a `connector { }` inside `configure`, beside the two Netty timeouts. In tests, `server.resolvedConnectors()` is `server.engine.resolvedConnectors()` (`HealthInsideTest`, `SocketCompressionWireTest`, `EarlyMatchSocketsTest`, `FellBehindWireTest`, `StuckSocketWireTest`). The application's log is named `io.ktor.server.Application` now (was `ktor.application`).
- **WebSockets** `pingPeriod`/`timeout` take `kotlin.time.Duration` (`Limits.WS_PING_SECONDS.seconds`). Our own permessage-deflate (`SocketCompression.kt`) is unchanged and still negotiated (`SocketCompressionWireTest`; the slow-link game below: "compressed true").
- **ktor-io / kotlinx-io** (`Limits.kt` `BodySizeLimit`): `readAvailable` and `writeFully` are extension functions now (imported); a `WriterJob` is no longer a `Job` but carries one (`counter.job`); Ktor 2's `close(cause)` is `cancel(cause)`. A trap the tests found: `writeFully(array, a, b)` takes a start and an END index in Ktor 3 (Ktor 2: an offset and a length). `Limits.kt` passes `0, read`, the same either way; the test helper `ChunkedBody` did not, and is fixed. Nothing here uses `readRemaining` or the old packet API.
- **The plugin package** `callloging` is `calllogging`. The test client's `HttpResponse.readBytes()` is `readRawBytes()`.
- **`AttributeKey`**: Ktor 3's keys carry their type; every key here is one `val` with its type stated (`PRINCIPAL_KEY`, `OWN_NOT_FOUND_WORDS`, `SIGNED_IN`, `SIGNED_IN_ASSET`, `BODY_LIMIT_PASSED`, `BODY_COUNTER`), so nothing changed.
- **The lobby's timers at a stop.** Ktor 3's test host runs each test in `runTest`, which reports a coroutine failure left uncaught anywhere in the JVM as a later test's failure. The first full run failed three tests that way (`LobbyDirectoryTest`, `MatchRoutesTest`, `RoomRoutesTest`, RUN): an invitation's 60-second offline grace (`LobbySocketHandler.kt` `departed`) outlived its server and read a closed database pool. Under Ktor 2 the same failure went to the thread's default handler unseen. `LobbyService` `timers` is now cancelled at `ApplicationStopping`, before `ApplicationStopped` closes the database (Application.kt), and a timer that fails mid-query is logged ("a lobby timer failed") instead of left uncaught. In production a stop simply no longer runs those timers; invitations were never kept across a restart.
- **Held:** `Route.intercept(ApplicationCallPipeline.Plugins)` (Application.kt `databaseRoutes`, the `/api` session gate) is deprecated in Ktor 3 in favour of route-scoped plugins, a compiler warning only. Rewriting the authentication gate is not a version bump, so it stays until a spec owns it (trigger: a Ktor release that removes it). Many files keep `import io.ktor.server.application.call`, now unused and harmless (no tool flags it).

**New tests** (each shown failing without its change, TEST-004, RUN 2026-12-01):

- `deck/BigUploadTest` `a deck package between 50 and 150 MB reaches the import route whole`: a real 105 MiB package (a 40-card list and seven 15 MiB pictures) is opened and its list judged: Arena's own `DECK_NOT_LEGAL`, no Forge needed. Without `formFieldLimit`: a 500, "Limit of 52428800 bytes exceeded while searching for ...".
- `deck/BigUploadTest` `a package over 150 MB is still refused in today's words, every byte counted`: 151 MiB sent chunked through Ktor 3's multipart reader: 413 `BODY_TOO_LARGE`, "That was too much to send at once." Without `formFieldLimit` it was a 500 too (Ktor's cap fired first).
- `HttpEfficiencyTest` `a gzipped request body is not unpacked`: a route reading the raw body gets the gzip bytes as sent. Without `mode = CompressResponse` it got the unpacked text. (A first version, signing in with a gzipped body, passed without the change too, because `ContentNegotiation` reads a typed body before `Compression` would; it was replaced.)

**Proof (RUN 2026-12-01, on 6c8c6639 + this change):**

- Local gates all PASS: worker tests forward and reversed; server ktlint + detekt + tests, **922 tests, 0 failures, 64 skipped** (919 + the 3 above; 64, not 66, because the real Deck Builder exports were in this worktree's `Test Deck/` for the browser specs, so two tests that need only them ran); `npm ci`, tsc, eslint, prettier, vitest, vite build, doc refs, check-deltas, as-sent traces, test switch.
- The image on the second local stack (port 8081): `ktor-server-core-jvm-3.2.4`, `netty-codec-http-4.2.21.Final`, `kotlin-stdlib-2.1.21`, `kotlinx-coroutines-core-jvm-1.10.2`, `kotlinx-io-core-jvm-0.7.0` and `kotlinx-serialization-json-jvm-1.8.1` in `/app/lib`; Temurin 25.0.5.1. Netty 4.2 no longer prints step 2's `sun.misc.Unsafe::allocateMemory` warning; its `System::loadLibrary` native-access warning remains.
- **The upload, for real, with Forge** (`curl` as Pat, multipart with a declared length, as the page sends it): a real Deck Builder export (Basic Mono Green, 60 cards) with each of its ten pictures padded by a private PNG chunk to **100.0 MiB** (104,859,156 bytes): **201 Created**, "Big_Green_100MB", 60 cards, 10 distinct, 10 pictures stored, in 4 s. The same padded to 159.0 MiB: **413 `BODY_TOO_LARGE`, "That was too much to send at once."**, refused after 64 KB had been sent.
- Browser specs against it, one worker: `match.spec.ts` (the real game: both seats 3 deltas, 2 whole boards, 0 resyncs, 0 mismatches; its second test is `test.fixme`, as on main), `lobby.spec.ts`, `auth.spec.ts`, `decks.spec.ts`, `hidden-tab.spec.ts`, `match-pause.spec.ts` (a silent drop paused the game for the host in 5.2 s; back, it resumed 2.3 s after), `match-slow-link.spec.ts` (a page that read nothing for 50 s held up nobody, longest gap 1,275 ms; the poor link's frames compressed), `match-deltas.spec.ts` (97 and 96 deltas, 0 mismatches): **51 passed, 1 skipped** (the `fixme`).
- **A server restart**: `match-concurrency.spec.ts` "a server restart during a match follows the documented policy" (`docker restart` mid-game) passed. The server's log says "server stopping: 1 game(s) could not be finished; their players were told", so Ktor 3 still raises `ApplicationStopPreparing` while the sockets are open. Its screenshot after the restart: RudeLeft's room open again ("Choosing decks"), both players back and Connected, "I'm ready" offered.
- Seen in the log and not new: a page closed while an asset is being sent logs "unhandled error ... Cannot write to channel" and a 500 for that asset; stack A (Ktor 2.3.13) logs the same, for the same reason.

### Step 5 — Gradle 9.9.3 (2026-12-01)

Gradle 9.9.3 (2026-11-27) is the newest Gradle, checked against services.gradle.org on 2026-12-01 (RUN). Kotlin stays 2.0.21 and detekt 1.23.8 (owner decision 2; detekt's alpha refused).

| | Old | New |
| --- | --- | --- |
| Gradle wrapper | 8.14.8 | 9.9.3, `distributionSha256Sum` from services.gradle.org; jar and scripts regenerated by `gradle wrapper` (the jar's SHA-256 is services.gradle.org's for 9.9.3's wrapper jar) |
| Kotlin Gradle plugin, detekt, ktlint-gradle | 2.0.21, 1.23.8, 14.2.0 | unchanged: all three work on Gradle 9.9.3 (below) |
| The JVM Gradle runs on | Temurin 17 | **Temurin 17, unchanged** (below) |

**What works on Gradle 9.9.3, and what does not:**

- **The Kotlin 2.0.21 plugin, detekt 1.23.8 and ktlint-gradle 14.2.0 all work on Gradle 9.9.3** when Gradle runs on Java 17: compile, ktlint (1.8.0), detekt, the tests, `installDist`, `resolveLibraries` (RUN). With `--warning-mode all` the plugins print five deprecations for Gradle 10 or 11, none an error today: the Kotlin plugin's legacy `Usage` values (`java-api-jars`, `java-runtime-jars`), its `KotlinNativeBundleArtifactsTypes` enum attribute (Gradle names KGP 2.5.0 as the fix), its multi-string dependency notation and `Configuration.setVisible`; detekt's `ReportingExtension.file(String)` (`DetektPlugin.apply`). They go away with the plugins' own updates (Kotlin past 2.0, owner decision 2), not with anything in our scripts. ktlint-gradle prints none.
- **Gradle cannot run on Java 25 here, though Gradle 9.9.3 itself can.** With Gradle on Temurin 25.0.5.1, `compileKotlin` fails with "Internal compiler error" and `detekt` with "25.0.5.1": both are `IllegalArgumentException: 25.0.5.1` from `org.jetbrains.kotlin.com.intellij.util.lang.JavaVersion.parse` (`CoreJrtFileSystem`, `isAtLeastJava9`), RUN. Kotlin 2.0.21's copy of IntelliJ's `JavaVersion` refuses every Java 25 version string ("25", "25.0.1", "25.0.5.1" all fail; "24.0.2" and "17.0.20.1" parse; RUN with `jshell` against `kotlin-compiler-embeddable-2.0.21.jar`). detekt runs that compiler inside Gradle's own JVM, and the Kotlin compile daemon starts on Gradle's JVM, so both need Gradle on 24 or older. Reading the Java 25 JDK as the toolchain from a 17 is fine (steps 2-4). So step 2's arrangement stays: Gradle on 17 (`JAVA_HOME` the 17, or `GRADLE_OPTS=-Dorg.gradle.java.home=<the 17>`), the 25 toolchain through `JAVA_HOME_25_X64`; the Dockerfile's `/opt/gradle-jdk`, CI's "25 + 17" `setup-java` and the README's Prerequisites keep it, with their comments now giving this reason instead of Gradle 8's. Gradle moves to 25 when Kotlin does (a Kotlin whose compiler knows Java 25, which needs a stable detekt for it).

**What Gradle 9 needed:**

- `server/build.gradle.kts`: the `val x: String by project` and `val x by tasks.registering` delegates are deprecated in Gradle 9.x (removed in 10): the pins are read through `providers.gradleProperty` (one `pinned(name)` helper) and the three tasks are `tasks.register<T>("name")`. With that, our own scripts print no deprecation.
- JUnit's launcher: Gradle 9 no longer supplies one, and step 1 already declares it (`junit-platform-launcher` at the engine's version).
- `server/gradle.lockfile`: `--write-locks` changed no dependency; Gradle 9 adds one header line ("To regenerate this file, run: ./gradlew :server:dependencies --write-locks"). CI's cache keys already hash `gradle-wrapper.properties`, so the first run after this step starts a new cache from the newest older one.

**Proof (RUN 2026-12-01, on 6d60fa06 + this change):**

- Local gates all PASS, Gradle 9.9.3's daemon on Temurin 17.0.20.1 (`GRADLE_OPTS=-Dorg.gradle.java.home=<the 17>`), Maven, the toolchain and the tests on Temurin 25.0.5.1: worker tests forward and reversed; server ktlint + detekt + tests, **922 tests, 0 failures, 66 skipped** (step 4's 922; 66, as in steps 1-3, because this worktree had no real Deck Builder export in `Test Deck/` during the gates); `npm ci`, tsc, eslint, prettier, vitest, vite build, doc refs, check-deltas, as-sent traces, test switch.
- The image on the second local stack (port 8081): its server stage downloaded Gradle 9.9.3 (checked against the pinned SHA-256) and ran `resolveLibraries` and `installDist` with it ("Welcome to Gradle 9.9.3!") on the stage's `/opt/gradle-jdk` 17; the container's `java -version` says Temurin 25.0.5.1+2; `ktor-server-core-jvm-3.2.4`, `netty-codec-http-4.2.21.Final` and `kotlin-stdlib-2.1.21` in `/app/lib`, as in step 4; no error in the server's log.
- `e2e/match.spec.ts` against it: "two players reach a real Forge game and one of them is asked to act" passed (both seats: 3 deltas, 2 whole boards, 0 resyncs, 0 mismatches); its second test is `test.fixme`, as on main.
- CI's server shards (the spec's proof for this step) run when this is pushed.

### Step 6 — Flyway 13, HikariCP 7, Testcontainers 2 (2026-12-01)

Versions checked against Maven Central on 2026-12-01 (RUN): each is the newest release of its library. The database server stays PostgreSQL 16.16 until step 10.

| | Old | New |
| --- | --- | --- |
| Flyway (`flyway-core`, `flyway-database-postgresql`) | 10.22.0 | 13.13.0 (2026-11-19); `flyway-database-postgresql` now also brings `flyway-database-cockroachdb` (CockroachDB became its own module in 13.2) |
| HikariCP | 5.1.0 | 7.1.0 |
| Testcontainers | 1.21.4 (`postgresql`, `junit-jupiter`) | 2.0.5 (`testcontainers-postgresql`, `testcontainers-junit-jupiter`: Testcontainers 2 renamed its modules) |
| JUnit Jupiter | 5.14.5 | 5.14.5, unchanged (below) |

`server/gradle.lockfile` rewritten with `--write-locks`. Flyway 13 no longer pulls Jackson (`jackson-databind` became optional in 13.5 and is unused here), so five Jackson 2.15.2 jars leave the image's `/app/lib`; Testcontainers 2 drops JUnit 4 and hamcrest from the test classpath.

**Checked, and how handled:**

- **Flyway's PostgreSQL support.** Redgate's "Supported databases and versions" page lists PostgreSQL 12-18 for the open-source (Foundational) edition, and its PostgreSQL page names 18 as a verified version, so 16 now and 18.7 at step 10 are both covered. The `flyway-database-postgresql` module is still the one to add beside `flyway-core`.
- **Flyway's defaults are unchanged.** `Flyway.configure()` read with `jshell` against both jars (RUN): `validateOnMigrate` true, `cleanDisabled` true, `outOfOrder` false, `baselineOnMigrate` false, `placeholderReplacement` true, table `flyway_schema_history`, `validateMigrationNaming` false, `ignoreMigrationPatterns` `*:future`, `mixed` false, `group` false, encoding UTF-8, `failOnMissingLocations` false: the same in 10.22.0 and 13.13.0. `Database.kt` `migrate` and `TestPostgres` keep their settings as they were. The removals in 11-13 (`cleanOnValidationError`, the Redgate-only report and drift options, TOML/JSON moved to `flyway-core-utilities`) touch nothing used here; Flyway 13's report file is not written by the API (none in the container after a start). The log gains Flyway's "Environment: default" line.
- **HikariCP's defaults that changed:** `keepaliveTime` 0 (never) → 2 minutes (6.2.1), `maximumPoolSize` -1 → 10 (we set 10 already), `maxLifetime` variance 2.5% → 25% (6.1.0), and an `SQLTimeoutException` no longer evicts its connection (6.2.0). Read the same way, every other default is the same (`connectionTimeout` 30 s, which we set to 10 s; `idleTimeout` 10 min; `maxLifetime` 30 min; `validationTimeout` 5 s; leak detection off; `initializationFailTimeout` 1, which we set to -1). `Database.kt` `connect` now states `keepaliveTime = 120_000` itself, so a check that idle connections are alive is our choice, not the library's. No configuration name changed. `Database.describeFailure` still gives the SQL state: `DatabaseFailureLogTest`'s five tests, including the pool-creation line, pass on 7.1.0.
- **Testcontainers 2:** `TestPostgres.kt` uses `org.testcontainers.postgresql.PostgreSQLContainer` (no self type; the 1.x `org.testcontainers.containers` class is deprecated) and now names the image by digest, the same `postgres:16.16-alpine` digest as `docker-compose.yml` (it was the tag alone). `DockerClientFactory`, which the database tests use to skip when Docker is absent, did not move. Nothing uses Testcontainers' JUnit annotations; the renamed module is kept as it was.
- **JUnit stays 5.14.5, the newest 5.x.** JUnit 6.1.3 is the newest stable, but JUnit 6's own release notes set "Java 17 and Kotlin 2.2 baseline" ("Minimum required Kotlin version is now 2.2"), and Kotlin stays 2.0.21 (owner decision 2), so JUnit 6 is not supported here. It moves with Kotlin.
- **No migration changed** (`git diff 4cf5f7d6 -- server/src/main/resources/db/migration` is empty).

**The upgrade path (RUN 2026-12-01, stack B on port 8081):** stack B emptied (`down -v` on its own project), then started on step 5's image (Flyway 10.22.0, HikariCP 5.1.0: `/app/lib` read) with no build: Flyway 10 applied all 38 migrations. The CI test accounts were created (`arena-admin`, as `ci/local-stack-b.sh` does), then `match-concede.spec.ts` and `match.spec.ts` played on it: a deck imported (Basic Mono Red, 11 pictures), and three matches, one **ENDED** by a concession ("winner:seat 2 on turn 1 (seat 1 conceded)") and two abandoned. Every table's row count and an MD5 of its whole contents were taken, `flyway_schema_history` included (38 rows, every checksum). Then the new image (Flyway 13.13.0, HikariCP 7.1.0) was started on the same volume: "Successfully validated 38 migrations", "Schema "public" is up to date. No migration necessary.", `flyway applied=0`; no repair, no warning. The same counts and hashes taken again: **identical, every table, the schema history's checksums included**. Then the same two specs on the new image, signing in with the accounts made under the old one: they passed, reusing the deck imported under Flyway 10 (`imported_deck` and `art_asset` unchanged); only the matches, rooms, sessions and sign-ins they made were added. A clean database is the gates' path: the server tests migrate every database from empty through `TestPostgres` (38 migrations, `target=039`), and `DatabaseTest`, `DeckOwnershipMigrationTest` and `PasswordResetTest` migrate from empty or to a set version.

**Proof (RUN 2026-12-01, on 4cf5f7d6 + this change):**

- Local gates all PASS (Gradle 9.9.3 on Temurin 17.0.20.1, Maven, the toolchain and the tests on Temurin 25.0.5.1): worker tests forward and reversed; server ktlint + detekt + tests, **922 tests, 0 failures, 64 skipped** (64, as in step 4, because the real exports were in this worktree's `Test Deck/` for the browser specs); the database tests ran against Testcontainers 2.0.5 (its log: "Container postgres@sha256:f2f98726... started"); `npm ci`, tsc, eslint, prettier, vitest, vite build, doc refs, check-deltas, as-sent traces, test switch. (A first run failed only on ktlint's `chain-method-continuation` in `TestPostgres.kt`, fixed by `ktlintFormat`.)
- The image on stack B: `flyway-core-13.13.0`, `flyway-database-postgresql-13.13.0`, `HikariCP-7.1.0` in `/app/lib`, no Jackson; no error in the server's log.
- `e2e/match.spec.ts` against it: "two players reach a real Forge game and one of them is asked to act" passed (both seats: 3 deltas, 2 whole boards, 0 resyncs, 0 mismatches); its second test is `test.fixme`, as on main. `match-concede.spec.ts`'s two tests passed too (a concession Forge scores, and an abandon).

### Step 7 — React 19.3.1 (2026-12-01)

Versions checked against npm on 2026-12-01 (RUN). **React 19.3.1** (2026-10-14) is the newest stable React, and a patch release of the newest minor (19.3.0, 2026-09-09), so the owner's rule (the newest stable with patch releases) picks it; 19.2.9, 19.1.10 and 19.0.9 came out the same day as back-ports. `react-dom` 19.3.1 requires exactly `react ^19.3.1`.

| | Old | New |
| --- | --- | --- |
| react, react-dom | 18.3.1 | 19.3.1 |
| @types/react | 18.3.32 | 19.3.3 (the newest; its `ts5.9` tag) |
| @types/react-dom | 18.3.7 | 19.3.0 (the newest) |
| @testing-library/react | 16.3.3 | 16.3.3, unchanged: already the newest, and it takes React 18 or 19 |
| @testing-library/dom | 10.4.2 | 10.4.2, unchanged: the newest |
| react-router-dom | 7.18.7 | 7.18.7, unchanged: the newest 7.x; it takes `react >=18` |
| pixi.js, html-to-image | 8.23.0, 1.11.13 | unchanged: neither depends on React |
| eslint-plugin-react-hooks | 5.2.0 | **5.2.0, held for an owner decision** (below) |

`npm audit`: 0 vulnerabilities.

**What React 19 needed:**

- `battlefield/thisTurn.tsx`: React 19's types have no global `JSX` namespace; `JSX` is imported from `react` (`type JSX`).
- `battlefield/replay.tsx`: the replay layer's `inert` was written `{...{ inert: "" }}`, React 18's way to get the attribute through (18 did not know `inert`). React 19 knows it as a boolean and its types refuse a string; it is plain `inert` now, and the page still gets `inert=""` (`fixes0103screen.test.tsx` checks the attribute).
- `DecksPage.tsx` `SharePanel` (a real fault React 19 brought out): when "Stop sharing" fails because the server cannot be reached, the panel sets its message and then reads the share list again, which fails too; the failed read set the list to nothing and the whole panel, message included, disappeared. React 18 painted the message for a moment first; React 19 renders both together, so the player never saw "Sharing could not be stopped. Try again." A read again that fails now keeps the list that is shown (the first read failing still shows no panel, as before). `wording0114pages.test.tsx` "says counts in words..." failed on React 19 without this (2 of 2 runs) and passes with it (3 of 3). *(2026-12-06, a documentation check: the panel is `DecksPage.tsx` `ShareLine` since spec 0137, a71d379a; `SharePanel` is gone.)*
- `battlefield/pauseScreen.test.tsx`: React 19's `act()` costs more per call than 18's. One test lets ten minutes pass in 50 ms steps (12,000 `act` calls): 1.2 s alone and 3.3 s in the full run on React 18, 1.5 s alone and 8.5 s in the full run on React 19, past the 5 s limit. Its nine-minute stretch now goes a second at a time (`tick(ms, step)`); what it checks is unchanged. 0.7 s now.
- Nothing else: no `defaultProps`, `propTypes`, string refs, `findDOMNode`, `react-dom/test-utils` or no-argument `useRef` in the code; `act` comes from Testing Library; `forwardRef` still works. The vitest run prints no React warning.

**The probes that read React's insides still measure.** `e2e/speed-kit.ts`'s RECORDER and `tools/measure/timeline-probe.ts` stand in for React's DevTools hook; React 19.3.1 still calls `inject` and `onCommitFiberRoot`, its fiber tags (function 0, class 1, host 5, forwardRef 11, memo 14 and 15) and its `PerformedWork` flag (1) are unchanged, and `__reactProps$` (`fixes0096.test.tsx`) is still the props key. Re-proved on the page, not assumed:

- A one-off check (not committed) signed in at 1920x1080 and opened the Deck Depot, the lobby and Admin with each probe installed, on stack B with step 6's React 18 image and then this one: timeline-probe's commits 6, 11, 8 (React 18) and 5, 6, 5 (React 19); the RECORDER's fiber walk 5, 11, 7 commits with 52, 91, 81 components rendered (React 18) and 5, 6, 5 commits with 52, 55, 61 (React 19); no walk error and no empty commit in either. React 19 needs fewer commits to load the lobby and Admin; the Deck Depot is the same.
- `e2e/match-speed.spec.ts` (spec 0095's real game), same PC, before and after: re-renders per game update (GameScreen / a plate):

| Moment | React 18, 1x | React 19, 1x | React 18, 4x | React 19, 4x (two runs) |
| --- | --- | --- | --- | --- |
| hover (renders/s) | 20.5 | 19.4 | 20 | 10.7; 16 |
| cast | 1 / 0.4 (100 updates, 335 renders/s) | 1.1 / 0.4 (71, 321) | 0.9 / 0.4 (80, 277) | 1.3 / 0.5 (33, 189); 0.8 / 0.4 (101, 278) |
| combat | 0.9 / 0.4 (172, 374) | 0.8 / 0.3 (177, 341) | 0.7 / 0.4 (118, 235) | 0.7 / 0.3 (123, 222); 0.8 / 0.4 (183, 344) |
| end | 1.4 / 0.7 (33, 90) | 1.2 / 0.7 (33, 81) | 1.1 / 0.6 (33, 81) | 1.0 / 0.7 (23, 78); 1.1 / 0.6 (33, 77) |

  Non-zero and alike, within every count budget (2 per update); idle renders and repaints 0 both. The page's JavaScript per update at 4x: React 18 cast 8.5 and combat 9.15 ms (over its 8.5 budget: that run failed on it); React 19 first run cast 13.28 (over 12; a moment that caught only 33 updates, the test's own share 5.1 ms of it) and combat 7.37; second run cast 5.53 and combat 5.71, passing. The 1x test passed on both; deltas 0 mismatches and 0 resyncs throughout. The glow comparison (F-0095-B) gave the same numbers on both.

**eslint-plugin-react-hooks 7.x: held at 5.2.0 for an owner decision.** 7.1.1 (2026-04-17, the newest) adds the React Compiler's rules to `recommended`. Run on this code it reports **686 errors**: `react-hooks/refs` 588 (23 files; 406 in `GameScreen.tsx`, 131 in `Board.tsx`: a ref read during render, as in `AdminPage.tsx`'s `latest.current = { lists, overviewData }`, the "latest value" pattern the speed work relies on), `set-state-in-effect` 49 (18 files, e.g. `Shell.tsx`'s `useEffect(() => setMenuOpen(false), [pathname])`), `purity` 27 (`Date.now()` in render), `immutability` 15, `preserve-manual-memoization` 7. Too many to fix inside a version step and mostly deliberate patterns, so neither fixed nor silenced: the choice is the owner's (keep 5.2.0; take 7.x with only the two rules 5.x has; or take 7.x and rework the flagged code as its own spec). React 19 runs with 5.2.0's rules unchanged (it says nothing new). *(Decided by the owner 2026-12-02: the second choice, in spec 0131, which also fixes the 13 real minor risks a study of the 686 found.)*

**Proof (RUN 2026-12-01, on 62cab421 + this change):**

- Local gates all PASS: worker tests forward and reversed; server ktlint + detekt + tests, 922 tests, 0 failures, 64 skipped (step 6's; 64 because the real exports were in this worktree's `Test Deck/` for the browser specs); `npm ci`, tsc (app and e2e), eslint, prettier, vitest, vite build, doc refs, check-deltas, as-sent traces, test switch.
- vitest **2,045 tests, 0 failures** (the same 2,045 as on React 18, run on 62cab421).
- The image on the second local stack (port 8081): its bundle carries React 19.3.1 and no 18.3.1.
- Browser specs against it, one worker: `match.spec.ts` (the real game: both seats 3 deltas, 2 whole boards, 0 resyncs, 0 mismatches; its second test is `test.fixme`, as on main), `lobby.spec.ts`, `decks.spec.ts`, `battlefield.spec.ts`, `match-pause.spec.ts` (a silent drop paused the game for the host in 6.2 s; back, it resumed 5.3 s after; 62 deltas, 0 mismatches), `kept-data.spec.ts`: **38 passed, 2 skipped** (the `fixme`, and `match-moments.spec.ts`, whose deck CI builds); then with that deck built (`scripts/make-ci-deck.mjs`, as CI does) `match-moments.spec.ts` **passed** (121 deltas each seat, 0 mismatches). Plus `match-speed.spec.ts` above.
- 1920x1080 screenshots, React 18 image then React 19 image, same accounts and data: the lobby identical to the pixel; the Deck Depot (list, and a deck open) 6 and 7 pixels apart; Admin differs only in its counts (sign-ins and sessions made between the two runs). The game board mid-turn (`match-speed.spec.ts`'s moments): same layout, plates, phase list, hand fan and table rows.

### Step 8 — the frontend's build and test tools (2026-12-02)

Versions checked against npm on 2026-12-02 (RUN). One commit per tool, each proven before the next.

#### 8a — Vite 8.4.1

| | Old | New |
| --- | --- | --- |
| vite | 7.3.8 | 8.4.1 (the newest; a patch of 8.4.0, 2026-11-26) |
| @vitejs/plugin-react | 4.7.0 | 6.3.1 (the newest; it takes `vite ^8`) |
| vitest | 5.1.2 | 5.1.2, unchanged: the newest, and it takes `vite ^6.4 \|\| ^7 \|\| ^8` |

Vite 8 bundles with Rolldown instead of Rollup and esbuild (`npm ci` installs 13 packages fewer). `npm audit`: 0 vulnerabilities.

**What Vite 8 needed:**

- `vite.config.ts`: `build.rollupOptions` is `build.rolldownOptions` (Vite 8's name; the old one is a deprecated alias). The file names are unchanged: `assets/[hash].js`, `assets/[hash][extname]`.
- `vite.config.ts` imports `./src/earlyPages.ts` with its extension: Vite 8 warned on every build that the extensionless import will not work with its native config loader (planned as a later major's default). `tsconfig.e2e.json`, which checks `vite.config.ts` through `tools/bundle/manaFiles.test.ts`, allows the extension (`allowImportingTsExtensions`; the project already has `noEmit`).
- `earlyPages.ts`: a comment (Rolldown's `OutputChunk`). Nothing else: the `earlyFiles()` plugin's `transformIndexHtml` still gets `ctx.bundle`, and Rolldown's chunks still carry `fileName`, `isEntry`, `imports`, `moduleIds` and Vite's `viteMetadata.importedCss`.

**`earlyFiles()` and the build output, re-proved** (the same source built with 7.3.8 and with 8.4.1):

- `early.test.ts` and `tools/bundle/manaFiles.test.ts` pass, and the built `index.html`'s `pa-early` block has the same shape: 33 files (29 scripts, 4 styles); per page `/play` 17, `/hall` 16, `/decks` 15, `/account` 13, `/admin` 14, `/game` 22, `/watch/` 22, `/status` 3, styles in the same places.
- Every built file is still `assets/<8-character hash>.<ext>` (375 files, none other), the manifest is still `.vite/manifest.json` with one entry, and the server's sign-in file list (`SignedInGate.signInFiles`, read from it) is the same 14 files: 1 script, 1 style, 1 WebP, 11 fonts. The 240 WebP pictures, 68 PNGs (the mana symbols among them, still files) and 11 fonts are byte for byte the same sizes. `index.html` still has the font preload, the entry script, its style and `pa-early`.
- The build takes 0.36 s instead of 3.8 s, and no longer warns about a chunk over 500 kB.

**Bundle sizes (gzip -9 of `dist/assets`, RUN):**

| | Vite 7.3.8 | Vite 8.4.1 |
| --- | --- | --- |
| entry script | 299,135 B (95,167 gz) | 296,806 B (93,102 gz) |
| entry style | 3,407 gz | 3,436 gz |
| all scripts | 38 files, 2,239,311 B (705,348 gz) | 51 files, 1,798,610 B (568,107 gz) |
| all styles | 5 files, 50,618 gz | 5 files, 50,537 gz |
| largest script | 847,192 B (242,002 gz; PixiJS, the Status page's renderer check) | 311,821 B (101,686 gz) |

Rolldown leaves out more of PixiJS that is never used: the Status page's first visit went from 409.6 KB to 298.7 KB.

**The loading measure (P11-E4/E5), before and after, on stack B** (`node ci/measure.mjs loading --runs 3 --engines chromium --links local,slow4g`, the whole measure, three runs each, medians; RUN):

| Slow 4G | first visit KB, before → after | usable cold ms | usable reload ms |
| --- | --- | --- | --- |
| sign-in | 180.7 → 178.8 | 1225 → 1225 | 206 → 214 |
| lobby | 260.5 → 257.8 | 2234 → 2265 | 689 → 689 |
| Hall | 485.2 → 482.0 | 2197 → 2267 | 694 → 702 |
| Deck Depot | 364.0 → 360.8 | 2200 → 2243 | 681 → 690 |
| Account | 225.0 → 234.4 | 2149 → 2187 | 694 → 713 |
| Admin | 272.1 → 269.6 | 2138 → 2231 | 691 → 691 |
| Status | 409.6 → 298.7 | 1738 → 1761 | 719 → 715 |
| game | 689.4 → 667.4 | 3479 → 3374 | 689 → 692 |
| spectate | 686.6 → 672.3 | 3457 → 3428 | 703 → 689 |
| room, Start match at once | 359.5 → 329.7 | 4656 → 4332 | |

First-visit bytes went down everywhere but Account (one run of three fetched one more chunk ahead: 222.5, 234.4, 234.4; locally all three were 222.5, down from 225.1). The pages' cold times came out 1-4% slower in that pair of runs, an hour apart, so the same pages were measured again back to back (slow 4G only, three runs each, Vite 8 then a Vite 7 image of the same source): sign-in 1251 → 1229, lobby 2296 → 2260, Hall 2215 → 2250, Deck Depot 2193 → 2217, Account 2144 → 2217, Admin 2206 → 2192, Status 1751 → 1749; reloads 686-730 → 686-717. No direction: each page within ±3.4%, inside the measure's own ±10%. Not worse. Every reload stays under E5's 900 ms; the cold pages were over E5's 2.0 s before this step too (Phase 11's exit gate).

**Proof (RUN 2026-12-02):** tsc (app and e2e), eslint, prettier, vitest **2,058 tests, 0 failures**, vite build. The image on stack B (its `index.html` names the same entry as the local Vite 8 build): `match.spec.ts`, `lobby.spec.ts`, `decks.spec.ts`, `battlefield.spec.ts`, `match-webp-pictures.spec.ts`: **35 passed, 2 skipped** (`match.spec.ts`'s `test.fixme`, and `decks.spec.ts`'s real Deck Builder export, not yet copied into the worktree; it ran at the end of step 8).

**2026-12-02, fix-forward: the waiting player's plate glow stood still under Vite 8.** CI run 46900349424 (1f6c8891), "Browser tests (match 1/8)": `match-speed.spec.ts` "F-0095-A, F-0095-B · at real speed" failed both attempts at line 788, the glow's animated properties `[]` (ROADMAP Flakes). Step 8a's proof had not run `match-speed.spec.ts`. It was the page, not the test:

- **Cause.** Vite 8 minifies CSS with Lightning CSS (1.33.0) where Vite 7 used esbuild. Lightning CSS writes an `animation` shorthand that names no keyframes as `animation: none`, dropping its duration, timing and repeat. `game.css` gives both glow layers `animation: 2.4s ease-in-out infinite` in the shared `.gs-seat-deciding::before, ::after` rule and their names in each layer's own rule. Built CSS, Vite 7 (an earlier build of the same rule): `.gs-seat-deciding:before,.gs-seat-deciding:after{…;animation:2.4s ease-in-out infinite}`; Vite 8: `…{…;animation:none;…}`, then `animation-name:gs-deciding-strong` / `gs-deciding-soft`. Each layer had a 0 s animation that ran once: players saw the strong glow standing still, with no breathing. A blank page with each build's CSS (`document.getAnimations()`): Vite 7 and the fixed Vite 8 run `gs-deciding-strong` and `gs-deciding-soft`, 2400 ms, infinite. The un-fixed Vite 8 build runs neither.
- **Fix (Vite 8 kept).** That rule now uses the three longhands (`animation-duration: 2.4s; animation-timing-function: ease-in-out; animation-iteration-count: infinite`), which Lightning CSS keeps as written. Switching `build.cssMinify` back to `"esbuild"` would have needed esbuild installed again, and Vite 8 no longer installs it. The only other shorthand without a name, the breathing card and life glow (`animation: 1.8s ease-in-out var(--breath-delay, 0s) infinite`), was kept, because Lightning CSS leaves a value with `var()` alone. All 95 `@keyframes` in the built CSS are still named by an animation there. The built `animation:none` count is 39, the same as the source's own. The stack's countdown ring (`bf-stack-clock`), the card and life breath, the big-card breath and the split-second ring run the same in all three builds.
- **Gate.** `tools/bundle/cssMinify.test.ts` puts every style file under `src/` through Lightning CSS with Vite 8's default targets. It fails if any animation comes out `none` that went in as something else. Bite: it fails on the un-fixed `game.css` and passes on the fixed one.
- **Proof (RUN, stack B, the fixed image).** `match-speed.spec.ts` at real speed: passed. Glow properties `gs-deciding-soft::after:opacity`, `gs-deciding-strong::before:opacity`. Against the old animated box-shadow, glow mean 0.25-0.58 and worst 1-4, ring mean 1.99-9.69. The first run's glow passed the same way, but the test failed earlier, at line 785, on a local-only frame budget ("1x combat: slowest frame 140.9 > 120"; timings are enforced only off CI). Looked at: the plate at 0 ms shows the strong glow and at 1200 ms the soft one (`test-results/speed/plate-glow-0095-0.png`, `-2.png`). `battlefield.spec.ts`, `match.spec.ts`, `lobby.spec.ts`: 24 passed, 1 skipped (the `test.fixme`). Loading measure (`--links slow4g --runs 3`, medians): first visit lobby 257.9 KB (step 8a 257.8) and game 683.1 KB (step 8a 667.4). The game's difference is its card pictures, which vary with the shuffled hand: imageKb was 118.2-123.5 across these three runs. Its scripts are 402.8 KB in every run, and spectate is 672.3, the same as step 8a. Built output, fixed against un-fixed: the same 51 scripts at the same sizes (1,798,588 B). The game's style file is 82 B larger, 25 B gzipped.

#### 8b — ESLint 10.16.0

| | Old | New |
| --- | --- | --- |
| eslint | 9.39.5 | 10.16.0 (the newest) |
| @eslint/js | 9.39.5 | 10.0.1 (the newest; it takes `eslint ^10`) |
| typescript-eslint | 8.74.0 | 8.74.0, unchanged: the newest stable, and it takes `eslint ^8.57 \|\| ^9 \|\| ^10` and `typescript >=4.8.4 <6.1` |
| eslint-plugin-react-hooks | 7.1.1 | 7.1.1, unchanged (spec 0131): it takes `eslint ^10`; still only `rules-of-hooks` and `exhaustive-deps` |

`eslint.config.js` is unchanged: it was already a flat config, which is all ESLint 10 reads. `npm audit`: 0 vulnerabilities.

**New findings, fixed, no rule changed.** ESLint 10's `js.configs.recommended` adds `no-useless-assignment`; it found 7, each a variable given a first value that no path ever reads, because every branch (or both `try` and `catch`) assigns it before it is used. Each is now declared without the dead value, and TypeScript's definite-assignment check proves every path still assigns it: `ReportDialog.tsx` (`shot`), `battlefield/GameChat.tsx` (`win`), `battlefield/OpeningHand.tsx` (`title`, `line`, `buttons`: all three branches set them), `battlefield/theirCast.ts` (`faceUp`: graveyard, exile and library each set it), and `battlefield/fixes0088.test.tsx` (`middle`, now a `const` where it is first known). No behaviour changes.

**Proof (RUN 2026-12-02):** eslint 0 problems with `--max-warnings=0`; tsc (app and e2e), prettier, vitest **2,058 tests, 0 failures**.

#### 8c — jsdom 31.0.1 (tests only)

| | Old | New |
| --- | --- | --- |
| jsdom | 25.0.1 | 31.0.1 (the newest; it needs Node `^24.15`: the PC has 24.21.0, CI and the image 24.23.0) |
| vitest | 5.1.2 | 5.1.2, unchanged: the newest stable (5.2.0 is a beta), and it already takes `vite ^8` and any jsdom |

`npm audit`: 0 vulnerabilities. Nothing that ships changed: jsdom runs only under vitest.

**What jsdom 31 needed: the tests, not the app.** On first run 46 of the 2,058 tests failed, in 16 test files, for two reasons, both jsdom becoming more like a browser:

- **Inline styles are kept as a browser keeps them.** jsdom 29 replaced the `cssstyle` package with its own CSS object model, and an element's `style` now reads back the way Chrome's does: numbers to six significant digits (`765.0507679484452px` reads `765.051px`), a bare `0` length as `0px`, `-0` as `0`, hex colours as `rgb()`, a box shadow's colour first. Our code hands the browser raw strings (a keyframe's transform, a `placement()` in full precision), and the tests compared those strings with what the element's style said, which only matched while jsdom kept strings as given. A new test-only helper, `src/test-css.ts`, puts a value through the same door before comparing: `asTransform`, `asColour`, `styled(property, value)` (each throws on a value the style refuses, so two refused values never compare equal); and positions read back out of a style are compared within `STYLE_PX`, 0.01 px (six significant digits keep 0.005 px of a coordinate on any screen under 10,000 px; a centre or a difference adds two), with `expectNearPx`. Six transform parsers accept `0px` for `translate3d`'s z, and two z-delay checks expect `0`, not `-0`. Files: `Board.test.tsx`, `fixes0057`, `0062`, `0068`, `0073`, `0074`, `0079`, `0081`, `0087`, `0091`, `0092`, `0094`, `0099`, `0106`, `0110screen`, `0123` (`.test.tsx`). Every check still checks what it did: moving `placement()`'s x by 1 px (a one-off mutation, reverted) failed 15 of these tests.
- **React stopped hearing `animationend`.** jsdom 31 has no `AnimationEvent`, but its style now knows `WebkitAnimation`; React chooses which event to listen for from those two, and with that pair it listens for `webkitAnimationEnd`, so an `onAnimationEnd` never heard the `animationend` the tests fire (and every browser sends). Two tests caught it: `fixes0058` (the "Nothing to do" note never left) and `fixes0083` (a Room's door stayed "opening"). Every browser we support has `AnimationEvent`, so the test page gets one too: `src/test-env.ts`, imported first by `test-setup.ts`, before react-dom loads.

**Proof (RUN 2026-12-02):** vitest **2,058 tests, 0 failures**, twice; tsc (app and e2e), eslint, prettier.

#### 8d — Playwright re-checked: stays 1.64.1

npm on 2026-12-02 (RUN): the newest stable `@playwright/test` is still **1.65.2** (2026-12-01), the line whose Firefox 159 crashes in `helpers.ts` `shareOpenDeckWith` on Linux (step 1 follow-up); 1.66.0 exists only as `next` alphas (`1.66.0-alpha-2026-12-02`). No newer release to try, so no test branch was pushed and no CI run was started. `@playwright/test` stays **1.64.1**; check again when 1.66.0 is stable.

#### 8e — Playwright 1.65.2 tried on CI: Firefox still crashes, stays 1.64.1

Owner, by prompt, 2026-12-02: "Try 1.65.2 on a test branch" (move if Firefox no longer crashes, otherwise stay held and record why). Branch `test/playwright-1.65.2` (commit a7494181: only `@playwright/test` 1.64.1 -> 1.65.2, its lock file, the index and README), CI run 47018973597 (workflow_dispatch), RUN 2026-12-02:

- 1.65.2 brings Chromium 159.0.8154.6 (rev 1255), WebKit 27.2 (rev 2388) and **Firefox 159.0, rev 1572: the same build that crashed in step 1** (`node_modules/playwright-core/browsers.json`; CI's log: "Firefox 159.0 (playwright firefox v1572)").
- "Other engines (firefox)" **failed with the same crash**: `locator.evaluateAll: Page crashed` at `e2e/helpers.ts` `shareOpenDeckWith`'s `evaluateAll` (via `match-helpers.ts` `sharedDeck`), in `e2e/match-webp-pictures.spec.ts` "card pictures come as WebP and draw" on both attempts (flaky-report: "0 flaky, 1 failed on every attempt") and in both of `tools/measure/loading.spec.ts`'s game measures ("room, game and spectate" and "start match"). The page-loading measure and `hidden-tab.spec.ts` passed. Deterministic, the step 1 signature, so not a flake and not re-run.
- Everything else passed with Chromium 159 and WebKit 27.2, no retries: "Browser tests" (other) 97 passed, the eight match shards 92 passed, "Other engines (webkit)" 6 passed; every flaky-report "0 flaky". The run's conclusion reads "success" only because "Other engines" is `continue-on-error`; promotion was skipped (not main).
- Not a behaviour change in the game: the crash is in Playwright's own injected main-world evaluate, which a player's Firefox never runs (step 1 follow-up).

`@playwright/test` stays **1.64.1** (the pin on main never moved; the trial branch is not merged). Lifts with a Playwright that ships a newer Firefox build than rev 1572 and passes the "Other engines" job; 1.66.0 is still only `next` alphas.

#### 8f — Playwright 1.66.1 tried on CI: Firefox passes, moved (2026-12-26)

The owner, 2026-12-25: "Try it after part 1"; and 2026-12-26, by prompt: "Move main". Branch `test/playwright-1.66.1` (commit b30e3f54, on 79cc6316: only `@playwright/test` 1.64.1 -> 1.66.1, its lock file, the index and README), CI run 51877492779, RUN 2026-12-25:

- 1.66.1 brings Chromium 161.0.8219.4 (rev 1260), Firefox 162.0.1 (rev 1589, not the crashing 1572) and WebKit 27.2 (rev 2413).
- "Other engines (firefox)" passed, read in its own log: `match-webp-pictures.spec.ts` and all three of `tools/measure/loading.spec.ts`, the tests that crashed on 1.65.2, and the hidden-tab, whole-game and header tests.
- Every other job passed too; every flaky-report says "0 flaky, 0 failed on every attempt".

The hold of step 1's follow-up is lifted. `scripts/version-watch.py` keeps 1.65.2 as the newest refused version (`PLAYWRIGHT_REFUSED`).

#### Step 8's proof, on the last commit (RUN 2026-12-02)

- Local gates all PASS: worker tests forward and reversed, server ktlint + detekt + tests, `npm ci`, tsc (app and e2e), eslint, prettier, vitest (2,058), vite build, doc refs, check-deltas, as-sent traces, test switch. (A first run had vitest's `pauseScreen.test.tsx` ten-minute test time out at 5.2 s against its 5 s limit while the stack B image was building beside it; it takes 0.7 s alone on jsdom 31 and on jsdom 25, and 2.8-2.9 s inside a full run on either, so not this step's. The run that counts had nothing beside it.)
- The image on stack B, browser specs, one worker: `match.spec.ts` (the real game: both seats 8 and 6 deltas, 0 resyncs, 0 mismatches; its second test is `test.fixme`), `lobby.spec.ts`, `decks.spec.ts` (with the real Deck Builder export this time: "a real package imports and its artwork renders" passed), `battlefield.spec.ts`, `match-webp-pictures.spec.ts`: **36 passed, 1 skipped** (the `fixme`).
- Looked at, 1920x1080: the lobby (players, Play a game, Open rooms, chat), the Status page (every row Ready, "Pixi Renderer Ready", one live renderer: PixiJS still works after Rolldown left out its unused parts), and a frame of `match.spec.ts`'s game: the opening hand's seven card pictures, "Keep these seven" and "Mulligan", both players at 20 life with 58 cards in library.

### Step 9 — GitHub Actions, and a retry for pulling the candidate (2026-12-02)

Versions checked against each action's GitHub releases on 2026-12-02 (`gh release list`, RUN), and each major's release notes read. Pinned by exact tag, as before (ENV-003). The runner stays `ubuntu-26.04`: the newest Ubuntu image GitHub offers (runner-images releases, 2026-11-30).

| Action | Old | New | What changed for us |
| --- | --- | --- | --- |
| actions/checkout | v5.1.0 | v7.0.1 | Nothing. v6 keeps the token in a separate file (we never push from a job); v7 refuses to check out a fork's pull request under `pull_request_target` or `workflow_run` (we use `pull_request`, `push`, `schedule` and `workflow_dispatch`). `fetch-depth: 0` unchanged. |
| actions/setup-java | v5.7.0 | v6.3.0 | **`problem-matcher: true` added to all four.** *(2026-12-06, a documentation check: three `setup-java` steps since spec 0152 Amendment 2, b571ecad; all three have it.)* 6.3.0 stopped turning Java compiler output and uncaught exceptions into annotations by default; on, as before. `distribution: temurin` and the two-JDK `java-version` list unchanged; we cache Gradle ourselves (`actions/cache`), so v6's separate wrapper cache does not apply. |
| actions/setup-node | v5.0.0 | v7.2.0 | Nothing. v6 limited automatic caching to npm (we name `cache: npm` and the lock file); v7 dropped a dummy `NODE_AUTH_TOKEN` (we set no `registry-url`). 7.2.0 is hours old; CI's run is its proof. |
| actions/cache | v6.1.0 | v6.1.0 | Unchanged: the newest (there is no v7). |
| actions/upload-artifact | v6.0.0 | v7.0.2 | Nothing. v7 adds `archive: false` for one unzipped file (default stays zipped, so names and contents are as before); 7.0.2 retries the service's 429s. The `!` exclusion in the engines upload still works (unchanged `path` input). |
| actions/download-artifact | v7.0.0 | v8.0.2 | Nothing. `pattern` + `merge-multiple: true` unchanged; v8 fails on a digest mismatch instead of warning (stricter, wanted) and unzips only zipped artifacts (all of ours are). |
| docker/login-action | v4.6.0 | v4.8.0 | Nothing (Docker Hub OIDC and ECR changes only). |
| docker/setup-buildx-action | v4.4.1 | v4.4.1 | Unchanged: the newest. |
| docker/build-push-action | v7.4.0 | v7.4.0 | Unchanged: the newest. |

`ci.yml` 37 `uses:`, `forge-watch.yml` 1 (`actions/checkout`). Every action now runs on node24 (each `action.yml` read at its tag). *(2026-12-06, a documentation check: `ci.yml` has 32 `uses:` and three `setup-java` since spec 0152 Amendment 2 (b571ecad) folded the Lab benchmarks job into the server tests; `release.yml` (spec 0146) and `version-watch.yml` (a969f1e4) each add one `actions/checkout`, at the same versions.)* *(2026-12-06, a documentation check: the count fell to 30 first, with the ghcr.io sign-in change below (4b9eeb6c: eight `docker/login-action` out, one sparse `actions/checkout` in the publish job); it rose to 34 with the browser package cache (a3121e5a, 826177d9: `actions/cache/restore` and `actions/cache/save`), and b571ecad took it to 32.)*

**The candidate pull, retried.** Twice in a day a job failed pulling our own candidate image: `failed to copy: httpReadSeeker: failed open: failed to do request: Get "https://ghcr.io/v2/rudeleft/proxic_arena/...": EOF` (CI runs 46751831166 "Server tests (1/3)", a manifest; 46816518813 "Browser tests (match 1/8)", a layer; ROADMAP Flakes). A new `ci/retry.sh` runs a command up to 3 times, 15 s apart (`RETRY_TRIES`, `RETRY_WAIT`), prints a `::warning::` for each failed try and a red `::error::` with the command and its exit code when it gives up, and exits with that code. Used, the same one line, in all five places CI pulls the candidate: the three "Take the Forge worker and resources from the image" steps (server tests, Mechanics Lab, Lab benchmarks) and both "Start the candidate stack" steps (browser tests, other engines). The two stacks also pull the database image (Docker Hub) through it before `up` (`docker compose ... pull postgres`; the candidate is `pull_policy: never`), so `up` downloads nothing. Not wrapped: the image build's base images (BuildKit inside `build-push-action`), and the server tests' Testcontainers pulls (Testcontainers 2.0.5 retries a failed pull itself for its image pull timeout: `RemoteDockerImage.PULL_RETRY_TIME_LIMIT`). *(2026-12-06, a documentation check: four places since spec 0152 Amendment 2 (b571ecad): the Lab benchmarks job, its pull with it, went into the server tests job.)*

Tested locally (RUN): a command that always fails (exit 7) ran 3 times and `retry.sh` exited 7 with the `::error::` line; one that fails twice then works exited 0 after 3 tries; one that works ran once; arguments with spaces and `$` arrive unchanged; no command exits 2 with its usage; the default wait is 15 s; and a fake `docker` that answers the ghcr EOF once, then pulls, inside `bash -e` as GitHub runs a step: one warning, then the step carried on. `docker compose -f docker-compose.yml -f docker-compose.ci.yml --dry-run pull postgres` pulls only the database image.

**The ghcr.io sign-in, retried too (2026-12-02, after the 1.79.0 release run).** In CI run 46936177219 ghcr.io failed at the sign-in itself, which had no retry: jobs died at `docker/login-action@v4.8.0` with `Error response from daemon: Get "https://ghcr.io/v2/": EOF` (and an EOF fetching the token). All eight sign-ins (changes, build, server tests, Mechanics Lab, Lab benchmarks, browser tests, other engines, publish) now run `sh ci/ghcr-login.sh` with `GHCR_USER: ${{ github.actor }}` and `GHCR_TOKEN: ${{ secrets.GITHUB_TOKEN }}` in the step's env, and `docker/login-action` is no longer used. The script hands `ci/retry.sh` (same policy: 3 tries, 15 s, warnings, a red `::error::`) the command `sh -c 'printf "%s" "$GHCR_TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin'`, so the token is written to docker's stdin again on every try (a pipe outside the retry is read once: try 2 would get an empty password), is never on a command line (printf is a builtin), and the retry's messages print the command with `$GHCR_TOKEN` unexpanded. Chosen over keeping login-action with a retried fallback step on failure because that would be two sign-in steps per job (16, plus `continue-on-error` and an id each) and still need this script for the fallback. login-action's post step signed out; each of the eight jobs now ends with `Sign out of ghcr.io` (`if: always()`, `docker logout ghcr.io`). The publish job had no checkout; it now checks out only `ci/` (sparse) for the script. The job permissions are unchanged (`contents: read`, `packages: write`). Tested locally (RUN) with a fake `docker` first on PATH, inside `bash -e` as a step runs, with a token containing `$`, quotes and backticks: failing twice with the ghcr EOF then succeeding exited 0 after 3 tries, two warnings, 30 s; always failing exited 1 after 3 tries with the `::error::`; succeeding at once ran docker once; every try received the exact token on stdin, `--password-stdin` on every command line, and the token appeared in no output and no argument; a missing `GHCR_TOKEN` exits 2 with an `::error::`; and, as the control, one pipe piped into `retry.sh docker login ...` gave try 2 and 3 an empty password. Both workflows load with Python's `yaml`, and a script over the loaded YAML checked: no `docker/login-action` left, each of the eight jobs has one sign-in step, after a checkout, with exactly that env, and ends with the sign-out step; no `run:` mentions `GITHUB_TOKEN`. Proof in CI: the first run of the pushed commit (ROADMAP Flakes). *(2026-12-06, a documentation check: seven jobs sign in since spec 0152 Amendment 2 (b571ecad) folded the Lab benchmarks job into the server tests; `release.yml` (spec 0146) signs in the same way.)*

**`playwright install-deps`: no retry, and why.** The 23-minute step (CI run 46807238629, "Other engines (webkit)", attempt 1) was a slow mirror, not a hang: its log says "Fetched 139 MB in 22min 5s (105 kB/s)" from `us-west-2.ec2.archive.ubuntu.com`, every package arriving, no error; the re-run fetched the same 139 MB in 16 s. A timeout and retry would ask the same machine's mirror again (keeping what it had fetched, so it only resumes), and stopping `apt-get` under `sudo` part-way through installing can leave dpkg locked or half-configured for the retry. Recorded in ROADMAP Flakes as open; if it comes back, the fix is keeping the downloaded packages between runs. *(2026-12-06, a documentation check: it came back, and since a3121e5a and 826177d9 (2026-12-03) `ci/browser-deps.sh` keeps the downloaded packages between runs, in a cache keyed on the engine, the runner image and the Playwright version.)*

**Checks (RUN 2026-12-02):** `actionlint` is not installed (not installed for this, per decision 6). Both workflows load with Python's `yaml` (10 jobs and 1), and a script over the loaded YAML checked: every `uses:` pinned `owner/name@vX.Y.Z`, every `setup-java` has `problem-matcher: true`, every step that runs `docker pull` runs it through `ci/retry.sh`, and both stacks pull the database before `up`. `scripts/check-question-record.py` (reads `ci.yml`'s Lab list): OK.

**Local gates (RUN 2026-12-02, on this step's files):** worker tests forward and reversed, server ktlint + detekt + tests, `npm ci`, tsc (app and e2e), eslint, prettier, vite build, doc refs, check-deltas, as-sent traces, test switch: PASS. vitest: the first full run had one test time out, `pauseScreen.test.tsx` "the plate says Dropped for a minute, then Away · N min…" at 6.1 s against its 5 s limit (the same test as in step 8's first run; nothing in this step touches the frontend); alone it passed (13 of 13, 2.9 s), and the full suite then passed, **2,058 tests, 0 failures**. Recorded in ROADMAP Flakes. The step's proof is CI's run of the pushed commit (the Proof column).

### Step 10 — PostgreSQL 18.7: built and rehearsed (2026-12-02); the live move waits for the owner

Built and rehearsed only: nothing touched the Unraid host. The live move is the owner's, with the runbook, `docs/operations/POSTGRES_18_UPGRADE.md` (the Proof column's last item).

| | Old | New |
| --- | --- | --- |
| `postgres` image (`docker-compose.yml`, `docker-compose.dev.yml`, `TestPostgres.kt`) | `16.16-alpine@sha256:f2f98726...` | `18.7-alpine@sha256:0115267ab5a509022df9319c77be365cef335adb71556c75f60f5360ee247e71` |
| the database's mount (`docker-compose.yml`, `docker-compose.dev.yml`, `docker-compose.unraid.yml`) | `/var/lib/postgresql/data` | `/var/lib/postgresql` (the data in its `18/docker` folder) |
| PostgreSQL JDBC driver, Flyway | 42.7.15, 13.13.0 | unchanged: each the newest on Maven Central (2026-12-02) |

Checked (RUN 2026-12-02): Docker Hub's newest 18.x is 18.7 (`18.7-alpine` pushed 2026-11-21; no `18.8` tag); the digest is the tag's manifest list (`docker buildx imagetools inspect`). Flyway 13.13.0 on 18.7 logs `Database: ... (PostgreSQL 18.7)`, validates, and gives no unsupported-version warning; the 42.7.15 driver connects (server, Testcontainers, the rehearsal). `docker-compose.ci.yml` names no database image (CI takes it from `docker-compose.yml`); no migration changed.

**The mount, and why the image's own PGDATA.** From 18 the official image's `PGDATA` is `/var/lib/postgresql/18/docker` and its volume `/var/lib/postgresql` (docker-library/postgres#1259). We take that as it is rather than setting `PGDATA` back to `.../data`: one mount at `/var/lib/postgresql`, the data in a folder named for its major. That is what keeps the next major sane: 19 makes `19/docker` beside `18/docker` in the same mount, so both are visible to one container (the shape `pg_upgrade --link` needs) and nothing has to be re-mounted. On Unraid the host folder stays `v2/postgres`, so the database is `v2/postgres/18/docker`; the 16 files are moved aside to `v2/postgres-16`. Two bonuses, both seen in the rehearsal: (1) the "directory exists but is not empty" problem (`name`/`project_name` files from the Compose plugin) cannot recur, because `initdb` makes its own subfolder; (2) the new compose files meeting the 16 files (a `git pull` without the runbook) cannot start an empty database: the 18 image refuses, restart-looping with `Error: in 18+, these Docker images are configured to store database data in a format...`, and the server never starts. Kept, not renamed: the local named volumes (`postgres-data`, `postgres-dev-data`), so a developer's 16 stack fails the same loud way rather than coming up empty (UPDATING.md, "Local stacks after PostgreSQL 18"). The Unraid `init-data` helper is about `/data` (the server's uid) and is unchanged; the init problem it was thought to work around is the `v2/` subfolder, now explained in `docker-compose.unraid.yml` beside the new mapping.

**18's new defaults, and whether they matter (RUN on both versions):** data checksums on for a new cluster (16's: off) — they block `pg_upgrade` from 16 but not a dump and restore, which is one reason the runbook dumps; `password_encryption` `scram-sha-256` on both, and the database role's stored password is SCRAM on 16, so 18's MD5 deprecation does not apply; `io_method` `worker` (new in 18, nothing to set); every database `libc`, `en_US.utf8`, UTF8 on both, so text sorts as before. The `POSTGRES_*` variables are unchanged.

**Why dump and restore, not `pg_upgrade`:** `pg_upgrade` needs the 16 and 18 binaries in one container (the official images carry one each), and refuses a 16 cluster without checksums into an 18 one with them. The dump is plain SQL, and the 16 folder is never written to, so it stays the rollback.

**Rehearsal (RUN 2026-12-02, stack B, port 8081).** The runbook's commands, step by step, with the Unraid folders played by one Docker volume (`/mnt/user/appdata/proxic_arena` as a volume, `v2/postgres` a subpath of it mounted exactly where `docker-compose.unraid.yml` mounts it; the `mv`/`mkdir`/`ls` run in a helper container at the same absolute paths). Stack B began on main's files (2bc99aa0: `postgres:16.16-alpine`, image built from that commit), the CI test accounts, then real data by real clicks (`decks.spec.ts`, `match.spec.ts`, `match-concede.spec.ts` twice, `belt-records.spec.ts`, `match-outcomes.spec.ts`, `match-alternate-win.spec.ts`): 25 tables; non-empty: `app_user` 6, `art_asset` 30, `deck_entry` 28, `deck_share` 3, `deck_token` 1, `imported_deck` 4 (with pictures), `match` 8 (three finished: two concessions, one Laboratory Maniac win on turn 19; five ended early), `match_participant` 16, `match_setup` 8, `room` 10, `sign_in_event` 33, `user_session` 33, `flyway_schema_history` 38 (V001-V039). The runbook's fingerprint (per table: row count and an MD5 of the MD5s of every row's text, sorted `COLLATE "C"`) before and after:

| Step (runbook) | Time | Result |
| --- | --- | --- |
| 1 pre-checks | 9.6 s | 16.16, healthy; `v2/postgres` 48.2 MB |
| 2 Appdata Backup (stand-in: stop, `tar` of `v2`, start) | 15.8 s | 7.2 MB archive; stack healthy again |
| 3 stop the server | 2.2 s | postgres alone, healthy |
| 4a fingerprint | 0.5 s | 25 lines |
| 4b `pg_dumpall` + checks | 0.7 s | `DUMP-EXIT-OK`, 81.6 KB, "dump complete" line, 25 `COPY public.` = 25 tables |
| 5 `down` | 1.5 s | nothing running |
| (extra) the new files with the 16 folder still in place | — | 18 refused (`Error: in 18+...`, restart loop); 16 data untouched, but the image had made an empty `18/docker` inside the 16 folder before refusing — removed with `rmdir`; the runbook (step 8) and FOUNDATION.md now say so |
| 6 move aside, `mkdir` | 0.7 s | `PG_VERSION` 16 in `postgres-16`; new `postgres` empty (then `name` and `project_name` put in it on purpose, as Unraid's tooling does) |
| 7 new compose files, pull postgres | 1.6 s | the two `grep` lines as in the runbook |
| 8 postgres 18 alone, to healthy | 6.3 s | `postgres (PostgreSQL) 18.7`, "ready to accept connections", `v2/postgres/18/docker/PG_VERSION` = 18; the stray files ignored |
| 9 restore (`psql` < dump) | 0.9 s | exactly 2 `ERROR`s: role and database "already exist" |
| 10a fingerprint on 18, `diff` | 0.5 s | **IDENTICAL**: every count and hash |
| 10b `up -d`, to healthy | 8.2 s | `Schema "public" is up to date. No migration necessary.`, `flyway applied=0 target=null`; readiness all `ok`; no error in the log |
| 11 the browser | ~2 min | signed in as RudeLeft (the old account); Deck Depot listed the 4 old decks, Basic_Mono_Red_65 opened with its pictures; Hall of Champions kept the belt, the records (fastest win, longest game turn 19) and "three of five" games for both players; then `match.spec.ts`: 1 passed (13.6 s; its second test is skipped on every run) |

**Rollback rehearsed** after a game had been played on 18 (so 18 held 1 more match, 2 participants, 1 room, 3 sign-ins): `down`, `postgres` → `postgres-18-rolled-back`, `postgres-16` → `postgres` (3.1 s), main's compose files, `up` to healthy (14.1 s): `postgres (PostgreSQL) 16.16`, the fingerprint **identical to step 4's** (the 18-only game gone, as the runbook says), Flyway up to date, readiness `ok`, signed in (signed out first: the session made on 18 was gone), Deck Depot's 4 decks, and `match.spec.ts` 1 passed (13.8 s).

**At scale (RUN, throwaway containers):** a 16 database of a 1.2 GB folder (3 million rows, one index): `pg_dumpall` 4.6 s (477 MB), restore into 18 33.6 s, the same two expected errors, every row there. The runbook plans for several times that on Unraid's disks.

Afterwards stack B was taken down with its volumes (`down -v`) and the rehearsal's own volume removed; the copied `.env` was deleted; stack A was not touched.

**Release notes (draft for the release that ships step 10; `CHANGELOG.md` at release time):**

> PostgreSQL, the database, moves from 16 to 18.7. Nothing a player sees.
>
> **For whoever runs the server — this one is not two clicks.** PostgreSQL 18 cannot read the files PostgreSQL 16 wrote, so the move is a backup, a copy and a restore, done once by hand with the site down for about half an hour: follow `docs/operations/POSTGRES_18_UPGRADE.md`, step by step, before anything else. Do not `git pull` or press Update Stack for this release without it: the database will refuse to start (nothing is lost; the runbook puts it right). The old database is kept beside the new one, and the runbook's Rollback goes back to it in a couple of minutes.

**Two tests named the old major.** The first gate run failed two server tests, both because they assert the Admin page's server state reads "PostgreSQL 16" and it now (correctly) read `"database":"PostgreSQL 18.7"` from the Testcontainers database: `AdminApiTest` "the server state names the version, the database and the worker" and `AdminOverviewTest` (line 145). Both now expect "PostgreSQL 18". The frontend tests that say "PostgreSQL 16" are made-up page data, not the server's answer, and are unchanged.

**Local gates (RUN 2026-12-02, on this step's files):** worker tests forward and reversed; server ktlint + detekt + tests, **922 tests, 0 failures, 64 skipped** (as in step 6), on Testcontainers `postgres@sha256:0115267a...` (the Admin test's answer: "PostgreSQL 18.7"); `npm ci`, tsc (app and e2e), eslint, prettier, vitest, vite build, doc refs, check-deltas, as-sent traces, test switch: all PASS. Merged compose configurations checked with `docker compose config`: the base file, `+ unraid` (one postgres volume, `/mnt/user/appdata/proxic_arena/v2/postgres -> /var/lib/postgresql`: the override replaces the base mount, same target), `+ local`, `+ ci`, and the dev file all name 18.7 by digest and mount `/var/lib/postgresql`. CI's run of the pushed commit is the rest of "every suite green on 18.7".

**The live move, 2026-12-02 (RUN, with the owner, step by step on the Unraid terminal).** PostgreSQL 16.4 (the server's compose was older than main's 16.16) → 18.7, following `docs/operations/POSTGRES_18_UPGRADE.md` exactly: 69 MB folder, 253 GB free; Appdata Backup run (it did not stop the containers); fingerprint 25 tables; `pg_dumpall` 357 KB, `DUMP-EXIT-OK`, "dump complete", 25 = 25 `COPY`; `down`; 16 folder moved aside to `v2/postgres-16` (clean shutdown, no `postmaster.pid`); `git pull` from d36c7d0 to 181ae84b; 18.7 started alone, healthy; restore with exactly the 2 expected errors; fingerprint **IDENTICAL**; Flyway "Successfully validated 38 migrations", "No migration necessary", `applied=0`; health all ok; the owner signed in, saw the decks and played a game. `v2/postgres-16` and `backups/` kept (owner: at least a month).

### Follow-up, 2026-12-02 — the seven the refresh missed

The owner's platform audit of 2026-12-02 found seven pieces behind with no recorded reason (step 1 moved the worker's plugins only "within their lines", and step 2 left the Maven image as "outside this step"). Owner, 2026-12-02, by prompt: "Yes, update all 7". Each newest stable checked on its official registry that day (RUN). *(2026-12-06, a documentation check: these seven and the second audit follow-up below were released in 1.80.0, not 1.79.0: the first tag holding them, Gson 2.15.0's 4f585490 and React Router 8's 0544b653 among them, is v1.80.0.)*

| | Old | New | Checked on |
| --- | --- | --- | --- |
| Gson (`forge-worker/pom.xml`, the protocol codec) | 2.14.0 | 2.15.0 (2026-10-24) | Maven Central |
| maven-surefire-plugin | 3.2.5 | 3.6.1 (2026-10-26) | Maven Central |
| maven-shade-plugin | 3.5.3 | 3.6.2 (2026-03-05, built on ASM 9.9.1) | Maven Central |
| properties-maven-plugin | 1.2.1 | 1.4.0 (2026-11-09; needs Maven 3.9.0+) | Maven Central |
| Worker build image (`Dockerfile`) | `maven:3.9.16-eclipse-temurin-25@sha256:93b8a14e...` (Temurin 25.0.4.1, Ubuntu 24.04) | `maven:3.10.2-eclipse-temurin-25@sha256:b4410cb65ff3657c711920266bb61a6aa66604e844a60de1524410bf90c30a3e` (Temurin 25.0.5.1+2, Ubuntu 26.04.1, git 2.53.0) | Docker Hub (the tag's manifest list, `docker buildx imagetools inspect`) |

**Worker build (the first five).** No worker code changed. The `pom.xml` comment beside `maven.compiler.release` no longer says relocation or `minimizeJar` would need a newer shade: 3.6.2's ASM 9.9.1 reads Java 25 class files, so either could now be added (neither is). The image's Maven 3.10.2 brings its own default plugins for the steps we never name (its jar plugin is 3.5.1, where 3.9.16's was 3.5.0); a developer's Maven 3.9 still builds the worker (README Prerequisites). The new maven image is the default (`resolute`, Ubuntu 26.04) flavour of the tag, where 3.9.16's was Ubuntu 24.04; the worker stage needs only `git` and `mvn` from it.

**Proof (RUN 2026-12-02, on c2541448 + this change):**

- Worker tests forward and reversed (local gates), Maven on Temurin 25.0.5.1: 42 reports, 332 tests, 0 failures, 0 skipped. The jar holds Gson 2.15.0 (`META-INF/maven/com.google.code.gson/gson/pom.properties`).
- The image on the second local stack (port 8081): the worker stage compiled Forge and tested and packaged the worker on Maven 3.10.2; the container's `java -version` says Temurin 25.0.5.1+2; the image's jar says Gson 2.15.0 and `Created-By: Maven JAR Plugin 3.5.1`. `e2e/match.spec.ts` against it: "two players reach a real Forge game and one of them is asked to act" passed (16.6 s; both seats 3 deltas, 2 whole boards, 0 resyncs, 0 mismatches); its second test is `test.fixme`, as on main. The match's worker log has no error. Stack B was taken down afterwards; stack A was not touched.
- The Mechanics Lab with **that image's worker jar** on Java 25 (every protocol message through the new Gson): the 21 scenarios behind the 48 required cards (`docs/testing/mechanics-lab-status.json` `P6_REQUIRED`; `check-leyline` among them) all exit 0, none needed its second game; over their 58 traces snapshot-first, hidden hands, hidden log, kinds, hidden mulligans, hidden information (22,029 boards), hidden tops, wording and `check-deltas` are all OK. `check-token-speed`: 2,048 Goblin tokens in 39.1 s (budget 75 s; step 3b's 38.8 s).

**Server and pages (the other two):**

| | Old | New | Checked on |
| --- | --- | --- | --- |
| SLF4J API (server; through logback and Ktor) | 2.0.19 | 2.0.20 (2026-09-22; the newest 2.0.x, 2.1.0 is alpha only) | Maven Central |
| `@babel/core` (frontend; through `eslint-plugin-react-hooks`, lint only, not shipped) | 7.29.7 | 7.29.17 (the newest 7.x; the plugin does not take 8) | npm |

- **SLF4J** was locked at 2.0.19 because nothing names it. `gradle.properties` now pins `slf4jVersion=2.0.20` and `server/build.gradle.kts` adds it as a dependency constraint (not a dependency); `--write-locks` changed exactly that one line of `server/gradle.lockfile` (ktlint's own 2.0.7 stays, in the `ktlint` configuration only). Logback 1.6.8 is built on 2.0.19; 2.0.20 is a patch of the same 2.0 API, and the server tests run on it with no SLF4J warning.
- **Babel**: `npm update @babel/core`. The lockfile stays exact; what moved is only Babel's own tree: the `@babel/*` packages to 7.29.17, and under its `helper-compilation-targets` browserslist 4.29.6, caniuse-lite 1.0.30001829, electron-to-chromium 1.5.497, node-releases 2.0.67, baseline-browser-mapping 2.11.41, update-browserslist-db 1.4.0 and semver 6.3.2 (nothing else uses those). `package.json` is unchanged. `npm audit`: 0 vulnerabilities.

**Local gates (RUN 2026-12-02, on all seven):** worker tests forward and reversed; server ktlint + detekt + tests, **922 tests, 0 failures, 62 skipped**; `npm ci`, tsc (app and e2e), eslint, prettier, vitest, vite build, doc refs, check-deltas, as-sent traces, test switch: all PASS. The stack-B image above was built before the lock was rewritten, so it still carried SLF4J 2.0.19 (the lock wins over the new constraint until rewritten); CI's image of the pushed commit is the first with 2.0.20.

### Second audit follow-up, 2026-12-02

A second, independent platform audit the same day (owner's notes, `local/notes/Platform versions 2026-12-02 (second pass).md`) found what the first had listed as "Not checked". Owner decisions, 2026-12-02, by prompt: the runtime image's operating-system packages, "Update them in our build"; Typesafe Config and Jansi pinned like SLF4J; React Router 8, "Yes, as its own small step". Three commits, one per item.

#### The runtime image takes Alpine's security fixes at build time

A current digest is not current packages. The runtime base `eclipse-temurin:25.0.5.1_2-jre-alpine@sha256:69c2a26e...` is still what Docker Hub serves for the tag, but its publisher last rebuilt it on 2026-11-20, before Alpine 3.24's late-November and December fixes: OpenSSL 3.5.10 (seven CVEs, five rated high), expat 2.11.0 (three), zlib 1.4 (one), BusyBox r32 (one). The audit found none of them reachable in Proxic (Java uses its own TLS and its own zlib), but they ship, and an image scanner flags them.

- **`Dockerfile` runtime stage:** `apk upgrade --no-cache` before the existing `apk add --no-cache libwebp-tools=1.6.0-r0` (still pinned). The layer is keyed on `PROXIC_REVISION` (CI passes the commit), so the registry build cache (`mode=max`) cannot quietly reuse an old upgrade; the `ARG` moved up from the labels to there. A local build without a revision may reuse its own cached layer; the image that ships is CI's.
- **The rule, amended with its gate:** AGENTS ENV-003 records the owner's exception and why; README "Updating a base image" and the `Dockerfile`'s §1.58 comment say the same. The gate is `ci/check-os-fixes.sh <image>`: as root in a throwaway container, `apk update` then `apk list --upgradable`, which must print nothing. CI runs it on every candidate image in "Mechanics Lab timings" (that job already pulls the image once). *(2026-12-06, a documentation check: since spec 0152 Amendment 2, b571ecad, it runs on "Server tests (1/2)", the step "The image carries Alpine's newest fixes" in `ci.yml`'s `server-tests` job; the "Mechanics Lab timings" job is gone.)* It is not retried: a network failure there is rare, and a retry would hide a stale image.
- **The database image is unchanged.** `postgres:18.7-alpine` is used as published (OpenSSL 3.5.9-r0, libxml2 2.13.9-r2 behind); it moves when its digest does. The audit found its fixes unreachable too (private network, no TLS, no XML functions).

**Proof (RUN 2026-12-02, stack B on port 8081; stack A not touched):**

| Package (Alpine 3.24.4) | Before (image `ffb938e8f9e4`) | After (this build) |
| --- | --- | --- |
| openssl, libssl3, libcrypto3 | 3.5.9-r1 | 3.5.10-r0 |
| libexpat | 2.10.0-r0 | 2.11.0-r0 |
| zlib | 1.3.2-r1 | 1.4-r0 |
| busybox, busybox-binsh, ssl_client | 1.37.0-r31 | 1.37.0-r32 |
| apk-tools, libapk | 3.0.9-r0 | 3.0.11-r0 |
| libffi | 3.5.2-r1 | 3.8.2-r0 |
| libwebp, libwebp-tools | 1.6.0-r0 | 1.6.0-r0 (pinned) |

- `ci/check-os-fixes.sh` bites: on the old image it failed (exit 1) and listed exactly those 11 packages; on the new one, "OK". The build log shows `apk upgrade` taking the same 11 (apk-tools first, then 9) and nothing else.
- The server started healthy (`/api/health/live` ok, running as `proxic`); `cwebp -version` 1.6.0 (libsharpyuv 0.4.2) in the container. `e2e/match-webp-pictures.spec.ts` against it passed (25.3 s): the Deck Depot's close-up, the hand, the stack, an art window and a close-up all answered `image/webp` and drew (host and guest 8 deltas, 0 resyncs, 0 mismatches), so `cwebp` with the new zlib makes real pictures.

#### Typesafe Config 1.4.10 and Jansi 2.4.3 in the server

Both come in only through Ktor 3.2.4 and were locked at its versions with no recorded reason, the same miss as SLF4J above. Newest checked on Maven Central 2026-12-02 (RUN, `maven-metadata.xml` `<release>`): `com.typesafe:config` **1.4.3 → 1.4.10** (2026-11-06), `org.fusesource.jansi:jansi` **2.4.2 → 2.4.3** (2026-03-27). Neither has an advisory. Pinned the SLF4J way: `typesafeConfigVersion` and `jansiVersion` in `gradle.properties`, two more dependency constraints (not dependencies) in `server/build.gradle.kts`, and `./gradlew :server:dependencies --write-locks`, which changed exactly those two lines of `server/gradle.lockfile`.

**What each one does here (RUN, the image on stack B):** the image's `/app/lib` holds `config-1.4.10.jar`, `jansi-2.4.3.jar` (and `slf4j-api-2.0.20.jar`, the first local image with it). The server started healthy (`/api/health/ready`: database, data root and worker ok) with no class or linkage error in its log. A second server JVM in the same container, started with class-load logging, showed that **Typesafe Config is never loaded at runtime**: `embeddedServer` builds Ktor's `MapApplicationConfig`, and there is no `application.conf`, so no HOCON is read. The jar is shipped because `ktor-server-core` declares it. Jansi is loaded (`org.fusesource.jansi.Ansi$Color` from `jansi-2.4.3.jar`) at the first logged request, and every request is logged as before (colours stay off, `disableDefaultColors()`). The Netty "restricted method" warning at startup is on stack A's older image too.

#### React Router 7.18.7 → 8.5.3

Owner, 2026-12-02, by prompt: "Yes, as its own small step". The first audit and step 7 had treated 7.18.7 as current; it is the newest **7.x** (the 7 line is still patched), but 8.0.0 came out 2026-06-17 and **8.5.3** (2026-11-24) is npm's `latest` for `react-router` (checked 2026-12-02, RUN). v8 needs React ≥ 19.2.7 (we have 19.3.1) and Node ≥ 22.22 (24.23.0 in the image; this PC's 24.21.0).

**Following the official upgrade guide** (reactrouter.com, "Upgrading from v7", declarative mode): v8 drops the `react-router-dom` package, so `npm uninstall react-router-dom` and `npm install --save-exact react-router@8.5.3`, and every import moves from `"react-router-dom"` to `"react-router"` (27 files: 17 pages and 10 tests; `BrowserRouter`, `MemoryRouter`, `Routes`, `Route`, `Navigate`, `Link`, `NavLink`, `Outlet` and the hooks are all in `react-router` itself; `react-router/dom` holds only `RouterProvider` and `HydratedRouter`, which we do not use). The guide's other steps are for data mode (`v8_middleware`) or framework mode; we use neither, so nothing else changed: no route, hook or page code. The guide's "update to the latest 7.x first" was already true (7.18.7). The lockfile: `react-router-dom` gone; `react-router` 8.5.3 brings `@remix-run/route-pattern` 0.22.1 and `cookie-es` 3.1.1 in place of 7's `cookie` and `set-cookie-parser`. `npm audit`: 0.

**Proof (RUN 2026-12-02, the image on stack B):**

- tsc (app and e2e), eslint, prettier clean; vitest **161 files, 2066 tests, all passed**.
- Browser specs that move between pages, against the image: `lobby`, `decks`, `auth`, `match`, `kept-data`, `admin` and `match-watching`: **59 passed, 3 skipped** (`match.spec.ts`'s `test.fixme`, as on main; the real-export deck test, which needs the owner's export; one stack-dependent skip). "Two players reach a real Forge game" and the spectating game both passed with 0 resyncs and 0 mismatches.
- Deep links and screenshots at 1920x1080, a throwaway Playwright check (not committed), each address opened directly in a new tab: `/decks` (My decks shown, no console error), `/admin?tab=reports` (the Reports tab selected; a click on Games writes `?tab=games`, and a reload keeps it; Admin's tab clicks replace the history entry, by design), an unknown address (lands on `/play`, as before), and `/game` during a live game (the board, both hands and seats; no console error). Clicking through the shell's links and Back/Forward change page and address correctly. Looked at (TEST-011): lobby, Deck Depot, Account, Admin (Reports) and the game are as before, the right tab lit in the bar each time.
- **Loading measure** (`node ci/measure.mjs loading --engines chromium --links local`, stack B, before = the commit-2 image, after = this one), first visit (cold): lobby 239.2 → 239.1 KB (code 156.9 → 156.6 KB); game 620.7 → 637.8 KB in the first run after, 610.9 KB in the second, with the game's code 356.0 → 355.7 KB in both: the game's total moves with what the dealt game sends (pictures, socket), not with the router. Every other page is the same or up to 0.8 KB smaller (Admin 243.1 → 242.3). Within the ±2% the owner set.
