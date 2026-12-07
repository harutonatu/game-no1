# 動物 × ふるまい：ひよこが おえかきを する（すわって、ひざの 画板に 画用紙。はねで クレヨンを 持って 絵を かく。
#   足もとに クレヨンの はこ）。組 H が 2026-12-07 に足した（分担 more3-split.md §5）。
# draw(cx, by, flip) … cx＝体のまん中、by＝おしりの下。返り値：(頭, 胴体)。
from lib import *
import hiyoko


def board(x0, y0, w=15, h=12):
    """画板（わく C・ふち K）に 画用紙 W。かいた絵：お日さま R・花 V と くき G・草の線 G。x0, y0 は 左上。"""
    fr = poly([(x0, y0 + 1), (x0 + w, y0), (x0 + w + 1, y0 + h), (x0 + 1, y0 + h + 1)])
    fill(fr, 'C'); fill(edge(fr), 'K')
    pa = poly([(x0 + 1.6, y0 + 2.3), (x0 + w - 1, y0 + 1.6), (x0 + w - .2, y0 + h - 1.1), (x0 + 2.4, y0 + h - .3)])
    fill(pa, 'W')
    sx, sy = x0 + w - 4, y0 + 4.5
    fill(ell(sx, sy, 1.8, 1.8), 'R')
    for (dx, dy) in ((-3, 0), (0, -3), (-2, 2), (2, 2)):
        if (int(sx + dx), int(sy + dy)) in pa: put(int(sx + dx), int(sy + dy), 'O')
    for fx0, fy0, c in ((x0 + 5, y0 + 6, 'V'), (x0 + 8, y0 + 8, 'B')):
        fill(rect(fx0, fy0 + 1, fx0, y0 + h - 2), 'G')
        fill({(fx0 - 1, fy0), (fx0 + 1, fy0), (fx0, fy0 - 1), (fx0, fy0 + 1)}, c); put(fx0, fy0, 'Y')
    fill({(x, y0 + h - 2) for x in range(int(x0 + 3), int(x0 + w - 1))} & pa, 'G')
    return fr


SHADOW = (2, 15, 1.6)


def draw(cx, by, flip=False):
    begin()
    hiyoko.leg(cx + 5, by, dark=True)
    head, body = hiyoko.body_head(cx, by, lift=1, lean=0)
    hx, hy = cx + 3, by - 22
    hiyoko.tuft(hx, hy)
    hiyoko.face(hx, hy, eyes='open', beak='close')
    # 下を 見る 目
    ex = hx + 1
    fill(rect(ex, hy - 3, ex + 2, hy), 'Y'); fill(rect(ex, hy - 1, ex + 2, hy + 1), 'K'); put(ex + 2, hy - 1, 'W')
    board(cx + 6, by - 14, 15, 12)
    # クレヨン（B。先は 画用紙の 上）を 持つ 手前の はね（画板の 左上に 先だけ かかる）
    cr = line(cx + 13, by - 7, cx + 11, by - 11, 2); fill(cr, 'B'); put(cx + 13, by - 6, 'B')
    hiyoko.wing(cx + 1, by - 16, cx + 10, by - 12, 4.6)
    # クレヨンの はこ（足もと うしろ）
    bx = cx - 19
    box = rect(bx, by - 5, bx + 6, by - 1); fill(box, 'Y'); fill(edge(box), 'K'); fill(rect(bx + 1, by - 3, bx + 5, by - 3), 'O')
    for k, c in enumerate('RGBV'):
        fill(rect(bx + 1 + k * 1.4, by - 8 + (k % 2), bx + 1 + k * 1.4, by - 5), c)
    end(flip, cx)
    return head, body
