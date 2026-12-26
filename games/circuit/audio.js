// 音（WebAudio・全部その場で合成。外部ファイルなし）。three.js に依存しない。
// ------------------------------------------------------------------
// const audio = createAudio()
// audio.resume()            音を始める/再開。最初の操作（指・キー・クリック）では自動でも呼ばれる（iOS の決まり）
// audio.update(dt, playerState|null, otherStates[], { camera, inTunnel, wet, paused, camPos:{x,y,z}, camYaw })  毎フレーム
//     playerState / otherStates は約束の state。camera は 'cockpit' のとき車内のこもった音・ほかは外の音
//     inTunnel は true/false（0..1 でもよい）。wet 0..1。camYaw は進行方向と同じ向き（前=(sin yaw, cos yaw)）
//     メニューなど車の音がいらないときは playerState=null（なめらかに消える）
// audio.setListener(camera) three のカメラを渡すと camPos/camYaw の代わりに使う（渡さなくてもよい）
// audio.setEngine(spec, id) 車を決めたとき 1 回。spec.engine（'v8'|'v8f'|'v10'|'v12'|'f6'|'v6t'|'i5t'|'i4'|'i4t'）があればそれ、無ければ cyl（気筒数）・redline・turbo から選ぶ
// audio.setOthers([spec,...]) otherStates と同じ順の車の spec（任意。無ければ順に違う音にする）
// audio.sfx(name, vol=1)    名前：SFX_NAMES を見る
//     uiMove uiOk uiBack uiStart uiNo / lightOn lightGo / lap best sector finish / overtake overtaken / warn / shutter
// audio.music('menu'|'race'|'result'|null)
// audio.volumes             { master, engine, music, sfx } 0..1。代入するとすぐ効く。Object.assign(audio.volumes, {...}) も可
// audio.applySettings(ui.settings)   設定の volMaster/volEngine/volMusic/volSfx をまとめて反映
// audio.state               'off'|'suspended'|'running'
// audio.dispose()
// 信号の音は state からは鳴らない。race の lights が変わったとき sfx('lightOn')、go で sfx('lightGo') を呼ぶこと。
// 変速・アフターファイア・ターボ・タイヤ・風・縁石・芝・衝突・こすれ・雨は state から自動で鳴る。
// 最後に compressor と soft clip を通すので、出力の山は必ず 1.0 未満。
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
export const SFX_NAMES = ['uiMove', 'uiOk', 'uiBack', 'uiStart', 'uiNo', 'lightOn', 'lightGo', 'lap', 'best', 'sector', 'finish', 'overtake', 'overtaken', 'warn', 'shutter'];

// ---- エンジンの種類。fire=点火の位置(2回転=1)と、どちらの排気管か ----
const even = (n, banks) => Array.from({ length: n }, (_, i) => [i / n, banks[i % banks.length]]);
export const ENGINES = {
  // prim/tail=排気管を波が往復する時間(ms)、fb=響きの強さ、bright=明るさ、rough=ばらつき、low=低音、intake=吸気、turbo
  v8: { fire: even(8, [0, 1, 1, 0, 1, 0, 0, 1]), prim: [3.1, 3.5], tail: [8.6, 9.5], fb: .56, bright: .82, rough: .13, low: 1.15, intake: .8, turbo: 0, w: .034, lvl: 1 },
  v8f: { fire: even(8, [0, 1]), prim: [2.2, 2.35], tail: [6.1, 6.6], fb: .6, bright: 1.12, rough: .12, low: .85, intake: 1, turbo: 0, w: .03, lvl: 1 },
  v10: { fire: even(10, [0, 1]), prim: [1.9, 2.02], tail: [5.3, 5.8], fb: .6, bright: 1.2, rough: .115, low: .8, intake: 1, turbo: 0, w: .029, lvl: 1 },
  v12: { fire: even(12, [0, 1]), prim: [1.75, 1.85], tail: [5.0, 5.4], fb: .58, bright: 1.1, rough: .1, low: .85, intake: .9, turbo: 0, w: .028, lvl: 1 },
  f6: { fire: even(6, [0, 1]), prim: [2.45, 2.7], tail: [6.9, 7.4], fb: .62, bright: 1.05, rough: .125, low: .95, intake: 1.1, turbo: 0, w: .034, lvl: 1.05 },
  v6t: { fire: even(6, [0, 1]), prim: [2.9, 3.05], tail: [8.2, 8.9], fb: .5, bright: .78, rough: .09, low: 1.05, intake: .75, turbo: 1, w: .04, lvl: 1.05 },
  i5t: { fire: [[0, 0], [.203, 0], [.4, 0], [.597, 0], [.803, 0]], prim: [2.75, 3.0], tail: [7.4, 8.1], fb: .57, bright: .95, rough: .15, low: .7, intake: .95, turbo: 1, w: .036, lvl: 1.08 },
  i4: { fire: even(4, [0]), prim: [2.15, 2.3], tail: [6.2, 6.7], fb: .6, bright: 1.1, rough: .13, low: .5, intake: 1.35, turbo: 0, w: .034, lvl: 1.1 },
  i4t: { fire: [[0, 0], [.252, 0], [.5, 0], [.747, 0]], prim: [2.6, 2.75], tail: [7.7, 8.3], fb: .54, bright: .86, rough: .1, low: .6, intake: .9, turbo: 1, w: .036, lvl: 1.1 },
};
export function pickEngine(spec = {}) {
  const e = spec.engine || spec.sound; const k = typeof e === 'string' ? e : e && (e.type || e.kind); if (k && ENGINES[k]) return k;
  const c = num(spec.cyl); if (c === 5) return 'i5t'; if (c === 4) return num(spec.redline, 7500) >= 7600 ? 'i4' : 'i4t'; if (c === 10) return 'v10'; if (c === 12) return 'v12'; if (c === 6) return spec.turbo ? 'v6t' : 'f6'; if (c === 8) return num(spec.redline, 7500) >= 8000 ? 'v8f' : 'v8';
  const r = num(spec.redline, 7500), t = !!(spec.turbo || spec.boost); if (t) return num(spec.power) > 330 ? 'v6t' : 'i4t';
  return r >= 8900 ? 'v10' : r >= 8300 ? 'v8f' : r >= 7700 ? 'f6' : 'v8';
}

