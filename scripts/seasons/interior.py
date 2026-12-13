#!/usr/bin/env python3
"""Staged interior build with prompt2. usage: interior.py POS FACES LAMPS ASPECT six|four [porch]; env VIEW (extra view sentence)"""
from concurrent.futures import ThreadPoolExecutor
import os
from pathlib import Path
import subprocess
import sys
import tempfile

_HERE = str(Path(__file__).resolve().parent)
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)
from _common import clamp_gamma, image_size, write_json_atomic
import pilot, prompt2


def run(*a):
    return subprocess.run(a, check=True, capture_output=True, text=True).stdout


def med(f):
    t = run('magick', f, '-colorspace', 'Gray', '-resize', '96x96!', '-depth', '8', 'txt:-').splitlines()[1:]
    v = sorted(int(l.split('gray(')[1].split(')')[0].split('%')[0].split(',')[0]) for l in t if 'gray(' in l)
    return v[len(v) // 2] / 255


def low(f):
    return [float(x) for x in run('magick', f, '-gravity', 'South', '-crop', '100%x40%+0+0', '+repage', '-resize', '1x1!', '-format', '%[fx:r] %[fx:g] %[fx:b]', 'info:').split()]


def main():
    if len(sys.argv) < 6:
        raise SystemExit('Usage: interior.py POS FACES LAMPS ASPECT six|four [porch]')
    pos, faces, lamps, aspect, n = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3], sys.argv[4], sys.argv[5]
    porch = len(sys.argv) > 6
    p = f'{pos:02d}'
    O = f'{pilot.ROOT}/assets/listing/{p}.webp'
    view_extra = os.environ.get('VIEW', '')
    os.makedirs('stage', exist_ok=True)
    os.makedirs('fin', exist_ok=True)
    W, H = image_size(O)

    def one(k, base):
        P = prompt2.build_interior(k, faces, lamps=lamps, porch=porch, view_extra=view_extra)
        out = f'stage/{p}-{k:02d}'
        parts = [{'text': P}, pilot.img_part(base, pilot.CANVAS[aspect])]
        j, u, _ = pilot.run_edit_and_align(parts, aspect, base, out, W, H)
        write_json_atomic(out + '.json', {'prompt': P, 'base': base, 'usage': u, 'align': j}, indent=1)
        print(pos, k, 'shift', j.get('max_shift_px'), 'matched', j.get('inliers'), '/', j.get('patches'), flush=True)
        return out + '.png'

    only = [int(x) for x in os.environ.get('ONLY', '').split()]
    with ThreadPoolExecutor(3) as ex:
        list(ex.map(lambda k: one(k, O), [k for k in (6, 3, 9) if not only or k in only]))
    keys = [3, 6, 9]
    if n == 'six':
        with ThreadPoolExecutor(2) as ex:
            list(ex.map(lambda k: one(k, f'stage/{p}-06.png'), [k for k in (5, 8) if not only or k in only]))
        keys = [3, 5, 6, 8, 9]
    t = low(f'stage/{p}-03.png')
    Y = lambda v: 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]
    m0 = med(O)
    log = {}
    for k in keys:
        f = f'stage/{p}-{k:02d}.png'
        ops = []
        if k in (5, 6, 8):
            c = low(f)
            g = [max(0.88, min(1.12, (t[i] / Y(t)) / (c[i] / Y(c)))) for i in range(3)]
            ops += ['-color-matrix', f'{g[0]} 0 0 0 {g[1]} 0 0 0 {g[2]}']
        m = med(f)
        gam = clamp_gamma(m, 0.93 * m0, 0.85, 1.3) if m < 0.9 * m0 else 1.0
        ops += ['-gamma', f'{gam:.3f}']
        out = f'stage/{p}-{k:02d}-post.png'
        subprocess.run(['magick', f, *ops, out], check=True)
        c = low(out)
        log[k] = dict(gamma=round(gam, 2), median=round(med(out), 2), RB=round(c[0] / c[2], 2))
        subprocess.run(['magick', O, out, '-evaluate-sequence', 'Mean', '-resize', '380x', f'stage/{p}-{k:02d}-overlay.png'], check=True)
    write_json_atomic(f'stage/{p}-post.json', log, indent=1)
    print(pos, 'original median', round(m0, 2), log, flush=True)
    with tempfile.TemporaryDirectory(prefix='colonial-interior-') as tmp:
        ia, ib = f'{tmp}/ia{p}.png', f'{tmp}/ib{p}.png'
        subprocess.run(['magick', f'review/img/{p}/00.webp'] + [f'stage/{p}-{k:02d}-post.png' for k in keys] + ['-resize', '380x', '+append', ia], check=True)
        subprocess.run(['magick', '-size', '380x10', 'xc:white'] + [f'stage/{p}-{k:02d}-overlay.png' for k in keys] + ['+append', ib], check=True)
        subprocess.run(['magick', ia, ib, '-append', f'fin/int{p}.jpg'], check=True)


if __name__ == '__main__':
    main()
