import '@babylonjs/core/Meshes/thinInstanceMesh';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { geometryMesh, material } from './babylonWorld';
import { turnSignal, type Driver } from '../game/traffic';
import { models, type ParkedCar } from './parkedPlan';

type Tint=[number,number,number];
const paints:Tint[]=[
  [0.92,0.91,0.86],[0.61,0.65,0.69],[0.23,0.26,0.31],[0.09,0.1,0.12],[0.16,0.28,0.46],
  [0.67,0.12,0.09],[0.86,0.85,0.82],[0.39,0.43,0.45],[0.18,0.32,0.29],[0.68,0.58,0.44],
];
const tyre:Tint=[0.06,0.065,0.07],chrome:Tint=[0.67,0.7,0.73],glass:Tint=[0.13,0.21,0.27];

// Each horizontal ring describes height, half-width, front and rear overhang.
// Local -Z is forward, matching the driving model.
type Ring=[number,number,number,number];
function shell(levels:Ring[]) {
  const rings=levels.map(([y,w,f,r])=>[
    [-w+0.18,y,-f],[w-0.18,y,-f],[w,y,-f+0.23],[w,y,r-0.22],
    [w-0.18,y,r],[-w+0.18,y,r],[-w,y,r-0.22],[-w,y,-f+0.23],
  ]);
  const vertices:number[]=[];
  for(let k=1;k<rings.length;k++) {
    const a=rings[k-1],b=rings[k];
    for(let i=0;i<8;i++) {
      const j=(i+1)%8;
      vertices.push(...a[i],...b[i],...b[j],...a[i],...b[j],...a[j]);
    }
  }
  const top=rings.at(-1)!;
  for(let i=1;i<7;i++)vertices.push(...top[0],...top[i+1],...top[i]);
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new Float32BufferAttribute(new Float32Array(vertices.length/3*2),2));
  g.computeVertexNormals();
  return g;
}

function prototype(model:number) {
  const {length,width,height:h}=models[model],l=length/2,w=width/2;
  const sill=model===2?1:0.88,back=l-(model===1?0.85:0.36);
  const body:BufferGeometry[]=[],trim:BufferGeometry[]=[];
  function add(raw:BufferGeometry,x=0,y=0,z=0,tint?:Tint) {
    const g=raw.index?raw.toNonIndexed():raw;
    if(g!==raw)raw.dispose();
    g.translate(x,y,z);
    if(tint) {
      const colors=new Float32Array(g.getAttribute('position').count*3);
      for(let i=0;i<colors.length;i+=3)colors.set(tint,i);
      g.setAttribute('color',new Float32BufferAttribute(colors,3));
    }
    (tint?trim:body).push(g);
  }
  const box=(a:number,b:number,c:number,x:number,y:number,z:number,tint?:Tint)=>
    add(new BoxGeometry(a,b,c),x,y,z,tint);
  add(shell([[0.18,w-0.11,l-0.09,l-0.07],[0.4,w-0.05,l,l],[sill-0.16,w-0.05,l-0.06,l-0.04],[sill,w-0.09,l-0.3,l-0.12]]));
  add(shell([[sill,w-0.1,l-0.85,back+0.17],[h-0.09,w-0.22,l-1.48,back-0.26]]),0,0,0,glass);
  add(shell([[h-0.09,w-0.2,l-1.5,back-0.24],[h,w-0.26,l-1.61,back-0.33]]));
  const radius=model===2?0.35:0.305;
  for(const s of [-1,1]) {
    for(const z of [-l*0.61,l*0.61]) {
      add(new CylinderGeometry(radius,radius,0.2,14).rotateZ(Math.PI/2),s*(w-0.1),radius,z,tyre);
      add(new CylinderGeometry(radius*0.62,radius*0.62,0.014,12).rotateZ(Math.PI/2),s*w,radius,z,chrome);
      add(new CylinderGeometry(0.083,0.083,0.018,8).rotateZ(Math.PI/2),s*w,radius,z,tyre);
    }
    box(0.09,h-sill-0.08,0.1,s*(w-0.16),(h+sill-0.09)/2,0.13,tyre);
    box(0.15,0.105,0.18,s*(w-0.065),sill+0.04,-0.73);
    box(0.04,0.036,0.16,s*(w-0.065),sill-0.12,0,chrome);
    box(0.38,0.12,0.08,s*(w-0.41),sill-0.25,-l+0.04,[0.81,0.86,0.89]);
    box(0.34,0.15,0.08,s*(w-0.39),sill-0.23,l-0.03,[0.69,0.045,0.026]);
  }
  box(0.77,0.25,0.08,0,0.47,-l+0.025,tyre);
  for(const side of [-1,1])box(0.5,0.11,0.055,0,0.43,side*(l+0.014),[0.87,0.87,0.8]);
  const merge=(parts:BufferGeometry[])=>{
    const mesh=mergeGeometries(parts)!;
    parts.forEach(p=>p.dispose());
    return mesh;
  };
  return [merge(body),merge(trim)];
}

export function createParkedCars(scene:Scene,cars:ParkedCar[]) {
  return fleet(scene,cars,false).meshes;
}

