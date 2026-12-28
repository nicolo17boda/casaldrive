import { piazzaParking } from './piazzaParking';
import { roundaboutEntries } from './roundaboutEntries';
import { bridgeHeight } from '../geo/roadElevation';
import { terrainHeight } from '../geo/terrain';
import { bridgeWalk, offsetPoint } from './roadOffsets';
import { roundabouts } from './roundabouts';
import { edgeLines } from './edgeLines';
import type { City, Point, Road } from '../geo/types';
import { metres, parkingWidth } from '../geo/roadWidths';
import { buildingIndex } from '../game/spatialIndex';
import { collides } from '../game/physics';
import { roadSurface, paintableSurface } from '../geo/surfaces';
export interface Strip {
  point: Point; tx: number; tz: number; length: number; width: number;
  kind?: 'parking'|'edge'|'lane'|'crossing'|'stop'|'yield';
  corners?: Point[];
  bridge?: Road;
  kerbHeight?: number;
  kerbOnly?: boolean;
  roundabout?: boolean;
  joinedStart?: boolean;
  joinedEnd?: boolean;
  ramps?: Point[];
}
export interface StreetProp { roundabout?: boolean; bridge?: Road; kind: 'lamp'|'signal'|'stop'|'yield'|'crossing'; point: Point; tx: number; tz: number; id: number; estimated: boolean; phase?: 0|1 }
export interface ParkingBay { point:Point; tx:number; tz:number; roadId:number; parallel:boolean }
export interface Crosswalk { id:number; point:Point; tx:number; tz:number; width:number; signal:boolean }
export interface StreetPlan { crosswalks?:Crosswalk[]; parking?: ParkingBay[]; markings: Strip[]; sidewalks: Strip[]; props: StreetProp[] }
interface Segment { road: Road; index: number; start: number; a: Point; b: Point; length: number; tx: number; tz: number }
const oneWay = (t: Record<string,string>) => ['yes','1','-1','true'].includes(t.oneway) || (t.junction==='roundabout' && t.oneway!=='no');

