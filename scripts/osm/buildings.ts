import { readFile, writeFile, rename } from 'node:fs/promises';
import { buildingDimensions } from '../../src/geo/buildingDimensions';
import type { City } from '../../src/geo/types';

const city: City = JSON.parse(await readFile('public/data/city.json', 'utf8'));
const source = JSON.parse(await readFile('public/data/source.geojson', 'utf8')) as {
  features: { id: string; properties: Record<string, string> }[] };
// Relation-derived IDs follow the same synthetic negative IDs as normalize.ts.
const tags = new Map(source.features.map(f => [f.id, f.properties]));
let changed = 0;
for (const building of city.buildings) {
  const properties = tags.get(`way/${building.id}`) ?? source.features.find(f =>
    f.id.startsWith('relation/') && Number(f.id.split('/')[1]) === Math.floor(-building.id / 100))?.properties;
  if (!properties) throw new Error(`Missing source for building ${building.id}`);
  const dimensions = buildingDimensions(properties);
  if (building.height !== dimensions.height) changed++;
  Object.assign(building, dimensions);
}
await writeFile('public/data/city.json.tmp', JSON.stringify(city));
await rename('public/data/city.json.tmp', 'public/data/city.json');
console.log(`Updated ${changed}/${city.buildings.length} building heights; source recorded on every building.`);
