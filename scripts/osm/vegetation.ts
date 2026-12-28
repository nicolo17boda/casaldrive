import { readFile, writeFile, rename } from 'node:fs/promises';
import { project } from '../../src/geo/coordinates';
import type { City, Point } from '../../src/geo/types';
import { vegetation } from './convert';

interface Feature {
  id:string;
  properties:Record<string,string>;
  geometry:{type:'LineString';coordinates:Point[]} | {type:'Polygon';coordinates:Point[][]};
}
const city:City=JSON.parse(await readFile('public/data/city.json','utf8'));
const {features}:{features:Feature[]}=JSON.parse(await readFile('public/data/source.geojson','utf8'));
const tags=new Map(features.map(f=>[f.id,f.properties]));
for(const area of city.areas) {
  const properties=tags.get(`way/${area.id}`)??tags.get(`relation/${Math.floor(-area.id/100)}`);
  if(!properties)throw new Error(`Missing tags for ${area.id}`);
  area.vegetation=vegetation(properties);
}
city.treeRows=features.filter(f=>f.properties.natural==='tree_row').map(({id,geometry})=>{
  const line=geometry.type==='Polygon'?geometry.coordinates[0]:geometry.coordinates;
  if(!/^way\/\d+$/.test(id))throw new Error(`Unexpected tree row ${id}`);
  return {id:Number(id.slice(4)),points:line.map(([lon,lat])=>project(lon,lat,city.origin))};
});
await writeFile('public/data/city.json.tmp',JSON.stringify(city));
await rename('public/data/city.json.tmp','public/data/city.json');
console.log(city.treeRows.length,'rows,',city.areas.filter(a=>a.vegetation).length,'parks, gardens and woods');
