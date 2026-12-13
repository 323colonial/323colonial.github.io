#!/usr/bin/env python3
"""Staged build for exterior photos. usage: batch.py winter|shoulders POS ...   (config in CFG)"""
from concurrent.futures import ThreadPoolExecutor
import os
from pathlib import Path
import subprocess
import sys

_HERE = str(Path(__file__).resolve().parent)
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)
from _common import image_size, write_json_atomic
import pilot, prompt2

SNOWDECK = 'Deck: at snowy steps the same thin snow lies on the deck boards, rail tops and chair seats; nothing else about the deck changes.'
FIRE = 'Fire: the fire in the stone pit stays lit, the same size. There are no other lights anywhere in the woods.'
PORCH = 'Porch: it is roofed and screened, so its floor and furniture stay dry and free of snow and leaves in every season; the insect screens stay. Its ceiling lights are on, soft white, at the same brightness in every frame. The daybed cushions stay all year.'
TABLE = 'Table: from first frost to early spring the fruit bowl and the juice bottle are not on the table; show the bare tabletop where they stood.'

CFG = {
 6:  dict(looks=135, aspect='4:3', has_house=False, has_plants=True, extra=[SNOWDECK, 'Hot tub: it is a Hot Spring Flair spa and it stays open exactly as in IMAGE 1, same position, size and shape, with the same water. Its blue interior lights are on, and so are its exterior lights, the vertical light strips at each corner of the cabinet. After dusk these are the main light on the deck: a blue glow in the water and on the nearest boards, rail and towels. No snow lies in the water. The folded towels stay.']),
 10: dict(looks=160, aspect='3:2', has_house=False, extra=[FIRE]),
 16: dict(looks=225, aspect='4:3', has_house=True, has_plants=True, extra=[SNOWDECK]),
 25: dict(looks=135, aspect='4:3', has_house=False, extra=['Garden: the vegetable plants inside the fence grow only from May to early October. At this moment follow that rule: {garden}. The fence, the stone wall and the wooden shed never change.']),
 27: dict(looks=120, aspect='3:2', has_house=False, extra=[FIRE]),
 43: dict(looks=180, aspect='3:2', has_house=False, has_plants=True, extra=[SNOWDECK, 'Hot tub: its cover stays closed; at snowy steps thin snow lies on the cover.']),
 17: dict(looks=270, aspect='3:2', has_house=False, extra=[PORCH, TABLE]),
 50: dict(looks=270, aspect='3:2', has_house=False, extra=[PORCH]),
 51: dict(looks=180, aspect='3:2', has_house=False, extra=[PORCH]),
 52: dict(looks=135, aspect='3:2', has_house=False, extra=[PORCH, TABLE]),
 53: dict(looks=90, aspect='3:2', has_house=False, extra=[PORCH, TABLE]),
 64: dict(looks=45, aspect='3:2', has_house=True),
 65: dict(looks=135, aspect='3:2', has_house=False, extra=['Garden: the beds inside the fence stay bare soil, as in IMAGE 1. The fence, the stone wall and the wooden shed never change.']),
 66: dict(looks=250, aspect='3:2', has_house=False),
}
L = lambda p: f'{pilot.ROOT}/assets/listing/{p:02d}.webp'


def format_extra(extra, k):
    garden = 'the plants are there, as in IMAGE 1' if k in (0, 1, 10, 11) else 'the plants are gone and the beds are bare soil'
    return [e.replace('{garden}', garden) for e in extra]


def one(a):
    pos, k = a
    c = dict(CFG[pos])
    aspect = c.pop('aspect')
    o = L(pos)
    os.makedirs('stage', exist_ok=True)
    out = f'stage/{pos:02d}-{k:02d}'
    c['extra'] = format_extra(c.get('extra', []), k)
    P = prompt2.build(k, **c)
    w, h = image_size(o)
    parts = [{'text': P}, pilot.img_part(o, pilot.CANVAS[aspect])]
    j, u, _ = pilot.run_edit_and_align(parts, aspect, o, out, w, h)
    write_json_atomic(out + '.json', {'prompt': P, 'usage': u, 'align': j}, indent=1)
    subprocess.run(['magick', out + '.png', '-resize', '480x360!', out + '-small.png'], check=True)
    subprocess.run(['magick', o, out + '.png', '-evaluate-sequence', 'Mean', '-resize', '480x360!', out + '-overlay.png'], check=True)
    return pos, k, j.get('max_shift_px'), f"{j.get('inliers')}/{j.get('patches')}", j.get('applied')


def main():
    if len(sys.argv) < 2 or sys.argv[1] not in ('winter', 'shoulders'):
        raise SystemExit('Usage: batch.py winter|shoulders [POS ...]')
    steps = {'winter': [6], 'shoulders': [3, 9]}[sys.argv[1]]
    ps = [int(x) for x in sys.argv[2:]] or list(CFG)
    with ThreadPoolExecutor(10) as ex:
        for r in ex.map(one, [(p, k) for p in ps for k in steps]):
            print(r, flush=True)


if __name__ == '__main__':
    main()
