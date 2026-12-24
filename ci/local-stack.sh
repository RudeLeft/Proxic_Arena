#!/usr/bin/env bash
# A lettered local test stack (spec 0152; stack B since 2026-11-21): its own
# compose project, database and test accounts, on 127.0.0.1:808<n> where b is
# 8081, c 8082, d 8083, e 8084 and so on. Stack A (the project
# `proxic-arena` on 8080) is the owner's and is never started, stopped or
# rebuilt by this script. Run from the project folder:
#
#   bash ci/local-stack.sh <letter> [--no-build]
#
# --no-build starts the stack from the image it already has
# (proxic-arena-local:<port>), which ci/preflight.mjs uses after it built one
# image and tagged it for every stack. Then point a run at it:
#
#   PROXIC_E2E_URL=http://127.0.0.1:8081 PROXIC_E2E_CONTAINER=proxic-arena-b-arena-server-1 ...
#
# The accounts are the same test accounts CI creates (ci.yml, "Create the
# test accounts"); creating one that exists already fails harmlessly.
# Any PROXIC_* setting docker-compose.local.yml passes through (for example
# PROXIC_SPECTATOR_DELTAS=false, whole boards) is taken from this shell.
set -euo pipefail
# Git Bash on Windows would turn /app/bin/... into a Windows path.
export MSYS_NO_PATHCONV=1

letter="${1:-}"
case "$letter" in
  [b-z]) ;;
  a) echo "stack a is the owner's (proxic-arena, :8080): not touched here" >&2; exit 2 ;;
  *) echo "usage: bash ci/local-stack.sh <letter b-z> [--no-build]" >&2; exit 2 ;;
esac
offset=$(( $(printf '%d' "'$letter") - $(printf '%d' "'a") ))
export PROXIC_LOCAL_PORT=$((8080 + offset))
# Spec 0155: Discord at a stand-in on the host, 1000 above the stack's port
# (frontend/e2e/discord-stand-in.ts); down unless a test starts it.
export PROXIC_TEST_DISCORD_URL="${PROXIC_TEST_DISCORD_URL:-http://host.docker.internal:$((PROXIC_LOCAL_PORT + 1000))}"
# Spec 0279: Scryfall's pictures at a stand-in 2000 above the stack's port
# (the print test's, e2e/deck-builder-0279.spec.ts), unless the shell names
# one -- and only while the card list's check is off, so a stack checking
# Scryfall itself keeps talking to Scryfall.
if [ "${PROXIC_CARD_LIST_HOURS:-0}" = "0" ]; then
  export PROXIC_TEST_SCRYFALL_URL="${PROXIC_TEST_SCRYFALL_URL:-http://host.docker.internal:$((PROXIC_LOCAL_PORT + 2000))}"
fi
project="proxic-arena-$letter"
container="$project-arena-server-1"

compose() { docker compose -p "$project" -f docker-compose.yml -f docker-compose.local.yml "$@"; }
# --no-build: the server is recreated whatever its image tag says (compose keeps a
# running container whose tag was moved to a new image: it compares the
# configuration, not the image); its database is kept.
if [ "${2:-}" = "--no-build" ]; then
  compose up -d --no-build --force-recreate arena-server
else
  compose up -d --build
fi
for _ in $(seq 1 60); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' "$container" 2>/dev/null)" = "healthy" ] && break
  sleep 5
done
[ "$(docker inspect -f '{{.State.Health.Status}}' "$container" 2>/dev/null)" = "healthy" ] \
  || { echo "stack $letter did not become healthy in 5 minutes" >&2; exit 1; }
server() { compose exec -T arena-server "$@"; }
# Spec 0154: each account signs in with its email. "create" is refused,
# harmlessly, for one that exists.
account() { # <name> <email> <password> [--admin]
  printf '%s' "$3" \
    | server /app/bin/arena-admin create "$2" --name "$1" ${4:-} --password-stdin >/dev/null 2>&1 || true
}
account RudeLeft rudeleft@proxic.test 'a perfectly fine local passphrase' --admin
account Pat pat@proxic.test 'a perfectly ordinary player password'
for name in $(node -p 'require("./frontend/e2e/match-accounts.json").accounts.map(a => a.name).join(" ")'); do
  email=$(node -p 'require("./frontend/e2e/match-accounts.json").accounts.find(a => a.name === process.argv[1]).email' "$name")
  password=$(node -e 'process.stdout.write(require("./frontend/e2e/match-accounts.json").accounts.find(a => a.name === process.argv[1]).password)' "$name")
  account "$name" "$email" "$password"
done
echo "stack $letter ready on http://127.0.0.1:$PROXIC_LOCAL_PORT ($container)"
