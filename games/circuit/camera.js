// カメラ：追従・遠い追従・ボンネット・車内・バンパー・リプレイ（道ばたの固定カメラ）・車選びの回り込み
import * as THREE from './three.js';
export const CAMS=['chase','far','hood','cockpit','bumper'];
export function createCameraRig(camera,track){
 const pos=new THREE.Vector3(),look=new THREE.Vector3(),v=new THREE.Vector3(),q=new THREE.Quaternion(),e=new THREE.Euler();let yaw=0,has=false,lag=0,sway=0,shake=0,tvi=-1,tvT=0,tvSide=1;const p={};
 const k=(r,dt)=>1-Math.exp(-r*dt);
 return {snap(){has=false;tvi=-1;},kick(a){shake=Math.min(1,shake+a);},
 update(dt,s,mode,o={}){const portrait=camera.aspect<.8;let fov=portrait?74:54;const sp=Math.abs(s.speed);shake*=Math.exp(-5*dt);
  const vy=sp>4?Math.atan2(s.vx,s.vz):s.yaw;let d=vy-s.yaw;d=Math.atan2(Math.sin(d),Math.cos(d));if(s.speed<-1||Math.abs(d)>1.6)d=0;
  const t=performance.now()/1000,rough=(sp/80)**2*.012+shake*.09+(s.wheels.some(w=>w.surface!=='road')?Math.min(1,sp/20)*.02:0),nx=Math.sin(t*37)*Math.sin(t*23.3)*rough,ny=Math.sin(t*41.7+1)*Math.sin(t*29.1)*rough;
  if(mode==='tv'){ // 道ばたのカメラ。車が通りすぎたら次へ
   const C=170,i=Math.floor((s.s+60)/C);tvT+=dt;if(i!==tvi){tvi=i;tvT=0;has=false;const a=track.at((i+.5)*C,0,p),bar=(tvSide=track.inTunnel(p.i)?(track.curv[p.i]>0?-1:1):((i*7)%3===0)?-1:1)>0?track.barR[p.i]:track.barL[p.i];const tun=track.inTunnel(p.i)||track.inBridge(p.i);track.at((i+.5)*C,tvSide*(tun?bar-1:bar-1.2),p);pos.set(p.x,p.y+(tun?1.2:[.7,2.2,5.5][i%3]),p.z);}
   camera.position.copy(pos);v.set(s.x,s.y+.7,s.z);if(!has){look.copy(v);has=true;}look.lerp(v,k(14,dt));camera.up.set(0,1,0);camera.lookAt(look);const D=pos.distanceTo(v);camera.fov=THREE.MathUtils.clamp(2*Math.atan(5.2/D)*57.3*(portrait?1.6:1),9,62);camera.updateProjectionMatrix();return true;}
  if(mode==='orbit'){const a=o.angle??t*.15,r=(o.radius??6)*(portrait?1.5:1);camera.position.set(s.x+Math.sin(a)*r,s.y+(o.height??1.3),s.z+Math.cos(a)*r);camera.up.set(0,1,0);camera.lookAt(s.x,s.y+(o.lookY??.55),s.z);if(o.shift&&!portrait)camera.translateX(o.shift);camera.fov=o.fov??38;camera.updateProjectionMatrix();return;}
  if(mode==='chase'||mode==='far'){const dist=mode==='far'?7.6:5.7,h=mode==='far'?2.45:1.75;const want=s.yaw+d*.55+(o.back?Math.PI:0);
   if(!has){yaw=want;lag=0;has=true;look.set(s.x,s.y,s.z);}let dy=want-yaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));yaw=o.back?want:yaw+dy*k(10,dt);
   lag+=(THREE.MathUtils.clamp(-s.az*.5||0,-.8,.8)-lag)*k(4,dt);const R=dist-lag*-.35+sp*.006;look.y+=(s.y-look.y)*k(16,dt);const grade=-Math.tan(s.pitch||0)*0+ (s.trackPos?.grade||0)*(Math.cos(s.yaw)*(s.trackPos?.tz||0)+Math.sin(s.yaw)*(s.trackPos?.tx||0));
   const X=s.x-Math.sin(yaw)*R,Z=s.z-Math.cos(yaw)*R;camera.position.set(X+nx,look.y+h-grade*R*.85+ny,Z);track.project(X,Z,s.trackPos?.i??-1,p);camera.position.y=Math.max(camera.position.y,p.y+.55);
   const lx=p.lateral,lim=lx<0?p.barL:p.barR;if(Math.abs(lx)>lim-.35){const c=Math.sign(lx)*(lim-.35)-lx;camera.position.x+=p.rx*c;camera.position.z+=p.rz*c;}
   v.set(s.x+Math.sin(yaw)*4,look.y+1.05+grade*4,s.z+Math.cos(yaw)*4);sway+=((s.ax||0)*.012-sway)*k(4,dt);camera.up.set(-Math.cos(yaw)*sway,1,Math.sin(yaw)*sway).normalize();camera.lookAt(v);fov+=Math.min(15,sp*.18);
  }else{const a=o.anchors?.[mode==='bumper'?'hood':mode]||{x:0,y:1,z:0};const g=o.group;if(mode==='bumper')v.set(0,.55,(o.length||4.5)/2+.05);else{v.copy(a);if(mode==='cockpit'){v.z+=.15;v.y-=.015;}}g.updateMatrixWorld(true);g.localToWorld(v);camera.position.copy(v);camera.position.y+=ny*.6;
   g.getWorldQuaternion(q);e.set(0,o.back?0:Math.PI,0);camera.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(e));camera.rotateX(mode==='cockpit'?-.035:-.03);if(!o.back)camera.rotateY(-THREE.MathUtils.clamp(d,-.3,.3)*-.35);fov=(portrait?82:mode==='cockpit'?64:60)+Math.min(9,sp*.1);}
  camera.fov=has?camera.fov+(fov-camera.fov)*k(6,dt):fov;camera.updateProjectionMatrix();}};}
