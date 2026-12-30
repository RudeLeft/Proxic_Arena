#!/bin/sh
# The files people install Arena from (install/) work with this image.
#
#   sh ci/run/check-install.sh <image>
#
# Starts install/compose.yaml from nothing, as a new server does, under its
# own project name and port: the setup container shows a code, every page
# leads to the setup page, a wrong code is refused, the code makes the first
# account once, and a second start (an update) keeps it. Then the database's
# and Arena's secrets: neither side can read the other's. All of it is
# removed at the end. The Unraid file is held to the same services by
# compose itself and by comparing the two.
set -eu
image=${1:?the image to try}
here=$(cd "$(dirname "$0")/../.." && pwd)
cd "$here"
# Git Bash would rewrite the paths inside the containers.
export MSYS_NO_PATHCONV=1
project=arena-install-check
port=18765
work=$(mktemp -d "./install-check.XXXXXX")

cat > "$work/try.yaml" <<YAML
services:
  setup: { image: "$image", pull_policy: never }
  arena-server:
    image: "$image"
    pull_policy: never
    ports: !override ["127.0.0.1:$port:8080"]
    environment: { PROXIC_PICTURE_COPY: "false", PROXIC_CARD_LIST_HOURS: "0", PROXIC_RELEASE_CHECK_MINUTES: "0", PROXIC_STOP_WAIT_MINUTES: "0" }
YAML

compose() { docker compose --progress quiet -p "$project" -f install/compose.yaml -f "$work/try.yaml" "$@"; }
gone() { compose down -v >/dev/null 2>&1 || true; rm -rf "$work"; }
fail() { echo "check-install: $1" >&2; compose logs --tail 40 >&2 || true; exit 1; }
trap gone EXIT
compose down -v >/dev/null 2>&1 || true

setup() {
  curl -s -o "$work/answer" -w '%{http_code}' "http://127.0.0.1:$port/api/setup" -H 'Content-Type: application/json' \
    -d "{\"code\":\"$1\",\"email\":\"$2\",\"displayName\":\"$3\",\"password\":\"only for this check $$\"}"
}
leads() { curl -s -o /dev/null -w '%{redirect_url}' "http://127.0.0.1:$port$1"; }

compose up -d --wait || fail "it did not start"
said=$(compose logs --no-log-prefix setup)
code=$(echo "$said" | sed -n 's/^Your setup code: \([A-Z0-9-]*\).*$/\1/p')
[ ${#code} -eq 14 ] || fail "no setup code in the setup container's log"

[ "$(leads /login)" = "http://127.0.0.1:$port/setup" ] || fail "/login does not lead to the setup page"
[ "$(setup AAAA-AAAA-AAAA a@example.com Ann)" = 422 ] || fail "a wrong code was not refused"
[ "$(setup "$code" a@example.com Ann)" = 201 ] || fail "the code did not make the first account: $(cat "$work/answer")"
[ "$(setup "$code" b@example.com Bea)" = 410 ] || fail "the code worked twice"
[ "$(leads /setup)" = "http://127.0.0.1:$port/" ] || fail "the setup page is still open"

compose up -d --force-recreate --wait || fail "it did not start again"
compose logs --no-log-prefix setup | grep -q "already set up" || fail "the second start did not find it set up"
[ "$(leads /setup)" = "http://127.0.0.1:$port/" ] || fail "a second start opened the setup page again"

# What a broken-into Arena could write there never reaches the log the Windows file reads.
compose exec -T arena-server sh -c 'printf "%s\n%s" "K7QM-4XPD-92HT" "x\"&calc&rem" > /secrets/arena/setup-code'
compose up -d --force-recreate --no-deps setup
sleep 3
compose logs --no-log-prefix setup | grep -q "setup code\|calc" && fail "the setup container passed on what is not a code"

inside() { compose exec -T "$@"; }
[ "$(inside arena-server sh -c 'id -u; ls /secrets')" = "100
arena" ] || fail "Arena's container has more than its own secrets, or runs as root"
[ "$(inside postgres ls /secrets)" = "postgres" ] || fail "the database's container has more than its own secrets"
for service in arena-server postgres setup; do
  id=$(compose ps -aq "$service")
  docker inspect "$id" --format '{{.HostConfig.CapDrop}} {{.HostConfig.SecurityOpt}} {{.HostConfig.Privileged}}' |
    grep -q '^\[ALL\] \[no-new-privileges:true\] false$' || fail "$service is not held to its limits"
done
[ -z "$(docker port "$(compose ps -q postgres)")" ] || fail "the database can be reached from outside"

# The Unraid file: the same, but for where the data is and what Unraid shows.
same() {
  sed -e 's/#.*//' -e '/net\.unraid\./d' -e '/^ *labels:/d' \
    -e 's|/mnt/user/appdata/proxic_arena/data|app-data|' -e 's|/mnt/user/appdata/proxic_arena/secrets/|SECRETS-|' \
    -e 's|/mnt/user/appdata/proxic_arena/postgres|postgres-data|' \
    -e 's/arena-secrets:/SECRETS-arena:/' -e 's/postgres-secrets:/SECRETS-postgres:/' \
    -e '/^volumes:/,/^networks:/{/^networks:/!d;}' -e 's/ *$//' -e '/^$/d' "$1"
}
same install/compose.yaml > "$work/a"; same install/compose-unraid.yaml > "$work/b"
diff "$work/a" "$work/b" || fail "the two install files differ in more than their folders"
docker compose -f install/compose-unraid.yaml config -q || fail "compose-unraid.yaml is not right"
echo "check-install: a new install works, once, and an update keeps it"
