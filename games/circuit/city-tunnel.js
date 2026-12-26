// トンネル・掘割・対向車線（track.kind と data.oppo のあるコース）。区間の計算、壁・天井・坑門・上をまたぐ橋の形、材質の足し分、向こうから来る車
import * as THREE from './three.js';
import {clamp,sstep,wmat} from './world-lib.js';
import {Geo,hash} from './city-lib.js';
export const TP=7; // トンネルの灯りの間隔 m
const OW=5.61,NARROW=14.6; // 壁の内側・これより近い対向車線とは中央分離帯をひと続きにする
// ---- 道の区間：sec 0 高架 1 掘割（道が地面より低い） 2 トンネル。op=対向車線の中心、tv=トンネルの中の度合い
export function makeSections(T,D,GROUND,tunLc){const n=T.n,ds=T.ds,m=i=>(i%n+n)%n,sec=new Uint8Array(n),op=new Float32Array(n),tv=new Float32Array(n),Cc=new Float32Array(n),lcs=new Float32Array(n).fill(-1),q={},O=D.oppo;
 for(let i=0;i<n;i++){const y=T.y[i]-GROUND,c=i/n*O.length,a=Math.floor(c),f=c-a;sec[i]=T.kind[i]===2?2:y<.6?1:0;op[i]=(O[a%O.length]*(1-f)+O[(a+1)%O.length]*f)/10;Cc[i]=clamp(-y-.32,5.45,5.9);}
 const runs=k=>{const o=[];for(let i=0;i<n;i++)if(sec[i]===k&&sec[m(i-1)]!==k){let j=i;while(sec[m(j)]===k)j++;o.push([i,j]);}return o;},tun=runs(2),cut=runs(1);
 tun.forEach(([a,b],k)=>{for(let i=a-4;i<=b+4;i++){const e=Math.min(i-a,b-i)*ds;tv[m(i)]=e<=-6?0:1-.94*Math.exp(-Math.max(0,e+4)/11);}for(let i=a;i<=b;i++)lcs[m(i)]=tunLc[k%tunLc.length];});
 const inHole=(x,z,g=0)=>{const k=T.nearest(x,z,46);if(k<0||sec[k]!==1)return false;T.project(x,z,k,q);return q.lateral>-6.4-g&&q.lateral<op[k]+6.4+g;};
 // 走る道・対向車線の帯の中か（トンネルは地面の下なので含めない）
 const inRoad=(x,z,g=0)=>{const k=T.nearest(x,z,46);if(k<0||sec[k]===2)return false;T.project(x,z,k,q);return q.lateral>-6-g&&q.lateral<op[k]+6+g;};
 const holes=cut.map(([a,b])=>{const L=[],R=[],p={};for(let i=a;;i=Math.min(b,i+3)){const k=m(i);T.at(k*ds,-6.4,p);L.push([p.x,p.z]);T.at(k*ds,op[k]+6.4,p);R.push([p.x,p.z]);if(i>=b)break;}return L.concat(R.reverse());});
 const Z={T,sec,op,tv,C:Cc,tun,cut,holes,inHole,inRoad,br:[],lc:(i,v)=>lcs[i]>=0?lcs[i]:v,
  shift:f=>{const o=op[f.i];return{...f,x:f.x+f.rx*o,y:f.y-o*f.bt,z:f.z+f.rz*o};},
  noPole:s=>{const i=Math.floor(s/ds)%n;return sec[i]===2||sec[m(i+3)]===2||sec[m(i-3)]===2||Z.br.some(b=>Math.abs(T.delta(s,b.s))<b.hw+1.5);},
  kinds(K){for(let i=0;i<n;i++)if(sec[i])K[0][i]=K[1][i]=sec[i]===2?9:8;else if(T.y[i]-GROUND<4.6)K[0][i]=K[1][i]=10;}};
 // ---- 地上の道：掘割の上は、直角に近くまたぐ物だけ橋にする。並んで走る道は壁の手前までの幅にする
 Z.streets=list=>list.map(s=>{let near=false;for(let i=1;i<s.length-2&&!near;i+=2){const l=Math.hypot(s[i+2]-s[i],s[i+3]-s[i+1]),c=Math.ceil(l/14)||1;for(let j=0;j<=c;j++){const x=s[i]+(s[i+2]-s[i])*j/c,z=s[i+1]+(s[i+3]-s[i+1])*j/c,k=T.nearest(x,z,46);if(k>=0&&(sec[k]===1||sec[m(k+12)]===1||sec[m(k-12)]===1)){near=true;break;}}}
  if(!near)return null;const P=[],w=s[0]/2;let L=0;for(let i=1;i<s.length-2;i+=2){const dx=s[i+2]-s[i],dz=s[i+3]-s[i+1],l=Math.hypot(dx,dz);if(l<.5)continue;const c=Math.ceil(l/3);for(let j=0;j<=c;j++){const x=s[i]+dx*j/c,z=s[i+1]+dz*j/c;P.push({x,z,tx:dx/l,tz:dz/l,L:L+l*j/c,in:inHole(x,z),e:j===0,a:-w,b:w,ok:1});}L+=l;}
  for(let i=0;i<P.length;i++)if(P[i].in){let j=i;while(j+1<P.length&&P[j+1].in)j++;const a=P[Math.max(0,i-1)],b=P[Math.min(P.length-1,j+1)],M=P[(i+j)>>1],k=T.nearest(M.x,M.z,46);T.project(M.x,M.z,k,q);const cr=Math.abs(M.tx*q.tz-M.tz*q.tx),lo=Math.max(T.y[k],T.y[m(k+6)],T.y[m(k-6)])-GROUND;
    if(i>0&&j<P.length-1&&b.L-a.L<80&&cr>.55&&lo<-5.5){const pts=P.slice(i-1,j+2);Z.br.push({pts,w,s:q.s,i:k,hw:(w+1)/cr+Math.abs(M.tx*q.tx+M.tz*q.tz)*14});}else for(let e=i;e<=j;e++)P[e].ok=0;i=j;}
  for(const p of P)if(p.ok&&!p.in)for(const S of[-1,1]){let h=w;while(h>0&&inHole(p.x-p.tz*S*h,p.z+p.tx*S*h))h-=.5;if(S<0)p.a=-Math.max(0,h);else p.b=Math.max(0,h);}
  return P;});
 return Z;}
