# 動物 × ふるまい：ひつじが おどる（かた足で 立ち、手前の足を ひざで まげて 上げ、奥の手を 上へ・手前の手を 前へ ひろげる。
#   にっこり目に あけた口。動きの線と 音符）。2026-12-07 に足した（組 L）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。
from lib import *
import hitsuji

SHADOW = (0, 12, 1.5)


def draw(cx, by, flip=False):
    begin()
    # 奥の手（うしろの上へ 高く 上げる）・立つ 奥の足
    hitsuji.limb(cx - 7, by - 20, cx - 13, by - 29, 3.2)
    hitsuji.limb(cx - 2, by - 8, cx - 2, by - 2, 3.6)
    body = hitsuji.wool(cx, by - 15, 10, 11, 1)
    # 上げた 手前の足（ももを 前へ、ひざで まげて 下へ）
    m = line(cx + 4, by - 8, cx + 9, by - 9, 3.4); fill(m, 'K')
    hitsuji.limb(cx + 9, by - 9, cx + 10, by - 5, 3.4)
    hx, hy = cx + 1, by - 25
    head = hitsuji.face(hx, hy, eyes='happy', mouth='open', wool_m=body)
    # 手前の手（前へ ひろげる）
    hitsuji.limb(cx + 7, by - 16, cx + 15, by - 19, 3.2)
    end(flip, cx)
    s = -1 if flip else 1
    sh = 1 if flip else 0
    X = lambda dx: cx + s * dx - sh

    def mark(pts):
        under = {at(X(dx), by + dy) for dx, dy in pts}
        c = next(c for c in ('W', 'K', 'Y') if c not in under)
        for dx, dy in pts:
            put(X(dx), by + dy, c)
    mark(((-17, -33), (-17, -32), (-17, -31)))
    mark(((-18, -27), (-18, -26), (-18, -25)))
    mark(((19, -22), (19, -21), (19, -20)))
    mark(((20, -17), (20, -16), (20, -15)))
    mark(((13, -2), (14, -2), (15, -2)))
    note(cx - s * 7 - 4 * sh, by - 46, 'B')
    note(cx + s * 13 - 4 * sh, by - 44, 'R')
    return head, body
