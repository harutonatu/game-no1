# 動物：ひよこ（Y のまるい体。かげ O・光 W。くちばしと足 O〔かげ C〕・頭の上の 3 本の毛・ほっぺ P）。右むきで描く。
# 2026-12-07 に足した（計画書 docs/plans/amai-more3.md §2.2。見本 3 枚）。黄色い動物は今までいない。
from lib import *


def blob(m, dark=False):
    """きいろい体：ぬって、左下に O の かげ（dark なら 2 マス）、ふち K。"""
    shape(m, 'Y', sh='O', sw=3 if dark else 2)


def body_head(cx, by, lift=0, lean=0):
    """体（よこに まるい）と頭（体の 前の上）。うしろに 小さな しっぽ。lift＝体を 持ち上げる、lean＝頭を 前へ ずらす。
    返り値 (head, body)。"""
    body = ell(cx - 1, by - 9 - lift, 10, 7.6) | poly([(cx - 9, by - 12 - lift), (cx - 14.5, by - 17 - lift), (cx - 6, by - 15 - lift)])
    hx, hy = cx + 3 + lean, by - 21 - lift
    head = ell(hx, hy, 9, 8.2)
    m = body | head
    blob(m)
    # 頭の 左上に 光（W。小さな まとまり）
    fill(cells(ell(hx - 3, hy - 5, 2.6, 1.3) & m, lambda x, y: (x, y) not in edge(m)), 'W')
    return head, body


def tuft(hx, hy):
    """頭の上の 3 本の毛（Y・ふち K）。hx, hy は頭の まん中。"""
    m = set()
    for (dx, h, ang) in ((-1, 3.6, -30), (1.5, 4.4, 15)):
        m |= ell(hx + dx, hy - 6.5 - h * .5, 1.5, h * .6, ang)
    m -= ell(hx, hy, 8, 7.4)
    shape(m, 'Y', o='K')
    return m


def face(hx, hy, eyes='open', beak='open'):
    """目・ほっぺ・くちばし（右へ）。eyes：open・happy・closed。beak：open（ひらく）・blow（すぼめて前へ）・close。"""
    ex = hx + 1
    if eyes == 'open':
        fill(rect(ex, hy - 3, ex + 2, hy), 'K'); put(ex + 2, hy - 3, 'W'); put(ex + 1, hy - 3, 'W')
    elif eyes == 'happy':
        fill({(ex - 1, hy - 1), (ex, hy - 2), (ex + 1, hy - 2), (ex + 2, hy - 1), (ex - 1, hy), (ex + 2, hy)}, 'K')
    else:
        fill({(ex - 1, hy - 1), (ex, hy), (ex + 1, hy), (ex + 2, hy - 1)}, 'K')
    fill({(hx - 3, hy + 2), (hx - 2, hy + 2), (hx - 4, hy + 3), (hx - 3, hy + 3), (hx - 2, hy + 3)}, 'P')
    bx = hx + 7
    if beak == 'blow':
        bk = poly([(bx - 1.5, hy - 1.5), (bx + 4.5, hy - .5), (bx + 5.5, hy + 2), (bx + 4.5, hy + 4.5), (bx - 1.5, hy + 5.5)])
        shape(bk, 'O', sh='C', sw=1)
    elif beak == 'open':
        up = poly([(bx - 1, hy - 1), (bx + 6, hy + 1.2), (bx - 1, hy + 2.5)])
        lo = poly([(bx - 1, hy + 2.6), (bx + 4.5, hy + 3.3), (bx - 1, hy + 5)])
        fill(rect(bx - 1, hy + 2, bx + 2, hy + 3), 'R')
        shape(up, 'O', sh='C', sw=1); shape(lo, 'O', sh='C', sw=1)
    else:
        bk = poly([(bx - 1, hy - 1), (bx + 6, hy + 1.6), (bx - 1, hy + 4)])
        shape(bk, 'O', sh='C', sw=1)


def wing(x0, y0, x1, y1, w=5.4, dark=False):
    """はね（まるい 木の葉の形。先に 2 つの きざみ）。x0, y0 は つけね、x1, y1 は 先。"""
    ang = math.degrees(math.atan2(y1 - y0, x1 - x0))
    L = math.hypot(x1 - x0, y1 - y0)
    m = ell((x0 + x1) / 2, (y0 + y1) / 2, L / 2 + 1.2, w / 2, ang)
    ca, sa = (x1 - x0) / L, (y1 - y0) / L
    for k in (-1, 1):   # 先の きざみ（はねの 羽の 先）
        m.discard((int(round(x1 - ca * 1.5 - sa * k * 1.2 - .5)), int(round(y1 - sa * 1.5 + ca * k * 1.2 - .5))))
    blob(m, dark=dark)
    return m


def leg(x, by, dark=False):
    """みじかい足（O・太さ 3）と 前へ ひらいた 3 本の ゆび。x は足の まん中、by は足の下。"""
    lg = rect(x - 1, by - 8, x + 1, by - 1)
    toes = rect(x - 2, by - 1, x + 4, by - 1) | {(x + 4, by - 2), (x - 2, by - 2)} | rect(x - 1, by - 2, x + 2, by - 2)
    m = lg | toes
    fill(m, 'C' if dark else 'O')
    fill(cells(lg, lambda a, b: a == x - 1), 'C')
    fill(cells(m, lambda a, b: (a, b + 1) not in m and b == by - 1), 'C')
    return m
