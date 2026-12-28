import { ruralVergePlan,type Verge } from './ruralRoads';
import { vergeGeometry } from './ruralGeometry';
import { surfaceMaterials } from './surfaceMaterials';
import { sectorStream, type Sector } from './sectorStream';
import { bridgeHeight } from '../geo/roadElevation';
import { BoxGeometry, BufferGeometry, CylinderGeometry, CircleGeometry, PlaneGeometry, RingGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Scene } from '@babylonjs/core/scene';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { City, Point } from '../geo/types';
import { terrainHeight } from '../geo/terrain';
import { stripGeometry, kerbGeometry } from './streetGeometry';
import { pavingTexture } from './paving';
import { geometryMesh, material } from './babylonWorld';
import { streetLighting } from './streetLighting';
import { signalState } from './signalState';
import { streetPlan } from './streetPlan';

export function createStreetFurniture(scene: Scene, city: City, plan=streetPlan(city)) {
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
  const lamps:Vector3[]=[];
  const verges=ruralVergePlan(city,plan);
  const rural={
    soil:material(scene,'rural-banks','#ffffff'),
    reflectors:material(scene,'rural-reflectors','#ffffff'),
    gravel:scene.getMaterialByName('surface-gravel')??surfaceMaterials(scene)('gravel')
  };
  rural.soil.backFaceCulling=rural.reflectors.backFaceCulling=false;
  rural.reflectors.linkEmissiveWithDiffuse=true;
  mutable.push(rural.reflectors);
  const districts=new Map<string,{verges:Verge[];strips:typeof plan.markings;props:typeof plan.props}>();
  function district([x,z]:Point) {
    const key=Math.floor(x/200)+','+Math.floor(z/200);
    let bucket=districts.get(key);
    if(!bucket){bucket={strips:[],props:[],verges:[]};districts.set(key,bucket);}
    return bucket;
  }
  for(const v of verges)district(v.point).verges.push(v);
  for(const list of [plan.markings,plan.sidewalks])for(const s of list)district(s.point).strips.push(s);
  for(const p of plan.props) {
    district(p.point).props.push(p);
    if(p.kind==='lamp') {
      const [x,z]=p.point,y=p.bridge?bridgeHeight(city,p.bridge,x,z)+0.06:terrainHeight(city,x,z);
      const angle=Math.atan2(-p.tx,-p.tz);
      lamps.push(new Vector3(x-1.42*Math.cos(angle),y+6.45,z+1.42*Math.sin(angle)));
    }
  }
  const field=streetLighting(scene,lamps);
  function flush(meshes:Scene['meshes']) {
    for(const [id,batch] of batches) {
      const geometry=mergeGeometries(batch.parts,false)!;
      batch.parts.forEach(p=>p.dispose());
      const mesh=geometryMesh(scene,`street-${id}`,geometry,!city.places);
      mesh.material=surfaces[batch.key];
      field.attach(mesh);
      meshes.push(mesh);
    }
    batches.clear();
  }
  function strip(s:typeof plan.markings[number]) {
      if(s.kind) {
        add('paint',stripGeometry(s,city),...s.point);
      } else {
        const top=stripGeometry(s,city,true);
        add('kerb',kerbGeometry(s,city,top),...s.point);
        add(s.kerbOnly?'kerb':'sidewalk',top,...s.point);
      }
  }
  function prop(p:typeof plan.props[number]) {
    const [x,z]=p.point,y=p.bridge?bridgeHeight(city,p.bridge,x,z)+0.06:terrainHeight(city,x,z),angle=Math.atan2(-p.tx,-p.tz);
    const put=(key:Key,g:BufferGeometry,lx=0,ly=0,lz=0)=>{
      g.translate(lx,ly,lz);g.rotateY(angle);g.translate(x,y,z);add(key,g,x,z);
    };
    const height=p.kind==='lamp'?6.5:p.kind==='signal'?3.3:2.5;
    put('pole',new CylinderGeometry(0.055,0.075,height,6),0,height/2,p.kind==='lamp'||p.kind==='signal'?0:-0.1);
    if(p.kind==='lamp') {
      put('pole',new CylinderGeometry(0.095,0.14,0.48,6),0,0.24);
      put('pole',new BoxGeometry(1.65,0.085,0.085).rotateZ(-0.15),-0.76,6.54);
      put('pole',new BoxGeometry(0.82,0.13,0.37),-1.42,6.61);
      put('lamp',new BoxGeometry(0.69,0.055,0.31),-1.42,6.52);

    } else if(p.kind==='signal') {
      put('pole',new CylinderGeometry(0.11,0.14,0.38,8),0,0.19);
      put('white',new BoxGeometry(0.51,1.27,0.035),0,3.05,-0.062);
      put('housing',new BoxGeometry(0.46,1.22,0.055),0,3.05,-0.041);
      put('housing',new BoxGeometry(0.36,1.08,0.25),0,3.05);
      const phase=p.phase??0;
      for(const [key,h] of [[`r${phase}`,3.38],[`a${phase}`,3.05],[`g${phase}`,2.72]] as [Key,number][]) {
        put('housing',new CylinderGeometry(0.15,0.15,0.085,16).rotateX(Math.PI/2),0,h,0.145);
        put(key,new CircleGeometry(0.123,20),0,h,0.19);
        put('housing',new BoxGeometry(0.295,0.025,0.19).rotateX(0.11),0,h+0.143,0.258);
      }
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
      if(p.roundabout) {
        // Blue direction plate and three curved arrows on the same post.
        put('pole',new CylinderGeometry(0.36,0.36,0.04,24).rotateX(Math.PI/2),0,1.72,-0.03);
        put('white',new CircleGeometry(0.36,24),0,1.72);
        put('blue',new CircleGeometry(0.335,24),0,1.72,0.006);
        for(let i=0;i<3;i++) {
          const angle=i*2*Math.PI/3;
          put('white',new RingGeometry(0.183,0.233,10,1,angle-1.42,1.42),0,1.72,0.013);
          const tip=new CircleGeometry(0.083,3).rotateZ(angle+Math.PI/2);
          put('white',tip,0.208*Math.cos(angle),1.72+0.208*Math.sin(angle),0.015);
        }
      }
      const back=triangle(0.5);back.rotateY(Math.PI);const centre=p.roundabout?2.66:2.4;
      put('pole',back,0,centre,-0.015);
      put('red',triangle(0.5),0,centre);
      put('white',triangle(0.37),0,centre,0.008);
    }
  }
  const sectors:Sector[]=[];
  for(const [key,{strips,props,verges:edges}] of districts) {
    const [i,j]=key.split(',').map(Number);
    const meshes:Scene['meshes']=[];
    const x=i*200+100,z=j*200+100;
    let radius=Math.SQRT2*100+(edges.length?8:3);
    for(const s of strips)radius=Math.max(radius,Math.hypot(s.point[0]-x,s.point[1]-z)+s.length/2+s.width);
    sectors.push({x,z,radius,
      *build() {
        // Do not share partly built geometry between suspended sectors.
        for(let k=0;k<strips.length;k+=96) {
          for(const s of strips.slice(k,k+96))strip(s);
          flush(meshes);yield;
        }
        for(let k=0;k<props.length;k+=32) {
          for(const p of props.slice(k,k+32))prop(p);
          flush(meshes);yield;
        }
        if(edges.length) {
          const parts=vergeGeometry(city,edges);
          for(const kind of ['soil','gravel','reflectors'] as const) {
            const geometry=parts[kind];
            if(!geometry)continue;
            const mesh=geometryMesh(scene,`rural-${kind}:${key}`,geometry,false);
            mesh.material=rural[kind];
            meshes.push(mesh);
          }
        }
      },
      release(){for(const mesh of meshes)mesh.dispose(false,false);meshes.length=0;},
    });
  }
  const stream=city.places?.length?sectorStream(sectors):undefined;
  if(stream)stream.update(city.spawn.x,city.spawn.z);
  else for(const s of sectors)for(const _ of s.build()){ /* Small maps stay resident. */ }
  // Fixed small light pool; never allocate a realtime light for every lamp.
  const lights=Array.from({length:3},(_,i)=>{
    const light=new SpotLight(`street-light-${i}`,Vector3.Zero(),new Vector3(0,-1,0),2.3,1,scene);
    light.diffuse=Color3.FromHexString('#ffe1a3');light.range=26;light.intensity=0;return light;
  });
  for(const m of field.materials)if(!mutable.includes(m))mutable.push(m);
  function update(now:Date,night:number,focus:Vector3) {
    stream?.update(focus.x,focus.z);
    const nearby=field.update(focus,night);
    const reflection=0.12+night*0.68;
    rural.reflectors.emissiveColor.set(reflection,reflection,reflection);
    for(const phase of [0,1] as const) {
      const state=signalState(now.getTime()/1000,phase);
      const green=state==='green',amber=state==='amber';
      surfaces[`r${phase}`].emissiveColor.set(!green&&!amber?1:0.03,0.005,0.005);
      surfaces[`a${phase}`].emissiveColor.set(amber?1:0.03,amber?0.55:0.01,0);
      surfaces[`g${phase}`].emissiveColor.set(0.005,green?0.9:0.02,green?0.22:0.005);
    }
    // Small dynamic contribution on the car and vertical surfaces. Fade
    // to zero at the fourth candidate so changing slots never snaps a light.
    const nearest:{p:Vector3;d:number}[]=[];
    if(night>0)for(const p of nearby) {
      const d=(p.x-focus.x)**2+(p.z-focus.z)**2;
      if(d>=26*26 || (nearest.length===4 && d>=nearest[3].d))continue;
      nearest.push({p,d});nearest.sort((a,b)=>a.d-b.d);
      if(nearest.length>4)nearest.pop();
    }
    const limit=Math.sqrt(nearest[3]?.d??26*26);
    lights.forEach((light,i)=>{
      const candidate=nearest[i];
      if(candidate)light.position.copyFrom(candidate.p);
      light.intensity=candidate?night*0.65*Math.min(1,(limit-Math.sqrt(candidate.d))/8):0;
    });
  }
  return {update,mutable,counts:{verges:verges.length,posts:verges.filter(v=>v.marker==='post').length,
    chevrons:verges.filter(v=>v.marker==='chevron').length,markings:plan.markings.length,sidewalks:plan.sidewalks.length,props:plan.props.length,
    lamps:plan.props.filter(p=>p.kind==='lamp').length,signals:plan.props.filter(p=>p.kind==='signal').length,
    edges:plan.markings.filter(m=>m.kind==='edge').length,ringKerbs:plan.sidewalks.filter(s=>s.kerbOnly).length}};
}
