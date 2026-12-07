# 動物 × ふるまい：かめが しゃぼんだまを ふく（立って、手前の手で しゃぼんだまの わ〔ぼう C・わ P〕を 口の 前に かざし、
#   口を まるく すぼめて ふく。わの 先で あわが ふくらみ、あわが 上へ とんでいく。奥の手は こしに）。2026-12-07 に足した（組 I）。
#   ストローは タバコに 見えたので（見本の ひよこ）、わで ふく 形に した。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。
from lib import *
import kame, shabondama

SHADOW = (4, 15, 1.6)


def wand(rx, ry, hx, hy, r=3.2):
    """しゃぼんだまの わ（わの まん中 rx, ry・半径 r）と ぼう（にぎる所 hx, hy へ）。"""
    st = line(hx, hy, rx, ry + r - .5, 2)
    fill(st, 'C')
    ring = ell(rx, ry, r, r) - ell(rx, ry, r - 1.3, r - 1.3)
    fill(ring, 'P')
    fill(cells(ring, lambda x, y: x + .5 < rx and y + .5 > ry), 'V')
    return st | ring


def draw(cx, by, flip=False):
    begin()
    # 奥の手（こしに）・奥の足
    kame.limb(cx + 1, by - 20, cx - 1, by - 13, 4, dark=True)
    kame.leg(cx - 2, by - 7, by, 5, dark=True)
    # こうら・おなか
    sh = kame.shell(cx - 4, by - 16, 10, 12.5)
    bl = kame.belly(cx + 3, by - 15, 5.6, 9.5)
    body = sh | bl
    kame.leg(cx + 4, by - 6, by, 5)
    # 首と 頭
    hx, hy = cx + 7, by - 30
    neck = line(cx + 2, by - 22, cx + 5, by - 28, 7.6)
    kame.skin(neck)
    head = kame.head(hx, hy)
    kame.face(hx + 1, hy - 1, eyes='open', mouth='smile')
    # 口を まるく すぼめる（にっこりの 口を 消して、前の はしに まるい 口）
    fill({(hx + 4, hy + 2), (hx + 5, hy + 3), (hx + 6, hy + 3), (hx + 7, hy + 2)} & head, 'Y')
    mo = {(hx + 7, hy + 1), (hx + 8, hy + 1), (hx + 7, hy + 2), (hx + 8, hy + 2), (hx + 9, hy + 2), (hx + 7, hy + 3), (hx + 8, hy + 3)}
    fill(mo, 'K'); put(hx + 8, hy + 2, 'R')
    # わ（口の 前）と 手前の手
    wx, wy = cx + 20, by - 28
    wand(wx, wy, cx + 15, by - 19)
    kame.limb(cx + 5, by - 16, cx + 14, by - 19, 4.2)
    end(flip, cx)
    # ふくらむ あわ（わの 先）と とんでいく あわ。向きの あとに 描き、わの 色は 下が 空や 雲（S・W）なら B、ほかは W
    for (dx, dy, r) in ((5.5, -.5, 3.6), (2, -8, 3), (9, -9, 2.6), (-3, -12, 2.2), (6, -15, 1.8)):
        bx = 2 * cx - (wx + dx) if flip else wx + dx
        by_ = wy + dy
        ring = ell(bx, by_, r, r)
        light = sum(1 for (x, y) in ring if at(x, y) in ('S', 'W'))
        shabondama.bubble(bx, by_, r, 'B' if light * 2 > len(ring) else 'W')
    return head, neck | body
