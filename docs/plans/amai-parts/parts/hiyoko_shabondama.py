# 動物 × ふるまい：ひよこが しゃぼんだまを ふく（立って、くちばしに ストローを くわえ、手前の はねで ささえる。
#   ストローの先で あわが ふくらみ、前と上へ あわが とんでいく）。2026-12-07 に足した（見本）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。
from lib import *
import hiyoko, shabondama

SHADOW = (1, 11, 1.5)


def draw(cx, by, flip=False):
    begin()
    # 奥の はね（うしろへ ひろげる）・奥の足
    hiyoko.leg(cx - 4, by, dark=True)
    head, body = hiyoko.body_head(cx, by, lift=4)
    hiyoko.leg(cx + 2, by)
    hx, hy = cx + 3, by - 25
    hiyoko.tuft(hx, hy)
    hiyoko.face(hx, hy, eyes='open', beak='blow')
    # ストローと あわ（くちばしの先から 前へ）
    shabondama.draw(hx + 12, hy + 2, 1, ((-1, -11, 3.4), (6, -15, 4.2), (0, -23, 2.8), (8, -25, 2.2)))
    # 手前の はね（ストローを 下から ささえる）
    hiyoko.wing(cx - 2, by - 12, cx + 10, by - 19, 5.6)
    end(flip, cx)
    return head, body
