"""Regenerate pre-edit approved listing derivatives from original DOCX; requires ImageMagick.
Usage: python3 scripts/extract-listing.py '/path/to/Listing Feedback 323 Colonial Dr.docx' --output /tmp/out
Original document and legacy images are never modified. Refuses to overwrite live assets/listing/ unless --allow-overwrite is passed.
"""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from _script_io import digest, digest_bytes, webp_size, write_json_atomic

# x, y, width, height in original embedded image pixels. Watermarks remain inside.
CROPS = {
    1: (24, 24, 1726, 1144), 2: (14, 18, 1726, 1148),
    4: (18, 12, 1726, 1144), 5: (10, 12, 1726, 1149),
    7: (34, 25, 1726, 1147),
    14: (3, 9, 1307, 960), 16: (7, 10, 1393, 958),
    23: (5, 50, 1442, 917), 27: (9, 6, 1661, 1150),
}
NOTES = {
    14: 'Trim partial countertop/cabinet at right; retain dining furniture and MLS watermark.',
    16: 'Trim partial right-edge railing; retain grill, deck and MLS watermark.',
    23: 'Trim top ceiling vent; retain full room evidence and MLS watermark.',
    27: 'Trim partial deck at right; retain paths, trees, firepit and MLS watermark.',
    12: 'Retained as supplied: already-truncated windows cannot be recovered by cropping. No invented pixels.',
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('docx', type=Path, help='Path to approved Listing Feedback 323 Colonial Dr.docx')
    parser.add_argument('--output', '-o', type=Path, required=True,
                        help='Output directory for extracted pre-edit derivatives')
    parser.add_argument('--allow-overwrite', action='store_true',
                        help='Explicitly allow writing into live assets/listing/ (unsafe for current site)')
    args = parser.parse_args()

    live_dir = (ROOT / 'assets/listing').resolve()
    output = args.output.resolve()
    if output == live_dir and not args.allow_overwrite:
        raise SystemExit('Refusing to overwrite live assets/listing/ with pre-edit DOCX assets; pass a separate --output directory or --allow-overwrite.')

    approved = json.loads((ROOT / 'tests/fixtures/approved-listing.json').read_text(encoding='utf-8'))
    if digest(args.docx) != approved['document_sha256']:
        raise SystemExit('DOCX differs from approved source; review before regenerating.')

    output.mkdir(parents=True, exist_ok=True)
    photos = []
    with ZipFile(args.docx) as doc, tempfile.TemporaryDirectory() as tmp:
        for item in approved['photos']:
            photo = dict(item)
            n = photo['position']
            content = doc.read(photo['source']) if photo['source'].startswith('word/') else (ROOT / photo['source']).read_bytes()
            if digest_bytes(content) != photo['source_sha256']:
                raise SystemExit(f'Source changed at position {n}; stopped.')
            ext = Path(photo['source']).suffix or '.bin'
            original = Path(tmp) / f'source-{n:02d}{ext}'
            original.write_bytes(content)
            photo['crop_xywh'] = CROPS.get(n)
            photo['crop_note'] = NOTES.get(n, 'Remove screenshot viewer chrome only; retain complete photograph and MLS watermark.' if n in CROPS else 'Uncropped; retain original framing and any watermark.')
            photo['provenance'] = ('Conceptual example only' if n == 31 else 'Owner photograph' if n in (6, 20, 30) else 'Prior-listing photograph' if photo['id'] == 'Previous Listing' else 'Listing photograph')
            photo['derivatives'] = []
            for suffix, width in [('', 1600), ('-small', 720)]:
                target = output / f'{n:02}{suffix}.webp'
                command = ['magick', str(original)]
                if n in CROPS:
                    x, y, w, h = CROPS[n]
                    command += ['-crop', f'{w}x{h}+{x}+{y}', '+repage']
                command += ['-resize', f'{width}x>', '-strip', '-quality', '78', str(target)]
                subprocess.run(command, check=True)
                w, h = webp_size(target)
                rel = f'assets/listing/{target.name}'
                photo['derivatives'].append({'path': rel, 'width': w, 'height': h, 'sha256': digest(target)})
            photos.append(photo)
    manifest = {'document': approved['document'], 'document_sha256': approved['document_sha256'], 'approval': approved['approval'], 'processing': 'ImageMagick; explicit crops only, no generative edits; WebP quality 78; max 1600px and 720px; no upscaling. Source document retained outside repository.', 'photos': photos}
    write_json_atomic(output / 'manifest.json', manifest, ensure_ascii=False, indent=2)
    print(f'Wrote {len(photos)} ordered images, two sizes each, and provenance manifest.')


if __name__ == '__main__':
    main()
