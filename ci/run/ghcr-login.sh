#!/bin/sh
# Sign in to ghcr.io, retried like a pull (ci/run/retry.sh: 3 tries, 15 s
# apart, a ::warning:: per failed try, a red ::error:: when it gives up).
#
#   - name: Sign in to ghcr.io
#     env:
#       GHCR_USER: ${{ github.actor }}
#       GHCR_TOKEN: ${{ secrets.GITHUB_TOKEN }}
#     run: sh ci/run/ghcr-login.sh
#
# Replaces docker/login-action, which tries once: in the 1.79.0 release
# run (CI 46936177219, 2026-12-02) jobs died signing in with `Error
# response from daemon: Get "https://ghcr.io/v2/": EOF` while ghcr.io
# was dropping connections (ROADMAP Flakes).
#
# The token reaches docker on stdin, written again on every try (a pipe
# is read once). It is never on a command line or in a log: retry.sh
# prints the command below as written, with "$GHCR_TOKEN" unexpanded,
# and printf is a shell builtin, so no process ever has it as an
# argument. The job signs out in an `if: always()` step at its end, as
# login-action's post step did.

set -u

if [ -z "${GHCR_USER:-}" ] || [ -z "${GHCR_TOKEN:-}" ]; then
    echo "::error::ci/run/ghcr-login.sh needs GHCR_USER and GHCR_TOKEN in the step's env" >&2
    exit 2
fi
export GHCR_USER GHCR_TOKEN

here=$(dirname "$0")
exec sh "$here/retry.sh" sh -c 'printf "%s" "$GHCR_TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin'
