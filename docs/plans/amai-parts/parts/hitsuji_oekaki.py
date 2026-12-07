# 動物 × ふるまい：ひつじが おえかきを する（すわって、ひざの 画板に 画用紙。クレヨンで 絵を かく。足もとに クレヨンの はこ）。
#   2026-12-07 に足した（組 L）。画板と クレヨンは buta_oekaki.py の board・crayon を使う。
# draw(cx, by, flip) … cx＝体のまん中、by＝おしりの下。返り値：(頭, 胴体)。
from lib import *
import hitsuji
from buta_oekaki import board, crayon

SHADOW = (2, 15, 1.6)


def draw(cx, by, flip=False):
    begin()
    hitsuji.limb(cx + 2, by - 4, cx + 11, by - 2, 3.4)
    body = hitsuji.wool(cx, by - 11, 11, 10.5)
    hitsuji.limb(cx + 4, by - 3, cx + 13, by - 2, 3.4)
    hx, hy = cx + 1, by - 22
    head = hitsuji.face(hx, hy, eyes='happy', mouth='smile', wool_m=body)
    # 下を 見る目（face の 目を けして 下目に）
    for ex in (hx - 3, hx + 2):
        fill(rect(ex - 1, hy - 1, ex + 2, hy), 'C'); fill(rect(ex, hy, ex + 1, hy), 'K')
    # 画板（ひざの上）と クレヨンを 持つ 手前の手
    hitsuji.limb(cx + 4, by - 13, cx + 9, by - 11, 3.2)
    board(cx + 4, by - 20, 16, 13)
    cr = line(cx + 15.5, by - 11.5, cx + 12, by - 15.5, 2); fill(cr, 'R'); fill(edge(cr) & line(cx + 16.5, by - 10.5, cx + 13.5, by - 13.5), 'K')
    put(cx + 11, by - 16, 'R'); put(cx + 10, by - 17, 'R')
    h = ell(cx + 16.5, by - 10.5, 2, 2); fill(h, 'C'); fill(edge(h), 'K')
    # 足もとの クレヨンの はこ（Y・ふち K）と クレヨン
    bx = cx - 20
    box = rect(bx, by - 5, bx + 6, by - 1); fill(box, 'Y'); fill(edge(box), 'K'); fill(rect(bx + 1, by - 3, bx + 5, by - 3), 'O')
    for k, c in enumerate('RGBV'):
        fill(rect(bx + 1 + k * 1.4, by - 8 + (k % 2), bx + 1 + k * 1.4, by - 5), c)
    crayon(bx + 8, by - 1, 'R')
    end(flip, cx)
    return head, body
