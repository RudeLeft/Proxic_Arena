#!/bin/sh
# Install a Playwright browser's system packages, reusing the .deb files the
# last run downloaded (ROADMAP Flakes, "CI infrastructure ... install-deps").
#
#   sh ../ci/tests/browser-deps.sh chromium "$HOME/apt-debs"     (from frontend/)
#
# Three times in two days (CI runs 46807238629, 47137393624, 47176190589) the
# runner's Ubuntu mirror sent these packages at 47-105 kB/s, so the step took
# 8-23 minutes instead of seconds and the job ran out of time with every test
# passing. A retry asks the same mirror again, so instead the job keeps the
# packages in a cache (ci.yml, "The browser's system packages") and copies
# them into apt's own archive before installing: apt then downloads only
# what changed since (`apt-get update` itself is small and was never slow).
#
# The directory is the cache's path. It is filled again after the install, so
# a new runner image or Playwright version saves a fresh copy.

set -eu

if [ "$#" -ne 2 ]; then
    echo "usage: sh ci/tests/browser-deps.sh <engine> <cache directory>" >&2
    exit 2
fi
engine="$1"
keep="$2"
mkdir -p "$keep"

# Keep what apt downloads (a Docker-style image would delete it after the
# install; the hosted runners normally keep it, but say so rather than hope).
sudo rm -f /etc/apt/apt.conf.d/docker-clean
echo 'APT::Keep-Downloaded-Packages "true";' | sudo tee /etc/apt/apt.conf.d/99proxic-keep-debs >/dev/null

cached=$(find "$keep" -maxdepth 1 -name '*.deb' | wc -l)
if [ "$cached" -gt 0 ]; then
    sudo cp "$keep"/*.deb /var/cache/apt/archives/
fi
echo "browser-deps: $cached packages from the cache"

npx playwright install-deps "$engine"

find /var/cache/apt/archives -maxdepth 1 -name '*.deb' -exec cp {} "$keep"/ \;
echo "browser-deps: $(find "$keep" -maxdepth 1 -name '*.deb' | wc -l) packages kept for next time"
