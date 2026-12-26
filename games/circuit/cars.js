// 車：CARS（諸元）・COLORS・createCar（モデル）・createEffects（煙など。effects.js）
import * as THREE from './three.js';
import {CARS,COLORS} from './car-specs.js';
import {buildCar,buildSteer,buildDriver,wheelY,wheelZ} from './car-build.js';
import {paintMat,partMat} from './car-mat.js';
import {liveryTexture} from './car-livery.js';
import {tyreMap} from './car-wheel.js';
import {clamp,lerp} from './car-mesh.js';
export {CARS,COLORS};export {createEffects} from './effects.js';
const lazy=f=>{let v;return()=>v||(v=f());};
// 地面の影の絵（車の下が濃く、外へやわらかく消える）
const shadowTex=lazy(()=>{const W=128,H=256,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d'),I=g.createImageData(W,H);for(let j=0;j<H;j++)for(let i=0;i<W;i++){const x=(i+.5)/W*2-1,y=(j+.5)/H*2-1;const X=Math.abs(x)*1.18,Y=Math.abs(y)*1.12;/* 半幅・半長を 1 とする角の丸い形 */const e=Math.pow(Math.pow(X,5)+Math.pow(Y,7),1/6);let a=1-clamp((e-.74)/.38,0,1);a=a*a*(3-2*a);const o=(j*W+i)*4;I.data[o]=I.data[o+1]=I.data[o+2]=0;I.data[o+3]=a*225;}g.putImageData(I,0,0);const t=new THREE.CanvasTexture(c);return t;});
const shadowGeo=lazy(()=>new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2));
const shadowMat=lazy(()=>new THREE.MeshBasicMaterial({map:shadowTex(),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4,fog:false}));
const steerGeo=lazy(buildSteer),drv={};
// 光のにじみ（前照灯・尾灯・排気の火）と路面の明かりを 1 回で描く。aT=(種類 0=板 1=路面, 番号) aO=中心
const glowMat=()=>new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{uI:{value:new Float32Array(6)}},
 vertexShader:`attribute vec3 aO;attribute vec3 aT;attribute vec3 aC;uniform float uI[6];varying vec2 vUv;varying vec4 vC;varying float vK;
 void main(){vUv=uv*2.-1.;int id=int(aT.y+.5);float I=uI[id];vK=aT.x;vec3 vn=normalize(mat3(modelViewMatrix)*vec3(0.,0.,aT.z));vec4 m=modelViewMatrix*vec4(aO,1.);
  if(aT.x<.5){float f=dot(vn,normalize(-m.xyz));f=smoothstep(-.05,.8,f);I*=f;m.xyz+=vec3(position.xy*(I>.0?1.:0.)*(1.+.02*min(-m.z,60.)),0.)+normalize(-m.xyz)*.45;}else m=modelViewMatrix*vec4(position,1.);
  vC=vec4(aC*I,1.);gl_Position=projectionMatrix*m;}`,
 fragmentShader:`varying vec2 vUv;varying vec4 vC;varying float vK;void main(){float a;if(vK<.5){float d=length(vUv);a=exp(-d*d*11.)*.16+exp(-d*d*90.)*.9;a*=smoothstep(1.,.6,d);}else{float y=vUv.y*.5+.5;float w=mix(.22,.95,y);a=exp(-pow(abs(vUv.x)/w,2.)*2.2)*smoothstep(0.,.10,y)*pow(1.-y,1.6)*1.3;}
  if(a*max(vC.r,vC.b)<.002)discard;gl_FragColor=vec4(vC.rgb*a,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`});
