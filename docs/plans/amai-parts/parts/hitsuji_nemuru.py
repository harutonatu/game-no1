# 動物 × ふるまい：ひつじが ねむる（すわって もうふを かけ、ナイトキャップを かぶって こくり。とじた目。Zzz）。
#   2026-12-07 に足した（組 L）。Z の字は buta_nemuru.py の zzz を使う。
# draw(cx, by, flip) … cx＝体のまん中、by＝おしりの下。返り値：(頭, 胴体)。
from lib import *
import hitsuji
from buta_nemuru import zzz

SHADOW = (1, 16, 1.6)


def sleep_eyes(hx, hy):
    """とじた目（下に ふくらむ 線 K）。face の 目を C で けしてから 描く。"""
    for ex in (hx - 3, hx + 2):
        fill(rect(ex - 1, hy - 1, ex + 2, hy), 'C')
        fill({(ex - 1, hy - 1), (ex, hy), (ex + 1, hy), (ex + 2, hy - 1)}, 'K')


def cap(hx, hy):
    """ナイトキャップ（P に V の しま・ふち K。先は うしろへ たれて W の ぽんぽん）。hx, hy は 顔の まん中。"""
    c = poly([(hx - 6, hy - 5), (hx + 5, hy - 6), (hx - 3, hy - 13), (hx - 9, hy - 12)])
    fill(c, 'P'); fill(cells(c, lambda x, y: (x + y) % 4 == 0), 'V'); fill(edge(c), 'K')
    rim = line(hx - 7, hy - 5.5, hx + 6, hy - 6.5, 2.2); fill(rim, 'W'); fill(edge(rim), 'K')
    pom = ell(hx - 10, hy - 11.5, 2, 2); fill(pom, 'W'); fill(edge(pom), 'K')
    return c | rim | pom


def draw(cx, by, flip=False):
    begin()
    body = hitsuji.wool(cx, by - 11, 11, 10.5)
    hx, hy = cx + 2, by - 21
    head = hitsuji.face(hx, hy, eyes='happy', mouth='smile', wool_m=body)
    sleep_eyes(hx, hy)
    head |= cap(hx, hy)
    # もうふ（R に Y の 水玉。上の はしは P の へり。ひざの上から 足もとまで。ふち K）
    bl = poly([(cx - 13, by - 6), (cx - 2, by - 10), (cx + 12, by - 8), (cx + 16, by), (cx - 14, by)])
    fill(bl, 'R')
    fill(cells(bl, lambda x, y: (x * 3 + y * 5) % 11 == 0), 'Y')
    fill(cells(bl, lambda x, y: (x, y - 1) not in bl or (x, y - 2) not in bl), 'P')
    fill(edge(bl), 'K')
    # もうふを にぎる 手（ひづめ C）
    for (x, y) in ((cx - 6, by - 9), (cx + 4, by - 10)):
        h = ell(x + .5, y + .5, 1.8, 1.8); fill(h, 'C'); fill(edge(h), 'K')
    # 足の先（もうふから 出る ひづめ）
    f = ell(cx + 17, by - 2, 1.8, 1.8); fill(f, 'C'); fill(edge(f), 'K')
    end(flip, cx)
    s = -1 if flip else 1
    X = lambda dx, n: (cx + s * dx - (n - 1 if flip else 0))
    under = at(X(18, 1), by - 40)
    c = 'W' if under not in ('W', 'S') else 'B'
    zzz(X(11, 4), by - 32, 4, c)
    zzz(X(15, 5), by - 38, 5, c)
    zzz(X(20, 6), by - 45, 6, c)
    return head, body