function fleet(scene:Scene,cars:(ParkedCar|Driver)[],moving:boolean) {
  const prefix=moving?'traffic-':'parked-';
  const refresh:(()=>void)[]=[];
  if(!cars.length)return {meshes:[],refresh};
  const finish=material(scene,prefix+'paint','#ffffff'),details=material(scene,prefix+'trim','#ffffff');
  finish.specularColor.set(0.32,0.32,0.32);
  finish.specularPower=48;
  const meshes=[];
  for(let model=0;model<models.length;model++) {
    const group=cars.filter(c=>c.model===model);
    if(!group.length)continue;
    const matrices=new Float32Array(group.length*16),colors=new Float32Array(group.length*4);
    const poses=group.map(c=>Matrix.Compose(Vector3.One(),Quaternion.RotationYawPitchRoll(c.yaw,c.pitch,c.roll),
      new Vector3(c.x,c.y,c.z)));
    poses.forEach((pose,i)=>pose.copyToArray(matrices,i*16));
    if(moving)refresh.push(()=>{
      group.forEach((c,i)=>Matrix.ComposeToRef(Vector3.One(),Quaternion.RotationYawPitchRoll(c.yaw,c.pitch,c.roll),
        new Vector3(c.x,c.y,c.z),poses[i]));
    });
    group.forEach((c,i)=>colors.set([...paints[c.paint],1],i*4));
    for(const [part,g] of prototype(model).entries()) {
      const mesh=geometryMesh(scene,prefix+model+'-'+part,g);
      mesh.material=part?details:finish;
      mesh.thinInstanceSetBuffer('matrix',matrices,16,!moving);
      if(!part)mesh.thinInstanceSetBuffer('color',colors,4);
      mesh.thinInstanceRefreshBoundingInfo(true);
      if(moving) {
        mesh.alwaysSelectAsActiveMesh=true;
        refresh.push(()=>{
          poses.forEach((pose,i)=>mesh.thinInstanceSetMatrixAt(i,pose,false));
          mesh.thinInstanceBufferUpdated('matrix');
        });
      }
      meshes.push(mesh);
    }
  }
  return {meshes,refresh};
}

export function createMovingCars(scene:Scene,cars:Driver[]) {
  const {refresh}=fleet(scene,cars,true);
  if(!cars.length)return ()=>{};
  // Emissive lenses only, without four additional scene lights per vehicle.
  const lenses=geometryMesh(scene,'traffic-lenses',new BoxGeometry(0.19,0.085,0.043));
  const bulbs=material(scene,'traffic-lights','#ffffff');
  bulbs.linkEmissiveWithDiffuse=true;
  bulbs.emissiveColor.set(0.9,0.9,0.9);
  lenses.material=bulbs;
  lenses.alwaysSelectAsActiveMesh=true;
  const matrices=new Float32Array(cars.length*8*16),colors=new Float32Array(cars.length*8*4);
  // Keep the eight local lens transforms per model and reuse world matrices.
  const mounts=models.map(({width,length},model)=>{
    const parts=[];
    for(const side of [-1,1])for(const end of [-1,1]) {
      const front=end<0,x=width/2-(front?0.41:0.39),y=(model===2?1:0.88)-(front?0.25:0.23);
      const z=end*(length/2+(front?0.014:0.025));
      const lamp=Matrix.Translation(side*(x-0.058),y,z);
      const indicator=Matrix.Scaling(0.54,1,1);
      indicator.setTranslationFromFloats(side*(x+0.102),y,z);
      parts.push({lamp,indicator,side,front});
    }
    return parts;
  });
  const world=Array.from({length:cars.length*8},()=>Matrix.Identity());
  const transform=Matrix.Identity(),rotation=Quaternion.Identity(),position=Vector3.Zero(),scale=Vector3.One();
  function update(night:number,seconds:number) {
    for(const upload of refresh)upload();
    let i=0;
    for(const c of cars) {
      const signal=turnSignal(c);
      const flash=(seconds+c.paint*0.13)%0.72<0.36;
      Quaternion.RotationYawPitchRollToRef(c.yaw,c.pitch,c.roll,rotation);
      Matrix.ComposeToRef(scale,rotation,position.set(c.x,c.y,c.z),transform);
      for(const {lamp,indicator,side,front} of mounts[c.model]) {
        lamp.multiplyToRef(transform,world[i]);
        lenses.thinInstanceSetMatrixAt(i,world[i],false);
        const light=0.28+night*0.72;
        colors.set(front?[light,light,light*0.92,1]:[c.braking?1:0.2+night*0.28,0.018,0.009,1],4*i++);
        indicator.multiplyToRef(transform,world[i]);
        lenses.thinInstanceSetMatrixAt(i,world[i],false);
        colors.set(signal===side && flash?[1,0.48,0.012,1]:[0.14,0.055,0.012,1],4*i++);
      }
    }
    lenses.thinInstanceBufferUpdated('matrix');
    lenses.thinInstanceBufferUpdated('color');
  }
  lenses.thinInstanceSetBuffer('matrix',matrices,16,false);
  lenses.thinInstanceSetBuffer('color',colors,4,false);
  return update;
}
