#!/usr/bin/env bash
# One way to start a test stack, on GitHub and on this PC (spec 0280, Decision 156;
# docs/build-and-test/TESTING.md T9). The same compose file (docker-compose.ci.yml), the
# same settings, the same health wait and the same test accounts: a test then fails
# in both places or in neither. Run from the project folder:
#
#   bash ci/run/test-stack.sh ci                     a GitHub machine: the candidate image
#                                                (PROXIC_CI_IMAGE, already pulled), port
#                                                8080, project proxic-arena-ci
#   bash ci/run/test-stack.sh <letter> [--no-build]  this PC, stacks b-z: port 8080 + n (b is
#                                                8081), project proxic-arena-<letter>; the
#                                                working tree's image is built first
#                                                (proxic-arena-local:<port>) unless
#                                                --no-build (ci/run/preflight.mjs builds once
#                                                and tags it for every stack)
#
# Stack A (the project proxic-arena on 8080, docker-compose.local.yml) is the owner's
# and is never started, stopped or rebuilt here. A local stack reads the database's
# settings from the root .env, passed unread (COMPOSE_ENV_FILES=<root .env>); a GitHub
# machine writes a throwaway one. Then point a run at it:
#
#   PROXIC_E2E_URL=http://127.0.0.1:8081 PROXIC_E2E_CONTAINER=proxic-arena-b-arena-server-1 ...
#
# Any setting docker-compose.ci.yml takes from the shell (for example
# PROXIC_TEST_TIMING=true for the measuring kit) may be named when starting a local stack.
set -euo pipefail
# Git Bash on Windows would turn /app/bin/... into a Windows path.
export MSYS_NO_PATHCONV=1

which="${1:-}"
case "$which" in
  ci)
    export PROXIC_TEST_PORT=8080
    project=proxic-arena-ci
    : "${PROXIC_CI_IMAGE:?PROXIC_CI_IMAGE names the candidate image}"
    # Ephemeral secrets: this database exists for one run and is thrown away.
    # The real ones live on the host and are never in this repository.
    if [ ! -f .env ]; then
      {
        echo "POSTGRES_DB=proxic"
        echo "POSTGRES_USER=proxic"
        echo "POSTGRES_PASSWORD=$(openssl rand -hex 16)"
        echo "PROXIC_SESSION_SECRET=$(openssl rand -hex 32)"
        echo "APP_ENV=production"
        echo "PROXIC_CI_IMAGE=$PROXIC_CI_IMAGE"
      } > .env
    fi
    ;;
  [b-z])
    offset=$(( $(printf '%d' "'$which") - $(printf '%d' "'a") ))
    export PROXIC_TEST_PORT=$((8080 + offset))
    project="proxic-arena-$which"
    export PROXIC_CI_IMAGE="proxic-arena-local:$PROXIC_TEST_PORT"
    # The stand-ins on the host, 1000 and 2000 above the stack's port, as on GitHub
    # (9080 and 10080). Scryfall's only while the card list's check is off, so a stack
    # checking Scryfall itself keeps talking to Scryfall.
    export PROXIC_TEST_DISCORD_URL="${PROXIC_TEST_DISCORD_URL:-http://host.docker.internal:$((PROXIC_TEST_PORT + 1000))}"
    if [ "${PROXIC_CARD_LIST_HOURS:-0}" = "0" ]; then
      export PROXIC_TEST_SCRYFALL_URL="${PROXIC_TEST_SCRYFALL_URL:-http://host.docker.internal:$((PROXIC_TEST_PORT + 2000))}"
    else
      export PROXIC_TEST_SCRYFALL_URL="${PROXIC_TEST_SCRYFALL_URL:-}"
    fi
    if [ "${2:-}" != "--no-build" ]; then
      id="$(git rev-parse --short HEAD)$(git diff --quiet || echo -dirty)"
      docker build -q --build-arg "PROXIC_BUILD_ID=$id" --build-arg "PROXIC_REVISION=$id" -t "$PROXIC_CI_IMAGE" . > /dev/null
    fi
    ;;
  a) echo "stack a is the owner's (proxic-arena, :8080): not touched here" >&2; exit 2 ;;
  *) echo "usage: bash ci/run/test-stack.sh ci | <letter b-z> [--no-build]" >&2; exit 2 ;;
esac

compose() { docker compose -p "$project" -f docker-compose.yml -f docker-compose.ci.yml "$@"; }
# The database image too, so "up" has nothing left to download (retried: Docker Hub and
# ghcr.io drop connections now and then).
sh ci/run/retry.sh docker compose -p "$project" -f docker-compose.yml -f docker-compose.ci.yml pull -q postgres
# The server is recreated whatever its image tag says (compose keeps a running container
# whose tag was moved to a new image: it compares the configuration, not the image); the
# database is kept.
compose up -d --force-recreate arena-server
compose up -d

# Ready from inside the box: the health check does not exist from outside it (owner
# 2026-10-24). Five minutes at most.
ready() { compose exec -T arena-server wget -qO- http://127.0.0.1:8080/api/health/ready > /dev/null 2>&1; }
for _ in $(seq 1 150); do ready && break; sleep 2; done
ready || { echo "test stack $which did not become ready in 5 minutes" >&2; compose logs --tail 80 arena-server >&2; exit 1; }

# The accounts the suites sign in as (spec 0154: each signs in with its email). Passwords
# are the defaults in frontend/e2e/helpers.ts and match-accounts.json, which exist only on
# test stacks. "create" is refused, harmlessly, for one that exists (a kept database).
server() { compose exec -T arena-server "$@"; }
account() { # <name> <email> <password> [--admin]
  printf '%s' "$3" | server /app/bin/arena-admin create "$2" --name "$1" ${4:-} --password-stdin > /dev/null 2>&1 || true
}
account RudeLeft rudeleft@proxic.test 'a perfectly fine local passphrase' --admin
account Pat pat@proxic.test 'a perfectly ordinary player password'
# One name per line, then its email and its password from node itself, so no separator
# character has to survive the shell.
for name in $(node -p 'require("./frontend/e2e/match-accounts.json").accounts.map(a => a.name).join(" ")'); do
  email=$(node -p 'require("./frontend/e2e/match-accounts.json").accounts.find(a => a.name === process.argv[1]).email' "$name")
  password=$(node -e 'process.stdout.write(require("./frontend/e2e/match-accounts.json").accounts.find(a => a.name === process.argv[1]).password)' "$name")
  account "$name" "$email" "$password"
done
# Every account really exists: a refusal above is only harmless when it already did.
found=$(server /app/bin/arena-admin list 2>/dev/null | grep -c -i -E 'rudeleft@proxic.test|pat@proxic.test' || true)
[ "$found" -ge 2 ] || { echo "test stack $which: the test accounts were not created" >&2; exit 1; }
echo "test stack $which ready on http://127.0.0.1:$PROXIC_TEST_PORT ($(compose ps --format '{{.Name}}' arena-server))"
