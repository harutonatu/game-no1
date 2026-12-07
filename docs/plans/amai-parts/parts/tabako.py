# 小物：タバコ（くちばしに くわえる 白い 棒 と、上へ ながれる うすい けむり）。2026-12-07 に足した。
#   ユーザー「ひよこは煙草を吸っているように見えます。いっそのことタバコを吸っている様子にしてください。
#   （ひよこのみタバコを吸ってもよいことにします）　ふるまいを１つ増やしましょう。」→ ふるまい「タバコを すう」は ひよこだけに使う。
# draw(x, y, s, L, puff) … くちばしの先 x, y から 向き s（1＝右）へ 少し 下がる タバコ（W・ふち K・火 R と O）と、
#   火の先から 上へ ゆらゆら のぼる けむり（W のもくもく・かげ S。puff＝火の先からの ずれ dx・dy と 半径）。返り値：描いたマス。
from lib import *


def draw(x, y, s=1, L=7, puff=((0, -3, 1.4), (-1, -6, 1.9), (1, -10, 2.4), (-2, -14, 2.8), (0, -19, 3.2))):
    stick = set()
    for i in range(L + 1):
        yy = y + i // 4
        stick |= {(x + s * i, yy), (x + s * i, yy + 1)}
    stick = {p for p in stick if p in ALL}
    fill(stick, 'W')
    tx = x + s * L; ty = y + L // 4
    fire = {(tx, ty), (tx, ty + 1), (tx + s, ty), (tx + s, ty + 1)}
    fill(fire, 'R'); put(tx + s, ty, 'O')
    edge_ = {(a, b) for (a, b) in ({(p[0], p[1] - 1) for p in stick} | {(p[0], p[1] + 1) for p in stick}) if (a, b) not in stick and (a, b) not in fire and (x + s * -1 != a)}
    fill({p for p in edge_ if (p[0] - x) * s >= 2 and (p[0] - x) * s <= L + 1}, 'K')
    # けむり（火の先から 上へ。まるが ゆれながら 大きくなる）
    smoke = set()
    for (dx, dy, r) in puff:
        smoke |= ell(tx + s * dx + .5, ty + dy + .5, r, r * .85)
    smoke = {p for p in smoke if p in ALL}
    fill(smoke, 'W')
    fill(cells(smoke, lambda a, b: (a - s, b + 1) not in smoke and (a, b + 1) not in smoke), 'S')
    return stick | fire | smoke
