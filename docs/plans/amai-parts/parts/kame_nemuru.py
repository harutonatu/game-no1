# 動物 × ふるまい：かめが ねむる（おなかを 下に して ふせ、まるい こうらの 前から 首を のばして、まくらに あごを のせる。
#   目を とじて にっこり。鼻ちょうちん と Zzz）。2026-12-07 に足した（組 J）。
# draw(cx, by, flip) … cx＝体のまん中、by＝おなかの下。返り値：(頭, 首と胴体)。まくらは 体の 前（右）。
from lib import *
import kame

SHADOW = (2, 19, 1.6)


def dome(cx, by, rx=14, ry=12):
    """ふせた かめの まるい こうら（下が たいら。D・六角の もよう G・まわりの ふち O・ふち K）。返り値：こうらの マス。"""
    m = cells(ell(cx, by - 4, rx, ry), lambda x, y: y <= by - 4)
    fill(m, 'D')
    rim = cells(m, lambda x, y: any((x + dx, y + dy) not in m for dx, dy in ((2, 0), (-2, 0), (0, -2))))
    fill(rim, 'O')
    for (dx, dy) in ((-7, -8), (0, -11), (7, -8), (-4, -4.5), (4, -4.5)):
        hexa = poly([(cx + dx - 1.8, by + dy - 2.2), (cx + dx + 1.8, by + dy - 2.2), (cx + dx + 3, by + dy),
                     (cx + dx + 1.8, by + dy + 2.2), (cx + dx - 1.8, by + dy + 2.2), (cx + dx - 3, by + dy)])
        fill((hexa & m) - rim, 'G')
    fill(edge(m), 'K')
    return m


def face_sleep(hx, hy):
    """とじた目（下へ まがった 線）・ほっぺ・にっこり口。"""
    ex = hx + 2
    fill({(ex - 1, hy - 1), (ex, hy), (ex + 1, hy), (ex + 2, hy - 1)}, 'K')
    fill({(hx - 2, hy + 2), (hx - 1, hy + 2), (hx - 2, hy + 3)}, 'P')
    fill({(hx + 4, hy + 3), (hx + 5, hy + 4), (hx + 6, hy + 3)}, 'K')


def zcells(x, y, n):
    """Z の字（大きさ n）の マス。x, y は左上。"""
    return (rect(x, y, x + n - 1, y) | rect(x, y + n - 1, x + n - 1, y + n - 1) |
            {(x + n - 1 - i, y + i) for i in range(n)})


def draw(cx, by, flip=False):
    begin()
    # おなかの いた（こうらの 下に すこし 見える）と 奥の 足
    pl = rect(cx - 15, by - 4, cx + 11, by - 2)
    fill(pl, 'O'); fill(cells(pl, lambda x, y: y == by - 3 and (x - cx) % 4 == 0), 'C'); fill(edge(pl), 'K')
    kame.leg(cx - 12, by - 4, by, 5, dark=True)
    # まくら（体の 前。W に S の しま・かげ・ふち K）
    pw = ell(cx + 19, by - 4.5, 9, 4.5)
    fill(pw, 'W'); fill(cells(pw, lambda x, y: (x - cx) % 4 == 0), 'S')
    fill(cells(pw, lambda x, y: (x, y + 1) not in pw or (x - 1, y) not in pw), 'S'); fill(edge(pw), 'K')
    # こうら
    sh = dome(cx - 2, by)
    # 手前の 足（前と うしろ。ぺたんと ふせる）
    kame.limb(cx + 6, by - 4, cx + 9, by - 2, 4.4)
    kame.limb(cx - 7, by - 4, cx - 9, by - 2, 4.4)
    # 首（こうらの 前から ななめ上へ）と 頭（まくらに あごを のせる）
    hx, hy = cx + 17, by - 13
    neck = line(cx + 9, by - 6, cx + 14, by - 11, 7.6)
    kame.skin(neck)
    head = kame.head(hx, hy)
    face_sleep(hx + 1, hy - 1)
    end(flip, cx)
    s = -1 if flip else 1
    X = lambda dx: cx + s * dx - (1 if flip else 0)
    # 鼻ちょうちん（鼻の 前に ふくらむ。ふち K・光）
    bub = {(X(dx), y) for (dx, y) in ell(27, by - 15.5, 2.6, 2.6)}
    fill(bub, 'W'); fill(edge(bub), 'K')
    put(X(27), by - 17, 'S')
    # Zzz（頭の 上から うしろの 上へ だんだん 大きく。W の字に K の ふち。どの 背景でも 見える）
    for (dx, dy, n) in ((12, -24, 4), (6, -31, 5), (-1, -39, 6)):
        x0 = X(dx) - ((n - 1) if flip else 0)
        z = zcells(x0, by + dy, n)
        fill({(x + a, y + b) for (x, y) in z for a in (-1, 0, 1) for b in (-1, 0, 1)} - z, 'K')
        fill(z, 'W')
    return head, neck | sh
