import { readFileSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import type { City,Point } from '../../src/geo/types';
import { project } from '../../src/geo/coordinates';
import { extractStreetDetails } from '../../src/geo/streetDetails';
import { normalize } from './normalize';
import { convert,type OsmWay } from './convert';

const files=['terruggia-west','terruggia-east','casal-sw','casal-nw','casal-se','casal-ne'];
const dir=process.argv[2];
if(!dir)throw Error('Provide the directory containing the six OSM map.json extracts.');
const core:City=JSON.parse(readFileSync('public/data/city.json','utf8'));
const elements=new Map<string,OsmWay & {lat?:number;lon?:number}>();
const sources=files.map(name=>{
  const data=readFileSync(join(dir,name+'.json'));
  const {bounds:b,elements:items}=JSON.parse(data.toString());
  if(!items?.length || !b)throw Error(name);
  for(const item of items)elements.set(item.type+'/'+item.id,item);
  return {name,url:'https://api.openstreetmap.org/api/0.6/map.json?bbox='+[b.minlon,b.minlat,b.maxlon,b.maxlat].join(','),sha256:createHash('sha256').update(data).digest('hex')};
});
const raw=[...elements.values()],ways=normalize(raw);
const bbox:[number,number,number,number]=[45.068,8.354,45.164,8.544];
const extension=convert(ways,bbox);
const outside=([x,z]:Point)=>x<core.bounds[0]||x>core.bounds[2]||z>core.bounds[3];
function additions<T extends {id:number;points:Point[]}>(items:T[],existing:T[]) {
  const ids=new Set(existing.map(o=>o.id));
  return items.filter(o=>!ids.has(o.id)&&o.points.some(outside));
}
extension.roads=additions(extension.roads,core.roads);
extension.buildings=additions(extension.buildings,core.buildings);
extension.areas=additions(extension.areas,core.areas);
extension.treeRows=additions(extension.treeRows??[],core.treeRows??[]);
const agricultural=new Set(['farmland','vineyard','orchard']);
for(const w of ways) {
  const field=w.tags?.landuse;
  if(!field || !agricultural.has(field) || !w.geometry || w.geometry.length<4 || w.tags?.building)continue;
  const points=w.geometry.map(p=>project(p.lon,p.lat));
  if(!points.some(outside)||points[0][0]!==points.at(-1)![0]||points[0][1]!==points.at(-1)![1])continue;
  extension.areas.push({id:w.id,kind:'green',field,points,holes:w.holes?.map(r=>r.map(p=>project(p.lon,p.lat)))});
}
const details=extractStreetDetails(extension,raw);
details.nodes=details.nodes.filter(n=>outside(n.point));
const places=raw.filter(n=>n.type==='node' && n.tags?.name && ['town','village','hamlet'].includes(n.tags.place))
  .map(n=>({name:n.tags!.name,point:project(n.lon!,n.lat!)}));
const {roads,buildings,areas,treeRows,bounds,origin}=extension;
if(!places.some(p=>p.name==='Terruggia'))throw Error('Missing Terruggia');
const counts={roads:roads.length,buildings:buildings.length,areas:areas.length,treeRows:treeRows.length,fields:areas.filter(a=>a.field).length};
console.log(counts,places.map(p=>p.name),bounds);
writeFileSync('public/data/region.json',JSON.stringify({origin,bounds,roads,buildings,areas,treeRows,streetDetails:details,places}));
writeFileSync('public/data/region-provenance.json',JSON.stringify({sources,bbox,counts,downloaded:'2026-12-28',attribution:'© OpenStreetMap contributors',license:'ODbL-1.0',copyright:'https://www.openstreetmap.org/copyright',processing:'OSM elements merged by type and ID, existing central features retained, projected in metres relative to Casale.'},null,2)+'\n');
