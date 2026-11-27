"""Ассеты концепта v2 из input/concept2 в public/sprites/c2.
Запуск: py -3.13 tools/prep_concept2.py
"""
import os, sys, colorsys
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np
from PIL import Image
from scipy import ndimage
from cut import key, trim

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IN = os.path.join(ROOT, 'input', 'concept2')
OUT = os.path.join(ROOT, 'public', 'sprites', 'c2')
os.makedirs(OUT, exist_ok=True)

def biggest(arr):
    lab, n = ndimage.label(arr[..., 3] > 40)
    if n > 1:
        sizes = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))
        keep = ndimage.binary_dilation(lab == 1 + int(np.argmax(sizes)), iterations=3)
        arr[..., 3] = np.where(keep, arr[..., 3], 0)
    return trim(arr)

def cut(sheet, box, mx=300):
    im = Image.open(os.path.join(IN, sheet)).convert('RGB').crop(box)
    out = Image.fromarray(biggest(key(im)), 'RGBA')
    out.thumbnail((mx, mx), Image.LANCZOS)
    return out

def hue_to(img, target_hex, sat_k=1.0, val_k=1.0, min_sat=0.25):
    """Перекрасить насыщенные пиксели в оттенок цели; белое и тёмные контуры не трогать."""
    a = np.asarray(img).astype(np.float32) / 255
    rgb = a[..., :3]
    mx = rgb.max(-1); mn = rgb.min(-1)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    tr, tg, tb = [((target_hex >> s) & 255) / 255 for s in (16, 8, 0)]
    th, ts, tv = colorsys.rgb_to_hsv(tr, tg, tb)
    hsv = np.vectorize(colorsys.rgb_to_hsv)
    h, s, v = hsv(rgb[..., 0], rgb[..., 1], rgb[..., 2])
    m = np.clip((sat - min_sat) / 0.2, 0, 1)
    nh = np.full_like(h, th)
    ns = np.clip(s * (ts / max(0.01, np.median(s[sat > 0.5]) if (sat > 0.5).any() else 1)) * sat_k, 0, 1)
    nv = np.clip(v * val_k * (0.35 + 0.65 * tv / 0.95), 0, 1)
    to = np.vectorize(colorsys.hsv_to_rgb)
    r, g, b = to(nh, ns, nv)
    new = np.dstack([r, g, b])
    out = rgb * (1 - m[..., None]) + new * m[..., None]
    res = np.dstack([out, a[..., 3:]]) * 255
    return Image.fromarray(res.clip(0, 255).astype(np.uint8), 'RGBA')

PAL = {'R': 0xf2343c, 'G': 0x62d43a, 'Y': 0xffcf33, 'W': 0xf4e6c8, 'B': 0xe0a35e, 'K': 0x6b4130, 'P': 0xff7eb8, 'U': 0x4b9dff, 'O': 0xff8f26, 'V': 0x9a5be0}

# муравьи: лист 34, 2 ряда по 4
cell = lambda col, row: (col * 384, row * 512, col * 384 + 384, row * 512 + 512)
ants = {i: cut('34.webp', cell(i % 4, i // 4)) for i in range(8)}
base = {'R': (4, None), 'G': (3, None), 'U': (5, None), 'V': (6, None), 'O': (1, None), 'K': (2, None), 'W': (7, None),
        'Y': (1, 0xffd02a), 'B': (1, 0xe0a35e), 'P': (6, 0xff6fb0)}
for k, (i, recolor) in base.items():
    im = ants[i] if recolor is None else hue_to(ants[i], recolor, val_k=1.12 if k == 'Y' else 1.0)
    im.save(os.path.join(OUT, f'ant-{k}.png'))
print('ants ok', ants[0].size)

# подсказчик: вид спереди с листа 35
cut('35.webp', (60, 20, 500, 512), 256).save(os.path.join(OUT, 'mascot.png'))

# кубик: одиночный красный с тарелки на листе 30, фон тарелки убрать по насыщенности
im = Image.open(os.path.join(IN, '30.webp')).convert('RGB').crop((862, 403, 949, 488))
a = np.asarray(im).astype(np.float32) / 255
mx = a.max(-1); mn = a.min(-1)
sat = (mx - mn) / np.maximum(mx, 1e-6)
mask = ndimage.binary_fill_holes(sat > 0.3)
mask = ndimage.binary_opening(mask, iterations=1)
lab, n = ndimage.label(mask)
sizes = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))
mask = lab == 1 + int(np.argmax(sizes))
alpha = ndimage.gaussian_filter(mask.astype(np.float32), 0.7)
cube = Image.fromarray(np.dstack([a * 255, alpha[..., None] * 255]).astype(np.uint8), 'RGBA')
cube = cube.resize((cube.width * 2, cube.height * 2), Image.LANCZOS)
for k, hx in PAL.items():
    (cube if k == 'R' else hue_to(cube, hx, val_k=1.15 if k in 'YW' else 1.0)).save(os.path.join(OUT, f'cube-{k}.png'))
print('cube ok', cube.size)

# бабочка-магнит
cut('29.webp', (200, 0, 1340, 1024), 360).save(os.path.join(OUT, 'butterfly.png'))

# фон
Image.open(os.path.join(IN, '32.webp')).convert('RGB').save(os.path.join(OUT, 'bg.jpg'), quality=88)
print('done')
