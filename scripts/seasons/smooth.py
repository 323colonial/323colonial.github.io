#!/usr/bin/env python3
"""Smoothness of an in-between frame H between neighbors A and B.
detour = (d(A,H) + d(H,B)) / d(A,B): 1.0 means H lies on the straight path from A to B, so it adds no extra change on screen.
off = d(H, blend(A,B)) / d(A,B): how far H is from the plain 50% dissolve."""
from pathlib import Path
import subprocess
import sys
import tempfile

_HERE = str(Path(__file__).resolve().parent)
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)
from _common import parse_rmse


def prep(p, out):
    subprocess.run(['magick', p, '-resize', '640x424!', '-blur', '0x1.5', out], check=True)


def d(a, b):
    r = subprocess.run(['magick', 'compare', '-metric', 'RMSE', a, b, 'null:'], capture_output=True, text=True)
    if r.returncode not in (0, 1):
        raise RuntimeError(f'magick compare failed ({r.returncode}): {r.stderr.strip()}')
    return parse_rmse(r.stderr)


def score(A, H, B, tmp=None):
    if tmp is None:
        with tempfile.TemporaryDirectory(prefix='colonial-smooth-') as tmpdir:
            return score(A, H, B, tmp=tmpdir)
    a, h, b, m = (f'{tmp}/sm_{x}.png' for x in 'ahbm')
    prep(A, a)
    prep(H, h)
    prep(B, b)
    subprocess.run(['magick', a, b, '-evaluate-sequence', 'Mean', m], check=True)
    ab = d(a, b)
    return round((d(a, h) + d(h, b)) / ab, 2), round(d(h, m) / ab, 2), round(ab, 3)


if __name__ == '__main__':
    for p in sys.argv[1:]:
        row = []
        for k in (4, 5, 6, 7, 8, 9):
            det, off, ab = score(f'review/img/{p}/{k:02d}.webp', f'review/img/{p}/{k:02d}h.webp', f'review/img/{p}/{k + 1:02d}.webp')
            row.append(f'{k}.5: {det} ({off})')
        print(p, ' | '.join(row))
