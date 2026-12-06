import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { Building } from '../geo/types';

type Plane = [number, number, number];
type Vertex = number[]; // x, y, z, r, g, b, u, v
const value = (p: Plane, v: Vertex) => p[0] * v[0] + p[1] * v[2] + p[2];

/** Clip an existing triangle, retaining its winding and interpolated attributes. */
function clip(vertices: Vertex[], plane: Plane): Vertex[] {
  const out: Vertex[] = [];
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i], b = vertices[(i + 1) % vertices.length];
    const da = value(plane, a), db = value(plane, b);
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const t = da / (da - db);
      out.push(a.map((n, k) => n + (b[k] - n) * t));
    }
  }
  return out;
}

/** Piecewise planar roof over the original triangulation, including courtyard holes.
 * Complex footprints use an oriented envelope, not a surveyed ridge layout.
 */
export function shapeRoof(input: BufferGeometry, building: Building, bottom: number, top: number): BufferGeometry {
  const roof = building.roof;
  if (!roof || roof.shape === 'flat' || roof.height <= 0) return input;
  // Minimum-area rectangle gives a stable long axis even with subdivided edges.
  let best = { area: Infinity, ux: 1, uz: 0, loU: 0, hiU: 0, loV: 0, hiV: 0 };
  const points = building.points;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 0.001) continue;
    const ux = (b[0] - a[0]) / length, uz = (b[1] - a[1]) / length;
    const us = points.map(p => p[0] * ux + p[1] * uz);
    const vs = points.map(p => -p[0] * uz + p[1] * ux);
    const loU = Math.min(...us), hiU = Math.max(...us), loV = Math.min(...vs), hiV = Math.max(...vs);
    const area = (hiU - loU) * (hiV - loV);
    if (area < best.area - 0.001) best = { area, ux, uz, loU, hiU, loV, hiV };
  }
  if (!Number.isFinite(best.area) || best.area < 0.01) return input;
  let { ux, uz, loU, hiU, loV, hiV } = best;
  const across = roof.orientation === 'across';
  if ((hiU - loU < hiV - loV) !== across) {
    [ux, uz, loU, hiU, loV, hiV] = [-uz, ux, loV, hiV, -hiU, -loU];
  }
  const half = (hiV - loV) / 2;
  if (half < 0.001) return input;
  const planes: Plane[] = [[-uz / half, ux / half, -loV / half], [uz / half, -ux / half, hiV / half]];
  if (roof.shape === 'hipped') {
    const run = Math.min(half, (hiU - loU) / 2);
    if (run < 0.001) return input;
    planes.push([ux / run, uz / run, -loU / run], [-ux / run, -uz / run, hiU / run]);
  }
  const position = input.getAttribute('position'), color = input.getAttribute('color'), uv = input.getAttribute('uv');
  const positions: number[] = [], colors: number[] = [], uvs: number[] = [];
  for (let i = 0; i < position.count; i += 3) {
    const triangle = [0, 1, 2].map(j => {
      const k = i + j;
      return [position.getX(k), position.getY(k), position.getZ(k), color.getX(k), color.getY(k), color.getZ(k), uv.getX(k), uv.getY(k)];
    });
    for (const plane of planes) {
      let polygon = triangle;
      for (const other of planes) {
        if (plane === other) continue;
        polygon = clip(polygon, plane.map((n, k) => n - other[k]) as Plane);
        if (polygon.length < 3) break;
      }
      for (let j = 1; j < polygon.length - 1; j++) {
        for (const p of [polygon[0], polygon[j], polygon[j + 1]]) {
          const fraction = Math.max(0, Math.min(1, (p[1] - bottom) / (top - bottom)));
          const height = Math.max(0, Math.min(1, value(plane, p)));
          positions.push(p[0], p[1] - fraction * roof.height * (1 - height), p[2]);
          colors.push(...p.slice(3, 6)); uvs.push(...p.slice(6, 8));
        }
      }
    }
  }
  const output = new BufferGeometry();
  output.setAttribute('position', new Float32BufferAttribute(positions, 3));
  output.setAttribute('color', new Float32BufferAttribute(colors, 3));
  output.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  output.computeVertexNormals();
  input.dispose();
  return output;
}
