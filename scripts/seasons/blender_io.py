"""Shared Blender AgX display setup, fast foreach_get EXR loading, and float image saving.

Imports bpy and numpy lazily inside functions so offline unit tests remain dependency-free.
"""


def configure_agx(sc, look, exposure, *, file_format=None, color_mode=None, color_depth=None):
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = look
    sc.view_settings.exposure = exposure
    sc.view_settings.gamma = 1
    sc.view_settings.use_white_balance = False
    if file_format is not None:
        sc.render.image_settings.file_format = file_format
    if color_mode is not None:
        sc.render.image_settings.color_mode = color_mode
    if color_depth is not None:
        sc.render.image_settings.color_depth = color_depth


def load_exr(path):
    import bpy
    import numpy as np

    im = bpy.data.images.load(str(path), check_existing=False)
    try:
        w, h = im.size
        buf = np.empty(w * h * 4, dtype=np.float32)
        im.pixels.foreach_get(buf)
        data = buf.reshape(h, w, 4)
    finally:
        bpy.data.images.remove(im)
    assert np.isfinite(data).all(), path
    return data


def save_float_image(sc, name, path, pixels, *, file_format='PNG', color_mode=None, color_depth=None, quality=None):
    import bpy

    h, w, _ = pixels.shape
    im = bpy.data.images.new(name, w, h, alpha=True, float_buffer=True)
    try:
        im.pixels.foreach_set(pixels.ravel())
        if file_format is not None:
            sc.render.image_settings.file_format = file_format
        if color_mode is not None:
            sc.render.image_settings.color_mode = color_mode
        if color_depth is not None:
            sc.render.image_settings.color_depth = color_depth
        if quality is not None:
            sc.render.image_settings.quality = quality
        im.save_render(str(path), scene=sc)
    finally:
        bpy.data.images.remove(im)
