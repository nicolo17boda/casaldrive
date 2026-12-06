import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { buildingChunks } from '../src/world/geometry';
import type { City } from '../src/geo/types';

test('batched buildings preserve metre scale, roof height and open courtyards', () => {
  const chunks = buildingChunks([{ id: 1, height: 12,
    points: [[0,0],[20,0],[20,20],[0,20]],
    holes: [[[5,5],[15,5],[15,15],[5,15]]],
  }]);
  const geometry = chunks[0].geometry;
  geometry.computeBoundingBox();
  assert.ok(Math.abs(geometry.boundingBox!.max.y - 12) < 1e-6);
  assert.equal(geometry.boundingBox!.max.z, 20);
  const material = new MeshBasicMaterial();
  const mesh = new Mesh(geometry, material);
  const courtyard = new Raycaster(new Vector3(10, 30, 10), new Vector3(0,-1,0));
  assert.equal(courtyard.intersectObject(mesh).length, 0);
  const roof = new Raycaster(new Vector3(2, 30, 2), new Vector3(0,-1,0));
  assert.ok(roof.intersectObject(mesh).some(hit => Math.abs(hit.point.y - 12) < 1e-6));
  const colors = geometry.getAttribute('color');
  const normals = geometry.getAttribute('normal');
  let roofIndex = -1, wallIndex = -1;
  for (let i = 0; i < normals.count; i++) {
    if (normals.getY(i) > .99) roofIndex = i;
    if (Math.abs(normals.getY(i)) < .01) wallIndex = i;
  }
  assert.ok(roofIndex >= 0 && wallIndex >= 0);
  assert.notEqual(colors.getX(roofIndex), colors.getX(wallIndex));
  geometry.dispose(); material.dispose();
});

test('real city batches have finite bounds and substantially fewer building meshes', () => {
  const city: City = JSON.parse(readFileSync('public/data/city.json', 'utf8'));
  const chunks = buildingChunks(city.buildings);
  assert.ok(chunks.length > 1 && chunks.length < city.buildings.length / 5);
  for (const { geometry } of chunks) {
    assert.ok(Number.isFinite(geometry.boundingSphere!.radius));
    assert.equal(geometry.getAttribute('position').count, geometry.getAttribute('color').count);
    geometry.dispose();
  }
});

for (const roofShape of ['gabled', 'hipped'] as const) {
  test(`${roofShape} roof keeps ridge height, slopes, wall joins and courtyard opening`, () => {
    const building = { id: 2, height: 12, points: [[0,0],[20,0],[20,10],[0,10]] as [number,number][],
      roof: { shape: roofShape, height: 3, heightSource: 'roof:height' as const, orientation: 'along' as const } };
    const chunks = buildingChunks([building]);
    const geometry = chunks[0].geometry;
    const material = new MeshBasicMaterial();
    const mesh = new Mesh(geometry, material);
    const roofAt = (x: number, z: number) => new Raycaster(new Vector3(x, 30, z), new Vector3(0,-1,0)).intersectObject(mesh)[0]?.point.y;
    assert.ok(Math.abs(roofAt(10,5) - 12) < 1e-5);
    assert.ok(Math.abs(roofAt(10,1) - 9.6) < 1e-5);
    assert.ok(Math.abs(roofAt(1,5) - (roofShape === 'hipped' ? 9.6 : 12)) < 1e-5);
    geometry.computeBoundingBox();
    assert.ok(Math.abs(geometry.boundingBox!.min.y) < 1e-6);
    assert.ok(Math.abs(geometry.boundingBox!.max.y - 12) < 1e-5);
    const wall = new Raycaster(new Vector3(10,8,-2), new Vector3(0,0,1));
    assert.ok(wall.intersectObject(mesh).length > 0);
    for (const attr of Object.values(geometry.attributes)) for (const n of attr.array) assert.ok(Number.isFinite(n));
    geometry.dispose();
    const courtyard = buildingChunks([{...building, holes:[[[8,3],[12,3],[12,7],[8,7]]]}])[0].geometry;
    const holeMesh = new Mesh(courtyard, material);
    assert.equal(new Raycaster(new Vector3(10,30,5),new Vector3(0,-1,0)).intersectObject(holeMesh).length,0);
    courtyard.dispose(); material.dispose();
  });
}

test('across roof orientation rotates the ridge on translated, rotated footprints', () => {
  const angle = 0.63;
  const transform = (x:number,z:number):[number,number] => [900+x*Math.cos(angle)-z*Math.sin(angle),-700+x*Math.sin(angle)+z*Math.cos(angle)];
  const geometry = buildingChunks([{id:3,height:12,points:[transform(0,0),transform(20,0),transform(20,10),transform(0,10)],
    roof:{shape:'gabled',height:3,heightSource:'estimated',orientation:'across'}}])[0].geometry;
  const material = new MeshBasicMaterial(), mesh = new Mesh(geometry,material);
  for(const [x,z,height] of [[10,1,12],[2,5,9.6]]) {
    const p=transform(x,z);
    const hit=new Raycaster(new Vector3(p[0],30,p[1]),new Vector3(0,-1,0)).intersectObject(mesh)[0];
    assert.ok(Math.abs(hit.point.y-height)<0.001);
  }
  geometry.dispose();material.dispose();
});
