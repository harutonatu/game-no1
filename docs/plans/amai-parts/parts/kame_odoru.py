# 動物 × ふるまい：かめが おどる（かた足で 立ち、もう かた足を ひざで まげて 上げ、奥の手を 頭の 上へ ふりあげ、手前の手を 前へ ぴんと のばす。
#   にっこり 口を あけて。手の 外に 動きの線、まわりに 音符）。2026-12-07 に足した（組 J）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 首と胴体)。
from lib import *
import kame

SHADOW = (1, 13, 1.5)


def draw(cx, by, flip=False):
    begin()
    # 奥の手（左上へ 高く ひろげる）
    kame.limb(cx - 5, by - 25, cx - 11, by - 33, 4, dark=True)
    kame.limb(cx - 11, by - 33, cx - 9, by - 41, 3.8, dark=True)
    # 立っている 奥の足
    kame.leg(cx - 1, by - 7, by, 5, dark=True)
    # こうら・おなか
    sh = kame.shell(cx - 4, by - 17, 10, 12.5)
    bl = kame.belly(cx + 3, by - 16, 5.6, 9.5)
    body = sh | bl
    # 上げた 手前の足（ももを 前へ、ひざで まげて 下へ）
    kame.limb(cx + 4, by - 8, cx + 9, by - 11, 4.6)
    kame.limb(cx + 9, by - 11, cx + 10, by - 7, 4.2)
    # 首と 頭
    hx, hy = cx + 7, by - 31
    neck = line(cx + 2, by - 23, cx + 5, by - 29, 7.6)
    kame.skin(neck)
    head = kame.head(hx, hy)
    kame.face(hx + 1, hy - 1, eyes='happy', mouth='open')
    # 手前の手（前へ ぴんと のばす）
    kame.limb(cx + 6, by - 19, cx + 17, by - 16, 4)
    end(flip, cx)
    s = -1 if flip else 1
    o = 1 if flip else 0
    X = lambda dx: cx + s * dx - o
    # 動きの線（手の 外と 上げた 足の 下）
    for (dx, dy) in ((-14, -42), (-15, -38), (21, -20), (22, -16)):
        fill({(X(dx), by + dy), (X(dx), by + dy + 1), (X(dx), by + dy + 2)}, 'W')
    fill({(X(13), by - 3), (X(14), by - 3), (X(15), by - 3)}, 'W')
    # 音符（頭の まわり。下の 色に 合わせて K か W）
    for (dx, dy) in ((-2, -44), (8, -45)):
        x0 = X(dx) - (4 if flip else 0)
        box = {(x, y) for x in range(x0, x0 + 5) for y in range(by + dy, by + dy + 8)}
        dark = sum(at(x, y) in ('K', 'B', 'D', 'V', 'C', 'R', 'G') for x, y in box)
        note(x0, by + dy, 'W' if dark * 2 > len(box) else 'K')
    return head, neck | body
