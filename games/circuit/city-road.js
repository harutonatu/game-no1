// 高架の道：路面・壁・手すり・防音板・床の裏・橋脚・照明柱。ほかの高速・出入口も同じ材質で作る
import * as THREE from './three.js';
import {lerp,sstep,wmat} from './world-lib.js';
import {Geo,LAMPG,HL,hash} from './city-lib.js';
const F=Float32Array,I8=Int8Array;
export const deckGeo=()=>new Geo([['position',3,F],['normal',4,I8,1],['aR',4,F],['aS',4,F],['aT',4,I8,1]],2048);
// 灯りの色：区間で LED(1) とナトリウム(0) を変える
export const makeLampMix=segs=>s=>{let m=1;for(const[a,b]of segs)m=Math.min(m,1-sstep(a-50,a+50,s)*(1-sstep(b-50,b+50,s)));return m;};
export const LC=m=>[lerp(1,1,m),lerp(.56,.90,m),lerp(.20,.76,m)];
const LCG='vec3 lampC(float m){return mix(vec3(1.,.56,.20),vec3(1.,.90,.76),m);}';
// E=道幅のちがい（大阪の半分の幅 7.3m を 0 とする）。Z=トンネル・掘割・対向車線のあるコースだけ（city-tunnel.js）
export function createRoads(W,ways){const{T,Tx,U,q,root,E,Z,lampMix}=W,TK=!!Z,VT=TK?'vec3':'vec2',[LH,LN]=W.cs.lane,LHs=LH.toFixed(TK?2:1),WALL=8.72+E,X=v=>v+E,n=T.n,ds=T.ds,low=q==='low',lamps=[];const nl=2*Math.round(T.length/38),sp=T.length/nl;W.lampU={uSp:{value:sp}};
 const P={tAsp:{value:Tx.asp.texture},tWat:{value:Tx.wat.texture},uSp:W.lampU.uSp,tRefl:U.tRefl,uReflOn:U.uReflOn,uRM:W.reflM,uSt:{value:T.startS}};
 const VP='attribute vec4 aR,aS,aT;varying vec4 vR,vS;varying '+VT+' vT;',V='vR=aR;vS=aS;vT=aT.'+(TK?'xyz;':'xy;');
 // 走る道の壁の種類（区間・左右で変える）：0=低い壁と手すり 1=防音板 2=透明の板 3=合流・分岐（低い柵）
 const open=[new Uint8Array(n),new Uint8Array(n)],kind=[new Uint8Array(n),new Uint8Array(n)];for(const w of ways)for(const s of w.S)if(!s.dead&&s.mg){const k=T.nearest(s.x,s.z,40);for(let j=-6;j<=6;j++)open[s.mg>0?1:0][(k+j+n)%n]=1;}
 const seg=Math.round(120/ds),NS=Math.floor(n/seg);for(let sd=0;sd<2;sd++)for(let i=0;i<n;i++){const b=Math.min(NS-1,Math.floor(i/seg)),h=hash(b*7+sd*131+5),s=i*ds;let k=h<.62?0:h<.74?1:2;if(k===1&&Math.abs(T.curv[i])>1/300)k=2;if(open[sd][i])k=3;kind[sd][i]=k;}
 if(Z)Z.kinds(kind);W.wallKind=kind;
 // 急カーブの手前の減速の印
 const warn=new F(n);for(let i=0;i<n;i++)if(Math.abs(T.curv[i])>1/150)for(let j=-60;j<=0;j++){const k=(i+j+n)%n;warn[k]=Math.max(warn[k],sstep(-60,-52,j));}
 const rows=(a,e)=>{const o=[a];let i=a;while(i<e){const c=Math.max(...[0,3,6].map(j=>Math.abs(T.curv[(i+j)%n])));let st=c>1/260?2:c>1/900?4:6;if(low)st*=Z?1.9:1.5;let j=Math.min(e,i+(st|0));for(let k=i+1;k<j;k++)if(kind[0][k%n]!==kind[0][i%n]||kind[1][k%n]!==kind[1][i%n]){j=k;break;}o.push(i=j);}return o;};
 const fr=ii=>{const i=ii%n;return{x:T.x[i],y:T.y[i],z:T.z[i],tx:T.tx[i],tz:T.tz[i],rx:T.rx[i],rz:T.rz[i],s:ii*ds,k:T.curv[i],bt:Math.tan(T.bank[i]),lc:Z?Z.lc(i,lampMix(i*ds)):lampMix(i*ds),hw:T.width[i]/2,i,g:T.grade[i],tv:Z?Z.tv[i]:0};};
 // f=枠、(la,h)=断面の点、(nl,nh,nt)=道の座標での法線
 const vert=(g,f,la,h,nl,nh,kd,ex=0,dz=0,nt=0)=>g.v(f.x+f.rx*la+f.tx*dz,f.y-la*f.bt+h,f.z+f.rz*la+f.tz*dz,(f.rx*nl+f.tx*nt)*127,nh*127,(f.rz*nl+f.tz*nt)*127,0,f.s+dz,la,h,f.hw,kd,f.k,f.lc,ex,f.tx*127,f.tz*127,(f.tv||0)*127,0);
 const strip=(g,fs,prof,sd,kd,ex=0)=>{const pf=typeof prof==='function'?prof:()=>prof,m=pf(fs[0]).length;for(let j=0;j<m-1;j++){let pa=-1;for(const f of fs){const p=pf(f),[a,b]=p[j],[c,d]=p[j+1],L=Math.hypot(c-a,d-b)||1,nl=-(d-b)/L*sd,nh=(c-a)/L*sd;const v=vert(g,f,a,b,nl,nh,kd,ex);vert(g,f,c,d,nl,nh,kd,ex);if(pa>=0){if(sd>0){g.t(pa,pa+1,v);g.t(pa+1,v+1,v);}else{g.t(pa,v,pa+1);g.t(pa+1,v,v+1);}}pa=v;}}};
 const box=(g,f,l0,l1,h0,h1,z0,z1,kd,ex=0,bot=false)=>{const A=[[l0,h0],[l1,h0],[l1,h1],[l0,h1]];const c=(p,z,nl,nh,nt)=>vert(g,f,p[0],p[1],nl,nh,kd,ex,z,nt);
  g.q(c(A[0],z0,-1,0,0),c(A[3],z0,-1,0,0),c(A[3],z1,-1,0,0),c(A[0],z1,-1,0,0));g.q(c(A[1],z0,1,0,0),c(A[1],z1,1,0,0),c(A[2],z1,1,0,0),c(A[2],z0,1,0,0));
  g.q(c(A[3],z0,0,1,0),c(A[2],z0,0,1,0),c(A[2],z1,0,1,0),c(A[3],z1,0,1,0));if(bot)g.q(c(A[0],z0,0,-1,0),c(A[0],z1,0,-1,0),c(A[1],z1,0,-1,0),c(A[1],z0,0,-1,0));
  g.q(c(A[0],z0,0,0,-1),c(A[1],z0,0,0,-1),c(A[2],z0,0,0,-1),c(A[3],z0,0,0,-1));g.q(c(A[0],z1,0,0,1),c(A[3],z1,0,0,1),c(A[2],z1,0,0,1),c(A[1],z1,0,0,1));};
 W.deck={box,strip,fr,vert,open};
 const pole=(g,f,side,hw,lat)=>{const a=side*lat,b=side*(hw-.45);box(g,f,a-.09,a+.09,.6,HL+.05,-.09,.09,2);const x0=Math.min(a,b),x1=Math.max(a,b);box(g,f,x0+.3,x1,HL-.02,HL+.08,-.045,.045,2);box(g,f,b-.55,b+.55,HL-.05,HL+.09,-.17,.17,2);const y=HL-.06,V=(l,z)=>vert(g,f,l,y,0,-1,6,0,z);const p=[V(b-.5,-.14),V(b-.5,.14),V(b+.5,.14),V(b+.5,-.14)];g.q(p[0],p[1],p[2],p[3]);
  lamps.push({x:f.x+f.rx*b,y:f.y-b*f.bt+y,z:f.z+f.rz*b,c:LC(f.lc),s:f.s,main:hw>5});};W.deck.pole=pole;
 // ---- 材質
 const roadM=wmat(W,'croad'+(W.refl?'R':'')+(TK?'T':''),{roughness:.9,metalness:0},{uniforms:P,vp:VP,v:V,
  p:(W.refl?'#define REFL\nuniform sampler2D tRefl;uniform float uReflOn;uniform mat4 uRM;\n':'')+LAMPG+LCG+(TK?Z.GLSL:'')+`uniform sampler2D tAsp,tWat;uniform float uSt;varying vec4 vR,vS;varying ${VT} vT;vec3 rN,rL;float rR,rPud,rWet;`,
  color:`float s=vR.x,lat=vR.y,hw=vR.w,al=abs(lat);vec2 uv=vec2(lat,s);vec3 r_=vec3(-vT.y,0.,vT.x),t_=vec3(vT.x,0.,vT.y);
vec4 n0=texture2D(tNoise,uv*vec2(.027,.019)),n1=texture2D(tNoise,uv*.15+.3),ns=texture2D(tNoise,vec2(lat*.37,s*.0045)),nf=texture2D(tNoise,vec2(lat*1.7,s*.021)+.5);
vec4 A=texture2D(tAsp,uv*.5),A2=texture2D(tAsp,vec2(uv.y,-uv.x)*.183+.2);float st=mix(A.r,A2.r,.34);vec3 c=mix(vec3(.020,.020,.022),vec3(.105,.104,.104),st);
// 車線ごとの色ちがい・打ちかえ・わだち
float lw=3.25,lx=lat+${LHs},lane=floor(clamp(lx/lw,0.,${(LN-.01).toFixed(2)})),lc=lx-(lane+.5)*lw,blk=floor(s/92.);c*=.84+.30*h21(vec2(lane,blk*1.7))*step(.45,h21(vec2(blk,lane+3.)))+.04;c*=.74+.52*n0.r;
float rut=exp(-pow((abs(lc)-.82)/.38,2.));float inL=step(al,${LHs});c*=1.-inL*(rut*.20*(.6+.8*ns.r)+.16*exp(-lc*lc*3.)*nf.g);
float seam=cov(abs(lx-lw*floor(lx/lw+.5)),.018)*.35*inL;float bj=s-92.*floor(s/92.+.5);seam=max(seam,cov(bj,.03)*.4);
float cs=floor(s/37.),hs=h11(cs*1.7+3.);if(hs>.66){vec2 pc=vec2((floor(h11(cs+9.)*${LN}.)+.5)*lw-${LHs},(cs+.5)*37.),ph=vec2(1.45,2.+9.*h11(cs+4.));vec2 pd=abs(uv-pc)-ph;float pm=max(pd.x,pd.y),w=fwidth(pm)+.004;c=mix(c,c*(hs>.84?.66:1.22),smoothstep(w,-w,pm));seam=max(seam,cov(pm,.025)*.6);}
c=mix(c,vec3(.012),seam);float dust=smoothstep(-.7,.9,al-hw+(n1.r-.5)*.9);c=mix(c,vec3(.075,.071,.064)*(.7+.6*n1.g),dust*.6);
rR=.78-rut*inL*.10+(A.a-.5)*.10;
// 伸び縮みの継ぎ目（橋げたごと）：鉄のくし形
float jb=s-34.*floor(s/34.+.5);float jw=cov(jb,.46)${TK?'*step(vS.x,.5)':''};float jt=mix(.25+.75*smoothstep(.0,.12,abs(fract(lat*5.+floor(jb*4.)*.5)-.5)*2.-.25),.72,smoothstep(.10,.35,max(fwidth(lat)*5.,fwidth(s)*4.)));c=mix(c,vec3(.050,.050,.054)*jt,jw*.85);c=mix(c,vec3(.10),cov(abs(jb)-.36,.13)*.5${TK?'*step(vS.x,.5)':''});rR=mix(rR,.42,jw);
// 白線
float wn=clamp(.78+.35*n1.g-.30*A.a-.25*nf.b*nf.g,0.,1.);float ln=cov(al-${(LH+.05).toFixed(2)},.17);
float dash=smoothstep(.0,.06,3.-abs(s-15.*floor(s/15.+.5)));ln=max(ln,dash*${TK?'cov(lat,.16)':'max(cov(lat,.16),cov(al-lw,.16))'});
float red=0.;if(vS.w>.01){float zd=s-6.*floor(s/6.+.5),ed=cov(abs(lc)-1.30,.13)*cov(s-3.*floor(s/3.+.5),1.5);ln=max(ln,ed*vS.w*inL);red=vS.w*inL*step(abs(lc),1.05)*cov(zd,.75);}
c=mix(c,vec3(.20,.030,.018)*(.7+.6*st),red*.72);
float sd=s-uSt;if(abs(sd)<6.&&al<hw-.2){vec2 k2=floor(vec2(lat,sd)/.5);ln=max(ln*step(1.6,abs(sd)),mod(k2.x+k2.y,2.)*step(abs(sd),1.));ln=max(ln,cov(abs(sd)-1.3,.2));}
ln*=wn;c=mix(c,vec3(.62,.62,.60),ln*.93);rR=mix(rR,.5,ln);
// ぬれた路面
rWet=uWet${TK?'*(1.-smoothstep(.15,.6,vT.z))':''};float lw_=n0.g*.55+n1.r*.27+n0.b*.18+.07*rut+.10*smoothstep(-1.2,.6,al-hw);rPud=smoothstep(.67,.80,lw_)*rWet*.85;c*=mix(1.,.55,rWet);c*=1.-rPud*.45;rR=mix(rR,mix(.34+.12*A.a,.05,rPud),rWet);
vec2 nn=(A.gb*2.-1.)*.62+(A2.gb*2.-1.)*.40;nn*=mix(1.,.30,rWet);nn*=(1.-rPud*.97)*mix(.35,1.,smoothstep(32.,9.,wDist));
if(rWet>.01){vec2 wv=texture2D(tWat,vW.xz*.55+vec2(uT*.05,uT*.03)).xy-.5+texture2D(tWat,vW.zx*.9-vec2(uT*.04,uT*.06)).xy-.5;nn+=wv*.035*rWet;
 if(wDist<26.){for(int k=0;k<2;k++){vec2 rp=vW.xz*(k==0?2.2:3.1)+float(k)*7.3,ri=floor(rp);float rh=h21(ri+float(k)*31.);float tt=fract(uT*1.35+rh);vec2 rc=rp-ri-.5-(vec2(h21(ri+3.),h21(ri+8.))-.5)*.4;float rd=length(rc);float rg=sin((rd-tt*.42)*46.)*smoothstep(.09,.0,abs(rd-tt*.42))*(1.-tt);nn+=rc/max(rd,.02)*rg*.22*smoothstep(26.,10.,wDist)*(.3+.7*rPud);}}}
vec3 Nw=transformDirectionByInverseViewMatrix(normalize(vNormal),viewMatrix);rN=normalize(Nw+r_*nn.x+t_*nn.y);
diffuseColor.rgb=c;wao*=1.-.35*smoothstep(-1.4,1.,al-hw);wlm=0.;
// 高架の照明
rL=lampC(vS.z)*uLamp;vec3 lp=vec3(lat,0.,s),ln_=normalize(vec3(nn.x*.6,1.,nn.y*.6));wIrr=rL*(lampE(lp,ln_,hw,vS.y)*.72+.035)*(1.-.30*smoothstep(-1.4,1.,al-hw));${TK?Z.ROAD:''}`,
  rough:'roughnessFactor=rR;',normal:'normal=normalize((viewMatrix*vec4(rN,0.)).xyz);',
  light:`reflectedLight.indirectSpecular*=mix(.45,1.,rWet);reflectedLight.directSpecular*=mix(.40,1.,rWet);
#ifdef REFL
if(uReflOn>.5&&rWet>.01){vec4 rc=uRM*vec4(vW,1.);vec2 ru=rc.xy/rc.w+vec2(dot(rN.xz,vec2(viewMatrix[0][0],viewMatrix[2][0])),0.)*.12;ru.y+=(rN.x*vT.x+rN.z*vT.y)*.10;
 float lod=mix(3.4,.6,rPud);vec3 rf=vec3(0.);float stp=mix(.032,.004,rPud);for(int i=-2;i<=2;i++)rf+=min(textureLod(tRefl,clamp(ru+vec2(0.,float(i)*stp),.002,.998),lod).rgb,vec3(12.));rf/=5.;
 float nv=max(dot(normalize(vViewPosition),normal),0.);float F=.02+.98*pow(1.-nv,5.);F=mix(F*.62+.016,F,rPud);reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,rf*F,rWet*smoothstep(0.,.04,min(min(rc.x/rc.w,1.-rc.x/rc.w),min(rc.y/rc.w,1.-rc.y/rc.w))));}
#endif
{vec3 vw=normalize(uCam-vW),r_=vec3(-vT.y,0.,vT.x),t_=vec3(vT.x,0.,vT.y);vec3 vl=vec3(dot(vw,r_),vw.y,dot(vw,t_));float dW=min(wDist*.004,.10);vec3 nl=normalize(vec3(dot(rN-vec3(0.,rN.y,0.),r_)*mix(.45,1.,rWet),1.,dot(rN,t_)*mix(.45,1.,rWet)));
 float gl=lampS(vec3(vR.y,0.,vR.x),nl,vl,vR.w,vS.y,clamp(rR+dW,.12,1.));float gk=mix(.85,.95,rWet);
#ifdef REFL
 gk*=1.-.8*uReflOn*rPud;
#endif
 reflectedLight.indirectSpecular+=rL*min(gl,26.)*gk${TK?'*(1.-vT.z)*mix(1.,.68,rWet);'+Z.SPEC:';'}}`});
 // 壁・床・柱・ほかの高速：kind 1=コンクリートの壁 2=金属 3=防音板 4=ほかの高速の路面 5=橋げた 6=灯り 7=低い柵 8=橋脚
 const deckM=wmat(W,'cdeck'+(TK?'T':''),{roughness:.8},{uniforms:P,vp:VP,v:V,p:LAMPG+LCG+(TK?Z.GLSL:'')+`uniform sampler2D tAsp;varying vec4 vR,vS;varying ${VT} vT;float dR,dM;vec3 dE,dN;`,
  color:`float s=vR.x,lat=vR.y,h=vR.z,hw=vR.w,K=floor(vS.x+.5);vec3 r_=vec3(-vT.y,0.,vT.x),t_=vec3(vT.x,0.,vT.y);vec3 Nw=transformDirectionByInverseViewMatrix(normalize(vNormal),viewMatrix);dN=Nw;dE=vec3(0.);dM=0.;dR=.86;
vec4 n0=texture2D(tNoise,vec2(s*.031,h*.21+lat*.03)),n1=texture2D(tNoise,vec2(s*.24,h*.55+lat*.4)),nv=texture2D(tNoise,vec2(s*.42,h*.045));vec3 c=vec3(.4);float L=uLamp;
if(K==1.){c=vec3(.285,.277,.262)*(.72+.45*n0.r)*(.86+.28*n1.g);float str=smoothstep(.52,.80,nv.g)*smoothstep(-.2,1.1,h);c*=1.-.50*str;c*=1.-.45*smoothstep(.38,.0,h)*(.5+.8*n1.r);float pj=s-10.*floor(s/10.+.5);c*=1.-.65*cov(pj,.03);c=mix(c,vec3(.03,.028,.026),smoothstep(.72,.86,n1.b*.5+n0.g*.5)*.35*smoothstep(1.,.2,h));
 // 視線誘導の反射板
 float dq=s-12.*floor(s/12.+.5);if(Nw.y<.5&&dot(Nw,r_)*lat<0.){float bx=step(abs(dq),.085)*step(abs(h-.86),.075);float far=smoothstep(110.,20.,wDist);c=mix(c,vec3(.7),bx);dE+=vec3(1.,.42,.06)*bx*(uNight*(2.2+3.*far)+.05);}
 dR=.88;}
else if(K==2.){c=vec3(.40,.41,.42)*(.75+.4*n0.g);dM=.55;dR=.48;}
else if(K==3.){float rb=fract(h*6.);float pn=s-4.*floor(s/4.+.5);c=mix(vec3(.30,.325,.32),vec3(.235,.26,.265),step(.5,h11(floor(s/120.))))*(.80+.30*n0.r);float rk=1.-smoothstep(.10,.5,fwidth(h*6.));c*=mix(.80,.62+.42*smoothstep(.05,.35,rb)*smoothstep(1.,.75,rb),rk);dN=normalize(Nw+vec3(0.,(rb-.5)*.7*rk,0.));float po=cov(pn,.15);c=mix(c,vec3(.36,.37,.37),po);c*=1.-.35*smoothstep(.6,.85,nv.g);dM=.25;dR=.55;}
else if(${TK?'K==4.||K==9.':'K==4.'}){float st=texture2D(tAsp,vec2(lat,s)*.5).r,w=vS.w;c=mix(vec3(.024),vec3(.115),st)*(.7+.6*n0.r);float ln=max(cov(abs(lat)-(w-.7),.15),w>3.6?cov(lat,.15)*smoothstep(0.,.06,3.-abs(s-15.*floor(s/15.+.5))):0.);c=mix(c,vec3(.55),ln*.85);dR=mix(.8,.32,uWet);c*=mix(1.,.6,uWet);
 // 車の灯りの流れ
 for(int k=0;k<2;k++){float fk=float(k);if(w<3.6&&k>0${TK?'||K==9.':''})break;float x=lat-(w<3.6?0.:(fk*2.-1.)*1.7);float u=s-uT*(19.+fk*4.)+fk*31.;float cell=floor(u/27.),f=u-cell*27.-13.;float on=step(.34,h21(vec2(cell,fk+w)));float tw=exp(-pow((abs(x)-.62)/.16,2.));dE+=on*uLamp*(vec3(1.,.06,.03)*tw*exp(-abs(f+2.2)*1.6)*7.+vec3(1.,.9,.75)*exp(-x*x*.55)*smoothstep(2.,3.5,f)*exp(-(f-3.)*.16)*step(2.,f)*1.1)*(1.-.75*smoothstep(3.,14.,fwidth(s)));}}
else if(K==5.){c=vec3(.31,.335,.31)*(.7+.4*n0.r);c*=1.-.4*smoothstep(.55,.85,nv.g);float rb=s-5.6*floor(s/5.6+.5);c*=1.-.4*cov(rb,.05);dR=.6;L*=.0;wlm=.6;c*=mix(.42,1.,step(-.6,Nw.y));}
else if(K==6.){c=vec3(.7);dE+=lampC(vS.z)*uLamp*46.;}
else if(K==7.){float sp7=fract(s*.42+h*.8);float bd=step(.5,sp7)*step(.36,h)*step(h,.80);c=mix(vec3(.50,.51,.50),vec3(.62,.07,.02),bd)*(.75+.35*n0.r);dR=.45;dM=.1;dE+=vec3(.9,.10,.02)*bd*uNight*.10;}
${TK?Z.DECK:''}else {c=vec3(.33,.325,.31)*(.7+.45*n0.r)*(1.-.35*smoothstep(.55,.85,nv.g));L=0.;wlm=1.-smoothstep(0.,12.,vW.y);}
${TK?'if(K!=5.&&K!=8.&&K!=13.)':'if(K!=5.&&K!=8.)'}wlm=0.;diffuseColor.rgb=c;vec3 nl=vec3(dot(dN,r_),dN.y,dot(dN,t_));wIrr=lampC(vS.z)*L*(lampE(vec3(lat,h,s),nl,hw,vS.y)*(K==2.?.55:1.)+.16)+vec3(.9,.62,.40)*uLamp*(.08+(K==5.||K==8.?LM.a*(Nw.y<-.5?1.1:.7)*smoothstep(3.,12.,vW.y):0.));wao*=mix(1.,.55,smoothstep(.4,-.1,h)*step(K,3.));${TK?Z.DECKL:''}`,
  rough:'roughnessFactor=dR;',metal:'metalnessFactor=dM;',normal:'normal=normalize((viewMatrix*vec4(dN,0.)).xyz);',emis:'totalEmissiveRadiance+=dE;',light:(TK?Z.DECKS:'')+'if(floor(vS.x+.5)==4.'+(TK?'||floor(vS.x+.5)==9.':'')+'){vec3 vw=normalize(uCam-vW),r_=vec3(-vT.y,0.,vT.x),t_=vec3(vT.x,0.,vT.y);reflectedLight.indirectSpecular+=lampC(vS.z)*uLamp*'+(TK?'(1.-vT.z)*':'')+'min(lampS(vec3(vR.y,0.,vR.x),vec3(0.,1.,0.),vec3(dot(vw,r_),vw.y,dot(vw,t_)),vR.w,vS.y,mix(.75,.42,uWet)),8.)*.5;}'});
 const glassM=wmat(W,'cglass'+(TK?'T':''),{roughness:.08,metalness:0,transparent:true,depthWrite:false,side:THREE.DoubleSide},{uniforms:P,vp:VP,v:V,p:'varying vec4 vR,vS;varying '+VT+' vT;',color:`float pn=vR.x-2.*floor(vR.x/2.+.5);vec4 n0=texture2D(tNoise,vec2(vR.x*.06,vR.z*.25));diffuseColor.rgb=vec3(.10,.13,.13);diffuseColor.a=.10+.14*smoothstep(.4,.8,n0.r);float fr=max(cov(pn,.07),cov(vR.z-2.78,.08));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26),fr);diffuseColor.a=max(diffuseColor.a,fr);wIrr=vec3(1.,.8,.6)*uLamp*fr*.9;`,light:'diffuseColor.a=min(1.,diffuseColor.a+dot(reflectedLight.indirectSpecular+reflectedLight.directSpecular,vec3(.35)));'});
 W.deckM=deckM;const out={chunks:[],lamps,sp};
 const add=(g,m,name,o={})=>{if(!g.n)return;const b=g.build(),me=new THREE.Mesh(b,m);me.name=name;me.receiveShadow=true;me.castShadow=!!o.cast;me.matrixAutoUpdate=false;if(o.noRefl)me.userData.noRefl=true;if(o.order)me.renderOrder=o.order;root.add(me);out.chunks.push(me);return me;};W.addMesh=add;
 // ---- 走る道
 const chunk=Math.round((Z?{low:330,mid:260,high:210,ultra:200}:{low:260,mid:200,high:160,ultra:160})[q]/ds);W.chunk=chunk;W.deckG=[];
 for(let a=0;a<n;a+=chunk){let e=Math.min(n,a+chunk);if(n-e<chunk*.4)e=n;const rs=rows(a,e),fs=rs.map(fr);
  {const g=deckGeo(),C=5;let pr=-1;for(const f of fs){let b=-1;const L=Math.hypot(1,f.g,f.bt);for(let c=0;c<C;c++){const la=lerp(-WALL+.1,WALL-.1,c/(C-1));const k=g.v(f.x+f.rx*la,f.y-la*f.bt,f.z+f.rz*la,(-f.g*f.tx+f.bt*f.rx)/L*127,127/L,(-f.g*f.tz+f.bt*f.rz)/L*127,0,f.s,la,0,f.hw,Z?Z.sec[f.i]:0,f.k,f.lc,warn[f.i],f.tx*127,f.tz*127,f.tv*127,0);if(c===0)b=k;}
    if(pr>=0)for(let c=0;c<C-1;c++){const j=pr+c,k=b+c;g.t(j,j+1,k);g.t(k,j+1,k+1);}pr=b;}add(g,roadM,'road',{noRefl:true});}
  const g=deckGeo(),gl=deckGeo(),un=deckGeo();
  for(let sd=0;sd<2;sd++){const S=sd?1:-1,fO=Z&&sd?i=>Z.shift(fr(i)):fr,FS=Z&&sd?fs.map(Z.shift):fs;let i=0;while(i<fs.length-1){const kd=kind[sd][fs[i].i];let j=i+1;while(j<fs.length-1&&kind[sd][fs[j].i]===kd)j++;const R=FS.slice(i,j+1),p=l=>l.map(([x,y])=>[X(x)*S,y]);
     if(kd>7){Z.side(g,R,S,kd);i=j;continue;} // 掘割・トンネル・地面に近い所
     if(kd===3){strip(g,R,p([[8.42,-.02],[8.42,.32],[8.50,.36],[8.62,.36],[8.66,.30],[8.70,-.05]]),S,1);strip(g,R,p([[8.46,.44],[8.46,.78],[8.56,.78],[8.56,.44]]),S,7);}
     else{strip(g,R,p([[8.41,-.02],[8.50,1.0],[8.72,1.0],[8.80,-1.25]]),S,1);if(kd===0){strip(g,R,p([[8.555,1.27],[8.555,1.37],[8.66,1.37],[8.66,1.27]]),S,2);strip(g,R,p([[8.57,1.12],[8.57,1.17],[8.62,1.17]]),S,2);}
      if(kd===1)strip(g,R,p([[8.56,1.0],[8.56,3.1],[8.47,3.5],[8.52,3.55],[8.70,3.1],[8.70,1.0]]),S,3);if(kd===2){strip(gl,R,p([[8.60,1.0],[8.60,2.85]]),S,9);strip(g,R,p([[8.56,2.82],[8.56,2.92],[8.66,2.92],[8.66,2.82]]),S,2);}}
     strip(un,R,[...p([[8.80,-1.25],[7.6,-1.5],[7.2,-2.7],[5.4,-2.7],[5.4,-1.5]]),[0,-1.5]],S,5);
     const ps=low?8:kd===2?4:4,pb=(f,l0,l1,...r)=>box(g,f,Math.min(S*X(l0),S*X(l1)),Math.max(S*X(l0),S*X(l1)),...r);if(kd===0||kd===2||kd===1)for(let s=Math.ceil(R[0].s/ps)*ps;s<R[R.length-1].s;s+=ps){const f=fO(Math.floor(s/ds));if(kd===0)pb(f,8.57,8.65,1.0,1.32,-.035,.035,2);else if(kd===2)pb(f,8.55,8.67,1.0,2.9,-.045,.045,2);else pb(f,8.52,8.74,1.0,3.12,-.06,.06,2);}
     i=j;}}
  if(Z)Z.middle({g,un,gl},fs,a,e);
  for(let k=Math.ceil(a*ds/sp-.5);(k+.5)*sp<e*ds;k++){const s=(k+.5)*sp,ii=s/ds,f=fr(Math.floor(ii)%n);const u=ii-Math.floor(ii);f.x+=f.tx*u*ds;f.z+=f.tz*u*ds;f.y+=f.g*u*ds;f.s=s;if(Z&&Z.noPole(s))continue;pole(g,f,k%2?1:-1,f.hw,X(8.95));if(Z&&k%2)pole(g,Z.shift(f),1,f.hw,X(8.95));}
  W.deckG.push({g,gl,un,a,e});}
 // ---- 橋脚
 const wayAt=new Map(),wk=(x,z)=>Math.floor(x/12)*8192+Math.floor(z/12);for(const w of ways)for(const s of w.S)if(!s.dead){const k=wk(s.x,s.z);(wayAt.get(k)||wayAt.set(k,[]).get(k)).push(s);}
 const blocked=(x,z,y)=>{for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){const l=wayAt.get(wk(x+a*12,z+b*12));if(l)for(const s of l)if(s.y<y-2&&Math.hypot(s.x-x,s.z-z)<Math.max(s.l,s.r)+2)return true;}const k=T.nearest(x,z,14);return k>=0&&Math.hypot(T.x[k]-x,T.z[k]-z)<11&&T.y[k]<y-2;};
 if(Z)Z.piers(W.deckG,blocked);else for(const D of W.deckG)for(let s=Math.ceil(D.a*ds/34)*34;s<D.e*ds;s+=34){const f=fr(Math.floor(s/ds)%n);if(blocked(f.x,f.z,f.y))continue;box(D.un,f,-1.5,1.5,-f.y-.5,-2.7,-1.2,1.2,8);box(D.un,f,-7,7,-4,-2.7,-1.25,1.25,8,0,true);}
 // ---- ほかの高速・出入口（近い物どうしを 400m の升にまとめる）
 const cells=new Map(),cg=(x,z)=>{const k=Math.floor(x/{low:Z?1000:700,mid:520,high:420,ultra:420}[q])+','+Math.floor(z/{low:Z?1000:700,mid:520,high:420,ultra:420}[q]);return cells.get(k)||cells.set(k,deckGeo()).get(k);};
 for(const w of ways){const S=w.S,ks=Math.max(1,Math.round(w.L/sp/2))*2*sp/w.L;const f=s=>s.f||(s.f={x:s.x,y:s.y,z:s.z,tx:s.tx,tz:s.tz,rx:s.rx,rz:s.rz,s:s.s*ks,k:0,bt:0,lc:lampMix((T.nearest(s.x,s.z,500)+1)*ds),hw:w.w,l:s.l,r:s.r,o:s});let i=0;
  while(i<S.length-1){if(S[i].dead||S[i+1].dead){i++;continue;}let j=i+1;while(j<S.length-1&&!S[j+1].dead)j++;
   for(let a=i;a<j;a+=8){const R=S.slice(a,Math.min(j,a+8)+1).filter((_,i,A)=>!Z||!low||i%2===0||i===A.length-1).map(f),g=cg(R[0].x,R[0].z);strip(g,R,F=>[[-F.l,0],[F.r,0]],1,4,w.w);strip(g,R,F=>[[F.r+.25,-1.5],[-F.l-.25,-1.5]],1,5);
    for(const[S1,e,o]of[[1,'r','or'],[-1,'l','ol']]){let c=0;while(c<R.length-1){if(R[c].o[o]||R[c+1].o[o]){c++;continue;}let d=c+1;while(d<R.length-1&&!R[d+1].o[o])d++;strip(g,R.slice(c,d+1),F=>[[S1*(F[e]),-.02],[S1*(F[e]+.05),.95],[S1*(F[e]+.25),.95],[S1*(F[e]+.28),-1.5]],S1,1);if(!low)strip(g,R.slice(c,d+1),F=>[[S1*(F[e]+.10),1.16],[S1*(F[e]+.10),1.25],[S1*(F[e]+.18),1.25]],S1,2);c=d;}}}
   // 灯り・橋脚
   for(let k=0;k<Math.floor(w.L*ks/sp);k++){const t=(k+.5)*sp/ks/w.L*(S.length-1),m=Math.round(t);if(m<i||m>j)continue;const s=S[m];if(k%2&&w.ex)continue;const sd=k%2?1:-1;if(s[sd>0?'or':'ol']||s.la!==undefined&&s.la<WALL+7||s.y<4)continue;const F0=f(s);const lt=(sd>0?s.r:s.l)+.35;pole(cg(s.x,s.z),{...F0,hw:w.w},sd,w.w,lt);}
   for(let m=i+2;m<j;m+=5){const s=S[m];if(s.y<4||Z&&s.la<WALL+w.w+1||blocked(s.x,s.z,s.y))continue;const g=cg(s.x,s.z),F0=f(s);box(g,F0,-1,1,-s.y-.5,-2,-.9,.9,8);box(g,F0,-s.l+.2,s.r-.2,-2.8,-1.5,-.95,.95,8,0,true);}
   i=j;}}
 out.cells=cells;out.finish=()=>{for(const D of W.deckG){add(D.g,deckM,'deck',{cast:true});add(D.un,deckM,'under',{cast:!low,noRefl:true});add(D.gl,glassM,'glass',{order:3,noRefl:true});}for(const g of cells.values())add(g,deckM,'way',{cast:!low});W.deckG=null;};
 out.lc=lampMix;out.fr=fr;out.warn=warn;return out;}
