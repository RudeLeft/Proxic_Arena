"""Spec 0132, F-0132-B -- every card name is drawn wholly in the trimmed card-title font.

    python scripts/check-card-title-font.py <cardsfolder> <trimmed.woff2> [<full.woff2>]
    python scripts/check-card-title-font.py --self-test

The card-title font (frontend/src/assets/fonts/card-title.woff2, spec 0032)
is cut to Basic Latin, Latin-1, Latin Extended-A, general punctuation, the
euro and the trade mark (the command is in frontend/src/assets/fonts/README).
The cut is kept only if no card name needs a letter it dropped. This reads
every `Name:` line of every card script in Forge's card folder (both faces of
a split or two-faced card) and lists each name with a character the trimmed
font does not map.

Given the full font as well, a name the FULL font cannot draw either is listed
apart: the trim did not drop that letter (the browser's fallback draws it
before and after alike), so it does not count against the trim.

Needs fontTools (a dev-PC tool, not a project dependency; run it without
`-I`, which hides the user site-packages fontTools is installed in). Exit 0 when no
name needs a dropped letter, 1 naming each one, 2 on a usage error.
"""

from __future__ import annotations

import sys
from pathlib import Path


def card_names(folder: Path) -> list[str]:
    """Every `Name:` value in every card script under [folder], once each."""
    names: set[str] = set()
    for script in folder.rglob("*.txt"):
        for line in script.read_text(encoding="utf-8", errors="replace").splitlines():
            if line.startswith("Name:"):
                name = line[len("Name:") :].strip()
                if name:
                    names.add(name)
    return sorted(names)


def mapped(font_path: Path) -> set[int]:
    """Every code point [font_path]'s character map draws."""
    from fontTools.ttLib import TTFont  # a dev-PC tool, imported only when run

    font = TTFont(str(font_path))
    return set(font.getBestCmap().keys())


def missing(name: str, have: set[int]) -> list[str]:
    """The characters of [name] that [have] does not map (spaces count: U+0020 is kept)."""
    return sorted({ch for ch in name if ord(ch) not in have})


def check(names: list[str], trimmed: set[int], full: set[int] | None) -> tuple[list, list]:
    """(names needing a letter the trim dropped, names the full font cannot draw either)."""
    dropped, never = [], []
    for name in names:
        gone = missing(name, trimmed)
        if not gone:
            continue
        if full is not None and all(ord(ch) not in full for ch in gone):
            never.append((name, gone))
        else:
            dropped.append((name, [ch for ch in gone if full is None or ord(ch) in full]))
    return dropped, never


def self_test() -> int:
    trimmed = {ord(c) for c in "abc ABC,-'"}
    full = trimmed | {ord("é")}
    dropped, never = check(["Abc", "Cab é", "ab ☃"], trimmed, full)
    assert dropped == [("Cab é", ["é"])], dropped
    assert never == [("ab ☃", ["☃"])], never
    dropped, never = check(["Abc"], trimmed, full)
    assert dropped == [] and never == []
    print("self-test: ok")
    return 0


def main(argv: list[str]) -> int:
    # Card names are not all in the console's code page.
    sys.stdout.reconfigure(encoding="utf-8", errors="backslashreplace")
    if argv[1:] == ["--self-test"]:
        return self_test()
    if len(argv) not in (3, 4):
        print(__doc__)
        return 2
    folder, trimmed_path = Path(argv[1]), Path(argv[2])
    full_path = Path(argv[3]) if len(argv) == 4 else None
    names = card_names(folder)
    if not names:
        print(f"no card names found under {folder}")
        return 2
    trimmed = mapped(trimmed_path)
    full = mapped(full_path) if full_path else None
    dropped, never = check(names, trimmed, full)
    print(f"{len(names)} card names read from {folder}")
    print(f"trimmed font maps {len(trimmed)} code points" + (f", full font {len(full)}" if full else ""))
    for name, chars in never:
        shown = ", ".join(f"U+{ord(c):04X}" for c in chars)
        print(f"  not in the full font either (unchanged by the trim): {name!r} ({shown})")
    for name, chars in dropped:
        shown = ", ".join(f"U+{ord(c):04X}" for c in chars)
        print(f"  NEEDS A DROPPED LETTER: {name!r} ({shown})")
    if dropped:
        print(f"FAIL: {len(dropped)} name(s) need a letter the trim dropped; keep the full file")
        return 1
    print("OK: every card name is drawn wholly in the trimmed font (or not at all by either)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
