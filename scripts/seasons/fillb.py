#!/usr/bin/env python3
"""Fill a batch photo from its approved set of four to 12 steps, using its batch.CFG. usage: fillb.py POS"""
from concurrent.futures import ThreadPoolExecutor
import os
from pathlib import Path
import subprocess
import sys
import tempfile

_HERE = str(Path(__file__).resolve().parent)
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)
from _common import image_size, write_json_atomic
import batch, pilot, prompt2


def main():
    if len(sys.argv) < 2:
        raise SystemExit('Usage: fillb.py POS')
    pos = int(sys.argv[1])
    pid = f'{pos:02d}'
    c0 = dict(batch.CFG[pos])
    aspect = c0.pop('aspect')
    R = f'review/img/{pid}'
    D = f'fill{pid}'
    os.makedirs(D, exist_ok=True)
    os.makedirs('fin', exist_ok=True)
    f = lambda k: f'{R}/{k:02d}.webp'
    W, H = image_size(f(0))

    def make(k, base, prev=False):
        c = dict(c0)
        c['extra'] = batch.format_extra(c.get('extra', []), k)
        sec = prompt2.SEC.get(k)
        P = prompt2.build(k, second=sec[1] if sec else None, prev=prev, **c)
        out = f'{D}/{k:02d}'
        parts = [{'text': P}, pilot.img_part(base, pilot.CANVAS[aspect])] + ([pilot.img_part(f(sec[0]))] if sec else [])
        j, u, _ = pilot.run_edit_and_align(parts, aspect, base, out, W, H)
        write_json_atomic(out + '.json', {'step': k, 'base': base, 'prompt': P, 'usage': u, 'align': j}, indent=1)
        print(pid, k, 'shift', j.get('max_shift_px'), 'matched', j.get('inliers'), '/', j.get('patches'), flush=True)
        return out + '.png'

    def chain():
        make(8, make(7, f(6), prev=True), prev=True)

    with ThreadPoolExecutor(7) as ex:
        fs = [ex.submit(make, 1, f(0)), ex.submit(make, 2, f(0)), ex.submit(make, 11, f(0)),
              ex.submit(make, 10, f(0)), ex.submit(make, 4, f(3)), ex.submit(make, 5, f(6)), ex.submit(chain)]
        for x in fs:
            x.result()

    with tempfile.TemporaryDirectory(prefix='colonial-fillb-') as tmp:
        rows = []
        for half in ((0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)):
            o = f'{tmp}/fb{pid}{half[0]}.png'
            subprocess.run(['magick'] + [(f'{D}/{k:02d}.png' if os.path.exists(f'{D}/{k:02d}.png') else f(k)) for k in half] + ['-resize', '400x266!', '+append', o], check=True)
            rows.append(o)
        subprocess.run(['magick'] + rows + ['-append', f'fin/fill{pid}.jpg'], check=True)


if __name__ == '__main__':
    main()
