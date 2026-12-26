// 本体：場面の切り替え・毎フレームの流れ・リプレイ・ゴースト・画質の自動調整
import * as THREE from './three.js';
import {track as AOMI} from './track.js';
import {racePath} from './ai.js';
import {createRace,sampleGhost} from './race.js';
import {createWorld} from './world.js';
import {CARS,COLORS,createCar,createEffects} from './cars.js';
import {createPost} from './post.js';
import {createCameraRig} from './camera.js';
import {createUI} from './ui.js';
import {createAudio} from './audio.js';
import {createInput} from './input.js';
import {createBattleUI} from './ui-battle.js';
import {createBattle,battleCars} from './battle.js';
import {RIVALS} from './rivals.js';
import * as garage from './garage.js';

const Q=new URLSearchParams(location.search),clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t;
const withLine=t=>{const p=racePath(t);t.line=p.lat;t.lineCurv=p.curv;return t;};
let T=withLine(AOMI);                       // いま走るコース。setCourse で差し替える
// 街のコース：道・街の絵・地名を、選ばれたときに読む
const loaded={},city=(id,trk,data)=>()=>loaded[id]||(loaded[id]=(async()=>{const[m,d,c]=await Promise.all([trk(),data(),import('./city.js')]);const t=withLine(m.track);t.places=m.PLACES;t.makeCity=W=>c.createCity(W,{...d,PLACES:m.PLACES,GROUND:m.GROUND,style:id});return t;})().catch(e=>{delete loaded[id];throw e;}));
const COURSES={aomisaki:async()=>T_AOMI,osaka:city('osaka',()=>import('./track-osaka.js'),()=>import('./osaka-data.js')),tokyo:city('tokyo',()=>import('./track-tokyo.js'),()=>import('./tokyo-data.js'))},T_AOMI=T;
// コースを替える（同じなら何もしない）。替えたら場面を作り直す。戻り値：作り直したか
async function setCourse(id){const t=await(COURSES[id]||COURSES.aomisaki)();if(t===T)return false;T=t;ui.setTrack?.(T);return true;}
const mk=(tag,css)=>{const e=document.createElement(tag);e.style.cssText=css;document.body.appendChild(e);return e;};
const boot=document.getElementById('boot');
const canvas=mk('canvas','position:fixed;inset:0;width:100%;height:100%;display:block;touch-action:none');
const root=mk('div','position:fixed;inset:0;overflow:hidden');
const store={get(k){try{return JSON.parse(localStorage.getItem('circuit.'+k));}catch{return null;}},set(k,v){try{localStorage.setItem('circuit.'+k,JSON.stringify(v));}catch{/* 使えなくても遊べる */}}};
const exitHref=/\/games\/[^/]+\//.test(location.pathname)?'../../':undefined;
const ui=createUI({root,cars:CARS,colors:COLORS,track:T,onAction,exitHref});boot?.remove();
const bui=createBattleUI({ui,root,cars:CARS,colors:COLORS,rivals:RIVALS,garage,onAction,places:()=>T.places||[]});   // 環状バトルの画面と気力の表示
const input=createInput({el:root,getSettings:()=>ui.settings}),// Safari 系（WebKit。iPhone のブラウザーは全部）は、音の始まりと AudioWorklet の読み込みが重なると画面ごと固まることがある（クラウドの WebKit で再現）。予備のエンジン音を使う。?worklet=1 で試せる
 audio=createAudio({noWorklet:/Apple/.test(navigator.vendor||'')&&!Q.has('worklet')});audio.applySettings(ui.settings);

// ---- 画質
let renderer,quality='high',post,scene,camera,world,fx,rig,resScale=1;
function gpuName(){try{const g=renderer.getContext(),e=g.getExtension('WEBGL_debug_renderer_info');return String(g.getParameter(e?e.UNMASKED_RENDERER_WEBGL:g.RENDERER));}catch{return'';}}
function pickQuality(){const s=Q.get('q')||ui.settings.quality;if(s&&s!=='auto')return s;
 if(input.touchCapable)return Math.min(screen.width,screen.height)<=375&&devicePixelRatio<3?'low':'mid';
 const g=gpuName();if(/SwiftShader|llvmpipe|Basic Render/i.test(g))return'low';if(!/Arc/i.test(g)&&/Intel|UHD|Iris|Radeon(\(TM\))?( \w+)? Graphics|Vega/i.test(g))return'mid';if(/RTX|GTX 1[06-9]|RX [5-9]\d{3}|Arc.*[AB]\d{3}|Apple M|Radeon Pro/i.test(g))return'ultra';return'high';}
