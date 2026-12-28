#!/usr/bin/env bash
# A lettered local test stack (spec 0152; stack B since 2026-11-21). Since spec 0280
# (Decision 156) every test stack, GitHub's and this PC's, starts one way, in
# ci/run/test-stack.sh; this name is kept for the chats and documents that use it:
#
#   bash ci/run/local-stack.sh <letter> [--no-build]   is   bash ci/run/test-stack.sh <letter> [--no-build]
#
# b is 127.0.0.1:8081, c 8082 and so on. Stack A (proxic-arena on 8080) is the owner's
# and is never touched.
set -euo pipefail
exec bash "$(dirname "$0")/test-stack.sh" "$@"
