# 小物：なわとび（なわ と もち手）。2026-12-07 に足した（計画書 docs/plans/amai-more3.md §2.2）。
# draw(lx, ly, rx_, ry_, top) … 左の もち手 lx, ly と 右の もち手 rx_, ry_ を むすぶ、頭の上を まわる 大きな なわ（B・太さ 2）。
#   top は なわの いちばん上の y。もち手は R（ふち K）。返り値：描いたマス。
from lib import *


def draw(lx, ly, rx_, ry_, top, c='B'):
    cx = (lx + rx_) / 2; cy = (ly + ry_) / 2
    a = (rx_ - lx) / 2; b = cy - top
    rope = set()
    for k in range(0, 181):
        t = math.radians(180 + k)
        x = cx + a * math.cos(t); y = cy + b * math.sin(t)
        rope |= {(int(x), int(y)), (int(x + .5), int(y)), (int(x), int(y + .5))}
    rope = {p for p in rope if p in ALL}
    fill(rope, c)
    hand = set()
    for (x, y) in ((lx, ly), (rx_, ry_)):
        h = rect(x - 1, y, x + 1, y + 4)
        fill(h, 'R'); fill(cells(h, lambda a_, b_: a_ == x - 1 or b_ == y + 4), 'K')
        hand |= h
    return rope | hand
