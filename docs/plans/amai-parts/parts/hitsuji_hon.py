# 動物 × ふるまい：ひつじが ほんを よむ（すわって、足を 前へ のばし、ひざの上の ひらいた本を 両手で もつ。
#   目は 下の 本を 見る〔下に まるい 弧の 目〕）。2026-12-07 に足した（組 M）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。
from lib import *
import hitsuji, hon

SHADOW = (3, 14, 1.6)


def eyes_down(hx, hy):
    """face(eyes='happy') の 目（上に まるい 弧）を、下を 見る 目（下に まるい 弧）に かえる。"""
    for ex in (hx - 3, hx + 2):
        fill({(ex - 1, hy), (ex, hy - 1), (ex + 1, hy - 1), (ex + 2, hy)}, 'C')
        fill({(ex - 1, hy - 1), (ex, hy), (ex + 1, hy), (ex + 2, hy - 1)}, 'K')


def draw(cx, by, flip=False):
    begin()
    # 体（すわった もこもこ。大きめ）
    body = hitsuji.wool(cx - 1, by - 13, 12, 11.5)
    # 足（前へ のばす。ひづめが 本の 下から 出る）
    hitsuji.limb(cx + 2, by - 4, cx + 13, by - 3, 3.4)
    hitsuji.limb(cx - 2, by - 3, cx + 9, by - 2, 3.4)
    # 頭（体の 上。少し 右）
    hx, hy = cx + 1, by - 28
    head = hitsuji.face(hx, hy, eyes='happy', mouth='smile', wool_m=body)
    eyes_down(hx, hy)
    # 本（ひざの 上。表紙 B）と 両手
    hitsuji.limb(cx - 6, by - 18, cx - 3, by - 13, 3.2)
    hon.draw(cx + 5, by - 12, w=7, h=5, cover='B')
    hitsuji.limb(cx + 7, by - 20, cx + 14, by - 13, 3.2)
    end(flip, cx)
    return head, body
