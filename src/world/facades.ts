import type { BufferGeometry } from 'three';
import type { Building } from '../geo/types';

const residential = new Set(['residential', 'apartments', 'house', 'detached']);
const tile = 128;
export const width = 4 * tile, height = 8 * tile;

// Four bays across, six storeys between blank strips for foundations and gables.
// The texture wraps horizontally. Row zero starts at the bottom of the mesh.
export function facadePixels() {
  const pixels = new Uint8Array(width * height * 4);
  let seed = 43;
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / tile), h = y % tile;
    for (let x = 0; x < width; x++) {
      const bay = Math.floor(x / tile), d = Math.abs(x % tile - 63.5);
      const variant = (bay * 3 + row * 5 + bay * row) % 7;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const grain = (seed >>> 28) - 8;
      let r = 247, g = 247, b = 247;
      if (row > 0 && row < 7) {
        if (row === 1 && h < 17) {
          r = g = b = h < 14 ? 181 : h === 14 ? 142 : 231;
        }
        // Sill shadow, stone surround, louvred shutters and recessed glazing.
        if (d < 32 && h >= 29 && h < 36) r = g = b = 240 - (h - 29) * 13;
        if (d < 32 && h >= 36 && h < 41) r = g = b = h < 38 ? 184 : 255;
        if (d < 30 && h >= 41 && h < 105) r = g = b = h > 101 ? 220 : 255;
        if (d >= 27 && d < 50 && h >= 41 && h < 102 && variant !== 3) {
          const slat = d < 30 || d > 47 || h % 4 === 0 ? 57 : 88;
          r = slat; g = slat + 26; b = slat + 19;
        }
        if (d < 26 && h >= 41 && h < 102) {
          const light = h > 94 || d > 22 ? 0 : (h - 41) * 0.95;
          r = 43 + light; g = 57 + light; b = 72 + light * 1.4;
          if (d < 2 || h === 83 || h === 84) r = g = b = 163;
          if (variant < 3 && h > 56 + variant * 14) r = g = b = h % 3 ? 154 : 109;
          if (d > 23 || h < 44 || h > 98) r = g = b = 53;
        }
      }
      const i = (y * width + x) * 4;
      pixels[i] = Math.min(255, r + grain);
      pixels[i+1] = Math.min(255, g + grain);
      pixels[i+2] = Math.min(255, b + grain);
      pixels[i+3] = 255;
    }
  }
  return pixels;
}

// ExtrudeGeometry emits six consecutive vertices per wall, including courtyards.
// Assign whole bays before roof clipping so split triangles retain continuous U.
export function mapFacadeBays(mesh: BufferGeometry, building: Building, foundationDepth: number) {
  const uv = mesh.getAttribute('uv'), p = mesh.getAttribute('position');
  const rise = building.height - (building.roof?.height ?? 0);
  const floors = Math.round(rise / 3.1);
  const eligible = residential.has(building.buildingType ?? '') && rise >= 2.5 && floors <= 6;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.125, 0);
  // Pitched roofs use the top rows. Avoid exposing a preceding row below
  // ground floor on steep terrain.
  if (!eligible || (building.roof?.height && foundationDepth > 0.55)) return;
  for (const group of mesh.groups) {
    if (group.materialIndex !== 1) continue;
    for (let i = group.start; i < group.start + group.count; i += 6) {
      const dx = p.getX(i+1) - p.getX(i), dz = p.getZ(i+1) - p.getZ(i);
      const length = Math.hypot(dx, dz);
      if (length < 2.6) continue;
      const bays = Math.round(length / 3.4);
      const start = Math.abs(building.id + i / 6) % 4;
      for (let k = i; k < i+6; k++) {
        const along = ((p.getX(k)-p.getX(i))*dx + (p.getZ(k)-p.getZ(i))*dz) / (length*length);
        uv.setXY(k, (start + along*bays)/4, 1);
      }
    }
  }
}

// V is a wall marker until the final heights are known. Clamp sampling beyond
// the atlas, never the vertices, so sloping foundations don't tilt the windows.
export function alignStoreys(mesh: BufferGeometry, building: Building, base: number) {
  const uv = mesh.getAttribute('uv'), p = mesh.getAttribute('position');
  const rise = building.height - (building.roof?.height ?? 0);
  const floors = Math.round(rise / 3.1);
  const first = building.roof?.height ? 7 - floors : 1;
  for (let i = 0; i < uv.count; i++) {
    uv.setY(i, uv.getY(i) ? (first + (p.getY(i) - base) * floors / rise) / 8 : 0.0625);
  }
}
