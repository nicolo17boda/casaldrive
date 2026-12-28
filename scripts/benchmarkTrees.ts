import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Logger } from '@babylonjs/core/Misc/logger';
import type { City } from '../src/geo/types';
import { streetPlan } from '../src/world/streetPlan';
import { treePlan } from '../src/world/treePlan';
import { createTrees } from '../src/world/trees';

Logger.LogLevels=Logger.NoneLogLevel;
const read=(name:string)=>JSON.parse(readFileSync('public/data/'+name+'.json','utf8'));
const city:City=read('city');
city.terrain=read('terrain');
city.streetDetails=read('street-details');
const engine=new NullEngine(),scene=new Scene(engine);
try {
  const layout=streetPlan(city);
  const start=performance.now(),trees=treePlan(city,layout),placed=performance.now();
  const meshes=createTrees(scene,trees),built=performance.now();
  const counts=(['row','park','wood'] as const).map(source=>{
    const group=trees.filter(t=>t.source===source);
    return {source,trees:group.length,features:new Set(group.map(t=>t.id)).size};
  });
  const instances=meshes.reduce((sum,m)=>sum+m.thinInstanceCount,0);
  const triangles=meshes.reduce((sum,m)=>sum+m.getTotalIndices()/3*m.thinInstanceCount,0);
  console.log(JSON.stringify({counts,instances,batches:meshes.length,triangles,instanceBytes:instances*80,
    placementMs:placed-start,geometryMs:built-placed,
    limitations:'NullEngine CPU only. Triangle count before culling. Tree locations, dimensions and species are illustrative.'},null,2));
} finally {scene.dispose();engine.dispose();}
