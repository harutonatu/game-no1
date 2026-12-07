# 動物 × ふるまい：いぬが なわとびを する（2 本足で とびあがり、足を まげる。両手を ひろげた もち手から なわが 頭の上を
#   大きく まわる。たれ耳・あかい首輪・しっぽは ぴん。足の下に 動きの線、地面には かげだけ）。
#   2026-12-07 に足した（組 N。分担 docs/plans/amai-parts/more3-split.md §5。形は 見本 hitsuji_nawatobi と そろえる）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下（とんで JUMP マス 上に いる）。返り値：(頭, 胴体)。
from lib import *
import inu, nawatobi

SHADOW = (0, 8, 1.2)
JUMP = 5


def draw(cx, by, flip=False):
    begin()
    fy = by - JUMP                                  # とんでいる 足の下
    inu.tail(cx - 10, fy - 15, -35)
    # 奥の足（まげて うしろへ）・奥の手（左へ ひろげて もち手）
    inu.limb(cx - 4, fy - 7, cx - 6, fy - 2, 4.4)
    inu.limb(cx - 6, fy - 14, cx - 13, fy - 12, 4)
    body = inu.body(cx, fy - 11, 8.5, 8.5)
    # 手前の足（ひざを 前へ まげる）
    inu.limb(cx + 4, fy - 7, cx + 6, fy - 2, 4.4)
    # 頭（体の 上。少し 右）・たれ耳・首輪
    hx, hy = cx + 1, fy - 24
    head = inu.head(hx, hy, look=1, eyes='happy', mouth='open')
    inu.ear(hx - 9, hy - .5, 22, 3.4, 6.8)
    inu.collar(hx - 1, hy + 8.3, 7, head)
    # 手前の手（右へ ひろげて もち手）
    inu.limb(cx + 7, fy - 14, cx + 14, fy - 12, 4)
    nawatobi.draw(cx - 14, fy - 13, cx + 15, fy - 13, 1)
    end(flip, cx)
    # 動きの線（足の 下の 左右）
    o = 1 if flip else 0
    for (dx, dy) in ((-9, -3), (-8, -3), (8, -3), (9, -3), (-7, -1), (-6, -1), (6, -1), (7, -1)):
        put(cx + dx - o, by + dy - 1, 'W')
    return head, body
