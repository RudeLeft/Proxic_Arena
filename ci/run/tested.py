"""Did this exact commit already pass every test, on a test branch?

Prints ``tested=true`` or ``tested=false`` (for $GITHUB_OUTPUT). Spec 0280
(Decision 156): a change reaches main through ci/run/test-first.mjs, which runs the
whole of ci.yml on refs/heads/test/<sha> first and fast-forwards main to that
same commit only when the run is green. The push to main then needs no second
full run: its candidate image (ci-<sha>) is the one that passed, so main's run
only promotes it ("Promote to main", which scripts/upkeep/release.py reads).

True only when ALL of these hold; anything uncertain is false and main runs
everything, as before:

- a completed ``workflow_dispatch`` run of ci.yml on this commit concluded
  ``success`` and every job in it succeeded or was skipped by design (only
  "Promote to main" may be skipped: a branch never promotes);
- it ran every part: the build, the checks, the server tests, every Mechanics
  Lab machine and both readers of its games, every browser machine and the
  other engines;
- the candidate image ci-<sha> still exists.

    python3 -I ci/run/tested.py               # in CI: GITHUB_SHA, GITHUB_REPOSITORY, GH_TOKEN
    python3 -I ci/run/tested.py --self-test
"""

import json
import os
import re
import subprocess
import sys

# Every part a full run has; each must be present and green.
PARTS = (
    ("the image", re.compile(r"^Build the candidate image$"), 1),
    ("the checks", re.compile(r"^Static analysis and unit tests$"), 1),
    ("the server tests", re.compile(r"^Server tests \("), 1),
    ("the Mechanics Lab", re.compile(r"^Mechanics Lab \(\d+/\d+\)$"), 4),
    ("the Lab's questions", re.compile(r"^Every answered question"), 1),
    ("the Lab's groups", re.compile(r"^Every credited behaviour group"), 1),
    ("the browser tests", re.compile(r"^Browser tests \("), 13),
    ("the other engines", re.compile(r"^Other engines \("), 2),
)
MAY_SKIP = re.compile(r"^Promote to main$")
# ci.yml's engines job: continue-on-error for every engine but Firefox, so a red
# Safari-engine machine does not fail the run (or stop main promoting) today either.
MAY_FAIL = re.compile(r"^Other engines \((?!firefox\))")


def verdict(jobs):
    """(ok, why) for one run's jobs: [{name, conclusion}]."""
    for job in jobs:
        if job["conclusion"] == "success":
            continue
        if job["conclusion"] == "skipped" and MAY_SKIP.match(job["name"]):
            continue
        if job["conclusion"] == "failure" and MAY_FAIL.match(job["name"]):
            continue
        return False, f'{job["name"]}: {job["conclusion"]}'
    for label, pattern, least in PARTS:
        found = sum(1 for j in jobs if pattern.match(j["name"]))
        if found < least:
            return False, f"{label}: {found} of {least} jobs"
    return True, "every part green"


def gh(path):
    out = subprocess.run(["gh", "api", path], check=True, capture_output=True, text=True).stdout
    return json.loads(out)


def tested(sha, repo, image):
    runs = gh(f"repos/{repo}/actions/workflows/ci.yml/runs?event=workflow_dispatch&head_sha={sha}&status=completed&per_page=20")["workflow_runs"]
    for run in runs:
        if run.get("conclusion") != "success":
            continue
        jobs = gh(f"repos/{repo}/actions/runs/{run['id']}/jobs?filter=latest&per_page=100")["jobs"]
        ok, why = verdict(jobs)
        print(f"run {run['id']} ({run.get('head_branch')}): {why}", file=sys.stderr)
        if not ok:
            continue
        exists = subprocess.run(["docker", "buildx", "imagetools", "inspect", f"{image}:ci-{sha}"], capture_output=True)
        if exists.returncode != 0:
            print(f"{image}:ci-{sha} is gone: run everything", file=sys.stderr)
            return False
        return True
    return False


def self_test():
    def job(name, conclusion="success"):
        return {"name": name, "conclusion": conclusion}

    full = (
        [job("What changed"), job("Build the candidate image"), job("Static analysis and unit tests"), job("Server tests (1/2)")]
        + [job(f"Mechanics Lab ({k}/4)") for k in range(1, 5)]
        + [job("Every answered question was asked"), job("Every credited behaviour group was witnessed")]
        + [job(f"Browser tests (match {k}/11)") for k in range(1, 12)]
        + [job("Browser tests (other 1/2)"), job("Browser tests (other 2/2) and server tests (2/2)")]
        + [job("Other engines (firefox)"), job("Other engines (webkit)"), job("Promote to main", "skipped")]
    )
    assert verdict(full)[0], verdict(full)
    webkit_red = [job(j["name"], "failure") if j["name"] == "Other engines (webkit)" else j for j in full]
    assert verdict(webkit_red)[0], "a red Safari-engine machine (continue-on-error in ci.yml) was refused"
    bites = {
        "a failed browser machine": [job(j["name"], "failure") if j["name"] == "Browser tests (match 3/11)" else j for j in full],
        "a cancelled Lab machine": [job(j["name"], "cancelled") if j["name"] == "Mechanics Lab (2/4)" else j for j in full],
        "a skipped server part": [job(j["name"], "skipped") if j["name"] == "Server tests (1/2)" else j for j in full],
        "a Lab-only run": [j for j in full if not j["name"].startswith(("Browser", "Other engines", "Static", "Server"))],
        "a browser machine missing": [j for j in full if j["name"] != "Browser tests (match 11/11)"],
        "no engines": [j for j in full if not j["name"].startswith("Other engines")],
        "a failed Firefox machine": [job(j["name"], "failure") if j["name"] == "Other engines (firefox)" else j for j in full],
        "a docs-only run": [job("What changed"), job("Static analysis and unit tests"), job("Promote to main", "skipped")],
    }
    for name, jobs in bites.items():
        assert not verdict(jobs)[0], f"{name} was taken as tested"
    print(f"tested self-test: ok (a full run passes; {len(bites)} incomplete or failed runs refused)")


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        self_test()
        sys.exit(0)
    try:
        result = tested(os.environ["GITHUB_SHA"], os.environ["GITHUB_REPOSITORY"], os.environ["IMAGE"])
    except Exception as e:  # anything uncertain: run everything
        print(f"could not tell ({e}): run everything", file=sys.stderr)
        result = False
    print(f"tested={'true' if result else 'false'}")
