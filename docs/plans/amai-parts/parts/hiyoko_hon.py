# 動物 × ふるまい：ひよこが ほんを よむ（すわって、ひらいた本を 両方の はねで 持ち、下を 見る。足もとに つんだ 本）。
#   組 H が 2026-12-07 に足した（分担 docs/plans/amai-parts/more3-split.md §5）。
# draw(cx, by, flip) … cx＝体のまん中、by＝おしりの下。返り値：(頭, 胴体)。
from lib import *
import hiyoko, hon

SHADOW = (2, 15, 1.6)


def books(x, by):
    """よこに つんだ 本 2 さつ（下 G・上 B。ページの はし W）。x は まん中。"""
    for (dy, w, c, ox) in ((0, 5, 'G', 0), (4, 4, 'B', 1)):
        b = rect(x - w + ox, by - 5 - dy, x + w + ox, by - 1 - dy)
        fill(b, 'W'); fill(cells(b, lambda xx, yy: yy in (by - 5 - dy, by - 4 - dy, by - 1 - dy) or xx <= x - w + ox + 1), c)
        fill({(xx, by - 3 - dy) for xx in range(x - w + ox + 3, x + w + ox, 2)}, 'S')
        fill(edge(b), 'K')


def draw(cx, by, flip=False):
    begin()
    books(cx - 16, by)
    hiyoko.leg(cx + 6, by, dark=True)
    head, body = hiyoko.body_head(cx, by, lift=1, lean=1)
    hiyoko.leg(cx + 9, by)
    hx, hy = cx + 4, by - 22
    hiyoko.tuft(hx, hy)
    hiyoko.face(hx, hy, eyes='open', beak='close')
    # 下を 見る 目（黒目を 下へ ずらす）
    ex = hx + 1
    fill(rect(ex, hy - 3, ex + 2, hy - 3), 'Y'); fill(rect(ex, hy - 2, ex + 2, hy + 1), 'K'); put(ex + 2, hy - 2, 'W')
    # 本（胸の 前）と 持つ はね
    hiyoko.wing(cx + 2, by - 15, cx + 12, by - 10, 4.6)
    hon.draw(cx + 11, by - 10, w=7, h=5, cover='R', tilt=1)
    tip = ell(cx + 20, by - 9.5, 2.3, 2.6); hiyoko.blob(tip)
    end(flip, cx)
    return head, body
