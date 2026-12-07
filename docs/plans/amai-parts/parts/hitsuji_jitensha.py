# 動物 × ふるまい：ひつじが じてんしゃに のる（サドルに すわり、ハンドルを にぎり、ひざで まげて ペダルを こぐ。
#   うしろに はやさの線。にっこり）。足は 胴の 半分まで（ペダルは 体の 近く）。2026-12-07 に足した（組 M）。
# draw(cx, by, flip) … cx＝じてんしゃの まん中、by＝車輪の下。返り値：(頭, 胴体)。
from lib import *
import hitsuji, jitensha

SHADOW = (0, 21, 1.4)


def leg(pts, hoof, w=3.0):
    """ひざで まげた 足（K の 線を つなぐ。ひづめ C は 先だけ）。"""
    m = set()
    for a, b in zip(pts, pts[1:]):
        m |= line(a[0], a[1], b[0], b[1], w)
    fill(m, 'K')
    tip = ell(hoof[0] + .5, hoof[1] + .5, 1.7, 1.4)
    fill(tip, 'C'); fill(cells(tip, lambda x, y: (x, y - 1) not in tip), 'K')
    return m | tip


def draw(cx, by, flip=False):
    begin()
    for (y, x0, n) in ((by - 26, cx - 30, 7), (by - 20, cx - 31, 5), (by - 14, cx - 29, 6)):
        fill(rect(x0, y, x0 + n - 1, y), 'W')
    bike = jitensha.draw(cx, by)
    sx, sy = bike["seat"]; gx, gy = bike["grip"]
    pfx, pfy = bike["pedal_f"]; pbx, pby = bike["pedal_b"]
    # 奥の足（ひざで まげて うしろの ペダルへ）
    leg([(sx + 1, sy - 2), (sx + 4, sy + 1), (pbx, pby - 1)], (pbx, pby - 1))
    body = hitsuji.wool(sx + 1, sy - 8, 9.5, 8.5)
    hx, hy = sx + 5, sy - 20
    head = hitsuji.face(hx, hy, eyes='happy', mouth='smile', wool_m=body)
    # 手前の手（ハンドルを にぎる。肩から ななめ 下へ）
    hitsuji.limb(sx + 7, sy - 11, gx - .5, gy, 3.0)
    # 手前の足（ももを 前へ、ひざで まげて 前の ペダルを ふむ）
    leg([(sx + 4, sy - 3), (pfx + 1, sy - 4), (pfx, pfy - 1)], (pfx, pfy - 1))
    end(flip, cx)
    return head, body
