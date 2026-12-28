import { prepareGrades } from './gradeSeparation';
import { validTerrain } from './terrain';
import { validStreetDetails } from './streetDetails';
import type { City } from './types';
import { buildingIndex } from '../game/spatialIndex';
import { vehicleCollides } from '../game/collision';

type Region=Pick<City,'bounds'|'origin'|'buildings'|'roads'|'areas'|'streetDetails'|'treeRows'|'places'>;
export function extendCity(core:City,region:Region,terrain:unknown):City {
  if(!region?.places?.length || !region.origin.every((v,i)=>v===core.origin[i]) ||
    !validTerrain(terrain,{...core,bounds:region.bounds}) || !validStreetDetails(region.streetDetails,core))
    throw Error('Estensione regionale incompatibile');
  const nodes=[...(core.streetDetails?.nodes??[])];
  const known=new Set(nodes.map(n=>n.id));
  nodes.push(...region.streetDetails.nodes.filter(n=>!known.has(n.id)));
  const city=prepareGrades({...core,terrain,bounds:region.bounds,places:region.places,
    buildings:core.buildings.concat(region.buildings),roads:core.roads.concat(region.roads),
    areas:core.areas.concat(region.areas),treeRows:(core.treeRows??[]).concat(region.treeRows??[]),
    streetDetails:{origin:core.origin,nodes,roads:{...region.streetDetails.roads,...core.streetDetails?.roads}}});
  // Via Ubertis crosses the northern extract boundary. Leave space for the car
  // to clear the portal, within the available elevation grid.
  const exit=city.roads.find(r=>r.id===1317174597&&r.tunnel)?.points.at(-1);
  if(exit) {
    const [west,north,east,south]=city.bounds;
    city.bounds=[west,Math.max(terrain.z,Math.min(north,exit[1]-8)),east,south];
  }
  return city;
}

const towns=['Terruggia','San Giorgio Monferrato','Rosignano Monferrato','Cella Monte','San Germano','Borgo San Martino','Frassineto Po'];
export function departurePoints(city:City) {
  const starts=[{name:'Casale · Piazza Castello',spawn:city.spawn}];
  if(!city.places)return starts;
  const index=buildingIndex(city.buildings);
  for(const name of towns) {
    const place=city.places.find(p=>p.name===name);
    if(!place)continue;
    let best=600,spawn:City['spawn']|undefined;
    for(const r of city.roads) {
      const t=city.streetDetails?.roads[r.id]??{};
      if(!r.drivable||r.bridge||r.width<5.2||r.highway==='service'||t.junction||t.access==='destination')continue;
      for(let i=1;i<r.points.length;i++) {
        const [u,v]=r.points[i-1],[a,b]=r.points[i],len=Math.hypot(a-u,b-v);
        if(len<18)continue;
        const sign=t.oneway==='-1'?-1:1,dx=sign*(a-u)/len,dz=sign*(b-v)/len;
        const side=t.oneway && t.oneway!=='no'?0:1.35;
        const x=(a+u)/2-dz*side,z=(b+v)/2+dx*side,yaw=Math.atan2(-dx,-dz);
        const d=Math.hypot(x-place.point[0],z-place.point[1]);
        if(d>=best || vehicleCollides(x,z,yaw,index.query([x-3,z-3,x+3,z+3]),city.bounds))continue;
        if(city.streetDetails?.nodes.some(n=>Math.hypot(n.point[0]-x,n.point[1]-z)<6))continue;
        best=d;spawn={x,z,yaw};
      }
    }
    if(spawn)starts.push({name,spawn});
  }
  return starts;
}
