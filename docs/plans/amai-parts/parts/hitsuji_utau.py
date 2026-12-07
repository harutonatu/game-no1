# 動物 × ふるまい：ひつじが うたう（立って、スタンドのマイクを 手前の手で にぎり、奥の手を 横へ 大きく ひろげる。
#   口を 大きく あけて 目を とじる。音符が とぶ）。2026-12-07 に足した（組 M）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。
from lib import *
import hitsuji, maiku

SHADOW = (3, 14, 1.6)


def draw(cx, by, flip=False):
    begin()
    # 奥の手（横へ ひろげる）
    hitsuji.limb(cx - 7, by - 18, cx - 16, by - 21, 3.4)
    # 足（短く 太い。胴の 半分まで）
    hitsuji.limb(cx - 4, by - 8, cx - 4, by - 2, 3.6)
    hitsuji.limb(cx + 4, by - 8, cx + 4, by - 2, 3.6)
    body = hitsuji.wool(cx, by - 15, 10.5, 10.5)
    hx, hy = cx + 1, by - 28
    head = hitsuji.face(hx, hy, eyes='happy', mouth='open', wool_m=body)
    mk = maiku.draw(hx + 12, hy + 8, by, -1)
    gx, gy = mk["grip"]
    hitsuji.limb(cx + 6, by - 17, gx - .5, gy + .5, 3.4)
    end(flip, cx)
    # 音符（マイクの 上の 空。場所の 物と かさならない x＝40〜49 あたり。ぎゃくなら 左右を うつす）
    for (d, dy, c) in ((10, -40, 'W'), (15, -45, 'B')):
        note(cx - d - 5 if flip else cx + d, by + dy, c)
    return head, body