function fail(t){try{running=false;}catch{/* はじめの準備の前 */}try{audio?.dispose();}catch{/* 音がまだ無い */}document.getElementById('failBox')?.remove();const d=mk('div','position:fixed;inset:0;display:grid;place-content:center;background:#0a1016;color:#f1f4f2;font:16px/1.8 system-ui,sans-serif;text-align:center;padding:24px');d.id='failBox';d.textContent=t;const bs='display:inline-block;margin:16px 6px 0;padding:10px 24px;min-height:44px;box-sizing:border-box;border:0;border-radius:8px;background:#f7e14b;color:#0b1118;font:inherit;text-decoration:none',rb=document.createElement('button');rb.id='failReload';rb.textContent='開き直す';rb.style.cssText=bs;rb.onclick=()=>location.reload();const row=document.createElement('div');row.appendChild(rb);d.appendChild(row);if(exitHref){const a=document.createElement('a');a.href=exitHref;a.id='failBack';a.textContent='メニューへ戻る';a.style.cssText=bs;row.appendChild(a);}document.getElementById('boot')?.remove();}
// 3D が使えない端末：文とメニューへ戻るボタンだけを出して、静かに止まる（await で先へ進ませない）
const no3d=()=>{fail('この端末では 3D の画面を出せませんでした。ブラウザーを新しくするか、別の端末で開いてください。');return new Promise(()=>{});};
{const c=document.createElement('canvas').getContext('webgl2');if(!c)await no3d();c.getExtension('WEBGL_lose_context')?.loseContext();}
try{const pre=Q.get('q')||ui.settings.quality;renderer=new THREE.WebGLRenderer({canvas,antialias:pre==='low'||(pre==='auto'&&input.touchCapable&&devicePixelRatio<3&&Math.min(screen.width,screen.height)<=375),powerPreference:'high-performance',stencil:false});}
catch(e){console.warn(e);await no3d();}
renderer.shadowMap.enabled=true;renderer.info.autoReset=false;
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();running=false;fail('画面の準備がこわれました。開き直すと、また遊べます。記録は残っています。');});
function resize(){const w=innerWidth,h=innerHeight,cap={low:1.5,mid:1.6,high:1.25,ultra:2}[quality];let pr=Math.min(devicePixelRatio||1,cap)*resScale;const lim={low:.75e6,mid:1.3e6,high:2.2e6,ultra:8.4e6}[quality];pr*=Math.min(1,Math.sqrt(lim/(w*h*pr*pr)));
 renderer.setPixelRatio(pr);renderer.setSize(w,h,false);post?.resize(w*pr,h*pr);if(camera){camera.aspect=w/h;camera.updateProjectionMatrix();}}
addEventListener('resize',resize);

let envNow={time:'day',wet:0};
function buildScene(){quality=pickQuality();resScale=1;if(lineMesh){lineMesh.geometry.dispose();lineMesh.material.dispose();lineMesh.dispose();}world?.dispose();fx?.dispose?.();post?.dispose();clearCars();
 scene=new THREE.Scene();camera=camera||new THREE.PerspectiveCamera(55,1,.12,9000);renderer.shadowMap.type=THREE.PCFShadowMap;
 post=createPost(renderer,quality);world=createWorld({scene,renderer,track:T,quality,env:envNow});fx=createEffects({scene,quality,track:T});rig=createCameraRig(camera,T);lineMesh=makeLine();resize();}
const envFrom=c=>({time:['day','sunset','night'].includes(c.time)?c.time:'day',wet:c.weather==='wet'||c.wet?1:0});
function setEnv(e){if(e.time===envNow.time&&e.wet===envNow.wet)return;envNow={...e};world.setEnv(envNow);fx.reset();}

// ---- 走行ラインの表示（この先 220m。間に合う所は緑の縦線、減速する所は赤い横棒＝色が見分けにくくても形で分かる）
let lineMesh;const LN=56;
function makeLine(){const g=new THREE.PlaneGeometry(.7,2.1).rotateX(-Math.PI/2),m=new THREE.MeshBasicMaterial({transparent:true,opacity:.78,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3,fog:false});const o=new THREE.InstancedMesh(g,m,LN);o.frustumCulled=false;o.setColorAt(0,new THREE.Color());o.visible=false;o.renderOrder=2;scene.add(o);return o;}
const lm=new THREE.Matrix4(),lq=new THREE.Quaternion(),le=new THREE.Euler(0,0,0,'YXZ'),lv=new THREE.Vector3(),ls=new THREE.Vector3(),lc=new THREE.Color(),lp={};
function updateLine(st){const mode=ui.settings.line,on=G.kind==='race'&&!G.replay&&mode!=='off'&&race.lineSpeed&&race.phase!=='finished';lineMesh.visible=on;if(!on)return;const v=Math.max(0,st.speed),s0=Math.ceil((st.s+5)/4)*4;
 for(let i=0;i<LN;i++){const s=s0+i*4,k=Math.floor((s%T.length)/T.ds)%T.n;T.at(s,race.line[k],lp);const ok=Math.sqrt(race.lineSpeed[k]**2+2*8.2*(s-st.s)),r=v-ok;let need=clamp((r+3)/7,0,1);const vis=mode==='full'||need>.02||race.lineSpeed[k]<v+1.5?1:0,fade=Math.min(1,(LN-i)/14)*vis;
  le.set(-Math.atan(lp.grade),lp.yaw,-lp.bank);lq.setFromEuler(le);lm.compose(lv.set(lp.x,lp.y+.035,lp.z),lq,need>.5?ls.set(fade*2.3,1,fade*.36):ls.set(fade,1,fade));lineMesh.setMatrixAt(i,lm);lc.setRGB(need>.5?1.1:need*2.2,need>.5?(1-need)*1.8:.9,.12);lineMesh.setColorAt(i,lc);}
 lineMesh.instanceMatrix.needsUpdate=true;lineMesh.instanceColor.needsUpdate=true;}

// ---- 車のモデル
let models=[],ghostModel=null;
function clearCars(){for(const m of models)m.dispose();models=[];ghostModel?.dispose();ghostModel=null;}
const addCar=(o)=>{const c=createCar({quality,...o});scene.add(c.group);models.push(c);return c;};
function makeGhost(id,color){const c=createCar({id,color,number:0,quality:'low',lod:'near',shadow:false});c.group.traverse(o=>{if(o.isMesh){if(o.userData.blob){o.visible=false;return;}o.castShadow=false;for(const m of[].concat(o.material)){m.transparent=true;m.opacity=.3;m.depthWrite=false;}}});scene.add(c.group);return c;}

