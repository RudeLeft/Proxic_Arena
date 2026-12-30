"""AGENTS ENV-005 -- every version set in the code is the one the software index states.

    python -I scripts/records/check-software-index.py [repo-root]
    python -I scripts/records/check-software-index.py --self-test

docs/operations/SOFTWARE_INDEX.md is the one list of every piece of
software we use (owner 2026-12-02: three audits in one day each found
something the last had missed). It is only useful if it says what the
code says, so a version change updates it in the same commit.

What is read from the code (each value with the name of its setting):
  gradle.properties             every key ending in "Version"
  build.gradle.kts              plugins { id(...)/kotlin(...) version "..." }
  server/build.gradle.kts       jvmToolchain, jvmTarget, options.release,
                                ktlint version.set
  gradle-wrapper.properties     distributionUrl's Gradle version,
                                distributionSha256Sum
  frontend/package.json         dependencies, devDependencies, engines
  .nvmrc                        Node
  Dockerfile, docker-compose*.yml, install/*.yaml, TestPostgres.kt
                                every image: its tag and its digest;
                                the Dockerfile's pinned `apk add` packages
  forge-worker/pom.xml          every literal <version>, maven.compiler.release
  forge-pin.properties          forge.release, forge.commit, forge.maven.version
  forge_patches/                how many *.patch files there are, when any
  .github/workflows/*.yml       every `uses:`, runs-on, java-version,
                                node-version

What the index must hold, for each (setting, value): a table row whose
"Where it's set" cell names the setting in backticks (`ktorVersion`,
`react`, `postgres`, `actions/checkout`) and whose "Version we use" cell
holds the value in backticks -- a digest or commit as its first 12
characters. And the other way: a row whose "Where it's set" cell names a
setting may hold, in its "Version we use" cell, only backticked values
the code sets for a setting that row names, so a stale version cannot
linger beside the new one.

Exit 0 when the index and the code agree; 1 naming each difference.
"""
import json
import pathlib
import re
import sys

INDEX = "docs/operations/SOFTWARE_INDEX.md"
WHERE, VERSION = "where it's set", "version we use"
SHORT = 12  # digests and commits are written as their first 12 characters

IMAGE = re.compile(r"([\w./-]+?)(?::([\w.\-]+))?@sha256:([0-9a-f]{64})")
BACKTICK = re.compile(r"`([^`]+)`")


def read(root, rel):
    path = root / rel
    return path.read_text(encoding="utf-8") if path.exists() else ""


def add(found, setting, value, origin):
    found.setdefault(setting, {})[str(value)] = origin


def short(value):
    return value[:SHORT] if re.fullmatch(r"[0-9a-f]{40,64}", value) else value


