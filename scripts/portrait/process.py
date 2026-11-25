"""Turns the photo and its subject mask into the hero's two images.

- subject.png: you, cut out with clean edges, in black and white (or colour,
  with "mono": false in config.json). The edges are decontaminated, so the
  cutout sits on any backdrop without a halo.
- lines.png: the same cutout traced as line art (its outline, the features,
  the glasses, the folds), as white lines on transparent. The hero tints it
  with a CSS mask.
- meta.json: the cutout's size and where the head is, as shares of it.

Usage: python3 -I process.py <photo> <mask.png> <config.json> <out-dir>
"""

import json
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from skimage import exposure, morphology

photo_path, mask_path, config_path, out = sys.argv[1:5]
with open(config_path) as f:
    config = json.load(f)

rgb = np.asarray(Image.open(photo_path).convert("RGB")).astype(np.float32) / 255
raw = np.asarray(Image.open(mask_path)).astype(np.float32)
alpha = np.clip(raw / max(raw.max(), 1), 0, 1)
H, W = alpha.shape
lum = rgb @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def gauss3(img, weight, sigma):
    """Weighted blur of an RGB image: normalised convolution."""
    den = ndi.gaussian_filter(weight, sigma)
    num = np.stack([ndi.gaussian_filter(img[..., c] * weight, sigma) for c in range(3)], -1)
    return num / np.maximum(den[..., None], 1e-4), den


# ---- 1. Erase what the mask wrongly took for the subject ----------------------
# Inside each polygon only dark pixels go, so light things beside them survive.
for item in config.get("erase", []):
    poly = Image.new("L", (W, H), 0)
    ImageDraw.Draw(poly).polygon([tuple(p) for p in item["polygon"]], fill=255)
    region = ndi.gaussian_filter(np.asarray(poly).astype(np.float32) / 255, 3)
    alpha = alpha * (1 - region * (1 - smoothstep(0.22, 0.42, lum)))

# ---- 2. The backdrop, estimated everywhere -------------------------------------
bg_weight = (alpha < 0.02).astype(np.float32)
for item in config.get("backdropIgnore", []):
    x0, y0, x1, y1 = item["box"]
    bg_weight[y0:y1, x0:x1] = 0
near, den = gauss3(rgb, bg_weight, 36)
far, _ = gauss3(rgb, bg_weight, 144)
trust = np.clip(den / 0.25, 0, 1)[..., None]
backdrop = near * trust + far * (1 - trust)

# ---- 3. Tighten the soft edge with colour: the mask runs a little wide --------
# For each edge pixel: how far is it from the backdrop toward the subject's own
# colour nearby? Pixels that are really backdrop drop out; hair strands stay.
core = (alpha > 0.92).astype(np.float32)
fnear, fden = gauss3(rgb, core, 7)
_, (cy, cx) = ndi.distance_transform_edt(core < 0.5, return_indices=True)
fnear = np.where((fden > 0.02)[..., None], fnear, rgb[cy, cx])
d = fnear - backdrop
dd = np.sum(d * d, -1)
a_col = np.clip(np.sum((rgb - backdrop) * d, -1) / np.maximum(dd, 1e-4), 0, 1)
a_col = ndi.gaussian_filter(a_col, 0.8)
conf = smoothstep(0.004, 0.02, dd)  # how distinct subject and backdrop are here
soft = (alpha > 0.005) & (alpha < 0.985)
refined = np.where(soft, conf * np.minimum(a_col, alpha + 0.12) + (1 - conf) * alpha, alpha)
alpha = np.clip(np.minimum(refined, smoothstep(0.0, 0.08, alpha)), 0, 1)
alpha = np.where(alpha < 0.015, 0, alpha)

# ---- 4. Decontaminate: take the backdrop's share out of the edge colour -------
a = alpha[..., None]
fg = np.clip((rgb - (1 - a) * backdrop) / np.maximum(a, 0.05), 0, 1)
# Where alpha is tiny that solve is noise: lean on the nearest solid colour.
_, (iy, ix) = ndi.distance_transform_edt(alpha <= 0.9, return_indices=True)
w = smoothstep(0.05, 0.35, alpha)[..., None]
fg = fg * w + rgb[iy, ix] * (1 - w)

