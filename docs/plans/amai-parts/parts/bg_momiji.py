# 場所の背景：もみじの やま（秋。青い空・おくの 山なみ〔V〕と 赤や きいろに そまった 山〔R・O・Y〕・手前の 落ち葉の 小道）。
#   場所の大きな物は 大きな もみじの木（赤）と いちょうの木（きいろ）の 2 つ。季節 aki（初めての「あき」の札）。
# 2026-12-07 に足した（計画書 docs/plans/amai-more3.md §2.2。見本）。もり（こい みどりの 森・みき）・はなばたけ（よこの 花の帯）と
#   見分けが つくよう、山の形を 大きく 見せ、色は 赤・オレンジ・きいろ を 中心にした。書き込みは v83 の こうえん・はなばたけ・もり と同じくらい。
# 色：空 S・雲 W・おくの 山 V（光 P）・山の 木々 R／O／Y（まるい かたまり）・地面 O（ground）・小道 C・落ち葉 R／Y・
#   もみじの木（みき C・ふち K・葉 R・光 O）・いちょうの木（みき C・葉 Y・光 W・かげ O）。
# draw(flip, sky, ground, hz) … flip なら 左右が入れかわる（もみじが右・いちょうが左）。sky＝空の色（ふだん S）、
#   ground＝地面の色（ふだん O。小道は C）。hz＝地面の奥の線。
# 返り値：{"gy": 主役の足の下の目安, "floor": かげを落としてよい地面の色, "shade": かげの色}
from lib import *
import lib

# 書き込みの 入り切り（名前を 足すと 細かくなり、難しくなる）：leafdot trunkrim falling hillhi
ON = {'falling'}


def mirror():
    for r in lib.g: r.reverse()
    for r in lib.base: r.reverse()
    d = {(W - 1 - x, y) for (x, y) in lib.decos}
    lib.decos.clear(); lib.decos.update(d)


def momiji_tree(x, gy):
    """もみじの木（左）。みき C（ふち K。上で 2 つに わかれる）・葉の かたまり R（右上に 光 O・下の ふち K・ところどころ Y の 葉）。
    x は みきの まん中。"""
    tr = rect(x - 1, gy - 13, x + 1, gy) | rect(x - 2, gy - 2, x + 2, gy) | line(x, gy - 12, x + 4, gy - 17, 2) | line(x, gy - 11, x - 4, gy - 16, 2)
    fill(tr, 'C'); fill(cells(tr, lambda a, b: (a - 1, b) not in tr), 'K')
    crown = set()
    lumps = ((-5, -17, 4, 3.4), (5, -17, 4, 3.4), (-7, -22, 3.6, 3.2), (7, -22, 3.6, 3.2), (0, -20, 5.4, 4),
             (-3.5, -26, 4, 3.4), (3.5, -26, 4, 3.4), (0, -29.5, 3.4, 2.6))
    for (dx, dy, rx, ry) in lumps:
        lm = ell(x + dx, gy + dy, rx, ry)
        fill(lm, 'R')
        fill(cells(lm, lambda a, b: (a + 1, b - 1) not in lm and (a, b + 1) in lm), 'O')
        crown |= lm
    crown |= ell(x, gy - 22, 6, 5.5)          # まん中の すき間を うめる
    fill(ell(x, gy - 22, 6, 5.5), 'R')
    fill(cells(crown, lambda a, b: (a + 2, b - 2) not in crown and (a + 1, b - 1) in crown and (a, b + 2) in crown), 'O')
    fill(edge(crown), 'K')
    if 'leafdot' in ON:
        for (a, b) in crown:
            if hsh(a, b, 41) < 45 and (a, b + 1) in crown and (a - 1, b) in crown: put(a, b, 'Y')
    return tr | crown