function glowGeo(S,D){const g={p:[],u:[],o:[],t:[],c:[],i:[]};const q=(o,w,h,t,c,pl)=>{const b=g.p.length/3;for(const[x,y]of[[-1,-1],[1,-1],[1,1],[-1,1]]){if(pl)g.p.push(x*w,.03,pl[0]+(y*.5+.5)*pl[1]);else g.p.push(x*w,y*h,0);g.u.push((x+1)/2,(y+1)/2);g.o.push(...o);g.t.push(...t);g.c.push(...c);}pl&&pl[1]>0?g.i.push(b,b+2,b+1,b,b+3,b+2):g.i.push(b,b+1,b+2,b,b+2,b+3);};
 const lamp=D.cuts.find(c=>c.kind==='lamp'),ta=D.cuts.find(c=>c.kind==='tail');const pu=D.popup,L=pu?[pu.x,S.yT(pu.x,pu.z)+pu.h*.5]:lamp.lens[0],tp=ta.poly,tx=tp.reduce((s,p)=>Math.max(s,p[0]),0)-.12,ty=tp.reduce((s,p)=>s+p[1],0)/tp.length;
 for(const s of[1,-1]){q([L[0]*s,L[1],pu?pu.z+pu.d*.5:S.zF(L[0],L[1])],.55,.55,[0,0,1],[.75,.86,1]);q([tx*s,ty,S.zR(tx,ty)],.62,.44,[0,1,-1],[1,.03,.02]);}
 q([0,.03,2],3.6,0,[1,2,1],[.80,.88,1],[S.car.dims.length/2-.1,22]);q([0,.03,-2],1.5,0,[1,3,1],[1,.04,.02],[-S.car.dims.length/2+.1,-3.2]);
 for(const e of D.exh)for(const s of D.exh1?[1]:e[0]<0?[]:[1,-1])q([e[0]*s,e[1],S.zR(Math.abs(e[0]),e[1])-.10],.20,.20,[0,4,-1],[1,.42,.12]);
 const G=new THREE.BufferGeometry();for(const[k,a,n]of[['position',g.p,3],['uv',g.u,2],['aO',g.o,3],['aT',g.t,3],['aC',g.c,3]])G.setAttribute(k,new THREE.Float32BufferAttribute(a,n));G.setIndex(g.i);G.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.5,0),24);return G;}