def code_versions(root):
    """{setting: {value: where it was read}} from the code."""
    found = {}
    for line in read(root, "gradle.properties").splitlines():
        m = re.match(r"\s*(\w+Version)\s*=\s*(\S+)", line)
        if m:
            add(found, m.group(1), m.group(2), "gradle.properties")

    for m in re.finditer(r'(?:id\("([\w.-]+)"\)|kotlin\("([\w.-]+)"\))\s*version\s*"([^"]+)"',
                         read(root, "build.gradle.kts")):
        plugin = m.group(1) or "org.jetbrains.kotlin." + m.group(2)
        add(found, plugin, m.group(3), "build.gradle.kts")

    server = read(root, "server/build.gradle.kts")
    for m in re.finditer(r"jvmToolchain\((\d+)\)", server):
        add(found, "jvmToolchain", m.group(1), "server/build.gradle.kts")
    for m in re.finditer(r"JvmTarget\.JVM_(\d+)|jvmTarget\s*=\s*\"(\d+)\"", server):
        add(found, "jvmTarget", m.group(1) or m.group(2), "server/build.gradle.kts")
    for m in re.finditer(r"options\.release\.set\((\d+)\)", server):
        add(found, "options.release", m.group(1), "server/build.gradle.kts")
    m = re.search(r"ktlint\s*\{[^}]*?version\.set\(\"([^\"]+)\"\)", server, re.S)
    if m:
        add(found, "ktlint.version", m.group(1), "server/build.gradle.kts")

    wrapper = read(root, "gradle/wrapper/gradle-wrapper.properties")
    m = re.search(r"distributionUrl=.*gradle-([\w.]+?)-(?:bin|all)\.zip", wrapper)
    if m:
        add(found, "distributionUrl", m.group(1), "gradle-wrapper.properties")
    m = re.search(r"distributionSha256Sum=([0-9a-f]{64})", wrapper)
    if m:
        add(found, "distributionSha256Sum", short(m.group(1)), "gradle-wrapper.properties")

    package = read(root, "frontend/package.json")
    if package:
        data = json.loads(package)
        for section in ("dependencies", "devDependencies"):
            for name, version in data.get(section, {}).items():
                add(found, name, version, "frontend/package.json " + section)
        for name, version in data.get("engines", {}).items():
            add(found, "engines." + name, version, "frontend/package.json engines")
    nvmrc = read(root, ".nvmrc").strip()
    if nvmrc:
        add(found, ".nvmrc", nvmrc.lstrip("v"), ".nvmrc")

    image_files = ["Dockerfile"] + sorted(p.name for p in root.glob("docker-compose*.yml")) + \
        sorted(f"install/{p.name}" for p in root.glob("install/*.yaml")) + \
        [str(p.relative_to(root)).replace("\\", "/") for p in root.glob("server/src/test/**/TestPostgres.kt")]
    for rel in image_files:
        for line in read(root, rel).splitlines():
            if rel.endswith(".kt") and "sha256:" not in line:
                continue
            for m in IMAGE.finditer(line):
                name = m.group(1).split("/")[-1] if m.group(1).startswith("library/") else m.group(1)
                if m.group(2):
                    add(found, name, m.group(2), rel)
                add(found, name, short(m.group(3)), rel)
            if rel.startswith(("docker-compose", "install/")):
                m = re.match(r"\s*image:\s*(?:\$\{\w+:-)?([^\s@}$]+):([\w.\-]+)\}?\s*$", line)
                if m:  # tag only (ours: :latest); a ${VAR} with no default is skipped
                    add(found, m.group(1), m.group(2), rel)
    for m in re.finditer(r"apk add[^\n]*", read(root, "Dockerfile")):
        for pkg, version in re.findall(r"([\w.+-]+)=([\w.+-]+)", m.group(0)):
            add(found, pkg, version, "Dockerfile apk add")

    pom = read(root, "forge-worker/pom.xml")
    for m in re.finditer(r"<artifactId>([\w.-]+)</artifactId>\s*<version>([^<$]+)</version>", pom):
        if m.group(1) != "forge-worker":
            add(found, m.group(1), m.group(2), "forge-worker/pom.xml")
    for m in re.finditer(r"<maven\.compiler\.release>(\d+)<", pom):
        add(found, "maven.compiler.release", m.group(1), "forge-worker/pom.xml")

    for line in read(root, "forge-pin.properties").splitlines():
        m = re.match(r"(forge\.(?:release|commit|maven\.version))=(\S+)", line)
        if m:
            add(found, m.group(1), short(m.group(2)), "forge-pin.properties")

    patches = len(list((root / "forge_patches").glob("*.patch")))
    if patches:
        add(found, "forge_patches", str(patches), "forge_patches/")
    computers = len(list((root / "computer-player/patches").glob("*.patch")))
    if computers:
        add(found, "computer-player/patches", str(computers), "computer-player/patches/")

    for workflow in sorted((root / ".github/workflows").glob("*.yml")):
        rel = ".github/workflows/" + workflow.name
        text = workflow.read_text(encoding="utf-8")
        for m in re.finditer(r"uses:\s*([\w.-]+/[\w./-]+)@([\w.-]+)", text):
            add(found, m.group(1), short(m.group(2)), rel)
        for m in re.finditer(r"runs-on:\s*([\w.-]+)", text):
            add(found, "runs-on", m.group(1), rel)
        for m in re.finditer(r"node-version:\s*\"?([\w.]+)\"?", text):
            add(found, "node-version", m.group(1), rel)
        for m in re.finditer(r"java-version:\s*(\|\s*\n((?:\s+\"?\w[\w.]*\"?\s*\n)+)|\"?([\w.]+)\"?)", text):
            for value in (m.group(2).split() if m.group(2) else [m.group(3)]):
                add(found, "java-version", value.strip('"'), rel)
    return found


