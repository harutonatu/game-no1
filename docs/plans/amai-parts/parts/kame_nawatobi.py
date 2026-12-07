# 動物 × ふるまい：かめが なわとびを する（とびあがって 足を まげ、両手を ひろげて もち手を にぎる。なわは 頭の上を
#   大きく まわる。口を あけて 元気に。足の下に 動きの線、地面には かげだけ）。2026-12-07 に足した（組 I）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下（とんで JUMP マス 上に いる）。返り値：(頭, 胴体)。
from lib import *
import kame, nawatobi

SHADOW = (2, 10, 1.2)
JUMP = 5


def draw(cx, by, flip=False):
    begin()
    fy = by - JUMP
    # 奥の手（うしろへ ひろげて もち手）・奥の足（まげて うしろへ）
    kame.limb(cx - 6, fy - 20, cx - 18, fy - 16, 3.8, dark=True)
    kame.limb(cx - 3, fy - 8, cx - 6, fy - 2, 4.6, dark=True)
    # こうら・おなか
    sh = kame.shell(cx - 4, fy - 16, 10, 12.5)
    bl = kame.belly(cx + 3, fy - 15, 5.6, 9.5)
    body = sh | bl
    # 手前の足（ひざを 前へ まげる）
    kame.limb(cx + 3, fy - 7, cx + 6, fy - 2, 4.8)
    # 首と 頭
    hx, hy = cx + 6, fy - 29
    neck = line(cx + 1, fy - 21, cx + 4, fy - 27, 7.6)
    kame.skin(neck)
    head = kame.head(hx, hy)
    kame.face(hx + 1, hy - 1, eyes='happy', mouth='open')
    # 手前の手（前へ ひろげて もち手）
    kame.limb(cx + 6, fy - 17, cx + 17, fy - 14, 4.2)
    nawatobi.draw(cx - 19, fy - 16, cx + 18, fy - 14, 1)
    end(flip, cx)
    o = 1 if flip else 0
    for (dx, dy) in ((-9, -3), (-8, -3), (9, -3), (10, -3), (-7, -1), (-6, -1), (7, -1), (8, -1)):
        put(cx + dx - o, by + dy - 1, 'W')
    return head, neck | body
