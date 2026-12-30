"""Weekly version watch: has anything we pin moved upstream? (Owner 2026-12-02.)

    python3 -I scripts/upkeep/version-watch.py [--out DIR] [--image NAME:TAG@sha256:DIGEST]
                                        [--playwright VERSION] [--root DIR]
    python3 -I scripts/upkeep/version-watch.py --self-test

Run by .github/workflows/version-watch.yml every Monday, beside the Forge
release watch (forge-watch.yml). It reads the pins from the code and asks
the registries, read-only, three things:

  1. Every image pinned by digest (`FROM`/`COPY --from=` in the Dockerfile,
     `image:` in every docker-compose*.yml and install/*.yaml): does its tag still point at
     the digest we pin? If not, the publisher rebuilt it (usually the same
     version with newer operating-system packages). Docker Hub's tag API
     gives the tag's current digest (the multi-platform index, the same
     digest we pin) and when it was pushed.
  2. For the same images: is there a newer tag of the same variant with the
     same major version (eclipse-temurin 25.0.x-jdk-alpine, node
     24.x-alpine, postgres 18.x-alpine)? Read from Docker Hub's tag list,
     newest-pushed first.
  3. Playwright: is npm's latest @playwright/test newer than both our pin
     (frontend/package.json) and the newest version already tried and
     refused (PLAYWRIGHT_REFUSED)? If so, which Firefox build does it ship
     (its playwright-core browsers.json, one small file from jsDelivr).

Each finding is written to DIR as NN.title and NN.md, one GitHub issue
each; the workflow opens an issue only when none (open or closed) has that
title, so each new digest, tag or version is reported once. Titles carry
the new digest, tag or version, so a second rebuild is a new issue.

Test only (the workflow's dispatch inputs): --image treats NAME:TAG as
pinned at that digest, --playwright treats VERSION as both our pin and the
newest tried. Either one checks only what was given, and titles start
"[test] ".

Changes nothing. Exit 0 when every lookup answered (whatever it found),
1 when a lookup failed (what was found is still written), 2 on bad input.
"""
import json
import os
import pathlib
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

HUB = "https://hub.docker.com/v2/repositories"
NPM_LATEST = "https://registry.npmjs.org/@playwright%2ftest/latest"
BROWSERS_JSON = "https://cdn.jsdelivr.net/npm/playwright-core@{version}/browsers.json"
AGENT = "version-watch (GitHub Actions)"
WORKFLOW = ".github/workflows/version-watch.yml"
INDEX = "docs/operations/SOFTWARE_INDEX.md"

# The newest Playwright tried on a side branch and refused: 1.65.2, whose
# Firefox (build 1572) crashes our pages in CI (step 8e). 1.66.1
# passed and is in use. Raise this after each refused trial, so
# the watch reports only versions nobody has tried yet.
PLAYWRIGHT_REFUSED = "1.65.2"
CRASHING_FIREFOX = "1572"

IMAGE = re.compile(r"([\w./-]+?):([\w.\-]+)@sha256:([0-9a-f]{64})")
TAG = re.compile(r"^(\d+(?:\.\d+)*)(?:_(\d+))?(.*)$")
SHORT = 12


# ---------------------------------------------------------------- reading pins

def read(root, rel):
    path = root / rel
    return path.read_text(encoding="utf-8") if path.exists() else ""


def compose_files(root):
    """Every docker-compose*.yml, and what a new server is installed from."""
    return sorted(p.name for p in root.glob("docker-compose*.yml")) + \
        sorted(f"install/{p.name}" for p in root.glob("install/*.yaml"))