// ---- 場面。kind: 'demo'（メニューの後ろで走る）/ 'show'（車選び）/ 'race'
const G={kind:'',paused:false,replay:null,cfg:null,done:0,cam:0,screen:'title',building:false};
let race=null,rs=[],prev=[],acc=0,running=true,rec=null;
const NAMES=['K. ミナセ','T. クロガネ','A. シラトリ','R. ハヤミ','J. ヴェルナー','M. オルセン','S. ナルカミ','L. カルデロン'];
const defOf=id=>CARS.find(c=>c.id===id)||CARS[0];
function beginRace(cfg){race=createRace({track:T,env:envNow,...cfg});rs=race.sims.map(()=>({wheels:[{},{},{},{}],trackPos:{}}));prev=race.sims.map(s=>snap(s.state,{}));acc=0;rig.snap();post.cut();fx.reset();}
const snap=(s,o)=>{o.x=s.x;o.y=s.y;o.z=s.z;o.yaw=s.yaw;o.pitch=s.pitch;o.roll=s.roll;return o;};
const angL=(a,b,t)=>{let d=(b-a)%(Math.PI*2);if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;return a+d*t;};
function interp(i,f){const s=race.sims[i].state,p=prev[i],o=rs[i];Object.assign(o,s);const dx=s.x-p.x,dz=s.z-p.z;if(dx*dx+dz*dz<9){o.x=lerp(p.x,s.x,f);o.y=lerp(p.y,s.y,f);o.z=lerp(p.z,s.z,f);o.yaw=angL(p.yaw,s.yaw,f);o.pitch=lerp(p.pitch,s.pitch,f);o.roll=lerp(p.roll,s.roll,f);}return o;}

function demo(){endBattle();G.kind='demo';G.replay=null;clearCars();const c=ui.choice,ids=CARS.map(x=>x.id),n=quality==='low'?2:4;const mine=Math.max(0,ids.indexOf(c.car));
 const cars=[];for(let i=0;i<n;i++){const d=CARS[(mine+i)%CARS.length];cars.push({...d,isPlayer:i===0,name:'',color:i?(i*3+1)%COLORS.length:c.color,skill:.8});addCar({id:d.id,color:cars[i].color,number:7+i*11,lod:'auto'});}
 beginRace({cars,mode:'free',laps:0,difficulty:2,startS:T.startS+(Q.has('s')?+Q.get('s'):T.length*Math.random())});race.autopilotPlayer(true);world.setLights(-1);}
const showState={x:0,y:0,z:0,yaw:0,pitch:0,roll:0,steer:.28,speed:0,rpm:900,gear:0,throttle:0,brake:0,wheels:[0,1,2,3].map(()=>({spin:0,susp:0,slip:0,surface:'road'})),s:0};
function show(id,color){endBattle();G.kind='show';clearCars();const p=T.at(T.startS+60,2.2);Object.assign(showState,{x:p.x,y:p.y,z:p.z,yaw:p.yaw,s:T.startS+60,pitch:-Math.atan(p.grade)});addCar({id,color,number:7});rig.snap();post.cut();race=null;}
// 環状バトルの片づけ（表示とパッシングのボタンを消す）
function endBattle(){if(!G.B)return;G.B=null;bui.hud.show(false);input.setPassingVisible(false);}
const frame=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));

