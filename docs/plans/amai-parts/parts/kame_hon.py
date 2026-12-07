# 動物 × ふるまい：かめが ほんを よむ（すわって 足を 前へ なげだし、ひらいた 本を 両手で もって 下を 見る）。
#   2026-12-07 に足した（組 J）。
# draw(cx, by, flip) … cx＝体のまん中、by＝おしりの下。返り値：(頭, 首と胴体)。本は 体の 前（右）。
from lib import *
import kame, hon

SHADOW = (3, 17, 1.6)


def face_down(hx, hy):
    """下を 見る 目（上の まぶたの 線 と 下に よった ひとみ）・ほっぺ・にっこり口。"""
    ex = hx + 2
    fill({(ex - 1, hy - 1), (ex, hy - 1), (ex + 1, hy - 1), (ex + 2, hy - 1)}, 'K')
    fill(rect(ex, hy, ex + 1, hy + 1), 'K'); put(ex + 1, hy, 'W')
    fill({(hx - 2, hy + 2), (hx - 1, hy + 2), (hx - 2, hy + 3)}, 'P')
    fill({(hx + 3, hy + 3), (hx + 4, hy + 4), (hx + 5, hy + 4), (hx + 6, hy + 3)}, 'K')


def draw(cx, by, flip=False):
    begin()
    # 奥の足（前へ なげだす）
    kame.limb(cx - 1, by - 4, cx + 6, by - 3, 4.6, dark=True)
    # こうら・おなか（すわって すこし うしろへ もたれる）
    sh = kame.shell(cx - 5, by - 14, 10, 12)
    bl = kame.belly(cx + 2, by - 13, 5.6, 9)
    body = sh | bl
    # 手前の足（前へ なげだす）
    kame.limb(cx + 2, by - 3, cx + 11, by - 2, 4.8)
    # 首と 頭（前へ かがんで 本を 見る）
    hx, hy = cx + 7, by - 28
    neck = line(cx + 1, by - 20, cx + 4, by - 26, 7.6)
    kame.skin(neck)
    head = kame.head(hx, hy)
    face_down(hx + 1, hy - 1)
    # 両手（本の うしろ）→ 本（ひざの 上・顔の 下）→ 本の 左右の はしを もつ 手の先
    kame.limb(cx + 1, by - 17, cx + 5, by - 12, 3.8, dark=True)
    kame.limb(cx + 6, by - 16, cx + 19, by - 12, 4)
    hon.draw(cx + 13, by - 13, w=7, h=5, cover='R')
    for (hx0, hy0) in ((cx + 4.5, by - 10.5), (cx + 22.5, by - 10.5)):
        kame.skin(ell(hx0, hy0, 2.3, 2.3))
    end(flip, cx)
    return head, neck | body
