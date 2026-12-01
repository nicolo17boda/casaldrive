import type { Building, City, Terrain } from './types';

export function validTerrain(value: unknown, city: City): value is Terrain {
  if (!value || typeof value !== 'object') return false;
  const t = value as Terrain;
  return Array.isArray(t.origin) && t.origin.length === 2 &&
    t.origin.every((v, i) => v === city.origin[i]) &&
    Number.isFinite(t.x) && Number.isFinite(t.z) && Number.isFinite(t.datum) &&
    Number.isFinite(t.step) && t.step > 0 &&
    Number.isInteger(t.columns) && t.columns >= 2 && t.columns <= 512 &&
    Number.isInteger(t.rows) && t.rows >= 2 && t.rows <= 512 &&
    Array.isArray(t.heights) && t.heights.length === t.columns * t.rows &&
    t.heights.every(v => Number.isFinite(v) && Math.abs(v) < 10000) &&
    t.x <= city.bounds[0] && t.z <= city.bounds[1] &&
    t.x + (t.columns - 1) * t.step >= city.bounds[2] &&
    t.z + (t.rows - 1) * t.step >= city.bounds[3];
}

/** Same two planar triangles per cell as the rendered terrain, not bilinear. */
export function terrainHeight(city: Pick<City, 'terrain'>, x: number, z: number): number {
  const t = city.terrain;
  if (!t) return 0;
  const gx = Math.max(0, Math.min(t.columns - 1, (x - t.x) / t.step));
  const gz = Math.max(0, Math.min(t.rows - 1, (z - t.z) / t.step));
  const ix = Math.min(t.columns - 2, Math.floor(gx)), iz = Math.min(t.rows - 2, Math.floor(gz));
  const u = gx - ix, v = gz - iz, index = iz * t.columns + ix;
  const a = t.heights[index], b = t.heights[index + 1];
  const c = t.heights[index + t.columns], d = t.heights[index + t.columns + 1];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v
    : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}

const foundations = new WeakMap<Terrain, WeakMap<Building, { base: number; bottom: number }>>();
export function buildingFoundation(city: Pick<City, 'terrain'>, building: Building) {
  if (!city.terrain) return { base: 0, bottom: 0 };
  let cache = foundations.get(city.terrain);
  if (!cache) { cache = new WeakMap(); foundations.set(city.terrain, cache); }
  let result = cache.get(building);
  if (!result) {
    const heights = building.points.map(([x, z]) => terrainHeight(city, x, z));
    result = { base: Math.max(...heights), bottom: Math.min(...heights) - 0.1 };
    cache.set(building, result);
  }
  return result;
}

/** Terrain attitude sampled over the wheelbase and track, in the car's local axes. */
export function terrainPose(city: Pick<City, 'terrain'>, x: number, z: number, yaw: number) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw), halfLength = 2.729 / 2, halfTrack = 1.6 / 2;
  const front = terrainHeight(city, x - sin * halfLength, z - cos * halfLength);
  const rear = terrainHeight(city, x + sin * halfLength, z + cos * halfLength);
  const right = terrainHeight(city, x + cos * halfTrack, z - sin * halfTrack);
  const left = terrainHeight(city, x - cos * halfTrack, z + sin * halfTrack);
  return { y: terrainHeight(city, x, z) + (city.terrain ? 0.06 : 0),
    pitch: Math.atan2(front - rear, halfLength * 2), roll: Math.atan2(right - left, halfTrack * 2) };
}
