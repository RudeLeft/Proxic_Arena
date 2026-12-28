#!/bin/sh
# AGENTS ENV-003's exception for the runtime image (owner 2026-12-02): the
# Dockerfile's runtime stage runs `apk upgrade`, so the image carries
# Alpine's newest security fixes even when the pinned base digest was
# built before them. This proves it did: against Alpine's index as of now,
# nothing in the built image may be upgradable.
#
#   sh ci/run/check-os-fixes.sh <image>
#
# CI runs it on the candidate image (ci.yml, "Server tests (1/2)");
# locally: sh ci/run/check-os-fixes.sh proxic-arena-local:8081.
#
# It fails when a fix was skipped -- most likely a build cache that
# reused an old `apk upgrade` layer (the Dockerfile keys that layer on
# PROXIC_REVISION for exactly this) -- and, rarely, when Alpine publishes
# a fix between the build and this check; a rebuild settles which.
set -eu
image="$1"
# Root, because `apk update` writes the index cache; the server itself
# runs as proxic. Nothing from this container is kept (--rm).
out=$(MSYS_NO_PATHCONV=1 docker run --rm --user root --entrypoint sh "$image" -c \
  'apk update -q >/dev/null && apk list --upgradable 2>/dev/null')
if [ -n "$out" ]; then
  echo "The image is missing Alpine fixes (apk list --upgradable):" >&2
  echo "$out" >&2
  exit 1
fi
echo "OK: no Alpine package in $image has a newer build."
