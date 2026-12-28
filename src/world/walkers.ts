import '@babylonjs/core/Meshes/thinInstanceMesh';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { CapsuleGeometry } from 'three';
import type { Walker } from '../game/pedestrians';
import { terrainHeight } from '../geo/terrain';
import type { City } from '../geo/types';
import { geometryMesh, material } from './babylonWorld';

type RGB=[number,number,number];
const coats:RGB[]=[[0.48,0.12,0.08],[0.12,0.22,0.32],[0.3,0.36,0.2],[0.78,0.56,0.25],[0.17,0.16,0.2],[0.7,0.65,0.57]];
const skins:RGB[]=[[0.78,0.55,0.41],[0.48,0.29,0.2],[0.87,0.66,0.52]];
const hair:RGB[]=[[0.15,0.09,0.07],[0.39,0.26,0.15],[0.57,0.54,0.47]];
const shoes:RGB=[0.1,0.08,0.07],denim:RGB=[0.13,0.2,0.29],charcoal:RGB=[0.14,0.14,0.15];

export function createWalkers(scene:Scene,city:City) {
  // One reusable mesh for the entire near field. All dimensions in metres.
  const mesh=geometryMesh(scene,'pedestrians',new CapsuleGeometry(0.5,1,2,7));
  mesh.material=material(scene,'pedestrian-clothing','#ffffff');
  const capacity=48*16;
  const colors=new Float32Array(capacity*4);
  const matrices=Array.from({length:capacity},()=>Matrix.Identity());
  mesh.thinInstanceSetBuffer('matrix',new Float32Array(capacity*16),16,false);
  mesh.thinInstanceSetBuffer('color',colors,4,false);
  mesh.alwaysSelectAsActiveMesh=true;
  mesh.setEnabled(false);
  const root=Matrix.Identity(),local=Matrix.Identity(),rotation=Quaternion.Identity();
  const scale=Vector3.One(),position=Vector3.Zero();
  let n=0;
  function part(x:number,y:number,z:number,width:number,height:number,depth:number,angle:number,tint:RGB) {
    Quaternion.RotationYawPitchRollToRef(0,angle,0,rotation);
    Matrix.ComposeToRef(scale.set(width,height/2,depth),rotation,position.set(x,y,z),local);
    local.multiplyToRef(root,matrices[n]);
    mesh.thinInstanceSetMatrixAt(n,matrices[n],false);
    colors.set(tint,4*n);colors[4*n+3]=1;n++;
  }
  function draw(near:Walker[],x:number,z:number,overview:boolean) {
    n=0;
    if(!overview)for(const w of near) {
      if((x-w.x)**2+(z-w.z)**2>155**2 || n+16>capacity)continue;
      const size=0.93+(w.id%7)*0.019;
      Quaternion.RotationYawPitchRollToRef(w.yaw,0,0,rotation);
      Matrix.ComposeToRef(scale.setAll(size),rotation,position.set(w.x,terrainHeight(city,w.x,w.z)+w.lift,w.z),root);
      const coat=coats[w.id%coats.length],skin=skins[Math.floor(w.id/3)%3],pants=w.id%2?denim:charcoal;
      const gait=w.moving?Math.sin(w.stride):0;
      const hip=0.91-0.045*gait*gait;
      part(0,hip+0.29,0,0.41,0.72,0.28,0,coat);
      part(0,hip+0.01,0,0.34,0.23,0.24,0,pants);
      part(0,hip+0.73,-0.025,0.19,0.26,0.21,0,skin);
      part(0,hip+0.81,0.003,0.205,0.155,0.225,0,hair[w.id%3]);
      for(const side of [-1,1]) {
        const thigh=gait*side*0.52;
        const shin=thigh-(w.moving?0.12+0.64*Math.max(0,side*Math.cos(w.stride)):0);
        const kneeY=hip-0.42*Math.cos(thigh),kneeZ=-0.42*Math.sin(thigh);
        const ankleY=Math.max(0.07,kneeY-0.42*Math.cos(shin)),ankleZ=kneeZ-0.42*Math.sin(shin);
        part(side*0.093,(hip+kneeY)/2,kneeZ/2,0.16,0.51,0.17,thigh,pants);
        part(side*0.093,(kneeY+ankleY)/2,(kneeZ+ankleZ)/2,0.13,0.48,0.135,shin,pants);
        part(side*0.093,ankleY-0.006,ankleZ-0.055,0.15,0.12,0.255,0,shoes);
        const arm=-0.38*gait*side,forearm=arm+0.32;
        const elbowY=hip+0.49-0.29*Math.cos(arm),elbowZ=-0.29*Math.sin(arm);
        const handY=elbowY-0.27*Math.cos(forearm),handZ=elbowZ-0.27*Math.sin(forearm);
        part(side*0.205,(elbowY+hip+0.49)/2,elbowZ/2,0.135,0.4,0.14,arm,coat);
        part(side*0.215,(elbowY+handY)/2,(elbowZ+handZ)/2,0.11,0.34,0.12,forearm,coat);
        part(side*0.215,handY,handZ,0.09,0.14,0.1,forearm,skin);
      }
    }
    mesh.setEnabled(n>0);
    if(!n)return;
    mesh.thinInstanceCount=n;
    mesh.thinInstanceBufferUpdated('matrix');
    mesh.thinInstanceBufferUpdated('color');
  }
  return {mesh,draw};
}
