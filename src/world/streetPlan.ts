import type { City, Point, Road } from '../geo/types';
import { buildingIndex } from '../game/spatialIndex';
import { collides } from '../game/physics';
export interface Strip { point: Point; tx: number; tz: number; length: number; width: number }
export interface StreetProp { kind: 'lamp'|'signal'|'stop'|'yield'; point: Point; tx: number; tz: number; id: number; estimated: boolean }
export interface StreetPlan { markings: Strip[]; sidewalks: Strip[]; props: StreetProp[] }
interface Segment { road: Road; a: Point; b: Point; length: number; tx: number; tz: number }
export function streetPlan(city: City): StreetPlan {
  const plan:StreetPlan={markings:[],sidewalks:[],props:[]};
  if(!city.streetDetails) return plan;
  const tags=city.streetDetails.roads;
  const segments:Segment[]=[];
  const grid=new Map<string,Segment[]>();
  const cell=40;
  for(const road of city.roads.filter(r=>r.drivable)) for(let i=1;i<road.points.length;i++) {
    const a=road.points[i-1],b=road.points[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(length<0.01) continue;
    const s={road,a,b,length,tx:(b[0]-a[0])/length,tz:(b[1]-a[1])/length};segments.push(s);
    const pad=road.width/2+5;
    for(let x=Math.floor((Math.min(a[0],b[0])-pad)/cell);x<=Math.floor((Math.max(a[0],b[0])+pad)/cell);x++)
      for(let z=Math.floor((Math.min(a[1],b[1])-pad)/cell);z<=Math.floor((Math.max(a[1],b[1])+pad)/cell);z++) {
        const key=`${x},${z}`,list=grid.get(key)??[];list.push(s);grid.set(key,list);
      }
  }
  const nearby=(p:Point)=>grid.get(`${Math.floor(p[0]/cell)},${Math.floor(p[1]/cell)}`)??[];
  const projection=(p:Point,s:Segment)=>{
    const along=Math.max(0,Math.min(s.length,(p[0]-s.a[0])*s.tx+(p[1]-s.a[1])*s.tz));
    const point:Point=[s.a[0]+s.tx*along,s.a[1]+s.tz*along];
    return {point,distance:Math.hypot(p[0]-point[0],p[1]-point[1])};
  };
  const buildings=buildingIndex(city.buildings);
  const clear=(p:Point,radius:number,road?:Road)=> {
    if(p[0]<city.bounds[0] || p[0]>city.bounds[2] || p[1]<city.bounds[1] || p[1]>city.bounds[3])return false;
    if(collides(p[0],p[1],buildings.query([p[0]-radius,p[1]-radius,p[0]+radius,p[1]+radius]),radius))return false;
    return !nearby(p).some(s=>s.road!==road && projection(p,s).distance<s.road.width/2+radius);
  };
  const at=(s:Segment,d:number,side=0):Point=>[s.a[0]+s.tx*d-s.tz*side,s.a[1]+s.tz*d+s.tx*side];
  const lamps:Point[]=city.streetDetails.nodes.filter(n=>n.tags.highway==='street_lamp').map(n=>n.point);
  for(const s of segments) {
    const t=tags[s.road.id]??{};
    const twoWay=!['yes','1','-1'].includes(t.oneway) && t.junction!=='roundabout';
    const marked=t.lane_markings!=='no' && twoWay && s.road.width>=6 &&
      ['primary','secondary','tertiary','residential','unclassified'].includes(s.road.highway??'') && Number(t.lanes??2)>=2;
    if(marked) for(let d=9;d<s.length-9;d+=8) {
      const p=at(s,d);
      if(clear(p,2,s.road)) plan.markings.push({point:p,tx:s.tx,tz:s.tz,length:3,width:0.13});
    }
    if(s.road.bridge)continue;
    for(const side of [-1,1]) {
      const specific=t[side===1?'sidewalk:right':'sidewalk:left']??t['sidewalk:both'];
      const hasSidewalk=specific==='yes' || (!specific && ['both','yes',side===1?'right':'left'].includes(t.sidewalk));
      if(hasSidewalk) for(let d=9;d<s.length-9;d+=4) {
        const p=at(s,d,side*(s.road.width/2+0.85));
        if(clear(p,2.2,s.road))plan.sidewalks.push({point:p,tx:s.tx,tz:s.tz,length:4,width:1.6});
      }
    }
    if(t.lit==='yes' && s.length>45 && !['service','living_street'].includes(s.road.highway??'')) {
      for(let d=22;d<s.length-15;d+=55) {
        const p=at(s,d,s.road.width/2+1.5);
        if(clear(p,0.5,s.road) && !lamps.some(l=>Math.hypot(l[0]-p[0],l[1]-p[1])<28)) {
          lamps.push(p);plan.props.push({kind:'lamp',point:p,tx:s.tx,tz:s.tz,id:s.road.id,estimated:true});
        }
      }
    }
  }
  for(const node of city.streetDetails.nodes) {
    const candidates=nearby(node.point).map(s=>({s,...projection(node.point,s)})).sort((a,b)=>a.distance-b.distance);
    const near=candidates[0];
    if(node.tags.highway==='street_lamp') {
      if(clear(node.point,0.15,near?.s.road))plan.props.push({kind:'lamp',point:node.point,tx:near?.s.tx??1,tz:near?.s.tz??0,id:node.id,estimated:false});
      continue;
    }
    if(!near || near.distance>near.s.road.width/2+2)continue;
    const {s,point}=near;
    const marked=node.tags.highway==='crossing' && node.tags.crossing!=='unmarked' && node.tags['crossing:markings']!=='no';
    if(marked) for(let side=-s.road.width/2+0.6;side<s.road.width/2-0.3;side+=0.9)
      plan.markings.push({point:[point[0]-s.tz*side,point[1]+s.tx*side],tx:s.tx,tz:s.tz,length:2.8,width:0.45});
    const kind=node.tags.highway==='stop'?'stop':node.tags.highway==='give_way'?'yield':
      node.tags.highway==='traffic_signals' || node.tags.crossing==='traffic_signals' ? 'signal':undefined;
    if(!kind)continue;
    const direction=(node.tags.direction==='backward' || tags[s.road.id]?.oneway==='-1')?-1:1;
    const tx=s.tx*direction,tz=s.tz*direction;
    const p:Point=[point[0]-tz*(s.road.width/2+0.65)-tx*1.5,point[1]+tx*(s.road.width/2+0.65)-tz*1.5];
    if(clear(p,0.25,s.road))plan.props.push({kind,point:p,tx,tz,id:node.id,estimated:false});
  }
  return plan;
}