def pinned_images(root):
    """{(name, tag): {"digest": d, "files": [...]}} from the Dockerfile and
    every compose file. Images pinned by tag only (ours, :latest) are
    not digests and are skipped."""
    found = {}
    files = ["Dockerfile"] + compose_files(root)
    for rel in files:
        for line in read(root, rel).splitlines():
            stripped = line.strip()
            if not (stripped.startswith(("FROM ", "COPY --from=", "image:"))):
                continue
            for m in IMAGE.finditer(stripped):
                key = (m.group(1), m.group(2))
                entry = found.setdefault(key, {"digest": m.group(3), "files": []})
                if entry["digest"] != m.group(3):
                    raise SystemExit(f"{rel}: {key[0]}:{key[1]} is pinned at two digests "
                                     f"({entry['digest'][:SHORT]}, {m.group(3)[:SHORT]})")
                if rel not in entry["files"]:
                    entry["files"].append(rel)
    return found


def unread(root):
    """What this tool reads its pins from and found none in."""
    return ([] if pinned_images(root) else ["no image pinned by digest"]) + \
        ([] if semver(pinned_playwright(root)) else ["no Playwright version"])


def files_holding(root, digest):
    """Every file the software index check reads images from that holds this
    digest (TestPostgres.kt pins the database image by digest alone)."""
    rels = ["Dockerfile"] + compose_files(root) + \
        sorted(str(p.relative_to(root)).replace("\\", "/") for p in root.glob("server/src/test/**/TestPostgres.kt"))
    return [rel for rel in rels if digest in read(root, rel)]


def pinned_playwright(root):
    data = json.loads(read(root, "frontend/package.json") or "{}")
    return data.get("devDependencies", {}).get("@playwright/test") or data.get("dependencies", {}).get("@playwright/test")


# ---------------------------------------------------------------- versions

def tag_key(tag):
    """(numbers padded to 6, build, variant) for tags such as 25.0.5.1_2-jdk-alpine,
    24.23.0-alpine, 18.7-alpine, 3.24.4; None when not version-led."""
    m = TAG.match(tag)
    if not m:
        return None
    numbers = tuple(int(n) for n in m.group(1).split("."))
    return numbers + (0,) * (6 - len(numbers)), int(m.group(2) or 0), m.group(3)


def newer_in_line(tag, candidates):
    """The newest candidate with the same variant (suffix) and major version
    as `tag`, if newer than it; else None."""
    ours = tag_key(tag)
    if ours is None:
        return None
    best = None
    for cand in candidates:
        key = tag_key(cand)
        if key is None or key[2] != ours[2] or key[0][0] != ours[0][0]:
            continue
        if key[:2] > ours[:2] and (best is None or key[:2] > tag_key(best)[:2]):
            best = cand
    return best


def semver(v):
    m = re.fullmatch(r"(\d+)\.(\d+)\.(\d+)", v or "")
    return tuple(int(x) for x in m.groups()) if m else None


# ---------------------------------------------------------------- network

def get_json(url):
    last = None
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": AGENT, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=30) as resp:
                return json.load(resp)
        except urllib.error.HTTPError as e:
            last = e
            if e.code == 404:
                break
        except (urllib.error.URLError, TimeoutError, ValueError) as e:
            last = e
        time.sleep(5 * (attempt + 1))
    raise LookupError(f"{url}: {last}")


def hub_repo(name):
    if name.count("/") >= 2 or "." in name.split("/")[0]:
        return None  # another registry (ghcr.io/..., quay.io/...): not Docker Hub
    return name if "/" in name else "library/" + name


def hub_tag(repo, tag):
    data = get_json(f"{HUB}/{repo}/tags/{urllib.parse.quote(tag)}")
    return data["digest"], (data.get("tag_last_pushed") or data.get("last_updated") or "")[:10]


def hub_tags(repo, prefix, pages=2):
    names = []
    url = f"{HUB}/{repo}/tags?page_size=100&ordering=last_updated&name={urllib.parse.quote(prefix)}"
    for _ in range(pages):
        data = get_json(url)
        names += [t["name"] for t in data.get("results", [])]
        url = data.get("next")
        if not url:
            break
    return names


