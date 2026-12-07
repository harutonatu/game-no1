# 小物：しゃぼんだま（ストロー と まるい あわ）。2026-12-07 に足した（計画書 docs/plans/amai-more3.md §2.2）。
# straw(x0, y0, x1, y1) … 口（x0, y0）から 先（x1, y1）への ストロー（W に R の しま。太さ 2）。
# bubble(cx, cy, r, c) … あわ（わの線 c。中は 下の絵が すける。左上に 光 W・右下に P の 光）。
# draw(x, y, s) … 口 x, y から 向き s（1＝右）へ ストローと、先に ふくらむ あわ・とんでいく あわ 4 つ。返り値：描いたマス。
from lib import *


def straw(x0, y0, x1, y1):
    m = line(x0, y0, x1, y1, 2.2)
    fill(m, 'W')
    fill(cells(m, lambda x, y: (x + y) // 2 % 2 == 0), 'R')
    return m


def bubble(cx, cy, r, c='W'):
    out = ell(cx, cy, r, r)
    ring = out - ell(cx, cy, r - 1.05, r - 1.05)
    fill(ring, c)
    if r >= 2.5:
        put(int(cx - r * .45), int(cy - r * .45), 'W')
        put(int(cx + r * .35), int(cy + r * .35), 'P')
    return ring


def draw(x, y, s=1, fly=((3, -10, 3.4), (11, -14, 4.4), (6, -21, 2.8), (14, -24, 2.2))):
    """fly＝とんでいく あわ（ストローの先からの ずれ dx・dy と 半径）。"""
    m = straw(x, y, x + s * 5, y + 1.5)
    tip = (x + s * 5, y + 1.5)
    m |= bubble(tip[0] + s * 4, tip[1] + .3, 4.2)              # ふくらんでいる あわ
    for (dx, dy, r) in fly:
        m |= bubble(tip[0] + s * dx, tip[1] + dy, r)
    return m
