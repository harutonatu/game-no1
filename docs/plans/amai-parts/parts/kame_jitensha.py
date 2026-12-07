# 動物 × ふるまい：かめが じてんしゃに のる（こうらを せおって サドルに すわり、首を 前へ のばして ハンドルを にぎる。
#   みじかい 足を ひざで まげて ペダルを ふむ。うしろに はやさの線）。2026-12-07 に足した（組 K。分担 more3-split.md §5）。
# draw(cx, by, flip) … cx＝じてんしゃの まん中、by＝車輪の下。返り値：(頭, 胴体)。
from lib import *
import kame, jitensha

SHADOW = (0, 21, 1.4)


def draw(cx, by, flip=False):
    begin()
    # はやさの線（うしろ）
    for (y, x0, n) in ((by - 31, cx - 27, 6), (by - 26, cx - 30, 8), (by - 21, cx - 28, 5)):
        fill(rect(x0, y, x0 + n - 1, y), 'W')
    bike = jitensha.draw(cx, by)
    sx, sy = bike["seat"]; gx, gy = bike["grip"]
    pfx, pfy = bike["pedal_f"]; pbx, pby = bike["pedal_b"]
    # 奥の足（ひざで まげて うしろの ペダルへ）・奥の手（ハンドルの 奥）
    kame.limb(sx + 2, sy - 2, sx + 6, sy + 1, 4, dark=True)
    kame.limb(sx + 6, sy + 1, pbx, pby - 1, 3.6, dark=True)
    kame.limb(sx + 4, sy - 10, gx - 2, gy + 1, 3.6, dark=True)
    # こうら（せなか。少し 前かがみ）・おなか
    sh = kame.shell(sx - 1, sy - 8, 8.5, 10)
    bl = kame.belly(sx + 4, sy - 7, 4.2, 7.5)
    body = sh | bl
    # 首（前へ のびる）と 頭・顔
    hx, hy = sx + 11, sy - 17
    neck = line(sx + 4, sy - 12, sx + 9, sy - 16, 6.4)
    kame.skin(neck)
    head = kame.head(hx, hy, 6.2, 4.6)
    kame.face(hx + 1, hy - 1, eyes='open', mouth='smile')
    # 手前の足（ももを 前へ、ひざで まげて 前の ペダルを ふむ）
    kame.limb(sx + 4, sy - 2, pfx + 1, sy - 3, 4.4)
    kame.limb(pfx + 1, sy - 3, pfx, pfy - 1, 3.8)
    # 手前の手（ハンドルを にぎる）
    kame.limb(sx + 6, sy - 10, gx - 1, gy + .5, 3.8)
    end(flip, cx)
    return head, neck | body
