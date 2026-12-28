"""Convert Mapzen Skadi N45E008 HGT.gz to the local Casale terrain grid.

Usage: python3 scripts/prepareTerrain.py /path/to/N45E008.hgt.gz
Download URL and processing provenance are written alongside the output.
Only Python standard library is needed. No city/OSM data is overwritten.
"""
import array
import gzip
import hashlib
import json
import math
from pathlib import Path
import sys

root = Path(__file__).resolve().parents[1]
city = json.loads((root / 'public/data/city.json').read_text())
source = Path(sys.argv[1])
data = gzip.decompress(source.read_bytes())
size = math.isqrt(len(data) // 2)
assert size * size * 2 == len(data) and size in (1201, 3601), 'Invalid HGT tile size'
pixels = array.array('h', data)
if sys.byteorder == 'little':
    pixels.byteswap()
origin = city['origin']
scale_z = math.pi / 180 * 6378137
scale_x = scale_z * math.cos(math.radians(origin[1]))

def sample(x, z):
    lon, lat = origin[0] + x / scale_x, origin[1] - z / scale_z
    assert 8 <= lon < 9 and 45 < lat <= 46, 'Outside N45E008 tile'
    gx, gy = (lon - 8) * (size - 1), (46 - lat) * (size - 1)
    ix, iy = int(gx), int(gy)
    u, v = gx - ix, gy - iy
    a, b = pixels[iy * size + ix:iy * size + ix + 2]
    c, d = pixels[(iy + 1) * size + ix:(iy + 1) * size + ix + 2]
    assert min(a, b, c, d) > -32768, 'DEM void: refusing to fabricate an elevation'
    return (a * (1-u) + b*u) * (1-v) + (c*(1-u) + d*u) * v

# 50 m scene grid; a 5x5 weighted low-pass at 50 m suppresses DEM surface noise.
# No vertical exaggeration. This is regional relief, not surveyed road elevation.
start_x, start_z, step, columns, rows = -6000, -3200, 50, 185, 129
regional = '--region' in sys.argv
if regional:
    start_x, columns, rows = -8000, 311, 225
kernel = [(-100,1),(-50,4),(0,6),(50,4),(100,1)]
weights = [(dx, dz, wx*wz) for dx, wx in kernel for dz, wz in kernel]
def filtered(x, z):
    return sum(sample(x+dx, z+dz)*w for dx,dz,w in weights) / 256
datum = round(filtered(city['spawn']['x'], city['spawn']['z']), 2)
heights = [round(filtered(start_x + x*step, start_z + z*step) - datum, 3)
           for z in range(rows) for x in range(columns)]
terrain = dict(origin=origin, x=start_x, z=start_z, step=step, columns=columns, rows=rows,
               datum=datum, heights=heights, source='Mapzen / AWS Terrain Tiles, Skadi N45E008')
output = root / ('public/data/region-terrain.json' if regional else 'public/data/terrain.json')
temporary = output.with_suffix('.json.tmp')
temporary.write_text(json.dumps(terrain, separators=(',', ':')) + '\n')
temporary.replace(output)
provenance = dict(source='https://s3.amazonaws.com/elevation-tiles-prod/skadi/N45/N45E008.hgt.gz',
    accessed='2026-12-28' if regional else '2026-12-01', sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(),
    format='HGT signed big-endian int16, north-to-south; WGS84/EGM96 metres',
    sourceGridSize=size, sceneStepMetres=step, datumMetres=datum,
    processing='bilinear DEM resampling; 5x5 [1,4,6,4,1] filter at 50 m; 50 m scene grid; no vertical exaggeration',
    relativeRange=[min(heights), max(heights)],
    attribution='Mapzen; Europe terrain produced using Copernicus data and information funded by the European Union - EU-DEM layers; SRTM/GMTED2010 courtesy of the U.S. Geological Survey.',
    licenseReference='https://github.com/tilezen/joerd/blob/master/docs/attribution.md',
    limitations='Coarse composite DEM, not road survey. Individual source provenance per pixel unknown. Does not resolve bridge decks, tunnels, curbs or exact river levels.')
(root / ('public/data/region-terrain-provenance.json' if regional else 'public/data/terrain-provenance.json')).write_text(json.dumps(provenance, indent=2) + '\n')
print(json.dumps({k:v for k,v in provenance.items() if k != 'attribution'}, indent=2))