// 保存のゴーストを確かめる（こわれていたら無いものとして扱い、次の自己最高で書き直す）
const goodGhost=g=>g&&typeof g==='object'&&Array.isArray(g.data)&&g.data.length>=60&&g.data.length%6===0&&g.data.every(Number.isFinite)&&g.dt>0&&g.lapTime>10&&g.lapTime<3600?g:null;
async function start(cfg){try{await start_(cfg);}catch(e){console.error(e);G.building=false;fail('レースの準備でつまずきました。');}}
async function start_(cfg){if(G.building)return;G.building=true;endBattle();G.cfg=cfg;const fight=cfg.mode==='battle';audio.resume();input.setTouchVisible(false);ui.hud.show(false);ui.show('loading',{progress:.05,text:'コースを準備しています'});await frame();await frame();
 G.kind='load';G.replay=null;G.done=0;G.wait=0;G.newBest=false;resData=null;repPause=null;race=null;clearCars();{const ch=await setCourse(cfg.course);if(ch)envNow=envFrom(cfg);if(ch||pickQuality()!==quality)buildScene();}setEnv(envFrom(cfg));await frame();
 const me=defOf(fight?bui.career.car:cfg.car),opp=cfg.mode==='race'?clamp(cfg.opponents|0,0,7):0,total=opp+1,slot=Math.floor(opp*.75),cars=[];let k=0;const used=[cfg.color];const seed=(Math.random()*1e6)|0;
 if(fight){cars.push(...battleCars(bui.career,cfg.rivals,{assist:ui.assist()}));for(let i=0;i<cars.length;i++){ui.show('loading',{progress:.1+.6*(i+1)/cars.length,text:'相手をさがしています'});await frame();addCar({id:cars[i].id,color:cars[i].color,number:i?[13,66][i-1]:7,lod:i?'auto':'player'});}}
 else for(let i=0;i<total;i++){const isP=i===slot;let d=me,color=cfg.color,num=7;if(!isP){const pool=CARS.filter(c=>c.id!=='tg'||me.id==='tg');d=pool[(k+seed)%pool.length];do{color=(k*3+seed+used.length)%COLORS.length;if(used.includes(color)&&used.length<COLORS.length)color=COLORS.findIndex((_,j)=>!used.includes(j));}while(false);used.push(color);num=[12,23,31,46,58,64,88][k];}
  cars.push({...d,isPlayer:isP,name:isP?'あなた':NAMES[(k+seed)%NAMES.length],color,assist:isP?ui.assist():undefined});if(!isP)k++;ui.show('loading',{progress:.1+.6*(i+1)/total,text:'車をならべています'});await frame();addCar({id:d.id,color,number:num,lod:isP?'player':'auto'});}
 const gk='ghost.'+(T.id==='aomisaki'?'':T.id+'.')+me.id+'.'+(envNow.wet?'wet':'dry'),gh=cfg.mode==='time'?goodGhost(store.get(gk)):null;G.gk=gk;G.ghostBest=gh?.lapTime>0?gh.lapTime:Infinity;
 beginRace({cars,mode:fight?'free':cfg.mode,laps:cfg.mode==='race'?cfg.laps:0,difficulty:fight?2:cfg.difficulty,ghost:gh,seed});
 if(fight){bui.fresh();G.B=createBattle({track:T,race,rivals:cfg.rivals,seed});race.sims.forEach((m,i)=>snap(m.state,prev[i]));}
 if(cfg.mode==='time'){ghostModel=makeGhost(me.id,cfg.color);ghostModel.group.visible=false;}
 audio.setEngine(cars.find(c=>c.isPlayer).spec,me.id);audio.setOthers(cars.filter(c=>!c.isPlayer).map(c=>c.spec));
 ui.show('loading',{progress:.8,text:'光をととのえています'});await frame();G.kind='race';G.paused=false;G.top=0;rec=newRec(cars.length);world.setLights(cfg.mode==='race'?0:-1);
 for(let i=0;i<race.sims.length;i++)models[i].setState(interp(i,1),1/60,envNow);rig.snap();rig.update(1/60,rs[pIdx()],'chase',camOpt());world.update(1/60,camera,0);try{if(renderer.compileAsync&&!post.direct){renderer.setRenderTarget(post.target);const c=renderer.compileAsync(scene,camera);renderer.setRenderTarget(null);await c;}}catch{/* 描くときに作られる */}
 post.params.fade=1;ui.show('loading',{progress:1});await frame();G.building=false;ui.hide();ui.hud.show(true);bui.hud.show(fight);input.setTouchVisible(input.touchCapable);input.flush();audio.music('race');last=0;
 if(input.touchCapable&&!store.get('touchTip')){store.set('touchTip',1);ui.toast(ui.settings.touchAccel==='auto'?'左下でハンドル。アクセルは自動です':'右下のアクセルを押し続けて、左下で曲がります',6000);}
 if(fight)ui.message('相手をさがせ','前を走る車に近づいて、パッシング','info',3200);
 else if(cfg.mode!=='race')ui.message(cfg.mode==='time'?'タイムアタック':'フリー走行',cfg.mode==='time'?'計測線からスタート':'','info',2200);}
const pIdx=()=>race?race.entries.indexOf(race.player):0;
const camOpt=()=>{const m=models[pIdx()];return{anchors:m?.anchors,group:m?.group,length:m?.def.dims.length};};

// ---- リプレイの記録（30Hz）
const RF=24,newRec=n=>({n,t:0,frames:0,buf:new Float32Array(n*RF*1800),dt:1/30});
function recPush(){const r=rec;if(!r||G.B||G.done>4.2||r.frames>30*60*20)return;const need=(r.frames+1)*r.n*RF;if(need>r.buf.length){const b=new Float32Array(r.buf.length*2);b.set(r.buf);r.buf=b;}
 for(let i=0;i<r.n;i++){const s=race.sims[i].state,o=(r.frames*r.n+i)*RF,b=r.buf,w=s.wheels;b[o]=s.x;b[o+1]=s.y;b[o+2]=s.z;b[o+3]=s.yaw;b[o+4]=s.pitch;b[o+5]=s.roll;b[o+6]=s.speed;b[o+7]=s.steer;b[o+8]=s.rpm;b[o+9]=s.gear;b[o+10]=s.throttle;b[o+11]=s.brake;b[o+12]=s.s;b[o+13]=s.bodyPitch||0;b[o+14]=s.bodyRoll||0;b[o+15]=s.heave||0;for(let j=0;j<4;j++){b[o+16+j]=w[j].slip;b[o+20+j]=(w[j].surface==='road'?0:w[j].surface==='kerb'?1:2);}}r.frames++;}
const SF=['road','kerb','grass'];
function recRead(t,dt){const r=rec,q=clamp(t/r.dt,0,r.frames-1.001),a=Math.floor(q),f=q-a,b=r.buf;for(let i=0;i<r.n;i++){const o=(a*r.n+i)*RF,p=o+r.n*RF,s=rs[i],l=k=>lerp(b[o+k],b[p+k],f);s.x=l(0);s.y=l(1);s.z=l(2);s.yaw=angL(b[o+3],b[p+3],f);s.pitch=l(4);s.roll=l(5);s.speed=l(6);s.steer=l(7);s.rpm=l(8);s.gear=b[o+9];s.throttle=l(10);s.brake=l(11);s.s=b[o+12];s.bodyPitch=l(13);s.bodyRoll=l(14);s.heave=l(15);
  const idt=1/r.dt;s.vx=(b[p]-b[o])*idt;s.vz=(b[p+2]-b[o+2])*idt;s.ax=s.az=0;s.hit=s.scrape=0;s.shifting=false;s.limiter=false;T.project(s.x,s.z,s.trackPos?.i??-1,s.trackPos);const R=defOf(race.entries[i].id).dims.wheelR,D=race.entries[i].dims,S=Math.sin(s.yaw),C=Math.cos(s.yaw);
  s.wheels.forEach((w,j)=>{if(!Object.isExtensible(w)||w._r!==1){w=s.wheels[j]={_r:1,spin:0};}w.spin+=s.speed/R*dt;w.susp=0;w.slip=b[o+16+j];w.surface=SF[b[o+20+j]];const fz=(j<2?.5:-.5)*D.wheelbase,fx=(j%2?-1:1)*(j<2?D.trackF:D.trackR)/2;w.x=s.x+S*fz+C*fx;w.z=s.z+C*fz-S*fx;w.y=T.project(w.x,w.z,s.trackPos.i,lp).y;w.load=4000;});}}