class Net:
    """The real lookups; the self-test swaps in a fake."""
    def tag(self, repo, tag):
        return hub_tag(repo, tag)

    def tags(self, repo, prefix):
        return hub_tags(repo, prefix)

    def playwright_latest(self):
        return get_json(NPM_LATEST)["version"]

    def firefox_build(self, version):
        for browser in get_json(BROWSERS_JSON.format(version=version)).get("browsers", []):
            if browser.get("name") == "firefox":
                return browser.get("revision"), browser.get("browserVersion")
        return None, None


# ---------------------------------------------------------------- issues

def digest_issue(name, tag, old, new, date, files, newer, prefix):
    title = f"{prefix}New build of {name}:{tag} available (sha256:{new[:SHORT]})"
    where = "\n".join(f"- `{f}`" for f in files) or "- (no file holds the old digest)"
    newer_line = (f"\nA newer tag in the same line also exists: **{name}:{newer}** "
                  f"(see its own issue). Consider moving to it instead.\n" if newer else "")
    body = f"""The publisher has rebuilt `{name}:{tag}`: the tag now points at a different build than the one we pin. Usually that is the same version with newer operating-system packages (often security fixes).

| | Digest | Pushed |
| --- | --- | --- |
| We pin | `sha256:{old}` | |
| The tag now | `sha256:{new}` | {date or "unknown"} |

Where we pin it:
{where}
{newer_line}
**What to do**
1. Replace the old digest with the new one in every file above.
2. Update its row in `{INDEX}` (the digest's first 12 characters, AGENTS ENV-005) and run `python -I scripts/records/check-software-index.py`.
3. Push and let CI run in full.
4. Release as usual.

Opened by the weekly version watch (`{WORKFLOW}`). Nothing updates by itself.
"""
    return title, body


def tag_issue(name, tag, newer, digest, date, files, prefix):
    title = f"{prefix}{name}:{newer} is out (we use {tag})"
    where = "\n".join(f"- `{f}`" for f in files)
    body = f"""A newer tag of `{name}` in the line we use is published: **`{newer}`** (we use `{tag}`).

| | Tag | Digest | Pushed |
| --- | --- | --- | --- |
| We use | `{tag}` | | |
| Newer | `{newer}` | `{digest or "unknown"}` | {date or "unknown"} |

Where we pin it:
{where}

**What to do**
1. Check `{INDEX}` for a hold on this software (the "Deliberate holds" table) before moving.
2. Change the tag and the digest together in every file above (`docker buildx imagetools inspect {name}:{newer}` shows the digest).
3. Update its row in `{INDEX}` (AGENTS ENV-005) and run `python -I scripts/records/check-software-index.py`.
4. Push and let CI run in full, then release as usual.

Opened by the weekly version watch (`{WORKFLOW}`). Nothing updates by itself.
"""
    return title, body


def playwright_issue(pinned, latest, firefox, prefix):
    title = f"{prefix}Playwright {latest} is out (we use {pinned})"
    revision, browser = firefox
    if revision:
        same = " (the same build that crashes our pages)" if revision == CRASHING_FIREFOX else \
            f" (not build {CRASHING_FIREFOX}, the one that crashes our pages: worth a trial)"
        ff = f"It ships Firefox {browser}, build {revision}{same}."
    else:
        ff = "Its Firefox build could not be read; see `node_modules/playwright-core/browsers.json` after installing it."
    body = f"""Playwright **{latest}** is on npm. We pin `@playwright/test` at {pinned}.

{ff}

**What to do**
1. Try it on a side branch, as was done for 1.66.1: only `@playwright/test` and its lock file move, then run CI (`workflow_dispatch`) and read the "Other engines (firefox)" job.
2. If Firefox passes, move it on main with `{INDEX}` (AGENTS ENV-005), push, and release as usual.
3. If it still crashes, record the trial in `{INDEX}` and raise `PLAYWRIGHT_REFUSED` in `scripts/upkeep/version-watch.py` to {latest}.

Opened by the weekly version watch (`{WORKFLOW}`). Nothing updates by itself.
"""
    return title, body


# ---------------------------------------------------------------- the watch