// ---- 材質の足し分（city-road.js の路面・壁の材質に入る。vT.z＝トンネルの中の度合い）
const GLSL=`
#define TPI ${(6.28319/TP).toFixed(5)}
vec3 tunC(float m){return mix(vec3(1.,.47,.14),vec3(1.,.94,.84),m);}
`;
const ROAD=`{float tv=vT.z;if(tv>.004){wSun=1.-smoothstep(.3,.6,tv);wao=mix(wao,.010,tv);wIrr=wIrr*(1.-tv)+tunC(vS.z)*uTun*tv*7.2*(.88+.24*cos(s*TPI))*(1.-.20*pow(al/hw,2.));}}`;
// 天井の灯りの列が路面に細く映って流れる
const SPEC=`if(vT.z>.05){vec3 R=reflect(-vl,normalize(vec3(nl.x*.22,nl.y,nl.z*.22)));float t=5.0/max(R.y,.02),hl=vR.y+R.x*t,hz=vR.x+R.z*t,wd=.30+t*.055*rR,d=abs(abs(hl)-5.4);float da=mix(.55+.75*cos(hz*TPI),.6,smoothstep(4.,40.,t*rR));float F=.03+.97*pow(1.-clamp(R.y,0.,1.),5.);reflectedLight.indirectSpecular+=tunC(vS.z)*uTun*vT.z*F*(max(da,0.)*exp(-d*d/(wd*wd))*min(3.2,1.5/wd)+.20*smoothstep(7.,3.,abs(hl)));}`;
const DECK=`else if(K==10.){c=vec3(.6);dE+=tunC(vS.z)*uTun*24.*(.35+.65*smoothstep(0.,.5,vT.z));}
else if(K==11.){float C=vS.w,al=abs(lat);
 if(Nw.y<-.3){c=vec3(.21,.205,.195)*(.6+.5*n0.r);c*=1.-.35*smoothstep(.4,.9,nv.g);float cj=s-5.*floor(s/5.+.5);c*=1.-.45*cov(cj,.10);c=mix(c,vec3(.05),max(cov(al-2.6,.34),cov(al-.35,.12))*.8);float cb=cov(al-2.6,.16);c=mix(c,vec3(.24),cb*.5);dR=.9;}
 else if(h<1.02){c=vec3(.30,.295,.28)*(.72+.45*n0.r);c*=1.-.45*smoothstep(.40,.0,h)*(.5+.8*n1.r);float pj=s-10.*floor(s/10.+.5);c*=1.-.6*cov(pj,.03);float dq=s-12.*floor(s/12.+.5);float bx=step(abs(dq),.085)*step(abs(h-.84),.075);c=mix(c,vec3(.7),bx);dE+=vec3(1.,.42,.06)*bx*1.6;}
 else if(h<3.94){vec2 pq=vec2(s/1.2,(h-1.)/.98),pc=floor(pq),pf=pq-pc;float pr=h21(pc+floor(vS.z*7.));c=vec3(.66,.655,.62)*(.90+.10*pr);float jn=max(max(cov(pf.x,.022),cov(pf.x-1.,.022)),max(cov(pf.y,.028),cov(pf.y-1.,.028)));c*=1.-.55*jn;
  vec3 ac=vS.z>.85?vec3(.10,.26,.48):vS.z>.5?vec3(.05,.33,.30):vec3(.42,.20,.08);c=mix(c,ac,step(2.96,h)*step(h,3.36));c*=1.-.40*smoothstep(1.9,.9,h)*(.45+.9*n1.r)-.16*smoothstep(.45,.8,nv.g);dR=.22+.25*n1.g;
  float dg=s-10.*floor(s/10.+.5);float gb=step(abs(dg),.11)*step(abs(h-1.32),.055);dE+=vec3(.25,1.,.55)*gb*uTun*3.;}
 else{c=vec3(.25,.245,.235)*(.65+.5*n0.r);float cj=s-5.*floor(s/5.+.5);c*=1.-.4*cov(cj,.08);dR=.85;}}
else if(K==12.){c=vec3(.003);dR=1.;dE+=tunC(vS.z)*uTun*.42*vS.w;}
else if(K==13.){c=vec3(.30,.293,.278)*(.68+.5*n0.r)*(.86+.28*n1.g);c*=1.-.38*smoothstep(.52,.82,nv.g);float pj=s-6.*floor(s/6.+.5);c*=1.-.35*cov(pj,.03);dR=.9;}
else if(K==14.){float ty=floor(s/170.),v=h11(ty+2.),wy=vW.y;
 if(v<.42){c=vec3(.33,.325,.305)*(.66+.5*n0.r);vec2 pq=vec2(s/3.,(h-1.)/1.5),pf=pq-floor(pq+.5);c*=1.-.45*max(cov(pf.x,.014),cov(pf.y,.02));vec2 dq=abs(pq-floor(pq)-.5)-.27;c*=1.-.4*smoothstep(.035,.015,length(dq))*(1.-smoothstep(.02,.06,fwidth(pq.x)));}
 else if(v<.74){float ro=floor(h/.52),sx=s/1.05+.5*mod(ro,2.)+.15*h11(ro);vec2 pf=vec2(fract(sx),fract(h/.52));float rn=h21(vec2(floor(sx),ro));c=mix(vec3(.24,.225,.20),vec3(.36,.345,.31),rn)*(.7+.5*n1.g);float jn=max(max(cov(pf.x,.05),cov(pf.x-1.,.05)),max(cov(pf.y,.09),cov(pf.y-1.,.09)));c*=1.-.6*jn;}
 else{float rb=fract(s/1.5);c=vec3(.31,.305,.29)*(.66+.5*n0.r)*mix(1.,.62+.38*smoothstep(.06,.12,rb)*smoothstep(.62,.56,rb),1.-smoothstep(.15,.6,fwidth(s)));}
 c*=1.-.55*smoothstep(.50,.80,nv.g)*smoothstep(-6.,.3,wy);float iv=smoothstep(.60,.72,n0.g*.55+n1.b*.25+.30*smoothstep(-4.5,.6,wy)*step(.35,h11(ty+7.)));c=mix(c,vec3(.034,.048,.022)*(.5+.9*n1.r),iv*step(wy,.95));L*=.55;c=mix(c,vec3(.36,.355,.335)*(.75+.4*n1.g),step(.0,wy)*(1.-iv));dR=.92;}
`;
const DECKL=`{float tv=vT.z;if(tv>.004){wSun=1.-smoothstep(.3,.6,tv);wao*=mix(1.,.012,tv);float fa=K==11.?(Nw.y<-.3?.50+.16*smoothstep(1.,5.,abs(lat)):.62+.42*smoothstep(.2,4.2,h)+.26*cos(s*TPI)*smoothstep(1.2,4.6,h)):.75;wIrr=mix(wIrr,tunC(vS.z)*uTun*6.2*fa,tv);}}`;
// タイルの壁に、向こう側の灯りの列が映る
const DECKS=`if(floor(vS.x+.5)==11.&&vT.z>.05&&vR.z>1.02&&vR.z<3.94){vec3 vw=normalize(uCam-vW),r_=vec3(-vT.y,0.,vT.x),t_=vec3(vT.x,0.,vT.y);vec3 vl=vec3(dot(vw,r_),vw.y,dot(vw,t_));vec3 R=vec3(vl.x,-vl.y,-vl.z);float sg=vR.y>0.?-1.:1.;float t=10.8/max(R.x*sg,.03),hh=vR.z+R.y*t,wd=.35+t*.05*dR,d=hh-5.0;float F=.04+.96*pow(1.-clamp(abs(vl.x),0.,1.),5.);float da=mix(.6+.7*cos((vR.x+R.z*t)*TPI),.6,smoothstep(20.,90.,t*dR*2.));reflectedLight.indirectSpecular+=tunC(vS.z)*uTun*vT.z*F*(max(da,0.)*exp(-d*d/(wd*wd))*min(3.,1.4/wd)*1.2+.25*smoothstep(7.,2.,abs(hh-2.)));}
`;
// ---- 形
export function attachDraw(W,Z){const{T,q}=W,n=T.n,ds=T.ds,low=q==='low',D=()=>W.deck,G=W.GROUND;Object.assign(Z,{GLSL,ROAD,SPEC,DECK,DECKL,DECKS});
 const eTun=i=>{let d=1e9;for(const[a,b]of Z.tun)if(i>=a&&i<=b)d=Math.min(i-a,b-i);return d*ds;},OT=170; // 対向車線のトンネルは入口から 170m だけ作る
 const tube=(g,R)=>{for(const S of[-1,1]){D().strip(g,R,f=>{const C=Z.C[f.i];return[[OW*S,-.02],[5.70*S,.95],[5.88*S,1.02],[5.92*S,3.94],[5.92*S,C-.75],[5.25*S,C],[0,C]];},S,11);}};
 const lights=(g,f,C)=>{for(const S of[-1,1]){const V=(t,z)=>D().vert(g,f,S*(5.92-.67*t-.05),C-.75+.75*t-.05,-.72*S,-.69,10,0,z),a=V(.26,-1.25),b=V(.26,1.25),c=V(.74,1.25),d=V(.74,-1.25);if(S<0)g.q(a,b,c,d);else g.q(a,d,c,b);}};
 const fan=(g,f,la,h,r,L)=>{const N=low?6:10,V=(a,z,nl,nh,kd,nt=0,rr=r)=>D().vert(g,f,la+Math.cos(a)*rr,h+Math.sin(a)*rr,nl,nh,kd,0,z,nt);for(let i=0;i<N;i++){const a=i/N*6.2832,b=(i+1)/N*6.2832;g.q(V(a,-L,Math.cos(a),Math.sin(a),2),V(b,-L,Math.cos(b),Math.sin(b),2),V(b,L,Math.cos(b),Math.sin(b),2),V(a,L,Math.cos(a),Math.sin(a),2));
   for(const e of[-1,1]){const A=V(a,L*e,0,0,2,e),B=V(b,L*e,0,0,2,e),A2=V(a,L*e*1.001,0,0,12,e,r*.82),B2=V(b,L*e*1.001,0,0,12,e,r*.82),O=D().vert(g,f,la,h,0,0,12,0,L*e*1.001,e);const A3=V(a,L*e*1.001,0,0,2,e,r*.82),B3=V(b,L*e*1.001,0,0,2,e,r*.82);if(e<0){g.q(A,A3,B3,B);g.t(A2,O,B2);}else{g.q(A,B,B3,A3);g.t(A2,B2,O);}}}
  for(const z of[-L*.6,L*.6])D().box(g,f,la-.06,la+.06,h+r*.9,Z.C[f.i],z-.06,z+.06,2);};
 const split=(fs,key)=>{const o=[];let i=0;while(i<fs.length-1){const k=key(fs[i]);let j=i+1;while(j<fs.length-1&&key(fs[j])===k)j++;o.push([k,fs.slice(i,j+1)]);i=j;}return o;};
 Z.side=(g,R,S,kd)=>{const{strip,vert}=D(),p=l=>l.map(([x,y])=>[x*S,y]);
  if(kd===8){strip(g,R,p([[OW,-.02],[5.70,1.0],[6.05,1.0]]),S,1);strip(g,R,f=>{const y=f.y-S*6.1*f.bt-G,H=Math.max(1,1.1-y);return p([[6.05,1.0],[6.12,H],[6.50,H],[6.56,-y-.35]]);},S,14);return;}
  if(kd===10){strip(g,R,p([[OW,-.02],[5.70,1.0],[5.92,1.0],[6.0,-.3]]),S,1);strip(g,R,f=>p([[6.0,-.3],[6.0,-(f.y-G)-.5]]),S,14);return;}
  if(S<0){tube(g,R);return;}
  for(const[k,A]of split(R,f=>eTun(f.i)<=OT?1:0)){if(!k)continue;tube(g,A);strip(g,A,[[-5.6,0],[5.6,0]],1,9,3.95);for(const[f,e]of[[A[0],-1],[A[A.length-1],1]])if(eTun(f.i)>20){const V=(l,h)=>vert(g,f,l,h,0,0,12,1,0,-e),a=V(-6,-.1),b=V(6,-.1),c=V(6,6),d=V(-6,6);g.q(a,b,c,d);g.q(a,d,c,b);}}};
 const road9=(g,A)=>D().strip(g,A.map(Z.shift),[[-5.6,0],[5.6,0]],1,9,3.95);
 Z.middle=({g,un},fs,a,e)=>{const{strip,box,vert,fr}=D();
  for(const[k,R]of split(fs,f=>Z.sec[f.i]===2?-1:(Z.sec[f.i]===1?4:f.y-G<4.6?2:0)+(Z.op[f.i]>NARROW?1:0))){if(k<0)continue;const O=f=>Z.op[f.i],wide=k&1,sc=k>>1;road9(g,R);
   if(!wide)strip(g,R,f=>[[OW,-.02],[5.70,1.0],[O(f)-5.70,1.0],[O(f)-OW,-.02]],1,1);
   else{const lo=f=>sc===2?-.2:sc===1?-(f.y-G)-.5:-1.25;strip(g,R,f=>[[OW,-.02],[5.70,1.0],[5.92,1.0],[6.0,lo(f)]],1,1);strip(g,R,f=>[[O(f)-OW,-.02],[O(f)-5.70,1.0],[O(f)-5.92,1.0],[O(f)-6.0,lo(f)]],-1,1);if(sc===2)strip(g,R,f=>[[6.0,-.12],[O(f)-6.0,-.12]],1,13);}
   if(sc===0){const L=[[6.0,-1.25],[4.8,-1.5],[4.4,-2.7],[2.6,-2.7],[2.6,-1.5],[0,-1.5]];if(wide){strip(un,R,L,1,5);strip(un,R,f=>L.map(([x,y])=>[O(f)-x,y]),-1,5);}else strip(un,R,f=>[...L.slice(1).map(([x,y])=>[O(f)-x,y]).reverse(),...L.slice(1)],1,5);}}
  for(const b of Z.br)if(b.i>=a&&b.i<e)bridge(g,b);
  const sa=a*ds,se=e*ds,inT=i=>Z.sec[i%n]===2;
  for(let s=Math.ceil(sa/TP)*TP;s<se;s+=TP){const i=Math.floor(s/ds);if(!inT(i)||!inT(i+1))continue;const f=fr(i);lights(g,f,Z.C[f.i]);if(eTun(f.i)<OT-3)lights(g,Z.shift(f),Z.C[f.i]);}
  for(const[t0,t1]of Z.tun){const L=(t1-t0)*ds;for(let u=95,k=0;u<L-70;u+=115,k++){const i=t0+Math.round(u/ds);if(i<a||i>=e)continue;const f=fr(i),C=Z.C[f.i];if(k%2){for(const la of[-1.55,1.55])fan(g,f,la,C-.56,.42,1.9);}else{box(g,f,-5.97,-5.86,1.02,3.0,-.75,.75,2);}}
   for(const[i,e2]of[[t0,1],[t1,-1]]){const k=i%n;if(k<a||k>=e)continue;portal(g,fr(k),e2);}}
 };
 // 坑門：トンネルの口のまわりの壁（e=1 入口、-1 出口）
 const portal=(g,f,e)=>{const{box}=D(),o=Z.op[f.i],C=Z.C[f.i],y=f.y-G,H=1.1-y,z0=e>0?0:-.7,z1=e>0?.7:0,b=(l0,l1,h0,h1,zz=0)=>box(g,f,l0,l1,h0,h1,z0-(e>0?zz:0),z1+(e>0?0:zz),13,0,true);
  b(-7.2,o+7.2,C-.5,H+.5);b(-7.2,-5.90,-1,C-.4);b(o+5.90,o+7.2,-1,C-.4);b(5.90,o-5.90,-1,C-.4);b(-7.4,o+7.4,H+.35,H+.75,.18);b(-5.95,5.95,C-.45,C-.12,.10);b(o-5.95,o+5.95,C-.45,C-.12,.10);};
 // 掘割をまたぐ街路の橋：桁の裏・側面・欄干
 const bridge=(g,b)=>{const y0=G-1.12,y1=G+1.0,P=b.pts,A=P[0],B=P[P.length-1],tx=(B.x-A.x),tz=(B.z-A.z),l=Math.hypot(tx,tz),ux=tx/l,uz=tz/l,x0=A.x-ux*1.5,z0=A.z-uz*1.5,L=l+3,hw=b.w+.45;
  const V=(u,v,y,nx,ny,nz)=>g.v(x0+ux*u-uz*v,y,z0+uz*u+ux*v,nx*127,ny*127,nz*127,0,u,v,y-y0,4.5,8,0,1,0,ux*127,uz*127,0,0);const N=[-uz,ux];
  const wall=(v,ya,yb,sg)=>{const a=V(0,v,ya,N[0]*sg,0,N[1]*sg),c=V(L,v,ya,N[0]*sg,0,N[1]*sg),d=V(L,v,yb,N[0]*sg,0,N[1]*sg),e=V(0,v,yb,N[0]*sg,0,N[1]*sg);if(sg>0)g.q(a,e,d,c);else g.q(a,c,d,e);};
  const flat=(v0,v1,y,s)=>{const a=V(0,v0,y,0,s,0),c=V(0,v1,y,0,s,0),d=V(L,v1,y,0,s,0),e=V(L,v0,y,0,s,0);if(s>0)g.q(a,e,d,c);else g.q(a,c,d,e);};
  flat(-hw,hw,y0,-1);
  for(const S of[-1,1]){const mx=(A.x+B.x)/2-uz*S*(hw+.8),mz=(A.z+B.z)/2+ux*S*(hw+.8);const hid=Z.br.some(o=>{if(o===b)return false;const a=o.pts[0],c=o.pts[o.pts.length-1],q=Math.hypot(c.x-a.x,c.z-a.z),d=Math.abs((mx-a.x)*(c.z-a.z)-(mz-a.z)*(c.x-a.x))/q;return d<o.w&&Math.hypot((a.x+c.x)/2-mx,(a.z+c.z)/2-mz)<q;});
   const t=hid?G-.02:y1;wall(S*hw,y0,t,S);if(!hid){wall(S*(hw-.3),G-.1,y1,-S);const a0=Math.min(S*hw,S*(hw-.3)),a1=Math.max(S*hw,S*(hw-.3));flat(a0,a1,y1,1);}}};
 Z.piers=(chunks,blocked)=>{const{box,fr}=D();for(const K of chunks)for(let s=Math.ceil(K.a*ds/34)*34;s<K.e*ds;s+=34){const i=Math.floor(s/ds)%n;if(Z.sec[i]||T.y[i]-G<4.7)continue;const f=fr(i),o=Z.op[i],F=Z.shift(f),nar=o<=NARROW,A=!blocked(f.x,f.z,f.y),B=!blocked(F.x,F.z,F.y),h=-(f.y-G)-.5;if(A)box(K.un,f,-1.2,1.2,h,-2.7,-1.2,1.2,8);if(B)box(K.un,F,-1.2,1.2,-(F.y-G)-.5,-2.7,-1.2,1.2,8);
   if(nar&&A&&B)box(K.un,f,-4.7,o+4.7,-4,-2.7,-1.25,1.25,8,0,true);else{if(A)box(K.un,f,-4.7,4.7,-4,-2.7,-1.25,1.25,8,0,true);if(B)box(K.un,F,-4.7,4.7,-4,-2.7,-1.25,1.25,8,0,true);}}};}
