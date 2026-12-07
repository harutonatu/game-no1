# 動物 × ふるまい：ひよこが なわとびを する（ぴょんと とびあがり、両方の はねを 横へ ひろげて もち手を にぎる。
#   なわは 頭の 毛の 上を 大きく まわる。目は にっこり、くちばしを あけて 元気に。足の下に 動きの線）。2026-12-07 に足した（組 G）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下（とんで JUMP マス 上に いる）。返り値：(頭, 胴体)。
# leg(x, by, dark) … ひよこの 足に 左右と 上の ふち K を つけた物（地面が O・C の 場所でも 足が 見えるように。組 G の 部品で 使う）。
from lib import *
import hiyoko, nawatobi

SHADOW = (0, 9, 1.2)
JUMP = 5


def leg(x, by, dark=False):
    m = hiyoko.leg(x, by, dark)
    ring = {(a + dx, b) for (a, b) in m for dx in (-1, 1)} | {(a, b - 1) for (a, b) in m}
    fill({p for p in ring if p not in m and p in ALL}, 'K')
    return m


def draw(cx, by, flip=False):
    begin()
    fy = by - JUMP                                  # とんでいる 足の下
    # 奥の はね（左の 下へ ひろげて もち手）・奥の足
    hiyoko.wing(cx - 7, fy - 12, cx - 17, fy - 8, 4.6, dark=True)
    leg(cx - 4, fy, dark=True)
    head, body = hiyoko.body_head(cx, fy, lift=3)
    leg(cx + 2, fy)
    hx, hy = cx + 3, fy - 24
    hiyoko.tuft(hx, hy)
    hiyoko.face(hx, hy, eyes='happy', beak='open')
    # 手前の はね（右の 下へ ひろげて もち手）
    hiyoko.wing(cx + 4, fy - 9, cx + 15, fy - 6, 4.6)
    nawatobi.draw(cx - 19, fy - 9, cx + 17, fy - 7, 2)
    end(flip, cx)
    # 動きの線（足の 下の 左右）
    o = 1 if flip else 0
    for (dx, dy) in ((-9, -3), (-8, -3), (7, -3), (8, -3), (-7, -1), (-6, -1), (5, -1), (6, -1)):
        put(cx + dx - o, by + dy - 1, 'W')
    return head, body
