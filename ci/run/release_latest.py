"""Put a release on Unraid's tag: retag a release's tested image as :latest.

Spec 0146 ("Releases only", owner 2026-12-04): Unraid pulls
ghcr.io/rudeleft/proxic_arena:latest, and that tag moves ONLY when a
version is released. Every green push to main moves :main and :<sha>
(ci.yml, "Promote to main"); this moves :latest and :<version> to the
image of the release's commit, from its :<sha> -- the tag ci.yml's last
job made only after every job on that commit passed. Nothing is built.

    python3 -I ci/run/release_latest.py v1.83.0            # in release.yml
    python3 -I ci/run/release_latest.py v1.83.0 --dry-run  # says what it would move
    python3 -I ci/run/release_latest.py --self-test

Refuses (exit 1, nothing moved) when:
  - the tag is not a version (v1.83.0 or 1.83.0);
  - the release is a draft or a pre-release (GitHub's /releases/latest,
    which the server asks, leaves those out too: a test release must never
    reach the owner's server);
  - the commit's :<sha> image does not exist, or says it was built from
    another commit (no full green run on that commit: scripts/upkeep/release.py
    refuses such a release in the first place).
Moves :<version> but NOT :latest when the release is not GitHub's latest
release (a fix for an older version published after a newer one): the
server would not offer it either.

Needs GH_TOKEN (the workflow's own token), GITHUB_REPOSITORY and IMAGE.
"""

import json
import os
import re
import subprocess
import sys

VERSION = re.compile(r"^v?(\d+)\.(\d+)\.(\d+)$")


def plan(tag, release, latest_tag, sha, image_revision, image):
    """What to move, as (tags, source), or raise ValueError with why not. Pure, for the self-test."""
    m = VERSION.match(tag or "")
    if not m:
        raise ValueError(f"{tag!r} is not a version tag")
    if release.get("draft") or release.get("prerelease"):
        raise ValueError(f"{tag} is a draft or a pre-release: Unraid's :latest does not move for it")
    if not re.fullmatch(r"[0-9a-f]{40}", sha or ""):
        raise ValueError(f"{tag} does not name a commit ({sha!r})")
    if image_revision != sha:
        raise ValueError(f"{image}:{sha} is missing or was built from {image_revision or 'nothing'}: "
                         "no full green CI run on that commit")
    version = ".".join(m.groups())
    tags = [f"{image}:{version}"]
    if latest_tag == tag:
        tags.insert(0, f"{image}:latest")
    return tags, f"{image}:{sha}"


def run(*args):
    return subprocess.run(args, check=True, capture_output=True, text=True).stdout


def revision_of(ref):
    """The org.opencontainers.image.revision label of an image, '' when it cannot be read."""
    try:
        found = json.loads(run("docker", "buildx", "imagetools", "inspect", ref, "--format", "{{json .Image}}"))
    except (subprocess.CalledProcessError, json.JSONDecodeError):
        return ""
    configs = [found] if "config" in found else [v for v in found.values() if isinstance(v, dict)]
    for config in configs:
        revision = ((config.get("config") or {}).get("Labels") or {}).get("org.opencontainers.image.revision", "")
        if revision:
            return revision
    return ""


def main(tag, dry_run):
    repo, image = os.environ["GITHUB_REPOSITORY"], os.environ["IMAGE"]
    release = json.loads(run("gh", "api", f"repos/{repo}/releases/tags/{tag}"))
    latest_tag = json.loads(run("gh", "api", f"repos/{repo}/releases/latest")).get("tag_name")
    sha = run("gh", "api", f"repos/{repo}/commits/{tag}", "--jq", ".sha").strip()
    try:
        tags, source = plan(tag, release, latest_tag, sha, revision_of(f"{image}:{sha}"), image)
    except ValueError as why:
        print(f"NOT MOVED: {why}", file=sys.stderr)
        return 1
    if latest_tag != tag:
        print(f"{tag} is not GitHub's latest release ({latest_tag}): :latest stays where it is")
    print(f"{source} -> {', '.join(tags)}")
    if dry_run:
        print("dry run: nothing moved")
        return 0
    args = ["docker", "buildx", "imagetools", "create"]
    for t in tags:
        args += ["--tag", t]
    subprocess.run(args + [source], check=True)
    print("moved")
    return 0


def self_test():
    image = "ghcr.io/x/app"
    sha = "a" * 40
    ok = {"draft": False, "prerelease": False}
    cases = [
        ("the newest release moves latest and its version",
         ("v1.83.0", ok, "v1.83.0", sha, sha), ([f"{image}:latest", f"{image}:1.83.0"], f"{image}:{sha}")),
        ("a tag without the v",
         ("1.83.0", ok, "1.83.0", sha, sha), ([f"{image}:latest", f"{image}:1.83.0"], f"{image}:{sha}")),
        ("an older line's fix moves only its version",
         ("v1.82.2", ok, "v1.83.0", sha, sha), ([f"{image}:1.82.2"], f"{image}:{sha}")),
        ("a pre-release never moves anything", ("v1.83.0", {"prerelease": True}, "v1.83.0", sha, sha), None),
        ("a draft never moves anything", ("v1.83.0", {"draft": True}, "v1.83.0", sha, sha), None),
        ("a commit with no tested image", ("v1.83.0", ok, "v1.83.0", sha, ""), None),
        ("an image from another commit", ("v1.83.0", ok, "v1.83.0", sha, "b" * 40), None),
        ("not a version", ("nightly", ok, "nightly", sha, sha), None),
        ("no commit", ("v1.83.0", ok, "v1.83.0", "", ""), None),
    ]
    failed = 0
    for name, (tag, release, latest, commit, revision), want in cases:
        try:
            got = plan(tag, release, latest, commit, revision, image)
        except ValueError:
            got = None
        if got != want:
            failed += 1
            print(f"FAIL {name}: {got} != {want}")
        else:
            print(f"ok   {name}")
    return 1 if failed else 0


if __name__ == "__main__":
    argv = sys.argv[1:]
    if argv == ["--self-test"]:
        sys.exit(self_test())
    if not argv or argv[0].startswith("-"):
        print(__doc__)
        sys.exit(2)
    sys.exit(main(argv[0], "--dry-run" in argv[1:]))
