# 動物 × ふるまい：ひよこが たいこを たたく（立って、手前の はねの ばちで 前の たいこの かわを たたき、奥の はねの ばちを
#   頭の うしろへ ふりあげる。くちばしを あけて 元気に。たたいた所に ドンの線）。2026-12-07 に足した（組 G）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。たいこは 体の 前（右）に 置く。
from lib import *
import hiyoko, taiko
from hiyoko_nawatobi import leg

SHADOW = (5, 15, 1.6)


def bachi_k(x0, y0, x1, y1):
    """ばち（ふち K つき。もみじや かべの 前でも 見えるように）。"""
    fill(line(x0, y0, x1, y1, 3.6), 'K')
    return taiko.bachi(x0, y0, x1, y1)


def draw(cx, by, flip=False):
    begin()
    # 奥の はね（ばちを 頭の うしろの 上へ ふりあげる）
    hiyoko.wing(cx - 6, by - 16, cx - 14, by - 24, 4.6, dark=True)
    bachi_k(cx - 14, by - 25, cx - 19, by - 34)
    leg(cx - 5, by, dark=True)
    head, body = hiyoko.body_head(cx - 2, by, lift=4)
    leg(cx + 1, by)
    hx, hy = cx + 1, by - 25
    hiyoko.tuft(hx, hy)
    hiyoko.face(hx, hy, eyes='open', beak='open')
    # たいこ（体の 前）と 手前の はねの ばち（かわを たたく）
    tx, ty = cx + 17, by - 16
    taiko.draw(tx, ty, by)
    hiyoko.wing(cx + 2, by - 14, cx + 9, by - 19, 4.8)
    taiko.bachi(cx + 9, by - 20, cx + 15, by - 18)
    end(flip, cx)
    s = -1 if flip else 1
    o = 1 if flip else 0
    X = lambda dx: cx + s * dx - o
    # ドンの線（たたいた所の 上に 3 本）と、ふりあげた ばちの 動きの線
    for (dx0, dy0, dx1, dy1) in ((14, -21, 13, -24), (17, -21, 18, -25), (20, -20, 22, -23)):
        fill(line(X(dx0), by + dy0, X(dx1), by + dy1), 'W')
    for (dx, dy) in ((-22, -33), (-23, -31), (-23, -29)):
        put(X(dx), by + dy, 'W')
    return head, body
