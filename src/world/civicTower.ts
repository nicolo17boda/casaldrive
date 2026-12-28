import {
  BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute,
  PlaneGeometry, RingGeometry, Shape, SphereGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildingFoundation } from '../geo/terrain';
import type { Building, City } from '../geo/types';
import { shape } from './geometry';

export const CIVIC_TOWER_ID = 305853108;
export function isCivicTower(b:Building) {
  return b.id===CIVIC_TOWER_ID && b.buildingType==='tower' && b.height>0;
}

type Tint=[number,number,number];
const ivory:Tint=[0.89,0.82,0.65], stone:Tint=[0.71,0.62,0.48], shadow:Tint=[0.20,0.15,0.12];
const copper:Tint=[0.37,0.45,0.43], gold:Tint=[0.91,0.67,0.25];

export function brickShell(building:Building,base:number,bottom:number,height:number) {
  const shaft=new ExtrudeGeometry(shape(building.points,building.holes),{depth:base-bottom+height,bevelEnabled:false});
  shaft.rotateX(-Math.PI/2).translate(0,bottom,0);
  const pos=shaft.getAttribute('position'),normal=shaft.getAttribute('normal'),uv=shaft.getAttribute('uv');
  for(let i=0;i<pos.count;i++) {
    const u=Math.abs(normal.getX(i))>0.5?pos.getZ(i):pos.getX(i);
    uv.setXY(i,u/3,(Math.abs(normal.getY(i))>0.5?pos.getZ(i):pos.getY(i)-base)/3);
  }

  return shaft;
}

/** The footprint and overall height come from OSM. Storey proportions and
 * ornament are illustrative, following the FAI description of the loggia. */
