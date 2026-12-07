# 動物 × ふるまい：ひよこが タバコを すう（立って、くちばしに タバコを くわえ、手前の はねを こしに あてる。
#   目は ゆったり 半分 とじ、火の先から けむりが 上へ のぼる）。2026-12-07 に足した。**ひよこだけ**の ふるまい
#   （ユーザー「ひよこのみタバコを吸ってもよいことにします」。ほかの動物には 使わない）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。
from lib import *
import hiyoko, tabako

SHADOW = (1, 11, 1.5)


def draw(cx, by, flip=False):
    begin()
    hiyoko.leg(cx - 4, by, dark=True)
    head, body = hiyoko.body_head(cx, by, lift=4)
    hiyoko.leg(cx + 2, by)
    hx, hy = cx + 3, by - 25
    hiyoko.tuft(hx, hy)
    hiyoko.face(hx, hy, eyes='open', beak='blow')
    # 目を 半分 とじる（上まぶた Y で 目の 上を かくし、まぶたの 線 K）
    ex = hx + 1
    fill(rect(ex, hy - 3, ex + 2, hy - 2), 'Y'); fill(rect(ex - 1, hy - 2, ex + 3, hy - 2), 'K')
    # タバコ（くちばしの 先の 下がわに くわえる）
    tabako.draw(hx + 10, hy + 3, 1, 9)
    # 手前の はね（こしに あてる）
    hiyoko.wing(cx + 1, by - 16, cx + 7, by - 10, 5.2)
    end(flip, cx)
    return head, body
