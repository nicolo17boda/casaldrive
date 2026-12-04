import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildingDimensions } from '../src/geo/buildingDimensions';

test('building height keeps units and roof semantics, rejects ambiguous measurements', () => {
  assert.equal(buildingDimensions({height:'30 ft'}).height,9.144);
  assert.equal(buildingDimensions({height:'12', 'roof:height':'3'}).height,12);
  assert.equal(buildingDimensions({'building:levels':'2','roof:height':'2'}).height,8.2);
  assert.equal(buildingDimensions({height:'12;15'}).heightSource,'estimated');
  assert.equal(buildingDimensions({height:'100'}).height,100);
});
test('small utility buildings do not inherit residential height', () => {
  assert.equal(buildingDimensions({building:'garage'}).height,3.1);
  assert.equal(buildingDimensions({building:'industrial'}).height,6.2);
  assert.equal(buildingDimensions({building:'garage',height:'6'}).height,6);
});
