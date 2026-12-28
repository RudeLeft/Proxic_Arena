#!/usr/bin/env bash
# The second local stack (owner 2026-11-21): its own project, database
# and test accounts on 127.0.0.1:8081, so two test runs can go at once
# (one per stack). Run from the project folder:
#
#   bash ci/run/local-stack-b.sh
#
# Then point a run at it:
#   PROXIC_E2E_URL=http://127.0.0.1:8081 PROXIC_E2E_CONTAINER=proxic-arena-b-arena-server-1 ...
#
# Since spec 0152 it is ci/run/local-stack.sh for the letter b (any letter from b
# up works the same way; ci/run/preflight.mjs starts b, c, d and e).
set -euo pipefail
exec bash "$(dirname "$0")/local-stack.sh" b "$@"
