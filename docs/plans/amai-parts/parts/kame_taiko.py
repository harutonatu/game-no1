# 動物 × ふるまい：かめが たいこを たたく（立って、手前の手の ばちで たいこの かわを たたき、奥の手の ばちを 頭の上へ
#   ふりあげる。口を あけて 元気に。たたいた所に ドンの線）。2026-12-07 に足した（見本）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。たいこは 体の 前（右）に 置く。
from lib import *
import kame, taiko

SHADOW = (6, 16, 1.6)


def draw(cx, by, flip=False):
    begin()
    # 奥の手（ばちを 頭の上へ ふりあげる）
    kame.limb(cx + 1, by - 22, cx - 4, by - 33, 4, dark=True)
    taiko.bachi(cx - 4, by - 34, cx - 9, by - 42)
    kame.leg(cx - 2, by - 7, by, 5, dark=True)
    # こうら（せなか。大きく）・おなか
    sh = kame.shell(cx - 4, by - 16, 10, 12.5)
    bl = kame.belly(cx + 3, by - 15, 5.6, 9.5)
    body = sh | bl
    kame.leg(cx + 4, by - 6, by, 5)
    # 首（太く 前へ のびる）と 頭（よこに 長い）
    hx, hy = cx + 7, by - 30
    neck = line(cx + 2, by - 22, cx + 5, by - 28, 7.6)
    kame.skin(neck)
    head = kame.head(hx, hy)
    kame.face(hx + 1, hy - 1, eyes='happy', mouth='open')
    # たいこ（体の 前）と 手前の手の ばち（かわを たたく）
    tx, ty = cx + 18, by - 16
    taiko.draw(tx, ty, by)
    kame.limb(cx + 5, by - 17, cx + 10, by - 20, 4.2)
    taiko.bachi(cx + 10, by - 21, cx + 15, by - 18)
    end(flip, cx)
    s = -1 if flip else 1
    o = 1 if flip else 0
    X = lambda dx: cx + s * dx - o
    # ドンの線（たたいた所の 上に 3 本）と、ふりあげた ばちの 動きの線
    for (dx0, dy0, dx1, dy1) in ((15, -21, 14, -24), (18, -21, 19, -25), (21, -20, 23, -23)):
        fill(line(X(dx0), by + dy0, X(dx1), by + dy1), 'W')
    for (dx, dy) in ((-12, -40), (-13, -38), (-13, -36)):
        put(X(dx), by + dy, 'W')
    return head, neck | body
