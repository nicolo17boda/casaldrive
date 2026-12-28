import { planBridgeSides } from './bridgeSides';
import { openPassages } from './passages';
import { project } from './coordinates';
import { tunnelWays } from './tunnelWays';
import { roadWidth } from './roadWidths';
import { bridgeHeight } from './roadElevation';
import { terrainHeight } from './terrain';
import type { City, Point, Road } from './types';

export function restoreTunnels(city:City) {
  const roads=city.roads.slice(),ids=new Set(roads.map(r=>r.id));
  const vertices=new Set(roads.flatMap(r=>r.points.map(p=>p.join())));
  const tags={...city.streetDetails?.roads};
  for(const way of tunnelWays) {
    const {id,tags:t}=way,points=way.coords.map(([lon,lat])=>project(lon,lat,city.origin));
    if(ids.has(id)||!vertices.has(points[0].join())||!vertices.has(points.at(-1)!.join()))continue;
    roads.push({id,points,name:t.name??t.highway,highway:t.highway,surface:t.surface,
      drivable:true,tunnel:true,...roadWidth(t)});
    tags[id]=t;
  }
  return {...city,roads,streetDetails:city.streetDetails&&{...city.streetDetails,roads:tags}};
}

export function crossings(roads:Road[]) {
  const segments=roads.flatMap(r=>r.points.slice(1).map((b,i)=>({r,a:r.points[i],b})));
  const hits=new Map<string,{upper:Road;lower:Road;point:Point}>();
  for(const s of segments) {
    if(!s.r.bridge&&!s.r.tunnel)continue;
    const [x,z]=s.a,[u,v]=s.b,dx=u-x,dz=v-z;
    for(const o of segments) {
      if(o.r.bridge||o.r.tunnel&&s.r.tunnel)continue;
      const [a,b]=o.a,[c,d]=o.b;
      if(Math.max(a,c)<Math.min(x,u)||Math.min(a,c)>Math.max(x,u)||
         Math.max(b,d)<Math.min(z,v)||Math.min(b,d)>Math.max(z,v))continue;
      const det=dx*(d-b)-dz*(c-a);
      if(!det)continue;
      const t=((a-x)*(d-b)-(b-z)*(c-a))/det,q=((a-x)*dz-(b-z)*dx)/det;
      if(t<0||t>1||q<0||q>1)continue;
      // Exact shared OSM vertices are connections, not overpasses.
      if(Math.min(t,1-t)<1e-8&&Math.min(q,1-q)<1e-8)continue;
      const point:Point=[x+t*dx,z+t*dz];
      const [upper,lower]=s.r.bridge?[s.r,o.r]:[o.r,s.r];
      hits.set([upper.id,lower.id,...point.map(n=>n.toFixed(3))].join(),{upper,lower,point});
    }
  }
  return [...hits.values()];
}

type Vertex={point:Point;rise:number;links:[Vertex,number][];original:boolean};
const distance=([x,z]:Point,[a,b]:Point)=>Math.hypot(x-a,z-b);

/** Model clearance in local metres. OSM layer and legal maxheight are not elevations.
 * Spread each crest along connected streets, never across a geometric crossing. */
export function prepareGrades(input:City):City {
  const city=restoreTunnels(input);
  const nodes=new Map<string,Vertex>(),paths=new Map<Road,Vertex[]>();
  function vertex(point:Point,original:boolean):Vertex {
    const node:Vertex={point,original,rise:0,links:[]};
    if(!original)return node;
    const key=point.join(),shared=nodes.get(key);
    if(shared)return shared;
    nodes.set(key,node);return node;
  }
  for(const road of city.roads) {
    const path=[vertex(road.points[0],true)];
    for(let i=1;i<road.points.length;i++) {
      const a=road.points[i-1],b=road.points[i],n=Math.max(1,Math.max(road.bridge?2:1,Math.ceil(distance(a,b)/5)));
      for(let j=1;j<=n;j++) {
        const p=path.at(-1)!,q=j===n?vertex(b,true):
          vertex([a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n],false);
        const cost=distance(p.point,q.point)*0.06;
        p.links.push([q,cost]);q.links.push([p,cost]);path.push(q);
      }
    }
    paths.set(road,path);
  }
  const queue:Vertex[]=[];
  function raise(node:Vertex,h:number) {
    if(h>node.rise+1e-7){node.rise=h;queue.push(node);}
  }
  for(const [road,path] of paths)if(road.bridge) {
    // A gentle crest over water or unmapped obstacles. Keep the higher
    // abutment chord over valleys and taper to zero at both ends.
    const length=path.reduce((sum,p,i)=>i?sum+distance(path[i-1].point,p.point):0,0);
    let along=0;
    for(const [i,p] of path.entries()) {
      if(i)along+=distance(path[i-1].point,p.point);
      const crest=Math.min(0.9,length*0.012)*Math.sin(Math.PI*along/(length||1));
      raise(p,Math.max(crest,bridgeHeight(city,road,...p.point)-terrainHeight(city,...p.point)));
    }
  }
  for(const {upper,lower,point} of crossings(city.roads)) {
    for(const p of paths.get(upper)!)if(upper.bridge||distance(p.point,point)<lower.width/2+8)
      raise(p,5.6);
  }
  for(let i=0;i<queue.length;i++) {
    const p=queue[i];
    for(const [q,cost] of p.links)raise(q,p.rise-cost);
  }

  // Keep the original ground footprint outside the ramps and preserve all junctions.
  const roads:Road[]=[];
  let synthetic=Math.min(0,...city.roads.map(r=>r.id));
  for(const [road,path] of paths) {
    if(!road.bridge&&!path.some(p=>p.rise)){roads.push(road);continue;}
    const active=(i:number)=>!!(road.bridge||path[i].rise||path[i+1].rise);
    for(let start=0;start<path.length-1;) {
      const elevated=active(start);
      let end=start+1;
      while(end<path.length-1&&active(end)===elevated)end++;
      const part=path.slice(start,end+1).filter((p,i)=>elevated||p.original||!i||i===end-start);
      const id=start?--synthetic:road.id;
      if(start&&city.streetDetails?.roads[road.id])city.streetDetails.roads[id]=city.streetDetails.roads[road.id];
      roads.push({...road,id,sourceId:road.id,points:part.map(p=>p.point),
        ...(elevated?{bridge:true,approach:!road.bridge,lift:part.map(p=>p.rise)}:{})});
      start=end;
    }
  }
  return planBridgeSides(openPassages({...city,roads}));
}
