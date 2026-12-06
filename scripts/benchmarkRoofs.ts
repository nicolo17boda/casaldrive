import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { buildingChunks } from '../src/world/geometry';
import type { City } from '../src/geo/types';

const source = readFileSync('public/data/city.json', 'utf8');
const city: City = JSON.parse(source);
city.terrain = JSON.parse(readFileSync('public/data/terrain.json', 'utf8'));
function measure(flat: boolean) {
  const chunks = buildingChunks(flat ? city.buildings.map(b => ({ ...b, roof: undefined })) : city.buildings, city);
  let triangles = 0, bytes = 0;
  for (const { geometry } of chunks) {
    triangles += geometry.getAttribute('position').count / 3;
    for (const attr of Object.values(geometry.attributes)) bytes += attr.array.byteLength;
    geometry.dispose();
  }
  return { batches: chunks.length, triangles, bytes };
}
console.log(JSON.stringify({
  datasetSha256: createHash('sha256').update(source).digest('hex'),
  roofs: city.buildings.reduce<Record<string, number>>((counts, b) => {
    const kind = b.roof?.shape ?? 'unspecified'; counts[kind] = (counts[kind] ?? 0) + 1; return counts;
  }, {}),
  before: measure(true), after: measure(false),
  limitations: 'Uncompacted building geometry only, with local terrain. No GPU or FPS measurement. Roof rise and ridge layout are estimated where absent from OSM.',
}, null, 2));
