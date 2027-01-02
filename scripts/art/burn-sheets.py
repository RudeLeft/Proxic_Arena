"""The 2 burn sheets: 36 frames (6 x 6) of a card burning away, from its middle and from its edges.

A frame is see-through where the card is gone. The game wears a sheet as the card's mask and draws the
fire along its edge (frontend/src/battlefield/motion/spellFire.ts).

    python -X utf8 scripts/art/burn-sheets.py      writes frontend/src/assets/burn/{middle,edges}.webp
"""

import math
import random
from pathlib import Path

from PIL import Image

W, H, SIDE = 120, 168, 6
FRAMES = SIDE * SIDE
OUT = Path(__file__).resolve().parents[2] / "frontend/src/assets/burn"


def noise(seed: int):
    """Smooth noise over the card, 0 to about 1: 3 layers, each finer and weaker."""
    rnd = random.Random(seed)
    grids = [(n, [[rnd.random() for _ in range(n + 2)] for _ in range(n * 2 + 2)]) for n in (8, 18, 38)]

    def at(u: float, v: float) -> float:
        total, weight = 0.0, 0.55
        for n, g in grids:
            x, y = u * n, v * n * 1.4
            i, j = int(x), int(y)
            a, b = x - i, y - j
            a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
            top = g[j][i] + (g[j][i + 1] - g[j][i]) * a
            low = g[j + 1][i] + (g[j + 1][i + 1] - g[j + 1][i]) * a
            total += weight * (top + (low - top) * b)
            weight *= 0.55
        return total

    return at


def sheet(name: str, seed: int, from_middle: bool) -> None:
    rough = noise(seed)
    when = []
    for y in range(H):
        for x in range(W):
            u, v = (x + 0.5) / W, (y + 0.5) / H
            if from_middle:
                far = math.hypot(u - 0.5, (v - 0.5) * 1.05) / 0.72
                when.append(far * 0.62 + rough(u, v) * 0.62)
            else:
                far = min(u, 1 - u) + min(v, 1 - v) * 0.8
                when.append(far * 0.75 + rough(u, v) * 0.7)
    low, high = min(when), max(when)
    when = [(w - low) / (high - low) for w in when]
    picture = Image.new("L", (W * SIDE, H * SIDE))
    for f in range(FRAMES):
        gone = f / (FRAMES - 1)
        alive = [255 if f == 0 else 0 if f == FRAMES - 1 else max(0, min(255, round((w - gone) * 24 * 255))) for w in when]
        frame = Image.new("L", (W, H))
        frame.putdata(alive)
        picture.paste(frame, (f % SIDE * W, f // SIDE * H))
    whole = Image.new("LA", picture.size, 255)
    whole.putalpha(picture)
    OUT.mkdir(parents=True, exist_ok=True)
    whole.convert("RGBA").save(OUT / f"{name}.webp", quality=60, alpha_quality=80, method=6)
    print(name, (OUT / f"{name}.webp").stat().st_size, "bytes")


sheet("middle", 7, True)
sheet("edges", 11, False)
