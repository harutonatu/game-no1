// 材質：塗装（クリア＋金属粉）・ガラス・そのほか全部（頂点に色と粗さと灯りの番号を持つ）
import * as THREE from './three.js';
const AO_V='attribute vec4 aQ;varying vec4 vQ;varying vec3 vOP;\n';
const setV=(s,add='')=>{s.vertexShader=AO_V+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vQ=aQ;vOP=position;\n'+add);};
/** 塗装。aQ.x=映り込みの遮り(0..1) */
export function paintMat(map,C,q){const hi=q!=='low';
 const m=new THREE[hi?'MeshPhysicalMaterial':'MeshStandardMaterial']({map,metalness:.08+C.metal*.72,roughness:hi?.46-.08*C.metal:.24,envMapIntensity:1});
 if(hi){m.clearcoat=1;m.clearcoatRoughness=.028;m.specularIntensity=.6;}
 const u=m.userData.u={uFlake:{value:hi?C.flake:0}};
 m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);setV(s);
  s.fragmentShader='varying vec4 vQ;varying vec3 vOP;uniform float uFlake;float gGap=0.;\nvec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}\n'+s.fragmentShader
   .replace('#include <map_fragment>','vec4 tx=texture2D(map,vMapUv);gGap=1.-smoothstep(.0,.9,tx.a);diffuseColor.rgb*=tx.rgb*(1.-gGap*.97);')
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   { float px=max(length(dFdx(vOP)),length(dFdy(vOP)));float lv=max(0.,log2(max(px,1e-5)/.0010)),l0=floor(lv),lod=lv;vec3 q=vOP+vec3(.3,.1,.7);vec3 r=mix(h33(floor(q/(.0009*exp2(l0)))+.5),h33(floor(q/(.0018*exp2(l0)))+.5),lv-l0)-.5;
     normal=normalize(normal+r*uFlake*.17*exp2(-lod*.62)*(1.-gGap));}`)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.9,gGap);')
   .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n metalnessFactor*=1.-gGap;')
   .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\n material.clearcoat*=1.-gGap;\n#endif')
   .replace('#include <aomap_fragment>',`#include <aomap_fragment>
   { float o=vQ.x;reflectedLight.indirectDiffuse*=o;reflectedLight.indirectSpecular*=mix(.25,1.,o);
   #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect*=mix(.2,1.,o);
   #endif
   }`);};
 m.customProgramCacheKey=()=>'carPaint'+hi;return m;}
/** 頂点色の材質。aQ=(粗さ,金属,灯りの番号,遮り) color.a=不透明度 */
export function partMat({glass=false,map=null,wheel=false}={}){
 const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:1,map});if(glass){m.transparent=true;m.depthWrite=false;}
 const u=m.userData.u={uL:{value:new Float32Array(8)},uBlur:{value:0}};
 m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);
  setV(s,wheel?' vQ.w=1.;{float k=aQ.w;if(k>1.5&&k<2.5&&uBlur>.5||k>2.5&&uBlur<.5)transformed=vec3(0.);}\n':'');if(wheel)s.vertexShader='uniform float uBlur;\n'+s.vertexShader;
  s.fragmentShader='varying vec4 vQ;varying vec3 vOP;uniform float uL[8];\n'+s.fragmentShader
   .replace('#include <roughnessmap_fragment>','float roughnessFactor=vQ.x;').replace('#include <metalnessmap_fragment>','float metalnessFactor=vQ.y;')
   .replace('#include <emissivemap_fragment>','{int k=int(vQ.z+.5);if(k>0)totalEmissiveRadiance+=vColor.rgb*uL[k];if(k==7)diffuseColor.rgb*=.06;}')
   .replace('#include <aomap_fragment>','#include <aomap_fragment>\n reflectedLight.indirectDiffuse*=vQ.w;reflectedLight.indirectSpecular*=vQ.w;')
   .replace('#include <opaque_fragment>',glass?`{ // ガラスは斜めほど映り込みが強く、透けにくい
     float f=dot(outgoingLight,vec3(.33));diffuseColor.a=clamp(diffuseColor.a+f*.55,0.,1.);outgoingLight/=max(diffuseColor.a,.05);outgoingLight*=1.;}\n#include <opaque_fragment>`:'#include <opaque_fragment>');};
 m.customProgramCacheKey=()=>'carPart'+glass+wheel+!!map;return m;}
