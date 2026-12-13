#!/usr/bin/env python3
"""Photo 6, the hot tub: direct-from-original edits for selected steps. usage: tubd.py STEP ..."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sys

_HERE = str(Path(__file__).resolve().parent)
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)
import tub

DIRECT_STEPS = {
    **tub.S,
    6: '- Trees: every tree is bare, with a light tracery of snow on the branches, drawn as sharply as the trees in IMAGE 1.\n- Deck boards and rail tops: an even thin layer of snow. No snow in the water or on the towels.\n- Light, sky and exposure: unchanged from IMAGE 1.\n',
}
DIRECT_TAIL = '\n- Hot tub water: unchanged, the same swirling blue water as IMAGE 1.\nEverything not listed stays pixel for pixel as in IMAGE 1, and just as sharp.'


def make(k, base=tub.O):
    return tub.make(k, base, prefix='d', steps=DIRECT_STEPS, tail=DIRECT_TAIL)


def main():
    ks = [int(a) for a in sys.argv[1:]]
    with ThreadPoolExecutor(6) as ex:
        list(ex.map(lambda k: make(k, tub.O), ks))


if __name__ == '__main__':
    main()
