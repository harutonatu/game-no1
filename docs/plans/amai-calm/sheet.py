# 使い方: python3 -I sheet.py <out.png> <map.txt>…  … 地図を左右に並べる（1 マス 8px）
import sys
from PIL import Image, ImageDraw
HEX = {"R": "#E23B3B", "O": "#F28C28", "Y": "#F2D13A", "G": "#3E9E4F", "S": "#78C6EE", "B": "#2E5BC9", "P": "#F29BC2", "C": "#8B5A33", "W": "#F5F2EA", "K": "#2B2B33", "D": "#1F5E35", "V": "#8A5CC8", ".": "#DDDDDD"}
cell = 8; maps = [[l.rstrip('\n') for l in open(f) if l.strip()] for f in sys.argv[2:]]
w = sum(len(m[0]) * cell + 12 for m in maps); h = max(len(m) for m in maps) * cell + 20
im = Image.new('RGB', (w, h), 'white'); d = ImageDraw.Draw(im); ox = 0
for f, m in zip(sys.argv[2:], maps):
    for y, r in enumerate(m):
        for x, c in enumerate(r): d.rectangle([ox + x * cell, 20 + y * cell, ox + x * cell + cell - 1, 20 + y * cell + cell - 1], fill=HEX[c])
    d.text((ox, 4), f.split('/')[-1][:40], fill='black'); ox += len(m[0]) * cell + 12
im.save(sys.argv[1])
