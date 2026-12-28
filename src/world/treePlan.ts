import type { City, Point } from '../geo/types';
import { terrainHeight } from '../geo/terrain';
import { inside } from '../game/collision';
import { collides } from '../game/physics';
import { buildingIndex } from '../game/spatialIndex';
import type { StreetPlan } from './streetPlan';

export interface Tree {
  x:number; y:number; z:number; height:number; radius:number; rotation:number;
  source:'row'|'park'|'wood'; id:number;
}

function random(seed:number) {
  let n=seed>>>0;
  return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};
}

function nearSegment(x:number,z:number,[a,b]:Point,[c,d]:Point,r:number) {
  const dx=c-a,dz=d-b;
  const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
  return (x-a-t*dx)**2+(z-b-t*dz)**2<r*r;
}

function bounds(points:Point[],pad=0):City['bounds'] {
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const [x,z] of points) {
    left=Math.min(left,x);top=Math.min(top,z);right=Math.max(right,x);bottom=Math.max(bottom,z);
  }
  return [left-pad,top-pad,right+pad,bottom+pad];
}

/** Mapped row axes have priority over illustrative planting in parks and woods.
 * Run once, after street planning, so kerb ramps, lamps and signs are known. */
export function treePlan(city:City,streets:StreetPlan):Tree[] {
  const trees:Tree[]=[];
  if(!city.treeRows?.length && !city.areas.some(a=>a.vegetation))return trees;
  const [west,north,east,south]=city.bounds;
  const buildings=buildingIndex(city.buildings);
  type Obstacle=(x:number,z:number)=>boolean;
  const grid=new Map<number,Obstacle[]>();
  const cell=(x:number)=>Math.floor(x/32);
  const register=([l,t,r,b]:City['bounds'],blocked:Obstacle)=>{
    for(let i=cell(Math.max(west,l));i<=cell(Math.min(east,r));i++)
      for(let j=cell(Math.max(north,t));j<=cell(Math.min(south,b));j++) {
        const key=i*65536+j,list=grid.get(key)??[];
        list.push(blocked);grid.set(key,list);
      }
  };
  const reserve=([a,b]:Point,r:number)=>register([a-r,b-r,a+r,b+r],(x,z)=>(x-a)**2+(z-b)**2<r*r);
  for(const road of city.roads) {
    const radius=road.width/2+(road.drivable?1.1:0.6);
    for(let i=1;i<road.points.length;i++) {
      const a=road.points[i-1],b=road.points[i];
      register(bounds([a,b],radius),(x,z)=>nearSegment(x,z,a,b,radius));
    }
  }
  for(const panel of streets.sidewalks) {
    const p=panel.corners;
    if(p)register(bounds(p,0.5),(x,z)=>inside(x,z,p)||p.some((a,i)=>nearSegment(x,z,a,p[(i+1)%p.length],0.5)));
  }
  for(const prop of streets.props)reserve(prop.point,prop.kind==='signal'?5:3);
  for(const area of city.areas)if(area.kind!=='green') {
    register(bounds(area.points),(x,z)=>inside(x,z,area.points) && !area.holes?.some(h=>inside(x,z,h)));
  }
  reserve([city.spawn.x,city.spawn.z],5);
  function plant(x:number,z:number,source:Tree['source'],id:number,seed:number) {
    if(x<west || z<north || x>east || z>south)return;
    if(grid.get(cell(x)*65536+cell(z))?.some(blocked=>blocked(x,z)))return;
    const rng=random(seed);
    const height=(source==='wood'?9:7)+rng()*4.5;
    const radius=height*(0.21+rng()*0.1);
    if(collides(x,z,buildings.query([x-radius,z-radius,x+radius,z+radius]),radius))return;
    trees.push({x,y:terrainHeight(city,x,z),z,height,radius,rotation:rng()*Math.PI*2,source,id});
    reserve([x,z],Math.max(4.5,radius*1.6));
  }
  for(const {points,id} of city.treeRows??[]) {
    let length=0;
    for(let i=1;i<points.length;i++)length+=Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]);
    const count=Math.max(1,Math.round(length/8)),step=length/count;
    if(!step)continue;
    let distance=step/2;
    const rng=random(id);
    for(let i=1;i<points.length;i++) {
      const [x,z]=points[i-1],dx=points[i][0]-x,dz=points[i][1]-z,len=Math.hypot(dx,dz);
      while(distance<len) {
        plant(x+dx*distance/len,z+dz*distance/len,'row',id,rng()*4294967296);
        distance+=step;
      }
      distance-=len;
    }
  }
  for(const area of city.areas) {
    if(!area.vegetation || area.kind!=='green')continue;
    const [l,t,r,b]=bounds(area.points),rng=random(area.id);
    const step=area.vegetation==='wood'?15:21;
    for(let u=Math.max(west,l);u<Math.min(east,r);u+=step)
      for(let v=Math.max(north,t);v<Math.min(south,b);v+=step) {
        const x=u+step*(0.06+0.88*rng()),z=v+step*(0.06+0.88*rng());
        const seed=rng()*4294967296;
        if(!inside(x,z,area.points)||area.holes?.some(h=>inside(x,z,h)))continue;
        plant(x,z,area.vegetation,area.id,seed);
      }
  }
  return trees;
}
