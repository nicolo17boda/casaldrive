import { buildingIndex } from '../game/spatialIndex';
import { inside } from '../game/collision';
import { roadSurface } from '../geo/surfaces';
import type { City, Point, Road } from '../geo/types';
import { offsetPoint } from './roadOffsets';
import type { StreetPlan } from './streetPlan';

type Section={centre:Point;normal:Point};
export interface Verge {
  a:Section;b:Section;road:Road;side:number;point:Point;
  marker:'post'|'chevron'|undefined;seed:number;
}
export function across(s:Section,d:number):Point {
  return [s.centre[0]+s.normal[0]*d,s.centre[1]+s.normal[1]*d];
}
const lerp=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
export function between(a:Section,b:Section,t:number):Section {
  return {centre:lerp(a.centre,b.centre,t),normal:lerp(a.normal,b.normal,t)};
}
type Obstacle={a:Point;b:Point;width:number;road?:Road};
const cell=(x:number)=>Math.floor(x/32);
function distance([x,z]:Point,{a,b}:Obstacle) {
  const dx=b[0]-a[0],dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
}

/** Estimated rural edges. Keep paths, access roads and driveways open.
 * Measure along the source way so extra survey vertices don't multiply signs. */
export function ruralVergePlan(city:City,plan:StreetPlan) {
  const result:Verge[]=[];
  if(!city.real||!city.streetDetails)return result;
  const buildings=buildingIndex(city.buildings);
  const waters=city.areas.filter(a=>a.kind==='water'||a.parking);
  const areas=buildingIndex(waters.map(a=>({...a,height:0})));
  const grid=new Map<number,Obstacle[]>();
  function add(o:Obstacle) {
    const {a,b}=o,pad=o.width+5;
    for(let i=cell(Math.min(a[0],b[0])-pad);i<=cell(Math.max(a[0],b[0])+pad);i++)
      for(let j=cell(Math.min(a[1],b[1])-pad);j<=cell(Math.max(a[1],b[1])+pad);j++) {
        const key=i*65536+j;
        if(!grid.has(key))grid.set(key,[]);
        grid.get(key)!.push(o);
      }
  }
  for(const road of city.roads)for(let i=1;i<road.points.length;i++)
    add({road,a:road.points[i-1],b:road.points[i],width:road.width/2});
  for(const p of plan.props)add({a:p.point,b:p.point,width:1.5});
  for(const road of city.roads) {
    const tags=city.streetDetails.roads[road.id]??{};
    if(!road.drivable||road.bridge||road.tunnel||road.width<4.2||tags.junction||tags.lit==='yes'||
      !['primary','secondary','tertiary','unclassified'].includes(road.highway??'')||
      !['asphalt','concrete'].includes(roadSurface(city,road))||Number(tags.maxspeed)<=30||
      Object.entries(tags).some(([k,v])=>/^(sidewalk|parking:lane|cycleway)(:|$)/.test(k)&&v!=='no')||
      tags.shoulder==='no')continue;
    const points=road.points;
    const along=[0];
    for(let i=1;i<points.length;i++)along.push(along[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
    if(along.at(-1)!<45)continue;
    const sections=points.map((centre,i)=>{
      const p=offsetPoint(road,i,1);
      return {centre,normal:[p[0]-centre[0],p[1]-centre[1]] as Point};
    });
    const half=road.width/2;
    let lastPost=-25,lastChevron=-12;
    for(let i=1;i<points.length;i++) {
      const length=along[i]-along[i-1],n=Math.ceil(length/5);
      if(length<0.05||Math.max(Math.hypot(...sections[i-1].normal),Math.hypot(...sections[i].normal))>1.18)continue;
      // Reject folded offsets where the inside radius is smaller than the verge.
      const dx=points[i][0]-points[i-1][0],dz=points[i][1]-points[i-1][1];
      const na=sections[i-1].normal,nb=sections[i].normal;
      if(Math.abs((nb[0]-na[0])*dx+(nb[1]-na[1])*dz)*(half+3.3)>length*length*0.9)continue;
      let left=i-1,right=i;
      while(left>0&&along[i-1]-along[left]<18)left--;
      while(right<points.length-1&&along[right]-along[i]<18)right++;
      const angle=(a:Point,b:Point)=>Math.atan2(b[1]-a[1],b[0]-a[0]);
      const dir=angle(points[i-1],points[i]);
      const delta=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
      const prev=left<i-1?delta(dir-angle(points[left],points[i-1])):0;
      const next=right>i?delta(angle(points[i],points[right])-dir):0;
      for(let j=0;j<n;j++) {
        const a=between(sections[i-1],sections[i],j/n),b=between(sections[i-1],sections[i],(j+1)/n);
        const mid=between(a,b,0.5),[x,z]=mid.centre,d=length*(j+0.5)/n,s=along[i-1]+d;
        const pad=half+15;
        if(buildings.query([x-pad,z-pad,x+pad,z+pad]).length)continue;
        const turn=(d<18?prev:0)+(length-d<18?next:0);
        const bend=Math.abs(turn)>0.43;
        const post=s-lastPost>=(bend?15:36);
        for(const side of [-1,1]) {
          const point=across(mid,side*(half+1.6)),[u,v]=point,r=length/n/2+1.85;
          if(u-r<city.bounds[0]||v-r<city.bounds[1]||u+r>city.bounds[2]||v+r>city.bounds[3])continue;
          if(grid.get(cell(u)*65536+cell(v))?.some(o=>o.road!==road&&distance(point,o)<o.width+r))continue;
          if(areas.query([u-r,v-r,u+r,v+r]).some(area=>inside(u,v,area.points)||
            area.points.some((p,k)=>distance(point,{a:p,b:area.points[(k+1)%area.points.length],width:0})<r)))continue;
          const outside=bend&&side*turn<0;
          const marker=outside?(s-lastChevron>=16?'chevron':undefined):post?'post':undefined;
          if(marker==='chevron')lastChevron=s;
          if(marker==='post')lastPost=s;
          result.push({a,b,side,point,road,marker,seed:Math.round(s*10)^road.id^side});
        }
      }
    }
  }
  return result;
}
