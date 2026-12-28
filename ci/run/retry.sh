#!/bin/sh
# Run a command; if it fails, wait and try again, a few times, then fail
# loudly with the command's own exit code.
#
#   sh ci/run/retry.sh docker pull "$IMAGE:$CANDIDATE_TAG"
#
# For downloads that fail without anything being wrong with the build:
# twice in one day (2026-12-01/02) a job failed pulling our own candidate
# image from ghcr.io with "failed to copy: httpReadSeeker: failed open:
# failed to do request: Get https://ghcr.io/v2/...: EOF" (CI runs
# 46751831166 "Server tests (1/3)", 46816518813 "Browser tests (match
# 1/8)"; ROADMAP Flakes). Only for commands that are safe to repeat: a
# pull or a sign-in (ci/run/ghcr-login.sh), never a test.
#
# RETRY_TRIES (default 3) tries in all, RETRY_WAIT (default 15) seconds
# between them.

set -u

if [ "$#" -eq 0 ]; then
    echo "usage: sh ci/run/retry.sh <command> [args...]" >&2
    exit 2
fi

tries="${RETRY_TRIES:-3}"
wait="${RETRY_WAIT:-15}"

n=1
while :; do
    "$@"
    status=$?
    [ "$status" -eq 0 ] && exit 0
    if [ "$n" -ge "$tries" ]; then
        # GitHub shows ::error:: as an annotation on the run's summary.
        echo "::error::gave up after $tries tries (exit $status): $*"
        exit "$status"
    fi
    echo "::warning::try $n of $tries failed (exit $status), trying again in ${wait} s: $*"
    sleep "$wait"
    n=$((n + 1))
done
