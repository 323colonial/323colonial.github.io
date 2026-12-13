"""Generate the red-oak strip floor texture: python3 oakfloor.py OUT.jpg   (needs numpy, pillow)

2 1/4 in. strips in random lengths, each board with its own tone and grain, drawn so the
image tiles. One tile covers 12 ft square, so nothing visibly repeats within a room.
"""
import sys
import numpy as np
from PIL import Image

N, FEET, STRIP_IN = 2048, 12.0, 2.25


def noise1d(rng, n, scale):
    k = max(2, int(n / scale))
    v = rng.normal(0, 1, k + 1).astype(np.float32)
    x = np.linspace(0, k, n, endpoint=False, dtype=np.float32)
    i = x.astype(np.int32)
    f = x - i
    f = f * f * (3.0 - 2.0 * f)
    return v[i] * (1.0 - f) + v[(i + 1) % (k + 1)] * f


def generate(out_path):
    rng = np.random.default_rng(323)
    px_per_ft = N / FEET
    rows = int(round(FEET * 12 / STRIP_IN))            # 64 strips
    sh = N / rows
    img = np.zeros((N, N, 3), np.float32)
    base = np.array([0.80, 0.585, 0.36], np.float32)   # honey red oak, as the listing photographs show it

    for r in range(rows):
        y0, y1 = int(round(r * sh)), int(round((r + 1) * sh))
        h = y1 - y0
        y_idx = np.arange(h, dtype=np.float32)[:, None]
        x = int(rng.uniform(0, 3 * px_per_ft))
        start = x
        while x < start + N:
            L = int(rng.uniform(1.0, 5.5) * px_per_ft)
            L = min(L, start + N - x)
            tone = np.float32(1.0 + rng.normal(0, 0.04))
            tint = base * tone * np.array(
                [1.0 + rng.normal(0, 0.012), 1.0 + rng.normal(0, 0.01), 1.0 + rng.normal(0, 0.025)],
                dtype=np.float32,
            )
            # grain: fine lines running the length of the board, gently wandering
            lines = np.zeros((h, L), np.float32)
            for _ in range(int(rng.integers(3, 8))):
                c = np.float32(rng.uniform(0, h)) + noise1d(rng, L, 220) * np.float32(rng.uniform(0.5, 2.5))
                w = np.float32(rng.uniform(0.5, 1.6))
                lines += np.exp(-((y_idx - c[None, :]) ** 2) / (np.float32(2.0) * w * w)) * np.float32(rng.uniform(0.03, 0.10))
            pores = rng.normal(0, 0.018, (h, L)).astype(np.float32)
            pores = (pores + np.roll(pores, 1, 1) + np.roll(pores, 2, 1) + np.roll(pores, 3, 1)) * np.float32(0.5)
            shade = np.float32(1.0) - lines + pores + (noise1d(rng, L, 400) * np.float32(0.03))[None, :]
            board = tint[None, None, :] * shade[..., None]
            board[:, :1] *= np.float32(0.72)           # butt joint
            board[:1, :] *= np.float32(0.80)           # edge joint
            cols = (np.arange(x, x + L)) % N
            img[y0:y1, cols] = board
            x += L
    Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(out_path, quality=90)


def main(argv=None):
    args = sys.argv[1:] if argv is None else argv
    if len(args) != 1:
        raise SystemExit("Usage: python3 oakfloor.py OUT.jpg")
    generate(args[0])


if __name__ == "__main__":
    main()
