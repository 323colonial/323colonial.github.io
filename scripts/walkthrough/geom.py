"""Shared constants, calibration, and 2D/BVH geometry helpers for walkthrough scripts."""
from __future__ import annotations

FT = 0.3048
W, D, GW = 46.0, 26.5, 70.0      # house width, depth, west end of garage (drawn feet)
H1, F2, CF = 8.1, 9.1, 17.1      # main ceiling, loft floor, flat upper ceiling
RIDGE = D / 2
EAVE = 9.7                        # interior ceiling height at the outside wall face
GPK = EAVE + RIDGE                # great-room cathedral runs to the ridge
SX0, SX1, SY0, SY1 = 20.07, 24.1, 4.45, 12.77   # stair well (x east/west, y bottom/top)
SWX = 24.1                        # stair west wall, also the kitchen / closet line
BX = 30.9                         # primary bedroom east wall
KNL, KNB, KS = 4.93, 6.77, 20.9   # upper knee walls (drawn y): loft north, bedroom north, south
NR = 14                           # risers
GROUND_N = -1.6                   # grade at the front wall
BASE = -9.6                       # walkout basement slab

# Plan frame of the listing's 3D tour (metres, origin mid-house) -> model feet.
TOUR_X0, TOUR_Y0 = 28.8, 17.7
UPPER_SCALE_X = 69.1 / 67.2
UPPER_OFFSET_X = 0.5 + 38.8 * UPPER_SCALE_X
UPPER_OFFSET_Y = 13.3
PLAN_XF = {
    "main": (1.0, TOUR_X0, TOUR_Y0),
    "upper": (UPPER_SCALE_X, UPPER_OFFSET_X, UPPER_OFFSET_Y),
}

# Depth calibration against the vector floor plan published with the listing's 3D tour:
# one straight scale so sloped planes stay planar.
Y_CAL = [(0.0, 0.0), (26.5, 27.4)]


def ycal(y):
    if y <= Y_CAL[0][0]:
        return y
    for (a, fa), (b, fb) in zip(Y_CAL, Y_CAL[1:]):
        if y <= b:
            return fa + (fb - fa) * (y - a) / (b - a)
    return y + Y_CAL[-1][1] - Y_CAL[-1][0]


def yinv(y):
    """Measured y -> the y to draw at, so a piece placed from photographs lands where measured."""
    if y <= Y_CAL[0][1]:
        return y
    for (a, fa), (b, fb) in zip(Y_CAL, Y_CAL[1:]):
        if y <= fb:
            return a + (b - a) * (y - fa) / (fb - fa)
    return y - (Y_CAL[-1][1] - Y_CAL[-1][0])


def ycal_array(arr):
    """Vectorized NumPy equivalent of ycal()."""
    import numpy as np
    arr = np.asarray(arr, dtype=np.float64)
    xs = np.array([p[0] for p in Y_CAL], dtype=np.float64)
    ys = np.array([p[1] for p in Y_CAL], dtype=np.float64)
    out = np.interp(arr, xs, ys)
    lo = arr <= xs[0]
    hi = arr > xs[-1]
    if lo.any():
        out = np.where(lo, arr, out)
    if hi.any():
        out = np.where(hi, arr + (ys[-1] - xs[-1]), out)
    return out


def in_poly(x, y, poly):
    inside = False
    j = len(poly) - 1
    for i in range(len(poly)):
        (xi, yi), (xj, yj) = poly[i], poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def poly_area2(poly):
    """Twice the signed area of a 2D polygon (positive when CCW)."""
    n = len(poly)
    return sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n))


def build_bvh(surfs, predicate=None, with_owner=False):
    """Build a Blender BVHTree over Builder surfaces matching predicate."""
    from mathutils.bvhtree import BVHTree
    verts, tris, owner = [], [], []
    for s in surfs:
        if predicate is not None and not predicate(s):
            continue
        o = len(verts)
        verts += [tuple(v) for v in s.verts]
        for a, b, c in s.tris:
            tris.append((o + a, o + b, o + c))
            if with_owner:
                owner.append(s)
    bvh = BVHTree.FromPolygons(verts, tris)
    return (bvh, owner) if with_owner else bvh
