import type { City, Point, Road } from '../geo/types';
import { metres } from '../geo/roadWidths';
import { buildingIndex } from '../game/spatialIndex';
import { collides } from '../game/physics';
import { roadSurface, paintableSurface } from '../geo/surfaces';
export interface Strip {
  point: Point; tx: number; tz: number; length: number; width: number;
  kind?: 'lane'|'crossing'|'stop'|'yield';
  corners?: Point[];
  kerbHeight?: number;
  ramps?: Point[];
}
export interface StreetProp { kind: 'lamp'|'signal'|'stop'|'yield'|'crossing'; point: Point; tx: number; tz: number; id: number; estimated: boolean }
export interface StreetPlan { markings: Strip[]; sidewalks: Strip[]; props: StreetProp[] }
interface Segment { road: Road; index: number; start: number; a: Point; b: Point; length: number; tx: number; tz: number }
const oneWay = (t: Record<string,string>) => ['yes','1','-1','true'].includes(t.oneway) || (t.junction==='roundabout' && t.oneway!=='no');

/** Offset polyline joins share the same endpoints; clamp sharp mitres. */
function offsetPoint(road: Road, index: number, offset: number): Point {
  const p=road.points[index];
  const normal=(a:Point,b:Point):Point=>{const d=Math.hypot(b[0]-a[0],b[1]-a[1]);return d>0.001?[-(b[1]-a[1])/d,(b[0]-a[0])/d]:[0,0];};
  const before=index>0?normal(road.points[index-1],p):normal(p,road.points[index+1]);
  const after=index<road.points.length-1?normal(p,road.points[index+1]):before;
  const nx=before[0]+after[0],nz=before[1]+after[1],den=nx*after[0]+nz*after[1];
  if(den<0.25)return [p[0]+after[0]*offset,p[1]+after[1]*offset];
  return [p[0]+nx*offset/den,p[1]+nz*offset/den];
}
export function streetPlan(city: City): StreetPlan {
  const plan:StreetPlan={markings:[],sidewalks:[],props:[]};
  if(!city.streetDetails) return plan;
  const tags=city.streetDetails.roads;
  const segments:Segment[]=[];
  const grid=new Map<string,Segment[]>();
  const cell=40;
  for(const road of city.roads.filter(r=>r.drivable)) {
    let start=0;
    for(let i=1;i<road.points.length;i++) {
      const a=road.points[i-1],b=road.points[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      if(length<0.01) continue;
      const s={road,index:i-1,start,a,b,length,tx:(b[0]-a[0])/length,tz:(b[1]-a[1])/length};segments.push(s);start+=length;
      const pad=road.width/2+8;
      for(let x=Math.floor((Math.min(a[0],b[0])-pad)/cell);x<=Math.floor((Math.max(a[0],b[0])+pad)/cell);x++)
        for(let z=Math.floor((Math.min(a[1],b[1])-pad)/cell);z<=Math.floor((Math.max(a[1],b[1])+pad)/cell);z++) {
          const key=`${x},${z}`,list=grid.get(key)??[];list.push(s);grid.set(key,list);
        }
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
    if(p[0]-radius<city.bounds[0] || p[0]+radius>city.bounds[2] || p[1]-radius<city.bounds[1] || p[1]+radius>city.bounds[3])return false;
    if(collides(p[0],p[1],buildings.query([p[0]-radius,p[1]-radius,p[0]+radius,p[1]+radius]),radius))return false;
    return !nearby(p).some(s=>s.road!==road && projection(p,s).distance<s.road.width/2+radius);
  };
  const at=(s:Segment,d:number,side=0):Point=>[s.a[0]+s.tx*d-s.tz*side,s.a[1]+s.tz*d+s.tx*side];
  const mapped=city.streetDetails.nodes.map(node=>({node,near:nearby(node.point).map(s=>({s,...projection(node.point,s)})).sort((a,b)=>a.distance-b.distance)[0]}));
  const crossings=new Map<number,Point[]>();
  for(const {node,near} of mapped) if(near && near.distance<near.s.road.width/2+2 && node.tags.highway==='crossing') {
    const list=crossings.get(near.s.road.id)??[];list.push(near.point);crossings.set(near.s.road.id,list);
  }
  const lamps:Point[]=city.streetDetails.nodes.filter(n=>n.tags.highway==='street_lamp').map(n=>n.point);
  for(const s of segments) {
    const t=tags[s.road.id]??{};
    const explicitLanes=/^[1-8]$/.test(t.lanes??'')?Number(t.lanes):undefined;
    const lanes=explicitLanes??(oneWay(t)?1:2);
    const marked=paintableSurface(roadSurface(city,s.road)) && t.lane_markings!=='no' && lanes>1 && s.road.width/lanes>=2.4 &&
      (t.lane_markings==='yes' || ['primary','secondary','tertiary','residential','unclassified','trunk','motorway','primary_link','secondary_link','motorway_link','trunk_link'].includes(s.road.highway??''));
    const roadCrossings=crossings.get(s.road.id)??[];
    if(marked) for(let lane=1;lane<lanes;lane++) {
      const side=-s.road.width/2+s.road.width*lane/lanes;
      // A three-metre dash every eight metres, continuous through OSM vertices.
      for(let cycle=Math.floor(s.start/8)*8;cycle<s.start+s.length;cycle+=8) {
        const from=Math.max(s.start,cycle+2),to=Math.min(s.start+s.length,cycle+5);
        if(to-from<0.01)continue;
        const p=at(s,(from+to)/2-s.start,side);
        if(clear(p,(to-from)/2+0.15,s.road) && !roadCrossings.some(c=>Math.hypot(c[0]-p[0],c[1]-p[1])<s.road.width/2+3))
          plan.markings.push({point:p,tx:s.tx,tz:s.tz,length:to-from,width:0.13,kind:'lane'});
      }
    }
    if(s.road.bridge)continue;
    for(const side of [-1,1]) {
      const sideName=side===1?'right':'left';
      const specific=t[`sidewalk:${sideName}`]??t['sidewalk:both'];
      const hasSidewalk=specific==='yes' || (!specific && ['both','yes',sideName].includes(t.sidewalk));
      if(!hasSidewalk)continue;
      const width=Math.min(6,metres(t[`sidewalk:${sideName}:width`])??metres(t['sidewalk:both:width'])??metres(t['sidewalk:width'])??1.6);
      const heightTag=t[`sidewalk:${sideName}:kerb:height`]??t['kerb:height'];
      const kerbHeight=heightTag==='0'?0:Math.min(0.3,metres(heightTag)??0.14);
      const inner=side*(s.road.width/2+0.05),outer=inner+side*width;
      const ia=offsetPoint(s.road,s.index,inner),ib=offsetPoint(s.road,s.index+1,inner);
      const oa=offsetPoint(s.road,s.index,outer),ob=offsetPoint(s.road,s.index+1,outer);
      const lerp=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
      // Sub-metre panels near crossings keep dropped kerbs smooth.
      const ramps=roadCrossings.filter(p=>projection(p,s).distance<4);
      const count=Math.ceil(s.length/(ramps.length?1:4));
      for(let j=0;j<count;j++) {
        const a=lerp(ia,ib,j/count),b=lerp(ia,ib,(j+1)/count),c=lerp(oa,ob,(j+1)/count),d=lerp(oa,ob,j/count);
        const corners=side===1?[a,b,c,d]:[d,c,b,a];
        const p:Point=[(a[0]+b[0]+c[0]+d[0])/4,(a[1]+b[1]+c[1]+d[1])/4];
        // Sample the complete panel, not just its centre, before placing it.
        let free=true;
        for(let u=0;u<=4&&free;u++)for(let v=0;v<=Math.ceil(width);v++) {
          if(!clear(lerp(lerp(a,b,u/4),lerp(d,c,u/4),v/Math.ceil(width)),0.04,s.road)){free=false;break;}
        }
        if(free)plan.sidewalks.push({point:p,tx:s.tx,tz:s.tz,length:s.length/count,width,corners,kerbHeight,ramps});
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
  for(const {node,near} of mapped) {
    if(node.tags.highway==='street_lamp') {
      if(clear(node.point,0.15,near?.s.road))plan.props.push({kind:'lamp',point:node.point,tx:near?.s.tx??1,tz:near?.s.tz??0,id:node.id,estimated:false});
      continue;
    }
    if(!near || near.distance>near.s.road.width/2+2)continue;
    const {s,point}=near;
    const marked=node.tags.highway==='crossing' && node.tags.crossing!=='unmarked' && node.tags.crossing!=='no' && node.tags['crossing:markings']!=='no';
    if(marked) {
      for(let side=-s.road.width/2+0.6;side<s.road.width/2-0.3;side+=0.9)
        plan.markings.push({point:[point[0]-s.tz*side,point[1]+s.tx*side],tx:s.tx,tz:s.tz,length:2.8,width:0.45,kind:'crossing'});
      for(const direction of [-1,1]) {
        const tx=s.tx*direction,tz=s.tz*direction;
        const p:Point=[point[0]-tz*(s.road.width/2+0.65)-tx*2,point[1]+tx*(s.road.width/2+0.65)-tz*2];
        if(clear(p,0.25,s.road))plan.props.push({kind:'crossing',point:p,tx,tz,id:node.id,estimated:true});
      }
    }
    const kind=node.tags.highway==='stop'?'stop':node.tags.highway==='give_way'?'yield':
      node.tags.highway==='traffic_signals' || node.tags.crossing==='traffic_signals' ? 'signal':undefined;
    if(!kind)continue;
    const direction=(node.tags.direction==='backward' || tags[s.road.id]?.oneway==='-1')?-1:1;
    const tx=s.tx*direction,tz=s.tz*direction;
    if(kind==='stop'||kind==='yield') {
      const width=s.road.width*(oneWay(tags[s.road.id]??{})?1:0.5)-0.3;
      const side=oneWay(tags[s.road.id]??{})?0:s.road.width/4;
      const p:Point=[point[0]-tx*1.6-tz*side,point[1]-tz*1.6+tx*side];
      if(clear(p,0.3,s.road)) {
        if(kind==='stop')plan.markings.push({point:p,tx:-tz,tz:tx,length:width,width:0.4,kind:'stop'});
        else for(let d=-width/2+0.3;d<width/2;d+=0.7)
          plan.markings.push({point:[p[0]-tz*d,p[1]+tx*d],tx,tz,length:0.65,width:0.5,kind:'yield'});
      }
    }
    const p:Point=[point[0]-tz*(s.road.width/2+0.65)-tx*1.5,point[1]+tx*(s.road.width/2+0.65)-tz*1.5];
    if(clear(p,0.25,s.road))plan.props.push({kind,point:p,tx,tz,id:node.id,estimated:false});
  }
  return plan;
}
