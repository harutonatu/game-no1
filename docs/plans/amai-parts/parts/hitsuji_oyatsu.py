# 動物 × ふるまい：ひつじが おやつを たべる（すわって、ソフトクリームを 口へ。おしりの よこの おさらに チョコの ケーキ。口は あけて ぱくり）。
#   2026-12-07 に足した（組 L。計画書 docs/plans/amai-more3.md §2.3）。ソフトクリームは buta_oyatsu.py の icecream を そのまま使う。
# draw(cx, by, flip) … cx＝体のまん中、by＝おしりの下。返り値：(頭, 胴体)。
from lib import *
import hitsuji
from buta_oyatsu import icecream

SHADOW = (2, 15, 1.6)


def cake(x, y):
    """おさら（W・かげ S）に チョコの ケーキ 1 切れ（スポンジ C・あいだの クリーム W と いちご R・上に クリーム W と いちご R と はっぱ G）。
    x, y は おさらの まん中。"""
    pl = ell(x, y, 7.5, 1.8); shape(pl, 'W', sh='S', sw=1)
    sp = poly([(x - 5, y - 1), (x + 5.5, y - 1), (x + 5.5, y - 8), (x - 5, y - 4.5)])
    fill(sp, 'C')
    fill(cells(sp, lambda xx, yy: yy == y - 4), 'W')
    for xx in range(int(x - 3), int(x + 5), 3):
        if (xx, y - 4) in sp: put(xx, y - 4, 'R')
    fill(cells(sp, lambda xx, yy: (xx, yy - 1) not in sp), 'W')   # 上の クリーム
    fill(cells(sp, lambda xx, yy: (xx - 1, yy) not in sp and yy > y - 4), 'K')   # 切り口の かげ
    fill(edge(sp), 'K')
    st = ell(x + 3.5, y - 9.5, 1.7, 1.5); fill(st, 'R'); fill(edge(st), 'K'); put(x + 3, y - 10, 'W'); fill({(x + 4, y - 11), (x + 5, y - 12), (x + 3, y - 12)}, 'G')
    return pl | sp


def draw(cx, by, flip=False):
    begin()
    # 奥の足（前へ のばす）
    hitsuji.limb(cx + 2, by - 4, cx + 10, by - 2, 3.4)
    body = hitsuji.wool(cx, by - 11, 11, 10.5)
    # 手前の足（前へ のばす）
    hitsuji.limb(cx + 4, by - 3, cx + 13, by - 2, 3.4)
    hx, hy = cx + 2, by - 22
    head = hitsuji.face(hx, hy, eyes='happy', mouth='open', wool_m=body)
    # 手前の手（コーンを にぎる）→ ソフトクリーム（口の 前）
    hitsuji.limb(cx + 4, by - 12, cx + 10, by - 9, 3.2)
    icecream(cx + 13, by - 7)
    # おしりの よこの おさら と チョコの ケーキ（もう 1 つの おやつ）
    cake(cx - 15, by - 2)
    end(flip, cx)
    return head, body
