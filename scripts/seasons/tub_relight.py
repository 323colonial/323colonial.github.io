#!/usr/bin/env python3
"""Hot tub: lighting-only re-light of a geometry-locked frame with Nano Banana Pro. usage: tub_relight.py STEP 'time and light sentence'"""
import json, os, subprocess, sys
from pathlib import Path
from image_parts import call_gemini, png_part

_HERE = Path(__file__).resolve().parent


def main():
    if len(sys.argv) < 3:
        raise SystemExit("Usage: tub_relight.py STEP 'time and light sentence'")
    k = int(sys.argv[1])
    when = sys.argv[2]
    base = f'tub/{k:02d}-water.png'
    out = f'tub/r{k:02d}' + os.environ.get('TAG', '')
    P = ('Perform a LIGHTING-ONLY re-light of IMAGE 1, a photograph of a hot tub on a snowy deck. Treat IMAGE 1 as a locked pixel canvas: the hot tub, its cover, the steps, the towels and side table, the deck boards, the railing, the cedar wall and every tree trunk and branch stay at exactly their coordinates, sizes and shapes. Do not zoom, widen or re-frame. Do not add or remove any object, snow or leaves. '
         'Keep the swirling, bubbling water exactly as it is in shape and texture.\n\n'
         f'Change only the light, the sky and the exposure: {when} '
         'The hot tub is the star of the picture. It is a Hot Spring Flair. Its underwater lighting is many small LED points set low in the shell walls and seat backs, well below the waterline. They shine a clear, translucent BLUE, the hue of Cherenkov radiation in a reactor pool but gentler: a little less saturated, like light seen through clear water, never an opaque or neon blue. Not cyan, not turquoise, not lavender or violet. The white foam and the pale shell show through the glow. '
         'Because the lights are submerged in churning, bubbling water, the light is diffuse: the whole body of water glows from within, deepest and most saturated toward the walls where the lights are, and the individual points are only soft, blurred blooms under the surface, never sharp dots on top of it. '
         'The vertical light strips at the cabinet corners glow the same blue. The blue spills softly onto the tub rim, the nearest snowy boards, the railing and the towels. '
         'One more light: a soft, low, warm light from off camera at the right, as from a lit window out of frame. It gently warms the near deck boards, the towels and side table, the right-hand cedar wall and the side of the tub cabinet, and falls off quickly. No light fixture is visible. '
         'A second warm light: a broad, soft, diffuse warm light from the north, which is behind the camera and to its left, as from the lit house behind the photographer. It adds a gentle warm fill to the front and left side of the tub cabinet, the black steps, the tub rim and the snowy boards in the foreground, with no hard shadows. It is weaker than the blue glow of the water and does not reach the forest. '
         'The forest keeps exactly the natural, photographic look it has in IMAGE 1: the same bare grey-brown trunks and twigs with a little snow, simply darker and cooler in the dusk. Do not stylize, smooth or repaint the trees. '
         'The sky is plain and natural, like a real long-exposure photograph: a real night sky under a new moon: very dark blue-black, with only the faintest lighter tone at the horizon, and many small, pin-sharp stars of varied brightness that also show between the upper branches. No large or glowing stars and no saturated color. No glowing or large stars and no saturated color. '
         'Overall it is night, photographed as a long exposure: the forest is dark, its trunks and snow-dusted branches faintly visible in starlight, and snow away from the lights is a deep dusky blue. The lit foreground stays warm and inviting and the tub is the brightest thing in the picture. Nothing is crushed to pure black. Still easy to read, nothing crushed to black.\n\nReturn ONE full-frame photograph.')
    raw, usage = call_gemini('gemini-3-pro-image-preview', [{'text': P}, png_part(base, '2400x1792')], '4:3', thinking_level='High', timeout=400)
    Path(out + '-raw.png').write_bytes(raw)
    subprocess.run(['magick', out + '-raw.png', '-filter', 'Lanczos', '-resize', '1600x1205!', out + '-full.png'], check=True)
    a = subprocess.run([sys.executable, str(_HERE / 'align.py'), base, out + '-full.png', out + '.png'], capture_output=True, text=True).stdout
    j = json.loads(a) if a.strip() else {}
    with open(out + '.json', 'w', encoding='utf-8') as fh:
        json.dump({'step': k, 'prompt': P, 'usage': usage, 'align': j}, fh, indent=1)
    mean = subprocess.run(['magick', out + '.png', '-colorspace', 'Gray', '-format', '%[fx:int(mean*100)]', 'info:'], check=True, capture_output=True, text=True).stdout
    print(k, 'shift', j.get('max_shift_px'), 'matched', j.get('inliers'), '/', j.get('patches'), 'mean', mean)


if __name__ == '__main__':
    main()
