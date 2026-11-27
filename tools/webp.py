"""Пережать картинки игры в WebP рядом с исходниками (игра грузит .webp).
Запуск: py -3.13 tools/webp.py
"""
import os, glob
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
files = glob.glob(os.path.join(ROOT, 'public', 'sprites', '*.png')) + glob.glob(os.path.join(ROOT, 'public', 'sprites', 'c2', '*.*')) + glob.glob(os.path.join(ROOT, 'public', 'art', '*.jpg'))
before = after = 0
for f in files:
    if f.endswith('.webp'):
        continue
    out = os.path.splitext(f)[0] + '.webp'
    im = Image.open(f)
    im = im.convert('RGBA') if im.mode in ('RGBA', 'LA', 'P') else im.convert('RGB')
    im.save(out, 'WEBP', quality=82, method=6, alpha_quality=90)
    before += os.path.getsize(f); after += os.path.getsize(out)
print(f'{len(files)} files: {before // 1024} KB -> {after // 1024} KB')
