import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { City, Point } from '../geo/types';
import { terrainHeight } from '../geo/terrain';

/** Clip a convex polygon by a half plane; preserves the source winding. */
function clip(polygon: Point[], distance: (p: Point) => number): Point[] {
  const result: Point[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    const da = distance(a), db = distance(b);
    if (da >= -1e-8) result.push(a);
    if ((da >= 0) !== (db >= 0)) {
      const t = da / (da - db);
      result.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return result;
}

function geometry(vertices: number[]) {
  const result = new BufferGeometry();
  result.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  const uv = [];
  for (let i = 0; i < vertices.length; i += 3) uv.push(vertices[i] / 4, vertices[i + 2] / 4);
  result.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  result.computeVertexNormals();
  return result;
}

/** Split surfaces at terrain cell edges AND diagonals: no buried asphalt,
 * gaps at junctions, or different heights where two road strips overlap. */
export function conformToTerrain(source: BufferGeometry, city: City, offset: number) {
  const t = city.terrain;
  if (!t) return source;
  const vertices: number[] = [];
  const positions = source.getAttribute('position'), indices = source.index;
  const count = indices ? indices.count : positions.count;
  const emit = (polygon: Point[]) => {
    for (let i = 1; i < polygon.length - 1; i++) {
      const [a, b, c] = [polygon[0], polygon[i], polygon[i + 1]];
      if (Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])) < 1e-8) continue;
      for (const [x, z] of [a, b, c]) vertices.push(x, terrainHeight(city, x, z) + offset, z);
    }
  };
  for (let i = 0; i < count; i += 3) {
    const triangle: Point[] = [0, 1, 2].map(j => {
      const k = indices ? indices.getX(i + j) : i + j;
      return [positions.getX(k), positions.getZ(k)];
    });
    const x0 = Math.floor((Math.min(...triangle.map(p => p[0])) - t.x) / t.step);
    const x1 = Math.floor((Math.max(...triangle.map(p => p[0])) - t.x) / t.step);
    const z0 = Math.floor((Math.min(...triangle.map(p => p[1])) - t.z) / t.step);
    const z1 = Math.floor((Math.max(...triangle.map(p => p[1])) - t.z) / t.step);
    // Outside the sampled grid the height sampler clamps to its boundary.
    // Keep outlying OSM geometry rather than silently dropping it.
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const left = t.x + x * t.step, top = t.z + z * t.step;
      let poly = clip(triangle, p => p[0] - left);
      poly = clip(poly, p => left + t.step - p[0]);
      poly = clip(poly, p => p[1] - top);
      poly = clip(poly, p => top + t.step - p[1]);
      if (poly.length < 3) continue;
      if (x < 0 || z < 0 || x >= t.columns - 1 || z >= t.rows - 1) emit(poly);
      else {
        emit(clip(poly, p => t.step - (p[0] - left) - (p[1] - top)));
        emit(clip(poly, p => (p[0] - left) + (p[1] - top) - t.step));
      }
    }
  }
  source.dispose();
  return geometry(vertices);
}

export function terrainGeometry(city: City) {
  const t = city.terrain!;
  const vertices: number[] = [];
  for (let z = 0; z < t.rows - 1; z++) for (let x = 0; x < t.columns - 1; x++) {
    // Upward winding in right-handed X/Y/Z coordinates.
    for (const [dx, dz] of [[0,0],[0,1],[1,0],[1,0],[0,1],[1,1]]) {
      vertices.push(t.x + (x+dx)*t.step, t.heights[(z+dz)*t.columns+x+dx], t.z+(z+dz)*t.step);
    }
  }
  return geometry(vertices);
}
