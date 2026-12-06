import { BufferGeometry, Float32BufferAttribute, BoxGeometry, Vector3 } from 'three';
import type { City, Road } from '../geo/types';
import { bridgeHeight, bumpHeight, type RoadBump } from '../geo/roadElevation';
import { terrainHeight } from '../geo/terrain';
import { conformToTerrain } from './terrainGeometry';

function meshData(vertices:number[]) {
  const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new Float32BufferAttribute(vertices.flatMap((_,i)=>i%3===0?[vertices[i]/4,vertices[i+2]/4]:[]),2));
  g.computeVertexNormals();return g;
}
export function bridgeDeckGeometry(city:City,road:Road,extraWidth=0,offset=0.06) {
  const v:number[]=[];
  for(let i=1;i<road.points.length;i++) {
    const a=road.points[i-1],b=road.points[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(!len)continue;
    const nx=-(b[1]-a[1])/len*(road.width+extraWidth)/2,nz=(b[0]-a[0])/len*(road.width+extraWidth)/2;
    const points=[[a[0]+nx,a[1]+nz],[b[0]+nx,b[1]+nz],[b[0]-nx,b[1]-nz],[a[0]-nx,a[1]-nz]];
    for(const j of [0,1,2,0,2,3]){const [x,z]=points[j];v.push(x,bridgeHeight(city,road,x,z)+offset,z);}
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
  const beam=(a:Vector3,b:Vector3,width:number,height:number)=>{
    const direction=b.clone().sub(a),g=new BoxGeometry(width,height,direction.length());
    g.lookAt(direction);g.translate(...a.clone().add(b).multiplyScalar(0.5).toArray());return g;
  };
  for(let i=1;i<road.points.length;i++) {
    const a=road.points[i-1],b=road.points[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(!len)continue;
    for(const side of [-1,1]) {
      const nx=-(b[1]-a[1])/len*(road.width/2+0.25)*side,nz=(b[0]-a[0])/len*(road.width/2+0.25)*side;
      const start=new Vector3(a[0]+nx,bridgeHeight(city,road,...a),a[1]+nz),end=new Vector3(b[0]+nx,bridgeHeight(city,road,...b),b[1]+nz);
      concrete.push(beam(start.clone().add(new Vector3(0,-0.15,0)),end.clone().add(new Vector3(0,-0.15,0)),0.4,0.42));
      for(const h of [0.55,1.05])metal.push(beam(start.clone().add(new Vector3(0,h,0)),end.clone().add(new Vector3(0,h,0)),0.06,0.08));
      const count=Math.ceil(len/3);
      for(let j=0;j<=count;j++) {
        const p=start.clone().lerp(end,j/count);
        metal.push(new BoxGeometry(0.07,1.05,0.07).translate(p.x,p.y+0.55,p.z));
      }
    }
  }
  return {concrete,metal};
}
