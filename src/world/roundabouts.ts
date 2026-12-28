import type { City, Point, Road } from '../geo/types';

const key = ([x,z]:Point) => x+','+z;

export interface Ring {
  path: Road;
  starts: Map<Road,number>;
  approaches: Set<Road>;
}

/** Join only unambiguous, closed cycles. Keep individual OSM ways for tags,
 * materials, access and routing. The shared path supplies offset tangents. */
export function roundabouts(city: City) {
  const tags = city.streetDetails?.roads;
  const rings = new Map<Road,Ring>();
  const nodes = new Map<string,Ring>();
  const startsAt = new Map<string,Road[]>();
  const arcs = city.roads.filter(r=>r.drivable && !r.bridge && r.points.length>1 &&
    tags?.[r.id]?.junction==='roundabout');
  for(const arc of arcs) {
    const start=key(arc.points[0]), list=startsAt.get(start)??[];
    list.push(arc);
    startsAt.set(start,list);
  }
  for(const first of arcs) {
    if(rings.has(first))continue;
    const points:Point[]=[], starts=new Map<Road,number>();
    let arc:Road|undefined=first;
    while(arc && !starts.has(arc) && !rings.has(arc) && arc.width===first.width) {
      starts.set(arc,points.length);
      points.push(...arc.points.slice(0,-1));
      const next:Road[]|undefined=startsAt.get(key(arc.points.at(-1)!));
      arc=next?.length===1?next[0]:undefined;
    }
    if(arc!==first || points.length<3)continue;
    points.push(points[0]);
    const ring:Ring={path:{...first,points},starts,approaches:new Set()};
    for(const road of starts.keys())rings.set(road,ring);
    for(const p of points)nodes.set(key(p),ring);
  }
  for(const road of city.roads) {
    if(!road.drivable || road.bridge || rings.has(road) || road.points.length<2)continue;
    for(const p of [road.points[0],road.points.at(-1)!])nodes.get(key(p))?.approaches.add(road);
  }
  return {rings, joins:(road:Road,p:Point)=>nodes.get(key(p))?.approaches.has(road)??false};
}
