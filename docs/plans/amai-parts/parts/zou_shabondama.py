# 動物 × ふるまい：ぞうが しゃぼんだまを ふく（立って、長い鼻を 前の上へ のばし、鼻の先から あわを ふく。
#   両手は ひらいて はずむ。鼻の先で あわが ふくらみ、前と上へ あわが とんでいく）。
#   2026-12-07 に足した（組 N。分担 docs/plans/amai-parts/more3-split.md §5）。ぞうは 鼻で ふくので ストローも わっかも 使わない。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。
from lib import *
import zou
import neko_shabondama as ns

SHADOW = (3, 13, 1.6)


def draw(cx, by, flip=False):
    begin()
    hx, hy = cx + 1, by - 27
    # しっぽ
    fill(line(cx - 9, by - 9, cx - 12, by - 5), 'K'); fill(ell(cx - 12, by - 4.5, 1.2, 1.4), 'K')
    # 奥の手（ひらいて 下へ）
    a = line(cx - 6, by - 16, cx - 12, by - 11, 4.6); zou.blob(a, dark=True)
    zou.blob(ell(cx - 12.5, by - 10.5, 2.6, 2.4), dark=True)
    zou.leg(cx - 4, by - 9, by)
    body = ell(cx, by - 12, 9.5, 10)
    zou.blob(body)
    fill(cells(body, lambda x, y: (x, y - 2) not in body and (x, y - 1) in body and (x - 2, y) in body and (x + 2, y) in body), 'W')
    zou.leg(cx + 5, by - 7, by)
    # 耳 → 頭 → 顔（口は ふくむ形で とじる）
    zou.ear(hx - 11, hy, 8.5, 9)
    head = zou.head(hx, hy)
    zou.face(hx, hy, eyes='happy', mouth='none')
    fill({(hx, hy + 5), (hx + 1, hy + 6), (hx + 2, hy + 6)}, 'K')
    # 手前の手（ひらいて 前へ。はずんで ふく）
    a = line(cx + 5, by - 15, cx + 12, by - 11, 4.6); zou.blob(a)
    zou.blob(ell(cx + 12.5, by - 10.5, 2.6, 2.4))
    # 鼻（口の上から 前へ、上へ のびて 先が 前を むく）
    tip = (hx + 16, hy - 5)
    zou.trunk([(hx + 5, hy + 2), (hx + 10, hy + 3), (hx + 14, hy + 1), tip], 5, 3.6)
    me = end(flip, cx)
    # 鼻の先で ふくらむ あわ と とんでいく あわ（下の色を 見て わの色を きめる。neko_shabondama.bubble）
    s = -1 if flip else 1
    o = 1 if flip else 0
    ns.fly(cx + s * (tip[0] - cx) - o, tip[1], s, ((2.5, -5, 4.6), (10, 1, 3.2), (13, -7, 2.6)), me)
    return head, body
