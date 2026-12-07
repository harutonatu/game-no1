# 動物 × ふるまい：ひよこが おやつを たべる（立って、手前の はねで 三色だんごの くしを 持ち、いちばん上の だんごを
#   くちばしで ぱくり。目は にっこり。だんごの 上に おいしい の きらり）。2026-12-07 に足した（組 G）。
# draw(cx, by, flip) … cx＝体のまん中、by＝足の下。返り値：(頭, 胴体)。だんごは くちばしの 前（右）。
from lib import *
import hiyoko
from hiyoko_nawatobi import leg

SHADOW = (2, 13, 1.5)


def dango(x, y, r=3.2, step=6):
    """三色だんご：くし（C・ふち K）に 上から P・W・G の 3 つの まる（かげ 左下・ふち K）。x は くしの x、y は いちばん上の まるの まん中。
    返り値：描いたマス。"""
    st = rect(x - .5, y - r - 1, x + .5, y + 2 * step + r + 4)
    fill(st, 'C'); fill(edge(st) - {p for p in st if p[1] < y + 2 * step + r}, 'K')
    m_all = set(st)
    for i, (c, sh) in enumerate((('P', 'R'), ('W', 'S'), ('G', 'D'))):
        cy = y + i * step
        m = ell(x + .5, cy + .5, r + .3, r)
        fill(m, c)
        fill(cells(m, lambda a, b: (a - 1, b) not in m or (a, b + 1) not in m), sh)
        fill(edge(m), 'K')
        hi = (x + 1, cy - 1) if c != 'W' else None
        if hi: put(hi[0], hi[1], 'W')
        m_all |= m
    return m_all


def draw(cx, by, flip=False):
    begin()
    leg(cx - 4, by, dark=True)
    head, body = hiyoko.body_head(cx, by, lift=4)
    leg(cx + 2, by)
    hx, hy = cx + 3, by - 25
    hiyoko.tuft(hx, hy)
    # だんご（いちばん上の まるが くちばしの 先に くる。くちばしを 上に 重ねて ぱくり）
    dango(hx + 15, hy - 2)
    hiyoko.face(hx, hy, eyes='happy', beak='open')
    # 手前の はね（くしの 下を 持つ）
    hiyoko.wing(cx + 1, by - 13, cx + 17, by - 11, 5.2)
    end(flip, cx)
    s = -1 if flip else 1
    X = lambda dx: cx + s * dx - (1 if flip else 0)
    sparkle(X(22), by - 33, 'W')
    sparkle(X(13), by - 39, 'Y')
    return head, body
