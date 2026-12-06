import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { Logger } from '@babylonjs/core/Misc/logger';
import { createStreetFurniture } from '../src/world/streetFurniture';
import type { City } from '../src/geo/types';
Logger.LogLevels=Logger.NoneLogLevel;
const source=readFileSync('public/data/city.json','utf8'),details=readFileSync('public/data/street-details.json','utf8');
const city:City=JSON.parse(source);city.streetDetails=JSON.parse(details);city.terrain=JSON.parse(readFileSync('public/data/terrain.json','utf8'));
const engine=new NullEngine(),scene=new Scene(engine);
try {
  const start=performance.now(),street=createStreetFurniture(scene,city),preparationMs=performance.now()-start;
  let vertices=0,triangles=0,bytes=0;
  for(const mesh of scene.meshes) {
    if(!(mesh instanceof Mesh))continue;
    vertices+=mesh.getTotalVertices();triangles+=mesh.getTotalIndices()/3;
    for(const kind of mesh.getVerticesDataKinds())bytes+=mesh.getVerticesData(kind)!.length*4;
    const indices=mesh.getIndices()!;bytes+=indices.length*(indices instanceof Uint16Array?2:4);
  }
  console.log(JSON.stringify({datasetSha256:createHash('sha256').update(source+details).digest('hex'),counts:street.counts,
    geometry:{meshes:scene.meshes.length,vertices,triangles,bytes},preparationMs,
    limitations:'NullEngine CPU preparation and geometry buffers only; excludes GPU, FPS and browser-only STOP lettering. Kerb ramps, marking layouts and crossing sign positions are illustrative estimates.'},null,2));
} finally {scene.dispose();engine.dispose();}
