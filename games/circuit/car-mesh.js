// 車づくりの道具：曲線・なめらかな合成・面の切り分け・部品の寄せ集め
import * as THREE from './three.js';
export const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t;
export const sstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export const smin=(a,b,k)=>{const h=k-Math.abs(a-b);return h<=0?Math.min(a,b):Math.min(a,b)-h*h*h/(6*k*k);};
export const smax=(a,b,k)=>{const h=k-Math.abs(a-b);return h<=0?Math.max(a,b):Math.max(a,b)+h*h*h/(6*k*k);};
/** 点列 [[t,v],...] → C2 級になめらかな関数（単調 3 次 → ぼかし → 3 次 B スプライン） */
export function curve(pts,sig=.05){
 if(typeof pts==='number')return()=>pts;
 const p=pts.slice().sort((a,b)=>a[0]-b[0]),n=p.length,h=[],m=[],t=new Array(n);
 for(let i=0;i<n-1;i++){h[i]=p[i+1][0]-p[i][0];m[i]=(p[i+1][1]-p[i][1])/h[i];}
 t[0]=m[0];t[n-1]=m[n-2];for(let i=1;i<n-1;i++)t[i]=m[i-1]*m[i]<=0?0:3*(h[i-1]+h[i])/((2*h[i]+h[i-1])/m[i-1]+(h[i]+2*h[i-1])/m[i]);
 const ev=x=>{if(x<=p[0][0])return p[0][1]+t[0]*(x-p[0][0]);if(x>=p[n-1][0])return p[n-1][1]+t[n-1]*(x-p[n-1][0]);let i=0;while(x>p[i+1][0])i++;
  const u=(x-p[i][0])/h[i],u2=u*u,u3=u2*u;return(2*u3-3*u2+1)*p[i][1]+(u3-2*u2+u)*h[i]*t[i]+(3*u2-2*u3)*p[i+1][1]+(u3-u2)*h[i]*t[i+1];};
 const a=p[0][0]-.12,b=p[n-1][0]+.12,N=320,ds=(b-a)/N,S=new Float64Array(N+4),R=Math.ceil(sig*2.5/ds);
 for(let i=0;i<N+4;i++){let s=0,w=0;for(let k=-R;k<=R;k++){const g=Math.exp(-.5*(k*ds/sig)**2);s+=g*ev(a+(i-1+k)*ds);w+=g;}S[i]=s/w;}
 return x=>{const q=clamp((x-a)/ds,0,N-1e-6),i=q|0,f=q-i,g=1-f,f2=f*f,f3=f2*f;return(g*g*g*S[i]+(3*f3-6*f2+4)*S[i+1]+(-3*f3+3*f2+3*f+1)*S[i+2]+f3*S[i+3])/6;};
}
/** 角を丸めた多角形の符号つき距離（中が負） */
export function sdPoly(v,r=0){const n=v.length;return(x,y)=>{let d=1e9,s=1;for(let i=0,j=n-1;i<n;j=i++){const ex=v[j][0]-v[i][0],ey=v[j][1]-v[i][1],wx=x-v[i][0],wy=y-v[i][1],c=clamp((wx*ex+wy*ey)/(ex*ex+ey*ey),0,1),bx=wx-ex*c,by=wy-ey*c;d=Math.min(d,bx*bx+by*by);
 const c1=y>=v[i][1],c2=y<v[j][1],c3=ex*wy>ey*wx;if((c1&&c2&&c3)||(!c1&&!c2&&!c3))s=-s;}return s*Math.sqrt(d)-r;};}
