#!/usr/bin/env python3
"""Richer thaw and late-spring frames: 7 from 6, 8 from the new 7, 10 from 9. usage: chain.py POS LOOKS ASPECT [plants]; env NOHOUSE, EXTRA"""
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
import pilot, prompt2


def main():
    if len(sys.argv) < 4:
        raise SystemExit('Usage: chain.py POS LOOKS ASPECT [plants]')
    pos, looks, aspect = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
    plants = len(sys.argv) > 4
    p = f'{pos:02d}'
    D = f'rich{p}'
    os.makedirs(D, exist_ok=True)
    os.makedirs('fin', exist_ok=True)
    R = f'review/img/{p}'
    O = f'review/orig/{p}.webp'
    extra = [e for e in os.environ.get('EXTRA', '').split('|') if e]
    W, H = image_size(f'{R}/06.webp')

    def make(k, base):
        P = prompt2.build(k, looks, has_house=not os.environ.get('NOHOUSE'), has_plants=plants, prev=True, extra=extra)
        out = f'{D}/{k:02d}'
        parts = [{'text': P}, pilot.img_part(base, pilot.CANVAS[aspect])]
        j, u, _ = pilot.run_edit_and_align(parts, aspect, base, out, W, H)
        write_json_atomic(out + '.json', {'step': k, 'base': base, 'prompt': P, 'usage': u, 'align': j}, indent=1)
        subprocess.run(['magick', O, out + '.png', '-evaluate-sequence', 'Mean', '-resize', '420x', out + '-overlay.png'], check=True)
        print(pos, k, 'shift', j.get('max_shift_px'), 'matched', j.get('inliers'), '/', j.get('patches'), 'applied', j.get('applied'), flush=True)
        return out + '.png'

    with ThreadPoolExecutor(2) as ex:
        f10 = ex.submit(make, 10, f'{R}/09.webp')
        s7 = make(7, f'{R}/06.webp')
        make(8, s7)
        f10.result()

    with tempfile.TemporaryDirectory(prefix='colonial-chain-') as tmp:
        co, cn, cv = f'{tmp}/co{p}.png', f'{tmp}/cn{p}.png', f'{tmp}/cv{p}.png'
        subprocess.run(['magick'] + [f'{R}/{k}.webp' for k in ('07', '08', '10')] + ['-resize', '420x', '+append', co], check=True)
        subprocess.run(['magick'] + [f'{D}/{k}.png' for k in ('07', '08', '10')] + ['-resize', '420x', '+append', cn], check=True)
        subprocess.run(['magick'] + [f'{D}/{k}-overlay.png' for k in ('07', '08', '10')] + ['+append', cv], check=True)
        subprocess.run(['magick', co, cn, cv, '-append', f'fin/rich{p}.jpg'], check=True)


if __name__ == '__main__':
    main()
