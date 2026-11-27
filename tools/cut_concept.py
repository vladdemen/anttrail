"""Нарезка ассетов варианта «как на концепте» из листов в input/concept в public/sprites/concept.
Запуск: py -3.13 tools/cut_concept.py
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np
from PIL import Image
from scipy import ndimage
from cut import key, trim

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IN = os.path.join(ROOT, 'input', 'concept')
OUT = os.path.join(ROOT, 'public', 'sprites', 'concept')
os.makedirs(OUT, exist_ok=True)

def piece(sheet, box, name, mx=512):
    im = Image.open(os.path.join(IN, sheet)).convert('RGB').crop(box)
    arr = key(im)
    # оставить только самый крупный объект в рамке (соседи по листу могут залезть краем)
    lab, n = ndimage.label(arr[..., 3] > 40)
    if n > 1:
        sizes = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))
        keep = 1 + int(np.argmax(sizes))
        mask = ndimage.binary_dilation(lab == keep, iterations=3)
        arr[..., 3] = np.where(mask, arr[..., 3], 0)
    arr = trim(arr)
    out = Image.fromarray(arr, 'RGBA')
    out.thumbnail((mx, mx), Image.LANCZOS)
    out.save(os.path.join(OUT, name + '.png'))
    print(name, out.size)

piece('ants.webp', (30, 15, 430, 495), 'ant-front')
piece('ants.webp', (1000, 15, 1520, 495), 'ant-side')
piece('ants.webp', (30, 505, 430, 1000), 'ant-back')
piece('props.webp', (320, 15, 1210, 515), 'anthill', 768)
piece('props.webp', (100, 545, 690, 970), 'hole')
piece('props.webp', (720, 505, 1460, 1000), 'cloth', 900)
piece('cubes.webp', (70, 530, 480, 950), 'cube', 256)

# фон: поворот на 90 градусов, чтобы песчаная середина встала под телефон
bg = Image.open(os.path.join(IN, 'meadow.webp')).convert('RGB').rotate(90, expand=True)
bg.save(os.path.join(ROOT, 'public', 'art', 'meadow-concept.jpg'), quality=88)
print('meadow', bg.size)
