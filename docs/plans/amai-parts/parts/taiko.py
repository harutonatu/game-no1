# 小物：たいこ と ばち。2026-12-07 に足した（計画書 docs/plans/amai-more3.md §2.2）。うたう の 音符・マイクと ちがう物。
# draw(x, y, gy) … x, y は たいこの 上の かわの まん中、gy は 台の 足の下。たいこ（どう R・おびの Y と びょう K・かわ W〔かげ S〕・ふち K）
#   と 台（C・ふち K）。返り値：描いたマス。
# bachi(x0, y0, x1, y1) … ばち（にぎる所 x0, y0 → 先 x1, y1。ぼう C・先の たま O・ふち K）。
from lib import *


def draw(x, y, gy, rx=7.5, h=9):
    stand = line(x - rx + 2, y + h, x - rx - 1, gy, 2) | line(x + rx - 2, y + h, x + rx + 1, gy, 2) | rect(x - rx + 1, y + h + 3, x + rx - 1, y + h + 3)
    fill(stand, 'C'); fill(cells(stand, lambda a, b: (a, b + 1) not in stand and b < gy - 1), 'K')
    barrel = rect(x - rx + .5, y, x + rx - .5, y + h) | ell(x, y + h, rx, 2.2)
    fill(barrel, 'R')
    for yy in (y + 2, y + h - 1):
        band = cells(barrel, lambda a, b: b == yy)
        fill(band, 'Y')
        fill(cells(band, lambda a, b: (a - int(x)) % 3 == 0), 'K')
    fill(edge(barrel), 'K')
    top = ell(x, y, rx, 2.3)
    fill(top, 'W'); fill(cells(top, lambda a, b: (a, b + 1) not in top), 'S'); fill(edge(top), 'K')
    return stand | barrel | top


def bachi(x0, y0, x1, y1):
    st = line(x0, y0, x1, y1, 2)
    fill(st, 'C')
    tip = ell(x1 + .5, y1 + .5, 1.7, 1.7)
    fill(tip, 'O'); fill(edge(tip), 'K')
    return st | tip
