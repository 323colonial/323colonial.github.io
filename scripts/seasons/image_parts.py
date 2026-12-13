"""PNG request parts and Gemini REST client without pilot scratch or timezone imports."""
import base64
import json
import os
import subprocess
import time
import urllib.error
import urllib.request


def png_part(path, fit=None):
    data = subprocess.run(['magick', path] + (['-filter', 'Lanczos', '-resize', fit + '!'] if fit else []) + ['png:-'], check=True, capture_output=True).stdout
    return {'inlineData': {'mimeType': 'image/png', 'data': base64.b64encode(data).decode()}}


def extract_inline_image(response):
    for candidate in response.get('candidates', []):
        for part in candidate.get('content', {}).get('parts', []):
            if 'inlineData' in part:
                return base64.b64decode(part['inlineData']['data'])
    return None


def call_gemini(model, parts, aspect, *, thinking_level=None, timeout=300, tries=3):
    """Send a generateContent image request and return (raw_bytes, usage_dict)."""
    gen_config = {
        'responseModalities': ['IMAGE'],
        'imageConfig': {'aspectRatio': aspect, 'imageSize': '2K'},
    }
    if thinking_level is not None:
        gen_config['thinkingConfig'] = {'thinkingLevel': thinking_level}
    body = {'contents': [{'role': 'user', 'parts': parts}], 'generationConfig': gen_config}
    req = urllib.request.Request(
        f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
        data=json.dumps(body).encode(),
        headers={'x-goog-api-key': os.environ['GEMINI_API_KEY'], 'Content-Type': 'application/json'},
    )
    err = 'no attempts executed'
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                r = json.load(resp)
            raw = extract_inline_image(r)
            if raw is not None:
                return raw, r.get('usageMetadata', {})
            err = 'no image ' + json.dumps(r)[:300]
        except urllib.error.HTTPError as e:
            err = f'HTTP {e.code} {e.read().decode()[:300]}'
        except (urllib.error.URLError, TimeoutError) as e:
            err = repr(e)
        if attempt + 1 < tries:
            time.sleep(5 * (attempt + 1))
    raise RuntimeError(err)
