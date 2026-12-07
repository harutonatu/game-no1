# 動物 × ふるまい：かめが うたう（立って、スタンドの マイクに 大きな 口を よせ、手前の手で マイクを にぎる。
#   奥の手は 上へ ひろげて ノリノリ。音符が とぶ）。2026-12-07 に足した（組 K。分担 more3-split.md §5）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。
from lib import *
import kame, maiku

SHADOW = (3, 14, 1.6)


def draw(cx, by, flip=False):
    begin()
    # 奥の手（ななめ上へ ひろげる）・奥の足
    kame.limb(cx - 1, by - 22, cx - 9, by - 31, 4, dark=True)
    kame.leg(cx - 2, by - 7, by, 5, dark=True)
    # こうら（せなか）・おなか
    sh = kame.shell(cx - 4, by - 16, 10, 12.5)
    bl = kame.belly(cx + 3, by - 15, 5.6, 9.5)
    body = sh | bl
    kame.leg(cx + 4, by - 6, by, 5)
    # 首（太く 前へ）と 頭（よこに 長い）・顔（口を 大きく あける）
    hx, hy = cx + 6, by - 30
    neck = line(cx + 2, by - 22, cx + 5, by - 28, 7.6)
    kame.skin(neck)
    head = kame.head(hx, hy)
    kame.face(hx + 1, hy - 1, eyes='happy', mouth='open')
    # マイク（口の 前）と、それを にぎる 手前の手
    mk = maiku.draw(hx + 13, hy + 4, by, -1)
    gx, gy = mk["grip"]
    kame.limb(cx + 5, by - 17, gx - 1, gy + .5, 4.2)
    end(flip, cx)
    s = -1 if flip else 1
    sh_ = 5 if flip else 0
    note(cx - s * 12 - sh_, by - 44, 'R')
    note(cx + s * 20 - sh_, by - 46, 'V')
    return head, neck | body