/** 札つき三角形の面 */
export class Surf{
 constructor(){this.p=[];this.n=[];this.t=[];this.tag=[];}
 v(x,y,z,nx,ny,nz){this.p.push(x,y,z);this.n.push(nx,ny,nz);return this.p.length/3-1;}
 tri(a,b,c,tag){if(a===b||b===c||a===c)return;this.t.push(a,b,c);this.tag.push(tag);}
 /** f>0 の側を切り出して newTag を付ける。sel=対象の札（文字列か関数）、near=大まかな絞り込み */
 cut(f,sel,newTag,near){
  const p=this.p,n=this.n,T=this.t,G=this.tag,nt=[],ng=[],F=new Map(),E=new Map();const ok=typeof sel==='function'?sel:(s=>g=>g===s)(sel);
  const val=i=>{let q=F.get(i);if(q===undefined){q=f(p[i*3],p[i*3+1],p[i*3+2],n[i*3],n[i*3+1],n[i*3+2]);if(Math.abs(q)<1e-5)q=1e-5;F.set(i,q);}return q;};
  const mid=(a,b)=>{const k=a<b?a*1e7+b:b*1e7+a;let m=E.get(k);if(m!==undefined)return m;let fa=val(a),fb=val(b),u=fa/(fa-fb);
   const L=(A,i,j,w)=>[0,1,2].map(q=>A[i*3+q]+(A[j*3+q]-A[i*3+q])*w);
   { // 1 回だけ割線で詰める
    const P=L(p,a,b,u),Q=L(n,a,b,u),fm=f(P[0],P[1],P[2],Q[0],Q[1],Q[2]);if(fm*fa>0){if(fm!==fb)u=u+(1-u)*fm/(fm-fb);}else if(fm!==fa)u=u*fa/(fa-fm);u=clamp(u,.001,.999);}
   const P=L(p,a,b,u),Q=L(n,a,b,u),l=Math.hypot(...Q)||1;m=this.v(P[0],P[1],P[2],Q[0]/l,Q[1]/l,Q[2]/l);F.set(m,0);E.set(k,m);return m;};
  for(let i=0;i<G.length;i++){const a=T[i*3],b=T[i*3+1],c=T[i*3+2],g=G[i];
   if(!ok(g)||(near&&!near(p[a*3],p[a*3+1],p[a*3+2],n[a*3],n[a*3+1],n[a*3+2]))){nt.push(a,b,c);ng.push(g);continue;}
   const A=val(a)>0,B=val(b)>0,C=val(c)>0;const add=(x,y,z,q)=>{nt.push(x,y,z);ng.push(q?newTag:g);};
   if(A===B&&B===C){add(a,b,c,A);continue;}
   const one=(x,y,z,q)=>{const m=mid(x,y),k=mid(x,z);add(x,m,k,q);add(m,y,z,!q);add(m,z,k,!q);};
   if(A!==B&&A!==C)one(a,b,c,A);else if(B!==A&&B!==C)one(b,c,a,B);else one(c,a,b,C);}
  this.t=nt;this.tag=ng;return this;}
 /** 札の付いた三角形の外周の辺（向きつき） */
 border(tag){const m=new Map(),T=this.t;for(let i=0;i<this.tag.length;i++)if(this.tag[i]===tag)for(let k=0;k<3;k++){const a=T[i*3+k],b=T[i*3+(k+1)%3],r=b*1e7+a;if(m.has(r))m.delete(r);else m.set(a*1e7+b,[a,b]);}return[...m.values()];}
}
const _m=new THREE.Matrix4(),_n=new THREE.Matrix3(),_v=new THREE.Vector3(),_I=new THREE.Matrix4(),_c=new THREE.Color();
const colCache=new Map(),lin=h=>{let c=colCache.get(h);if(!c){_c.set(h);c=[_c.r,_c.g,_c.b];colCache.set(h,c);}return c;};
/** 頂点色・粗さ・金属・灯りの番号つきの寄せ集め。材質 M={c:'#hex',r,m,l(灯り番号),a(不透明度)} */
export class Parts{
 constructor(uv=false){this.p=[];this.n=[];this.c=[];this.q=[];this.i=[];this.uv=uv?[]:null;}
 get count(){return this.p.length/3;}
 v(x,y,z,nx,ny,nz,M,u=0,w=0){const c=lin(M.c||'#000000');this.p.push(x,y,z);this.n.push(nx,ny,nz);this.c.push(c[0],c[1],c[2],M.a??1);this.q.push(M.r??.5,M.m??0,M.l??0,M.o??1);if(this.uv)this.uv.push(u,w);return this.p.length/3-1;}
 geo(g,M,mat=_I,uvFn){const P=g.attributes.position,N=g.attributes.normal,U=g.attributes.uv,b=this.count;_n.getNormalMatrix(mat);const fl=mat.determinant()<0;
  for(let i=0;i<P.count;i++){_v.fromBufferAttribute(P,i).applyMatrix4(mat);const x=_v.x,y=_v.y,z=_v.z;_v.fromBufferAttribute(N,i).applyMatrix3(_n).normalize();const w=uvFn?uvFn(U?U.getX(i):0,U?U.getY(i):0,x,y,z):[M.u??0,M.w??0];const MM=typeof M==='function'?M(x,y,z):M;this.v(x,y,z,_v.x,_v.y,_v.z,MM,w[0],w[1]);}
  const I=g.index;const n=I?I.count:P.count;for(let i=0;i<n;i+=3){const a=I?I.getX(i):i,c=I?I.getX(i+1):i+1,d=I?I.getX(i+2):i+2;fl?this.i.push(b+a,b+d,b+c):this.i.push(b+a,b+c,b+d);}g.dispose();return this;}
 box(w,h,d,M,x,y,z,rx=0,ry=0,rz=0){return this.geo(new THREE.BoxGeometry(w,h,d),M,mat4(x,y,z,rx,ry,rz));}
 /** 四角形（面の向きは頂点の並び。両面にしたいときは both） */
 quad(a,b,c,d,M,both){const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];let x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;const l=Math.hypot(x,y,z)||1;x/=l;y/=l;z/=l;
  for(const s of both?[1,-1]:[1]){const k=[a,b,c,d].map(q=>this.v(q[0],q[1],q[2],x*s,y*s,z*s,M));s>0?this.i.push(k[0],k[1],k[2],k[0],k[2],k[3]):this.i.push(k[0],k[2],k[1],k[0],k[3],k[2]);}return this;}
 /** 断面 sec=[[a,b],...]（閉じた輪）を、点列 path に沿って張る。frame(i)→{o,u,v} */
 loft(n,sec,frame,M,{closed=true,caps=true,smooth=false}={}){const m=sec.length;const R=[];for(let i=0;i<n;i++){const f=frame(i),S=typeof sec[0]==='function'?sec.map(q=>q(i/(n-1))):(f.sec||sec);R.push(S.map(q=>[0,1,2].map(k=>f.o[k]+f.u[k]*q[0]+f.v[k]*q[1])));}
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cr=(a,b)=>{const x=a[1]*b[2]-a[2]*b[1],y=a[2]*b[0]-a[0]*b[2],z=a[0]*b[1]-a[1]*b[0],l=Math.hypot(x,y,z)||1;return[x/l,y/l,z/l];};
  const mm=closed?m:m-1;const ring=(i,j)=>R[i][(j+m)%m];
  // 巻きの向きを 1 か所で決める
  const cx=k=>R[0].reduce((s,q)=>s+q[k],0)/m;let sgn=1;{const a=ring(0,0),b=ring(0,1),c=ring(1,0),nn=cr(sub(b,a),sub(c,a)),o=sub(a,[cx(0),cx(1),cx(2)]);let acc=0;for(let j=0;j<mm;j++){const A=ring(0,j),q=cr(sub(ring(0,j+1),A),sub(ring(1,j),A)),oo=sub(A,[cx(0),cx(1),cx(2)]);acc+=q[0]*oo[0]+q[1]*oo[1]+q[2]*oo[2];}sgn=acc<0?-1:1;}
  if(smooth){const base=[];for(let i=0;i<n;i++)for(let j=0;j<m;j++){const a=ring(i,closed?j-1:Math.max(0,j-1)),b=ring(i,closed?j+1:Math.min(m-1,j+1)),c=R[Math.max(0,i-1)][j],d=R[Math.min(n-1,i+1)][j],q=cr(sub(b,a),sub(d,c)),P=R[i][j];const id=this.v(P[0],P[1],P[2],q[0]*sgn,q[1]*sgn,q[2]*sgn,typeof M==='function'?M(i,j):M);if(!i&&!j)base[0]=id;}
   for(let i=0;i<n-1;i++)for(let j=0;j<mm;j++){const a=base[0]+i*m+j,b=base[0]+i*m+(j+1)%m,c=a+m,d=b+m;sgn>0?this.i.push(a,b,d,a,d,c):this.i.push(a,d,b,a,c,d);}}
  else for(let j=0;j<mm;j++){let pr=null;for(let i=0;i<n;i++){const a=ring(i,j),b=ring(i,j+1),c=ring(Math.max(0,i-1),j),d=ring(Math.min(n-1,i+1),j),q=cr(sub(b,a),sub(d,c)),MM=typeof M==='function'?M(i,j):M;const x=this.v(a[0],a[1],a[2],q[0]*sgn,q[1]*sgn,q[2]*sgn,MM),y=this.v(b[0],b[1],b[2],q[0]*sgn,q[1]*sgn,q[2]*sgn,MM);if(pr)sgn>0?this.i.push(pr[0],pr[1],y,pr[0],y,x):this.i.push(pr[0],y,pr[1],pr[0],x,y);pr=[x,y];}}
  if(caps)for(const e of[0,n-1]){const Q=R[e],a=Q[0];const k=e?R[n-2]:R[1],o=sub(Q[0],k[0]);let q=[0,0,0];for(let j=1;j<m-1;j++){const w=cr(sub(Q[j],a),sub(Q[j+1],a));if(Math.hypot(...sub(Q[j],Q[j+1]))>1e-6){q=w;break;}}const s=q[0]*o[0]+q[1]*o[1]+q[2]*o[2]<0?-1:1,MM=typeof M==='function'?M(e,0):M,c=Q.map(P=>this.v(P[0],P[1],P[2],q[0]*s,q[1]*s,q[2]*s,MM));for(let j=1;j<m-1;j++)s>0?this.i.push(c[0],c[j],c[j+1]):this.i.push(c[0],c[j+1],c[j]);}
  return this;}
 /** なめらかな管 */
 tube(pts,r,M,seg=8,cap=true){const P=pts.map(p=>new THREE.Vector3(...p));const n=P.length,F=[];let up=new THREE.Vector3(0,1,0);for(let i=0;i<n;i++){const t=P[Math.min(n-1,i+1)].clone().sub(P[Math.max(0,i-1)]).normalize();if(Math.abs(t.dot(up))>.95)up=new THREE.Vector3(1,0,0);const u=up.clone().cross(t).normalize(),v=t.clone().cross(u);up=v.clone();const R=typeof r==='function'?r(i/(n-1)):r;F.push({o:P[i].toArray(),u:u.multiplyScalar(R).toArray(),v:v.multiplyScalar(R).toArray()});}
  const s=[];for(let k=0;k<seg;k++)s.push([Math.cos(k/seg*6.28318),Math.sin(k/seg*6.28318)]);return this.loft(n,s,i=>F[i],M,{smooth:seg>5,caps:cap});}
 /** Surf の三角形を足す。map=位置を動かす関数 */
 surf(S,tag,M,{off=null,flip=false,mirror=true,uv=null,nor=null,filter=null}={}){const ok=typeof tag==='function'?tag:g=>g===tag;for(const sx of mirror?[1,-1]:[1]){const K=new Map();const get=i=>{let k=K.get(i);if(k===undefined){let x=S.p[i*3],y=S.p[i*3+1],z=S.p[i*3+2],a=S.n[i*3],b=S.n[i*3+1],c=S.n[i*3+2];const MM=typeof M==='function'?M(x,y,z,a,b,c):M;const w=uv?uv(x*sx,y,z):[0,0];if(off){const o=off(x,y,z,a,b,c);x=o[0];y=o[1];z=o[2];}if(nor){const o=nor(x,y,z,a,b,c);a=o[0];b=o[1];c=o[2];}const f=flip?-1:1;k=this.v(x*sx,y,z,a*sx*f,b*f,c*f,MM,w[0],w[1]);K.set(i,k);}return k;};
   for(let i=0;i<S.tag.length;i++)if(ok(S.tag[i])&&(!filter||[0,1,2].every(k=>{const j=S.t[i*3+k]*3;return filter(S.p[j],S.p[j+1],S.p[j+2]);}))){const a=get(S.t[i*3]),b=get(S.t[i*3+1]),c=get(S.t[i*3+2]);(sx<0)!==flip?this.i.push(a,c,b):this.i.push(a,b,c);}}return this;}
 /** 札の外周を off だけずらした先まで壁でつなぐ */
 wall(S,tag,off,M,{mirror=true,filter=null,from=null}={}){for(const[a,b]of S.border(tag)){const P=[a,b].map(i=>[S.p[i*3],S.p[i*3+1],S.p[i*3+2],S.n[i*3],S.n[i*3+1],S.n[i*3+2]]);if(P[0][0]<1e-4&&P[1][0]<1e-4)continue;if(filter&&!filter(P[0],P[1]))continue;const Q=P.map(p=>off(...p));if(from)for(let i=0;i<2;i++)P[i]=from(...P[i]);
   for(const s of mirror?[1,-1]:[1]){const k=[P[0],P[1],Q[1],Q[0]].map(p=>[p[0]*s,p[1],p[2]]);/* 札の内側（穴の中）を向く */s>0?this.quad(k[0],k[1],k[2],k[3],M):this.quad(k[1],k[0],k[3],k[2],M);}}return this;}
 build(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,4));g.setAttribute('aQ',new THREE.Float32BufferAttribute(this.q,4));if(this.uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));g.setIndex(this.i);g.computeBoundingSphere();return g;}
}
export const mat4=(x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1)=>new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz,'YXZ')),new THREE.Vector3(sx,sy,sz));
