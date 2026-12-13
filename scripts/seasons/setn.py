#!/usr/bin/env python3
"""Fill a photo's eight in-between whole steps from its four approved anchors with prompt2. usage: setn.py POS LOOKS ASPECT [has_plants]"""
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

PLAN = {
 1:  (0, prompt2.SEC[1][0], prompt2.SEC[1][1]),
 2:  (0, prompt2.SEC[2][0], prompt2.SEC[2][1]),
 4:  (3, 6, 'It shows midwinter. Its only job is to show the house and the bare branches that appear where leaves have fallen. This frame still has half its leaves and has no snow.'),
 5:  (6, None, None),
 7:  (6, None, None),
 8:  (6, 9, 'It shows spring. Its only job is to show where the first leaves will open. This frame has only buds and a few tiny leaves.'),
 10: (9, 0, 'It shows full summer. Its only job is to show how full the leaves become. This frame is most of the way there.'),
 11: (0, None, None),
}


def main():
    if len(sys.argv) < 4:
        raise SystemExit('Usage: setn.py POS LOOKS ASPECT [has_plants]')
    pos, looks, aspect = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
    plants = len(sys.argv) > 4
    R = f'review/img/{pos:02d}'
    f = lambda k: f'{R}/{k:02d}.webp'
    D = f'set{pos:02d}'
    os.makedirs(D, exist_ok=True)
    os.makedirs('fin', exist_ok=True)
    W, H = image_size(f(0))
    plan = dict(PLAN)
    for ov in os.environ.get('OVERRIDE', '').split():
        k_, b_ = map(int, ov.split(':'))
        plan[k_] = (b_, None, None)
    extra = [e for e in os.environ.get('EXTRA', '').split('|') if e]

    def one(k):
        base, sec, job = plan[k]
        P = prompt2.build(k, looks, has_plants=plants, second=job, has_house=not os.environ.get('NOHOUSE'), extra=extra)
        out = f'{D}/{k:02d}'
        parts = [{'text': P}, pilot.img_part(f(base), pilot.CANVAS[aspect])] + ([pilot.img_part(f(sec))] if sec is not None else [])
        j, u, _ = pilot.run_edit_and_align(parts, aspect, f(base), out, W, H)
        mean = subprocess.run(['magick', out + '.png', '-colorspace', 'Gray', '-format', '%[fx:int(mean*100)]', 'info:'], check=True, capture_output=True, text=True).stdout
        write_json_atomic(out + '.json', {'step': k, 'base': base, 'second': sec, 'prompt': P, 'usage': u, 'align': j}, indent=1)
        return k, f"from {base}: shift {j.get('max_shift_px')} matched {j.get('inliers')}/{j.get('patches')} brightness {mean}"

    with ThreadPoolExecutor(8) as ex:
        for k, m in ex.map(one, [int(x) for x in os.environ.get('STEPS', '').split()] or list(plan)):
            print(pos, k, m)
    for k in (0, 3, 6, 9):
        subprocess.run(['magick', f(k), f'{D}/{k:02d}.png'], check=True)
    with tempfile.TemporaryDirectory(prefix='colonial-setn-') as tmp:
        rows = []
        for half in ((0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)):
            o = f'{tmp}/row{pos}{half[0]}.png'
            subprocess.run(['magick'] + [f'{D}/{k:02d}.png' for k in half] + ['-resize', '400x', '+append', o], check=True)
            rows.append(o)
        subprocess.run(['magick'] + rows + ['-append', f'fin/set{pos:02d}.jpg'], check=True)


if __name__ == '__main__':
    main()
