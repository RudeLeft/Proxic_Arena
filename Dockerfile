# Arena Server — production image.
#
# Four stages: build the frontend, build the server, build Forge and the
# worker, then ship a JRE runtime that contains none of the toolchains. The production app needs no
# Node server — Ktor serves the compiled assets.

# --- Stage 1: frontend ------------------------------------------------
# Pinned by DIGEST, not just by tag. A tag is a moving
# pointer: `node:24.24.0-alpine` can be republished, and the build
# that worked yesterday is then not the build that runs today. The
# digest is the image. The tag is kept alongside it because a bare
# digest tells a reader nothing about what it is. One exception (AGENTS
# ENV-003): the runtime stage also takes Alpine's
# newest security fixes at build time (`apk upgrade`, Stage 4).
#
# These are manifest-LIST digests, so they still resolve per
# architecture -- amd64 here and on the Unraid host.
FROM node:24.24.0-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS frontend
WORKDIR /src
# package files first, so a source-only change does not re-resolve
# every dependency.
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
COPY protocol/ /protocol/
RUN npm run build

# --- Stage 2: server --------------------------------------------------
# The server is compiled and tested with Java 25 (the
# Gradle toolchain, found through JAVA_HOME_25_X64: gradle.properties).
# Gradle runs on Temurin 17, copied in from its own pinned image: Gradle
# 9.9.3 could run on 25, but Kotlin 2.0.21 (detekt 1.23.8's) cannot run
# inside a Java 25 JVM (gradle.properties).
FROM eclipse-temurin:25.0.5.1_2-jdk-alpine@sha256:22edbb1021420ae6e248519d1af07577742314d67d4c60fcbb2e285b7e47fa78 AS server
COPY --from=eclipse-temurin:17.0.21.1_2-jdk-alpine@sha256:c4ca466f9ff25bdb4d28ff87199655c027d37b00226469e61d53f5fa11aae873 /opt/java/openjdk /opt/gradle-jdk
ENV JAVA_HOME=/opt/gradle-jdk \
    JAVA_HOME_25_X64=/opt/java/openjdk
WORKDIR /src
# Wrapper and build scripts first: dependency resolution is the slow
# part and must not be invalidated by a source edit.
# forge-pin.properties is required AT CONFIGURATION TIME: the
# Gradle build reads it to generate build-info.properties. Leaving
# it out failed the image build outright, which is the right
# failure -- a server that cannot state its Forge commit must not
# build.
COPY gradlew gradlew.bat settings.gradle.kts build.gradle.kts gradle.properties forge-pin.properties ./
COPY config/ config/
COPY gradle/ gradle/
COPY server/build.gradle.kts server/
# resolveLibraries downloads the jars themselves (server/build.gradle.kts),
# with two waits for Maven Central's 429 "too many requests".
RUN chmod +x gradlew && \
    for wait in 60 120 0; do \
      ./gradlew --no-daemon :server:resolveLibraries --quiet && exit 0; \
      [ "$wait" -gt 0 ] && sleep "$wait"; \
    done; exit 1
COPY server/ server/
COPY protocol/ protocol/
# The release number, after the libraries: Gradle reads it only
# when it writes build-info.properties, so a release rebuilds the server's
# own code and nothing above it. (It was in forge-pin.properties, which the
# library download and the worker stage both copy.)
COPY VERSION ./
# Tests are NOT run here. They need Docker (Testcontainers), and a
# build that silently skipped them would be the false-green this
# project keeps rejecting. CI runs them on the host.
RUN ./gradlew --no-daemon :server:installDist -x test

# --- Stage 3: Forge worker --------------------------------------------
# Every production service runs through Docker. Each match is ONE JVM
# of its own, spawned by the server, so the worker is not a separate container — it is a jar the server
# executes, and it therefore has to live in this image alongside
# Forge's own data files.
#
# Forge is built from source here because no published artifact
# exists for forge-core/forge-game at this pin.
# Built with Java 25, to Java 25 bytecode
# (forge-worker/pom.xml maven.compiler.release); Forge 2.0.16's own jars
# stay Java 17 bytecode. It runs on the runtime image's Java 25.
FROM maven:3.10.3-eclipse-temurin-25@sha256:76d19431f9ac48f100fc7b0ba10590c643816dfbe302edc8edeca954c4772cbd AS worker

