import { extractStreetDetails } from '../../src/geo/streetDetails';
import { mkdir, writeFile, rename, readFile } from "node:fs/promises";
import { convert, geojson, type OsmWay } from "./convert";
import { normalize } from "./normalize";
import { parseBbox, overpassQuery } from './region';
const bbox = parseBbox(process.env.OSM_BBOX);
const query = overpassQuery(bbox);
const apiUrl = `https://api.openstreetmap.org/api/0.6/map.json?bbox=${bbox[1]},${bbox[0]},${bbox[3]},${bbox[2]}`;
const endpoints = [
  apiUrl,
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
async function main() {
  let raw: { elements: OsmWay[]; osm3s?: unknown } | undefined;
  let source = "local OSM input";
  const input = process.argv[2];
  if (input) {
    raw = JSON.parse(await readFile(input, "utf8"));
    source = process.env.OSM_SOURCE_URL ?? "local OSM input";
  }
  else {
    // The map API rejects dense/large requests. Fetch four complete quadrants
    // and deduplicate by OSM type/id before reconstructing relation rings.
    if ((bbox[2]-bbox[0])*(bbox[3]-bbox[1]) > 0.003) {
      const midLat=(bbox[0]+bbox[2])/2, midLon=(bbox[1]+bbox[3])/2;
      const tiles = [[bbox[1],bbox[0],midLon,midLat], [midLon,bbox[0],bbox[3],midLat],
        [bbox[1],midLat,midLon,bbox[2]], [midLon,midLat,bbox[3],bbox[2]]];
      try {
        const merged = new Map<string,OsmWay>();
        for (const tile of tiles) {
          const url=`https://api.openstreetmap.org/api/0.6/map.json?bbox=${tile}`;
          console.log(`Downloading ${url}`);
          const response=await fetch(url,{headers:{'User-Agent':'CasalDrive/0.1 (local map prototype)'},signal:AbortSignal.timeout(60000)});
          if(!response.ok) throw new Error(`HTTP ${response.status}`);
          const data=await response.json() as {elements:OsmWay[]};
          if(!data.elements?.length) throw new Error('Empty map tile');
          for(const element of data.elements) merged.set(`${element.type}/${element.id}`,element);
        }
        raw={elements:[...merged.values()]};
        source=`${apiUrl}&download=2x2-tiles`;
      } catch(error) { console.warn(String(error)); }
    }
    for (const endpoint of raw ? [] : endpoints) {
      try {
        console.log(`Downloading ${endpoint}`);
        const response = await fetch(endpoint, {
          ...(endpoint === apiUrl ? {} : {method: "POST", body: new URLSearchParams({data:query})}),
          headers: { "User-Agent": "CasalDrive/0.1 (local map prototype)" },
          signal: AbortSignal.timeout(45000),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        raw = (await response.json()) as typeof raw;
        source = endpoint;
        break;
      } catch (error) {
        console.warn(String(error));
      }
    }
  }
  if (!raw?.elements?.length)
    throw new Error(
      "OSM unavailable or empty. Existing data retained; application can use the labeled test circuit.",
    );
  const elements = normalize(raw.elements);
  const city = convert(elements, bbox);
  if (!city.buildings.length)
    throw new Error("No buildings returned; refusing to replace city");
  await mkdir("public/data", { recursive: true });
  await writeFile(
    "public/data/source.geojson",
    JSON.stringify(geojson(elements)),
  );
  await writeFile(
    "public/data/provenance.json",
    JSON.stringify(
      {
        source,
        query: source.includes("overpass") ? query : null,
        bbox,
        downloadedAt: new Date().toISOString(),
        osm3s: raw.osm3s,
        attribution: "© OpenStreetMap contributors",
        license: "ODbL-1.0",
        copyright: "https://www.openstreetmap.org/copyright",
        projection:
          "Local equirectangular, WGS84 radius 6378137, X east / Z south, metres",
        origin: city.origin,
        counts: { roads: city.roads.length, buildings: city.buildings.length, areas: city.areas.length },
        limitations:
          "OSM polygons and assembled multipolygon courtyards. Incomplete relations skipped. Terrain loaded separately; bridge decks follow the DEM; underground tunnels excluded. Heights estimated where absent.",
      },
      null,
      2,
    ),
  );
  await writeFile("public/data/street-details.json", JSON.stringify(extractStreetDetails(city, raw.elements)));
  await writeFile("public/data/city.json.tmp", JSON.stringify(city));
  await rename("public/data/city.json.tmp", "public/data/city.json");
  console.log(
    `Saved ${city.roads.length} roads, ${city.buildings.length} buildings, ${city.areas.length} areas. Spawn: ${JSON.stringify(city.spawn)}`,
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
