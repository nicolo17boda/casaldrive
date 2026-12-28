import type { City, Point } from '../geo/types';
import { inside } from '../game/collision';
import type { ParkingBay, Strip } from './streetPlan';

// Estimated perpendicular bays along the mapped service aisles in Piazza Castello.
export function piazzaParking(city:City,clear:(p:Point,r:number)=>boolean,parking:ParkingBay[]=[]) {
  const lots=city.areas.filter(a=>a.parking && [4703602,53775143].includes(a.id));
  const paint:Strip[]=[];
  if(!lots.length)return paint;
  const occupied:Point[]=[];
  for(const road of city.roads) {
    if(![60111866,238313150,238313157,238313168,238313172,309530382,1062725070].includes(road.id))continue;
    for(let i=1;i<road.points.length;i++) {
      const [x,z]=road.points[i-1],[u,v]=road.points[i],len=Math.hypot(u-x,v-z);
      if(len<10)continue;
      const tx=(u-x)/len,tz=(v-z)/len;
      const row:Point[]=[];
      for(const side of [-1,1]) {
        const at=(along:number,depth:number):Point=>[x+tx*along-side*tz*depth,z+tz*along+side*tx*depth];
        let joined=false;
        for(let start=3;start+2.5<=len-3;start+=2.5) {
          const samples=[start-0.09,start+1.25,start+2.59].flatMap(a=>[2.91,4.25,5.5,6.75,8.09].map(d=>at(a,d)));
          const center=at(start+1.25,5.5);
          if(!lots.some(l=>samples.every(p=>inside(...p,l.points)&&!l.holes?.some(h=>inside(...p,h)))) ||
            !samples.every(p=>clear(p,0.7)) ||
            occupied.some(p=>Math.hypot(p[0]-center[0],p[1]-center[1])<5.6)) {
            joined=false;
            continue;
          }
          const divider=(a:number)=>paint.push({kind:'parking',point:at(a,5.5),tx:-side*tz,tz:side*tx,length:5,width:0.1});
          if(!joined)divider(start);
          divider(start+2.5);
          paint.push({kind:'parking',point:at(start+1.25,8),tx,tz,length:2.4,width:0.1});
          parking.push({point:center,tx:-side*tz,tz:side*tx,roadId:road.id,parallel:false});
          row.push(center);
          joined=true;
        }
      }
      // Reserve earlier rows before processing intersecting aisles.
      occupied.push(...row);
    }
  }
  return paint;
}
