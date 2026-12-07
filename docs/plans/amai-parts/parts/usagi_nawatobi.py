# 動物 × ふるまい：うさぎが なわとびを する（2 本足で ぴょんと とびあがり、足を まげて そろえる。両手を 下へ ひろげた
#   もち手から なわが 足の 下を くぐる〔なわが 下に きた ところ〕。長い耳は 左右へ ひらく。足の下の 左右に 動きの線）。
#   2026-12-07 に足した（組 N。分担 docs/plans/amai-parts/more3-split.md §5）。うさぎは 耳が 長く、頭の上に なわを
#   まわす 場所が ないので、なわは 足の下に 描いた（小物 nawatobi.draw は 上の半分だけなので、下の半分を ここに 写した）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下（とんで JUMP マス 上に いる）。返り値：(頭, 胴体)。
from lib import *
import usagi

SHADOW = (0, 8, 1.2)
JUMP = 6


def rope_under(lx, ly, rx_, ry_, bottom, c='B'):
    """左の もち手 lx, ly と 右の もち手 rx_, ry_（もち手の 上の はし）を むすび、足の下 bottom まで さがる なわ（太さ 2）と
    もち手（R・ふち K。下へ さがる）。nawatobi.draw の 下の半分。返り値：描いたマス。"""
    cx = (lx + rx_) / 2; cy = (ly + ry_) / 2 + 4
    a = (rx_ - lx) / 2; b = bottom - cy
    rope = set()
    for k in range(0, 181):
        t = math.radians(k)
        x = cx + a * math.cos(t); y = cy + b * math.sin(t)
        rope |= {(int(x), int(y)), (int(x + .5), int(y)), (int(x), int(y - .5))}
    rope = {p for p in rope if p in ALL}
    fill(rope, c)
    hand = set()
    for (x, y) in ((lx, ly), (rx_, ry_)):
        h = rect(x - 1, y, x + 1, y + 4)
        fill(h, 'R'); fill(cells(h, lambda a_, b_: a_ == x - 1 or b_ == y + 4), 'K')
        hand |= h
    return rope | hand


def draw(cx, by, flip=False):
    begin()
    fy = by - JUMP                                  # とんでいる 足の下
    hx, hy = cx + 1, fy - 20
    usagi.ears(hx, hy, (-26, 22), 6.6)
    usagi.tail(cx - 8, fy - 7)
    # 奥の手（左下へ ひろげて もち手）
    usagi.limb(cx - 5, fy - 13, cx - 12, fy - 9, 4)
    # 足（ひざを まげて そろえる）
    usagi.limb(cx - 3, fy - 6, cx - 5, fy - 3, 4.6)
    usagi.limb(cx + 4, fy - 6, cx + 5, fy - 3, 4.6)
    body = usagi.body(cx, fy - 10, 7.5, 8)
    usagi.foot(cx - 4.5, fy - 1.6, 3.8, 2); usagi.foot(cx + 6, fy - 1.6, 3.8, 2)
    head = usagi.head(hx, hy, look=1, eyes='happy', mouth='open')
    # 手前の手（右下へ ひろげて もち手）
    usagi.limb(cx + 5, fy - 13, cx + 13, fy - 9, 4)
    rope_under(cx - 13, fy - 9, cx + 14, fy - 9, by)
    end(flip, cx)
    # 動きの線（足の 下の 左右。なわの 外）
    o = 1 if flip else 0
    for (dx, dy) in ((-18, -9), (-17, -9), (17, -9), (18, -9), (-17, -6), (-16, -6), (16, -6), (17, -6)):
        put(cx + dx - o, by + dy, 'W')
    return head, body
