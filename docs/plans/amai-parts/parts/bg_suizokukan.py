# 場所の背景：すいぞくかん（中の場所。おくの かべ いっぱいの 大きな 水そう〔水 B・上から さす 光 S・すな Y・海そう G／D〕と、手前の ゆか）。
#   場所の大きな物は 水そうの中の 大きな えい と サンゴの いわ の 2 つ。小さな物は 小さな さかな 3 びき と あわ。
# 2026-12-07 に足した（計画書 docs/plans/amai-more3.md §2.2。見本）。うみべ（外の すなはま・空）と 見分けが つくよう、
#   上と 下に 水そうの わく（K）を 描き、ゆかは 中の 色（V）にした。書き込みは v83 の こうえん・はなばたけ・もり と同じくらい。
# 色：水 B・光 S・水面ちかくの 光の 帯 S（なみの 形）・すな Y（かげ O）・海そう G（かげ D）・えい V（おなか P・目 K）・いわ C（光 O）・サンゴ R／P・
#   さかな O・Y・R（目 K）・あわ W・わく K・ゆか V（水の 光の うつり B）。
# draw(flip, sky, ground, hz) … flip なら 左右が入れかわる（えいが左・いわが右）。sky＝水の色（ふだん B）、
#   ground＝ゆかの色（ふだん V）。hz＝水そうの 下の わく。
# 返り値：{"gy": 主役の足の下の目安, "floor": かげを落としてよい地面の色, "shade": かげの色}
from lib import *
import lib

# 書き込みの 入り切り（名前を 足すと 細かくなり、難しくなる）：rays fishfin reflect raybelly
ON = {'rays', 'reflect'}


def mirror():
    for r in lib.g: r.reverse()
    for r in lib.base: r.reverse()
    d = {(W - 1 - x, y) for (x, y) in lib.decos}
    lib.decos.clear(); lib.decos.update(d)


def ray(cx, cy):
    """大きな えい（右上。ひし形の 体 V・おなか側の 光 P・目 K・長い しっぽ K）。"""
    m = poly([(cx - 9, cy + 1), (cx - 1, cy - 4), (cx + 2, cy - 3), (cx + 9, cy + 2), (cx + 1, cy + 4), (cx - 2, cy + 4)])
    fill(m, 'V')
    if 'raybelly' in ON: fill(cells(m, lambda x, y: (x, y + 1) not in m), 'P')
    else: fill(cells(m, lambda x, y: (x, y + 1) not in m and abs(x - cx) < 5), 'P')
    fill({(cx - 2, cy - 2), (cx + 1, cy - 1)}, 'K')
    fill(line(cx + 1, cy + 4, cx + 3, cy + 9), 'K')
    return m


def rock(x0, gy):
    """サンゴの いわ（左。いわ C・光 O・ふち K、上に サンゴ R と P）。x0 は 左はし、gy は すなの 上。"""
    m = poly([(x0, gy + 1), (x0 + 1, gy - 6), (x0 + 5, gy - 10), (x0 + 11, gy - 9), (x0 + 15, gy - 4), (x0 + 16, gy + 1)])
    fill(m, 'C'); fill(cells(m, lambda x, y: (x, y - 1) not in m or (x, y - 2) not in m), 'O'); fill(edge(m), 'K')
    cor = set()
    for (bx, h) in ((x0 + 4, 7), (x0 + 9, 9)):
        c = rect(bx, gy - 9 - h, bx + 1, gy - 9) | rect(bx - 2, gy - 9 - h + 2, bx - 2, gy - 12) | rect(bx + 3, gy - 9 - h + 3, bx + 3, gy - 11)
        c |= {(bx - 1, gy - 12), (bx + 2, gy - 11)}
        cor |= c
    fill(cor - m, 'R')
    fill(cells(cor - m, lambda x, y: (x, y - 1) not in cor), 'P')
    return m | cor


def fish(x, y, c, s=1):
    """小さな さかな（体 c・しっぽ c・目 K）。s＝向き。"""
    m = ell(x, y, 2.6, 1.6) | {(x - s * 3, y - 1), (x - s * 3, y), (x - s * 4, y - 2), (x - s * 4, y), (x - s * 4, y + 1), (x - s * 3, y + 1)}
    m = {(int(a), int(b)) for (a, b) in m}
    fill(m, c)
    put(int(x + s * 1), int(y - 1), 'K')
    return m


def seaweed(x, gy, h, ph=0):
    """海そう（ゆれる 太さ 2 の 帯 G・かげ D）。"""
    m = set()
    for y in range(gy - h, gy + 1):
        xx = x + int(round(1.3 * math.sin((y + ph) / 2.6)))
        m |= {(xx, y), (xx + 1, y)}
    fill(m, 'G'); fill(cells(m, lambda a, b: (a - 1, b) not in m), 'D')
    return m


def draw(flip=False, sky=None, ground=None, hz=33):
    water = sky or 'B'; floor = ground or 'V'
    lite = 'S' if water != 'S' else 'W'
    # 水そう（上の わく K・水面ちかくの 光の 帯 S（なみの 形）・水 B）
    base_fill(rect(0, 0, 63, hz), water)
    fill(rect(0, 0, 63, 1), 'K')
    surf = {(x, y) for x in range(64) for y in range(2, 9) if y <= 6 + 1.4 * math.sin(x / 3.2)}   # 光の あたる 水面ちかく（なみの 形）
    fill(surf, lite)
    if 'rays' in ON:      # 上から ななめに さす 光（太さ 2 の 帯 3 本。下へ いくほど 切れる）
        for x0 in (6, 25, 45):
            for y in range(7, 24):
                for k in (0, 1):
                    x = x0 + k + (y - 7) // 2
                    if (y < 14 or (x + y) % 2 == 0) and 0 <= x < 64: deco(x, y, lite)
    # すな（Y・すなの もり上がり O）
    sand = {(x, y) for (x, y) in rect(0, hz - 6, 63, hz - 2) if y >= hz - 3 - 1.6 * math.sin(x / 6)}
    fill(sand, 'Y'); fill(cells(sand, lambda x, y: (x, y - 1) not in sand and (x + y) % 2 == 0), 'O')
    # 海そう（左と右に）
    for (x, h, ph) in ((19, 12, 0), (22, 8, 3), (41, 10, 1), (60, 13, 2)):
        seaweed(x, hz - 3, h, ph)
    # 大きな物：えい（右上）・サンゴの いわ（左）
    ray(50, 9)
    rock(1, hz - 3)
    # 小さな物：さかな 3 びき・あわ
    fish(35, 7, 'O', 1); fish(11, 6, 'Y', -1); fish(54, 21, 'R', -1)
    for (x, y) in ((25, 9), (26, 6), (25, 3)):
        fill({(x, y)}, 'W')
    # 下の わく（K）と ゆか（floor。わくの 下に 水の光の うつり）
    fill(rect(0, hz - 1, 63, hz), 'K')
    gr = rect(0, hz + 1, 63, 47)
    base_fill(gr, floor)
    if 'reflect' in ON:
        for (x, y) in gr:
            if y <= hz + 3 and (x + y) % 4 == 0 and (x // 8) % 2 == 0: deco(x, y, water)
    if flip: mirror()
    return {"gy": 46, "floor": floor + water, "shade": 'K'}
