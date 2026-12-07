# 動物 × ふるまい：かえるが なわとびを する（足を 左右に ひらいて まげ、とびあがる。両手の もち手から なわが 頭の上を 大きく まわる。
#   足の下に 動きの線、地面には かげだけ）。2026-12-07 に足した（組 O。見本 hitsuji_nawatobi.py と同じ形）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下（とんで JUMP マス 上に いる）。返り値：(頭, 胴体)。
from lib import *
import kaeru, nawatobi

SHADOW = (0, 10, 1.2)
JUMP = 6


def draw(cx, by, flip=False):
    begin()
    fy = by - JUMP
    # 奥の手（左へ ひろげて もち手）
    kaeru.limb(cx - 5, fy - 15, cx - 13, fy - 13, 3.6, dark=True)
    # 奥の足（ひざを まげて うしろへ）
    kaeru.limb(cx - 3, fy - 7, cx - 10, fy - 6, 3.8, dark=True)   # もも（ひざを 外へ）
    kaeru.limb(cx - 10, fy - 6, cx - 8, fy - 2, 3.4, dark=True)   # すね
    kaeru.foot(cx - 10, fy, -1, dark=True, l=3.4)
    # 体
    body = ell(cx, fy - 13, 8.5, 9)
    kaeru.blob(body, spots=True)
    kaeru.belly(cx + 2, fy - 12, 5.5, 7, body)
    # 手前の足（ひざを 前へ まげる）
    kaeru.limb(cx + 3, fy - 7, cx + 10, fy - 6, 3.8)
    kaeru.limb(cx + 10, fy - 6, cx + 8, fy - 2, 3.4)
    kaeru.foot(cx + 10, fy, 1, l=3.4)
    # 頭 → 顔
    hx, hy = cx + 1, fy - 25
    head = kaeru.head(hx, hy)
    kaeru.face(hx, hy, eyes='open', mouth='grin')
    # 手前の手（右へ ひろげて もち手）
    kaeru.limb(cx + 6, fy - 15, cx + 13, fy - 13, 3.6)
    nawatobi.draw(cx - 15, fy - 14, cx + 15, fy - 14, 1)
    end(flip, cx)
    o = 1 if flip else 0
    for (dx, dy) in ((-12, -3), (-11, -3), (11, -3), (12, -3), (-9, -1), (-8, -1), (8, -1), (9, -1)):
        put(cx + dx - o, by + dy - 1, 'W')
    return head, body
