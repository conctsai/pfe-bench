"""Versioned pixel-preserving transport for the Responses request-size limit.

This runs after the 20/30 history policy. It never removes or resizes an image.
Keep this codec available to checkpoint hydration for all recorded wire hashes.
"""
import base64
import io
from functools import lru_cache

from PIL import Image, features, __version__ as PILLOW_VERSION

PROFILE = 'lossless-png-v1'
WEBP_PROFILE = 'lossless-webp-v1'


@lru_cache(maxsize=32)
def lossless_png(raw):
    if not raw.startswith(b'\x89PNG\r\n\x1a\n'):
        return raw
    with Image.open(io.BytesIO(raw)) as original:
        original.load()
        output = io.BytesIO()
        original.save(output, format='PNG', optimize=True, compress_level=9)
        encoded = output.getvalue()
        with Image.open(io.BytesIO(encoded)) as decoded:
            decoded.load()
            if decoded.size != original.size or decoded.convert('RGBA').tobytes() != original.convert('RGBA').tobytes():
                raise ValueError('Lossless PNG transport changed image pixels')
    return encoded if len(encoded) < len(raw) else raw


@lru_cache(maxsize=32)
def lossless_webp(raw):
    if raw.startswith(b'RIFF') and raw[8:12] == b'WEBP':
        return raw
    if not raw.startswith(b'\x89PNG\r\n\x1a\n'):
        raise ValueError('Lossless WebP transport expects a PNG or WebP image')
    with Image.open(io.BytesIO(raw)) as original:
        original.load()
        output = io.BytesIO()
        original.save(output, format='WEBP', lossless=True, quality=100, method=4, exact=True)
        encoded = output.getvalue()
        with Image.open(io.BytesIO(encoded)) as decoded:
            decoded.load()
            if decoded.size != original.size or decoded.convert('RGBA').tobytes() != original.convert('RGBA').tobytes():
                raise ValueError('Lossless WebP transport changed image pixels')
    return encoded


def encode_transport_images(body, profile=PROFILE):
    if profile not in (PROFILE, WEBP_PROFILE):
        raise ValueError('Unknown lossless image transport profile')
    stats = {'imageTransportProfile': profile, 'imageTransportPillow': PILLOW_VERSION,
             'imageTransportWebPVersion': features.version('webp') if profile == WEBP_PROFILE else None,
             'transportImageCount': 0, 'transportImageBytesBefore': 0,
             'transportImageBytesAfter': 0, 'transportPixelsUnchanged': True}

    def encode(value):
        raw = base64.b64decode(value, validate=True)
        encoded = lossless_webp(raw) if profile == WEBP_PROFILE else lossless_png(raw)
        stats['transportImageCount'] += 1
        stats['transportImageBytesBefore'] += len(raw)
        stats['transportImageBytesAfter'] += len(encoded)
        mime = 'image/webp' if encoded.startswith(b'RIFF') and encoded[8:12] == b'WEBP' else 'image/png'
        return mime, base64.b64encode(encoded).decode('ascii')

    def visit(node):
        if isinstance(node, dict):
            if node.get('type') == 'input_image':
                url = node.get('image_url')
                if isinstance(url, str) and url.startswith(('data:image/png;base64,', 'data:image/webp;base64,')):
                    mime, data = encode(url.split(',', 1)[1])
                    node['image_url'] = 'data:' + mime + ';base64,' + data
            elif node.get('type') == 'image':
                source = node.get('source', {})
                if source.get('type') == 'base64' and source.get('media_type') in ('image/png', 'image/webp'):
                    source['media_type'], source['data'] = encode(source['data'])
            for value in node.values():
                visit(value)
        elif isinstance(node, list):
            for value in node:
                visit(value)

    visit(body)
    return stats
