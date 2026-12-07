# 動物 × ふるまい：ひよこが おどる（かた足で 立ち、手前の足を 前へ 上げ、両方の はねを 上へ ひろげる。
#   にっこり目に ひらいた くちばし。動きの線と 音符）。組 H が 2026-12-07 に足した（分担 more3-split.md §5）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。
from lib import *
import hiyoko

SHADOW = (0, 11, 1.5)


def note2(x, y, prefs):
    """音符を、下の色と ちがう 色で 描く（prefs の 前から えらぶ）。"""
    under = {at(xx, yy) for xx in range(x, x + 5) for yy in range(y, y + 8)}
    note(x, y, next((c for c in prefs if c not in under), prefs[-1]))


def draw(cx, by, flip=False):
    begin()
    # 奥の はね（うしろの 上へ 高く）・立つ 奥の足
    hiyoko.wing(cx - 6, by - 16, cx - 15, by - 27, 5.2, dark=True)
    hiyoko.leg(cx - 2, by, dark=True)
    head, body = hiyoko.body_head(cx, by, lift=5)
    # 上げた 手前の足（ももを 前へ。足先は 下へ）
    lg = line(cx + 3, by - 9, cx + 8, by - 9, 3) | line(cx + 8, by - 9, cx + 9, by - 5, 3)
    toes = {(cx + 8, by - 4), (cx + 9, by - 4), (cx + 10, by - 4), (cx + 11, by - 4), (cx + 11, by - 5), (cx + 7, by - 4)}
    m = lg | toes
    fill(m, 'O'); fill(cells(m, lambda a, b: (a, b + 1) not in m), 'C')
    hx, hy = cx + 3, by - 26
    hiyoko.tuft(hx, hy)
    hiyoko.face(hx, hy, eyes='happy', beak='open')
    # 手前の はね（前の 上へ ひろげる）
    hiyoko.wing(cx + 2, by - 15, cx + 14, by - 22, 5.2)
    end(flip, cx)
    s = -1 if flip else 1
    sh = 1 if flip else 0
    X = lambda dx: cx + s * dx - sh

    def mark(pts):
        under = {at(X(dx), by + dy) for dx, dy in pts}
        c = next(c for c in ('W', 'K', 'B') if c not in under)
        for dx, dy in pts:
            put(X(dx), by + dy, c)
    mark(((-19, -31), (-19, -30), (-19, -29)))
    mark(((-20, -24), (-20, -23), (-20, -22)))
    mark(((17, -25), (17, -24), (17, -23)))
    mark(((18, -19), (18, -18), (18, -17)))
    mark(((13, -1), (14, -1), (15, -1)))
    note2(cx - s * 6 - 4 * sh, by - 46, 'BYK')
    note2(cx + s * 13 - 4 * sh, by - 44, 'RVK')
    return head, body
