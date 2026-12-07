# 動物 × ふるまい：かめが ボールで あそぶ（奥の足で 立ち、手前の足で 大きな ビーチボールを ぽんと ける。
#   両手を ひろげて バランス。口を あけて 元気に。ボールの ななめ上に 動きの線）。2026-12-07 に足した（組 J）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 首と胴体)。ボールは 体の 前（右）の 足もと。
from lib import *
import lib, kame

SHADOW = (6, 17, 1.6)


def ball(cx, cy, r=6.8):
    """ビーチボール（まん中から 4 色の おび R・W・B・Y。かげ（左下）・光 W・ふち K）。かめの Y・O と 見分けやすい 色の 組み。"""
    m = ell(cx, cy, r, r)
    for (x, y) in m:
        a = math.degrees(math.atan2(y + .5 - cy, (x + .5 - cx) * 1.6)) % 180
        put(x, y, 'RWBW'[int(a // 45)])
    fill(ell(cx, cy, 1.3, 1.3) & m, 'Y')
    sh = cells(m, lambda x, y: (x - 1, y) not in m or (x, y + 1) not in m)
    for (x, y) in sh:
        put(x, y, {'R': 'C', 'W': 'S', 'B': 'V'}.get(at(x, y), at(x, y)))
    fill(edge(m), 'K')
    fill({(int(cx + 2), int(cy - 4)), (int(cx + 3), int(cy - 4)), (int(cx + 3), int(cy - 3))} & m, 'W')
    return m


def draw(cx, by, flip=False):
    begin()
    # 奥の手（うしろの 上へ ひろげる）
    kame.limb(cx - 4, by - 24, cx - 13, by - 33, 4, dark=True)
    # 立っている 奥の足
    kame.leg(cx - 2, by - 7, by, 5, dark=True)
    # こうら・おなか（すこし うしろへ そる）
    sh = kame.shell(cx - 4, by - 17, 10, 12.5)
    bl = kame.belly(cx + 3, by - 16, 5.6, 9.5)
    body = sh | bl
    # ボール（足もとの 前）→ けった 手前の足（前へ みじかく のばし、足の先が ボールに ふれる）
    ball(cx + 18, by - 8)
    kame.limb(cx + 4, by - 8, cx + 9, by - 6, 4.6)
    # 首と 頭
    hx, hy = cx + 7, by - 31
    neck = line(cx + 2, by - 23, cx + 5, by - 29, 7.6)
    kame.skin(neck)
    head = kame.head(hx, hy)
    kame.face(hx + 1, hy - 1, eyes='open', mouth='open')
    # 手前の手（前の 上へ ひろげる）
    kame.limb(cx + 6, by - 20, cx + 16, by - 25, 4)
    end(flip, cx)
    s = -1 if flip else 1
    o = 1 if flip else 0
    X = lambda dx: cx + s * dx - o
    # ボールの ななめ上の 動きの線（ぽんと とんで いく）
    for l in (((24, -18), (25, -19), (26, -20)), ((26, -14), (27, -15), (28, -16)), ((27, -9), (28, -9), (29, -9))):
        under = {at(X(dx), by + dy) for dx, dy in l}
        c = next(c for c in ('W', 'K', 'B') if c not in under)
        for dx, dy in l:
            put(X(dx), by + dy, c)
    return head, neck | body