def watch(root, net, test_image=None, test_playwright=None, log=print):
    """[(title, body)], [failed lookups], [lines for the run's summary]."""
    testing = bool(test_image or test_playwright)
    prefix = "[test] " if testing else ""
    issues, failed, summary = [], [], []

    images = pinned_images(root)
    if testing:
        images = {}
        if test_image:
            m = IMAGE.fullmatch(test_image)
            name, tag, digest = m.groups()
            images[(name, tag)] = {"digest": digest,
                                   "files": [f for f in pinned_images(root).get((name, tag), {}).get("files", [])]}

    for (name, tag), entry in sorted(images.items()):
        repo = hub_repo(name)
        if repo is None:
            summary.append(f"{name}:{tag}: not on Docker Hub, not checked.")
            continue
        try:
            new, date = net.tag(repo, tag)
        except LookupError as e:
            failed.append(f"{name}:{tag}: {e}")
            continue
        newer = None
        major = (tag_key(tag) or ((None,),))[0][0]
        if major is not None:
            try:
                newer = newer_in_line(tag, net.tags(repo, f"{major}."))
            except LookupError as e:
                failed.append(f"{name} tags: {e}")
        old = entry["digest"]
        files = files_holding(root, old) or entry["files"]
        if new != "sha256:" + old:
            issues.append(digest_issue(name, tag, old, new.removeprefix("sha256:"), date, files, newer, prefix))
            summary.append(f"{name}:{tag}: new build, sha256:{new.removeprefix('sha256:')[:SHORT]} ({date}).")
        else:
            summary.append(f"{name}:{tag}: unchanged (sha256:{old[:SHORT]}).")
        if newer:
            try:
                n_digest, n_date = net.tag(repo, newer)
            except LookupError:
                n_digest, n_date = None, None
            issues.append(tag_issue(name, tag, newer, n_digest, n_date, files, prefix))
            summary.append(f"{name}:{tag}: newer tag {newer}.")

    if test_playwright or not testing:
        pinned = test_playwright or pinned_playwright(root)
        tried = test_playwright or PLAYWRIGHT_REFUSED
        try:
            latest = net.playwright_latest()
        except LookupError as e:
            failed.append(f"Playwright: {e}")
            latest = None
        if latest:
            floor = max(filter(None, [semver(pinned), semver(tried)]), default=None)
            if semver(latest) and floor and semver(latest) > floor:
                try:
                    firefox = net.firefox_build(latest)
                except LookupError:
                    firefox = (None, None)
                issues.append(playwright_issue(pinned, latest, firefox, prefix))
                summary.append(f"Playwright: {latest} is out (we hold {pinned}).")
            else:
                summary.append(f"Playwright: {latest} is npm's latest; we hold {pinned}, "
                               f"{tried} already tried. Nothing new.")
    for line in summary:
        log(line)
    for line in failed:
        log("FAILED: " + line)
    return issues, failed, summary


def write_out(out, issues):
    out.mkdir(parents=True, exist_ok=True)
    for i, (title, body) in enumerate(issues, 1):
        (out / f"{i:02d}.title").write_text(title + "\n", encoding="utf-8", newline="\n")
        (out / f"{i:02d}.md").write_text(body, encoding="utf-8", newline="\n")


# ---------------------------------------------------------------- self-test

