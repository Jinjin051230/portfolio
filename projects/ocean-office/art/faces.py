# 원본 그림에서 직원 얼굴을 동그랗게 잘라 public/ocean/faces/<id>.png 로 저장해요.
# 실행: python art/faces.py  (Pillow 필요)
import sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art' / 'original.webp'
OUT = ROOT / 'public' / 'ocean' / 'faces'
SIZE = 160

# 얼굴 가운데 (원본 픽셀 좌표) 와 반지름
FACES = {
    'orca':    (606, 126, 44),
    'manta':   (1124, 150, 42),
    'jelly':   (927, 64, 40),
    'turtle':  (1057, 249, 30),
    'seal':    (1396, 262, 32),
    'otter':   (862, 447, 30),
    'octopus': (685, 430, 30),
    'fish':    (388, 259, 27),
}

def circle_mask(size, scale=4):
    big = Image.new('L', (size * scale, size * scale), 0)
    ImageDraw.Draw(big).ellipse((0, 0, size * scale - 1, size * scale - 1), fill=255)
    return big.resize((size, size), Image.LANCZOS)

def main(only=None):
    im = Image.open(SRC).convert('RGB')
    OUT.mkdir(parents=True, exist_ok=True)
    mask = circle_mask(SIZE)
    for k, (cx, cy, r) in FACES.items():
        if only and k not in only:
            continue
        face = im.crop((cx - r, cy - r, cx + r, cy + r)).resize((SIZE, SIZE), Image.LANCZOS)
        face.putalpha(mask)
        face.save(OUT / f'{k}.png')

if __name__ == '__main__':
    main(sys.argv[1:] or None)