def cells(line):
    return [c.strip() for c in line.strip().strip("|").split("|")]


def index_rows(text):
    """[(where-cell settings, version-cell values, row text)] from every table
    that has both columns. Fenced blocks are skipped."""
    rows, header, fenced = [], None, False
    for line in text.splitlines():
        if line.lstrip().startswith("```"):
            fenced = not fenced
            continue
        if fenced or not line.lstrip().startswith("|"):
            header = None if not line.lstrip().startswith("|") else header
            continue
        parts = cells(line)
        if header is None:
            lowered = [p.lower() for p in parts]
            header = (lowered.index(WHERE), lowered.index(VERSION)) if WHERE in lowered and VERSION in lowered \
                else (-1, -1)
            continue
        if set(line.replace("|", "").strip()) <= set("-: "):
            continue
        where, version = header
        if where < 0 or max(where, version) >= len(parts):
            continue
        rows.append((set(BACKTICK.findall(parts[where])), set(BACKTICK.findall(parts[version])), line.strip()))
    return rows


def compare(found, text):
    rows = index_rows(text)
    problems = []
    for setting in sorted(found):
        for value, origin in sorted(found[setting].items()):
            if not any(setting in where and value in versions for where, versions, _ in rows):
                named = [versions for where, versions, _ in rows if setting in where]
                hint = (f"the index has `{setting}` at {', '.join(sorted(set().union(*named))) or 'no version'}"
                        if named else f"no row names `{setting}` in its \"Where it's set\" cell")
                problems.append(f"{origin}: `{setting}` is {value}; {hint}")
    for where, versions, row in rows:
        known = [s for s in where if s in found]
        if not known:
            continue
        allowed = set().union(*(found[s].keys() for s in known))
        for value in sorted(versions - allowed):
            problems.append(f"{INDEX}: the row naming {', '.join('`%s`' % s for s in sorted(known))} says "
                            f"`{value}`, which the code does not set ({', '.join(sorted(allowed))})")
    return problems


# The files versions are read from. One that gives none is one this check no
# longer reads (moved, emptied, or written another way), and its rows in the
# index would go unchecked without a word.
SOURCES = ("gradle.properties", "build.gradle.kts", "server/build.gradle.kts", "gradle-wrapper.properties",
           "frontend/package.json", ".nvmrc", "Dockerfile", "docker-compose", "forge-worker/pom.xml",
           "forge-pin.properties", ".github/workflows/")


def silent_sources(found):
    origins = {origin for values in found.values() for origin in values.values()}
    return [f"{s}: no version read from it (missing, empty, or no longer written the way this check reads)"
            for s in SOURCES if not any(o.startswith(s) for o in origins)]


def check(root):
    text = read(root, INDEX)
    if not text:
        return [f"{INDEX} is missing"]
    found = code_versions(root)
    return silent_sources(found) + compare(found, text)


