import { vehicleCollides } from '../game/collision';
import { buildingIndex } from '../game/spatialIndex';
import { Vector2, CurvePath, LineCurve, QuadraticBezierCurve } from 'three';
import type { City, Point, Road } from '../geo/types';
import { parkingWidth } from '../geo/roadWidths';
import type { StreetPlan, StreetProp } from './streetPlan';

type Edge={from:string;to:string;a:Vector2;b:Vector2;length:number;road:Road;speed:number};
export interface RouteSample { x:number; z:number; yaw:number; speed:number }
export interface TrafficRoute {
  points:RouteSample[]; step:number; length:number; roads:number[];
  controls:{at:number;prop:StreetProp}[];
  turns:{at:number;side:1|-1}[];
  local:boolean;
}
const key=(p:Point)=>p.map(n=>n.toFixed(2)).join(',');
export function laneGraph(city:City,localSquare=false) {
  const graph=new Map<string,Edge[]>();
  for(const road of city.roads) {
    const tags=city.streetDetails?.roads[road.id]??{};
    // Local arrivals circulate only within the square. Through traffic
    // must not use destination-only approaches to shorten a route.
    if(localSquare && road.name!=='Piazza Castello')continue;
    if(!road.drivable || road.bridge || !['residential','unclassified','primary','secondary','tertiary'].includes(road.highway??'') ||
      [tags.access,tags.vehicle,tags.motor_vehicle,tags.motorcar].some(v=>v==='no' || v==='private' || (!localSquare && v==='destination')))continue;
    const one=['yes','1','-1','true'].includes(tags.oneway) || (tags.junction==='roundabout' && tags.oneway!=='no');
    const left=parkingWidth(tags,'left'),right=parkingWidth(tags,'right'),moving=road.width-left-right;
    if(moving<(one?3:5.2))continue;
    const speed=Math.min(Number(tags.maxspeed)||35,localSquare?20:38,road.highway==='residential'?25:38)/3.6;
    for(let i=1;i<road.points.length;i++)for(const sign of [1,-1]) {
      if(one && sign!==(tags.oneway==='-1'?-1:1))continue;
      const start=road.points[sign>0?i-1:i],end=road.points[sign>0?i:i-1];
      const from=key(start),to=key(end),a=new Vector2(...start),b=new Vector2(...end);
      const length=a.distanceTo(b);
      if(length<0.05)continue;
      const offset=sign*(left-right)/2+(one?0:Math.min(1.75,moving/4));
      const normal=new Vector2(a.y-b.y,b.x-a.x).multiplyScalar(offset/length);
      const edges=graph.get(from)??[];
      edges.push({from,to,a:a.add(normal),b:b.add(normal),length,road,speed});
      graph.set(from,edges);
    }
  }
  return graph;
}

// Bounded shortest return path. Never join roads merely because they cross on screen.
function circuit(first:Edge,graph:Map<string,Edge[]>) {
  const costs=new Map([[first.to,0]]),parents=new Map<string,Edge>();
  const open=new Set([first.to]);
  while(open.size && parents.size<500) {
    let node='',best=Infinity;
    for(const n of open)if(costs.get(n)!<best){node=n;best=costs.get(n)!;}
    open.delete(node);
    if(node===first.from) {
      const result:Edge[]=[];
      while(node!==first.to) {
        const e=parents.get(node)!;
        result.push(e);node=e.from;
      }
      return [first,...result.reverse()];
    }
    for(const e of graph.get(node)??[]) {
      if(node===first.to && e.to===first.from)continue;
      const cost=best+e.length;
      if(cost>1800 || cost>=(costs.get(e.to)??Infinity))continue;
      costs.set(e.to,cost);parents.set(e.to,e);open.add(e.to);
    }
  }
}

