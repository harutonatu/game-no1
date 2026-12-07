# 動物 × ふるまい：かめが おえかきを する（立って、前の イーゼルの 画用紙に 筆で 絵を かく。奥の手に えのぐの パレット。
#   かいた絵は お日さま と 赤い 花 と 草。筆の 先に 赤い えのぐ）。2026-12-07 に足した（組 J）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 首と胴体)。イーゼルは 体の 前（右）。
from lib import *
import kame

SHADOW = (8, 18, 1.6)


def easel(ex, by, top):
    """イーゼル（足 C・ふち K）と 画用紙（W・かげ S・ふち K）。ex は まん中、top は 紙の 上。返り値：紙の 中の マス。"""
    legs = line(ex - 4, top + 6, ex - 8, by - 1, 3.2) | line(ex + 4, top + 6, ex + 8, by - 1, 3.2) | line(ex, top - 2, ex + 1, by - 1, 3)
    fill(legs, 'C'); fill(edge(legs), 'K')
    shelf = rect(ex - 9, top + 17, ex + 9, top + 18); fill(shelf, 'C'); fill(edge(shelf), 'K')
    pa = rect(ex - 7, top, ex + 7, top + 16)
    fill(pa, 'W'); fill(edge(pa), 'K')
    inn = pa - edge(pa)
    fill(cells(inn, lambda x, y: (x - 1, y) not in inn or (x, y + 1) not in inn), 'S')
    # かいた絵：お日さま（左上）・赤い 花（まん中）・草（下）
    sx, sy = ex - 3.5, top + 4
    fill(ell(sx, sy, 1.7, 1.7) & inn, 'Y')
    fill({(int(sx) + dx, int(sy) + dy) for (dx, dy) in ((3, 0), (0, 3), (-2, 0), (0, -2), (2, 2))} & inn, 'O')
    fx0, fy0 = ex + 2, top + 8
    fill(rect(fx0, fy0 + 2, fx0, top + 14) & inn, 'G')
    fill({(fx0 + 1, top + 12), (fx0 + 2, top + 11)} & inn, 'G')
    fill(ell(fx0 + .5, fy0 + .5, 2.6, 2.6) & inn, 'R'); put(fx0, fy0, 'Y')
    fill(cells(inn, lambda x, y: y >= top + 14), 'G')
    return inn


def palette(x, y):
    """えのぐの パレット（C・えのぐの 点 R B Y W G・ふち K）。x, y は まん中。"""
    m = ell(x, y, 5.4, 3.4)
    fill(m, 'C'); fill(edge(m), 'K')
    for (dx, dy, c) in ((-3, -1, 'R'), (-1, -2, 'S'), (1, -2, 'Y'), (3, -1, 'W'), (2, 1, 'G'), (-2, 1, 'V')):
        put(int(x + dx), int(y + dy), c)


def draw(cx, by, flip=False):
    begin()
    # 奥の手（パレットを もつ）
    kame.limb(cx - 4, by - 23, cx - 13, by - 27, 4, dark=True)
    palette(cx - 16, by - 30)
    kame.leg(cx - 2, by - 7, by, 5, dark=True)
    # イーゼル（体の 前）
    ex, top = cx + 21, by - 31
    easel(ex, by, top)
    # こうら・おなか
    sh = kame.shell(cx - 4, by - 16, 10, 12.5)
    bl = kame.belly(cx + 3, by - 15, 5.6, 9.5)
    body = sh | bl
    kame.leg(cx + 4, by - 6, by, 5)
    # 首と 頭（絵を 見て にっこり）
    hx, hy = cx + 6, by - 30
    neck = line(cx + 2, by - 22, cx + 4, by - 28, 7.6)
    kame.skin(neck)
    head = kame.head(hx, hy)
    kame.face(hx + 1, hy - 1, eyes='open', mouth='smile')
    # 手前の手（筆で 花を かく）と 筆（え C・ほさき K・先に 赤い えのぐ）
    kame.limb(cx + 5, by - 17, cx + 10, by - 21, 4.2)
    br = line(cx + 11, by - 22, cx + 16, by - 25)
    fill(br, 'C'); fill({(cx + 17, by - 26), (cx + 18, by - 26)}, 'K'); put(cx + 19, by - 26, 'R')
    end(flip, cx)
    return head, neck | body
