import { readFileSync } from 'node:fs';
import { extendCity } from '../src/geo/region';
import { restoreTunnels,crossings } from '../src/geo/gradeSeparation';
import { bridgeHeight,projectRoad } from '../src/geo/roadElevation';
import { terrainHeight } from '../src/geo/terrain';
import type { BufferGeometry } from 'three';
import { bridgeDeckGeometry,tunnelShell } from '../src/world/roadReliefGeometry';
import type { City,Point,Road } from '../src/geo/types';

const read=(key:string)=>JSON.parse(readFileSync('public/data/'+key+'.json','utf8'));
const core:City={...read('city'),streetDetails:read('street-details')},region=read('region');
const city=extendCity(core,region,read('region-terrain'));
const raw=restoreTunnels({...city,roads:core.roads.concat(region.roads)});
const round=(x:number)=>+x.toFixed(3);
const id=(r:Road)=>r.sourceId??r.id;

// Cast a vertical ray through the actual underside triangles, including bends.
function soffit(mesh:BufferGeometry,[x,z]:Point) {
  const p=mesh.getAttribute('position');
  let y=Infinity;
  for(let i=0;i<p.count;i+=3) {
    const a=p.getX(i),b=p.getZ(i),u=p.getX(i+1)-a,v=p.getZ(i+1)-b;
    const c=p.getX(i+2)-a,d=p.getZ(i+2)-b,det=u*d-v*c;
    if(Math.abs(det)<1e-8)continue;
    const t=((x-a)*d-(z-b)*c)/det,q=((z-b)*u-(x-a)*v)/det;
    if(t>=-1e-6&&q>=-1e-6&&t+q<=1.000001)
      y=Math.min(y,p.getY(i)*(1-t-q)+p.getY(i+1)*t+p.getY(i+2)*q);
  }
  mesh.dispose();

  return y;
}
const checks=crossings(raw.roads).map(({upper,lower,point})=>{
  const deck=city.roads.find(r=>id(r)===upper.id&&projectRoad(r,...point).distance<0.001)!;
  const ground=terrainHeight(city,...point);
  const old=upper.bridge?bridgeHeight(city,upper,...point)-ground:null;
  const slab=soffit(bridgeDeckGeometry(city,deck,true),point);
  const ceiling=lower.tunnel?Math.min(...tunnelShell(city,lower).map(part=>{
    const mesh=part.toNonIndexed();
    part.dispose();
    return soffit(mesh,point);
  })):slab;
  if(!Number.isFinite(slab)||!Number.isFinite(ceiling))throw Error('Missing structure '+upper.id);
  const free=Math.min(slab,ceiling)-ground-0.06;
  return {upper:upper.id,lower:lower.id,oldRise:old===null?null:round(old),
    estimatedClearance:round(free)};
});
const bridges=city.roads.filter(r=>r.bridge&&!r.approach).map(r=>({
  id:r.id,name:r.name,length:round(projectRoad(r,0,0).total),peakLift:round(Math.max(...r.lift!))
}));
const tunnels=city.roads.filter(r=>r.tunnel).map(r=>({id:r.id,name:r.name,type:city.streetDetails!.roads[r.id].tunnel}));
const limits=raw.roads.filter(r=>raw.streetDetails!.roads[r.id]?.maxheight)
  .map(r=>({id:r.id,name:r.name,maxheight:raw.streetDetails!.roads[r.id].maxheight}));
console.log(JSON.stringify({units:'metres, simulated at centreline intersections. OSM limits are separate tags.',
  minimum:Math.min(...checks.map(c=>c.estimatedClearance)),bridges,tunnels,limits,checks},null,2));
