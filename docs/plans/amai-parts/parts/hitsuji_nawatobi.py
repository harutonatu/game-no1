# 動物 × ふるまい：ひつじが なわとびを する（2 本足で とびあがり、足を まげる。両手の もち手から なわが 頭の上を 大きく まわる。
#   足の下に 動きの線、地面には かげだけ）。2026-12-07 に足した（見本）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下（とんで 4 マス 上に いる）。返り値：(頭, 胴体)。
from lib import *
import hitsuji, nawatobi

SHADOW = (0, 8, 1.2)
JUMP = 6


def draw(cx, by, flip=False):
    begin()
    fy = by - JUMP                                  # とんでいる 足の下
    # 奥の足（まげて うしろへ）・奥の手（左へ ひろげて もち手）
    hitsuji.limb(cx - 4, fy - 8, cx - 5, fy - 2, 3.4)
    hitsuji.limb(cx - 8, fy - 11, cx - 14, fy - 10, 3.2)
    # 体（もこもこ）
    body = hitsuji.wool(cx, fy - 15, 10.5, 11)
    # 手前の足（ひざを 前へ まげる）
    hitsuji.limb(cx + 4, fy - 8, cx + 5, fy - 2, 3.4)
    # 頭（体の 前の 上。少し 右）
    hx, hy = cx + 1, fy - 23
    head = hitsuji.face(hx, hy, eyes='happy', mouth='open', wool_m=body)
    # 手前の手（右へ ひろげて もち手）
    hitsuji.limb(cx + 8, fy - 11, cx + 14, fy - 10, 3.2)
    nawatobi.draw(cx - 15, fy - 11, cx + 15, fy - 11, 1)
    end(flip, cx)
    # 動きの線（足の 下の 左右）
    o = 1 if flip else 0
    for (dx, dy) in ((-9, -3), (-8, -3), (8, -3), (9, -3), (-7, -1), (-6, -1), (6, -1), (7, -1)):
        put(cx + dx - o, by + dy - 1, 'W')
    return head, body