function smooth(edges:Edge[],signs:StreetProp[],city:City,local:boolean):TrafficRoute|undefined {
  const path=new CurvePath<Vector2>(),limits:number[]=[];
  const ends=edges.map(e=>{
    const f=Math.min(0.42,5/e.length);
    return [e.a.clone().lerp(e.b,f),e.b.clone().lerp(e.a,f)];
  });
  for(const [i,e] of edges.entries()) {
    const j=(i+1)%edges.length,next=edges[j];
    const d=e.b.clone().sub(e.a).normalize(),t=next.b.clone().sub(next.a).normalize();
    if(d.dot(t)<-0.65)return;
    const [a,b]=ends[i],c=ends[j][0];
    const corner=e.b.clone().lerp(next.a,0.5);
    // Intersect offset lane tangents, limiting the miter on tight turns.
    if(Math.abs(d.cross(t))>0.08) {
      const u=next.a.clone().sub(e.b).cross(t)/d.cross(t);
      if(Math.abs(u)<4)corner.copy(e.b).addScaledVector(d,u);
    }
    if(c.clone().sub(b).dot(d.clone().add(t))<0)return;
    path.add(new LineCurve(a,b));
    path.add(new QuadraticBezierCurve(b,corner,c));
    limits.push(e.speed);
  }
  const length=path.getLength();
  if(length<270)return;
  const count=Math.ceil(length/1.5),step=length/count,arc=path.getCurveLengths();
  let edge=0;
  const points:RouteSample[]=Array.from({length:count},(_,i)=>{
    while(i*step>arc[edge*2+1])edge++;
    const p=path.getPoint(i/count);
    return {x:p.x,z:p.y,yaw:0,speed:limits[edge]};
  });
  for(let i=0;i<count;i++) {
    const a=points[(i+count-1)%count],b=points[(i+1)%count];
    points[i].yaw=Math.atan2(a.x-b.x,a.z-b.z);
  }
  for(let i=0;i<count;i++) {
    const angle=points[(i+1)%count].yaw-points[i].yaw;
    const turn=Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)));
    if(turn>1.3)return;
    points[i].speed=Math.min(points[i].speed,Math.sqrt(2.6*step/Math.max(0.01,turn)));
  }
  const turns:TrafficRoute['turns']=[];
  for(const [i,e] of edges.entries()) {
    const next=edges[(i+1)%edges.length];
    if(next.road.id===e.road.id)continue;
    const ring=(r:Road)=>city.streetDetails?.roads[r.id]?.junction==='roundabout';
    if(ring(next.road))continue;
    const a=e.b.clone().sub(e.a).normalize(),b=next.b.clone().sub(next.a).normalize();
    const angle=Math.atan2(a.cross(b),a.dot(b));
    if(ring(e.road) || Math.abs(angle)>Math.PI/5)
      turns.push({at:(arc[2*i]+arc[2*i+1])/2,side:ring(e.road)||angle>0?1:-1});
  }
  const controls:TrafficRoute['controls']=[];
  for(const prop of signs) {
    let best=Infinity,at=-1;
    for(const [i,p] of points.entries()) {
      const dx=prop.point[0]-p.x,dz=prop.point[1]-p.z;
      if(Math.abs(dx)>9 || Math.abs(dz)>9)continue;
      const side=dz*prop.tx-dx*prop.tz;
      if(side<0.5 || side>6.5 || -Math.sin(p.yaw)*prop.tx-Math.cos(p.yaw)*prop.tz<0.78)continue;
      const along=dx*prop.tx+dz*prop.tz;
      if(Math.abs(along)>2)continue;
      const score=Math.abs(along)+0.1*side;
      if(score<best){best=score;at=(i*step+along-3.4+length)%length;}
    }
    if(at>=0)controls.push({at,prop});
  }
  return {length,points,controls,turns,local,step,roads:edges.map(e=>e.road.id)};
}

export function trafficRoutes(city:City,layout:StreetPlan) {
  if(!city.real || !city.streetDetails)return [];
  const index=buildingIndex(city.buildings);
  const graph=laneGraph(city),routes:TrafficRoute[]=[],used=new Set<string>();
  const signs=layout.props.filter(p=>['signal','stop','yield'].includes(p.kind));
  const square=laneGraph(city,true);
  const localStart=[...square.values()].flat().find(e=>e.road.id===53775142);
  const seeds=[...graph.values()].flat().filter(e=>e.length>18);
  const score=(e:Edge)=>Math.hypot(e.a.x-city.spawn.x,e.a.y-city.spawn.z)-Math.min(100,e.length);
  const signals=signs.filter(p=>p.kind==='signal');
  const rank=new Map(seeds.map(e=>[e,score(e)-(signals.some(p=>e.a.distanceToSquared(new Vector2(...p.point))<2500)?320:0)]));
  seeds.sort((a,b)=>rank.get(a)!-rank.get(b)!);
  const id=(e:Edge)=>e.from+'>'+e.to;
  const candidates=seeds.slice(0,400);
  if(localStart)candidates.unshift(localStart);
  for(const seed of candidates) {
    const local=seed===localStart;
    if(used.has(id(seed)))continue;
    const edges=circuit(seed,local?square:graph);
    if(!edges || edges.some(e=>used.has(id(e))))continue;
    const route=smooth(edges,signs,city,local);
    if(!route || route.points.some(({x,z,yaw})=>
      vehicleCollides(x,z,yaw,index.query([x-3,z-3,x+3,z+3]),city.bounds)))continue;
    routes.push(route);
    edges.forEach(e=>used.add(id(e)));
    if(routes.length===16)break;
  }
  return routes;
}
