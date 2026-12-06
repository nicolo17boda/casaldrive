import { readFile, writeFile, rename } from 'node:fs/promises';
import type { City } from '../../src/geo/types';
const city: City = JSON.parse(await readFile('public/data/city.json', 'utf8'));
const source = JSON.parse(await readFile('public/data/source.geojson', 'utf8')) as {
  features: { id: string; properties: Record<string, string> }[] };
const tags = new Map(source.features.map(f => [f.id, f.properties]));
let tagged = 0;
for (const feature of [...city.roads, ...city.areas]) {
  const properties = tags.get(`way/${feature.id}`) ?? tags.get(`relation/${Math.floor(-feature.id / 100)}`);
  if (!properties) throw new Error(`Missing source for ${feature.id}`);
  if (properties.surface) { feature.surface = properties.surface; tagged++; }
  if ('kind' in feature && properties.amenity === 'parking') feature.parking = true;
}
await writeFile('public/data/city.json.tmp', JSON.stringify(city));
await rename('public/data/city.json.tmp', 'public/data/city.json');
console.log(`Preserved ${tagged} original surface tags; ${city.areas.filter(a=>a.parking).length} parking polygons.`);
