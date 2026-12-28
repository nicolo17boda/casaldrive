import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildingChunks } from '../src/world/geometry';
import type { Building, Terrain } from '../src/geo/types';

const house: Building = { id: 1, buildingType: 'house', height: 6.2,
  points: [[0,0],[10,0],[10,2],[0,2]] };

test('only wide residential walls get whole bays, keeping caps and short sides blank', () => {
  for (const buildingType of ['house','yes','industrial','church']) {
    const [{geometry}] = buildingChunks([{...house, buildingType}]);
    const uv = geometry.getAttribute('uv');
    let walls = 0;
    for (let i = 0; i < uv.count; i++) {
      if (uv.getY(i) === 0.0625) continue;
      assert.ok([0.125,0.375].includes(uv.getY(i)));
      assert.ok(Number.isInteger(uv.getX(i)*4));
      walls++;
    }
    assert.equal(walls, buildingType === 'house' ? 12 : 0);
    geometry.dispose();
  }
});

test('storeys stay level across a slope, with blank gables above the eaves', () => {
  const terrain: Terrain = {origin:[0,0], x:0,z:0,columns:2,rows:2,step:10,
    datum:0, source:'test', heights:[0,0.3,0,0.3]};
  const [{geometry}] = buildingChunks([{...house, points:[[0,0],[10,0],[10,8],[0,8]],
    height:8.2, roof:{shape:'gabled',height:2,heightSource:'roof:height',orientation:'along'}}],{terrain});
  const uv = geometry.getAttribute('uv'), p = geometry.getAttribute('position');
  let gable = false;
  for (let i = 0; i < uv.count; i++) {
    if (uv.getY(i) === 0.0625) continue;
    assert.ok(Math.abs(uv.getY(i)*8 - 5 - (p.getY(i)-0.3)/3.1) < 1e-5);
    if (uv.getY(i)*8 > 7.5) gable = true;
  }
  assert.ok(gable);
  geometry.dispose();
});
