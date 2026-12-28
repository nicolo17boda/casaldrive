import type { City, Point, Road } from '../geo/types';
import { metres } from '../geo/roadWidths';

/** Offset polyline joins share the same endpoints; clamp sharp mitres. */
export function offsetPoint(road: Road, index: number, offset: number): Point {
  const p=road.points[index];
  const normal=(a:Point,b:Point):Point=>{const d=Math.hypot(b[0]-a[0],b[1]-a[1]);return d>0.001?[-(b[1]-a[1])/d,(b[0]-a[0])/d]:[0,0];};
  const last=road.points.length-1;
  const closed=last>2 && road.points[0][0]===road.points[last][0] && road.points[0][1]===road.points[last][1];
  const before=index>0?normal(road.points[index-1],p):closed?normal(road.points[last-1],p):normal(p,road.points[1]);
  const after=index<road.points.length-1?normal(p,road.points[index+1]):closed?normal(p,road.points[1]):before;
  const nx=before[0]+after[0],nz=before[1]+after[1],den=nx*after[0]+nz*after[1];
  if(den<0.25)return [p[0]+after[0]*offset,p[1]+after[1]*offset];
  return [p[0]+nx*offset/den,p[1]+nz*offset/den];
}

/** Only sidewalks carried by this deck. A separate mapped path has its own geometry. */
export function bridgeWalk(city:City,road:Road,side:number) {
  const tags=city.streetDetails?.roads[road.id];
  if(!road.bridge || !road.drivable || !tags)return 0;
  const name=side>0?'right':'left';
  const specific=tags['sidewalk:'+name]??tags['sidewalk:both'];
  if(specific ? specific!=='yes' : !['both','yes',name].includes(tags.sidewalk))return 0;
  return Math.min(6,metres(tags['sidewalk:'+name+':width'])??metres(tags['sidewalk:both:width'])??
    metres(tags['sidewalk:width'])??1.6);
}
