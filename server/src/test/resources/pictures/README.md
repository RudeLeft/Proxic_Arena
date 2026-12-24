# Test pictures for spec 0270 (the picture copy)

Drawn test cards, not card artwork (AGENTS GIT-001: no card artwork in git),
for `cards/PictureMakerTest`. Each is drawn the way Scryfall's PNGs are made:
745 x 1040 (the token 744 x 1040), RGBA, with see-through rounded corners
(a 32-pixel curve, as measured on real Scryfall pictures), and one of the
cases the paper names:

| File | Stands for |
|---|---|
| `dfc-front.png` | a two-faced card's front face (black border) |
| `split.png` | a split card (two halves) |
| `borderless.png` | a borderless card (art to the edge, into the corners' curve) |
| `token.png` | a token, 744 wide |
| `white.png` | a white-bordered card |

Each `<name>-crop.jpg` stands for its art crop (626 x 457, a JPEG as Scryfall
serves). `windows/<name>.webp` and `windows/<name>-crop.webp` are what the
Windows Deck Builder makes from the same files: its own
`mtgdb/arena/pictures.py`, `light_webp` (WebP 90, the corners filled in one
colour) and `crop_webp` (WebP 80), run with Pillow 12.3 on 2026-12-23.

The same test was run once by hand on five real Scryfall pictures (Delver of
Secrets, Fire // Ice, a borderless Lightning Bolt, a Goblin token and a
white-bordered Lightning Bolt) and passed; those are not kept (spec 0270, As
built).
