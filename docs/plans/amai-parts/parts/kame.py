# 動物：かめ（こうら D〔六角の もよう G・ふち O〕＋ 頭と手足 Y〔かげ O〕・おなかの いた O〔すじ C〕）。立って、右むきで描く。
# 2026-12-07 に足した（計画書 docs/plans/amai-more3.md §2.2。見本 3 枚）。かえる（G の体・頭の上の目）と 色と形が ちがう。
from lib import *


def skin(m, dark=False):
    """頭と手足（Y・左下に O の かげ・ふち K）。"""
    shape(m, 'Y', sh='O', sw=2 if dark else 1)


def shell(cx, cy, rx=9, ry=12):
    """せなかの こうら（D。六角の もよう G・まわりの ふち O・ふち K）。cx, cy は こうらの まん中。返り値：こうらの マス。"""
    m = ell(cx, cy, rx, ry)
    fill(m, 'D')
    rim = cells(m, lambda x, y: any((x + dx, y + dy) not in m for dx, dy in ((2, 0), (-2, 0), (0, 2), (0, -2))))
    fill(rim, 'O')
    for (dx, dy) in ((-2, -6), (-3, 0), (-2, 6), (3, -3), (3, 3)):
        hexa = poly([(cx + dx - 1.6, cy + dy - 2.2), (cx + dx + 1.6, cy + dy - 2.2), (cx + dx + 2.8, cy + dy),
                     (cx + dx + 1.6, cy + dy + 2.2), (cx + dx - 1.6, cy + dy + 2.2), (cx + dx - 2.8, cy + dy)])
        fill((hexa & m) - rim, 'G')
    fill(edge(m), 'K')
    return m


def belly(cx, cy, rx=7, ry=10.5):
    """おなかの いた（O・たての まん中と よこの すじ C・ふち K。頭と手足の Y と 見分ける）。返り値：マス。"""
    m = ell(cx, cy, rx, ry)
    fill(m, 'O')
    for dy in (-4, 0, 4):
        fill(cells(m, lambda x, y: y == int(cy + dy) and (x, y) not in edge(m)), 'C')
    fill(edge(m), 'K')
    return m


def head(hx, hy, rx=7, ry=5.2):
    """よこに 長い 頭（前が すこし まるく 大きい）。"""
    m = ell(hx, hy, rx, ry) | ell(hx + 2.5, hy + .5, rx - 2, ry + .3)
    skin(m)
    fill(cells(ell(hx + 1, hy - 3, 2.4, 1) & m, lambda x, y: (x, y) not in edge(m)), 'W')
    return m


def face(hx, hy, eyes='open', mouth='smile'):
    """目・口・ほっぺ。eyes：open・happy。mouth：smile・open。"""
    ex = hx + 2
    if eyes == 'happy':
        fill({(ex - 1, hy), (ex, hy - 1), (ex + 1, hy - 1), (ex + 2, hy), (ex - 1, hy + 1), (ex + 2, hy + 1)}, 'K')
    else:
        fill(rect(ex, hy - 2, ex + 1, hy), 'K'); put(ex + 1, hy - 2, 'W')
    fill({(hx - 2, hy + 2), (hx - 1, hy + 2), (hx - 2, hy + 3)}, 'P')
    if mouth == 'open':
        mo = rect(hx + 3, hy + 3, hx + 6, hy + 4); fill(mo, 'K'); put(hx + 4, hy + 4, 'R'); put(hx + 5, hy + 4, 'R')
    else:
        fill({(hx + 3, hy + 3), (hx + 4, hy + 4), (hx + 5, hy + 4), (hx + 6, hy + 3)}, 'K')


def limb(x0, y0, x1, y1, w=4.2, dark=False):
    """手足（太い線 Y）と 先の まるい手（または 足）。"""
    a = line(x0, y0, x1, y1, w) | ell(x1 + .5, y1 + .5, w * .55, w * .55)
    skin(a, dark=dark)
    return a


def leg(x, top, by, w=5, dark=False):
    """立つ 足（みじかく 太い。足の先は よこに 少し ひろい）。"""
    m = rect(x - w // 2, top, x - w // 2 + w - 1, by - 1) | rect(x - w // 2, by - 2, x - w // 2 + w, by - 1)
    skin(m, dark=dark)
    return m