const RC=['tv','chase','far','hood','cockpit'],RN={tv:'沿道',chase:'追従',far:'遠め',hood:'ボンネット',cockpit:'車内'};
let repPause=null;   // 一時停止から見たときの、一時停止の画面の中身（終わったらそこへ戻る）
function startReplay(){if(!rec||rec.frames<30){ui.toast('まだ短くて、リプレイできません');return;}repPause=G.done?null:pauseData();G.paused=false;rs=race.sims.map(()=>({wheels:[{_r:1,spin:0},{_r:1,spin:0},{_r:1,spin:0},{_r:1,spin:0}],trackPos:{}}));G.replay={time:0,duration:(rec.frames-1)*rec.dt,speed:1,paused:false,cam:0,tgt:pIdx()};world.setLights(-1);rig.snap();post.cut();fx.reset();input.setTouchVisible(false);ui.hud.show(false);audio.music(null);repUI();}
const repUI=()=>{const r=G.replay;ui.show('replay',{time:r.time,duration:r.duration,speed:r.speed,paused:r.paused,camera:RN[RC[r.cam]],target:race.entries[r.tgt].name});};
function endReplay(){G.replay=null;rs=race.sims.map(()=>({wheels:[{},{},{},{}],trackPos:{}}));rig.snap();post.cut();fx.reset();if(repPause){G.paused=true;ui.show('pause',repPause);repPause=null;}else result();}

// ---- 画面からの合図
function onAction(type,d){switch(type){
 case'sfx':audio.sfx(d.name);break;
 case'screen':{G.screen=d.screen;const over=G.kind==='race'&&G.B&&G.done;   // 決着のあとは、後ろで走り続けている
  if(G.building||(G.kind==='race'&&!over)||G.kind==='load'||d.screen==='battleResult')break;audio.music('menu');
  if(d.screen==='car'){const c=ui.choice;show(c.car||CARS[0].id,c.color);}else if(d.screen==='garage'){const c=bui.career;show(c.car,c.owned[c.car]?.color??0);}
  else if(G.kind!=='demo'&&['title','home','setup','records','settings','battle','rival','battleNote'].includes(d.screen))demo();
  if(['title','home','setup'].includes(d.screen)&&G.kind==='demo')setEnv(envFrom(ui.choice));break;}
 case'preview':if(G.kind==='show'){const m=models[0];if(m&&m.def.id===d.car)m.setColor(d.color);else show(d.car,d.color);}break;
 case'env':if(G.kind==='demo')setEnv(envFrom(d));break;
 case'start':start(d);break;
 case'restart':case'battleAgain':start(G.cfg);break;
 case'battleStart':start({...d,mode:'battle',course:d.course||'osaka'});break;
 case'career':store.set('career',d.career);break;
 case'resume':ui.hide();ui.hud.show(true);input.setTouchVisible(input.touchCapable);last=0;if(Math.abs(race.player.sim.state.speed)>3)G.wait=3;else G.paused=false;break;   // 走っている途中なら、指を置けるように 3 つ数えてから
 case'quit':G.replay=null;G.paused=false;input.setTouchVisible(false);ui.hud.show(false);{const b=!!G.B;race=null;if(pickQuality()!==quality)buildScene();demo();ui.show(b?'battle':'home');}audio.music('menu');break;
 case'replay':startReplay();break;
 case'replayCtl':{const r=G.replay;if(!r)break;if(d.cmd==='toggle')r.paused=!r.paused;if(d.cmd==='speed')r.speed=d.value;if(d.cmd==='seek'){r.time=clamp(d.value,0,r.duration);rig.snap();post.cut();fx.reset();}if(d.cmd==='camera'){r.cam=(r.cam+1)%RC.length;rig.snap();post.cut();}if(d.cmd==='target'){r.tgt=(r.tgt+d.value+rec.n)%rec.n;rig.snap();post.cut();}if(d.cmd==='exit')endReplay();break;}
 case'setting':audio.applySettings(ui.settings);if(d.key==='quality'&&G.kind!=='race'&&!G.building&&pickQuality()!==quality){const k=G.kind;buildScene();k==='show'?show(ui.choice.car||CARS[0].id,ui.choice.color):demo();}if(race?.player&&G.kind==='race')Object.assign(race.player.sim.assist,ui.assist());break;}}
function pause(){if(G.wait>0){G.wait=0;G.paused=false;}if(G.kind!=='race'||G.paused||G.building||G.done||G.replay)return;G.paused=true;input.setTouchVisible(false);ui.hud.show(false);ui.show('pause',pauseData());}
const pauseData=()=>{const p=race.player;return{mode:G.B?'battle':race.mode,pos:p.position,lap:p.lap,laps:race.laps};};
let resData=null;
// 気力の表示と、相手の車の上の印（画面の場所 sx・sy。後ろや画面の外は null）
const mv=new THREE.Vector3();
function battleHud(st){const B=G.B;B.foes.forEach((f,i)=>{const s=rs[i+1];f.sx=f.sy=null;f.dist=Math.hypot(s.x-st.x,s.z-st.z);mv.set(s.x,s.y+1.75,s.z).project(camera);if(mv.z<1&&Math.abs(mv.x)<.97&&Math.abs(mv.y)<.95){f.sx=(mv.x+1)/2*innerWidth;f.sy=(1-mv.y)/2*innerHeight;}});
 bui.hud.update({me:B.me,foes:B.foes,lead:B.lead,phase:B.phase,canPass:B.canPass,count:B.count,x:st.x,z:st.z,device:input.device});input.setPassingVisible(B.phase==='cruise',B.canPass>=0);}
