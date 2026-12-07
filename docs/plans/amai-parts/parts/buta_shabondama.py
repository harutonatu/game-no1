# 動物 × ふるまい：ぶたが しゃぼんだまを ふく（立って、手前の手で わっかの ついた ぼうを はなの前に 持ち、
#   口を すぼめて ふく。奥の手は 上へ ひろげる。わの むこうに あわが ふくらみ、前と上へ あわが とんでいく）。
#   2026-12-07 に足した（組 N。分担 docs/plans/amai-parts/more3-split.md §5）。わっかと あわは ねこの しゃぼんだまと 同じ
#   （neko_shabondama.wand・fly を よぶ）。ストローは 使わない（タバコに 見えるので）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。
from lib import *
import buta
import neko_shabondama as ns

SHADOW = (3, 13, 1.6)


def draw(cx, by, flip=False):
    begin()
    # 奥の手（上へ ひろげる）・奥の足・しっぽ
    buta.arm(cx - 5, by - 17, cx - 11, by - 23, 4, dark=True)
    buta.leg(cx - 4, by - 8, by, 4, dark=True)
    buta.tail(cx - 9, by - 10)
    body = ell(cx, by - 12, 9, 9.5)
    buta.blob(body)
    buta.leg(cx + 4, by - 6, by, 4)
    # 頭
    hx, hy = cx + 1, by - 26
    buta.ear(hx + 4, hy - 8, 3, 4.6, 40)
    head = buta.head(hx, hy)
    buta.ear(hx - 2.5, hy - 8.5, 3.4, 5, 35)
    buta.face2(hx, hy, eyes='happy', mouth='none')
    # すぼめた 口（ふーっ。はなの 下）
    mx, my = hx + 3, hy + 5
    fill({(mx, my), (mx + 1, my), (mx - 1, my + 1), (mx + 2, my + 1), (mx, my + 2), (mx + 1, my + 2)}, 'K')
    put(mx, my + 1, 'R'); put(mx + 1, my + 1, 'R')
    # わっか（口の 前・はなの 下）と それを にぎる 手前の手
    wx, wy = hx + 14, hy + 6
    gx, gy = hx + 12, hy + 15
    ns.wand(wx, wy, gx, gy)
    buta.arm(cx + 5, by - 14, gx - 1, gy, 4.2)
    me = end(flip, cx)
    # わの むこうで ふくらむ あわ と とんでいく あわ
    s = -1 if flip else 1
    o = 1 if flip else 0
    ns.fly(cx + s * (wx - cx) - o, wy, s, ((5.5, -1, 4.2), (4, -11, 3.2), (-1, -16, 2.4)), me)
    return head, body
