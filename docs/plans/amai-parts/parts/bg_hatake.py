# 場所の背景：はたけ（青い空・遠くの丘・おくへ のびる 土の うね に やさいの 葉と 実）。場所の大きな物は あかい なや と かかし の 2 つ。
# 2026-12-07 に足した（計画書 docs/plans/amai-more3.md §2.2。見本）。はなばたけ（よこの 花の帯・風車）と 見分けが つくよう、
#   地面は ななめに おくへ すぼまる うね（O）と みぞ（C）にし、うねの上に やさいの かぶ（葉 G・かげ D・実 R／O）を ならべた。
#   書き込みは v83 の こうえん・はなばたけ・もり と同じくらい（大きな物の ふち K は なやの やねと かかしだけ・小さな点は 少し）。
# 色：空 S・雲 W・太陽 Y・あぜ道 G・遠くの丘 G（光 Y）と D（光 G）・みぞ C・うね O・やさい 葉 G（かげ D）・実 R（トマト）・O（にんじん）・
#   なや（かべ R・かど と まど わく W・やね K・とびら C）・かかし（ぼう C・ふく B・ぼうし C・かお Y・目 K）・さく W。
# draw(flip, sky, ground, hz) … flip なら 左右が入れかわる（なやが左）。sky＝空の色（ふだん S）、
#   ground＝うねの色（ふだん O。みぞは C、ground=C のときは みぞ O）。hz＝地面の奥の線。
# 返り値：{"gy": 主役の足の下の目安, "floor": かげを落としてよい地面の色, "shade": かげの色}
from lib import *
import lib

# 書き込みの 入り切り（名前を 足すと 細かくなり、難しくなる）：barnrim plankline fence crowrim veggie2 cloud2
ON = set()


def mirror():
    for r in lib.g: r.reverse()
    for r in lib.base: r.reverse()
    d = {(W - 1 - x, y) for (x, y) in lib.decos}
    lib.decos.clear(); lib.decos.update(d)


