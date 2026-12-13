"""Pure stdlib helpers shared across scripts/seasons/ without pilot, zoneinfo, or Blender imports."""
import math
from pathlib import Path
import re
import subprocess
import sys

_SCRIPTS_DIR = str(Path(__file__).resolve().parents[1])
if _SCRIPTS_DIR not in sys.path:
    sys.path.insert(0, _SCRIPTS_DIR)

from _script_io import digest, digest_bytes, webp_size, write_json_atomic, write_text_atomic  # noqa: F401


def frame_label(key):
    if not math.isfinite(key) or key < 0 or key >= 12 or key * 2 != int(key * 2):
        raise ValueError(f'Invalid frame key: {key}')
    return f'{int(key):02d}' + ('h' if key % 1 else '')


def interpolate(value, anchors):
    if value <= anchors[0][0]:
        return anchors[0][1]
    for (a, x), (b, y) in zip(anchors, anchors[1:]):
        if value <= b:
            return x + (y - x) * (value - a) / (b - a)
    return anchors[-1][1]


def parse_rmse(stderr):
    match = re.search(r'\(([0-9.eE+-]+)\)', stderr)
    if not match:
        raise ValueError(f'Unable to parse RMSE from ImageMagick output: {stderr!r}')
    return float(match.group(1))


def image_size(path):
    p = Path(path)
    if p.suffix.lower() == '.webp':
        try:
            return webp_size(p)
        except ValueError:
            pass
    out = subprocess.run(
        ['magick', 'identify', '-format', '%w %h', str(p)],
        check=True, capture_output=True, text=True,
    ).stdout.split()
    if len(out) != 2:
        raise ValueError(f'Unexpected identify output for {p}: {out!r}')
    return int(out[0]), int(out[1])


def clamp_gamma(got, target, lo, hi):
    """Compute ImageMagick -gamma value g such that got**(1/g) ~= target, clamped safely."""
    eps = 1e-4
    g_val = min(1.0 - eps, max(eps, got))
    t_val = min(1.0 - eps, max(eps, target))
    return max(lo, min(hi, math.log(g_val) / math.log(t_val)))