def self_test():
    import tempfile
    files = {
        "gradle.properties": "ktorVersion=3.2.4\norg.gradle.caching=true\n",
        "build.gradle.kts": 'plugins {\n    kotlin("jvm") version "2.0.21" apply false\n'
                            '    id("io.gitlab.arturbosch.detekt") version "1.23.8" apply false\n}\n',
        "frontend/package.json": json.dumps({"dependencies": {"react": "19.3.1"},
                                             "devDependencies": {"vite": "8.4.1"}}),
        "Dockerfile": "FROM node:24.23.0-alpine@sha256:" + "a" * 64 + " AS frontend\n"
                      "RUN apk add --no-cache libwebp-tools=1.6.0-r0\n",
        "docker-compose.yml": "services:\n  s:\n    image: ghcr.io/x/app:latest\n",
        ".github/workflows/ci.yml": "jobs:\n  a:\n    runs-on: ubuntu-26.04\n    steps:\n"
                                   "      - uses: actions/checkout@v7.0.1\n"
                                   "      - uses: actions/setup-java@v6.3.0\n        with:\n"
                                   "          java-version: |\n            25\n            17\n",
        "server/build.gradle.kts": "kotlin { jvmToolchain(25) }\n",
        "gradle/wrapper/gradle-wrapper.properties": "distributionUrl=https\\://x/gradle-9.1.0-bin.zip\n",
        ".nvmrc": "24.23.0\n",
        "forge-worker/pom.xml": "<artifactId>gson</artifactId>\n<version>2.14.0</version>\n",
        "forge-pin.properties": "forge.release=2.0.16\n",
    }
    index = """| Software | Version we use | Where it's set |
| --- | --- | --- |
| Ktor | `3.2.4` | `gradle.properties` `ktorVersion` |
| Kotlin | `2.0.21` | `org.jetbrains.kotlin.jvm` |
| detekt | `1.23.8` | `io.gitlab.arturbosch.detekt` |
| React | `19.3.1` | `frontend/package.json` `react` |
| Vite | `8.4.1` | `vite` |
| Node image | `24.23.0-alpine` @ `aaaaaaaaaaaa` | `node` image |
| cwebp | `1.6.0-r0` | `libwebp-tools` |
| App | `latest` | `ghcr.io/x/app` |
| Runner | `ubuntu-26.04` | `runs-on` |
| checkout | `v7.0.1` | `actions/checkout` |
| setup-java | `v6.3.0` | `actions/setup-java` |
| Java | `25`, `17` | `java-version` |
| Toolchain | `25` | `jvmToolchain` |
| Gradle | `9.1.0` | `distributionUrl` |
| Node | `24.23.0` | `.nvmrc` |
| Gson | `2.14.0` | `gson` |
| Forge | `2.0.16` | `forge.release` |
"""
    cases = [
        ("agrees", {}, index, 0),
        ("a library moved in the code only", {"gradle.properties": "ktorVersion=3.2.5\n"}, index, 2),
        ("an npm package moved", {"frontend/package.json": json.dumps(
            {"dependencies": {"react": "19.3.2"}, "devDependencies": {"vite": "8.4.1"}})}, index, 2),
        ("a digest moved", {"Dockerfile": "FROM node:24.23.0-alpine@sha256:" + "b" * 64 + " AS f\n"
                            "RUN apk add --no-cache libwebp-tools=1.6.0-r0\n"}, index, 2),
        ("an action moved", {".github/workflows/ci.yml": files[".github/workflows/ci.yml"].replace(
            "v7.0.1", "v7.0.2")}, index, 2),
        ("a Java version dropped", {".github/workflows/ci.yml": files[".github/workflows/ci.yml"].replace(
            "            17\n", "")}, index, 1),
        ("a row missing from the index", {}, index.replace("| Vite | `8.4.1` | `vite` |\n", ""), 1),
        ("a stale second version left in the index", {}, index.replace("`19.3.1`", "`19.3.1`, `19.2.0`"), 1),
        ("the pom emptied: nothing read from it", {"forge-worker/pom.xml": ""}, index, 1),
        ("build.gradle.kts emptied", {"build.gradle.kts": ""}, index, 1),
        ("package.json emptied", {"frontend/package.json": ""}, index, 1),
        ("a version only in a fenced block does not count", {},
         index.replace("| Vite | `8.4.1` | `vite` |\n", "") + "```\n| Vite | `8.4.1` | `vite` |\n```\n", 1),
    ]
    failed = 0
    for name, override, text, expected in cases:
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            for rel, body in {**files, **override, INDEX: text}.items():
                (root / rel).parent.mkdir(parents=True, exist_ok=True)
                (root / rel).write_text(body, encoding="utf-8")
            got = check(root)
        ok = len(got) == expected
        failed += not ok
        print(f"{'ok  ' if ok else 'FAIL'} {name}: {len(got)} problem(s), expected {expected}")
        for p in got if not ok else []:
            print("     " + p)
    print("self-test " + ("passed" if not failed else f"FAILED ({failed})"))
    return 1 if failed else 0


def main():
    if "--self-test" in sys.argv:
        return self_test()
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    root = pathlib.Path(args[0]) if args else pathlib.Path(__file__).resolve().parent.parent.parent
    problems = check(root)
    total = sum(len(v) for v in code_versions(root).values())
    if problems:
        print(f"{INDEX} disagrees with the code ({len(problems)}):")
        for p in problems:
            print("  " + p)
        print("Update the index in the same commit as the version (AGENTS ENV-005).")
        return 1
    print(f"OK: {INDEX} states all {total} versions the code sets.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
