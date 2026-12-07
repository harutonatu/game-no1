# 動物 × ふるまい：ぺんぎんが たいこを たたく（立って、手前の手の ばちで 体の前の たいこの かわを たたき、奥の手の ばちを
#   ななめ上へ ふりあげる。にっこり 目を ほそめて 元気に。たたいた所に ドンの線）。2026-12-07 に足した（組 O。見本 kame_taiko.py と同じ形）。
#   ばちは 自分の bachi_k（taiko.bachi に ふち K を 足して 写した物）で 描く。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。たいこは 体の 前（右）に 置く。
from lib import *
import pengin, taiko

SHADOW = (7, 17, 1.6)


def bachi_k(x0, y0, x1, y1):
    """ばち（taiko.bachi を 写して、ぼうに ふち K を つけた物。もみじや 森の 色の上でも ぼうが 見えるように）。"""
    st = line(x0, y0, x1, y1, 2)
    fill(edge(line(x0, y0, x1, y1, 3.6)) - st, 'K')
    fill(st, 'C')
    tip = ell(x1 + .5, y1 + .5, 1.7, 1.7)
    fill(tip, 'O'); fill(edge(tip), 'K')
    return st | tip


def draw(cx, by, flip=False):
    begin()
    # 奥の手（ばちを ななめ上へ ふりあげる）
    pengin.flipper(cx - 7, by - 18, cx - 15, by - 27, 4.6)
    bachi_k(cx - 16, by - 29, cx - 20, by - 38)
    head, body = pengin.body_head(cx, by)
    hx, hy = cx + 1, by - 28
    pengin.face(hx, hy, head, look='happy', mouth='smile')
    pengin.foot(cx - 4, by - 1.5); pengin.foot(cx + 6, by - 1.2)
    # たいこ（体の 前）と 手前の手の ばち（かわを たたく）
    tx, ty = cx + 19, by - 12
    taiko.draw(tx, ty, by)
    pengin.flipper(cx + 7, by - 14, cx + 12, by - 17, 4.6)
    bachi_k(cx + 12, by - 18, cx + 16, by - 14)
    end(flip, cx)
    s = -1 if flip else 1
    o = 1 if flip else 0
    X = lambda dx: cx + s * dx - o
    for (dx0, dy0, dx1, dy1) in ((16, -17, 15, -20), (19, -17, 20, -21), (22, -16, 24, -19)):
        fill(line(X(dx0), by + dy0, X(dx1), by + dy1), 'W')
    for (dx, dy) in ((-23, -36), (-24, -34), (-24, -32)):
        put(X(dx), by + dy, 'W')
    return head, body
