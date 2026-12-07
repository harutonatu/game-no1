# 動物 × ふるまい：ひつじが たいこを たたく（立って、手前の手の ばちで たいこの かわを たたき、奥の手の ばちを
#   頭の上へ ふりあげる。口を あけて 元気に。たたいた所に ドンの線）。2026-12-07 に足した（組 K。分担 more3-split.md §5）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。たいこは 体の 前（右）に 置く。
from lib import *
import hitsuji, taiko

SHADOW = (7, 16, 1.6)


def bachi(x0, y0, x1, y1):
    """ばち（明るい 木の いろ Y・ふち K・先の たま R）。taiko.bachi（C）だと もりの 木の みき（C）や
    ひつじの 手（K）に うもれるので、この部品の 中だけで 明るい ばちを 描く（共通の taiko.py は 直さない）。"""
    st = line(x0, y0, x1, y1, 2.6)
    fill(st, 'Y'); fill(edge(st) - line(x0, y0, x1, y1), 'K')
    tip = ell(x1 + .5, y1 + .5, 1.8, 1.8)
    fill(tip, 'R'); fill(edge(tip), 'K')
    return st | tip


def draw(cx, by, flip=False):
    begin()
    # 奥の手（ばちを 頭の上へ ふりあげる）・奥の足
    hitsuji.limb(cx - 6, by - 19, cx - 11, by - 27, 3.2)
    bachi(cx - 11, by - 28, cx - 14, by - 37)
    hitsuji.limb(cx - 4, by - 9, cx - 4, by - 2, 3.4)
    # 体（もこもこ）
    body = hitsuji.wool(cx, by - 14, 9.5, 10.5)
    hitsuji.limb(cx + 3, by - 9, cx + 3, by - 2, 3.4)
    # 頭
    hx, hy = cx, by - 24
    head = hitsuji.face(hx, hy, eyes='happy', mouth='open', wool_m=body)
    # たいこ（体の 前）と 手前の手の ばち（かわを たたく）
    tx, ty = cx + 17, by - 15
    taiko.draw(tx, ty, by, 6.5, 8)
    hitsuji.limb(cx + 6, by - 15, cx + 9, by - 21, 3.2)
    bachi(cx + 9, by - 22, cx + 15, by - 18)
    end(flip, cx)
    s = -1 if flip else 1
    o = 1 if flip else 0
    X = lambda dx: cx + s * dx - o
    for (dx0, dy0, dx1, dy1) in ((14, -21, 13, -24), (17, -21, 18, -25), (20, -20, 22, -23)):
        fill(line(X(dx0), by + dy0, X(dx1), by + dy1), 'W')
    for (dx, dy) in ((-17, -36), (-17, -34), (-16, -32)):
        put(X(dx), by + dy, 'W')
    return head, body
