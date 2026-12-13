"""Shared stdlib I/O, hashing, atomic write, and WebP header helpers for repo scripts."""
import hashlib
import json
import os
from pathlib import Path
import tempfile


def digest_bytes(data):
    return hashlib.sha256(data).hexdigest()


def digest(path):
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(65536), b''):
            h.update(chunk)
    return h.hexdigest()


def write_text_atomic(path, text, encoding='utf-8'):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(dir=path.parent, prefix=f'.{path.name}.', suffix='.tmp')
    tmp = Path(tmp_name)
    try:
        with os.fdopen(fd, 'w', encoding=encoding) as fh:
            fh.write(text)
        tmp.replace(path)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise


def write_json_atomic(path, value, *, indent=2, ensure_ascii=True, allow_nan=True):
    payload = json.dumps(value, indent=indent, ensure_ascii=ensure_ascii, allow_nan=allow_nan) + '\n'
    write_text_atomic(path, payload)


def webp_size(path):
    """Return (width, height) from a WebP header without spawning ImageMagick."""
    with open(path, 'rb') as fh:
        header = fh.read(30)
    if len(header) < 25 or header[0:4] != b'RIFF' or header[8:12] != b'WEBP':
        raise ValueError(f'Not a WebP image: {path}')
    kind = header[12:16]
    if kind == b'VP8 ':
        if len(header) < 30 or header[23:26] != b'\x9d\x01\x2a':
            raise ValueError(f'Invalid VP8 header: {path}')
        w = int.from_bytes(header[26:28], 'little') & 0x3fff
        h = int.from_bytes(header[28:30], 'little') & 0x3fff
    elif kind == b'VP8L':
        n = int.from_bytes(header[21:25], 'little')
        w = (n & 0x3fff) + 1
        h = ((n >> 14) & 0x3fff) + 1
    elif kind == b'VP8X':
        if len(header) < 30:
            raise ValueError(f'Invalid VP8X header: {path}')
        w = int.from_bytes(header[24:27], 'little') + 1
        h = int.from_bytes(header[27:30], 'little') + 1
    else:
        raise ValueError(f'Not a WebP image: {path}')
    if w <= 0 or h <= 0:
        raise ValueError(f'Invalid WebP dimensions: {path}')
    return w, h