// ---- AudioWorklet の中身（文字列。まとめる道具で名前が変わっても壊れない） ----
const WORKLET = `
class E extends AudioWorkletProcessor{
 static get parameterDescriptors(){const p=(name,defaultValue,minValue,maxValue)=>({name,defaultValue,minValue,maxValue,automationRate:'k-rate'});
  return[p('rpm',900,0,16000),p('load',0,0,1),p('gain',0,0,4),p('crackle',0,0,1),p('cut',0,0,1),p('boost',0,0,2)];}
 constructor(o){super();const c=o.processorOptions;this.seed=c.seed||1;this.ph=0;this.rpm=900;this.load=0;this.g=0;this.lite=!!c.lite;this.dead=false;
  const mk=n=>({b:new Float32Array(4096),i:0,lp:0,d:n});
  this.p=[mk(0),mk(0)];this.t=[mk(0),mk(0)];this.s={b1:0,b2:0,n1:0,n2:0,i1:0,i2:0,dcL:0,dcR:0,xL:0,xR:0,lL:0,lR:0,l2L:0,l2R:0,m1:0,m2:0,bL:0,bR:0,eL:0,eR:0,fL:0,fR:0,pop:0,popN:0,wh:0,tu:0,tb:0,lim:0,env:0};
  this.set(c.eng);this.port.onmessage=e=>{if(e.data==='stop')this.dead=true;else if(e.data.eng)this.set(e.data.eng);};}
 set(g){this.e=g;const n=g.fire.length;this.age=new Float32Array(n).fill(9);this.amp=new Float32Array(n);this.fix=new Float32Array(n);this.pp=new Float32Array(n);
  for(let i=0;i<n;i++)this.fix[i]=1+(((i*7919+13)%17)/17-.5)*g.rough*1.6;}
 r(){this.seed=(Math.imul(this.seed,1664525)+1013904223)|0;return this.seed/2147483648;}
 pipe(q,x,dl,fb,damp){const b=q.b,rd=q.i-dl,f=Math.floor(rd),k=rd-f,v=b[f&4095]*(1-k)+b[(f+1)&4095]*k;q.lp+=(v-q.lp)*damp;const y=x-fb*q.lp;b[q.i&4095]=y+1e-20;q.i=(q.i+1)&1048575|0;if(q.i<4096)q.i+=4096;return y;}
 process(_,out,P){if(this.dead)return false;const o=out[0],L=o[0],R=o[1]||o[0],N=L.length,e=this.e,s=this.s,sr=sampleRate,n=e.fire.length;
  const r1=P.rpm[0],l1=P.load[0],g1=P.gain[0],cr=P.crackle[0],cut=P.cut[0],bo=P.boost[0];
  if(g1<1e-4&&this.g<1e-4){this.rpm=r1;this.load=l1;L.fill(0);if(R!==L)R.fill(0);return true;}
  const r0=this.rpm,l0=this.load,g0=this.g;const oct=Math.max(.35,Math.min(1.6,r1/6000));
  const pd=[e.prim[0]*sr/1000,e.prim[1]*sr/1000],td=[e.tail[0]*sr/1000,e.tail[1]*sr/1000];
  const wMin=.00026;// 山のいちばん短い幅（秒）
  for(let k=0;k<N;k++){const u=k/N,rpm=r0+(r1-r0)*u,load=l0+(l1-l0)*u,g=g0+(g1-g0)*u,cyc=rpm/120,dp=cyc/sr;
   // 回転のごく小さな揺れ（機械らしさ）
   s.wh=s.wh*.9995+this.r()*.0005;const pv=this.ph;this.ph+=dp*(1+s.wh*.25*e.rough);let ph=this.ph;if(ph>=1){ph-=1;this.ph=ph;}
   s.lim+=1/sr;if(s.lim>.074)s.lim-=.074;const off=cut>.02&&(cut>.98?s.lim<.045:this.cutR);
   let x0=0,x1=0,intk=0;const w=Math.max(e.w*(1.12-.22*load),wMin*cyc),as=.46+.54*load;
   for(let i=0;i<n;i++){const f=e.fire[i],a0=f[0];
    if(pv<=ph?(pv<a0&&ph>=a0):(pv<a0||ph>=a0)){let m=this.fix[i]*(1+this.r()*e.rough*(1.25-.6*load));if(off){m*=.12;}
      this.age[i]=0;this.amp[i]=m;this.pp[i]=0;
      if(cr>0&&this.r()*.5+.5<cr*(off?.55:.16)){s.pop=.55+.45*Math.abs(this.r());s.popN=f[1];}}
    const ag=this.age[i];if(ag<.62){this.age[i]=ag+dp;const z=ag/w;let v=z<12?z*Math.exp(1-z)*(1.05-.0*z):0;// 吹き出し
      const h=ag/.25;if(h<1){const q=Math.sin(3.14159*h);v+=.30*e.low*q*q;}// 押し出し
      if(ag>.2){const j=(ag-.2)/.3;if(j<1){const q=Math.sin(3.14159*j);intk+=q*q;v-=.12*q;}}
      v*=this.amp[i]*as;if(f[1])x1+=v;else x0+=v;}}
   const nz=this.r();
   // 排気に混ざる息の音
   const br=nz*.055*(.3+load);x0+=x0*br*2;x1+=x1*br*2;
   if(s.pop>.001){const pn=(this.r()*.9+.5)*s.pop*2.6;if(s.popN)x1+=pn;else x0+=pn;s.pop*=1-1/(sr*.0042);}
   const damp=.34+.36*load,fb=e.fb*(.8+.2*load);
   let y0=this.pipe(this.p[0],x0,pd[0],fb,damp),y1=this.pipe(this.p[1],x1,pd[1],fb,damp);
   if(!this.lite){y0=y0*.62+.6*this.pipe(this.t[0],y0+.22*y1,td[0],.42*fb/.6,.22+.2*load);y1=y1*.62+.6*this.pipe(this.t[1],y1+.22*y0,td[1],.42*fb/.6,.22+.2*load);}
   // 直流をとる
   const hp=.9965;s.dcL=hp*(s.dcL+y0-s.xL);s.xL=y0;s.dcR=hp*(s.dcR+y1-s.xR);s.xR=y1;
   // 負荷でゆがみが増える（左右非対称 → 偶数の倍音も出る）
   const dr=(.75+1.55*load)*(.9+.25*oct);const sh=v=>{v=v*dr+.16;return v/(1+Math.abs(v)*.62)-.1455;};{const p0=s.dcL-s.bL,p1=s.dcR-s.bR;s.bL+=p0*.09;s.bR+=p1*.09;const pe=.7+1.5*load;y0=sh(s.dcL*.8+p0*pe);y1=sh(s.dcR*.8+p1*pe);}
   s.eL=.995*(s.eL+y0-s.fL);s.fL=y0;s.eR=.995*(s.eR+y1-s.fR);s.fR=y1;y0=s.eL;y1=s.eR;
   // 明るさ（負荷と回転で開く）
   const fc=(620+4700*load*load*.8+2300*oct*(.35+.65*load))*e.bright,ca=1-Math.exp(-6.2832*fc/sr);
   s.lL+=(y0-s.lL)*ca;s.lR+=(y1-s.lR)*ca;s.l2L+=(s.lL-s.l2L)*Math.min(1,ca*1.5);s.l2R+=(s.lR-s.l2R)*Math.min(1,ca*1.5);
   let a=s.l2L,b=s.l2R;
   // 吸気（ザラッとした「コォー」）: 吸う波×雑音＋波そのものを共鳴
   let c=0;{const inp=(intk*(.62+.34*nz)-.4*(intk>0?1:0))*(.12+.88*load),f1=2*Math.sin(3.14159*Math.min(.12,(330+rpm*.052)/sr));s.i1+=f1*s.i2;const hi=inp-s.i1-.42*s.i2;s.i2+=f1*hi;c=s.i2*.40*e.intake;}
   // 機械の音：弁のカチカチ・ギアのうなり
   if(!this.lite){s.m1+=(nz-s.m1)*.42;const hiN=nz-s.m1;s.env=s.env*.992+(intk>0&&this.age[0]<.02?.02:0);const tick=.5+.5*Math.sin(this.ph*6.2832*n);c+=hiN*(.010+.018*oct)*(.35+tick*tick*tick);
    s.tb+=rpm/60/sr*13.7;if(s.tb>1)s.tb-=1;c+=Math.sin(6.2832*s.tb)*.010*oct*(.5+load);
    if(e.turbo){s.tu+=(3400+5600*Math.min(1.3,bo)+rpm*.12)/sr;if(s.tu>1)s.tu-=1;c+=(Math.sin(6.2832*s.tu)*.020+hiN*.05)*bo*bo*.8;}}
   const lv=e.lvl*(.62+.46*load)*(.42+.62*oct)*g;L[k]=((a*.82+b*.30)*.9+c*.8)*lv;R[k]=((b*.82+a*.30)*.9+c*.72)*lv;}
  this.cutR=cut>.02&&this.r()*.5+.5<cut*1.3;this.rpm=r1;this.load=l1;this.g=g1;return true;}
}
registerProcessor('cr-engine',E);`;

