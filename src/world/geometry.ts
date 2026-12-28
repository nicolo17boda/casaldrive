import { tunnelCeiling } from '../geo/roadElevation';
import type { arcadePlan } from './viaRoma';
import { mapFacadeBays, alignStoreys } from './facades';
import { BufferGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, Path, Shape } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Building, City, Point } from "../geo/types";
import { shapeRoof } from './roofGeometry';
import { buildingFoundation } from '../geo/terrain';

export function shape(points: Point[], holes: Point[][] = []) {
  const s = new Shape();
  points.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
  s.closePath();
  for (const ring of holes) {
    const hole = new Path();
    ring.forEach(([x,z],i) => i ? hole.lineTo(x,-z) : hole.moveTo(x,-z));
    hole.closePath();
    s.holes.push(hole);
  }
  return s;
}

/** Static 200 m batches retain courtyard holes and allow district-level culling. */
export function buildingChunks(buildings: Building[], city: Pick<City, 'terrain'|'places'> = {}, arcades?:ReturnType<typeof arcadePlan>) {
  const span=city.places?1000:400;
  const chunks = new Map<string, BufferGeometry[]>();
  const walls = ["#d9c9ae", "#c5b49e", "#d4b494", "#c6bda9", "#e5d6be"].map(c => new Color(c));
  const roofs = ["#ad7158", "#96624f", "#bb8264", "#a97b65", "#b28b75"].map(c => new Color(c));
  for (const building of buildings) {
    const { base, bottom } = buildingFoundation(city, building);
    const arcade=arcades?.get(building);
    const start=arcade?.ceiling ?? (building.groundParts?base+tunnelCeiling:bottom);
    let geometry: BufferGeometry = new ExtrudeGeometry(shape(building.points, building.holes), {
      depth: building.height + base - start, bevelEnabled: false,
    });
    const palette = Math.abs(building.id) % walls.length;
    const colors = new Float32Array(geometry.getAttribute("position").count * 3);
    for (const group of geometry.groups) {
      const color = group.materialIndex === 0 ? roofs[palette] : walls[palette];
      for (let i = group.start; i < group.start + group.count; i++) color.toArray(colors, i * 3);
    }
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, start, 0);
    mapFacadeBays(geometry, building, base - bottom);
    geometry = shapeRoof(geometry, building, bottom, base + building.height);
    alignStoreys(geometry, building, base);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    const key = `${Math.floor((box.min.x + box.max.x) / span)},${Math.floor((box.min.z + box.max.z) / span)}`;
    const bucket = chunks.get(key) ?? [];
    for(const part of arcade?[{points:arcade.ground,holes:building.holes}]:building.groundParts??[]) {
      const shop=new ExtrudeGeometry(shape(part.points,part.holes),{
        depth:start-bottom,bevelEnabled:false,
      }).rotateX(-Math.PI/2).translate(0,bottom,0);
      const uv=shop.getAttribute('uv');
      const tint=new Float32Array(uv.count*3);
      for(let i=0;i<uv.count;i++) {
        uv.setXY(i,0.125,0.0625);
        walls[palette].toArray(tint,i*3);
      }
      shop.setAttribute('color',new Float32BufferAttribute(tint,3));
      bucket.push(shop);
    }
    bucket.push(geometry);
    chunks.set(key, bucket);
  }
  return [...chunks].map(([key, parts]) => {
    const geometry = mergeGeometries(parts, false)!;
    geometry.computeBoundingSphere();
    parts.forEach(part => part.dispose());
    return { key, geometry };
  });
}