// 勝負がついた：操作を止めて、車は後ろで流し続ける。賞金の計算と結果の画面は bui.finish
function battleOver(){const B=G.B;G.done=9;ui.hud.show(false);bui.hud.show(false);input.setTouchVisible(false);input.setPassingVisible(false);race.autopilotPlayer(true);rig.snap();audio.music('result');bui.finish(outcome());}
// 精算は決着の瞬間に 1 回（そのあと閉じても賞金が残る）。結果の画面は少しあとで
const outcome=()=>{const B=G.B;return{win:B.winner==='me',rivals:G.cfg.rivals,lead:B.lead,time:B.time,dist:B.dist,best:B.best,foeLeft:B.foes.reduce((t,f)=>t+Math.max(0,f.spirit),0)};};
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();last=0;});
function result(){ui.hud.show(false);input.setTouchVisible(false);if(resData)ui.show('result',resData);audio.music('result');}
function finish(){const p=race.player,rows=race.results().map((r,i)=>{const e=r.entry||r;return{pos:r.position||i+1,name:e.name,car:defOf(e.id).name,color:COLORS[e.color]?.hex,time:r.time??e.finishTime,gap:r.gap,best:e.bestLap||undefined,isPlayer:e.isPlayer};});const t0=rows[0]?.time;rows.forEach((r,i)=>{if(r.gap===undefined&&i&&r.time)r.gap=r.time-t0;});
 ui.records.addRace({pos:p.position,total:race.entries.length,distance:race.laps*T.length});resData={mode:race.mode,pos:p.position,total:race.entries.length,bestLap:p.bestLap,newBest:!!G.newBest,totalTime:p.finishTime,topSpeed:G.top,rows,laps:p.lapTimes};}
const fmt=t=>{const m=Math.floor(t/60);return m+':'+(t-m*60).toFixed(3).padStart(6,'0');};
function handle(ev){const p=race.player,me=ev.entry===p;switch(ev.type){
 case'light':world.setLights(ev.n);if(ev.n>0)audio.sfx('lightOn');G.lights=ev.n;break;
 case'go':world.setLights(-1);audio.sfx('lightGo');ui.message('スタート','','go',1100);G.lights=-1;input.rumble(.6,.4,180);break;
 case'lap':if(me&&ev.time>0&&!G.B){   // 環状バトルの周は記録に入れない（チューンした車・決着後の自動運転）
  const b=ev.valid?ui.records.addLap({time:ev.time,car:p.id,color:p.color,weather:envNow.wet?'wet':'dry',timeOfDay:envNow.time,course:T.id}):{};if(b.isBest)G.newBest=true;if(!p.finished)ui.message(b.isBest?'自己最高':(race.mode==='race'?`周回 ${Math.min(p.lap,race.laps)}`:'ラップ'),fmt(ev.time)+(ev.valid?'':'（無効）'),b.isBest?'good':ev.valid?'info':'bad',2600);audio.sfx(b.isBest?'best':'lap');
   if(race.mode==='time'&&ev.valid&&race.ghost&&race.ghost.lapTime<G.ghostBest-1e-6){G.ghostBest=race.ghost.lapTime;store.set(G.gk,race.ghost);if(race.refGhost!==race.ghost)race.setGhost(race.ghost);}}break;
 case'sector':if(me&&ev.sector<3&&!G.B)audio.sfx('sector');break;
 case'overtake':if(race.time-race.goTime>4){if(ev.by===p)audio.sfx('overtake');else if(ev.of===p)audio.sfx('overtaken');}break;
 case'finallap':ui.message('最終ラップ','','info',2000);break;
 case'warning':if(me){ui.message('コース外','近道は 3 回で 3 秒の罰','bad',2200);audio.sfx('warn');}break;
 case'penalty':if(me){ui.message(`+${ev.seconds} 秒`,ev.reason==='jump'?'フライング':'近道','bad',2600);audio.sfx('warn');}break;
 case'finish':if(me){G.done=.001;ui.message(ev.position===1?'優勝':`${ev.position} 位でゴール`,fmt(ev.time||p.finishTime),ev.position<=3?'good':'info',3600);audio.sfx('finish');input.setTouchVisible(false);rig.snap();}break;}}

