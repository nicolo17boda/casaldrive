import { BufferGeometry, Float32BufferAttribute } from "three";
import { roadFootprints } from "./roadFootprints";
import type { City } from "../geo/types";
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bridgeDeckGeometry } from './roadReliefGeometry';
import { conformToTerrain } from './terrainGeometry';
export function roadsGeometry(city: City, drivable: boolean | undefined, footprints = roadFootprints(city)) {
  const vertices: number[] = [];
  const decks:BufferGeometry[]=[];
  for (const road of city.roads.filter((r) => drivable === undefined || r.drivable === drivable)) {
    if(road.bridge){decks.push(bridgeDeckGeometry(city,road));continue;}
    for (const polygon of footprints.get(road) ?? []) {
      for (let i=1; i<polygon.length-1; i++) {
        const a=polygon[0], b=polygon[i], c=polygon[i+1];
        if (Math.abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))<1e-8) continue;
        for (const [x,z] of [a,b,c]) vertices.push(x,0.06,z);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  // World-aligned repeats every four metres, continuous across road junctions.
  const uv = new Float32Array(vertices.length / 3 * 2);
  for (let i = 0; i < vertices.length / 3; i++) {
    uv[i * 2] = vertices[i * 3] / 4;
    uv[i * 2 + 1] = vertices[i * 3 + 2] / 4;
  }
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const ground=conformToTerrain(g, city, 0.06);
  if(!decks.length)return ground;
  const parts=[...(ground.getAttribute("position").count?[ground]:[]),...decks];
  const merged=mergeGeometries(parts,false)!;ground.dispose();decks.forEach(g=>g.dispose());return merged;
}
