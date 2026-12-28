import { offsetPoint, bridgeWalk } from './roadOffsets';
import { BufferGeometry, Float32BufferAttribute, BoxGeometry, Vector3 } from 'three';
import type { City, Road } from '../geo/types';
import { slabDepth, tunnelCeiling, bridgeHeight, bumpHeight, type RoadBump } from '../geo/roadElevation';
import { terrainHeight } from '../geo/terrain';
import { conformToTerrain } from './terrainGeometry';

function meshData(vertices:number[]) {
  const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new Float32BufferAttribute(vertices.flatMap((_,i)=>i%3===0?[vertices[i]/4,vertices[i+2]/4]:[]),2));
  g.computeVertexNormals();return g;
}
export function bridgeDeckGeometry(city:City,road:Road,shoulders=false) {
  const v:number[]=[];
  const extent=(side:number)=>side*(road.width/2+(shoulders?0.5+bridgeWalk(city,road,side):0));
  const left=extent(-1),right=extent(1),offset=shoulders?0.045:0.06;
  for(let i=1;i<road.points.length;i++) {
    const a=road.points[i-1],b=road.points[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(!len)continue;
    const points=[offsetPoint(road,i-1,right),offsetPoint(road,i,right),
      offsetPoint(road,i,left),offsetPoint(road,i-1,left)];
    const top=points.map(([x,z])=>[x,bridgeHeight(city,road,x,z)+offset,z]);
    for(const j of [0,1,2,0,2,3])v.push(...top[j]);
    if(shoulders) {
      const bottom=top.map(([x,y,z])=>[x,y-slabDepth,z]);
      for(const j of [0,2,1,0,3,2])v.push(...bottom[j]);
      for(const [a,b] of [[0,1],[2,3]]) {
        v.push(...top[a],...bottom[a],...bottom[b],...top[a],...bottom[b],...top[b]);
      }
    }
  }
  if(shoulders)for(const edge of road.sides??[]) {
    if(!edge.wall)continue;
    const {a,b,ya,yb}=edge;
    const points=[[a[0],ya-0.31,a[1]],[b[0],yb-0.31,b[1]],
      [b[0],terrainHeight(city,...b)-0.25,b[1]],[a[0],terrainHeight(city,...a)-0.25,a[1]]];
    for(const j of [0,1,2,0,2,3,2,1,0,3,2,0])v.push(...points[j]);
  }
  return meshData(v);
}
export function bumpGeometry(city:City,b:RoadBump) {
  const v:number[]=[],cuts=b.table?[-1,-0.6,0.6,1]:Array.from({length:17},(_,i)=>-1+i/8);
  for(let i=1;i<cuts.length;i++) {
    const points:number[][]=[];
    for(const [along,side] of [[cuts[i-1],-1],[cuts[i],-1],[cuts[i],1],[cuts[i-1],1]]) {
      const x=b.point[0]+b.tx*along*b.length/2-b.tz*side*b.road.width/2;
      const z=b.point[1]+b.tz*along*b.length/2+b.tx*side*b.road.width/2;
      points.push([x,0.06,z]);
    }
    for(const j of [0,3,2,0,2,1])v.push(...points[j]);
  }
  const g=conformToTerrain(meshData(v),city,0.06),p=g.getAttribute('position');
  for(let i=0;i<p.count;i++)p.setY(i,terrainHeight(city,p.getX(i),p.getZ(i))+0.061+bumpHeight(b,p.getX(i),p.getZ(i),0.002));
  g.computeVertexNormals();return g;
}
/** Schematic edge beams and railings: no fabricated piers in rivers/roads. */
export function bridgeEdges(city:City,road:Road) {
  const concrete:BufferGeometry[]=[],metal:BufferGeometry[]=[];
  const rails=road.sides&&new Set(road.sides.filter(e=>e.rail).map(e=>e.side*e.index));
  if(road.approach&&!rails?.size)return {concrete,metal};
  const beam=(a:Vector3,b:Vector3,width:number,height:number)=>{
    const direction=b.clone().sub(a),g=new BoxGeometry(width,height,direction.length());
    g.lookAt(direction);g.translate(...a.clone().add(b).multiplyScalar(0.5).toArray());return g;
  };
  for(let i=1;i<road.points.length;i++) {
    const a=road.points[i-1],b=road.points[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(!len)continue;
    for(const side of [-1,1]) {
      if(rails&&!rails.has(side*i))continue;
      const offset=side*(road.width/2+bridgeWalk(city,road,side)+0.25);
      const vertex=(index:number)=>{
        const [x,z]=offsetPoint(road,index,offset);
        return new Vector3(x,bridgeHeight(city,road,x,z),z);
      };
      const start=vertex(i-1),end=vertex(i);
      if(!road.approach)concrete.push(beam(start.clone().add(new Vector3(0,-0.15,0)),end.clone().add(new Vector3(0,-0.15,0)),0.4,0.42));
      if(road.approach) {
        const lift=new Vector3(0,0.69,0);
        metal.push(beam(start.clone().add(lift),end.clone().add(lift),0.14,0.3));
      } else for(const h of [0.55,1.05])metal.push(beam(start.clone().add(new Vector3(0,h,0)),end.clone().add(new Vector3(0,h,0)),0.06,0.08));
      const count=Math.ceil(len/3);
      const height=road.approach?0.76:1.05;
      for(let j=i===1||rails&&!rails.has(side*(i-1))?0:1;j<=count;j++) {
        const p=start.clone().lerp(end,j/count);
        metal.push(new BoxGeometry(0.07,height,0.07).translate(p.x,p.y+height/2+0.025,p.z));
      }
    }
  }
  return {concrete,metal};
}

// Follow the mapped centreline. Keep both portals open and walls outside the lanes.
export function tunnelShell(city:City,road:Road) {
  const parts:BufferGeometry[]=[];
  for(let i=1;i<road.points.length;i++) {
    for(const side of [-1,0,1]) {
      const height=side?tunnelCeiling+0.15:0.22;
      const vertex=(index:number)=>{
        const [x,z]=offsetPoint(road,index,side*(road.width/2+0.68));
        return new Vector3(x,terrainHeight(city,x,z)+tunnelCeiling+(side?-1:1)*height/2,z);
      };
      const a=vertex(i-1),b=vertex(i),direction=b.clone().sub(a);
      if(!direction.length())continue;
      const g=new BoxGeometry(side?0.36:road.width+1.72,height,direction.length()+0.08);
      g.lookAt(direction);
      parts.push(g.translate(...a.add(b).multiplyScalar(0.5).toArray()));
    }
  }
  return parts;
}