// ---- 毎フレーム
const now_=()=>performance.now();let hold=0,hold2=0,cutN=0,cutAvg=0,upAt=0;   // 解像度の自動調整：触らない残り・上げない残り・続けて下げた数・下げる前の平均
let last=0,tt=0,slow=0,avg=16,expo=1,fr=0;const hud={},tvState={};
function gridList(){const o=race.standings();return o.map(e=>e.entry||e);}
function updateHud(st,inp){const p=race.player,h=hud,order=gridList();const sp=p.spec;h.mode=race.mode;h.speed=Math.abs(st.speed);h.gear=st.gear;h.rpm=st.rpm;h.redline=sp.redline;h.maxRpm=sp.maxRpm;h.throttle=st.throttle;h.brake=st.brake;h.limiter=st.limiter;h.boost=undefined;h.pos=p.position;h.total=race.entries.length;h.lap=Math.max(1,race.laps?Math.min(p.lap,race.laps):p.lap);h.laps=race.laps;h.time=Math.max(0,race.time-race.goTime);if(race.phase==='grid'||race.phase==='countdown')h.time=0;h.lapTime=race.lapTime;h.bestLap=p.bestLap||(race.mode==='time'?race.refGhost?.lapTime:0)||undefined;h.lastLap=p.lastLap||undefined;h.delta=race.lapDelta;
 h.sectors=[0,1,2].map(i=>p.sectors[i]?{time:p.sectors[i],diff:p.lapTimes.length&&p.bestSectors[i]?p.sectors[i]-p.bestSectors[i]:undefined}:null);h.cars=race.entries.map((e,i)=>({x:rs[i].x,z:rs[i].z,isPlayer:e.isPlayer,color:COLORS[e.color]?.hex}));
 const my=order.indexOf(p),gap=e=>e===p?0:(e.gapLeader||0)-(p.gapLeader||0);h.order=order.map((e,i)=>({pos:i+1,name:e.name,color:COLORS[e.color]?.hex,gap:gap(e),isPlayer:e.isPlayer}));const nb=i=>order[i]&&race.mode==='race'?{name:order[i].name,gap:Math.abs(gap(order[i]))*(i<my?-1:1)}:null;h.ahead=nb(my-1);h.behind=nb(my+1);
 h.lights=race.phase==='countdown'?(G.lights||0):-1;h.wrongWay=race.wrongWay;h.slip=p.sim.draft||0;h.abs=st.absOn>.05||st.absOn===true;h.tcs=st.tcsOn>.05||st.tcsOn===true;h.handbrake=st.handbrake;h.invalid=race.mode==='time'&&!p.lapValid;ui.hud.update(h);}
