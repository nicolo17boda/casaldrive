import { BoxGeometry, BufferGeometry, CircleGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, RingGeometry, Shape } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Building, City } from '../geo/types';
import { buildingFoundation, terrainHeight } from '../geo/terrain';
import { brickShell } from './civicTower';

export const isCastle=(b:Building)=>b.id===-93481900 && b.buildingType==='castle';
export const isDuomo=(b:Building)=>b.id===80414060 && b.buildingType==='cathedral';

type Tint=[number,number,number];
const sandstone:Tint=[0.86,0.75,0.58], brick:Tint=[0.59,0.32,0.22], tile:Tint=[0.47,0.22,0.15];
const dark:Tint=[0.12,0.09,0.08], wood:Tint=[0.29,0.16,0.09];

// Model in a local facade frame, with +Z pointing out towards the street.
// Bake all ornament into one vertex-coloured draw per building.
function masonry(base:number) {
  const parts:BufferGeometry[]=[];
  let ox=0,oz=0,yaw=0;
  function frame(x:number,z:number,angle:number) { ox=x;oz=z;yaw=angle; }
  function add(source:BufferGeometry,tint:Tint,x:number,y:number,z:number) {
    const g=source.index?source.toNonIndexed():source;
    if(g!==source)source.dispose();
    g.translate(x,y,z).rotateY(yaw).translate(ox,base,oz);
    const colors=new Float32Array(g.getAttribute('position').count*3);
    for(let i=0;i<colors.length;i+=3)colors.set(tint,i);
    g.setAttribute('color',new Float32BufferAttribute(colors,3));
    parts.push(g);
  }
  function box(w:number,h:number,d:number,x:number,y:number,z:number,tint:Tint) {
    add(new BoxGeometry(w,h,d),tint,x,y,z);
  }
  function arch(x:number,y:number,z:number,r:number,h:number,trim:number,fill=dark) {
    box(2*r,h,0.09,x,y+h/2,z,fill);
    add(new CircleGeometry(r,20,0,Math.PI),fill,x,y+h,z+0.045);
    add(new RingGeometry(r,r+trim,20,1,0,Math.PI),sandstone,x,y+h,z+0.11);
    for(const side of [-1,1]) {
      const u=x+side*(r+trim/2);
      box(trim,h,0.22,u,y+h/2,z,sandstone);
      box(trim*1.45,trim,0.3,u,y+h,z,sandstone);
    }
  }
  function finish() {
    const merged=mergeGeometries(parts)!;
    parts.forEach(p=>p.dispose());
    return merged;
  }
  return {frame,add,box,arch,finish};
}

export function historicGeometry(city:Pick<City,'terrain'>,b:Building) {
  const {base,bottom}=buildingFoundation(city,b);
  const {frame,add,box,arch,finish}=masonry(base);
  const castle=isCastle(b);
  const height=castle?b.height:13;
  const walls=brickShell(b,base,bottom,height);
  if(castle) {
    // The bastions are already part of the survey outline. Trace their
    // individual chords, leaving all interior courts open.
    for(let i=1;i<b.points.length;i++) {
      const [x,z]=b.points[i-1],[u,v]=b.points[i];
      const length=Math.hypot(u-x,v-z);
      if(length<0.1)continue;
      frame((x+u)/2,(z+v)/2,Math.atan2(z-v,u-x));
      box(length+0.15,0.28,0.52,0,height,0, sandstone);
      box(length+0.08,0.21,0.36,0,height-1,0,brick);
      box(length+0.1,0.22,0.42,0,2.1,0,sandstone);
      const n=Math.floor(length/4.5);
      for(let j=0;j<n;j++) {
        const a=((j+0.5)/n-0.5)*length;
        if(x>-429 && Math.abs(z+(j+0.5)*(v-z)/n+21.4)<4)continue;
        box(0.52,1.05,0.11,a,height-2.6,0,dark);
        box(0.8,0.14,0.28,a,height-3.18,0,sandstone);
      }
    }
    // Eastern gate at the end of mapped footway 560649223.
    frame(-426.9,-21.4,Math.PI/2-0.025);
    box(7.7,height+0.65,0.84,0,height/2,0.15,brick);
    box(8.1,0.35,1.17,0,height+0.4,0.15,sandstone);
    const sill=Math.min(0,terrainHeight(city,-426.2,-21.4)-base);
    arch(0,sill,0.61,2.15,3.2-sill,0.39,wood);
    box(5.2,0.17,0.64,0,sill,0.68,sandstone);
    for(let i=-5;i<=5;i++)box(0.034,3.15-sill,0.055,i*0.39,1.58+sill/2,0.67,dark);
    for(const side of [-1,1]) {
      box(0.26,4.35,0.1,side*2.83,6.32,0.59,dark);
      add(new CylinderGeometry(0.44,0.25,0.86,6),sandstone,side*1.04,6.74,0.75);
    }
  } else {
    const [[x,z],[u,v]]=b.points;
    frame((x+u)/2,(z+v)/2,Math.atan2(v-z,x-u));
    const gable=new Shape();
    gable.moveTo(-10,0);gable.lineTo(0,6);gable.lineTo(10,0);gable.closePath();
    add(new ExtrudeGeometry(gable,{depth:47,bevelEnabled:false}),brick,0,height,-47);
    for(const side of [-1,1]) {
      const slope=-side*Math.atan(0.6);
      add(new BoxGeometry(12,0.32,47.6).rotateZ(slope),tile,5*side,16.12,-23.5);
      add(new BoxGeometry(12,0.27,0.46).rotateZ(slope),sandstone,5*side,15.92,0.15);
      const t=side*12.1;
      box(5.4,8.5,5.6,t,17,-2.62,brick);
      for(const y of [13,17,21.2])box(5.85,0.29,6,t,y,-2.62,sandstone);
      add(new CylinderGeometry(0,4.22,4,4).rotateY(Math.PI/4),tile,t,23.33,-2.62);
      for(const dx of [-0.77,0.77])arch(t+dx,17.65,0.23,0.56,2,0.16);
      for(const dx of [-2.4,2.4])box(0.43,21,0.42,t+dx,10.5,0.23,sandstone);
    }
    for(const y of [7.6,8.05,12.85])box(19.2,0.19,0.4,0,y,0.05,sandstone);
    for(const x of [-6.6,0,6.6]) {
      const central=x===0;
      arch(x,0,0.16,central?2:1.28,central?4.4:3.3,0.38,wood);
      box(0.06,central?4.4:3.3,0.08,x,central?2.2:1.65,0.22,dark);
      for(const dx of central?[-1.42,0,1.42]:[-0.71,0.71])arch(x+dx,8.73,0.1,0.54,2.3,0.16);
    }
    for(const x of [-3.6,3.6])box(0.48,15.9,0.54,x,7.95,0.1,sandstone);
    add(new CircleGeometry(1.02,32),dark,0,15.19,0.08);
    add(new RingGeometry(1.02,1.33,32),sandstone,0,15.19,0.13);
    box(0.13,1.9,0.13,0,20,0,wood);
    box(1.04,0.13,0.13,0,20.32,0,wood);
  }
  return {walls,details:finish()};
}
