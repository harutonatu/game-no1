// 世界の描画（担当 A）。createWorld が空・光・地面・建物・木をまとめ、毎フレーム影のカメラなどを追わせる
import * as THREE from './three.js';
import {V3,patchChunks,makeUniforms,clamp,lerp} from './world-lib.js';
import {createSky,TIMES} from './world-sky.js';
import {makeHeight,makeTextures,createGround,bakeLightMap} from './world-ground.js';
import {createProps} from './world-props.js';
import {createPlants} from './world-plants.js';
import {createRain} from './world-rain.js';
export function createWorld({scene,renderer,track:T,quality:q='high',env={time:'day',wet:0}}){
 patchChunks();const marks=[['開始',performance.now()]],mark=n=>marks.push([n,performance.now()]);
 const root=new THREE.Group();root.name='world';scene.add(root);const U=makeUniforms(),W={scene,renderer,T,q,U,root,mats:[],env:null,refl:q==='high'||q==='ultra',reflM:{value:new THREE.Matrix4()}};
 // --- 影：近い影(細かい)＋ high 以上は遠い影(動かないものだけなので、たまに描き直す)
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
 const S={low:{m:1024,r:26},mid:{m:2048,r:38},high:{m:2048,r:30,m2:2048,r2:170},ultra:{m:4096,r:42,m2:4096,r2:260}}[q];
 const mkL=(m,r,far)=>{const l=new THREE.DirectionalLight(0xffffff,1);l.castShadow=true;l.shadow.mapSize.set(m,m);const c=l.shadow.camera;c.left=c.bottom=-r;c.right=c.top=r;c.near=1;c.far=far;c.updateProjectionMatrix();const tx=2*r/m;l.shadow.bias=-(tx*1.1+.02)/far;l.shadow.normalBias=tx*1.5;l.shadow.radius=1.6;scene.add(l,l.target);return l;};
 const sun=mkL(S.m,S.r,700);sun.name='sun';let far=null;if(S.m2){far=mkL(S.m2,S.r2,1600);far.color.set(0);far.shadow.autoUpdate=false;far.shadow.radius=1.2;}
 // 街灯の点光源（車だけを照らす。印は decay=1.99）
 const spots=[];if(q!=='low')for(let i=0;i<2;i++){const p=new THREE.PointLight(0xffd6a0,0,46,1.99);p.name='lamp';scene.add(p);spots.push(p);}
// 街（T.city）は city.js（T.makeCity。大阪を選んだときだけ読む）が地面・建物・灯りをまとめて作る
 let sky,props,plants,lmRT;if(T.city){props=T.makeCity(W);mark('街');sky=createSky(W);plants={update(){}};lmRT={dispose(){}};}
 else{W.H=makeHeight(T);W.Tx=makeTextures(W);U.tNoise.value=W.Tx.noise.texture;sky=createSky(W);mark('模様');
 createGround(W);mark('地面');props=createProps(W);mark('人工物');plants=createPlants(W);mark('木と草');
 lmRT=bakeLightMap(W,props.lamps,plants.shade);}const rain=createRain(W);
 const sunDir=V3(0,1,0),out={exposure:1,sunLight:sun,sunDir,envMap:null,H:W.H,timing:null};let cur=null,farC=null;
 const fog=new THREE.FogExp2(0xffffff,.0002);scene.fog=fog;
 function setEnv(e){cur={time:e.time||'day',wet:e.wet?1:0};const P=TIMES[cur.time],wet=cur.wet,night=cur.time==='night';const r=sky.set(cur);W.env=r.env;for(const m of W.mats){m.envMap=r.env;m.envMapIntensity=P.env*(wet&&!night?1.3:1);}
  out.envMap=scene.environment=r.env;scene.environmentIntensity=1;out.baseEnvI=1;scene.background=null;
  sunDir.set(...P.dir).normalize();sun.color.setRGB(...P.sun);sun.intensity=P.sunI*(wet?(night?.3:.07):1);if(wet&&!night)sun.color.setRGB(.9,.95,1);U.uSunW.value.copy(sunDir);U.uSunC.value.set(sun.color.r,sun.color.g,sun.color.b).multiplyScalar(sun.intensity);
  fog.color.setRGB(...r.fog);fog.density=P.fogD*(wet?4.2:1);U.uWet.value=wet;U.uNight.value=night?1:cur.time==='sunset'?.45:wet?.25:0;U.uLamp.value=night?1:cur.time==='sunset'?.25:wet?.12:0;
  out.exposure=P.exp*(wet&&!night?1.1:1)*(q==='low'?.62:1);U.uTun.value=1/P.exp;props.setEnv(cur);rain.set(cur);farC=null;}
 // --- 影カメラを世界の升目に揃える（ちらつかない）
 const mL=new THREE.Matrix4(),v=V3(),c=V3(),up=V3(0,1,0);
 const place=(l,cen,r,m,dist)=>{const tx=2*r/m;mL.lookAt(sunDir,v.set(0,0,0),up);const inv=mL.clone().invert();c.copy(cen).applyMatrix4(inv);c.x=Math.round(c.x/tx)*tx;c.y=Math.round(c.y/tx)*tx;c.applyMatrix4(mL);l.target.position.copy(c);l.position.copy(c).addScaledVector(sunDir,dist);l.target.updateMatrixWorld();l.updateMatrixWorld();};
 const fwd=V3(),cen=V3();
 // --- ぬれた道の映り込み（high 以上）
 let rRT=null;const rCam=new THREE.PerspectiveCamera(),pq={},nrm=V3(),pl=new THREE.Plane(),q0=V3();rCam.matrixAutoUpdate=false;
 function reflect(cam){const sz=renderer.getDrawingBufferSize(new THREE.Vector2()),k=q==='ultra'?.5:.36,w=Math.max(64,sz.x*k|0),h=Math.max(64,sz.y*k|0);if(!rRT||rRT.width!==w||rRT.height!==h){rRT?.dispose();rRT=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter});U.tRefl.value=rRT.texture;out.reflRT=rRT;}
  const p=T.project(cam.position.x,cam.position.z,-1,pq);cam.getWorldDirection(fwd);const sg=fwd.x*p.tx+fwd.z*p.tz>0?1:-1,a=T.at(p.s+sg*13,0,{}),b=T.at(p.s+sg*3,0,{});
  nrm.set(a.x-b.x,a.y-b.y,a.z-b.z).normalize();const rx=V3(a.rx,-Math.tan(b.bank),b.rz);rx.x=b.rx;nrm.cross(rx).normalize();if(nrm.y<0)nrm.negate();pl.setFromNormalAndCoplanarPoint(nrm,v.set(b.x,b.y,b.z));
  const n=pl.normal,d=pl.constant,R=new THREE.Matrix4().set(1-2*n.x*n.x,-2*n.x*n.y,-2*n.x*n.z,-2*n.x*d,-2*n.x*n.y,1-2*n.y*n.y,-2*n.y*n.z,-2*n.y*d,-2*n.x*n.z,-2*n.y*n.z,1-2*n.z*n.z,-2*n.z*d,0,0,0,1);
  // 鏡のカメラ：位置と向きを鏡に映し、左右は絵の側で戻す
  const F=V3(0,0,-1).transformDirection(cam.matrixWorld).reflect(n),Up=V3(0,1,0).transformDirection(cam.matrixWorld).reflect(n);rCam.position.copy(cam.position).applyMatrix4(R);rCam.up.copy(Up);rCam.updateMatrix();rCam.updateMatrixWorld(true);rCam.lookAt(q0.copy(rCam.position).add(F));rCam.updateMatrix();rCam.updateMatrixWorld(true);rCam.projectionMatrix.copy(cam.projectionMatrix);rCam.projectionMatrix.elements[0]*=.9;rCam.projectionMatrix.elements[5]*=.9;const PM=rCam.projectionMatrix.clone();/* 少し広く描いて画面の端の足りない所をなくす */rCam.projectionMatrixInverse.copy(cam.projectionMatrixInverse);rCam.near=cam.near;rCam.far=cam.far;
  // 橋の上だけ：床の裏側が映らないよう、路面より下を切る（斜めの近い面は遠くの物の間引きを狂わせるので、ほかでは使わない）
  if(p.i>=T.bridge[0]-20&&p.i<=T.bridge[1]+4){const pv=pl.clone().applyMatrix4(rCam.matrixWorldInverse),P=rCam.projectionMatrix.elements,cp=new THREE.Vector4(pv.normal.x,pv.normal.y,pv.normal.z,pv.constant+.05),Q=new THREE.Vector4((Math.sign(cp.x)+P[8])/P[0],(Math.sign(cp.y)+P[9])/P[5],-1,(1+P[10])/P[14]);cp.multiplyScalar(2/cp.dot(Q));P[2]=cp.x;P[6]=cp.y;P[10]=cp.z+1;P[14]=cp.w;}
  W.reflM.value.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(PM).multiply(rCam.matrixWorldInverse);
  const hid=[];scene.traverse(o=>{if(o.visible&&o.userData.noRefl){o.visible=false;hid.push(o);}});const au=renderer.shadowMap.autoUpdate,old=renderer.getRenderTarget(),tm=renderer.toneMapping,xr=renderer.xr.enabled;renderer.shadowMap.autoUpdate=false;renderer.toneMapping=THREE.NoToneMapping;U.uReflOn.value=0;
  renderer.setRenderTarget(rRT);renderer.clear();renderer.render(scene,rCam);renderer.setRenderTarget(old);renderer.shadowMap.autoUpdate=au;renderer.toneMapping=tm;for(const o of hid)o.visible=true;U.uReflOn.value=1;}
  function update(dt,cam,t){U.uT.value=t%3600;cam.updateMatrixWorld();U.uCam.value.copy(cam.position);cam.getWorldDirection(fwd);const f2=v.set(fwd.x,0,fwd.z).normalize();fwd.copy(f2);
  cen.copy(cam.position).addScaledVector(fwd,S.r*.72);cen.y=cam.position.y-1.5;place(sun,cen,S.r,S.m,sunDir.y<.3?520:380);
  if(far){const c2=q0.copy(cam.position).addScaledVector(fwd,S.r2*.55);if(!farC||farC.distanceTo(c2)>S.r2*.13){farC=(farC||V3()).copy(c2);place(far,c2,S.r2,S.m2,900);far.shadow.needsUpdate=true;}}
  plants.update(cam,dt);props.update(dt,cam,t,cur);rain.update(cam,t);
  // 車への環境光：トンネルの中では暗く
  const p=T.project(cam.position.x,cam.position.z,-1,pq),tv=Math.abs(p.lateral)<14?clamp(W.tunV(p.i),0,1):0;scene.environmentIntensity=q==='low'&&cur.time==='night'?1+2*tv:1-(q==='low'?.6:.9)*tv; /* 低は点光源が無いので、夜のトンネルでは環境光で車を照らす */out.tunnel=tv;
  if(spots.length){const L=props.nearLamps(cam,2,tv);for(let i=0;i<2;i++){const l=L[i];if(l){spots[i].position.copy(l.p);spots[i].intensity=l.i;spots[i].color.setRGB(...l.c);}else spots[i].intensity=0;}}
  if(W.refl&&cur.wet&&tv<.95&&sun.shadow.map&&(!far||far.shadow.map))reflect(cam);else U.uReflOn.value=0;}
 out.update=update;out.setEnv=setEnv;out.setLights=n=>props.setLights(n);
 out.dispose=()=>{scene.remove(root,sun,sun.target,...spots);if(far)scene.remove(far,far.target);[sun,far].forEach(l=>l?.shadow.map?.dispose());sky.dispose();lmRT.dispose();rRT?.dispose();W.Tx.dispose();props.dispose?.();plants.dispose?.();const g=new Set();root.traverse(o=>{if(o.geometry)g.add(o.geometry);o.customDepthMaterial?.dispose();});g.forEach(x=>x.dispose());W.mats.forEach(m=>m.dispose());scene.environment=null;scene.fog=null;};
 setEnv(env);mark('空');out.timing=marks.slice(1).map((m,i)=>m[0]+':'+Math.round(m[1]-marks[i][1])+'ms').join(' ');out.W=W;return out;}
