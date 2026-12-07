# 動物 × ふるまい：かめが おやつを たべる（立って、両手で 大きな すいかを 持ち、口を あけて かぶりつく。すいかは 赤い み R・
#   たね K・しろい ところ W・みどりの かわ G〔しま D〕。かじった あと つき。頭の上に おいしいの ハート）。2026-12-07 に足した（組 I）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。
from lib import *
import lib, kame

SHADOW = (4, 15, 1.6)


def suika(x, y, r=7.5):
    """すいかの 一切れ（上が たいら・下が まるい 半月）。x, y は たいらな 辺の まん中。左上を かじった あと。返り値：マス。"""
    m = cells(ell(x, y, r, r * .95), lambda a, b: b + .5 >= y)
    bite = ell(x - r + 1.5, y + .3, 1.8, 1.8) | ell(x - r + 4.2, y - .2, 1.6, 1.6)
    m -= bite
    fill(m, 'R')
    inner = ell(x, y, r - 1.4, r * .95 - 1.4)
    rind = cells(m, lambda a, b: (a, b) not in inner)
    fill(rind, 'G')
    fill(cells(rind, lambda a, b: (a + b) % 3 == 0), 'D')
    wl = cells(m, lambda a, b: (a, b) in inner and (a, b) not in ell(x, y, r - 2.4, r * .95 - 2.4))
    fill(wl, 'W')
    for (dx, dy) in ((-3, 2), (0, 1), (3, 2), (-1, 4), (2, 4), (5, 1), (-4, 4)):
        if (int(x + dx), int(y + dy)) in m - rind - wl: put(int(x + dx), int(y + dy), 'K')
    fill(edge(m), 'K')
    return m


def draw(cx, by, flip=False):
    begin()
    # 奥の手（すいかの うしろを ささえる）・奥の足
    kame.limb(cx + 3, by - 21, cx + 22, by - 22, 4, dark=True)
    kame.leg(cx - 2, by - 7, by, 5, dark=True)
    sh = kame.shell(cx - 4, by - 16, 10, 12.5)
    bl = kame.belly(cx + 3, by - 15, 5.6, 9.5)
    body = sh | bl
    kame.leg(cx + 4, by - 6, by, 5)
    hx, hy = cx + 7, by - 30
    neck = line(cx + 2, by - 22, cx + 5, by - 28, 7.6)
    kame.skin(neck)
    head = kame.head(hx, hy)
    kame.face(hx + 1, hy - 1, eyes='happy', mouth='open')
    # すいか（口の 前。かじった あとが 口に くる）と 手前の手
    suika(cx + 22, by - 28, 8.6)
    kame.limb(cx + 5, by - 16, cx + 16, by - 21, 4.2)
    end(flip, cx)
    s = -1 if flip else 1
    X = lambda dx: cx + s * dx - (1 if flip else 0)
    sparkle(X(19), by - 33, 'Y'); sparkle(X(27), by - 31, 'W')
    hm = {(X(dx), by - 45 + r) for r, row in enumerate(("XX.XX", "XXXXX", ".XXX.", "..X..")) for dx, ch in
          zip(range(8, 13), row) if ch == 'X'}
    for (px, py) in {(px + dx, py + dy) for (px, py) in hm for dx in (-1, 0, 1) for dy in (-1, 0, 1)} - hm:
        if (px, py) in lib.decos and lib.base[py][px]:
            put(px, py, lib.base[py][px]); lib.decos.discard((px, py))
    fill(hm, 'R')
    return head, neck | body
