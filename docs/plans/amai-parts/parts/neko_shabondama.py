# 動物 × ふるまい：ねこが しゃぼんだまを ふく（立って、手前の手で わっかの ついた ぼう〔しゃぼんだまの わ〕を 口の前に
#   持ち、口を すぼめて ふく。わの むこうに あわが ふくらみ、前と上へ あわが とんでいく。しっぽは うしろで ぴん）。
#   2026-12-07 に足した（組 N。分担 docs/plans/amai-parts/more3-split.md §5）。
#   ストローを くわえる形は タバコに 見えるので（見本 hiyokohatakeshabondama の 反省）、口から 少し はなした わっか にした。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。
# wand(x, y, gx, gy) と fly(x, y, s, bubbles) は ぶたの しゃぼんだま（buta_shabondama.py）でも 使う。
from lib import *
import neko

SHADOW = (3, 14, 1.6)


def wand(x, y, gx, gy, r=4.2):
    """しゃぼんだまの わ（x, y が わの まん中。Y の わ・ふち K）と、にぎる所 gx, gy への ぼう（R・かげ K）。返り値：描いたマス。"""
    st = line(gx, gy, x - .3, y + r - .4, 2.2)
    fill(st, 'R'); fill(cells(st, lambda a, b: (a - 1, b) not in st), 'K')
    out = ell(x, y, r, r)
    ring = out - ell(x, y, r - 1.3, r - 1.3)
    fill(ring, 'Y'); fill(edge(out), 'K')
    return st | ring


def bubble(cx, cy, r, skip=()):
    """あわ（shabondama.bubble と 同じ形）。end() の あとに 描き、下の色を 見て わの色を きめる：
    ふだんは W、下が W（雲・かべ）や Y（いちょう・すな）なら S（まぎれないように）。左上に 光 W・右下に 光 P。
    skip＝主役の マス（end() の 返り値。あわを 主役の 上に 描かない）。"""
    out = ell(cx, cy, r, r)
    ring = out - ell(cx, cy, r - 1.05, r - 1.05) - set(skip)
    for (x, y) in ring:
        put(x, y, 'S' if at(x, y) in ('W', 'Y') else 'W')
    if r >= 2.5:
        for (x, y, c) in ((int(cx - r * .45), int(cy - r * .45), 'W'), (int(cx + r * .35), int(cy + r * .35), 'P')):
            if (x, y) not in skip: put(x, y, c)
    return ring


def fly(x, y, s, bubbles, skip=()):
    """とぶ あわ（x, y＝もとの 点、s＝向き、bubbles＝(dx, dy, r) の並び。end() の あとに よぶ）。"""
    m = set()
    for (dx, dy, r) in bubbles:
        m |= bubble(x + s * dx, y + dy, r, skip)
    return m


def draw(cx, by, flip=False):
    begin()
    hx, hy = cx, by - 27
    # しっぽ（うしろで ぴんと 上へ）
    neko.tail([(cx - 7, by - 6), (cx - 12, by - 8), (cx - 14, by - 13), (cx - 13, by - 18)])
    # 奥の手（こしに あてる）
    neko.limb(cx - 6, by - 17, cx - 9, by - 11, 4.4)
    # 足（短く 太い）
    neko.limb(cx - 3, by - 8, cx - 3, by - 3, 5)
    neko.limb(cx + 4, by - 8, cx + 4, by - 3, 5)
    body = neko.body(cx, by - 13, 9, 9.5)
    neko.foot(cx - 3.5, by - 2, 4.2, 2.4); neko.foot(cx + 5.5, by - 2, 4.2, 2.4)
    neko.ears(hx, hy)
    head = neko.head(hx, hy, look=1, eyes='happy', mouth='none')
    # すぼめた 口（ふーっ）
    nx, ny = hx + 2, hy + 2
    fill({(nx + 1, ny + 2), (nx + 2, ny + 2), (nx + 1, ny + 4), (nx + 2, ny + 4), (nx, ny + 3), (nx + 3, ny + 3)}, 'K')
    put(nx + 1, ny + 3, 'R'); put(nx + 2, ny + 3, 'R')
    # わっか（口の 前）と それを にぎる 手前の手
    wx, wy = hx + 15, hy + 1
    gx, gy = hx + 12, hy + 12
    wand(wx, wy, gx, gy)
    neko.limb(cx + 4, by - 16, gx - .5, gy + .2, 4.4)
    me = end(flip, cx)
    # わの むこうで ふくらむ あわ と とんでいく あわ（向きに 合わせて 左右へ）
    s = -1 if flip else 1
    o = 1 if flip else 0
    fly(cx + s * (wx - cx) - o, wy, s, ((7, -1, 4.2), (5, -12, 3.6), (13, -14, 3), (2, -21, 2.6), (14, -6, 2.4)), me)
    return head, body