const glowCache={};
/** quality='low'|'mid'|'high'|'ultra'、lod='player'（既定）|'near'|'far'|'auto'（相手。距離で切り替え） */
export function createCar({id='gt',color=0,number=7,quality='high',lod='player',shadow=true}={}){
 const def=CARS.find(c=>c.id===id)||CARS[0];id=def.id;const Q=['low','mid','high','ultra'].indexOf(quality);const player=lod==='player';
 const lvN=player?[1,2,3,4][Q]:Q===0?0:1;const group=new THREE.Group();group.name='car-'+id;const lean=new THREE.Group();group.add(lean);
 let C=pick(color);function pick(c){return typeof c==='number'?COLORS[((c%COLORS.length)+COLORS.length)%COLORS.length]:typeof c==='string'?(COLORS.find(k=>k.name===c)||{...COLORS[0],hex:c}):c;}
 const g=buildCar(id,lvN),{S,D}=g;const opt=()=>({id,S,D,color:C,number});
 const tex=liveryTexture(player?[1024,1024,2048,2048][Q]:[512,512,1024,1024][Q],opt());
 const mP=paintMat(tex,C,quality==='low'||(!player&&Q<2)?'low':quality),mG=partMat({glass:true}),mB=partMat(),mW=partMat({map:tyreMap(),wheel:true});mP.map.anisotropy=player?8:4;
 mB.userData.u.uL.value.set([0,2.2,1,0,0,0,0,0]);const uB=mB.userData.u.uL.value,uW=mW.userData.u;
 const far=!player&&lod!=='near'&&lvN>0?buildCar(id,0):null;
 const mk=(G,m,par,cast=true)=>{if(!G)return null;const o=new THREE.Mesh(G,m);o.castShadow=cast&&shadow;o.receiveShadow=true;par.add(o);return o;};
 const nearG=new THREE.Group(),farG=new THREE.Group();lean.add(nearG,farG);farG.visible=false;
 mk(g.paint,mP,nearG);mk(g.part,mB,nearG);const oG=mk(g.glass,mG,nearG,false);if(oG)oG.renderOrder=3;if(far){mk(far.paint,mP,farG);mk(far.part,mB,farG);}
 let driver=null,steer=null,dash=null;if(lvN>0){driver=mk(drv[id]||(drv[id]=buildDriver(id)),mB,nearG,false);}
 if(player){steer=mk(steerGeo(),mB,nearG,false);steer.position.set(-.36,wheelY(S),wheelZ(S));steer.rotation.order='YXZ';steer.rotation.x=.36;steer.rotation.y=Math.PI;}
 // 車輪は 1 回の描画（4 個のインスタンス）
 const inst=(G,m)=>{const o=new THREE.InstancedMesh(G,m,4);o.castShadow=shadow;o.receiveShadow=true;o.frustumCulled=false;o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);return o;};
 const wh=inst(g.wheel,mW),cal=g.caliper?inst(g.caliper,mW):null;group.add(wh);if(cal)group.add(cal);let whF=null;if(far){whF=inst(far.wheel,mW);group.add(whF);whF.visible=false;}
 const sh=new THREE.Mesh(shadowGeo(),shadowMat());sh.scale.set(def.dims.width*1.18,1,def.dims.length*1.12);sh.position.y=.012;sh.renderOrder=1;sh.userData.blob=true;group.add(sh);
 const mL=glowMat(),glow=new THREE.Mesh(glowCache[id]||(glowCache[id]=glowGeo(S,D)),mL);glow.renderOrder=6;group.add(glow);const uI=mL.uniforms.uI.value;
 // 計器（コクピット視点のときだけ描き直す）
 let gauge=null;if(player){const cv=document.createElement('canvas');cv.width=512;cv.height=192;const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;const m=new THREE.Mesh(new THREE.PlaneGeometry(.25,.094),new THREE.MeshBasicMaterial({map:t,toneMapped:false}));m.position.set(-.36,S.d.ws[1]+.028,wheelZ(S)+.10);m.rotation.order='YXZ';m.rotation.set(-.22,Math.PI,0);m.rotation.x=.22;nearG.add(m);gauge={cv,t,m,k:0};m.visible=false;}
 // 本物の光（プレイヤーだけ）
 let spots=[];const setSpots=on=>{if(on&&!spots.length&&player){const n=Q>1?2:1;for(let i=0;i<n;i++){const l=new THREE.SpotLight('#dce8ff',0,130,.46,.65,1.35);l.position.set(n>1?(i?-.68:.68):0,.66,def.dims.length/2-.25);l.target.position.set(n>1?(i?-2.2:2.2):0,-.9,28);lean.add(l,l.target);spots.push(l);}}for(const l of spots)l.intensity=on?(Q>1?900:1300):0;};
 // --- 毎フレーム
 const m4=new THREE.Matrix4(),q1=new THREE.Quaternion(),e1=new THREE.Euler(0,0,0,'YXZ'),v1=new THREE.Vector3(),v3=new THREE.Vector3(1,1,1),qx=new THREE.Quaternion(),X=new THREE.Vector3(1,0,0);
 let brk=0,heat=0,fire=0,thrP=0,night=0,cockpit=false,spinP=[0,0,0,0],blur=0,lastLv=-1,t=0,smS=0;const WW=.28;
 const place=(st)=>{for(let i=0;i<4;i++){const f=i<2,s=i%2?-1:1,w=st&&st.wheels&&st.wheels[i],hb=g.hubs[f?0:1],wd=g.wW[f?0:1];const steerA=f?(st?.steer||0):0,sp=w?w.spin||0:0;const cam=(f?-.028:-.022)*s;
   v1.set((hb[0]-wd/2)*s,g.R,hb[1]);e1.set(0,steerA+(s<0?Math.PI:0),0);q1.setFromEuler(e1);qx.setFromAxisAngle(new THREE.Vector3(0,0,1),cam*s);q1.multiply(qx);v3.set(wd/WW,1,1);
   if(cal){cal.setMatrixAt(i,m4.compose(v1,q1,v3));}qx.setFromAxisAngle(X,sp*s);q1.multiply(qx);m4.compose(v1,q1,v3);wh.setMatrixAt(i,m4);if(whF)whF.setMatrixAt(i,m4);}
  wh.instanceMatrix.needsUpdate=true;if(whF)whF.instanceMatrix.needsUpdate=true;if(cal)cal.instanceMatrix.needsUpdate=true;};
 const lamps=()=>{uB[1]=night?5.5:2.0;uB[2]=(night?1.1:.45)+brk*8;uB[3]=.05+brk*9;uB[7]=(night?.05:.015)+brk*1.9;uB[4]=0;uB[5]=night?9:.0;uW.uL.value[6]=heat*heat*5;
  uI[0]=night?1.5:0;uI[1]=(night?.30:.0)+brk*(night?1.3:1.15);uI[2]=night&&!player?.55:0;uI[3]=night?.05+brk*.22:0;uI[4]=fire;setSpots(!!night);};
 const setLod=n=>{const f=n==='far'||n===1;if(!far)return;if(f===farG.visible)return;farG.visible=f;nearG.visible=!f;wh.visible=!f;if(cal)cal.visible=!f;whF.visible=f;};
 if(!player&&lod==='auto'&&far)sh.onBeforeRender=(r,sc,cam)=>{if(!cam.isPerspectiveCamera)return;v1.setFromMatrixPosition(group.matrixWorld);const dist=v1.distanceTo(cam.position)*Math.tan(cam.fov*Math.PI/360)/.55;setLod(dist>(farG.visible?26:30)*[1,1,1.5,2][Q]?'far':'near');};
 if(lod==='far')setLod('far');
 const api={group,def,anchors:{hood:new THREE.Vector3(0,S.yT(0,d0(.35))+.22,d0(.35)),cockpit:new THREE.Vector3(-.36,Math.min(S.d.ws[1]+.25,S.yT(.36,D.seat+.12)-.125),D.seat+.16),rear:new THREE.Vector3(0,S.yT(0,-1)+.12,-S.car.dims.length/2+.3)},
  setLod,setLights(on){night=on?1:0;lamps();},
  /** state は約束の形。env={time,wet} を state.env か第 3 引数で渡すと夜に灯りがつく */
  setState(st,dt=0,env){t+=dt;group.position.set(st.x||0,st.y||0,st.z||0);group.rotation.set(st.pitch||0,st.yaw||0,st.roll||0,'YXZ');
   const w=st.wheels;if(w){const a=w.map(k=>k.susp||0);lean.position.y=-(st.heave??(a[0]+a[1]+a[2]+a[3])/4);lean.rotation.set(clamp(st.bodyPitch??(a[0]+a[1]-a[2]-a[3])/2/def.dims.wheelbase,-.06,.06),0,clamp(st.bodyRoll??(a[1]+a[3]-a[0]-a[2])/2/def.dims.trackF,-.07,.07));}
   const e=env||st.env;if(e)night=e.time==='night'||e.wet&&e.time==='sunset'?1:0;brk+=((st.brake>.04?1:0)-brk)*Math.min(1,dt*28||1);
   const v=Math.abs(st.speed||0);heat=clamp(heat+dt*((st.brake||0)*Math.min(1,v/45)*.75-heat*(.16+v*.004)),0,1);
   // アフターファイア：高回転でアクセルを抜いた時・変速の時
   const th=st.throttle||0;if((thrP>.7&&th<.25||st.shifting&&!api._sh)&&(st.rpm||0)>def.spec.redline*.72)fire=1.1+Math.random()*.7;api._sh=st.shifting;thrP=lerp(thrP,th,Math.min(1,dt*12));fire*=Math.exp(-dt*17);if(fire<.02)fire=0;else if(Math.random()<.25&&th<.2)fire*=1.35;
   place(st);const om=v/g.R;uW.uBlur.value=om>62?1:0;
   if(steer&&(cockpit||nearG.visible)){steer.rotation.z=(st.steer||0)*5.2;}lamps();
   if(gauge&&cockpit&&(gauge.k-=dt)<=0){gauge.k=.05;drawGauge(gauge,st,def.spec);}},
  setColor(c){C=pick(c);tex.redraw(opt());const m=paintMat(tex,C,mP.isMeshPhysicalMaterial?'high':'low');mP.metalness=m.metalness;mP.roughness=m.roughness;mP.userData.u.uFlake.value=m.userData.u.uFlake.value;m.dispose();},
  setNumber(n){number=n;tex.redraw(opt());},
  setCockpitVisible(b){cockpit=b;if(driver)driver.visible=!b;if(gauge)gauge.m.visible=b;if(oG)oG.visible=!b;glow.visible=!b||!!night;},
  dispose(){group.removeFromParent();for(const m of[mP,mG,mB,mW,mL])m.dispose();tex.dispose();wh.dispose();if(cal)cal.dispose();if(whF)whF.dispose();if(gauge){gauge.t.dispose();gauge.m.geometry.dispose();gauge.m.material.dispose();}for(const l of spots)l.dispose();},
  info(){let tri=0,calls=0;group.traverseVisible(o=>{if(o.isMesh){calls++;tri+=(o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);}});return{tri:Math.round(tri),calls};}};
 function d0(k){return S.d.ws[0]+k;}
 place(null);lamps();return api;}
function drawGauge(G,s,sp){const g=G.cv.getContext('2d'),W=512,H=192;g.fillStyle='#05070a';g.fillRect(0,0,W,H);const f=clamp((s.rpm||0)/sp.maxRpm,0,1),n=30;for(let i=0;i<n;i++){const on=i/n<f,r=i/n;g.fillStyle=on?(r>sp.redline/sp.maxRpm-.04?'#ff2a1a':r>.72?'#ffb020':'#38d6ff'):'#141a21';g.fillRect(16+i*16.1,16,12,34+r*14);}
 g.fillStyle='#fff';g.textAlign='center';g.textBaseline='alphabetic';g.font='900 112px Arial';g.fillText(s.gear<0?'R':s.gear===0?'N':String(s.gear||1),300,170);g.font='800 64px Arial';g.textAlign='right';g.fillText(String(Math.round(Math.abs(s.speed||0)*3.6)),176,164);g.font='600 22px Arial';g.fillStyle='#8fa0b0';g.textAlign='left';g.fillText('km/h',184,164);g.fillText(String(Math.round((s.rpm||0)/10)*10)+' rpm',366,130);g.fillText('LAP '+(s.lap||1),366,164);G.t.needsUpdate=true;}
