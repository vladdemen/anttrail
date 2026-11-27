"""Вырезает спрайты с пурпурного фона (#FF00FF): прозрачность, очистка ореола, обрезка.
Запуск: py -3.13 tools/cut.py <вход> <выход.png> [--split N] [--max 512]
--split N: на листе несколько объектов, сохранить N крупнейших как <выход>-1.png ...
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

def key(im):
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # насколько пиксель «пурпурный»: красный и синий высокие, зелёный низкий
    m = (np.minimum(r, b) - g) / 255.0
    alpha = np.clip((0.62 - m) / (0.62 - 0.35), 0, 1)
    # убрать пурпурный отсвет на краях: подтянуть r и b к остальному цвету
    spill = np.clip(np.minimum(r, b) - g - 20, 0, None) * (1 - alpha)
    r2 = r - spill * 0.8
    b2 = b - spill * 0.8
    out = np.dstack([r2, g, b2, alpha * 255]).clip(0, 255).astype(np.uint8)
    return out

def trim(arr, pad=6):
    ys, xs = np.where(arr[..., 3] > 8)
    y0, y1, x0, x1 = max(ys.min() - pad, 0), ys.max() + pad, max(xs.min() - pad, 0), xs.max() + pad
    return arr[y0:y1 + 1, x0:x1 + 1]

def save(arr, path, mx):
    im = Image.fromarray(arr, 'RGBA')
    im.thumbnail((mx, mx), Image.LANCZOS)
    im.save(path)
    print(path, im.size)

def main():
    src, dst = sys.argv[1], sys.argv[2]
    split = int(sys.argv[sys.argv.index('--split') + 1]) if '--split' in sys.argv else 0
    mx = int(sys.argv[sys.argv.index('--max') + 1]) if '--max' in sys.argv else 512
    arr = key(Image.open(src))
    if not split:
        save(trim(arr), dst, mx)
        return
    lab, n = ndimage.label(arr[..., 3] > 40)
    sizes = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))
    order = np.argsort(sizes)[::-1][:split]
    objs = ndimage.find_objects(lab)
    # слева направо, сверху вниз
    picks = sorted(order, key=lambda i: (objs[i][0].start // 200, objs[i][1].start))
    for k, i in enumerate(picks, 1):
        sl = objs[i]
        part = arr.copy()
        part[..., 3] = np.where(ndimage.binary_dilation(lab == i + 1, iterations=4), part[..., 3], 0)
        save(trim(part[sl[0].start - 8 if sl[0].start > 8 else 0: sl[0].stop + 8, sl[1].start - 8 if sl[1].start > 8 else 0: sl[1].stop + 8]), dst.replace('.png', f'-{k}.png'), mx)

if __name__ == '__main__':
    main()
