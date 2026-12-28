import { roundabouts } from './roundabouts';
import type { City, Point, Road } from '../geo/types';
import { roadSurface, type SurfaceKind } from '../geo/surfaces';

// Clockwise convex footprints in X/Z. Split on each edge of the mask, keeping
// the outside fragments and passing only the remaining interior to the next edge.
function hasArea(polygon: Point[]) {
  if (polygon.length < 3) return false;
  const [x,z] = polygon[0];
  let area = 0;
  for (let i=2;i<polygon.length;i++) {
    const [a,b]=polygon[i-1], [c,d]=polygon[i];
    area += (a-x)*(d-z)-(b-z)*(c-x);
  }
  return Math.abs(area)>1e-8;
}

function subtract(subject: Point[], mask: Point[]): Point[][] {
  let inside = subject;
  const pieces: Point[][] = [];
  for (let i = 0; i < mask.length; i++) {
    const a = mask[i], b = mask[(i+1)%mask.length];
    const distance = (p: Point) => (p[0]-a[0])*(b[1]-a[1]) - (p[1]-a[1])*(b[0]-a[0]);
    const next: Point[] = [], outside: Point[] = [];
    for (let j = 0; j < inside.length; j++) {
      const p = inside[j], q = inside[(j+1)%inside.length];
      const d = distance(p), e = distance(q);
      if (d >= 0) next.push(p);
      if (d <= 0) outside.push(p);
      if (d*e < 0) {
        const t = d/(d-e);
        const hit: Point = [p[0]+t*(q[0]-p[0]), p[1]+t*(q[1]-p[1])];
        next.push(hit);
        outside.push(hit);
      }
    }
    if (!hasArea(next)) return [subject];
    if (hasArea(outside)) pieces.push(outside);
    inside = next;
  }
  return pieces;
}

function footprints(road: Road, joins: (road:Road,p:Point)=>boolean): Point[][] {
  const result: Point[][] = [], w = road.width/2;
  for (let i = 1; i < road.points.length; i++) {
    const [x,z] = road.points[i-1], [u,v] = road.points[i];
    const length = Math.hypot(u-x,v-z);
    if (!length) continue;
    const nx = (z-v)*w/length, nz = (u-x)*w/length;
    result.push([[x+nx,z+nz],[u+nx,v+nz],[u-nx,v-nz],[x-nx,z-nz]]);
  }
  for (const [i,p] of road.points.entries()) {
    // At a roundabout the circulating lane already covers the end of the
    // approach. A wide round cap would protrude into the central island.
    if ((i===0 || i===road.points.length-1) && joins(road,p)) continue;
    const [x,z]=p;
    result.push(Array.from({length:12}, (_,j) => [x+w*Math.cos(-j*Math.PI/6),z+w*Math.sin(-j*Math.PI/6)]));
  }
  return result;
}

interface Mask { kind: SurfaceKind; polygon: Point[]; left: number; right: number; top: number; bottom: number }

// Resolve mixed materials before DEM triangulation. Bridge decks have their
// own elevation. Equal materials already share world UVs and a single draw.
export function roadFootprints(city: City) {
  const grid = new Map<number, Mask[]>(), result = new Map<Road, Point[][]>();
  const {joins}=roundabouts(city);
  const priority = (r: Road) => (r.drivable ? 100 : 0) + (r.highway === 'service' ? 0 : 30) + Math.min(25,r.width);
  const roads = city.roads.filter(r=>!r.bridge).sort((a,b)=>priority(b)-priority(a)||a.id-b.id);
  for (const road of roads) {
    const kind = roadSurface(city,road), visible: Point[][] = [];
    for (const polygon of footprints(road,joins)) {
      const xs = polygon.map(p=>p[0]), zs = polygon.map(p=>p[1]);
      const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...zs), bottom = Math.max(...zs);
      const current = {kind,polygon,left,right,top,bottom};
      const cuts = new Set<Mask>();
      for (let x=Math.floor(left/24); x<=Math.floor(right/24); x++) {
        for (let z=Math.floor(top/24); z<=Math.floor(bottom/24); z++) {
          const key = x*65536+z, list = grid.get(key) ?? [];
          for (const m of list) {
            if (m.kind!==kind && m.left<right && m.right>left && m.top<bottom && m.bottom>top) cuts.add(m);
          }
          list.push(current);
          grid.set(key,list);
        }
      }
      let pieces = [polygon];
      for (const cut of cuts) {
        pieces = pieces.flatMap(p=>subtract(p,cut.polygon));
        if (!pieces.length) break;
      }
      visible.push(...pieces);
    }
    result.set(road,visible);
  }
  return result;
}
