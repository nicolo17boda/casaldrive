import { readFile, writeFile } from 'node:fs/promises';
import { extractStreetDetails } from '../../src/geo/streetDetails';
const input=process.argv[2];
if(!input) throw new Error('Provide the raw OSM JSON, including tagged nodes.');
const city=JSON.parse(await readFile('public/data/city.json','utf8'));
const raw=JSON.parse(await readFile(input,'utf8'));
const details=extractStreetDetails(city,raw.elements);
await writeFile('public/data/street-details.json',JSON.stringify(details));
console.log(`Preserved ${Object.keys(details.roads).length} road tag sets and ${details.nodes.length} mapped street nodes.`);
