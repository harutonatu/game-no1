# 使い方: python3 mask_more2.py <id> <outmask> … amai-more2/<id>.py を写しで流し、各マスを最後に描いた「この絵」の行の種類で分ける
#   b＝背景（bg_flower flower_row tulip cloud sky）・o＝場所の物（sunflower butterfly）・M＝主役ほか・'.'＝元の絵で空き（bg.py がうめた）
import sys, re, os, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
sys.dont_write_bytecode = True
idw, outp = sys.argv[1], sys.argv[2]
src = open(os.path.join(ROOT, 'docs/plans/amai-more2', idw + '.py')).read()
lines = src.split('\n')
start = next(i for i, l in enumerate(lines) if l.startswith('# ---- この絵 ----'))
def kind(ln):
    t = lines[ln - 1]
    # for ループの中身は 親の行を見る
    j = ln - 1
    while t.startswith(' ') and j > 0: j -= 1; t = lines[j] if not lines[j].startswith(' ') else t
    if re.search(r'\b(bg_flower|flower_row|tulip|cloud|sky)\(', lines[ln-1]) or re.search(r'\b(bg_flower|flower_row|tulip|cloud|sky)\(', t): return 'b'
    if re.search(r'\b(sunflower|butterfly|cloud)\(', lines[ln-1]) or (re.search(r'\bbg_flower\(', lines[ln-1]) and False): return 'o'
    return 'M'
src = src.replace("def put(x, y, c):\n    if 0 <= x < W and 0 <= y < H:\n        g[y][x] = c",
"def put(x, y, c):\n    if 0 <= x < W and 0 <= y < H:\n        g[y][x] = c\n        _f = sys._getframe(); _cl = False\n        while _f.f_code.co_name != '<module>':\n            _cl = _cl or _f.f_code.co_name in ('cloud', 'sunflower', 'butterfly'); _f = _f.f_back\n        OWN[y][x] = -1 if _cl else _f.f_lineno")
assert 'OWN[y][x]' in src
lines = src.split('\n')
G = {'__name__': '__main__', '__file__': '/nonexistent/x.py', 'sys': sys}
G['OWN'] = [[0] * 64 for _ in range(48)]
SRCOUT = tempfile.mkdtemp(prefix='amai-calm-')  # 元の .py が書き出す先（捨てる）
code = src.replace("here = os.path.dirname(os.path.abspath(__file__))", "here = %r" % SRCOUT)
exec(compile(code, idw + '.py', 'exec'), G)
g, OWN = G['g'], G['OWN']
ref = open(os.path.join(ROOT, 'docs/plans/amai-more2', idw + '.txt')).read().split()
ys = [y for y in range(48) if any(c != '.' for c in g[y])]
xs = [x for x in range(64) if any(g[y][x] != '.' for y in range(48))]
Y0, Y1, X0, X1 = ys[0], ys[-1], xs[0], xs[-1]
rows = [''.join(g[y][X0:X1 + 1]) for y in range(Y0, Y1 + 1)]
assert rows == ref, '元の絵と合わない'
m = [''.join('.' if g[y][x] == '.' or OWN[y][x] == 0 else ('o' if OWN[y][x] == -1 else kind(OWN[y][x])) for x in range(X0, X1 + 1)) for y in range(Y0, Y1 + 1)]
open(outp, 'w').write('\n'.join(m) + '\n')
from collections import Counter; print(idw, Counter(''.join(m)))
