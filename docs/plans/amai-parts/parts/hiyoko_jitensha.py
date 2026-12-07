# 動物 × ふるまい：ひよこが じてんしゃに のる（サドルに すわり、前かがみで 手前の はねで ハンドルを にぎる。みじかい 足で
#   ペダルを ふむ。目は にっこり・くちばしを あけて 楽しそう。うしろに はやさの線）。2026-12-07 に足した（組 I）。
# draw(cx, by, flip) … cx＝じてんしゃの まん中、by＝車輪の下。返り値：(頭, 胴体)。
# 体と頭は hiyoko.body_head より ひくく 前へ（じてんしゃの サドルの上で 64×48 に 頭の毛まで おさめるため）。
from lib import *
import hiyoko, jitensha

SHADOW = (0, 21, 1.4)


def leg(x0, y0, kx, ky, px, py, dark=False):
    """みじかい足（もも → ひざ → ペダル。太さ 3.4・O〔奥は C〕・ふち K）と ペダルの上の ゆび。"""
    m = line(x0, y0, kx, ky, 3.4) | line(kx, ky, px, py - 1, 3.4)
    shape(m, 'C' if dark else 'O', sh=None if dark else 'C', sw=1)
    toes = rect(px - 1, py - 1, px + 3, py - 1)
    fill(toes, 'C' if dark else 'O'); fill({(px + 3, py - 1), (px - 1, py - 1)}, 'K')
    return m | toes


def beak(bx, hy):
    """大きく あけた くちばし（上 O・下 O・中 R・ふち K）。bx は つけね。"""
    up = poly([(bx - 2, hy - 2.5), (bx + 7, hy + 1), (bx - 2, hy + 2.6)])
    lo = poly([(bx - 2, hy + 3), (bx + 5.5, hy + 4.2), (bx - 2, hy + 6.6)])
    fill(rect(bx - 1, hy + 2, bx + 2, hy + 3), 'R')
    shape(up, 'O', sh='C', sw=1); shape(lo, 'O', sh='C', sw=1)
    fill(cells(up, lambda x, y: (x, y) not in edge(up) and (x, y - 1) in edge(up) and x < bx + 3), 'O')


def draw(cx, by, flip=False):
    begin()
    # はやさの線（うしろ）
    for (y, x0, n) in ((by - 31, cx - 23, 5), (by - 26, cx - 25, 6), (by - 21, cx - 23, 4)):
        fill(rect(x0, y, x0 + n - 1, y), 'W')
    bike = jitensha.draw(cx, by)
    sx, sy = bike["seat"]; gx, gy = bike["grip"]
    pfx, pfy = bike["pedal_f"]; pbx, pby = bike["pedal_b"]
    # 奥の足（みじかい。サドルの下から うしろの ペダルへ）
    leg(sx + 2, sy - 1, sx + 5, sy + 2, pbx, pby, dark=True)
    # 奥の はね（ハンドルへ のばす。体の うしろ）
    hiyoko.wing(sx + 6, sy - 10, gx - 1, gy - 1, 4.4, dark=True)
    # 体（よこに まるい。サドルに のる）と しっぽ・頭（体の 前の 上。前かがみ）
    body = ell(sx + 2, sy - 7, 9, 6.2) | poly([(sx - 5, sy - 9), (sx - 10.5, sy - 13.5), (sx - 3, sy - 12)])
    hx, hy = sx + 8, sy - 15
    head = ell(hx, hy, 8, 7.4)
    m = body | head
    hiyoko.blob(m)
    fill(cells(ell(hx - 3, hy - 4.5, 2.4, 1.2) & m, lambda x, y: (x, y) not in edge(m)), 'W')
    hiyoko.tuft(hx, hy + .6)
    hiyoko.face(hx, hy, eyes='happy', beak='close')
    beak(hx + 6, hy)
    # 手前の足（ももを 前へ、ペダルを ふむ。太さ 3・ゆび O）
    leg(sx + 5, sy - 1, sx + 8, sy + 1, pfx, pfy)
    # 手前の はね（ハンドルを にぎる）
    hiyoko.wing(sx + 6, sy - 9, gx, gy, 4.8)
    end(flip, cx)
    return head, body
