# The CI gate deck

A minimal, legal deck package used when no real deck package is at hand.
On a CI runner that is always: a real package carries Wizards of the Coast
artwork, so it is gitignored.

```text
CI Gate Deck.txt      65 cards, five basic lands, 13 each
                      no real_cards/ directory here: the package
                      builder adds a plain coloured picture per card
```

## Why basics only

Open Format allows unlimited copies of a basic land, so 13 of each of
five basics is a **legal** 65-card deck without needing four-of
limits to be worked around. Every one of these names resolves in any
Forge card pool, so the fixture cannot fail for a reason that has
nothing to do with the code under test.

No card images in this folder, because shipping them in this
repository is the thing the gitignore exists to prevent.
`scripts/decks/make-ci-deck.mjs` adds one generated, plain coloured picture
per card name (`real_cards/<Name> [CI].webp`, a lossless WebP the script
writes itself) to the built package (and
a small art crop, `art_crops/<Name> [CI].webp`, only with `--crops`,
which CI uses for the crop and WebP decks), so
an imported deck shows different cards rather than blanks; they are
not real card images.

## What it is for

The browser tests import a real package when one is present, because it is
richer. On CI there is no such
file, and without this fixture every import test would skip itself
and the gate would pass having tested nothing. That is the failure
this directory exists to prevent.

The zip is built at test time by `scripts/decks/make-ci-deck.mjs`; nothing
here is a `.zip`, because `*.zip` is gitignored and should stay that
way.
