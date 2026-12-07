# 動物 × ふるまい：ひよこが うたう（立って、スタンドのマイクを はねで にぎり、くちばしを 大きく ひらく。奥の はねは 上へ。音符）。
#   組 H が 2026-12-07 に足した（分担 more3-split.md §5）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。
from lib import *
import hiyoko, maiku

SHADOW = (3, 12, 1.5)


def note2(x, y, prefs):
    """音符を、下の色と ちがう 色で 描く（prefs の 前から えらぶ）。"""
    under = {at(xx, yy) for xx in range(x, x + 5) for yy in range(y, y + 8)}
    note(x, y, next((c for c in prefs if c not in under), prefs[-1]))


def draw(cx, by, flip=False):
    begin()
    hiyoko.wing(cx - 6, by - 16, cx - 13, by - 26, 5.0, dark=True)
    hiyoko.leg(cx - 4, by, dark=True)
    head, body = hiyoko.body_head(cx, by, lift=4)
    hiyoko.leg(cx + 2, by)
    hx, hy = cx + 3, by - 25
    hiyoko.tuft(hx, hy)
    hiyoko.face(hx, hy, eyes='happy', beak='open')
    mk = maiku.draw(hx + 15, hy + 3, by, -1)
    gx, gy = mk["grip"]
    hiyoko.wing(cx + 4, by - 16, gx - 1, gy, 4.8)
    end(flip, cx)
    s = -1 if flip else 1
    sh = 5 if flip else 0
    note2(cx - s * 7 - sh, by - 46, 'BYK')
    note2(cx + s * 9 - sh, by - 46, 'RWK')
    return head, body
