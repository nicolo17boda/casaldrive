import { projectRoad } from '../geo/roadElevation';
import { parkingWidth } from '../geo/roadWidths';
import type { StreetNode } from '../geo/streetDetails';
import { paintableSurface, roadSurface } from '../geo/surfaces';
import type { City, Point, Road } from '../geo/types';
import type { StreetPlan } from './streetPlan';

type Control = {node: StreetNode; along: number};
type Clear = (p:Point,radius:number,road?:Road)=>boolean;

/** Walk backwards along the actual polyline, including short segments at the mouth.
 * The tangent always points towards the circulating lane. */
function approach(road:Road,forward:boolean,distance:number) {
  const step=forward?-1:1;
  for(let i=forward?road.points.length-1:0;road.points[i+step];i+=step) {
    const a=road.points[i],b=road.points[i+step];
    const length=Math.hypot(a[0]-b[0],a[1]-b[1]);
    if(length<0.001)continue;
    if(distance>length){distance-=length;continue;}
    const tx=(a[0]-b[0])/length,tz=(a[1]-b[1])/length;
    const at=(side:number):Point=>[a[0]-tx*distance-tz*side,a[1]-tz*distance+tx*side];
    return {tx,tz,at};
  }
}

/** Infer priority only for incoming public approaches to a resolved ring.
 * Mapped controls take precedence. Return consumed yield nodes so the
 * ordinary sign pass cannot place a second sign on the opposite side. */
export function roundaboutEntries(
  city:City, plan:StreetPlan, joins:(r:Road,p:Point)=>boolean,
  mapped: {node:StreetNode;near?:{s:{road:Road};distance:number}}[], clear:Clear,
) {
  const consumed=new Set<number>();
  const controls=new Map<Road,Control[]>();
  const atJunction=new Map<string,StreetNode[]>();
  const key=([x,z]:Point)=>x+','+z;
  for(const {node,near} of mapped) {
    if(!near || near.distance>1.5 || node.tags.highway==='street_lamp')continue;
    const road=near.s.road,list=controls.get(road)??[];
    // A shared endpoint can project equally well onto the circulating lane.
    // Resolve those ties against the incoming arm, independent of way order.
    if(city.streetDetails!.roads[road.id]?.junction==='roundabout') {
      const group=atJunction.get(key(node.point))??[];
      group.push(node);
      atJunction.set(key(node.point),group);
    }
    list.push({node,along:projectRoad(road,...node.point).along});
    controls.set(road,list);
  }
  for(const road of city.roads) {
    if(!road.drivable || road.bridge || road.points.length<2)continue;
    const tags=city.streetDetails!.roads[road.id]??{};
    const reverse=tags.oneway==='-1';
    const single=reverse || ['yes','true','1'].includes(tags.oneway);
    for(const forward of [true,false]) {
      if(single && forward===reverse)continue;
      const end=forward?road.points.at(-1)!:road.points[0];
      if(!joins(road,end))continue;
      const {total}=projectRoad(road,...end);
      const local=(controls.get(road)??[]).map(({node,along})=>({node,d:forward?total-along:along}))
        .filter(({d})=>d<=16 && d<=total && (!joins(road,forward?road.points[0]:road.points.at(-1)!) || d<=total/2));
      for(const node of atJunction.get(key(end))??[])local.push({node,d:0});
      const relevant=local.filter(({node})=>{
        const dir=node.tags['traffic_signals:direction']??node.tags.direction;
        return !dir || dir===(forward?'forward':'backward');
      });
      if(relevant.some(({node:{tags:t}})=>t.highway==='stop' || t.highway==='traffic_signals' ||
        t.crossing==='traffic_signals'))continue;
      const source=relevant.find(({node})=>node.tags.highway==='give_way' && !consumed.has(node.id));
      if(!source && (road.highway==='service' || ['private','no'].includes(tags.access) ||
        local.some(({node})=>node.tags.highway==='give_way')))continue;

      const left=parkingWidth(tags,forward?'left':'right');
      const right=parkingWidth(tags,forward?'right':'left');
      const width=(road.width-left-right)/(single?1:2);
      if(width<1.6)continue;
      const centre=road.width/2-right-width/2;
      const paint=tags.lane_markings!=='no' && paintableSurface(roadSurface(city,road));
      const count=Math.max(2,Math.floor((width-0.4)/0.7));
      const pitch=(width-0.4)/count;
      const start=Math.max(3,source?.d??0);
      // Leave space for zebras, the circulating carriageway and the road edges.
      for(let d=start;d<=Math.min(total-0.4,start+9);d+=0.25) {
        const pose=approach(road,forward,d);
        if(!pose)break;
        const {tx,tz,at}=pose;
        if(local.some(c=>c.node.tags.highway==='crossing' && Math.abs(c.d-d)<2.1))continue;
        const points=Array.from({length:count},(_,i)=>at(centre+(i-(count-1)/2)*pitch));
        if(!points.every(p=>clear(p,0.44,road)))continue;
        const pole=at(road.width/2+0.65);
        const canPlace=clear(pole,0.25) && !plan.props.some(p=>Math.hypot(p.point[0]-pole[0],p.point[1]-pole[1])<0.8);
        if(!canPlace && d<Math.min(total-0.65,start+2))continue;
        if(!paint && !canPlace)continue;
        if(canPlace)plan.props.push({kind:'yield',roundabout:true,point:pole,tx,tz,
          id:source?.node.id??road.id,estimated:!source});
        if(paint)for(const point of points)plan.markings.push({kind:'yield',roundabout:true,
          point,tx,tz,length:0.65,width:Math.min(0.5,pitch*0.76)});
        if(source)consumed.add(source.node.id);
        break;
      }
    }
  }
  return consumed;
}