function tick(now){if(running)requestAnimationFrame(tick);let dt=last?(now-last)/1000:1/60;last=now;advance(dt);}
function advance(real){const dt=clamp(real,1/500,.1);if(G.kind===''||G.kind==='load'||G.building)return;tt+=dt;fr++;
 let st,mode='chase',opt=camOpt(),tgt=0;const inp=input.poll(dt,race?.player?Math.abs(race.player.sim.state.speed):0);let snd=null,oth=[];
 if(G.kind==='show'){st=showState;st.wheels.forEach(w=>w.spin+=0);models[0]?.setState(st,dt,envNow);mode='orbit';opt={angle:st.yaw+.75+tt*.12,radius:6.3,height:1.25,lookY:.5,fov:36,shift:-1.15};}
 else if(G.replay){const r=G.replay;if(!r.paused){r.time+=dt*r.speed;if(r.time>=r.duration){r.time=0;rig.snap();fx.reset();}}recRead(r.time,r.paused?0:dt*r.speed);tgt=r.tgt;st=rs[tgt];mode=RC[r.cam];opt={anchors:models[tgt].anchors,group:models[tgt].group,length:models[tgt].def.dims.length};repUI();snd=r.paused?null:st;oth=r.paused?[]:rs.filter((_,i)=>i!==tgt);}
 else{tgt=pIdx();const p=race.player;
  if(G.wait>0){const a=Math.ceil(G.wait);if(G.wait===3)ui.message('3','','info',900);G.wait-=dt;const b=Math.ceil(G.wait);if(G.wait<=0){G.wait=0;G.paused=false;}else if(b!==a)ui.message(String(b),'','info',900);if(inp.pause)pause();}
  // 押した瞬間の合図は、物理が 1 歩進むまでためる（120Hz を超える画面で落とさない）
  const K=G.tap||(G.tap={});for(const k of['passing','shiftUp','shiftDown'])K[k]=!G.paused&&G.kind==='race'&&(K[k]||!!inp[k]);
  if(!G.paused){acc+=Math.min(dt,.066);const auto=G.kind==='demo';let pi=auto?null:{...inp,...K};if(acc>=1/120)G.tap=null;let hit=0;
   while(acc>=1/120){for(let i=0;i<prev.length;i++)snap(race.sims[i].state,prev[i]);race.step(1/120,pi||{steer:0,throttle:0,brake:0,handbrake:0});if(G.B){const can=G.B.canPass>=0;G.passT=can?(G.passT||0)+1/120:0;G.B.step(1/120,{passing:!!pi?.passing||can&&!!ui.settings.passAuto&&G.passT>1});for(const e of G.B.events){bui.hud.event(e,G.B);if(e.type==='win'||e.type==='lose')bui.settle({...outcome(),win:e.type==='win'});}}acc-=1/120;hit=Math.max(hit,p.sim.state.hit||0);if(!auto){for(const e of race.events)handle(e);rec.t+=1/120;if(rec.t>=1/30-1e-6){rec.t=0;recPush();}if(pi&&(pi.shiftUp||pi.shiftDown||pi.passing))pi={...pi,shiftUp:false,shiftDown:false,passing:false};}}
   if(G.B?.phase==='end'&&!G.done)battleOver();
   if(!auto){if(hit>.04){rig.kick(hit);input.rumble(Math.min(1,hit*1.5),hit,160);}else if(p.sim.state.shake>.25&&fr%6===0)input.rumble(.05,.25*p.sim.state.shake,90);G.top=Math.max(G.top||0,p.sim.state.speed);
    if(inp.pause)pause();if(inp.reset)race.resetPlayer(),rig.snap(),post.cut();if(inp.camera&&!G.done){const l=['chase','far','hood','cockpit','bumper'],i=l.indexOf(ui.settings.camera);ui.set('camera',l[(i+1)%l.length]);rig.snap();post.cut();}
    if(G.done){const b=G.done;G.done+=dt;if(b<4.2&&G.done>=4.2){finish();result();}}}}
  const f=G.paused?1:acc*120;for(let i=0;i<rs.length;i++)interp(i,f);st=rs[tgt];
  if(G.kind==='demo'){mode='tv';}else{mode=G.done?'tv':ui.settings.camera;opt.back=inp.lookBack;if(race.phase==='grid'){mode='orbit';opt={angle:st.yaw+2.6-Math.min(1.5,race.time||0)*.35,radius:7.5,height:1.6,lookY:.7,fov:42};}}
  if(G.kind==='race'){snd=st;oth=rs.filter((_,i)=>i!==tgt);if(!G.paused&&!G.done)updateHud(st,inp);}
  if(ghostModel){const g=race.refGhost,on=g&&race.lapTime>0&&!G.done&&!G.replay&&race.player.lap>0&&race.sampleGhost(g,race.lapTime,G.gs=G.gs||{});ghostModel.group.visible=!!on&&!on.done&&Math.hypot(on.x-st.x,on.z-st.z)>3;if(on)ghostModel.setState({...on,wheels:showState.wheels,brake:0,throttle:0,rpm:3000},dt);}}
 if(G.replay&&ghostModel)ghostModel.group.visible=false;
 if(G.kind!=='show')for(let i=0;i<models.length;i++)models[i].setState(rs[i],G.paused?0:dt,envNow);
 const inside=mode==='cockpit';models.forEach((m,i)=>{const c=inside&&i===tgt;if(m._c!==c){m._c=c;m.setCockpitVisible(c);}m.group.visible=!((mode==='bumper')&&i===tgt);});
 rig.update(G.paused?1e-4:dt,st,mode,opt);const want=mode==='cockpit'?.05:.15;if(camera.near!==want){camera.near=want;camera.updateProjectionMatrix();}camera.updateMatrixWorld();if(G.B&&G.kind==='race'&&!G.paused&&!G.done)battleHud(st);
 updateLine(st);world.update(dt,camera,tt);fx.update(G.paused||G.replay?.paused?0:dt,camera,G.kind==='show'?[]:rs,envNow);
 const tun=G.kind!=='show'&&(()=>{const k=T.nearest(camera.position.x,camera.position.z,60);return k>=0&&T.inTunnel(k);})();expo+=((tun?envNow.time==='night'?1.1:1.55:1)-expo)*(1-Math.exp(-dt*1.8));
 post.params.exposure=expo*(world.exposure||1);post.params.motionBlur=ui.settings.motionBlur&&!Q.has('nomb')&&(G.kind==='race'||G.kind==='demo')&&mode!=='tv'&&!G.paused?1:0;post.params.near=mode==='chase'?8.2:mode==='far'?10.5:mode==='cockpit'?1.6:2.4;
 renderer.info.reset();post.render(scene,camera,dt,tt);G.info={calls:renderer.info.render.calls,tris:renderer.info.render.triangles};
 audio.update(dt,G.paused?null:snd,G.paused?[]:oth,{camera:mode,inTunnel:tun,wet:envNow.wet,paused:G.paused,camPos:camera.position,camYaw:Math.atan2(camera.matrixWorld.elements[8],camera.matrixWorld.elements[10])+Math.PI});
 // 解像度の自動調整（重いと下げ、余裕があれば戻す）
 if(!Q.has('fixed')&&real<.2){avg+=(real*1000-avg)*.03;if(++slow>90){slow=0;const set=v=>{resScale=v;resize();post.cut();};if(hold>0)hold--;
   // 下げても速くならない（省電力モードの 30 コマなど）なら、ぼやけるだけなので元に戻して、しばらく触らない
   if(avg>21){if(!cutN)cutAvg=avg;if(cutN>=2&&avg>cutAvg*.93){set(1);cutN=0;hold=40;}else if(!hold&&resScale>.56){cutN++;if(upAt&&now_()-upAt<12e3)hold2=60;set(Math.max(.55,resScale*.88));}}
   else{cutN=0;if(hold2>0)hold2--;else if(avg<17.6&&resScale<1){upAt=now_();set(Math.min(1,resScale*1.06));}}}}}

// ---- はじまり
(async()=>{ui.show('loading',{progress:.2,text:'世界を作っています'});await frame();await frame();const t0=performance.now();envNow=envFrom(ui.choice);if(Q.has('time'))envNow.time=Q.get('time');if(Q.has('wet'))envNow.wet=+Q.get('wet');buildScene();ui.show('loading',{progress:.8});await frame();demo();G.boot=performance.now()-t0;
 window.__circuit={G,ui,bui,input,audio,get race(){return race;},get rs(){return rs;},get models(){return models;},get renderer(){return renderer;},get post(){return post;},get camera(){return camera;},get scene(){return scene;},get world(){return world;},get quality(){return quality;},advance,start,setCourse,buildScene,get T(){return T;},stop(){running=false;},run(){running=true;last=0;requestAnimationFrame(tick);}};
 ui.show('title');requestAnimationFrame(tick);window.__ready=true;
 // 大阪の部品は選んだときに動かすが、取り寄せだけは先に済ませる（遊んでいる間に版が替わっても、新旧が混ざらない）
 setTimeout(()=>{for(const f of['track-osaka','osaka-data','track-tokyo','tokyo-data','city','city-tokyo','city-osaka','city-tunnel','city-green','city-lib','city-ways','city-road','city-signs','city-build']){const l=document.createElement('link');l.rel='modulepreload';l.href=new URL(f+'.js',import.meta.url).href;document.head.appendChild(l);}},3000);})().catch(e=>{console.error(e.stack||e);fail('はじめの準備でつまずきました。');});
