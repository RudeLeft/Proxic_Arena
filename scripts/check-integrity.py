"""Project integrity, as a run. P6-BM.

PHASE_06 P6-BM: verify Proxic_Deck_Builder unchanged (Proxic_Arena_OLD
was deleted by the owner on 2026-12-02 and is no longer checked), the canonical Test Deck TXT and CSV unchanged, and the
pinned Forge tree free of unapproved Proxic edits. Required evidence:
an integrity check.

    python -I scripts/check-integrity.py                  check against the baseline
    python -I scripts/check-integrity.py --record         write the baseline's HEADs
    python -I scripts/check-integrity.py --forge <path>   check that Forge tree

READ-ONLY everywhere (AGENTS ISO-001, ISO-002, VEND-001): every probe is
`git rev-parse`, `git status`, `git diff`, `git show` or a file hash. Nothing is
written outside docs/testing/evidence/p6-bm-integrity.json, and that
only with --record.

  siblings     ../Proxic_Deck_Builder (beside the MAIN checkout, so a
               worktree under .worktrees/ finds it too): HEAD is the
               recorded one and the working tree is clean
  Test Deck    the canonical TXT and CSV: their COMMITTED bytes
               (`git show HEAD:<path>`) match the recorded SHA-256, and
               the working copy is as committed. Spec 0169 (B7): the
               working copy's bytes differ by line endings between
               checkouts (CRLF on a Windows checkout, LF in a worktree),
               so the committed bytes are what is hashed
  Forge        the pinned source tree's HEAD is the pin in
               forge-pin.properties (forge.commit, what the build uses;
               it read PHASE_00_ACCEPTED_DECISIONS.md until 2026-11-04)
               and it has no change of any kind against it. The tree is
               --forge <path>, else PROXIC_FORGE_SRC, else the first of
               spikes/forge-phase0a/forge-upstream and
               local/forge-2.0.16-src (in this checkout, then in the
               main one) whose HEAD is the pin; with none at the pin,
               the first that exists is reported (spec 0169, B7: the
               spike's clone exists only in the main checkout, and
               local/forge-2.0.16-src is the owner's pinned copy)
  Patches      the approved patches in forge_patches/, by name (a
               listing, not a check: the patch rules are the README's)

Local only: CI has no sibling checkouts. Exit 0 when everything held,
1 when something did not.
"""
import hashlib
import json
import os
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASELINE = ROOT / "docs/testing/evidence/p6-bm-integrity.json"
CORPUS = ["Test Deck/Testing Deck/Proxic_Arena_Mechanics_Lab_SOURCE.txt",
          "Test Deck/Testing Deck/Proxic_Arena_Mechanics_Lab_Coverage.csv"]
FORGE_TREES = ["spikes/forge-phase0a/forge-upstream", "local/forge-2.0.16-src"]
PATCHES = ROOT / "forge_patches"


def git(where, *args):
    return subprocess.run(["git", "-C", str(where), *args], capture_output=True, text=True,
                          encoding="utf-8").stdout.strip()


def git_bytes(where, *args):
    return subprocess.run(["git", "-C", str(where), *args], capture_output=True).stdout


def main_checkout():
    """The main checkout: this one, or the one a worktree under .worktrees/ belongs to."""
    common = git(ROOT, "rev-parse", "--path-format=absolute", "--git-common-dir")
    return pathlib.Path(common).parent if common else ROOT


MAIN = main_checkout()
SIBLINGS = {"Proxic_Deck_Builder": MAIN.parent / "Proxic_Deck_Builder"}


def committed_sha256(rel):
    """The SHA-256 of [rel]'s bytes as committed at HEAD (not the working copy's)."""
    return hashlib.sha256(git_bytes(ROOT, "show", f"HEAD:{rel}")).hexdigest()


def pin():
    text = (ROOT / "forge-pin.properties").read_text(encoding="utf-8")
    return re.search(r"^forge\.commit=([0-9a-f]{40})\s*$", text, re.MULTILINE).group(1)


def forge_tree(pinned):
    """The Forge tree to check: the one asked for, else the first candidate at the pin."""
    if "--forge" in sys.argv:
        return pathlib.Path(sys.argv[sys.argv.index("--forge") + 1]).resolve()
    given = os.environ.get("PROXIC_FORGE_SRC")
    if given:
        return pathlib.Path(given).resolve()
    candidates = []
    for base in (ROOT, MAIN):
        for rel in FORGE_TREES:
            path = base / rel
            if (path / ".git").exists() and path not in candidates:
                candidates.append(path)
    for path in candidates:
        if git(path, "rev-parse", "HEAD") == pinned:
            return path
    return candidates[0] if candidates else ROOT / FORGE_TREES[0]


def patch_names():
    return sorted(p.name.split("-", 1)[0] for p in PATCHES.glob("*.patch")) if PATCHES.is_dir() else []


if "--record" in sys.argv:
    BASELINE.write_text(json.dumps({
        "siblings": {name: git(path, "rev-parse", "HEAD") for name, path in SIBLINGS.items()},
        "corpus": {rel: committed_sha256(rel) for rel in CORPUS},
    }, indent=2) + "\n", encoding="utf-8")
    print(f"recorded {BASELINE.relative_to(ROOT)}")
    sys.exit(0)

baseline = json.loads(BASELINE.read_text(encoding="utf-8"))
results = []


def report(ok, what, detail):
    results.append(ok)
    print(f"{'OK   ' if ok else 'WRONG'} {what}: {detail}")


for name, path in SIBLINGS.items():
    head = git(path, "rev-parse", "HEAD")
    dirty = [line for line in git(path, "status", "--porcelain").splitlines() if line]
    expected = baseline["siblings"][name]
    report(head == expected, f"{name} HEAD", f"{head[:12]} (recorded {expected[:12]})")
    report(not dirty, f"{name} working tree", "clean" if not dirty else "; ".join(dirty[:5]))

for rel in CORPUS:
    committed = not git(ROOT, "status", "--porcelain", "--", rel)
    digest = committed_sha256(rel)
    report(committed and digest == baseline["corpus"][rel], f"Test Deck {pathlib.Path(rel).suffix[1:].upper()}",
           f"sha256 {digest[:16]} of the committed bytes, "
           f"{'as committed' if committed else 'CHANGED since its commit'}")

pinned = pin()
FORGE = forge_tree(pinned)
head = git(FORGE, "rev-parse", "HEAD")
report(head == pinned, "Forge HEAD", f"{head[:12]} (pinned {pinned[:12]}) in {FORGE}")
changed = [line for line in git(FORGE, "status", "--porcelain").splitlines() if line]
diff = git(FORGE, "diff", "--stat", pinned) if head else "no tree"
report(not changed and not diff, "Forge tree", "no change against the pin" if not changed and not diff
       else "; ".join(changed[:5]) or diff[:200])
names = patch_names()
report(True, "Patches", f"{', '.join(names)} recorded in forge_patches/" if names else "none")

sys.exit(0 if all(results) else 1)
