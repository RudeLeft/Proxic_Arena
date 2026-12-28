#!/bin/sh
# Fail if a test skipped itself without permission.
#
#   sh ci/tests/check-skips.sh server/build/test-results/test [<also-allowed.txt>]
#
# The second list (spec 0152) is the local preflight's: classes that skip on
# a developer's PC for a reason CI does not have (ci/tests/expected-skips-local.txt
# says which and why). CI passes none.
#
# JUnit records a skip as a pass-shaped result, so a suite that
# assumes its way out of running reports green. Phase 1 shipped two
# tests that silently never ran -- this is that failure wearing CI
# clothes, where nobody is watching the console.
#
# Classes listed in ci/tests/expected-skips.txt may skip, each up to the number
# beside it (spec 0237): a class allowed one skip of 20 that skips all 20 is
# an error, and so is a class with no number. A class whose every test
# skipped is said and counted as such. Anything else is an error, and the
# message names it. So is a folder with no results: nothing ran.

set -eu

results="${1:-server/build/test-results/test}"
allowed="$(dirname "$0")/expected-skips.txt"
also="${2:-}"

total=0
skipped=0
whole=0
unexpected=""

for file in "$results"/TEST-*.xml; do
    [ -f "$file" ] || continue

    header=$(head -c 2000 "$file")
    class=$(printf '%s' "$header" | sed -n 's/.*testsuite name="\([^"]*\)".*/\1/p' | head -n 1)
    tests=$(printf '%s' "$header" | sed -n 's/.* tests="\([0-9]*\)".*/\1/p' | head -n 1)
    skips=$(printf '%s' "$header" | sed -n 's/.*skipped="\([0-9]*\)".*/\1/p' | head -n 1)

    total=$((total + ${tests:-0}))
    skips=${skips:-0}
    [ "$skips" -eq 0 ] && continue

    skipped=$((skipped + skips))
    all=""
    if [ "$skips" -eq "${tests:-0}" ]; then
        all=", the whole class"
        whole=$((whole + 1))
    fi
    limit=$(tr -d '\r' < "$allowed" | awk -v c="$class" '$1 == c { print ($2 == "" ? "none" : $2); exit }')
    if [ -n "$limit" ] && [ "$limit" = "none" ]; then
        unexpected="$unexpected$class ($skips of $tests$all; no number beside it in the list)\n"
    elif [ -n "$limit" ] && [ "$skips" -gt "$limit" ]; then
        unexpected="$unexpected$class ($skips of $tests$all; $limit expected)\n"
    elif [ -n "$limit" ]; then
        echo "  allowed: $class skipped $skips of $tests$all"
    elif [ -n "$also" ] && grep -qx "$class" "$also" 2>/dev/null; then
        echo "  allowed here only ($also): $class skipped $skips of $tests$all"
    else
        unexpected="$unexpected$class ($skips of $tests$all)\n"
    fi
done

if [ "$total" -eq 0 ]; then
    echo "No test results in $results: nothing ran."
    exit 1
fi
echo "$total tests, $skipped skipped, $whole class(es) skipped whole"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
    echo "$total tests, $skipped skipped, $whole class(es) whole (declared in ci/tests/expected-skips.txt)" \
        >> "$GITHUB_STEP_SUMMARY"
fi

if [ -n "$unexpected" ]; then
    echo ""
    echo "Undeclared skips:"
    printf "%b" "$unexpected"
    echo "A skipped test proves nothing. Either make it run on CI, or"
    echo "add it to ci/tests/expected-skips.txt with the reason and its number."
    exit 1
fi