export function civicTowerGeometry(city:Pick<City,'terrain'>,building:Building) {
  const {base,bottom}=buildingFoundation(city,building);
  const x=building.points.map(p=>p[0]),z=building.points.map(p=>p[1]);
  const cx=(Math.min(...x)+Math.max(...x))/2,cz=(Math.min(...z)+Math.max(...z))/2;
  const scale=building.height/60;
  const shaft=brickShell(building,base,bottom,41*scale);
  const details:BufferGeometry[]=[],faces:BufferGeometry[]=[];
  function add(source:BufferGeometry,tint:Tint,x=0,y=0,z=0,angle=0) {
    const g=source.index?source.toNonIndexed():source;
    if(g!==source)source.dispose();
    g.translate(x,y,z).rotateY(angle);
    const colors=new Float32Array(g.getAttribute('position').count*3);
    for(let i=0;i<colors.length;i+=3)colors.set(tint,i);
    g.setAttribute('color',new Float32BufferAttribute(colors,3));
    details.push(g);
  }
  function ledge(y:number,width:number,h:number,tint:Tint) {
    add(new BoxGeometry(width,h,width),tint,0,y);
  }
  function course(y:number,r:number,h:number,tint:Tint) {
    add(new CylinderGeometry(r,r,h,8).rotateY(Math.PI/8),tint,0,y);
  }
  // Square cornices and corbels, with a projecting stone clock surround.
  for(const y of [10.5,23,35.6,40.5])ledge(y,3.24,0.16,stone);
  ledge(40.9,3.55,0.25,stone);
  ledge(41.16,3.91,0.27,ivory);
  ledge(41.48,3.65,0.4,stone);
  ledge(41.8,3.82,0.24,ivory);
  for(let side=0;side<4;side++) {
    const a=side*Math.PI/2;
    const box=(w:number,h:number,d:number,x:number,y:number,z:number,color:Tint)=>
      add(new BoxGeometry(w,h,d),color,x,y,z,a);
    for(const y of [5,13,18,26,31,34]) {
      box(0.39,1.22,0.21,0,y,1.48,shadow);
      add(new RingGeometry(0.13,0.24,14,1,0,Math.PI),stone,0,y+0.49,1.59,a);
      box(0.58,0.1,0.31,0,y-0.64,1.49,stone);
    }
    for(let i=-3;i<=3;i++)box(0.18,0.46,0.33,i*0.43,40.64,1.57,ivory);
    box(2.97,3.08,0.32,0,38.04,1.47,stone);
    box(2.8,2.9,0.08,0,38.04,1.65,ivory);
    faces.push(new PlaneGeometry(2.69,2.69).translate(0,38.04,1.7).rotateY(a).toNonIndexed());
    // Twin open arches. Cut the soffits into an extruded wall so the bells
    // and sky can be seen through them from street level.
    const wall=new Shape();
    wall.moveTo(-1.69,0);wall.lineTo(-1.55,0);
    for(const mid of [-0.8,0.8]) {
      wall.lineTo(mid-0.68,0);wall.lineTo(mid-0.68,3.1);
      wall.absarc(mid,3.1,0.68,Math.PI,0,true);
      wall.lineTo(mid+0.68,0);
      add(new RingGeometry(0.68,0.8,18,1,0,Math.PI),ivory,mid,45.02,1.743,a);
    }
    wall.lineTo(1.69,0);wall.lineTo(1.69,4.35);wall.lineTo(-1.69,4.35);wall.closePath();
    add(new ExtrudeGeometry(wall,{depth:0.28,bevelEnabled:false,curveSegments:9}),stone,0,41.92,1.45,a);
    for(const u of [-1.56,0,1.56]) {
      add(new CylinderGeometry(0.105,0.14,3.03,12),ivory,u,43.46,1.75,a);
      for(const y of [42.08,44.92])box(0.36,0.23,0.34,u,y,1.73,ivory);
    }
    box(3.54,0.12,0.26,0,46.01,1.72,ivory);
  }
  for(const s of [-1,1]) {
    const y=s===1?44.07:43.72;
    add(new CylinderGeometry(0.12,0.43,0.76,16),copper,s*0.65,y);
    add(new CylinderGeometry(0.4,0.51,0.16,16),copper,s*0.65,y-0.41);
    add(new CylinderGeometry(0.046,0.046,46.23-y,8),shadow,s*0.65,(46.23+y)/2);
  }
  ledge(46.43,3.98,0.34,ivory);
  ledge(46.78,3.72,0.36,stone);
  course(47.62,1.87,1.32,stone);
  course(48.37,2.02,0.22,ivory);
  for(let i=0;i<8;i++) {
    const a=(i+0.5)*Math.PI/4;
    add(new CylinderGeometry(0.13,0.18,4.28,12),ivory,0,50.6,1.62,a);
    for(const y of [48.64,52.56])add(new BoxGeometry(0.43,0.34,0.43),stone,0,y,1.62,a);
    add(new CylinderGeometry(0.09,0.1,1.98,10),ivory,0,54.46,0.98,a);
  }
  course(52.89,1.96,0.36,ivory);
  add(new CylinderGeometry(1.21,1.93,0.58,8).rotateY(Math.PI/8),copper,0,53.36);
  course(53.72,1.24,0.18,stone);
  course(55.57,1.28,0.26,ivory);
  add(new SphereGeometry(1.26,24,12,0,Math.PI*2,0,Math.PI/2).scale(1,1.58,1),copper,0,55.7);
  add(new CylinderGeometry(0.032,0.094,2.36,10),copper,0,58.82);
  add(new SphereGeometry(0.19,12,8),gold,0,58.03);
  add(new BoxGeometry(0.73,0.065,0.065),gold,0,59.42);
  function finish(parts:BufferGeometry[]) {
    const result=mergeGeometries(parts,false)!;
    parts.forEach(p=>p.dispose());
    return result.scale(1,scale,1).translate(cx,base,cz);
  }
  return {shaft,ornament:finish(details),dials:finish(faces),cx,cz,base};
}

export function brickPixels() {
  const pixels=new Uint8Array(256*256*4);
  for(let y=0;y<256;y++)for(let x=0;x<256;x++) {
    const row=Math.floor(y/8),u=(x+12*(row%2))%256;
    const joint=y%8===0 || u%32===0;
    const gain=((row*47+Math.floor(u/32)*37)%29)-14+((x*13+y*71)%13)-6;
    pixels.set(joint?[164,134,106,255]:[158+gain,80+gain,53+gain,255],(y*256+x)*4);
  }
  return pixels;
}

const time=new Intl.DateTimeFormat('it-IT',{timeZone:'Europe/Rome',hourCycle:'h23',hour:'2-digit',minute:'2-digit'});
export function dialAngles(now:Date) {
  const [h,m]=time.format(now).split(':').map(Number);
  return {hour:(h%12+m/60)*Math.PI/6,minute:m*Math.PI/30};
}
