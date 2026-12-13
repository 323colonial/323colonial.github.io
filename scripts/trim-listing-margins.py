"""Reproduce reviewed border trims without rescaling the photograph.
Usage: python3 scripts/trim-listing-margins.py EDITED_PNG_DIRECTORY OUTPUT_DIRECTORY
Reads explicit manifest bounds only (including historical pre-Redfin/pre-watermark records).
Original PNGs and untrimmed assets stay untouched.
Requires ImageMagick; output retains existing WebP quality 78.
"""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from _script_io import digest, digest_bytes


def trimmed_derivatives(photo):
    """Walk precedence chain (watermark_removal -> redfin_source -> derivatives) for margin_trim records."""
    candidates = [photo.get('derivatives', [])]
    for key in ('watermark_removal', 'redfin_source'):
        record = photo.get(key)
        if record and 'previous_derivatives' in record:
            candidates.append(record['previous_derivatives'])
    for derivatives in candidates:
        trimmed = [d for d in derivatives if 'margin_trim' in d]
        if trimmed:
            return trimmed
    return []


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source_dir', type=Path, help='Directory containing edited listing PNGs')
    parser.add_argument('output_dir', type=Path, help='Destination directory for reproduced trimmed WebPs')
    args = parser.parse_args()

    photos = json.loads((ROOT / 'assets/listing/manifest.json').read_text(encoding='utf-8'))['photos']
    work = [(photo, trimmed_derivatives(photo)) for photo in photos]
    work = [(photo, derivs) for photo, derivs in work if derivs]
    if not work:
        raise SystemExit('No margin_trim records found in manifest.json; nothing to reproduce.')

    # Validate every input before writing any output.
    for photo, _ in work:
        source = args.source_dir / Path(photo['edited_source']).name
        if digest(source) != photo['edited_source_sha256']:
            raise SystemExit(f'Source changed: {source}; stopped.')

    args.output_dir.mkdir(parents=True, exist_ok=True)
    processed = 0
    for photo, derivs in work:
        source = args.source_dir / Path(photo['edited_source']).name
        for d in derivs:
            trim = d['margin_trim']
            x, y, w, h = trim['xywh']
            # Resize BEFORE cropping: reproduce the existing derivative scale,
            # never enlarge a trimmed image back to its former width.
            command = ['magick', str(source), '-auto-orient', '-colorspace', 'sRGB',
                       '-resize', f"{trim['input_size'][0]}x>",
                       '-crop', f'{w}x{h}+{x}+{y}', '+repage', '-strip']
            pixels = subprocess.check_output(command + ['-depth', '8', 'rgb:-'])
            if digest_bytes(pixels) != trim['retained_rgb_sha256']:
                raise SystemExit(f'Retained pixels differ: {d["path"]}; stopped.')
            target = args.output_dir / Path(d['path']).name
            fd, tmp_name = tempfile.mkstemp(dir=args.output_dir, prefix=f'.{target.name}.', suffix='.webp')
            os.close(fd)
            tmp = Path(tmp_name)
            try:
                subprocess.run(command + ['-quality', '78', str(tmp)], check=True)
                if digest(tmp) != d['sha256']:
                    raise SystemExit(f'Output encoding differs: {target}; inspect ImageMagick version.')
                tmp.replace(target)
            except BaseException:
                tmp.unlink(missing_ok=True)
                raise
            processed += 1
            print(f'{target}: {w}x{h}; retained source pixels verified')

    assert processed > 0


if __name__ == '__main__':
    main()