def self_test():
    import tempfile
    d_pg, d_node = "1" * 64, "2" * 64
    files = {
        "Dockerfile": f"FROM node:24.23.0-alpine@sha256:{d_node} AS frontend\n"
                      f"COPY --from=eclipse-temurin:17.0.21.1_2-jdk-alpine@sha256:{'3' * 64} /a /b\n",
        "docker-compose.yml": f"services:\n  db:\n    image: postgres:18.7-alpine@sha256:{d_pg}\n"
                              "  app:\n    image: ghcr.io/x/app:latest\n",
        "docker-compose.dev.yml": f"    image: postgres:18.7-alpine@sha256:{d_pg}\n",
        "install/compose.yaml": f"    image: postgres:18.7-alpine@sha256:{d_pg}\n",
        "server/src/test/kotlin/TestPostgres.kt": f'.parse("postgres@sha256:{d_pg}")\n',
        "frontend/package.json": json.dumps({"devDependencies": {"@playwright/test": "1.64.1"}}),
    }

    class Fake:
        def __init__(self, digests, tags, latest, firefox=("1572", "159.0")):
            self.digests, self.taglist, self.latest, self.ff = digests, tags, latest, firefox

        def tag(self, repo, tag):
            if (repo, tag) not in self.digests:
                raise LookupError(f"{repo}:{tag} not found")
            return "sha256:" + self.digests[(repo, tag)], "2026-12-01"

        def tags(self, repo, prefix):
            return self.taglist.get(repo, [])

        def playwright_latest(self):
            return self.latest

        def firefox_build(self, version):
            return self.ff

    today = {("library/node", "24.23.0-alpine"): d_node,
             ("library/eclipse-temurin", "17.0.21.1_2-jdk-alpine"): "3" * 64,
             ("library/postgres", "18.7-alpine"): d_pg}
    tags_today = {"library/postgres": ["18.7-alpine", "18.7-alpine3.24", "18.6-alpine", "18-alpine", "19.0-alpine"],
                  "library/eclipse-temurin": ["17.0.21.1_2-jdk-alpine", "17.0.21_9-jdk-alpine", "25.0.5.1_2-jdk-alpine",
                                              "17.0.21.1_2-jre-alpine", "17-jdk-alpine"],
                  "library/node": ["24.23.0-alpine", "24.22.3-alpine", "24.23.0-alpine3.24", "26.1.0-alpine"]}

    cases = [
        ("today's pins: nothing to report", Fake(today, tags_today, "1.65.2"), {}, []),
        ("postgres rebuilt", Fake({**today, ("library/postgres", "18.7-alpine"): "9" * 64}, tags_today, "1.65.2"), {},
         ["New build of postgres:18.7-alpine available (sha256:999999999999)"]),
        ("a newer patch in the line, not a new major or another variant",
         Fake(today, {**tags_today, "library/node": tags_today["library/node"] + ["24.24.0-alpine", "24.25.0-slim"]},
              "1.65.2"), {}, ["node:24.24.0-alpine is out (we use 24.23.0-alpine)"]),
        ("Temurin's 17.0.21.1_2 comes after 17.0.21_11, not before",
         Fake(today, {**tags_today, "library/eclipse-temurin": tags_today["library/eclipse-temurin"]
                      + ["17.0.21_11-jdk-alpine", "17.0.22_7-jdk-alpine"]}, "1.65.2"), {},
         ["eclipse-temurin:17.0.22_7-jdk-alpine is out (we use 17.0.21.1_2-jdk-alpine)"]),
        ("Playwright newer than the tried one", Fake(today, tags_today, "1.66.0", ("1590", "161.0")), {},
         ["Playwright 1.66.0 is out (we use 1.64.1)"]),
        ("test input: a fake old digest", Fake(today, tags_today, "1.65.2"),
         {"test_image": f"postgres:18.7-alpine@sha256:{'0' * 64}"},
         [f"[test] New build of postgres:18.7-alpine available (sha256:{d_pg[:SHORT]})"]),
        ("test input: an old Playwright", Fake(today, tags_today, "1.65.2"), {"test_playwright": "1.60.0"},
         ["[test] Playwright 1.65.2 is out (we use 1.60.0)"]),
    ]
    failed = 0
    with tempfile.TemporaryDirectory() as tmp:
        root = pathlib.Path(tmp)
        ok = len(unread(root)) == 2
        failed += not ok
        print(("PASS " if ok else "FAIL ") + "a folder with no pins is refused, not called current")
        for rel, text in files.items():
            (root / rel).parent.mkdir(parents=True, exist_ok=True)
            (root / rel).write_text(text, encoding="utf-8")
        ok = not unread(root)
        failed += not ok
        print(("PASS " if ok else "FAIL ") + "the pins are read")
        for label, net, kwargs, want in cases:
            issues, lookups, _ = watch(root, net, log=lambda _line: None, **kwargs)
            got = [title for title, _ in issues]
            ok = got == want and not lookups
            failed += not ok
            print(("PASS " if ok else "FAIL ") + label + ("" if ok else f": got {got}, want {want}, failed {lookups}"))
        # The rebuilt database image's issue names every file holding its digest, the test pin included.
        issues, _, _ = watch(root, Fake({**today, ("library/postgres", "18.7-alpine"): "9" * 64}, tags_today, "1.65.2"),
                             log=lambda _line: None)
        body = issues[0][1]
        ok = all(f"`{f}`" in body for f in ("docker-compose.yml", "docker-compose.dev.yml", "install/compose.yaml",
                                             "server/src/test/kotlin/TestPostgres.kt")) and f"sha256:{d_pg}" in body
        failed += not ok
        print(("PASS " if ok else "FAIL ") + "the issue lists every file holding the old digest")
        # The Playwright issue names the Firefox build and the trial to run.
        issues, _, _ = watch(root, Fake(today, tags_today, "1.66.0", ("1572", "159.0")), log=lambda _line: None)
        ok = "build 1572 (the same build that crashes our pages)" in issues[0][1] and "Try it on a side branch" in issues[0][1]
        failed += not ok
        print(("PASS " if ok else "FAIL ") + "the Playwright issue names its Firefox build and the trial to run")
        # A failed lookup is reported, and what was found is still returned.
        broken = Fake({k: v for k, v in today.items() if k[0] != "library/node"}, tags_today, "1.66.0")
        issues, lookups, _ = watch(root, broken, log=lambda _line: None)
        ok = len(lookups) == 1 and "node" in lookups[0] and [t for t, _ in issues] == ["Playwright 1.66.0 is out (we use 1.64.1)"]
        failed += not ok
        print(("PASS " if ok else "FAIL ") + "a failed lookup is reported without losing the rest")
    print("self-test:", "FAILED" if failed else "passed")
    return 1 if failed else 0