# ---- 5. Black and white, as through a red filter: skin lifts, cloth holds -----
mono = fg @ np.array([0.42, 0.46, 0.12], dtype=np.float32)
mono = 0.018 + 0.982 * mono  # keep the knit's texture out of pure black
mono = mono + 0.22 * mono * (1 - mono) * (mono - 0.42) * 2.2  # a gentle S-curve
mono = np.clip(mono, 0, 1) ** 0.96

# ---- 6. Crop to the subject ----------------------------------------------------
ys, xs = np.where(alpha > 0.01)
pad = 24
x0, x1 = int(max(0, xs.min() - pad)), int(min(W, xs.max() + pad + 1))
y0, y1 = int(max(0, ys.min() - pad)), H
A = alpha[y0:y1, x0:x1]
L = mono[y0:y1, x0:x1]
h, w_ = A.shape

if config.get("mono", True):
    pixels = np.repeat(L[..., None], 3, -1)
else:
    pixels = fg[y0:y1, x0:x1]
rgba = np.concatenate([pixels, A[..., None]], -1)
Image.fromarray((rgba * 255).round().astype(np.uint8), "RGBA").save(f"{out}/subject.png")

# ---- 7. Where the head is ------------------------------------------------------
rows = np.where(A.max(1) > 0.5)[0]
top = int(rows.min())


def span(y):
    xs_ = np.where(A[y] > 0.5)[0]
    return (int(xs_.min()), int(xs_.max())) if len(xs_) else (0, 0)


# The crown to the brow: the head's centre line and width.
crown = [span(y) for y in range(top + int(0.02 * h), top + int(0.09 * h))]
head_x = float(np.median([(l + r) / 2 for l, r in crown])) / w_
head_w = float(np.median([r - l for l, r in crown])) / w_
# The neck: the narrowest row under the head.
search = range(top + int(0.1 * h), min(h, top + int(0.3 * h)))
widths = [span(y)[1] - span(y)[0] for y in search]
neck = (search.start + int(np.argmin(widths))) / h

# ---- 8. Line art ---------------------------------------------------------------
inside = A > 0.5
eq = exposure.equalize_adapthist(np.where(inside, L, 0.5), clip_limit=0.012, kernel_size=96)
eq = ndi.gaussian_filter(eq, 0.6)
# Difference of Gaussians: a line on the dark side of each edge.
dog = ndi.gaussian_filter(eq, 1.5) - ndi.gaussian_filter(eq, 1.5 * 1.7)
detail = smoothstep(0.004, 0.02, -dog)
# The face (eyes, lips, glasses) takes a finer pass.
face = np.zeros_like(A)
face[: int((neck + 0.03) * h), :] = 1
face = ndi.gaussian_filter(face, 30)
fine = ndi.gaussian_filter(eq, 0.9) - ndi.gaussian_filter(eq, 0.9 * 1.7)
detail = np.maximum(detail, smoothstep(0.006, 0.024, -fine) * face)
# Inside the figure only, clear of its edge (the outline draws that), no specks.
detail *= ndi.gaussian_filter(ndi.binary_erosion(inside, iterations=4).astype(np.float32), 1.2)
detail *= ndi.binary_dilation(morphology.remove_small_objects(detail > 0.35, min_size=70), iterations=1)
# The outline: the silhouette's edge as an even stroke, but not along the
# photo's own bottom edge, where the figure runs out of frame.
sil = ndi.gaussian_filter(np.pad(A, ((0, 8), (0, 0)), mode="edge"), 1.0)[:h]
outline = smoothstep(0.05, 0.6, np.clip(1 - np.abs(sil - 0.5) / 0.5 * 2.4, 0, 1))
lines = np.clip(np.maximum(outline, detail * 0.85), 0, 1)
white = np.ones((h, w_, 3), dtype=np.float32)
Image.fromarray((np.concatenate([white, lines[..., None]], -1) * 255).round().astype(np.uint8), "RGBA").save(
    f"{out}/lines.png"
)

meta = {
    "width": w_,
    "height": h,
    "head": {"top": round(top / h, 4), "x": round(head_x, 4), "width": round(head_w, 4), "neck": round(neck, 4)},
}
with open(f"{out}/meta.json", "w") as f:
    json.dump(meta, f, indent=2)
print(json.dumps(meta))
