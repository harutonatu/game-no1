# 動物：ひつじ（W の もこもこの体〔まるの つらなり・かげ S・ふち K〕＋ K の顔と手足・よこに たれた 耳 K・頭の上の 毛 W）。
#   右むきで描く。2026-12-07 に足した（計画書 docs/plans/amai-more3.md §2.2。見本 3 枚）。しろい主役なので、
#   雪や しろい かべの 場所では sky=・ground= で 背景の色を 変える（約束 §2.6）。
from lib import *


def wool(cx, cy, rx, ry, k=0):
    """もこもこの 毛（だ円の まわりに 小さな まるを ならべる。W・左下に かげ S・ふち K）。返り値：マス。"""
    m = ell(cx, cy, rx - 1.6, ry - 1.6)
    n = max(8, int((rx + ry) * .8))
    for i in range(n):
        a = 2 * math.pi * (i + .5 * (k % 2)) / n
        m |= ell(cx + (rx - 2.4) * math.cos(a), cy + (ry - 2.4) * math.sin(a), 2.9, 2.9)
    shape(m, 'W', sh='S', sw=2)
    # 中の くるくる（S の 小さな c の字 3 つ）
    for (dx, dy) in ((-4, -3), (3, 1), (-2, 4)):
        q = {(int(cx + dx), int(cy + dy)), (int(cx + dx) + 1, int(cy + dy) - 1), (int(cx + dx) + 1, int(cy + dy) + 1)}
        fill(q & m, 'S')
    return m


def face(hx, hy, eyes='happy', mouth='smile', wool_m=None):
    """前を むいた 顔（K のだ円。目 W・ほっぺ P・口）と、よこに たれた 耳 2 つ（K・中 P）と、おでこを おおう もこもこの 毛 W。
    wool_m（体の 毛の マス）を わたすと、おでこの 毛と 体の 毛の さかいめの ふち K を けして ひと続きに 見せる。
    hx, hy は顔の まん中。返り値：頭のマス。"""
    ears = set()
    for s_ in (-1, 1):
        e = ell(hx + s_ * 7.5, hy - 1, 3.6, 1.7, -s_ * 18)
        fill(e, 'K'); fill(cells(e, lambda x, y: (x, y - 1) in e and (x, y + 1) in e and (x - 1, y) in e and (x + 1, y) in e), 'P')
        ears |= e
    f = ell(hx, hy + 1, 5.8, 6.4)
    fill(f, 'K')
    tuft = set()
    for (dx, dy) in ((-3.2, -5.4), (0, -6.4), (3.2, -5.4)):
        tuft |= ell(hx + dx, hy + dy, 2.5, 2.1)
    out = tuft | (wool_m or set())
    fill(tuft, 'W'); fill(cells(tuft, lambda x, y: (x, y) in edge(out) and (x, y) not in f), 'K')
    for ex in (hx - 3, hx + 2):
        if eyes == 'happy':
            fill({(ex - 1, hy), (ex, hy - 1), (ex + 1, hy - 1), (ex + 2, hy)}, 'W')
        else:
            fill(rect(ex, hy - 1, ex + 1, hy), 'W'); put(ex + 1, hy, 'K')
    fill({(hx - 4, hy + 2), (hx - 3, hy + 2), (hx + 3, hy + 2), (hx + 4, hy + 2)}, 'P')
    if mouth == 'open':
        fill(rect(hx - 1, hy + 3, hx + 1, hy + 4), 'R'); put(hx, hy + 5, 'R')
    else:
        fill({(hx - 1, hy + 3), (hx, hy + 4), (hx + 1, hy + 3)}, 'W')
    return f | tuft


def limb(x0, y0, x1, y1, w=3.2):
    """手足（K の 太さ 3。先に ひづめ C）。"""
    m = line(x0, y0, x1, y1, w)
    fill(m, 'K')
    tip = ell(x1 + .5, y1 + .5, w * .55, w * .55)
    fill(tip, 'C'); fill(cells(tip, lambda x, y: (x, y - 1) not in tip), 'K')
    return m | tip
