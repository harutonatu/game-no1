# 動物 × ふるまい：ひつじが ボールで あそぶ（かた足で 立ち、手前の足で ボールを ぽんと ける。ひづめが ボールに ふれる。
#   両手を ひろげて うれしそう。当たった しるしと 動きの線）。2026-12-07 に足した（組 L）。ボールは buta_booru.py の ball を使う。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。
from lib import *
import hitsuji
from buta_booru import ball

SHADOW = (5, 15, 1.6)


def draw(cx, by, flip=False):
    begin()
    # 奥の手（うしろの上へ ひろげる）・立つ 奥の足
    hitsuji.limb(cx - 7, by - 19, cx - 14, by - 24, 3.2)
    hitsuji.limb(cx - 2, by - 8, cx - 2, by - 2, 3.6)
    body = hitsuji.wool(cx, by - 15, 10.5, 11)
    hx, hy = cx + 1, by - 24
    head = hitsuji.face(hx, hy, eyes='happy', mouth='open', wool_m=body)
    # ボール（足もと。手前の足の先が ふれる）
    ball(cx + 19, by - 7.5, 7)
    # 手前の足（前へ のばして けった ところ）
    hitsuji.limb(cx + 4, by - 8, cx + 11, by - 7, 3.6)
    # 手前の手（うしろの下へ のばして つりあいを とる）
    hitsuji.limb(cx - 4, by - 13, cx - 13, by - 9, 3.2)
    end(flip, cx)
    s = -1 if flip else 1
    sh = 1 if flip else 0
    X = lambda dx: cx + s * dx - sh

    def mark(pts):
        under = {at(X(dx), by + dy) for dx, dy in pts}
        c = next(c for c in ('W', 'K', 'Y') if c not in under)
        for dx, dy in pts:
            put(X(dx), by + dy, c)
    mark(((11, -12), (10, -13), (9, -14)))
    mark(((11, -3), (10, -2), (9, -1)))
    for (dx, dy, n) in ((28, -12, 3), (29, -8, 4), (28, -4, 3)):
        mark(tuple((dx + i, dy) for i in range(n)))
    sparkle(X(23), by - 19, 'Y')
    return head, body