def ichou_tree(x, gy):
    """いちょうの木（右）。みき C・まるい 葉の かたまり Y（右上に 光 W・左下に かげ O・ふち K）。"""
    tr = rect(x - 1, gy - 10, x + 1, gy)
    fill(tr, 'C'); fill(cells(tr, lambda a, b: (a - 1, b) not in tr), 'K')
    crown = set()
    for (dx, dy, rx, ry) in ((0, -17, 6.5, 5.5), (-4, -12, 4, 3.4), (4, -12, 4, 3.4), (0, -23, 4.5, 3.6)):
        lm = ell(x + dx, gy + dy, rx, ry)
        fill(lm, 'Y'); fill(cells(lm, lambda a, b: (a - 1, b + 1) not in lm and (a, b - 1) in lm), 'O')
        crown |= lm
    fill(cells(crown, lambda a, b: (a + 1, b - 1) not in crown and (a, b + 1) in crown and (a - 1, b) in crown), 'W')
    fill(edge(crown), 'K')
    return tr | crown


def leaf(x, y, c='R'):
    """地面の 大きな もみじの葉（5 つの とがり。5×5）。"""
    m = {(x, y - 2), (x - 2, y - 1), (x - 1, y - 1), (x, y - 1), (x + 1, y - 1), (x + 2, y - 1), (x - 1, y), (x, y), (x + 1, y),
         (x - 2, y + 1), (x, y + 1), (x + 2, y + 1), (x, y + 2)}
    for (a, b) in m: deco(a, b, c)


def draw(flip=False, sky=None, ground=None, hz=25):
    sky = sky or 'S'; ground = ground or 'O'
    path_c = 'C' if ground != 'C' else 'Y'
    base_fill(rect(0, 0, 63, hz), sky)
    for (cx, cy, w) in ((20, 3, 4), (47, 2, 4)):
        m = ell(cx, cy, w, 1.6) | ell(cx - w * .4, cy - 1, w * .6, 1.5) | ell(cx + w * .4, cy - 1.2, w * .5, 1.4)
        fill(m, 'W' if sky != 'W' else 'S')
    # おくの 高い 山（V。とがった 山の上に 光 P の すじ）
    far = {(x, y) for (x, y) in rect(0, 3, 63, hz) if y >= 4 + abs(x - 49) * .55 or y >= 7 + abs(x - 17) * .6}
    fill(far, 'V'); fill(cells(far, lambda x, y: (x, y - 1) not in far), 'P')
    # 秋に そまった 手前の 山（R に O と Y の まるい 木々）
    near = {(x, y) for (x, y) in rect(0, 8, 63, hz) if y >= 11 + abs(x - 54) * .4 or y >= 13 + abs(x - 10) * .45}
    fill(near, 'R')
    for (i, yy) in enumerate(range(11, hz + 2, 3)):
        for xx in range(-3 + (i % 2) * 2, 66, 4):
            v = hsh(xx, yy, 13)
            if v < 380: continue
            c = 'O' if v < 720 else 'Y'
            r = 1.6 + (v % 7) / 6
            fill(ell(xx + (v % 3) - 1, yy, r, r * .8) & near, c)
    fill(cells(near, lambda x, y: (x, y - 1) not in near), 'K')
    # 地面（ground）と おくへ のびる 小道（path_c。右へ まがる）
    gr = rect(0, hz + 1, 63, 47)
    base_fill(gr, ground)
    path = poly([(42, hz + 1), (47, hz + 1), (64, 37), (64, 48), (50, 48)])
    base_fill(path, path_c)
    # 落ち葉（地面に 小さな 葉 R と Y、大きな もみじの葉 3 まい）
    if 'falling' in ON:
        for (x, y) in gr:
            v = hsh(x, y, 9)
            if v < 22 and y > hz + 2 and (x + 1, y) in gr and at(x, y) != path_c:
                c = 'R' if v < 12 else 'Y'
                deco(x, y, c); deco(x + 1, y, c)
    for (x, y, c) in ((5, 43, 'R'), (19, 30, 'R'), (58, 44, 'Y')):
        leaf(x, y, c)
    # 大きな物：もみじの木（左）・いちょうの木（右）
    momiji_tree(9, hz + 12)
    ichou_tree(57, hz + 6)
    # 空を まう 葉（3 まい）
    for (x, y, c) in ((22, 9, 'R'), (36, 13, 'Y'), (17, 6, 'O')):
        fill({(x, y), (x + 1, y), (x, y + 1)}, c)
    if flip: mirror()
    return {"gy": 46, "floor": ground + path_c + 'RY', "shade": 'K'}
