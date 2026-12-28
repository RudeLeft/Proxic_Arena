"""Does this push change anything the image or the slow suites could see?

Prints ``code=true`` or ``code=false`` (for $GITHUB_OUTPUT). Owner's
"Faster CI Plan", 2026-11-05: a push that changes only documentation runs
the checks alone -- docs are not in the image, so there is nothing new to
test, and the checks job still runs the ledger check that reads
docs/build-and-test/.

Compared with the last commit that passed EVERYTHING -- the revision label
on :main, which only a fully green run on main promotes (spec 0146; it was
:latest until :latest became the releases' tag) -- not with the
previous push, so a code push whose run was folded into a later docs push
is still tested. Anything uncertain counts as code: another event or
branch, no label, a label that is not an ancestor of HEAD, any error.

docs/build-and-test/ (the ledger), Test Deck/ (the Lab corpus), ci/ and .github/
(the gate itself) are never documentation, and a "Version X.Y.Z" commit
always runs everything (scripts/upkeep/release.py needs its full-suite run).

    python3 -I ci/run/changes.py                 # in CI
    python3 -I ci/run/changes.py --base <sha>    # try the rule on any commit
"""

import json
import os
import re
import subprocess
import sys

DOCS = re.compile(r"\.md$|^docs/")
NEVER_DOCS = re.compile(r"^(docs/build-and-test/|Test Deck/|ci/|\.github/)")


def run(*args):
    return subprocess.run(args, check=True, capture_output=True, text=True).stdout


def last_tested(image):
    """The revision label of :main, '' if it cannot be read."""
    out = run("docker", "buildx", "imagetools", "inspect", f"{image}:main", "--format", "{{json .Image}}")
    found = json.loads(out)
    # One platform gives the image config itself; with attestations it is a
    # map of platform -> config (the attestation entries carry no labels).
    configs = [found] if "config" in found else [v for v in found.values() if isinstance(v, dict)]
    for config in configs:
        revision = ((config.get("config") or {}).get("Labels") or {}).get("org.opencontainers.image.revision", "")
        if revision:
            return revision
    return ""


def docs_only(changed):
    return bool(changed) and all(DOCS.search(f) and not NEVER_DOCS.search(f) for f in changed)


def release_commit():
    """True when HEAD is a "Version X.Y.Z" commit: scripts/upkeep/release.py publishes
    only one with a full-suite green run, and its image must exist, so a release
    commit is never treated as documentation, even when it changes only the notes
    (2026-12-06: the second "Version 1.88.1" commit changed only CHANGELOG and
    README, ran the checks alone, and could not be released)."""
    subject = run("git", "log", "-1", "--format=%s", "HEAD").strip()
    return re.fullmatch(r"Version \d+\.\d+\.\d+", subject) is not None


def classify(base):
    if release_commit():
        print("a release commit: full suite", file=sys.stderr)
        return True
    if not base:
        print("no last fully tested commit: full suite", file=sys.stderr)
        return True
    if subprocess.run(["git", "merge-base", "--is-ancestor", base, "HEAD"], capture_output=True).returncode != 0:
        print(f"{base} is not behind HEAD: full suite", file=sys.stderr)
        return True
    changed = [f for f in run("git", "diff", "--name-only", base, "HEAD").splitlines() if f]
    print(f"changed since {base[:12]}:", *changed, sep="\n  ", file=sys.stderr)
    return not docs_only(changed)


def main():
    try:
        if len(sys.argv) == 3 and sys.argv[1] == "--base":
            code = classify(sys.argv[2])
        elif os.environ.get("GITHUB_EVENT_NAME") == "push" and os.environ.get("GITHUB_REF") == "refs/heads/main":
            code = classify(last_tested(os.environ["IMAGE"]))
        else:
            code = True
    except Exception as error:  # anything uncertain is code
        print(f"could not tell ({error}): full suite", file=sys.stderr)
        code = True
    print(f"code={'true' if code else 'false'}")


if __name__ == "__main__":
    main()
