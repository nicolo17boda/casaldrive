import { ShapeUtils, Vector2 } from 'three';
import type { City, Point } from './types';
import { subtract } from './subtract';
import { tunnelCeiling } from './roadElevation';
import { inside } from '../game/collision';

// Cut the lower storey only where the mapped road actually enters a building.
// Triangulation first allows an opening even in a concave perimeter.
export function openPassages(city:City):City {
  const buildings=city.buildings.slice();
  const roads=city.roads.slice();
  for(const [index,road] of roads.entries()) {
    if(!road.drivable||(!road.tunnel&&city.streetDetails?.roads[road.id]?.tunnel!=='building_passage'))continue;
    const [x,z]=road.points[0],[u,v]=road.points.at(-1)!;
    const length=Math.hypot(u-x,v-z);
    if(!length)continue;
    const tx=(u-x)/length,tz=(v-z)/length,w=road.width/2+0.5;
    const at=(d:number,s:number):Point=>[x+tx*d-tz*s,z+tz*d+tx*s];
    const mask=[at(-2,w),at(length+2,w),at(length+2,-w),at(-2,-w)];
    for(const [i,b] of buildings.entries()) {
      if(b.height<=tunnelCeiling||b.holes?.length||!inside((x+u)/2,(z+v)/2,b.points))continue;
      const triangles=ShapeUtils.triangulateShape(b.points.map(p=>new Vector2(...p)),[]);
      const parts=triangles.flatMap(face=>subtract(face.map(j=>b.points[j]),mask));
      buildings[i]={...b,groundParts:parts.map(points=>({id:b.id,points,height:tunnelCeiling}))};
      buildings[i].groundParts!.forEach(part=>part.points.push(part.points[0]));
      roads[index]={...road,tunnel:true};
    }
  }
  return {...city,buildings,roads};
}