export function streetPlan(city: City): StreetPlan {
  const parking:ParkingBay[]=[];
  const plan:StreetPlan={markings:[],sidewalks:[],props:[]};
  if(!city.streetDetails) return plan;
  const tags=city.streetDetails.roads;
  const {rings,joins}=roundabouts(city);
  const islandJoints=new Map<string,Strip>();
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
  const clear=(p:Point,radius:number,road?:Road,island=false)=> {
    if(p[0]-radius<city.bounds[0] || p[0]+radius>city.bounds[2] || p[1]-radius<city.bounds[1] || p[1]+radius>city.bounds[3])return false;
    if(collides(p[0],p[1],buildings.query([p[0]-radius,p[1]-radius,p[0]+radius,p[1]+radius]),radius))return false;
    const ring=road && rings.get(road);
    return !nearby(p).some(s=>{
      if(s.road===road || ring?.starts.has(s.road) || (island && ring?.approaches.has(s.road)))return false;
      if(projection(p,s).distance>=s.road.width/2+radius)return false;
      // A deck has square ends. Do not cut a semicircular gap in the
      // approach markings where the approaching road meets an abutment.
      if(road && !road.bridge && s.road.bridge) {
        const along=(p[0]-s.a[0])*s.tx+(p[1]-s.a[1])*s.tz;
        if((s.index===0 && along<=0) ||
          (s.index===s.road.points.length-2 && along>=s.length))return false;
      }
      // A street below a deck is not an at-grade intersection.
      if(road && (road.bridge || s.road.bridge)) {
        const height=(r:Road)=>r.bridge?bridgeHeight(city,r,...p):terrainHeight(city,...p);
        if(Math.abs(height(road)-height(s.road))>1)return false;
      }
      return true;
    });
  };
  const at=(s:Segment,d:number,side=0):Point=>[s.a[0]+s.tx*d-s.tz*side,s.a[1]+s.tz*d+s.tx*side];
  const mapped=city.streetDetails.nodes.map(node=>({node,near:nearby(node.point).map(s=>({s,...projection(node.point,s)})).sort((a,b)=>a.distance-b.distance)[0]}));
  const crossings=new Map<number,Point[]>();
  for(const {node,near} of mapped) if(near && near.distance<near.s.road.width/2+2 && node.tags.highway==='crossing') {
    const list=crossings.get(near.s.road.id)??[];list.push(near.point);crossings.set(near.s.road.id,list);
  }
  const lamps:Point[]=city.streetDetails.nodes.filter(n=>n.tags.highway==='street_lamp').map(n=>n.point);
  const lampGrid=new Map<string,Point[]>();
  const lampKey=(x:number,z:number)=>Math.floor(x/24)+','+Math.floor(z/24);
  const registerLamp=(p:Point)=>{
    const key=lampKey(...p),list=lampGrid.get(key)??[];
    list.push(p);lampGrid.set(key,list);
  };
  lamps.forEach(registerLamp);
  const nearLamp=([x,z]:Point)=>{
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
      if(lampGrid.get(lampKey(x+i*24,z+j*24))?.some(l=>Math.hypot(l[0]-x,l[1]-z)<21))return true;
    return false;
  };
  const lerp=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  for(const s of segments) {
    const t=tags[s.road.id]??{};
    const explicitLanes=/^[1-8]$/.test(t.lanes??'')?Number(t.lanes):undefined;
    const lanes=explicitLanes??(oneWay(t)?1:2);
    const ring=t.junction==='roundabout';
    const cycle=rings.get(s.road);
    const path=cycle?.path??s.road;
    const index=s.index+(cycle?.starts.get(s.road)??0);
    const urban=['residential','tertiary','secondary','primary','unclassified'].includes(s.road.highway??'');
    const left=parkingWidth(t,'left'),right=parkingWidth(t,'right');
    const moving=s.road.width-left-right;
    const bridge=s.road.bridge?s.road:undefined;
    const paint=paintableSurface(roadSurface(city,s.road)) && t.lane_markings!=='no';
    const marked=paint && lanes>1 && moving/lanes>=2.4 &&
      (t.lane_markings==='yes' || ['primary','secondary','tertiary','residential','unclassified','trunk','motorway','primary_link','secondary_link','motorway_link','trunk_link'].includes(s.road.highway??''));
    const roadCrossings=crossings.get(s.road.id)??[];
    if(marked) for(let lane=1;lane<lanes;lane++) {
      const side=-s.road.width/2+left+moving*lane/lanes;
      // A three-metre dash every eight metres, continuous through OSM vertices.
      for(let cycle=Math.floor(s.start/8)*8;cycle<s.start+s.length;cycle+=8) {
        const from=Math.max(s.start,cycle+2),to=Math.min(s.start+s.length,cycle+5);
        if(to-from<0.01)continue;
        const p=at(s,(from+to)/2-s.start,side);
        if((bridge || clear(p,(to-from)/2+0.15,s.road)) && !roadCrossings.some(c=>Math.hypot(c[0]-p[0],c[1]-p[1])<s.road.width/2+3))
          plan.markings.push({point:p,tx:s.tx,tz:s.tz,length:to-from,width:0.13,kind:'lane',bridge});
      }
    }
    for(const side of [-1,1]) {
      const sideName=side===1?'right':'left';
      if(!bridge && !ring && parkingWidth(t,sideName) && moving>=lanes*2.5) {
        const offset=side*(s.road.width/2-1);
        const direction=oneWay(t)?(t.oneway==='-1'?-1:1):side;
        // Reserve both ends of each segment for turns, driveways and junctions.
        for(let d=6;d<=s.length-6;d+=6.2) {
          const point=at(s,d,offset);
          if(![-2,0,2].every(k=>clear(at(s,d+k,offset),1.6,s.road)))continue;
          if(roadCrossings.some(p=>Math.hypot(p[0]-point[0],p[1]-point[1])<8))continue;
          parking.push({point,tx:s.tx*direction,tz:s.tz*direction,roadId:s.road.id,parallel:true});
        }
      }
      const specific=t[`sidewalk:${sideName}`]??t['sidewalk:both'];
      const inferred=!specific && !t.sidewalk && urban && !ring && t.lit!=='no' &&
        (t.lit==='yes' || s.road.highway==='residential') && paintableSurface(roadSurface(city,s.road));
      const hasSidewalk=specific==='yes' || (!specific && ['both','yes',sideName].includes(t.sidewalk)) || inferred;
      // Along the circulating direction the island is on the left.
      const island=ring && side===(t.oneway==='-1'?1:-1);
      const kerbOnly=island || (ring && !hasSidewalk);
      if(paint && (ring || urban || t.lane_markings==='yes') && moving>=3.2) {
        const offset=side*(s.road.width/2-(side===1?right:left)-0.2);
        const a=offsetPoint(path,index,offset),b=offsetPoint(path,index+1,offset);
        if((b[0]-a[0])*s.tx+(b[1]-a[1])*s.tz>0.02) {
          const crossingsHere=roadCrossings.filter(c=>projection(c,s).distance<2);
          edgeLines(a,b,p=>(bridge || clear(p,0.12,s.road,island)) && !crossingsHere.some(c=>
            Math.abs((c[0]-p[0])*s.tx+(c[1]-p[1])*s.tz)<1.6),plan.markings,
            (end,shift)=>offsetPoint(path,index+end,offset+shift),bridge);
        }
      }
      const deckWalk=bridgeWalk(city,s.road,side);
      if(bridge ? !deckWalk : !hasSidewalk && !kerbOnly)continue;
      const width=deckWalk?deckWalk:kerbOnly?0.32:Math.min(6,metres(t[`sidewalk:${sideName}:width`])??metres(t['sidewalk:both:width'])??metres(t['sidewalk:width'])??(inferred?1.35:1.6));
      const heightTag=t[`sidewalk:${sideName}:kerb:height`]??t['kerb:height'];
      const kerbHeight=heightTag==='0'?0:Math.min(0.3,metres(heightTag)??0.14);
      const inner=side*(s.road.width/2+0.05),outer=inner+side*width;
      const ia=offsetPoint(path,index,inner),ib=offsetPoint(path,index+1,inner);
      const oa=offsetPoint(path,index,outer),ob=offsetPoint(path,index+1,outer);
      if((ib[0]-ia[0])*s.tx+(ib[1]-ia[1])*s.tz<=0 ||
         (ob[0]-oa[0])*s.tx+(ob[1]-oa[1])*s.tz<=0)continue;
      // Sub-metre panels near crossings keep dropped kerbs smooth.
      const ramps=island?[]:roadCrossings.filter(p=>projection(p,s).distance<4);
      const cuts=[0,1];
      for(const ramp of ramps) {
        const d=(ramp[0]-s.a[0])*s.tx+(ramp[1]-s.a[1])*s.tz;
        for(const offset of [-3.2,-1.4,1.4,3.2]) {
          const t=(d+offset)/s.length;
          if(t>0 && t<1)cuts.push(t);
        }
      }
      cuts.sort((a,b)=>a-b);
      let previous:Strip|undefined;
      const panel=(from:number,to:number)=>{
        const length=(to-from)*s.length;
        if(length<0.005)return;
        const a=lerp(ia,ib,from),b=lerp(ia,ib,to),c=lerp(oa,ob,to),d=lerp(oa,ob,from);
        const corners=side===1?[a,b,c,d]:[d,c,b,a];
        const point:Point=[(a[0]+b[0]+c[0]+d[0])/4,(a[1]+b[1]+c[1]+d[1])/4];
        // Split only at obstacles, DEM cuts are applied later in stripGeometry.
        const samples=Math.ceil(length);
        let blocked=0;
        for(let u=0;u<=samples;u++) {
          for(let v=0;v<=Math.ceil(width);v++) {
            if(!clear(lerp(lerp(a,b,u/samples),lerp(d,c,u/samples),v/Math.ceil(width)),0.04,s.road,island)){
              blocked++;break;
            }
          }
        }
        if(blocked) {
          if(length>0.85 && blocked<=samples) {
            panel(from,(from+to)/2);
            panel((from+to)/2,to);
          } else previous=undefined;
          return;
        }
        const strip:Strip={point,tx:s.tx,tz:s.tz,length,width,corners,kerbHeight,ramps,kerbOnly,bridge};
        // The end of an OSM arc may be built before or after its neighbour.
        // Suppress both internal kerb faces only at matching island joints.
        if(island && cycle) {
          const join=(node:number,start:boolean)=>{
            const key=[path.id,node%(path.points.length-1),kerbHeight].join('/');
            const other=islandJoints.get(key);
            if(!other){islandJoints.set(key,strip);return;}
            islandJoints.delete(key);
            (start?strip:other).joinedStart=true;
            (start?other:strip).joinedEnd=true;
          };
          if(from===0)join(index,true);
          if(to===1)join(index+1,false);
        }
        if(previous){previous.joinedEnd=true;strip.joinedStart=true;}
        plan.sidewalks.push(strip);
        previous=strip;
      };
      for(let j=1;j<cuts.length;j++)panel(cuts[j-1],cuts[j]);
    }
    if(!s.road.tunnel && (t.lit==='yes' || (!bridge && urban && !t.lit && s.road.highway==='residential'))) {
      // Accumulated metres, independent of how finely the OSM way is sampled.
      const spacing=t.lit==='yes'?30:38;
      for(let d=12+Math.ceil((s.start-12)/spacing)*spacing-s.start;d<s.length;d+=spacing) {
        const preferred=ring?1:Math.round((s.start+d-12)/spacing)%2?-1:1;
        for(const side of ring?[1]:[preferred,-preferred]) {
          const offset=side*(s.road.width/2+(bridge?bridgeWalk(city,bridge,side)+0.25:0.86));
          const p=bridge?lerp(offsetPoint(bridge,s.index,offset),offsetPoint(bridge,s.index+1,offset),d/s.length):at(s,d,offset);
          if(!clear(p,0.32,bridge) || nearLamp(p))continue;
          registerLamp(p);
          plan.props.push({kind:'lamp',bridge,point:p,tx:side*s.tx,tz:side*s.tz,id:s.road.id,estimated:true});
          break;
        }
      }
    }
  }
  const handled=roundaboutEntries(city,plan,joins,mapped,clear);
  for(const {node,near} of mapped) {
    if(handled.has(node.id))continue;
    if(node.tags.highway==='street_lamp') {
      const side=near && (node.point[1]-near.point[1])*near.s.tx-(node.point[0]-near.point[0])*near.s.tz<0?-1:1;
      if(clear(node.point,0.15))plan.props.push({kind:'lamp',point:node.point,tx:side*(near?.s.tx??1),tz:side*(near?.s.tz??0),id:node.id,estimated:false});
      continue;
    }
    if(!near || near.distance>near.s.road.width/2+2)continue;
    const {s,point}=near;
    const bridge=s.road.bridge?s.road:undefined;
    const marked=node.tags.highway==='crossing' && node.tags.crossing!=='unmarked' && node.tags.crossing!=='no' && node.tags['crossing:markings']!=='no';
    if(marked) {
      if(!bridge && !rings.has(s.road)) (plan.crosswalks??=[]).push({
        id:node.id,point,tx:s.tx,tz:s.tz,width:s.road.width,signal:node.tags.crossing==='traffic_signals',
      });
      for(let side=-s.road.width/2+0.6;side<s.road.width/2-0.3;side+=0.9)
        plan.markings.push({point:[point[0]-s.tz*side,point[1]+s.tx*side],tx:s.tx,tz:s.tz,length:2.8,width:0.45,kind:'crossing',bridge});
      if(node.tags.crossing!=='traffic_signals')for(const direction of [-1,1]) {
        const tx=s.tx*direction,tz=s.tz*direction;
        const p:Point=[point[0]-tz*(s.road.width/2+0.65)-tx*2,point[1]+tx*(s.road.width/2+0.65)-tz*2];
        if(clear(p,0.25,s.road))plan.props.push({kind:'crossing',bridge,point:p,tx,tz,id:node.id,estimated:true});
      }
    }
    const kind=node.tags.highway==='stop'?'stop':node.tags.highway==='give_way'?'yield':
      node.tags.highway==='traffic_signals' || node.tags.crossing==='traffic_signals' ? 'signal':undefined;
    if(!kind)continue;
    if(kind==='signal') {
      const direction=node.tags['traffic_signals:direction']??node.tags.direction;
      const approaches=nearby(node.point).filter(r=>!r.road.bridge && projection(node.point,r).distance<=Math.max(0.45,near.distance+0.05));
      const axis=approaches[0];
      const firstPhase=Math.abs(axis?.tx)>Math.abs(axis?.tz)?0:1;
      for(const approach of approaches) {
        const road=approach.road, t=tags[road.id]??{};
        const centre=projection(node.point,approach).point;
        for(const sign of [1,-1]) {
          if((oneWay(t) && sign!==(t.oneway==='-1'?-1:1)) ||
            (direction==='forward' && sign<0) || (direction==='backward' && sign>0))continue;
          const from=sign===1?approach.a:approach.b;
          if(Math.hypot(from[0]-centre[0],from[1]-centre[1])<0.05)continue;
          const tx=sign*approach.tx,tz=sign*approach.tz;
          // Retreat beyond the conflicting carriageway, keeping the head on
          // the right and its stop bar on the incoming half of the road.
          for(let back=marked?2.5:1.5;back<=13;back+=0.5) {
            const move=(side:number,d=back):Point=>[centre[0]-tx*d-tz*side,centre[1]-tz*d+tx*side];
            const pole=move(road.width/2+0.65);
            const bar=move(oneWay(t)?0:road.width/4,back+0.55);
            if(!clear(pole,0.24) || !clear(bar,0.35,road))continue;
            if(plan.props.some(p=>p.kind==='signal' && p.tx*tx+p.tz*tz>0.8 &&
               Math.hypot(p.point[0]-pole[0],p.point[1]-pole[1])<8))break;
            const aligned=Math.abs(axis.tx*tx+axis.tz*tz)>0.707;
            const phase=aligned?firstPhase:firstPhase===1?0:1;
            plan.props.push({kind:'signal',point:pole,tx,tz,id:node.id,estimated:true,phase});
            plan.markings.push({point:bar,tx:-tz,tz:tx,length:road.width*(oneWay(t)?1:0.5)-0.4,width:0.38,kind:'stop'});
            break;
          }
        }
      }
      continue;
    }
    const roadTags=tags[s.road.id]??{};
    const towardsStart=!node.tags.direction && !oneWay(roadTags) && joins(s.road,s.road.points[0]) &&
      Math.hypot(point[0]-s.road.points[0][0],point[1]-s.road.points[0][1])<=16;
    const direction=(node.tags.direction==='backward' || roadTags.oneway==='-1' || towardsStart)?-1:1;
    const tx=s.tx*direction,tz=s.tz*direction;
    if(kind==='stop'||kind==='yield') {
      const width=s.road.width*(oneWay(tags[s.road.id]??{})?1:0.5)-0.3;
      const side=oneWay(tags[s.road.id]??{})?0:s.road.width/4;
      const p:Point=[point[0]-tx*1.6-tz*side,point[1]-tz*1.6+tx*side];
      if(clear(p,0.3,s.road)) {
        if(kind==='stop')plan.markings.push({point:p,tx:-tz,tz:tx,length:width,width:0.4,kind:'stop',bridge});
        else for(let d=-width/2+0.3;d<width/2;d+=0.7)
          plan.markings.push({point:[p[0]-tz*d,p[1]+tx*d],tx,tz,length:0.65,width:0.5,kind:'yield',bridge});
      }
    }
    const p:Point=[point[0]-tz*(s.road.width/2+0.65)-tx*1.5,point[1]+tx*(s.road.width/2+0.65)-tz*1.5];
    if(clear(p,0.25,s.road))plan.props.push({kind,bridge,point:p,tx,tz,id:node.id,estimated:false});
  }
  plan.markings.push(...piazzaParking(city,clear,parking));
  if(parking.length)plan.parking=parking;
  return plan;
}
