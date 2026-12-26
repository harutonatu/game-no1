// 街の描画の土台：形をためる箱・高架の照明の計算（道の座標で解く）・模様
import * as THREE from './three.js';
import {bake} from './world-lib.js';
export const hash=i=>{let h=Math.imul(i|0,374761393)+668265263|0;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296;};
export const HL=8.9; // 照明の高さ m（路面から）
// 形をためる箱：属性を 1 本ずつ型つきの配列にためる（大きな一時メモリを作らない）
export class Geo{
 constructor(attrs,cap=1024){this.at=attrs;this.cap=cap;this.n=0;this.a=attrs.map(([,s,A])=>new A(cap*s));this.ix=new Uint32Array(cap*2);this.m=0;}
 v(...x){if(this.n===this.cap){this.cap*=2;this.a=this.a.map((o,i)=>{const b=new o.constructor(this.cap*this.at[i][1]);b.set(o);return b;});}let k=0;for(let i=0;i<this.a.length;i++){const s=this.at[i][1],o=this.a[i];let p=this.n*s;for(let j=0;j<s;j++)o[p++]=x[k++];}return this.n++;}
 t(a,b,c){if(this.m+3>this.ix.length){const b2=new Uint32Array(this.ix.length*2);b2.set(this.ix);this.ix=b2;}this.ix[this.m++]=a;this.ix[this.m++]=b;this.ix[this.m++]=c;}
 q(a,b,c,d){this.t(a,b,c);this.t(a,c,d);}
 build(){const g=new THREE.BufferGeometry();this.at.forEach(([n,s,,norm],i)=>g.setAttribute(n,new THREE.BufferAttribute(this.a[i].slice(0,this.n*s),s,!!norm)));const I=this.ix.subarray(0,this.m);g.setIndex(new THREE.BufferAttribute(this.n<65536?new Uint16Array(I):I.slice(),1));g.computeBoundingSphere();this.a=this.ix=null;return g;}}
// 高架の照明：道の座標 (横, 高さ, 距離) で、左右交互に並ぶ灯りの明るさを解く。光の地図がいらず、遠くまでにじまない
export const LAMPG=`
uniform float uSp;
vec3 lampP(float i,float hw){return vec3((mod(i,2.)<.5?-1.:1.)*(hw-.45),${HL.toFixed(2)},(i+.5)*uSp);}
float lampE(vec3 p,vec3 n,float hw,float k){float x0=p.z/uSp-.5,i0=floor(x0),E=0.;for(int j=-1;j<=2;j++){vec3 L=lampP(i0+float(j),hw);float wn=1.-smoothstep(1.,2.,abs(i0+float(j)-x0));float ds=L.z-p.z;L.x+=.5*k*ds*ds;vec3 d=L-p;float r2=dot(d,d)+.2;vec3 l=d*inversesqrt(r2);float c=clamp(l.y,0.,1.);E+=clamp(dot(n,l)*.9+.1,0.,1.)*c*(1.75-.95*c)/r2*wn;}return E*780.;}
float lampS(vec3 p,vec3 n,vec3 v,float hw,float k,float r){vec3 R=reflect(-v,n);float t=(${HL.toFixed(2)}-p.y)/max(R.y,.03);float sh=p.z+clamp(R.z*t,-170.,170.);float x0=sh/uSp-.5,i0=floor(x0),S=0.;float a=r*r,a2=a*a;float nv=max(dot(n,v),.02);
 for(int j=-1;j<=2;j++){vec3 L=lampP(i0+float(j),hw);float ds=L.z-p.z;L.x+=.5*k*min(ds*ds,3e4);vec3 d=L-p;float r2=dot(d,d)+1.;vec3 l=d*inversesqrt(r2);float nl=max(dot(n,l),0.);vec3 h=normalize(l+v);float nh=max(dot(n,h),0.),vh=max(dot(v,h),0.);float q=nh*nh*(a2-1.)+1.;float D=a2/(3.14159*q*q);float V=.5/(nl*(nv*(1.-a)+a)+nv*(nl*(1.-a)+a)+1e-4);float f=1.-vh,f2=f*f;f=f2*f2*f;S+=D*V*(.04+.96*f)*nl/r2*smoothstep(190.,120.,abs(ds))*(1.-smoothstep(1.,2.,abs(i0+float(j)-x0)));}return S*620.;}
`;
export function cityTextures(W){const{renderer,q}=W,S={low:512,mid:1024,high:1024,ultra:2048}[q],an=Math.min(renderer.capabilities.getMaxAnisotropy(),{low:4,mid:8,high:16,ultra:16}[q]),Tx={an};
 Tx.noise=bake(renderer,256,256,`void main(){gl_FragColor=vec4(fb(vUv,4.,5),fb(vUv+.37,9.,4),fb(vUv+.71,24.,3),hh(floor(vUv*256.)));gl_FragColor.rgb=clamp((gl_FragColor.rgb-.48)*1.75+.5,0.,1.);}`,{},{aniso:4});
 // アスファルト：R=色の濃淡 GB=法線 A=くぼみ
 Tx.asp=bake(renderer,S,S,`float H(vec2 u){vec3 a=wor(u,150.),b=wor(u+.31,74.);float f=fb(u,40.,4);return max(smoothstep(.62,.12,a.x)*(.45+.55*a.z),smoothstep(.5,.1,b.x)*step(.55,b.z)*(.7+.3*b.z))*.8+f*.35;}
void main(){float e=1./1024.;float h=H(vUv),x=H(vUv+vec2(e,0.)),y=H(vUv+vec2(0.,e));vec3 a=wor(vUv,150.),b=wor(vUv+.31,74.);float st=.35+.5*a.z*smoothstep(.6,.3,a.x)+.35*step(.55,b.z)*(b.z-.4)*smoothstep(.5,.3,b.x);st*=.55+.6*h;st+=.12*(fb(vUv,12.,5)-.5);vec2 n=vec2(h-x,h-y)*1.1;gl_FragColor=vec4(clamp(st,0.,1.),clamp(n*.5+.5,0.,1.),clamp(h,0.,1.));}`,{},{aniso:an});
 Tx.wat=bake(renderer,q==='low'?256:512,q==='low'?256:512,`float H(vec2 u){float s=0.;for(int i=0;i<4;i++){float p=5.*pow(2.,float(i));float n=vn(u*p+vec2(vn(u*p*.5+3.,p*.5)*1.6,0.),p);s+=(1.-abs(n*2.-1.))*pow(.5,float(i));}return s*.5;}
void main(){float e=1./512.;float h=H(vUv);gl_FragColor=vec4(clamp(vec2(H(vUv-vec2(e,0.))-H(vUv+vec2(e,0.)),H(vUv-vec2(0.,e))-H(vUv+vec2(0.,e)))*4.+.5,0.,1.),h,fb(vUv,12.,5));}`,{},{aniso:an});
 Tx.dispose=()=>{for(const k in Tx)Tx[k].dispose?.();};return Tx;}