# ---------------------------------------------------------------- main

def main(argv):
    if argv[1:] == ["--self-test"]:
        return self_test()
    args = {"--out": None, "--image": None, "--playwright": None, "--root": None}
    rest = argv[1:]
    while rest:
        flag = rest.pop(0)
        if flag not in args or not rest:
            print(__doc__, file=sys.stderr)
            return 2
        args[flag] = rest.pop(0).strip() or None
    if args["--image"] and not IMAGE.fullmatch(args["--image"]):
        print(f"--image must look like name:tag@sha256:<64 hex>, got {args['--image']!r}", file=sys.stderr)
        return 2
    if args["--playwright"] and not semver(args["--playwright"]):
        print(f"--playwright must look like 1.64.1, got {args['--playwright']!r}", file=sys.stderr)
        return 2
    root = pathlib.Path(args["--root"] or pathlib.Path(__file__).resolve().parent.parent.parent)
    blind = unread(root)
    if blind:
        print(f"WRONG: {root} holds {' and '.join(blind)}: nothing to watch, so \"every pin is current\" would mean nothing")
        return 1
    issues, failed, summary = watch(root, Net(), args["--image"], args["--playwright"])
    if args["--out"]:
        write_out(pathlib.Path(args["--out"]), issues)
    for title, body in issues:
        print(f"\n=== {title}\n{body}")
    if not issues:
        print("\nNo change: every pin is current." if not failed else "\nNo change found (some lookups failed).")
    step_summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if step_summary:
        with open(step_summary, "a", encoding="utf-8") as f:
            f.write("".join(f"- {line}\n" for line in summary + ["FAILED: " + x for x in failed]))
    for line in failed:
        print(f"::warning title=Version watch::lookup failed: {line}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