// ---- 対向車線の車：形は 1 つ。いつもカメラの近くの分だけを並べ直す（当たらない）
export function createOncoming(W,Z){const{T,U,q,root}=W,N={low:11,mid:16,high:20,ultra:24}[q],R=T.length/Math.round(T.length/620),n=T.n;   // 1 周をちょうど割り切る間隔（s=0 で飛ばない）
 const g=new Geo([['position',3,Float32Array],['normal',4,Int8Array,1],['aK',2,Float32Array]],128);
 const quad=(a,b,c,d,k,e=0)=>{const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[d[0]-a[0],d[1]-a[1],d[2]-a[2]],m=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...m),V=p=>g.v(...p,m[0]/l*127,m[1]/l*127,m[2]/l*127,0,k,e);g.q(V(a),V(b),V(c),V(d));};
 // 断面（前後 z・上 y・半分の幅）をつなぐ。+z が前
 const hull=(S,k)=>{for(let i=0;i<S.length-1;i++){const[z0,l0,h0,w0]=S[i],[z1,l1,h1,w1]=S[i+1];quad([w1,l1,z1],[w0,l0,z0],[w0,h0,z0],[w1,h1,z1],k);quad([-w0,l0,z0],[-w1,l1,z1],[-w1,h1,z1],[-w0,h0,z0],k);quad([w0,h0,z0],[-w0,h0,z0],[-w1,h1,z1],[w1,h1,z1],k);}};
 hull([[-2.2,.28,.62,.78],[-2.05,.25,.92,.86],[-.9,.22,.96,.88],[.9,.22,.92,.88],[1.9,.25,.78,.86],[2.2,.28,.55,.74]],0);hull([[-1.75,.9,.94,.72],[-1.0,.9,1.38,.60],[.25,.9,1.40,.60],[1.05,.9,.92,.70]],1);quad([-.74,.28,2.2],[.74,.28,2.2],[.74,.55,2.2],[-.74,.55,2.2],2);quad([.78,.28,-2.2],[-.78,.28,-2.2],[-.78,.62,-2.2],[.78,.62,-2.2],2);
 for(const s of[-1,1]){quad([s*.56-.17,.56,2.17],[s*.56+.17,.56,2.17],[s*.56+.17,.70,2.10],[s*.56-.17,.70,2.10],3);quad([s*.60+.17,.66,-2.19],[s*.60-.17,.66,-2.19],[s*.60-.17,.80,-2.13],[s*.60+.17,.80,-2.13],4);for(const z of[-1.35,1.35])quad([s*.885,.0,z+s*.31],[s*.885,.0,z-s*.31],[s*.885,.6,z-s*.31],[s*.885,.6,z+s*.31],2);}
 const M=wmat(W,'coppo',{roughness:.35,metalness:.1},{vp:'attribute vec2 aK;attribute vec4 iC;varying vec2 vK;varying vec4 vI;',v:'vK=aK;vI=iC;',p:'varying vec2 vK;varying vec4 vI;vec3 cE;',color:`float K=floor(vK.x+.5);diffuseColor.rgb=K<.5?vI.rgb:K<1.5?vec3(.012,.014,.016):vec3(.02);cE=K>3.5?vec3(1.,.03,.015)*(uNight*5.+.05):K>2.5?vec3(1.,.95,.85)*(uNight*34.+uWet*6.+.25):vec3(0.);wIrr=vec3(1.,.82,.62)*uLamp*3.;wlm=0.;`,emis:'totalEmissiveRadiance+=cE;'});
 const me=new THREE.InstancedMesh(g.build(),M,N),col=new Float32Array(N*4),P=[[.55,.56,.57],[.72,.72,.70],[.02,.02,.025],[.16,.17,.18],[.05,.09,.20],[.33,.04,.03],[.60,.60,.58],[.10,.11,.12]];for(let i=0;i<N;i++)col.set([...P[Math.floor(hash(i*7+3)*P.length)],1],i*4);me.geometry.setAttribute('iC',new THREE.InstancedBufferAttribute(col,4));me.name='oncoming';me.frustumCulled=false;me.receiveShadow=true;root.add(me);
 // 前の灯りのにじみ（夜だけ）
 const gg=new THREE.InstancedBufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));gg.setIndex([0,1,2,0,2,3]);const ga=new THREE.InstancedBufferAttribute(new Float32Array(N*8),4);ga.setUsage(THREE.DynamicDrawUsage);gg.setAttribute('a',ga);gg.instanceCount=N*2;
 const GM=new THREE.ShaderMaterial({uniforms:{uNight:U.uNight,uWet:U.uWet},vertexShader:'attribute vec4 a;varying vec2 u;varying float k;uniform float uWet;void main(){u=position.xy;vec4 p=viewMatrix*vec4(a.xyz,1.);float d=length(p.xyz);p.xy+=position.xy*(.42+d*.0075)*(1.+uWet*.5);p.xyz*=1.-min(.3,.9/d);k=a.w*smoothstep(4.,18.,d);gl_Position=projectionMatrix*p;if(k<=0.)gl_Position=vec4(2.,2.,2.,1.);}',fragmentShader:'varying vec2 u;varying float k;uniform float uNight;void main(){float r=length(u);float g=pow(max(0.,1.-r),3.)*.55+pow(max(0.,1.-r),12.)*3.;gl_FragColor=vec4(vec3(1.,.95,.86)*g*k*uNight,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',blending:THREE.AdditiveBlending,transparent:true,depthWrite:false});
 const gl=new THREE.Mesh(gg,GM);gl.frustumCulled=false;gl.renderOrder=8;gl.name='oncomingGlow';gl.userData.noRefl=true;root.add(gl);
 const m4=new THREE.Matrix4(),X=new THREE.Vector3(),Y=new THREE.Vector3(),F=new THREE.Vector3(),fw=new THREE.Vector3(),p={},a={};
 return{update(cam,t){const c=T.project(cam.position.x,cam.position.z,-1,p),cs=c.s;cam.getWorldDirection(fw);const dir=fw.x*c.tx+fw.z*c.tz>=0?1:-1;
   for(let i=0;i<N;i++){const lane=i%2,v=lane?24:20;const b0=dir>0?110:R-110,u=(((i+.8*hash(i*3))*R/N-v*t-cs+b0)%R+R)%R,s=cs+u-b0,j=(Math.floor(s/T.ds)%n+n)%n,o=Z.op[j];let k=1;if(Z.sec[j]===2){let e=1e9;for(const[x,y]of Z.tun)if(j>=x&&j<=y)e=Math.min(j-x,y-j);if(e*T.ds>160)k=0;}
    T.at(s,o+(lane?-1.63:1.63),a);F.set(-a.tx,-a.grade,-a.tz).normalize();X.set(-a.rx,Math.tan(a.bank),-a.rz).normalize();Y.crossVectors(X.negate(),F.negate()).normalize();F.negate();X.crossVectors(Y,F);
    m4.makeBasis(X,Y,F);m4.setPosition(a.x,a.y,a.z);if(!k)m4.scale(X.set(1e-4,1e-4,1e-4));me.setMatrixAt(i,m4);for(const b of[0,1]){const w=b?-.56:.56;ga.setXYZW(i*2+b,a.x-a.rx*w-a.tx*2.25,a.y+.63,a.z-a.rz*w-a.tz*2.25,k);}}
   me.instanceMatrix.needsUpdate=true;ga.needsUpdate=true;gl.visible=U.uNight.value>.05;},
  dispose(){GM.dispose();me.dispose();}};}