// ---- くり返しの素材 ----
function rng(seed) { let s = seed | 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return s / 2147483648; }; }
function loopBuf(ctx, sec, fn, x = .25) { // 継ぎ目を重ねてつなぐ
  const sr = ctx.sampleRate, n = Math.floor(sec * sr), m = Math.floor(x * sr), t = new Float32Array(n + m); fn(t, sr);
  const b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = t[i];
  for (let i = 0; i < m; i++) { const u = i / m; d[i] = t[i] * Math.sin(u * Math.PI / 2) + t[n + i] * Math.cos(u * Math.PI / 2); }
  let p = 0; for (let i = 0; i < n; i++) p = Math.max(p, Math.abs(d[i])); for (let i = 0; i < n; i++) d[i] *= .9 / (p || 1); return b;
}
const MAKE = {
  white: (c) => loopBuf(c, 2.7, (t) => { const r = rng(11); for (let i = 0; i < t.length; i++) t[i] = r(); }),
  pink: (c) => loopBuf(c, 3.9, (t) => { const r = rng(5); let a = 0, b = 0, d = 0; for (let i = 0; i < t.length; i++) { const w = r(); a = .99765 * a + w * .099; b = .963 * b + w * .2965; d = .57 * d + w * 1.0527; t[i] = a + b + d + w * .1848; } }),
  // タイヤの鳴き：ゴムの「くっつく・すべる」を、ふらつく周波数のとがった波 3 つと雑音で
  squeal: (c) => loopBuf(c, 3.1, (t, sr) => { const r = rng(77), F = [742, 965, 1390], A = [1, .72, .3], p = [0, 0, 0], j = [0, 0, 0], am = [0, 0, 0]; let lp = 0, l2 = 0;
    for (let i = 0; i < t.length; i++) { let v = 0; for (let k = 0; k < 3; k++) { j[k] = j[k] * .9992 + r() * .0045; am[k] = am[k] * .9996 + r() * .011; p[k] += F[k] * (1 + j[k] * .55) / sr; const q = p[k] % 1; v += (Math.sin(6.2832 * q) + .42 * Math.sin(12.566 * q + .7) + .2 * Math.sin(18.85 * q)) * A[k] * (.55 + clamp(am[k], -.5, .8)); }
      const n = r(); lp += (n - lp) * .3; l2 += (lp - l2) * .06; t[i] = v * (.72 + .5 * lp) + (lp - l2) * 1.1; } }, .3),
  grass: (c) => loopBuf(c, 2.9, (t) => { const r = rng(21); let g = 0, l = 0, l2 = 0; for (let i = 0; i < t.length; i++) { if (Math.abs(r()) > .9965) g = Math.min(1.6, g + .9 * Math.abs(r())); g *= .9988; const n = r(); l += (n - l) * .13; l2 += (l - l2) * .02; t[i] = (l - l2) * (.35 + g) + l2 * 1.6; } }),
  // 縁石：等間隔の「ダダダ」（速さで再生の速さを変える。1 倍=毎秒 12 回）
  kerb: (c) => loopBuf(c, 1, (t, sr) => { const r = rng(9), P = sr / 12; let l = 0; for (let i = 0; i < t.length; i++) { const x = (i % P) / sr, a = Math.exp(-x * 60) * (1 - Math.exp(-x * 900)); l += (r() - l) * .2; t[i] = a * (Math.sin(6.2832 * (78 * x + 1.2 * (1 - Math.exp(-x * 40)))) + l * 1.1); } }, 1 / 12),
  scrape: (c) => loopBuf(c, 2.3, (t, sr) => { const r = rng(31), F = [1130, 1870, 2710, 4030], y = F.map(() => [0, 0]); let e = 0; for (let i = 0; i < t.length; i++) { if (Math.abs(r()) > .994) e = 1; e *= .9975; const n = r() * (.35 + e); let v = n * .25; for (let k = 0; k < 4; k++) { const f = 2 * Math.sin(3.1416 * F[k] / sr), s = y[k]; s[0] += f * s[1]; s[1] += f * (n * .5 - s[0] - .05 * s[1]); v += s[1] * .5; } t[i] = v; } }),
  rain: (c) => loopBuf(c, 3.3, (t, sr) => { const r = rng(41); let l = 0, d = 0, f = 0, x = 0; for (let i = 0; i < t.length; i++) { const n = r(); l += (n - l) * .35; if (Math.abs(r()) > .9985) { d = .4 + .6 * Math.abs(r()); f = 1300 + 2600 * Math.abs(r()); x = 0; } d *= .9935; x += f / sr; t[i] = (n - l) * .3 + d * Math.sin(6.2832 * x) * .5; } }),
};
function makeIR(ctx, sec, pre) { const sr = ctx.sampleRate, n = Math.floor(sec * sr), b = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c), r = rng(100 + c); let l = 0; for (let i = 0; i < n; i++) { const t = i / sr, k = .55 * Math.exp(-t * 2.2) + .06; l += (r() - l) * k; d[i] = l * Math.exp(-t * 5.2 / sec) * Math.min(1, t / .004); }
    for (const [t, a] of [[.013, .7], [.021, -.55], [.034, .5], [.052, -.36], [.079, .3]]) { const i = Math.floor((t * (1 + c * .11) + pre) * sr); if (i < n) d[i] += a * .9; } let e = 0; for (let i = 0; i < n; i++) e += d[i] * d[i]; e = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= e; } return b; }

