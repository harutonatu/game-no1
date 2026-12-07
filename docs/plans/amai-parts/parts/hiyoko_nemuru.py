# 動物 × ふるまい：ひよこが ねむる（すわって、ねぼうしを かぶり、もうふを かけて こくり。目を とじ、くちばしは とじる。Zzz）。
#   組 H が 2026-12-07 に足した（分担 docs/plans/amai-parts/more3-split.md §5）。
# draw(cx, by, flip) … cx＝体のまん中、by＝おしりの下。返り値：(頭, 胴体)。
from lib import *
import hiyoko

SHADOW = (1, 15, 1.6)


def zzz(x, y, n, c):
    """Z の字（大きさ n）。x, y は左上。"""
    fill(rect(x, y, x + n - 1, y) | rect(x, y + n - 1, x + n - 1, y + n - 1) |
         {(x + n - 1 - i, y + i) for i in range(n)}, c)


def cap(hx, hy):
    """ねぼう（B に S の 水玉。頭の 上を おおい、先は うしろの 上へ のびて たれ、W の ぽんぽん。下の へり W）。hx, hy は頭の まん中。"""
    top = cells(ell(hx, hy - 1, 9.4, 8.4), lambda x, y: y <= hy - 4)
    cone = poly([(hx - 7, hy - 5), (hx - 3, hy - 9), (hx - 9, hy - 15), (hx - 14, hy - 13), (hx - 13, hy - 10), (hx - 9.5, hy - 9)])
    c = top | cone
    fill(c, 'B')
    fill(cells(c, lambda x, y: (x * 2 + y * 3) % 7 == 0), 'S')
    fill(edge(c), 'K')
    rim = cells(ell(hx, hy - 1, 9.4, 8.4), lambda x, y: hy - 5 <= y <= hy - 4)
    fill(rim, 'W'); fill(cells(edge(rim), lambda x, y: (x - 1, y) not in rim or (x + 1, y) not in rim), 'K')
    pom = ell(hx - 14, hy - 10.5, 2.3, 2.3)
    fill(pom, 'W'); fill(edge(pom), 'K')
    return c | rim | pom


def draw(cx, by, flip=False):
    begin()
    # 体（すわって 少し 低い。足は もうふの 下）
    head, body = hiyoko.body_head(cx, by, lift=0, lean=1)
    hx, hy = cx + 4, by - 21
    hiyoko.face(hx, hy, eyes='closed', beak='close')
    cap(hx, hy)
    # もうふ（R に W の しま。上の はしは W の へり。ふち K）
    bl = poly([(cx - 14, by - 4), (cx - 8, by - 11), (cx + 3, by - 13), (cx + 11, by - 9), (cx + 14, by), (cx - 15, by)])
    fill(bl, 'R')
    fill(cells(bl, lambda x, y: (x % 4 == 0)), 'P')
    fill(cells(bl, lambda x, y: (x, y - 1) not in bl or (x, y - 2) not in bl), 'W')
    fill(edge(bl), 'K')
    # もうふの へりを つかむ はねの 先（2 つ）
    for (x, y, d) in ((cx - 6, by - 11, True), (cx + 5, by - 12, False)):
        h = ell(x + .5, y + .5, 2.4, 2.2); hiyoko.blob(h, dark=d)
    end(flip, cx)
    s = -1 if flip else 1
    X = lambda dx, n: (cx + s * dx - (n - 1 if flip else 0))
    zs = ((13, 33, 4), (17, 39, 5), (22, 46, 6))
    under = {at(X(dx, n) + i, by - dy + j) for (dx, dy, n) in zs for i in range(n) for j in range(n)}
    c = next((k for k in ('W', 'B', 'V', 'K') if k not in under), 'K')
    zzz(X(13, 4), by - 33, 4, c)
    zzz(X(17, 5), by - 39, 5, c)
    zzz(X(22, 6), by - 46, 6, c)
    return head, body
