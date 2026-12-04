import type { City, Point } from './types';
import { project } from './coordinates';
export interface StreetNode { id: number; point: Point; tags: Record<string,string> }
export interface StreetDetails {
  origin: Point;
  roads: Record<string, Record<string,string>>;
  nodes: StreetNode[];
}
const nodeKinds = new Set(['crossing','traffic_signals','stop','give_way','street_lamp']);
export function extractStreetDetails(city: City, elements: {
  type: string; id: number; lat?: number; lon?: number; tags?: Record<string,string>;
}[]): StreetDetails {
  const ids = new Set(city.roads.map(r=>r.id));
  const roads: StreetDetails['roads'] = {};
  const nodes: StreetNode[] = [];
  for(const e of elements) {
    if(e.type==='way' && ids.has(e.id) && e.tags) roads[e.id]=e.tags;
    if(e.type==='node' && e.tags && nodeKinds.has(e.tags.highway) && Number.isFinite(e.lat) && Number.isFinite(e.lon)) {
      const point=project(e.lon!,e.lat!,city.origin);
      if(point[0]>=city.bounds[0] && point[0]<=city.bounds[2] && point[1]>=city.bounds[1] && point[1]<=city.bounds[3])
        nodes.push({id:e.id,point,tags:e.tags});
    }
  }
  return {origin:city.origin,roads,nodes};
}
export function validStreetDetails(value: unknown, city: City): value is StreetDetails {
  const v=value as StreetDetails;
  return !!v && Array.isArray(v.origin) && v.origin.length===2 && v.origin.every((n,i)=>n===city.origin[i]) &&
    !!v.roads && typeof v.roads==='object' && !Array.isArray(v.roads) &&
    Object.values(v.roads).every(tags=>!!tags && typeof tags==='object' && Object.values(tags).every(t=>typeof t==='string')) &&
    Array.isArray(v.nodes) && v.nodes.every(n=>Number.isFinite(n.id) && Array.isArray(n.point) && n.point.length===2 && n.point.every(Number.isFinite) &&
      !!n.tags && typeof n.tags==='object' && Object.values(n.tags).every(t=>typeof t==='string'));
}