export function createAudio(opt = {}) {
  const vol = { master: .8, engine: .8, music: .5, sfx: .8 }, volumes = {};
  let ctx = null, G = null, started = false, ready = null, disposed = false, listener = null, wantMusic = null, engKind = 'v8f', otherKinds = [];
  for (const k of Object.keys(vol)) Object.defineProperty(volumes, k, { enumerable: true, get: () => vol[k], set: (v) => { vol[k] = clamp(num(+v, .8), 0, 1); applyVol(); } });
  const cv = (v) => v * v * 1.0;                                     // 耳の感じ方に合わせる（二乗）
  const at = (p, v, tc = .03) => { v = num(v); if (Math.abs((p._t ?? 1e9) - v) < 1e-5 * (1 + Math.abs(v))) return; p._t = v; p.setTargetAtTime(v, ctx.currentTime, tc); };
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filt = (type, f, q, to, db) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (db != null) b.gain.value = db; if (to) b.connect(to); return b; };
  const pan = (to) => { if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.connect(to); return p; } const g = gain(1, to); g.pan = { setTargetAtTime() {}, value: 0 }; return g; };
  function applyVol() { if (!G) return; at(G.master.gain, cv(vol.master) * 1.25, .02); at(G.eng.gain, cv(vol.engine) * 1.5, .02); at(G.mus.gain, cv(vol.music) * 1.6 * (G.duck || 1), .06); at(G.sfx.gain, cv(vol.sfx) * 1.5, .02); }

  function build() {
    G = {}; const lim = ctx.createWaveShaper(), n = 4097, c = new Float32Array(n); // .6 まではそのまま、上は .96 へなめらかに
    for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 2, a = Math.abs(x); c[i] = Math.sign(x) * (a < .6 ? a : .6 + .36 * Math.tanh((a - .6) / .36)); } lim.curve = c; lim.connect(ctx.destination);
    const half = gain(.5, lim), comp = ctx.createDynamicsCompressor(); comp.threshold.value = -13; comp.knee.value = 10; comp.ratio.value = 8; comp.attack.value = .004; comp.release.value = .16; comp.connect(half); G.out = half;
    G.master = gain(cv(vol.master), comp); G.eng = gain(1, null); G.sfx = gain(1, null); G.mus = gain(1, G.master); G.ui = gain(1, G.sfx);
    G.dry = gain(1, G.master); G.eng.connect(G.dry); G.sfx.connect(G.dry);
    const conv = ctx.createConvolver(); conv.normalize = false; conv.buffer = makeIR(ctx, 1.9, .002); G.rev = gain(0, G.master); conv.connect(G.rev); G.send = gain(1, filt('highpass', 130, .5, conv)); G.eng.connect(G.send);
    // 自分の車：外の音 / 車内の音
    G.meLow = filt('lowshelf', 150, .7, G.eng, 0); G.meLP = filt('lowpass', 15000, .5, G.meLow); G.meG = gain(1, filt('peaking', 640, .8, filt('peaking', 1450, .9, filt('peaking', 2900, 1, G.meLP, 6), 6), 3));
    applyVol();
  }
  // ---- エンジンの声 ----
  function voice(kind, seed, lite, to) {
    const e = ENGINES[kind] || ENGINES.v8f;
    if (G.worklet) { const w = new AudioWorkletNode(ctx, 'cr-engine', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { eng: e, seed, lite } }); w.connect(to); const P = w.parameters, q = {}; for (const k of ['rpm', 'load', 'gain', 'crackle', 'cut', 'boost']) q[k] = P.get(k);
      return { kind, set(o, tc) { at(q.rpm, o.rpm, tc); at(q.load, o.load, tc); at(q.gain, o.gain, tc * 1.4); at(q.crackle, o.crackle || 0, .01); at(q.cut, o.cut || 0, .003); at(q.boost, o.boost || 0, .05); }, kindTo(k) { if (k !== this.kind) { this.kind = k; w.port.postMessage({ eng: ENGINES[k] || ENGINES.v8f }); } }, stop() { try { w.port.postMessage('stop'); w.disconnect(); } catch { /* */ } } }; }
    // 予備：点火の並びから倍音を計算した PeriodicWave を 3 つ重ねる
    const g = gain(0, to), lp = filt('lowpass', 1500, .7, g), f1 = filt('peaking', 420, 1.4, lp, 7), f2 = filt('peaking', 1150, 1.8, f1, 6), sh = ctx.createWaveShaper(), cu = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; cu[i] = Math.tanh(x * 2.2 + .2) - Math.tanh(.2); } sh.curve = cu; sh.connect(f2); let os = [];
    const mkOsc = (en) => { os.forEach((o) => { try { o.stop(); o.disconnect(); } catch { /* */ } }); const H = 96, re = new Float32Array(H), im = new Float32Array(H); en.fire.forEach(([p, b], i) => { const a = 1 + (((i * 7919 + 13) % 17) / 17 - .5) * en.rough * 2.4 + (b ? -.12 : .12); for (let h = 1; h < H; h++) { const m = a / Math.pow(1 + h * en.w * 6.28, 2); re[h] += m * Math.cos(6.2832 * h * p); im[h] += m * Math.sin(6.2832 * h * p); } }); const pw = ctx.createPeriodicWave(re, im); os = [0, 4, -7].map((d) => { const o = ctx.createOscillator(); o.setPeriodicWave(pw); o.detune.value = d; const l = gain(.36, sh); o.connect(l); o.start(); return o; }); };
    mkOsc(e);
    return { kind, set(o, tc) { for (const x of os) at(x.frequency, o.rpm / 120, tc); at(lp.frequency, 700 + 5200 * o.load + o.rpm * .22, tc); at(g.gain, o.gain * (.17 + .24 * o.load) * (o.cut > .5 ? .25 : 1), tc); }, kindTo(k) { if (k !== this.kind) { this.kind = k; mkOsc(ENGINES[k] || ENGINES.v8f); } }, stop() { os.forEach((o) => { try { o.stop(); } catch { /* */ } }); g.disconnect(); } };
  }
  const bufs = {}; const buf = (n) => bufs[n] || (bufs[n] = MAKE[n](ctx));
  function loop(name, type, f, q, to = G.sfx) { const g = gain(0, to), b = filt(type, f, q, g), s = ctx.createBufferSource(); s.buffer = buf(name); s.loop = true; s.connect(b); s.start(ctx.currentTime, Math.random() * s.buffer.duration * (opt.offline ? 0 : 1)); return { set(v, fr, rate, tc = .05) { at(g.gain, v, tc); if (fr) at(b.frequency, fr, tc); if (rate) at(s.playbackRate, rate, tc); } }; }
  function startLoops() {
    G.me = voice(engKind, 7, false, G.meG);
    G.ot = [0, 1, 2].map((i) => { const p = pan(G.eng), lp = filt('lowpass', 8000, .4, p), v = voice(['v10', 'v8', 'f6'][i], 101 + i * 37, true, filt('peaking', 1300, .7, lp, 7)); return { p, lp, v, id: -1, g: 0 }; });
    G.road = loop('pink', 'lowpass', 400, .3); G.roadHi = loop('white', 'bandpass', 1500, .5); G.wind = loop('pink', 'bandpass', 700, .5);
    G.sqF = loop('squeal', 'lowpass', 3600, .4); G.sqR = loop('squeal', 'lowpass', 3000, .4); G.scrub = loop('pink', 'bandpass', 900, .8);
    G.grass = loop('grass', 'lowpass', 2200, .3); G.kerb = loop('kerb', 'lowpass', 1700, .4); G.scr = loop('scrape', 'highpass', 500, .4); G.rain = loop('rain', 'highpass', 700, .3); G.spray = loop('white', 'bandpass', 3200, .4);
  }

  // ---- 単発の音 ----
  const osc = (type, f, t, d, v, to = G.ui, f2) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(.006, d * .2)); g.gain.exponentialRampToValueAtTime(v * .001 + 1e-5, t + d); g.gain.linearRampToValueAtTime(0, t + d + .01); o.connect(g); g.connect(to); o.start(t); o.stop(t + d + .02); return o; };
  const burst = (t, d, v, type, f, q, to = G.sfx, f2, name = 'white') => { const s = ctx.createBufferSource(); s.buffer = buf(name); const b = filt(type, f, q), g = ctx.createGain(); if (f2) { b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + d); } g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .003); g.gain.exponentialRampToValueAtTime(v * .001 + 1e-5, t + d); g.gain.linearRampToValueAtTime(0, t + d + .01); s.connect(b); b.connect(g); g.connect(to); s.start(t, Math.random() * 1.5, d + .05); };
  const bell = (f, t, d, v) => { osc('sine', f, t, d, v); osc('sine', f * 2.003, t, d * .55, v * .28); osc('sine', f * 3.01, t, d * .25, v * .1); };
  const SFX = {
    uiMove: (t, v) => { osc('sine', 1750, t, .035, .05 * v); burst(t, .018, .05 * v, 'bandpass', 4200, 1, G.ui); },
    uiOk: (t, v) => { osc('triangle', 660, t, .07, .12 * v); bell(1320, t + .035, .22, .07 * v); },
    uiBack: (t, v) => { osc('triangle', 620, t, .07, .1 * v); osc('triangle', 440, t + .045, .11, .09 * v); },
    uiStart: (t, v) => { [440, 659.3, 987.8].forEach((f, i) => bell(f, t + i * .07, .6, .1 * v)); burst(t, .5, .1 * v, 'bandpass', 700, .7, G.ui, 5000); },
    uiNo: (t, v) => { osc('triangle', 210, t, .12, .13 * v); osc('triangle', 198, t + .09, .14, .12 * v); },
    lightOn: (t, v) => { osc('sine', 440, t, .32, .3 * v); osc('triangle', 880, t, .2, .07 * v); },
    lightGo: (t, v) => { osc('sine', 880, t, .85, .3 * v); osc('triangle', 1760, t, .5, .08 * v); osc('sine', 1318.5, t, .7, .1 * v); },
    sector: (t, v) => bell(1174.7, t, .3, .1 * v),
    lap: (t, v) => { bell(784, t, .35, .14 * v); bell(1174.7, t + .11, .5, .14 * v); },
    best: (t, v) => [784, 987.8, 1174.7, 1568].forEach((f, i) => bell(f, t + i * .085, .6, .14 * v)),
    finish: (t, v) => { [523.3, 784, 1046.5].forEach((f, i) => bell(f, t + i * .12, .9, .16 * v)); [523.3, 659.3, 784, 1174.7].forEach((f) => osc('triangle', f, t + .42, 1.5, .07 * v)); },
    overtake: (t, v) => { bell(880, t, .16, .1 * v); bell(1318.5, t + .07, .26, .1 * v); },
    overtaken: (t, v) => { osc('triangle', 520, t, .12, .1 * v); osc('triangle', 390, t + .08, .18, .1 * v); },
    warn: (t, v) => { for (let i = 0; i < 3; i++) { osc('triangle', 740, t + i * .16, .1, .17 * v); osc('sine', 1480, t + i * .16, .07, .04 * v); } },
    shutter: (t, v) => { burst(t, .03, .3 * v, 'bandpass', 3000, 1, G.ui); burst(t + .07, .04, .25 * v, 'bandpass', 2200, 1, G.ui); },
  };
  function crash(h, wall) { const t = ctx.currentTime, v = clamp(h, .05, 1), k = .35 + .65 * v; osc('sine', 130, t, .22 + .15 * v, .75 * k, G.sfx, 38); burst(t, .1 + .16 * v, .75 * k, 'lowpass', 900 + 3200 * v, .5); burst(t, .3 * k + .1, .4 * v, 'bandpass', 2600, 1.2);
    if (wall || v > .3) [317, 742, 1163, 1951, 2870].forEach((f, i) => osc('triangle', f * (1 + (Math.random() - .5) * .08), t + .002 * i, .12 + .3 * v / (1 + i * .5), .09 * v, G.sfx)); if (v > .55) for (let i = 0; i < 5; i++) burst(t + .05 + Math.random() * .3, .04, .16 * v, 'highpass', 3500, .7); }

  // ---- 状態から毎フレーム ----
  let pv = { gear: 1, thr: 0, boost: 0, hitT: 0, shiftT: -1, crT: -9, down: 0 }, mu = { mode: null }, camP = { x: 0, y: 0, z: 0 }, camYaw = 0;
  function silence(tc) { if (!G.me) return; G.me.set({ rpm: 900, load: 0, gain: 0 }, tc); for (const o of G.ot) { o.v.set({ rpm: 2000, load: 0, gain: 0 }, tc); o.id = -1; } for (const k of ['road', 'roadHi', 'wind', 'sqF', 'sqR', 'scrub', 'grass', 'kerb', 'scr', 'rain', 'spray']) G[k].set(0, 0, 0, tc); }
  function update(dt, me, others, o = {}) {
    if (!ctx || !started || !G) return; if (ctx.state && ctx.state !== 'running' && !opt.offline) return; schedule();
    G.duck = o.paused ? .4 : 1; applyVol(); if (!G.me) return;
    if (!me || o.paused) { silence(.06); at(G.rev.gain, 0, .1); pv.shiftT = -1; if (me) { pv.gear = me.gear; pv.boost = 0; } return; }
    const now = ctx.currentTime, tc = .018, inC = o.camera === 'cockpit', v = Math.abs(num(me.speed)), wet = num(+(o.wet ?? me.wet));
    // エンジン
    const rpm = clamp(num(me.rpm, 900), 500, 14000), thr = clamp(num(me.throttle), 0, 1), red = num(me.redline, num(spec.redline, 7800));
    const shifting = !!me.shifting; if (me.gear !== pv.gear) { if (pv.gear > 0 && me.gear > 0) { pv.shiftT = now; pv.down = me.gear < pv.gear ? 1 : 0; const t = now; burst(t, .035, inC ? .2 : .1, 'bandpass', 1500, 1.4); osc('sine', 150, t, .06, inC ? .28 : .14, G.sfx, 70); if (!pv.down && thr > .6 && rpm > red * .6) { burst(t + .02, .09, .3, 'bandpass', 520, .8, G.eng); osc('triangle', 120, t + .02, .09, .3, G.eng, 60); } } pv.gear = me.gear; }
    if (pv.thr > .55 && thr < .25 && rpm > red * .52) pv.crT = now; pv.thr += (thr - pv.thr) * Math.min(1, dt * 14);
    const over = now - pv.crT < 1.1 && thr < .2 ? 1 - (now - pv.crT) / 1.1 : 0; const e = ENGINES[engKind];
    const load = shifting && !pv.down ? .05 : clamp(thr * (.86 + .14 * Math.min(1, v / 10)), 0, 1);
    G.me.set({ rpm, load, gain: (inC ? .62 : .72), crackle: Math.max(over * .85, me.limiter ? .4 : 0, shifting && !pv.down && thr > .5 ? .5 : 0), cut: me.limiter ? 1 : shifting && !pv.down ? .75 : 0, boost: e.turbo ? num(me.boost, thr * sstep(2500, 5000, rpm)) : 0 }, tc);
    at(G.meLP.frequency, inC ? 2100 + 1500 * load : 15000, .08); at(G.meLow.gain, inC ? 6 : 0, .1);
    // ターボの抜ける音
    const bo = e.turbo ? num(me.boost, thr * sstep(2500, 5000, rpm)) : 0; if (e.turbo && pv.boost > .45 && thr < .2 && now - (pv.bov || -9) > .5) { pv.bov = now; const a = clamp(pv.boost, 0, 1.2); burst(now, .34, .26 * a, 'bandpass', 3600, .9, G.sfx, 900); burst(now + .02, .22, .1 * a, 'highpass', 5000, .5); } pv.boost = thr < .2 ? Math.max(0, pv.boost - dt * 3) : bo;
    // タイヤと路面
    let sf = 0, sr = 0, nK = 0, nG = 0, nR = 0; (me.wheels || []).forEach((w, i) => { const s = num(w.slip) * clamp(num(w.load, 3500) / 3500, 0, 1.5); if (w.surface === 'kerb') nK++; else if (w.surface === 'grass') nG++; else nR++; if (w.surface !== 'grass') { if (i < 2) sf = Math.max(sf, s); else sr = Math.max(sr, s); } });
    const q = sstep(1.5, 7, v), dry = 1 - .85 * wet, f = v / 60; const sq = (s) => sstep(.05, .75, s) * q;
    G.sqF.set(sq(sf) * .3 * dry, 1800 + 1900 * sq(sf), .9 + .12 * sf + .05 * f, .045); G.sqR.set(sq(sr) * .34 * dry, 1500 + 1800 * sq(sr), .76 + .13 * sr + .05 * f, .045);
    G.scrub.set(Math.max(sq(sf), sq(sr)) * (.22 + .3 * wet), 500 + 900 * Math.max(sf, sr), 1); const rk = nR / 4;
    G.road.set((inC ? .5 : .3) * Math.min(1.2, f * 1.15) * (.4 + .6 * rk), 160 + 460 * f, .8 + .35 * f); G.roadHi.set(.05 * Math.min(1.3, f) * rk * (1 - .5 * wet), 900 + 1300 * f, 1); G.wind.set((inC ? .17 : .24) * f * f, 380 + 900 * f, 1);
    G.grass.set(nG / 4 * .75 * sstep(1, 14, v), 900 + 2200 * f, .7 + .7 * f); G.kerb.set((nK ? .35 + .1 * nK : 0) * sstep(2, 12, v), 1700, clamp(v / 19, .35, 3.2), .02);
    G.scr.set(clamp(num(me.scrape), 0, 1) * .5 * sstep(.5, 10, v), 500, .8 + .4 * f, .03); G.rain.set(wet * (inC ? .34 : .2) * (tun ? .12 : 1), 700, 1, .2); G.spray.set(wet * .26 * sstep(5, 55, v) * rk, 2200 + 2200 * f, 1);
    if (num(me.hit) > .04 && now - pv.hitT > .09) { pv.hitT = now; crash(me.hit, true); }
    // 聞く位置
    let rx, rz; if (o.camPos) { camP = o.camPos; camYaw = num(o.camYaw); rx = -Math.cos(camYaw); rz = Math.sin(camYaw); } else if (listener) { const m = listener.matrixWorld.elements; camP = { x: m[12], y: m[13], z: m[14] }; rx = m[0]; rz = m[2]; } else { camP = me; camYaw = num(me.yaw); rx = -Math.cos(camYaw); rz = Math.sin(camYaw); }
    tun += (clamp(+(o.inTunnel || 0), 0, 1) - tun) * Math.min(1, dt * 5); if (tun < .002) tun = 0; at(G.rev.gain, .035 + tun * (inC ? .32 : .62), .05);
    // 相手：近い 3 台
    const L = others || []; near.length = 0; for (let i = 0; i < L.length; i++) { const s = L[i]; if (!s || s === me) continue; const d = Math.hypot(s.x - camP.x, (s.y || 0) - (camP.y || 0), s.z - camP.z); if (d < 170) near.push([d, i]); } near.sort((a, b) => a[0] - b[0]); near.length = Math.min(3, near.length);
    for (const sl of G.ot) if (!near.some((n) => n[1] === sl.id)) { sl.id = -1; }
    for (const n of near) if (!G.ot.some((s) => s.id === n[1])) { const s = G.ot.find((s) => s.id < 0); if (s) { s.id = n[1]; s.fresh = true; s.v.kindTo(otherKinds[n[1]] || ['v10', 'v8', 'f6', 'v6t', 'v8f'][n[1] % 5]); } }
    for (const sl of G.ot) { if (sl.id < 0) { sl.v.set({ rpm: 3000, load: 0, gain: 0 }, .05); continue; } const s = L[sl.id], dx = s.x - camP.x, dy = (s.y || 0) - (camP.y || 0), dz = s.z - camP.z, d = Math.max(1, Math.hypot(dx, dy, dz)), vr = ((num(s.vx) - num(me.vx)) * dx + (num(s.vz) - num(me.vz)) * dz) / d;
      const dop = clamp(343 / (343 + vr), .8, 1.28), ga = .62 / (1 + d / 7) * sstep(170, 90, d); sl.v.set({ rpm: clamp(num(s.rpm, 5000), 600, 14000) * dop, load: clamp(num(s.throttle, .7), 0, 1), gain: ga * (inC ? .6 : 1) }, sl.fresh ? .04 : .03); sl.fresh = false; at(sl.p.pan, clamp((dx * rx + dz * rz) / d * Math.min(1, d / 4), -1, 1) * .85, .05); at(sl.lp.frequency, clamp(16000 / (1 + d / 28), 900, 14000), .06); }
  }
  let tun = 0; const near = []; let spec = {};

  // ---- 音楽（自作。先の 0.5 秒ぶんを並べていく） ----
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function musicBus() { if (G.mb) return; const b = G.mb = {}; b.dry = gain(1, G.mus); const d = ctx.createDelay(1.5), fb = gain(.38), lp = filt('lowpass', 2600, .3); b.delay = d; b.echo = gain(.32, d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(b.dry); const cv2 = ctx.createConvolver(); cv2.normalize = false; cv2.buffer = makeIR(ctx, 2.8, .01); b.hall = gain(.3, cv2); cv2.connect(b.dry); }
  const note = (o) => { // {t,m,d,v,type,a,r,f0,f1,q,det,pan,echo,hall}
    const b = mu.bus, g = ctx.createGain(), f = filt('lowpass', o.f0 || 3000, o.q || .7, g), e = o.t + o.d, a = o.a ?? .005, r = o.r ?? .1; if (o.f1) { f.frequency.setValueAtTime(o.f0, o.t); f.frequency.exponentialRampToValueAtTime(o.f1, o.t + (o.ft || o.d)); }
    g.gain.setValueAtTime(0, o.t); g.gain.linearRampToValueAtTime(o.v, o.t + a); if (o.pl) g.gain.exponentialRampToValueAtTime(o.v * .02, e); else g.gain.setValueAtTime(o.v, Math.max(o.t + a, e)); const end = Math.max(o.t + a, e) + r; g.gain.linearRampToValueAtTime(0, end);
    for (const dt of o.det || [0]) { const x = ctx.createOscillator(); x.type = o.type || 'sawtooth'; x.frequency.value = mtof(o.m); x.detune.value = dt; x.connect(f); x.start(o.t); x.stop(end + .02); }
    let out = g; if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); out = p; } out.connect(b.in); if (o.echo) out.connect(b.echo); if (o.hall) out.connect(b.hall); };
  const drum = { kick: (t, v = 1) => { osc('sine', 135, t, .22, .5 * v, mu.bus.in, 43); osc('triangle', 900, t, .012, .12 * v, mu.bus.in, 200); }, snare: (t, v = 1) => { burst(t, .15, .26 * v, 'bandpass', 2100, .6, mu.bus.in); osc('triangle', 196, t, .09, .22 * v, mu.bus.in, 150); burst(t, .2, .05 * v, 'highpass', 5200, .4, mu.bus.hall); }, hat: (t, v = 1, d = .035) => burst(t, d, .1 * v, 'highpass', 8200, .6, mu.bus.in), rim: (t, v = 1) => { osc('triangle', 830, t, .03, .1 * v, mu.bus.echo); burst(t, .02, .1 * v, 'bandpass', 3300, 2, mu.bus.in); } };
  const SONG = {
    // 静かな海辺。ゆっくりした和音と、まばらな粒
    menu: { bpm: 74, echo: 1.5, bars: 16, step(i, t, b, bar) {
      const C = [[50, 57, 61, 64, 69], [47, 57, 62, 66, 69], [43, 57, 59, 66, 74], [45, 55, 62, 64, 71]][bar >> 1 & 3], s = i % 16;
      if (s === 0 && !(bar & 1)) { C.slice(1).forEach((m, k) => note({ t: t + k * .04, m, d: b * 7.2, v: .06, a: 1.5, r: 2, f0: 520, f1: 1150, ft: b * 4, det: [-6, 5], pan: (k - 1.5) * .35, hall: 1 })); note({ t, m: C[0], d: b * 7, v: .05, type: 'triangle', f0: 500, a: .4, r: 1.2 }); }
      const P = { 2: 3, 5: 4, 8: 2, 11: 4, 14: 1 }[s]; if (P != null && ((bar * 7 + s * 3) % 5) > 1) note({ t, m: C[P] + (((bar + s) % 3) ? 12 : 24), d: .9, v: .12, type: 'triangle', pl: 1, f0: 2600, f1: 500, pan: s % 4 ? .35 : -.35, echo: 1, hall: 1 });
      if (bar >= 8 && s === 10 && bar & 1) note({ t, m: C[4] + 12, d: 1.8, v: .07, type: 'sine', a: .05, r: .6, hall: 1, echo: 1 }); } },
    // 走り：126 拍。前へ押す低音・細かい粒・ときどき抜く
    race: { bpm: 126, echo: .75, bars: 48, step(i, t, b, bar) {
      const c = [[41, 60, 63, 67, 68], [41, 60, 63, 65, 72], [37, 60, 63, 65, 68], [39, 58, 60, 65, 67], [34, 61, 63, 65, 72], [37, 60, 65, 68, 72], [44, 60, 63, 67, 70], [36, 58, 60, 65, 67]][bar & 7], s = i % 16, sec = bar < 8 ? 0 : bar < 16 ? 1 : bar < 24 ? 2 : bar < 28 ? 3 : bar < 40 ? 4 : 5, h = b / 4;
      if (sec !== 3 || bar === 27) { if (sec === 1 || sec === 2 || sec === 4 ? s % 4 === 0 || (s === 14 && bar & 1) : s === 0 || s === 7 || s === 10) drum.kick(t, .85); }
      if (sec > 0 && sec !== 3 && (s === 4 || s === 12)) drum.snare(t, .8); if (bar === 27 && s >= 8) drum.snare(t, .25 + (s - 8) * .06);
      if (sec > 0) { if (s % 4 === 2) drum.hat(t, .9, sec === 4 ? .09 : .05); else if (sec !== 3 && s % 2) drum.hat(t, .32 + .2 * ((s * 5) % 3 === 0)); } if (s === 3 || s === 11 && bar & 1) drum.rim(t, .7);
      if (sec !== 3) { const B = [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0][s]; if (B) note({ t, m: c[0] + (s === 14 ? 12 : s === 9 ? 7 : 0), d: h * 1.5, v: .115, f0: 620 + (sec === 4 ? 700 : 250), f1: 140, ft: h * 1.4, q: 4, det: [-5, 5], r: .03 }); }
      const A = [1, 3, 2, 4, 1, 3, 4, 2][(s + bar) & 7]; if (sec !== 0 || bar >= 4) if (s % 2 === 0 || (sec >= 2 && s % 4 === 3)) note({ t, m: c[A] + 12, d: .2, v: .078 + (s % 4 === 0 ? .02 : 0), type: sec === 2 || sec === 4 ? 'sawtooth' : 'triangle', pl: 1, f0: 1700 + 900 * Math.sin((bar * 16 + s) / 128 * 6.283), f1: 420, pan: s % 4 ? .4 : -.4, echo: 1 });
      if (s === 0 && !(bar & 1) || s === 0 && sec === 4) c.slice(1).forEach((m, k) => note({ t, m, d: b * (sec === 4 ? 3.4 : 7), v: .034, a: .25, r: .5, f0: 900, f1: sec === 3 ? 2800 : 1500, ft: b * 4, det: [-9, 0, 8], pan: (k - 1.5) * .45, hall: 1 }));
      if (sec === 4) { const M = { 0: [[0, 72, 5], [6, 75, 3], [10, 74, 6]], 1: [[0, 72, 3], [4, 67, 9]], 2: [[2, 68, 3], [6, 72, 3], [10, 77, 6]], 3: [[0, 74, 5], [6, 70, 8]] }[bar & 3]; for (const [x, m, l] of M) if (x === s) note({ t, m: m + (bar >= 36 ? 12 : 0), d: h * l * .9, v: .08, type: 'sawtooth', a: .02, r: .15, f0: 1900, f1: 1100, det: [-7, 7], echo: 1, hall: 1 }); } } },
    // 結果：ほっとした明るさ
    result: { bpm: 96, echo: .75, bars: 8, step(i, t, b, bar) {
      const C = [[41, 60, 64, 67, 69], [36, 59, 62, 64, 67], [38, 57, 60, 65, 72], [43, 59, 60, 65, 67]][bar & 3], s = i % 16, h = b / 4; if (s === 0) { C.slice(1).forEach((m, k) => note({ t, m, d: b * 3.6, v: .045, a: .3, r: .7, f0: 800, f1: 1500, ft: b * 3, det: [-6, 6], pan: (k - 1.5) * .4, hall: 1 })); }
      if (s === 0 || s === 6 || s === 11) note({ t, m: C[0], d: h * 2, v: .1, type: 'triangle', f0: 900, r: .06 }); if (s === 0 || s === 10) drum.kick(t, .55); if (s === 4 || s === 12) drum.rim(t, 1); if (s % 4 === 2) drum.hat(t, .6);
      const A = { 0: 1, 3: 2, 6: 3, 8: 4, 11: 3, 14: 2 }[s]; if (A) note({ t, m: C[A] + 12, d: .5, v: .11, type: 'triangle', pl: 1, f0: 3200, f1: 700, pan: s % 4 ? .3 : -.3, echo: 1, hall: 1 }); } },
  };
  function schedule() { if (!G || !started) return; if (mu.want !== mu.mode && !(mu.fade > ctx.currentTime)) startSong(mu.want); if (!mu.mode) return; const s = SONG[mu.mode], b = 60 / s.bpm, h = b / 4; if (mu.t < ctx.currentTime - .3) { mu.t = ctx.currentTime + .06; } while (mu.t < ctx.currentTime + .5) { const bar = (mu.i >> 4) % s.bars; s.step(mu.i, mu.t + (mu.mode === 'result' && mu.i % 2 ? h * .16 : 0), b, bar); mu.i++; mu.t += h; } }
  function startSong(m) { musicBus(); const t = ctx.currentTime; if (mu.bus) { const o = mu.bus.in; o.gain.cancelScheduledValues(t); o.gain.setTargetAtTime(0, t, .18); const w = mu.bus; setTimeout(() => { try { w.in.disconnect(); w.echo.disconnect(); w.hall.disconnect(); } catch { /* */ } }, 3000); at(w.echo.gain, 0, .1); at(w.hall.gain, 0, .1); }
    mu.mode = m; if (!m) { mu.bus = null; return; } mu.bus = { in: gain(1, G.mb.dry), echo: gain(.9, G.mb.echo), hall: gain(.8, G.mb.hall) }; G.mb.delay.delayTime.value = Math.min(1.4, 60 / SONG[m].bpm * SONG[m].echo); mu.i = 0; mu.t = t + .12; }

  // ---- 開始・再開 ----
  async function init() {
    if (ready) return ready; const AC = opt.ctx ? null : (globalThis.AudioContext || globalThis.webkitAudioContext); if (!opt.ctx && !AC) return (ready = Promise.resolve(false));
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch { /* 未対応 */ }   // 消音スイッチに従い、ほかのアプリの音楽を止めない（common/sfx.js と同じ）
    try { ctx = opt.ctx || new AC({ latencyHint: 'interactive' }); } catch { return (ready = Promise.resolve(false)); }
    return (ready = (async () => { build(); started = true; G.worklet = false;
      if (ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined' && !opt.noWorklet) { try { const u = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' })); await ctx.audioWorklet.addModule(u); URL.revokeObjectURL(u); G.worklet = true; } catch { try { await ctx.audioWorklet.addModule('data:text/javascript;base64,' + btoa(unescape(encodeURIComponent(WORKLET)))); G.worklet = true; } catch { /* 予備の音へ */ } } }
      if (disposed) return false; startLoops(); mu.want = wantMusic; return true; })());
  }
  function resume() { if (disposed) return Promise.resolve(false); const p = init(); if (ctx && ctx.state !== 'running' && ctx.resume && !opt.offline && !(typeof document !== 'undefined' && document.hidden)) { const r = ctx.resume(); r && r.catch && r.catch(() => {}); } return p; }
  const gest = () => { if (!ctx || ctx.state !== 'running') resume(); }, GE = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
  const vis = () => { if (!ctx) return; if (document.hidden) { ctx.suspend && ctx.suspend().catch(() => {}); } else if (ctx.resume) { ctx.resume().catch(() => {}); } };
  let timer = 0; if (!opt.offline) { GE.forEach((e) => window.addEventListener(e, gest, { capture: true, passive: true })); document.addEventListener('visibilitychange', vis); timer = setInterval(() => { if (ctx && ctx.state === 'running' && started) schedule(); }, 110); }
  let lastMove = -1;
  const api = {
    resume, update, volumes, get state() { return !ctx ? 'off' : ctx.state; }, get context() { return ctx; }, get usesWorklet() { return !!(G && G.worklet); },
    setListener(c) { listener = c; }, setEngine(sp) { spec = sp || {}; engKind = pickEngine(spec); if (G && G.me) G.me.kindTo(engKind); }, setOthers(l) { otherKinds = (l || []).map((s) => pickEngine(s && s.spec ? s.spec : s)); if (G && G.ot) G.ot.forEach((o) => { o.id = -1; }); },
    sfx(name, v = 1) { if (!ctx || !started || !SFX[name] || (ctx.state !== 'running' && !opt.offline)) return; const t = ctx.currentTime; if (name === 'uiMove') { if (t - lastMove < .03) return; lastMove = t; } SFX[name](t + .001, v); },
    music(m) { wantMusic = SONG[m] ? m : null; mu.want = wantMusic; if (started && G) schedule(); },
    applySettings(s) { if (!s) return; const f = { volMaster: 'master', volEngine: 'engine', volMusic: 'music', volSfx: 'sfx' }; for (const k in f) if (typeof s[k] === 'number') volumes[f[k]] = s[k]; },
    dispose() { disposed = true; clearInterval(timer); if (!opt.offline) { GE.forEach((e) => window.removeEventListener(e, gest, { capture: true })); document.removeEventListener('visibilitychange', vis); } if (ctx && ctx.close && !opt.ctx) ctx.close().catch(() => {}); G = null; started = false; },
  };
  return api;
}
