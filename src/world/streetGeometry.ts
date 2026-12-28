import { bridgeHeight } from '../geo/roadElevation';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { City, Point } from '../geo/types';
import { terrainHeight } from '../geo/terrain';
import { conformToTerrain } from './terrainGeometry';
import type { Strip } from './streetPlan';

export const ROAD_HEIGHT = 0.06;
export const PAINT_HEIGHT = ROAD_HEIGHT + 0.018;
export function stripCorners(s: Strip): Point[] {
  return s.corners ?? [[-1,-1],[-1,1],[1,1],[1,-1]].map(([a,b])=>[
    s.point[0]+s.tx*a*s.length/2-s.tz*b*s.width/2,
    s.point[1]+s.tz*a*s.length/2+s.tx*b*s.width/2,
  ]);
}
export function sidewalkOffset(s: Strip, x: number, z: number) {
  const height=s.kerbHeight??0.14;
  let raised=1;
  for(const p of s.ramps??[]) {
    const along=Math.abs((x-p[0])*s.tx+(z-p[1])*s.tz);
    // 2.8 m crossing landing, then a 1.8 m transition back to full height.
    raised=Math.min(raised,Math.max(0,Math.min(1,(along-1.4)/1.8)));
  }
  return ROAD_HEIGHT+Math.min(height,0.02)+(height-Math.min(height,0.02))*raised;
}
function baseHeight(s:Strip, city:City, x:number,z:number) {
  return s.bridge?bridgeHeight(city,s.bridge,x,z):terrainHeight(city,x,z);
}
export function stripGeometry(s: Strip, city: City, sidewalk=false) {
  let corners=stripCorners(s);
  if(s.kind==='yield') {
    const [x,z]=s.point;
    corners=[
      [x-s.tx*s.length/2,z-s.tz*s.length/2],
      [x+s.tx*s.length/2-s.tz*s.width/2,z+s.tz*s.length/2+s.tx*s.width/2],
      [x+s.tx*s.length/2+s.tz*s.width/2,z+s.tz*s.length/2-s.tx*s.width/2],
    ];
  }
  // Enforce upward winding for both source directions and custom quadrilaterals.
  const area=corners.reduce((sum,p,i)=>{const q=corners[(i+1)%corners.length];return sum+p[0]*q[1]-q[0]*p[1];},0);
  if(area>0)corners=[...corners].reverse();
  const offset=sidewalk?ROAD_HEIGHT:s.kind==='parking'?0.039:PAINT_HEIGHT;
  const vertices:number[]=[];
  for(let i=1;i<corners.length-1;i++)for(const p of [corners[0],corners[i],corners[i+1]])vertices.push(p[0],offset,p[1]);
  let geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(vertices.flatMap((_,i)=>i%3===0?[vertices[i]/4,vertices[i+2]/4]:[]),2));
  geometry.computeVertexNormals();
  if(!s.bridge)geometry=conformToTerrain(geometry,city,offset);
  if(sidewalk || s.bridge) {
    const p=geometry.getAttribute('position');
    for(let i=0;i<p.count;i++)p.setY(i,baseHeight(s,city,p.getX(i),p.getZ(i))+(sidewalk?sidewalkOffset(s,p.getX(i),p.getZ(i)):PAINT_HEIGHT));
    geometry.computeVertexNormals();
  }
  return geometry;
}

/** Side faces reuse top-edge vertices, including DEM intersections. */
export function kerbGeometry(s: Strip, city: City, top: BufferGeometry) {
  const corners=stripCorners(s),p=top.getAttribute('position');
  const positions:number[]=[],uv:number[]=[];
  for(let edge=0;edge<corners.length;edge++) {
    if((edge===1 && s.joinedEnd) || (edge===3 && s.joinedStart))continue;
    const a=corners[edge],b=corners[(edge+1)%corners.length],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    if(length<0.001)continue;
    const points=new Map<number,[number,number,number,number]>();
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i),z=p.getZ(i),along=((x-a[0])*dx+(z-a[1])*dz)/length;
      if(Math.abs((x-a[0])*dz-(z-a[1])*dx)/length<0.001 && along>=-0.001 && along<=length+0.001)
        points.set(Math.round(along*1000),[x,p.getY(i),z,along]);
    }
    const sorted=[...points.values()].sort((a,b)=>a[3]-b[3]);
    for(let j=1;j<sorted.length;j++) {
      const a=sorted[j-1],b=sorted[j],ay=baseHeight(s,city,a[0],a[2])+ROAD_HEIGHT,by=baseHeight(s,city,b[0],b[2])+ROAD_HEIGHT;
      const vertices=[[a[0],ay,a[2],a[3],0],[b[0],by,b[2],b[3],0],[b[0],b[1],b[2],b[3],b[1]-by],
        [a[0],ay,a[2],a[3],0],[b[0],b[1],b[2],b[3],b[1]-by],[a[0],a[1],a[2],a[3],a[1]-ay]];
      for(const v of vertices){positions.push(...v.slice(0,3));uv.push(v[3],v[4]);}
    }
  }
  const geometry=new BufferGeometry();geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));geometry.computeVertexNormals();return geometry;
}
