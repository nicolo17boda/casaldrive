import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { createGameScene } from '../src/game/babylonScene';
import { createVehicle } from '../src/game/physics';
import type { City } from '../src/geo/types';
import { civicTowerGeometry, dialAngles, isCivicTower } from '../src/world/civicTower';

const city:City=JSON.parse(readFileSync('public/data/city.json','utf8'));
city.terrain=JSON.parse(readFileSync('public/data/terrain.json','utf8'));
const tower=city.buildings.find(isCivicTower)!;

test('tower preserves its mapped footprint vertices, total height and source data',()=>{
  const before=JSON.stringify(tower);
  const {shaft,ornament,dials,base}=civicTowerGeometry(city,tower);
  const p=shaft.getAttribute('position');
  for(const [x,z] of tower.points) {
    assert.ok(Array.from({length:p.count},(_,i)=>Math.hypot(p.getX(i)-x,p.getZ(i)-z)).some(d=>d<0.0001));
  }
  for(const mesh of [shaft,ornament,dials]) {
    mesh.computeBoundingBox();
    assert.ok(mesh.getAttribute('position').array.every(Number.isFinite));
    assert.ok(mesh.boundingBox!.max.y<=base+tower.height+1e-4);
  }
  assert.ok(Math.abs(ornament.boundingBox!.max.y-base-60)<1e-4);
  assert.ok(dials.boundingBox!.max.y<shaft.boundingBox!.max.y);
  assert.equal(JSON.stringify(tower),before);
  for(const mesh of [shaft,ornament,dials])mesh.dispose();
});

test('clock hands follow Rome local time and summer time',()=>{
  const winter=dialAngles(new Date('2026-01-15T11:30:00Z'));
  const summer=dialAngles(new Date('2026-07-15T11:30:00Z'));
  assert.ok(Math.abs(winter.minute-Math.PI)<1e-12);
  assert.equal(winter.hour,Math.PI/12);
  assert.equal(summer.hour,Math.PI/4);
});

test('tower inspection targets the dials without moving the car or duplicating the generic tower',()=>{
  const engine=new NullEngine();
  const subset={...city,buildings:[tower],areas:[],roads:[],treeRows:[]};
  const vehicle=createVehicle(city.spawn,subset);
  const props={city:subset,vehicle,paused:false,cameraMode:3,cameraDistance:11,engineVolume:0};
  const game=createGameScene(engine,props);
  try {
    const start={...vehicle};
    const overview=game.scene.activeCamera as ArcRotateCamera;
    const original=overview.radius;
    const meshes=game.scene.meshes.filter(m=>m.name.startsWith('buildings-'));
    assert.equal(meshes.length,3);
    const dial=game.scene.getMeshByName('buildings-tower-clock')!;
    game.update({...props,landmark:'tower'},0.1);
    assert.ok(overview.target.equalsWithEpsilon(dial.getBoundingInfo().boundingBox.centerWorld));
    assert.ok(overview.radius<40);
    overview.radius=18;
    game.update({...props,landmark:'tower'},0.1);
    assert.equal(overview.radius,18);
    game.update(props,0.1);
    assert.ok(Math.abs(overview.radius-original)<0.001);
    assert.deepEqual(vehicle,start);
  } finally { game.dispose();engine.dispose(); }
});

import { historicGeometry, isCastle, isDuomo } from '../src/world/historicCentre';
import { streetPlan } from '../src/world/streetPlan';
import { stripCorners } from '../src/world/streetGeometry';
import { inside } from '../src/game/collision';
import { Mesh, Raycaster, Vector3 } from 'three';

test('castle courts stay open and both monuments replace their generic buildings',()=>{
  const castle=city.buildings.find(isCastle)!,duomo=city.buildings.find(isDuomo)!;
  const {walls,details}=historicGeometry(city,castle);
  const shell=new Mesh(walls);
  assert.equal(castle.holes!.length,4);
  for(const ring of castle.holes!) {
    const x=ring.reduce((sum,p)=>sum+p[0],0)/ring.length;
    const z=ring.reduce((sum,p)=>sum+p[1],0)/ring.length;
    assert.ok(inside(x,z,ring));
    assert.equal(new Raycaster(new Vector3(x,150,z),new Vector3(0,-1,0)).intersectObject(shell).length,0);
  }
  walls.dispose();details.dispose();
  const subset={...city,buildings:[castle,duomo],areas:[],roads:[],treeRows:[]};
  const vehicle=createVehicle(city.spawn,subset),before={...vehicle};
  const props={city:subset,vehicle,paused:false,cameraMode:3,cameraDistance:11,engineVolume:0};
  const engine=new NullEngine(),game=createGameScene(engine,props);
  try {
    const meshes=game.scene.meshes.filter(m=>m.name.startsWith('buildings-'));
    assert.equal(meshes.length,4);
    for(const m of meshes)assert.ok(m.getVerticesData('position')!.every(Number.isFinite));
    const camera=game.scene.activeCamera as ArcRotateCamera;
    for(const landmark of ['castle','piazza','duomo'] as const) {
      game.update({...props,landmark},0.1);
      game.scene.render();
      assert.equal(camera.target.x,{castle:-479,piazza:-370,duomo:-6}[landmark]);
      assert.ok(camera.radius>40);
    }
    assert.deepEqual(vehicle,before);
  } finally { game.dispose();engine.dispose(); }
});

test('parking paint is confined to the two mapped Piazza Castello lots',()=>{
  const areas=city.areas.filter(a=>[4703602,53775143].includes(a.id));
  const roads=city.roads.filter(r=>r.points.some(([x,z])=>x>-530&&x<-250&&z>-140&&z<160));
  const plan=streetPlan({...city,areas,roads,streetDetails:JSON.parse(readFileSync('public/data/street-details.json','utf8'))});
  const paint=plan.markings.filter(s=>s.kind==='parking');
  assert.ok(paint.length>100);
  for(const s of paint)assert.ok(areas.some(a=>stripCorners(s).every(p=>inside(...p,a.points))));
});