def barn(x0, x1, gy, top):
    """なや（右）。かべ R（かど と 上の ふち W）・とびら C に W の X・まど W・やね K（左の 上の ふちに V の 1 行）。"""
    wall = rect(x0, top + 5, x1, gy)
    fill(wall, 'R')
    roof = poly([(x0 - 2, top + 6), ((x0 + x1) / 2 + .5, top - 2), (x1 + 3, top + 6)])
    fill(roof, 'K')
    fill(cells(roof, lambda x, y: (x, y - 1) not in roof and x < (x0 + x1) / 2 + 1), 'V')
    fill(cells(wall, lambda x, y: x in (x0, x1) or y == top + 5), 'W')
    dx0 = (x0 + x1) // 2 - 3
    door = rect(dx0, gy - 8, dx0 + 6, gy)
    fill(door, 'C'); fill(edge(door) - cells(door, lambda x, y: y == gy), 'W')
    fill(line(dx0, gy - 8, dx0 + 6, gy) | line(dx0 + 6, gy - 8, dx0, gy), 'W')
    win = rect((x0 + x1) // 2 - 1, top + 6, (x0 + x1) // 2 + 1, top + 8)
    fill(win, 'W'); put((x0 + x1) // 2, top + 7, 'K')
    if 'plankline' in ON:
        for xx in range(x0 + 2, x1, 3):
            fill(cells(wall - door, lambda x, y: x == xx and y > top + 5), 'O')
    if 'barnrim' in ON: fill(edge(wall | roof), 'K')
    return wall | roof


def scarecrow(x, gy):
    """かかし（左）。ぼう C・よこぼう C・ふく B（すそ V）・手 Y（わら）・かお Y（あご O・目と口 K・ほっぺ P）・ぼうし C（つば K・リボン R）。"""
    post = rect(x - 1, gy - 22, x, gy)
    fill(post, 'C')
    bar = rect(x - 9, gy - 18, x + 9, gy - 17)
    fill(bar, 'C')
    shirt = poly([(x - 5, gy - 19), (x + 5, gy - 19), (x + 6, gy - 9), (x - 6, gy - 9)]) | rect(x - 8, gy - 19, x + 8, gy - 16)
    fill(shirt, 'B')
    fill(cells(shirt, lambda a, b: (a, b + 1) not in shirt), 'V')
    fill({(x - 10, gy - 18), (x - 10, gy - 17), (x - 11, gy - 19), (x - 11, gy - 16), (x + 9, gy - 18), (x + 9, gy - 17), (x + 10, gy - 19), (x + 10, gy - 16)}, 'Y')
    face = ell(x, gy - 23, 3.6, 3.4)
    fill(face, 'Y'); fill(cells(face, lambda a, b: (a, b + 1) not in face), 'O')
    fill({(x - 3, gy - 23), (x - 2, gy - 24), (x - 1, gy - 23), (x + 1, gy - 23), (x + 2, gy - 24), (x + 3, gy - 23),
          (x - 1, gy - 21), (x, gy - 21)}, 'K')
    fill({(x - 3, gy - 22), (x + 3, gy - 22)}, 'P')
    hat = rect(x - 6, gy - 26, x + 5, gy - 26) | ell(x - .5, gy - 28, 3.4, 2.4)
    fill(hat, 'C'); fill(cells(hat, lambda a, b: b == gy - 26), 'K')
    fill(rect(x - 3, gy - 27, x + 2, gy - 27), 'R')
    if 'crowrim' in ON: fill(edge(shirt | face), 'K')
    return post | bar | shirt | face | hat


def veggie(x, y, s, kind):
    """やさいの かぶ（葉 G・かげ D、実 R＝トマト／O＝にんじんの かた）。s は 大きさ（0.6〜1.6）。"""
    leaf = ell(x, y - 1.2 * s, 2.2 * s, 1.5 * s) | ell(x - 1.4 * s, y - .4 * s, 1.4 * s, 1.1 * s) | ell(x + 1.4 * s, y - .4 * s, 1.4 * s, 1.1 * s)
    for (a, b) in leaf: deco(a, b, 'G')
    for (a, b) in leaf:
        if (a, b + 1) not in leaf: deco(a, b, 'D')
    if s >= 1.0:
        c = 'R' if kind else 'O'
        fr = {(int(x), int(y - 1.2 * s)), (int(x) + 1, int(y - 1.2 * s))} if kind else {(int(x), int(y)), (int(x), int(y) - 1)}
        for (a, b) in fr: deco(a, b, c)


def draw(flip=False, sky=None, ground=None, hz=19):
    sky = sky or 'S'; ground = ground or 'O'
    furrow = 'C' if ground != 'C' else 'O'
    base_fill(rect(0, 0, 63, hz), sky)
    sun_ = ell(2, 1, 5, 4); fill(sun_, 'Y')
    for (cx, cy, w) in ((21, 2, 5), (41, 3, 4)):
        m = ell(cx, cy, w, 1.6) | ell(cx - w * .4, cy - 1, w * .6, 1.5) | ell(cx + w * .4, cy - 1.2, w * .5, 1.4)
        fill(m, 'W' if sky != 'W' else 'S')
    # 遠くの なだらかな 丘 2 だん（おく G・手前 D。上の ふちに 光）
    hill1 = {(x, y) for (x, y) in rect(0, hz - 11, 63, hz) if y >= hz - 7 - 3 * math.sin(x / 10 + 2.2)}
    fill(hill1, 'G'); fill(cells(hill1, lambda x, y: (x, y - 1) not in hill1), 'Y')
    hill = {(x, y) for (x, y) in rect(0, hz - 7, 63, hz) if y >= hz - 3 - 2.6 * math.sin(x / 8 + .5)}
    fill(hill, 'D')
    fill(cells(hill, lambda x, y: (x, y - 1) not in hill), 'G')
    # 地面：おくの 一点（32, hz-9）へ すぼまる うね（ground）と みぞ（furrow）。まん中は 草の あぜ道（G）。
    gr = rect(0, hz + 1, 63, 47)
    base_fill(gr, furrow)
    vy = hz - 9
    for (x, y) in gr:
        a = (x + .5 - 32) / (y + .5 - vy)          # おくへの 向き（-1.6〜1.6）
        if abs(a) < .32:                           # まん中の 草の あぜ道（G）
            base_fill({(x, y)}, 'G' if ground != 'G' else 'Y'); continue
        if y < hz + 3: continue                    # いちばん おくは うねを 描かない
        k = (abs(a) - .32) / .3
        if k % 1 < .55:
            base_fill({(x, y)}, ground)
    # うねの上の やさい（うね 1 本に 2〜3 かぶ。手前ほど 大きい）
    for side in (-1, 1):
        for i, ar in enumerate((.32 + .3 * .27, .32 + .3 * 1.27, .32 + .3 * 2.27, .32 + .3 * 3.27)):
            for y in (hz + 9, hz + 20):
                x = 32 + side * ar * (y - vy)
                if not 1 <= x <= 62: continue
                s = .7 + (y - hz) / 26
                veggie(x, y, s, (i + (y > hz + 10)) % 2 == 0)
    # 大きな物：なや（右）と かかし（左）。小さな物：さく（なやの 左）
    barn(51, 62, hz + 3, hz - 12)
    if 'fence' in ON:
        f = set()
        for y in (hz - 1, hz + 1): f |= rect(38, y, 47, y)
        for px in range(38, 48, 3): f |= rect(px, hz - 3, px, hz + 2)
        fill(f, 'W')
    scarecrow(9, hz + 18)
    if flip: mirror()
    return {"gy": 46, "floor": furrow + ground + 'GD', "shade": 'K'}
