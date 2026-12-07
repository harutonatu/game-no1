# 動物 × ふるまい：ひつじが しゃぼんだまを ふく（立って、手前の手で わの ついた ぼう〔しゃぼんだまの わ〕を 口の 前に もち、
#   口を すぼめて ふく。わの 先で あわが ふくらみ、上へ あわが とんでいく。奥の手は しゃぼんえきの カップを もつ）。
#   2026-12-07 に足した（組 K。分担 more3-split.md §5）。ストローは くわえない（見本で ストローが タバコに 見えたため。
#   タバコを すう は ひよこ だけ）。あわは 小物 shabondama.bubble を 呼ぶ。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。
from lib import *
import hitsuji, shabondama

SHADOW = (1, 10, 1.4)


def cup(x, y):
    """しゃぼんえきの カップ（O・ふち K・上に えき W）。x, y は カップの 上の まん中。"""
    m = poly([(x - 3, y), (x + 3, y), (x + 2.2, y + 5), (x - 2.2, y + 5)])
    fill(m, 'O'); fill(edge(m), 'K')
    fill(cells(m, lambda a, b: b == y + 1 and (a, b) not in edge(m)), 'W')
    return m


def draw(cx, by, flip=False):
    begin()
    # 奥の手（カップを もつ）・奥の足
    hitsuji.limb(cx - 7, by - 15, cx - 13, by - 13, 3.2)
    cup(cx - 14, by - 17)
    hitsuji.limb(cx - 4, by - 9, cx - 4, by - 2, 3.4)
    # 体（もこもこ）
    body = hitsuji.wool(cx, by - 14, 10, 10.5)
    hitsuji.limb(cx + 4, by - 9, cx + 4, by - 2, 3.4)
    # 頭（口を すぼめて ふく）
    hx, hy = cx + 1, by - 24
    head = hitsuji.face(hx, hy, eyes='happy', mouth='smile', wool_m=body)
    mo = {(hx, hy + 3), (hx - 1, hy + 4), (hx + 1, hy + 4), (hx, hy + 5)}
    fill(mo, 'K'); put(hx, hy + 4, 'R')
    # 手前の手（わの ぼうを 口の 前へ）と、わ（Y・下の かげ O）。わは 顔の 右下に 重ねて、口から ふく 向きを 見せる
    hitsuji.limb(cx + 6, by - 11, cx + 9, by - 13, 3.2)
    stick = line(cx + 9.5, by - 14, cx + 9, by - 16.5, 1.6)
    fill(stick, 'C')
    rx_, ry_ = cx + 8.5, by - 19.5
    ring = ell(rx_, ry_, 3.3, 3.3) - ell(rx_, ry_, 2.1, 2.1)
    fill(ring, 'Y'); fill(cells(ring, lambda a, b: b > ry_ + 1), 'O')
    # わから ふくらむ あわ と、とんでいく あわ（右上へ）
    shabondama.bubble(cx + 14.5, by - 22, 3.8)
    for (dx, dy, r) in ((16, -32, 3.2), (23, -37, 2.6), (11, -39, 2.2), (23, -26, 2.2)):
        shabondama.bubble(cx + dx, by + dy, r)
    end(flip, cx)
    return head, body
