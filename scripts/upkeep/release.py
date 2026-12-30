"""Release the exact commit CI passed (the owner's choice).

    python3 -I scripts/upkeep/release.py 1.44.0            # dry run: says what it would do
    python3 -I scripts/upkeep/release.py 1.44.0 --publish  # creates the GitHub release

Finds the "Version 1.44.0" commit on origin/main, and refuses unless a CI
run on EXACTLY that commit completed with the full suite green -- "Promote
to main" ("Promote to latest" on older commits) succeeded, which only happens when
every job passed and the image was tested (a documentation-only run skips it). Then it tags that
commit, whatever has been pushed since, with the notes from CHANGELOG.md.

The files people install Arena from (install/) are attached, as they are in
that commit: README.md's links lead to the newest release's.

Only publishing the release is what moves the
image Unraid pulls. .github/workflows/release.yml, on the release, retags
that commit's tested image (:<sha>) as :latest and :<version>; every green
push to main moves only :main and :<sha>, never :latest. The job was named "Promote to latest" before.

Ten of twenty releases before this were published before CI had run, and
1.29.0 never had a green run; one release sat green for nine hours waiting
for a quiet main. Neither can happen this way.

Exit 0 when released (or the dry run found nothing to refuse), 1 when it
refuses (the tag exists, no such commit, no green full run, no CHANGELOG
section), 2 when the version is missing or not N.N.N.
"""

import json
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent

# ci.yml's last job, which succeeds only when every job passed and the image
# was tested. The second is its name on older commits, when it moved :latest.
PROMOTE_JOBS = ("Promote to main", "Promote to latest")

INSTALL_FILES = ("compose.yaml", "compose-unraid.yaml", "Install-Proxic-Arena.cmd")


def run(*args, tries=3):
    """A command's output; GitHub's API answers 502 now and then, so try again."""
    for attempt in range(tries):
        done = subprocess.run(args, capture_output=True, text=True, encoding="utf-8", cwd=ROOT)
        if done.returncode == 0:
            return done.stdout
        if attempt + 1 < tries:
            time.sleep(5)
    refuse(f"{' '.join(args[:3])} failed: {done.stderr.strip()[:200]}")


def refuse(why):
    print(f"NOT RELEASED: {why}", file=sys.stderr)
    sys.exit(1)


def version_commit(version):
    run("git", "fetch", "-q", "origin", "main")
    for line in run("git", "log", "origin/main", "--format=%H%x09%s", "-n", "400").splitlines():
        sha, _, subject = line.partition("\t")
        if subject == f"Version {version}":
            return sha
    refuse(f'no "Version {version}" commit on origin/main')


def green_full_run(sha):
    runs = json.loads(run("gh", "run", "list", "--workflow", "ci.yml", "--commit", sha,
                          "--json", "databaseId,status,conclusion,event", "--limit", "20"))
    for ci in runs:
        if ci["event"] != "push" or ci["status"] != "completed" or ci["conclusion"] != "success":
            continue
        # filter=latest: a run rerun after a flake counts by its last attempt.
        jobs = json.loads(run("gh", "api", f"repos/{{owner}}/{{repo}}/actions/runs/{ci['databaseId']}/jobs?filter=latest&per_page=100"))["jobs"]
        if any(j["name"] in PROMOTE_JOBS and j["conclusion"] == "success" for j in jobs):
            return ci["databaseId"]
    states = ", ".join(f'{c["databaseId"]} {c["status"]}/{c["conclusion"]}' for c in runs) or "none"
    refuse(f"no full-suite green CI run on {sha[:12]} (runs: {states})")


def notes(version):
    text = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    m = re.search(rf"^## {re.escape(version)} — .*?\n(.*?)(?=^## |\Z)", text, re.S | re.M)
    if not m or not m.group(1).strip():
        refuse(f"no CHANGELOG.md section for {version}")
    return m.group(1).strip() + "\n"


def install_files(sha, folder):
    """install/'s files as they are in [sha], put in [folder]: a release's file is named as its file is."""
    for name in INSTALL_FILES:
        done = subprocess.run(["git", "show", f"{sha}:install/{name}"], capture_output=True, cwd=ROOT)
        if done.returncode != 0:
            refuse(f"install/{name} is not in {sha[:12]}")
        text = done.stdout.replace(b"\r\n", b"\n")
        # Windows reads a .cmd wrong without its own line ends, which git leaves out.
        (folder / name).write_bytes(text.replace(b"\n", b"\r\n") if name.endswith(".cmd") else text)
    return [str(folder / name) for name in INSTALL_FILES]


def main():
    args = sys.argv[1:]
    if not args or not re.fullmatch(r"\d+\.\d+\.\d+", args[0]):
        print(__doc__)
        sys.exit(2)
    version, publish = args[0], "--publish" in args[1:]
    tag = f"v{version}"
    if subprocess.run(["gh", "release", "view", tag], capture_output=True, cwd=ROOT).returncode == 0:
        refuse(f"{tag} already exists")
    sha = version_commit(version)
    ci = green_full_run(sha)
    body = notes(version)
    with tempfile.TemporaryDirectory() as made:
        files = install_files(sha, Path(made))
        print(f"{tag}: commit {sha[:12]}, CI run {ci} green with the full suite")
        print(f"notes: {len(body.splitlines())} lines from CHANGELOG.md; attached: {', '.join(INSTALL_FILES)}")
        if not publish:
            print("dry run: add --publish to create the release")
            return
        said = Path(made) / "notes.md"
        said.write_text(body, encoding="utf-8")
        run("gh", "release", "create", tag, *files, "--target", sha, "--title", f"Proxic Arena {version}", "--notes-file", str(said))
    print(f"released {tag} at {sha[:12]}")


if __name__ == "__main__":
    main()
