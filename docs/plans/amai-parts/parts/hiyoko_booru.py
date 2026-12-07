# 動物 × ふるまい：ひよこが ボールで あそぶ（奥の足で 立ち、手前の足を 前へ のばして ゴムまりを ぽんと ける。足の ゆびが
#   ボールに ふれる。両方の はねを 上へ ひろげて うれしそう。ボールの 前に 動きの線）。2026-12-07 に足した（組 G）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。ボールは 体の 前（右）の 足もと。
from lib import *
import lib, hiyoko
from hiyoko_nawatobi import leg

SHADOW = (5, 15, 1.6)


def ball(cx, cy, r=6.2):
    """ゴムまり（上 R・下 B、まん中に W の おび。かげ 左下〔R→C・B→V・W→S〕・光 W・ふち K）。返り値：ボールの マス。"""
    m = ell(cx, cy, r, r)
    for (x, y) in m:
        dy = y + .5 - cy
        put(x, y, 'W' if abs(dy) < 1.4 else ('R' if dy < 0 else 'B'))
    sh = cells(m, lambda x, y: (x - 1, y) not in m or (x, y + 1) not in m)
    for (x, y) in sh:
        put(x, y, {'R': 'C', 'B': 'V', 'W': 'S'}[at(x, y)])
    fill(edge(m), 'K')
    fill({(int(cx + 2), int(cy - 4)), (int(cx + 3), int(cy - 4)), (int(cx + 3), int(cy - 3))} & m, 'W')
    return m


def kick_leg(x0, y0, x1, y1):
    """前へ のばした 足（O・太さ 3・ふち K）と 前へ ひらいた ゆび。x1, y1 は 足首。"""
    lg = line(x0, y0, x1, y1, 3)
    toes = {(x1 + 1, y1 - 1), (x1 + 2, y1 - 1), (x1 + 1, y1), (x1 + 2, y1), (x1 + 3, y1), (x1 + 1, y1 + 1), (x1 + 2, y1 + 1)}
    m = lg | toes
    ring = {(a + dx, b + dy) for (a, b) in m for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))} - m
    fill(ring, 'K')
    fill(m, 'O')
    fill(cells(m, lambda a, b: (a, b + 1) not in m), 'C')
    return m


def draw(cx, by, flip=False):
    begin()
    # 奥の はね（うしろの 上へ ひろげる）・立つ 奥の足
    hiyoko.wing(cx - 7, by - 15, cx - 15, by - 22, 4.6, dark=True)
    leg(cx - 3, by, dark=True)
    # ボール（足もとの 前）→ けった 手前の足（ゆびが ボールに ふれる）
    bx, bcy = cx + 20, by - 7
    ball(bx, bcy, 6.4)
    head, body = hiyoko.body_head(cx, by, lift=4)
    kick_leg(cx + 3, by - 6, cx + 10, by - 6)
    hx, hy = cx + 3, by - 25
    hiyoko.tuft(hx, hy)
    hiyoko.face(hx, hy, eyes='open', beak='open')
    # 手前の はね（前の 上へ ひろげる）
    hiyoko.wing(cx + 2, by - 14, cx + 9, by - 21, 4.8)
    end(flip, cx)
    s = -1 if flip else 1
    sh = 1 if flip else 0
    X = lambda dx: cx + s * dx - sh

    def mark(pts):
        under = {at(X(dx), by + dy) for dx, dy in pts}
        c = next(c for c in ('W', 'K', 'B') if c not in under)
        for dx, dy in pts:
            put(X(dx), by + dy, c)
    # 当たった しるし（足の ゆびの 上と 下）と、ボールの 前の 動きの線
    mark(((13, -10), (12, -11)))
    mark(((13, -3), (12, -2)))
    for (dx, dy, n) in ((28, -11, 3), (29, -7, 3), (28, -3, 3)):
        mark(tuple((dx + i, dy) for i in range(n)))
    return head, body