# The pin, from the same file the other two builds read.
COPY forge-pin.properties /pin.properties

# Shallow clone of the release tag, then an EXPLICIT check that the
# commit is the pinned one. A tag can be moved; a commit cannot.
# A mismatched Forge revision must not silently become the
# production build: checking here means the image cannot be built
# from the wrong source at all.
RUN set -eu; \
    FORGE_COMMIT="$(grep '^forge.commit=' /pin.properties | cut -d= -f2)"; \
    FORGE_RELEASE="$(grep '^forge.release=' /pin.properties | cut -d= -f2)"; \
    git clone --depth 1 --branch "$FORGE_RELEASE" \
        https://github.com/Card-Forge/forge.git /forge; \
    cd /forge; \
    ACTUAL="$(git rev-parse HEAD)"; \
    if [ "$ACTUAL" != "$FORGE_COMMIT" ]; then \
        echo "Forge mismatch: tag $FORGE_RELEASE is $ACTUAL, pin says $FORGE_COMMIT" >&2; \
        exit 1; \
    fi

# Owner-approved patches, in order, against that exact commit
# (forge_patches/README.md, AGENTS VEND-002). `git apply` refuses a
# patch that does not apply cleanly, so a Forge update that moves the
# code fails the build rather than shipping unpatched.
COPY forge_patches/ /forge_patches/
RUN set -eu; cd /forge; \
    for patch in /forge_patches/*.patch; do \
        echo "applying $patch"; git apply --whitespace=nowarn "$patch"; \
    done; \
    git diff --stat

# The computer opponent's own patches (computer-player/patches/README.md),
# after those. They may change forge-ai alone: one that touches anything
# else stops the build. No patch at all is fine.
COPY computer-player/ /build/computer-player/
RUN set -eu; cd /forge; \
    for patch in /build/computer-player/patches/*.patch; do \
        [ -e "$patch" ] || continue; \
        if { git apply --numstat "$patch" | cut -f3; \
             sed -nE 's#^(---|\+\+\+) [ab]/##p; s#^(rename|copy) (from|to) ##p' "$patch"; \
           } | grep -v '^forge-ai/'; then \
            echo "$patch changes more than forge-ai" >&2; exit 1; \
        fi; \
        echo "applying $patch"; git apply --whitespace=nowarn "$patch"; \
    done

# forge-core and forge-game (Strategy A), and forge-ai for the computer
# opponent (computer-player/) and three checks:
# Forge's "can this be paid now?", each spell's current cost
# (ComputerUtilMana; the owner's choice, so the board can dim what can't be paid), and
# which cards could convoke or improvise a cost
# (ComputerUtilMana.getConvokeOrImproviseFromList, from MatchController
# couldConvoke). forge-gui is Swing-coupled and a browser cannot speak it;
# forge-ai is not.
RUN cd /forge && mvn -q -B install -DskipTests -pl forge-core,forge-game,forge-ai -am

COPY forge-worker/ /build/forge-worker/
COPY forge-pin.properties /build/forge-pin.properties
RUN cd /build/forge-worker && mvn -q -B package

# --- Stage 4: runtime -------------------------------------------------
# Java 25 runs the server and every Forge worker it starts: the worker
# JVM is this image's own java (ForgeWorker.kt javaExecutable).
FROM eclipse-temurin:25.0.5.1_2-jre-alpine@sha256:69c2a26e9894016e274c880fa542956d005b3755f84db765145185e87405bd89 AS runtime

# Non-root. The app writes to /data, which is a volume, and the
# JVMs to /tmp, a tmpfs (docker-compose.yml).
RUN addgroup -S proxic && adduser -S -G proxic proxic

# Card pictures as WebP at quality 80, made by libwebp's own
# `cwebp` run as a child process per picture (a crash or a hang stays in
# that process, never in the server and its games). Pinned with the image
# (ENV-003): Alpine 3.24's package; a new base image brings its own.
#
# `apk upgrade` first: AGENTS ENV-003's one exception to "the digest is
# the image". The base digest above was rebuilt by its
# publisher on 2026-11-20, before Alpine 3.24's late-November fixes
# (OpenSSL 3.5.10 with high-rated CVEs, expat, zlib, BusyBox), and a
# current digest does not mean current packages. So this stage takes
# Alpine's newest 3.24 builds at build time; the base digest still fixes
# the Alpine release and the JRE. ci/run/check-os-fixes.sh proves it on every
# candidate image (nothing left `apk list --upgradable`).
#
# PROXIC_REVISION (the commit; CI passes it) keys this layer, so a build
# cache cannot quietly reuse last month's upgrade. A local build gets
# "unknown" and may reuse it; the CI image is what ships.
ARG PROXIC_REVISION=unknown
RUN echo "Alpine fixes for ${PROXIC_REVISION}" && \
    apk upgrade --no-cache && \
    apk add --no-cache libwebp-tools=1.6.0-r0 && cwebp -version

WORKDIR /app
COPY --from=server  /src/server/build/install/server/ /app/
COPY --from=frontend /src/dist/ /app/frontend/dist/

# The worker jar and Forge's own data files (~480 MB of card
# scripts, editions and token definitions — no artwork).
# CI publishes this image to ghcr.io/rudeleft/proxic_arena, and
# the host pulls it from there (docs/operations/UPDATING.md).
COPY --from=worker /build/forge-worker/target/forge-worker-0.1.0.jar /app/forge/forge-worker.jar
COPY --from=worker /forge/forge-gui/res/ /app/forge/res/

# What install/'s "setup" container runs, from this same image.
COPY install/first-start.sh /app/install/first-start.sh

# Owned by root, readable by proxic: the application cannot rewrite
# its own binaries.
RUN mkdir -p /data && chown proxic:proxic /data

ENV PROXIC_STATIC_ROOT=/app/frontend/dist \
    PROXIC_DATA_ROOT=/data \
    PROXIC_FORGE_WORKER_JAR=/app/forge/forge-worker.jar \
    PROXIC_FORGE_RES=/app/forge/res \
    PROXIC_HOST=0.0.0.0 \
    PROXIC_PORT=8080 \
    APP_ENV=production

# What this image IS.
#
# /api/version reports `buildId`, and it was null in every deployment
# because nothing ever set PROXIC_BUILD_ID. That turned "which build
# is on the host?" into archaeology: comparing frontend bundle
# hashes, asking the image to grep itself, reading container start
# times.
#
# CI passes the commit; a local build gets "dev", which is honest
# about being neither published nor reproducible.
ARG PROXIC_BUILD_ID=dev
ENV PROXIC_BUILD_ID=${PROXIC_BUILD_ID}

# OCI labels, so `docker inspect` answers the same question without
# the server running at all. (PROXIC_REVISION is declared above, at the
# `apk upgrade`.)
LABEL org.opencontainers.image.title="Proxic Arena" \
      org.opencontainers.image.source="https://github.com/RudeLeft/Proxic_Arena" \
      org.opencontainers.image.revision="${PROXIC_REVISION}"

# Unraid's Docker tab, from the IMAGE rather than the compose file.
#
# A container inherits its image's labels, so putting these here
# means the icon arrives with an ordinary image update. Setting them
# only in compose looked equivalent and was not: the host pulled a
# new image, recreated the container, and still showed a blank
# placeholder, because the compose file on the host predated the
# labels and nothing had told it otherwise.
#
# postgres and init-data run third-party images and cannot carry
# these, so the compose files still set them there. Those entries
# rarely change; this one is the one that will.
LABEL net.unraid.docker.icon="https://raw.githubusercontent.com/RudeLeft/Proxic_Arena/main/docs/assets/proxic-arena-icon.png" \
      net.unraid.docker.webui="https://proxic.barnflix.net"

USER proxic
EXPOSE 8080

# Liveness only — it must not depend on the database, or a
# degraded database would make Docker restart a healthy server.
HEALTHCHECK --interval=15s --timeout=3s --start-period=30s --retries=3 \
    CMD wget -q -O- http://127.0.0.1:8080/api/health/live || exit 1

ENTRYPOINT ["/app/bin/server"]
