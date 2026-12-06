import { BoxGeometry, BufferGeometry, CylinderGeometry, CircleGeometry, PlaneGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Scene } from '@babylonjs/core/scene';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { City } from '../geo/types';
import { terrainHeight } from '../geo/terrain';
import { stripGeometry, kerbGeometry } from './streetGeometry';
import { pavingTexture } from './paving';
import { geometryMesh, material } from './babylonWorld';
import { streetPlan } from './streetPlan';

export function createStreetFurniture(scene: Scene, city: City) {
  const plan=streetPlan(city);
  const surfaces={
    paint:material(scene,'road-paint','#eee9d9'), sidewalk:material(scene,'sidewalk','#d1cec6'),
    kerb:material(scene,'kerb','#c9c7bc'), blue:material(scene,'sign-blue','#1767ac'),
    pole:material(scene,'street-poles','#525c60'), housing:material(scene,'signal-housing','#20282b'),
    red:material(scene,'sign-red','#ba2725'), white:material(scene,'sign-white','#f1eee1'),
    lamp:material(scene,'lamp-glass','#fff0cd'), text:material(scene,'stop-text','#ffffff'),
    r0:material(scene,'signal-red-0','#4c1010'),a0:material(scene,'signal-amber-0','#513814'),g0:material(scene,'signal-green-0','#0e3522'),
    r1:material(scene,'signal-red-1','#4c1010'),a1:material(scene,'signal-amber-1','#513814'),g1:material(scene,'signal-green-1','#0e3522'),
  };
  for(const s of Object.values(surfaces))s.maxSimultaneousLights=6;
  surfaces.sidewalk.backFaceCulling=false;
  surfaces.kerb.backFaceCulling=false;
  surfaces.paint.diffuseTexture=pavingTexture(scene,'paint');
  surfaces.sidewalk.diffuseTexture=pavingTexture(scene,'paving');
  surfaces.kerb.diffuseTexture=pavingTexture(scene,'kerb');
  surfaces.paint.specularColor.set(0.015,0.015,0.015);
  const mutable=[surfaces.lamp,surfaces.r0,surfaces.a0,surfaces.g0,surfaces.r1,surfaces.a1,surfaces.g1];
  if(typeof document!=='undefined') {
    const texture=new DynamicTexture('STOP lettering',{width:256,height:128},scene,false);
    const ctx=texture.getContext() as CanvasRenderingContext2D;ctx.clearRect(0,0,256,128);ctx.font='bold 86px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='white';ctx.fillText('STOP',128,67);texture.update();
    texture.hasAlpha=true;surfaces.text.diffuseTexture=texture;surfaces.text.useAlphaFromDiffuseTexture=true;
  }
  type Key=keyof typeof surfaces;
  const batches=new Map<string,{key:Key;parts:BufferGeometry[]}>();
  const add=(key:Key,g:BufferGeometry,x:number,z:number)=>{
    const id=`${key}:${Math.floor(x/200)},${Math.floor(z/200)}`;
    const batch=batches.get(id)??{key,parts:[]};batch.parts.push(g.index?g.toNonIndexed():g);
    if(g.index)g.dispose();batches.set(id,batch);
  };
  for(const s of plan.markings)add('paint',stripGeometry(s,city),...s.point);
  for(const s of plan.sidewalks) {
    const top=stripGeometry(s,city,true);
    add('kerb',kerbGeometry(s,city,top),...s.point);
    add('sidewalk',top,...s.point);
  }
  const lamps:Vector3[]=[];
  for(const p of plan.props) {
    const [x,z]=p.point,y=terrainHeight(city,x,z),angle=Math.atan2(-p.tx,-p.tz);
    const put=(key:Key,g:BufferGeometry,lx=0,ly=0,lz=0)=>{
      g.translate(lx,ly,lz);g.rotateY(angle);g.translate(x,y,z);add(key,g,x,z);
    };
    const height=p.kind==='lamp'?6.5:p.kind==='signal'?3.3:2.5;
    put('pole',new CylinderGeometry(0.055,0.075,height,6),0,height/2,p.kind==='lamp'||p.kind==='signal'?0:-0.1);
    if(p.kind==='lamp') {
      put('pole',new BoxGeometry(1.3,0.09,0.09),-0.55,6.45);
      put('lamp',new BoxGeometry(0.65,0.12,0.3),-1.0,6.38);
      lamps.push(new Vector3(x-Math.cos(angle),y+6.25,z+Math.sin(angle)));
    } else if(p.kind==='signal') {
      put('housing',new BoxGeometry(0.36,1.08,0.25),0,3.05);
      const phase=Math.abs(p.tx)>Math.abs(p.tz)?0:1;
      for(const [key,h] of [[`r${phase}`,3.38],[`a${phase}`,3.05],[`g${phase}`,2.72]] as [Key,number][])
        put(key,new CircleGeometry(0.115,10),0,h,0.132);
    } else if(p.kind==='stop') {
      const octagon=(radius:number)=>{const g=new CircleGeometry(radius,8);g.rotateZ(Math.PI/8);return g;};
      put('pole',new CylinderGeometry(0.44,0.44,0.04,8).rotateX(Math.PI/2).rotateZ(Math.PI/8),0,2.4,-0.025);
      put('white',octagon(0.44),0,2.4,0);
      put('red',octagon(0.40),0,2.4,0.006);
      if(typeof document!=='undefined')put('text',new PlaneGeometry(0.65,0.32),0,2.4,0.014);
    } else if(p.kind==='crossing') {
      put('pole',new BoxGeometry(0.72,0.72,0.045),0,2.45,-0.03);
      put('blue',new PlaneGeometry(0.7,0.7),0,2.45,0);
      const triangle=new CircleGeometry(0.35,3);triangle.rotateZ(Math.PI/2);
      put('white',triangle,0,2.42,0.008);
      // Compact walking-person silhouette, readable without remote icon assets.
      put('housing',new CircleGeometry(0.035,8),0,2.53,0.018);
      put('housing',new PlaneGeometry(0.035,0.12).rotateZ(-0.2),0,2.44,0.018);
      put('housing',new PlaneGeometry(0.025,0.13).rotateZ(-0.6),-0.035,2.35,0.018);
      put('housing',new PlaneGeometry(0.025,0.13).rotateZ(0.6),0.035,2.35,0.018);
      put('housing',new PlaneGeometry(0.14,0.025).rotateZ(-0.4),0,2.46,0.018);
    } else {
      const triangle=(radius:number)=>{const g=new CircleGeometry(radius,3);g.rotateZ(-Math.PI/2);return g;};
      const back=triangle(0.5);back.rotateY(Math.PI);put('pole',back,0,2.4,-0.015);
      put('red',triangle(0.5),0,2.4);
      put('white',triangle(0.37),0,2.4,0.008);
    }
  }
  for(const [id,batch] of batches) {
    const geometry=mergeGeometries(batch.parts,false)!;
    batch.parts.forEach(p=>p.dispose());
    geometryMesh(scene,`street-${id}`,geometry).material=surfaces[batch.key];
  }
  // Fixed small light pool; never allocate a realtime light for every lamp.
  const lights=Array.from({length:3},(_,i)=>{
    const light=new SpotLight(`street-light-${i}`,Vector3.Zero(),new Vector3(0,-1,0),2.3,1,scene);
    light.diffuse=Color3.FromHexString('#ffe1a3');light.range=26;light.intensity=0;return light;
  });
  let lastPool=-Infinity;
  function update(now:Date,night:number,focus:Vector3) {
    surfaces.lamp.emissiveColor.set(1.0*night,0.77*night,0.42*night);
    const cycle=((now.getTime()/1000)%64+64)%64;
    for(const phase of [0,1] as const) {
      const local=(cycle+phase*32)%64;
      const green=local<26, amber=local>=26 && local<30;
      surfaces[`r${phase}`].emissiveColor.set(!green&&!amber?1:0.03,0.005,0.005);
      surfaces[`a${phase}`].emissiveColor.set(amber?1:0.03,amber?0.55:0.01,0);
      surfaces[`g${phase}`].emissiveColor.set(0.005,green?0.9:0.02,green?0.22:0.005);
    }
    if(Math.abs(now.getTime()-lastPool)>500) {
      lastPool=now.getTime();
      const nearest=lamps.map(p=>({p,d:Vector3.DistanceSquared(p,focus)})).filter(l=>l.d<10000).sort((a,b)=>a.d-b.d).slice(0,3);
      lights.forEach((light,i)=>{if(nearest[i])light.position.copyFrom(nearest[i].p);light.intensity=nearest[i]?night*2.7:0;});
    }
  }
  return {update,mutable,counts:{markings:plan.markings.length,sidewalks:plan.sidewalks.length,props:plan.props.length}};
}
