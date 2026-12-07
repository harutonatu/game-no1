# 使い方: python3 mask_parts.py <id> <outmask>  … compose.py と同じ手順で組み立て、主役（end() で重ねたマス）と かげ を 'M'、背景を '.' にした地図を書く（リポジトリには書かない）
import os, sys, importlib
sys.dont_write_bytecode = True
P=os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','amai-parts'))
sys.path[:0]=[P, os.path.join(P,'parts')]
import lib, compose
idw, outp = sys.argv[1], sys.argv[2]
row=[r for r in compose.read_table() if r['id']==idw][0]
lib.reset()
bg=importlib.import_module(compose.PLACE[row['place']]); pose=importlib.import_module(compose.ANIMAL[row['animal']]+'_'+compose.ACT[row['act']])
h=compose.how(row['how'])
info=bg.draw(flip=h['bgflip'], sky=h['sky'], ground=h['ground'])
before=[r[:] for r in lib.g]
dx,rx,ry=getattr(pose,'SHADOW',(0,11,1.5)); sx=h['x']-dx if h['flip'] else h['x']+dx
lib.shadow(sx,h['y']-.5,rx,ry,info['floor'],info.get('shade','K'),1.0)
afterSh=[r[:] for r in lib.g]
subj=set()
orig_end=lib.end
def end2(*a,**k):
    s=orig_end(*a,**k); subj.update(s); return s
lib.end=end2
for mod in list(sys.modules.values()):
    if getattr(mod,'end',None) is orig_end: mod.end=end2
pose.draw(h['x'],h['y'],h['flip'])
lib.close_holes('W')
rows=[''.join(r) for r in lib.g]
ref=open(os.path.join(P,'out',idw+'.txt')).read().split()
assert rows==ref, 'out と一致しない'
m=[''.join('M' if (x,y) in subj else ('s' if afterSh[y][x]!=before[y][x] else '.') for x in range(len(rows[0]))) for y in range(len(rows))]
open(outp,'w').write('\n'.join(m)+'\n'); print('ok', sum(r.count('M') for r in m))
