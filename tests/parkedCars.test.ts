import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import type { City } from '../src/geo/types';
import { projectRoad } from '../src/geo/roadElevation';
import { parkingWidth } from '../src/geo/roadWidths';
import { streetPlan } from '../src/world/streetPlan';
import { treePlan } from '../src/world/treePlan';
import { parkedPlan } from '../src/world/parkedPlan';
import { createParkedCars } from '../src/world/parkedCars';
import { inside, moveVehicle, vehicleCollides } from '../src/game/collision';

const read=(key:string)=>JSON.parse(readFileSync('public/data/'+key+'.json','utf8'));
const city:City={...read('city'),terrain:read('terrain'),streetDetails:read('street-details')};
const layout=streetPlan(city),trees=treePlan(city,layout),cars=parkedPlan(city,layout,trees);

test('parked cars occupy marked lots or tagged parallel lanes, with repeatable gaps',()=>{
  assert.deepEqual(cars,parkedPlan(city,layout,trees));
  assert.ok(cars.length>100 && cars.length<layout.parking!.length);
  assert.equal(new Set(cars.map(c=>c.model)).size,3);
  assert.equal(new Set(cars.map(c=>c.paint)).size,10);
  assert.ok(cars.some(c=>c.parallel));
  const lots=city.areas.filter(a=>[4703602,53775143].includes(a.id));
  for(const car of cars) {
    const {x,z,obstacle}=car;
    assert.ok(Math.hypot(x-city.spawn.x,z-city.spawn.z)>10);
    if(!car.parallel) {
      assert.ok(lots.some(a=>obstacle.points.every(p=>inside(...p,a.points))));
    } else {
      const road=city.roads.find(r=>r.id===car.roadId)!;
      const p=projectRoad(road,x,z);
      const side=(z-p.z)*p.tx-(x-p.x)*p.tz>0?'right':'left';
      assert.equal(parkingWidth(city.streetDetails!.roads[road.id],side),2);
      for(const corner of obstacle.points) {
        const d=projectRoad(road,...corner).distance;
        assert.ok(d<road.width/2 && d>road.width/2-2);
      }
    }
    assert.ok(!vehicleCollides(x,z,car.yaw,cars.filter(c=>c!==car).map(c=>c.obstacle)));
    assert.ok(!layout.props.some(p=>inside(...p.point,obstacle.points)));
    assert.ok(!trees.some(t=>inside(t.x,t.z,obstacle.points)));
  }
  assert.deepEqual(parkedPlan(city,{...layout,parking:[]},trees),[]);
});

test('swept collision stops the player before a parked vehicle',()=>{
  const {x,z,yaw,obstacle}=cars[0];
  const dx=Math.sin(yaw),dz=Math.cos(yaw);
  const result=moveVehicle({x:x-10*dx,z:z-10*dz,yaw},20*dx,20*dz,0,{...city,buildings:[obstacle]});
  assert.ok(result.collision && result.distance>4 && result.distance<7);
  assert.ok(!vehicleCollides(result.x,result.z,yaw,[obstacle]));
});

test('six instanced meshes cover the fleet with finite transforms and expanded bounds',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  try {
    assert.equal(createParkedCars(scene,[]).length,0);
    const meshes=createParkedCars(scene,cars);
    assert.equal(meshes.length,6);
    assert.equal(meshes.reduce((sum,m)=>sum+m.thinInstanceCount,0),cars.length*2);
    for(const mesh of meshes) {
      const bounds=mesh.getBoundingInfo().boundingBox;
      for(const m of mesh.thinInstanceGetWorldMatrices()) {
        assert.ok(m.asArray().every(Number.isFinite));
        assert.ok(bounds.intersectsPoint(m.getTranslation().addInPlaceFromFloats(0,0.6,0)));
      }
    }
  } finally { scene.dispose();engine.dispose(); }
});
