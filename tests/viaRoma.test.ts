import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Mesh, Raycaster, Vector3 } from 'three';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { createGameScene } from '../src/game/babylonScene';
import { createVehicle } from '../src/game/physics';
import type { City } from '../src/geo/types';
import { arcadeGeometry, arcadePlan } from '../src/world/viaRoma';
import { buildingChunks } from '../src/world/geometry';

const city:City=JSON.parse(readFileSync('public/data/city.json','utf8'));
city.terrain=JSON.parse(readFileSync('public/data/terrain.json','utf8'));
const plans=arcadePlan(city);

test('Via Roma keeps both covered walks open behind the columns and upper walls intact',()=>{
  assert.equal(plans.size,7);
  assert.equal(arcadePlan({...city,roads:[]}).size,0);
  for(const [b,f] of plans) {
    const before=JSON.stringify(b);
    const [{geometry}]=buildingChunks([b],city,plans);
    const mesh=new Mesh(geometry);
    const original=new Mesh(buildingChunks([b],city)[0].geometry);
    for(const fraction of [0.2,0.5,0.8]) {
      const [x,z]=f.at(f.length*fraction,1);
      const [u,v]=f.at(f.length*fraction,0);
      const distance=(y:number,target=mesh)=>new Raycaster(new Vector3(x,y,z),new Vector3(u-x,0,v-z).normalize())
        .intersectObject(target)[0]?.distance;
      assert.ok(Math.abs(distance(f.ceiling-1.6)-1-f.depth)<0.001,String(b.id));
      assert.ok(Math.abs(distance(f.ceiling+1)-distance(f.ceiling+1,original))<0.001,String(b.id));
    }
    assert.equal(JSON.stringify(b),before);
    original.geometry.dispose();
    geometry.dispose();
  }
  for(const g of Object.values(arcadeGeometry(city,plans))) {
    assert.ok(g.getAttribute('position').count>0);
    for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
    g.dispose();
  }
});

test('street visit uses three arcade batches and restores the overview without moving the car',()=>{
  const subset={...city,buildings:[...plans.keys()],areas:[],roads:city.roads.filter(r=>[81073846,81073850,45824310].includes(r.id)),treeRows:[]};
  const vehicle=createVehicle(city.spawn,subset),before={...vehicle};
  const props={city:subset,vehicle,paused:false,cameraMode:3,cameraDistance:11,engineVolume:0};
  const engine=new NullEngine(),game=createGameScene(engine,props);
  try {
    const camera=game.scene.activeCamera as ArcRotateCamera;
    const limit=camera.upperBetaLimit;
    game.update({...props,landmark:'roma'},0.1);
    game.scene.render();
    for(const name of ['buildings-arcade','arcade-floor','shop-windows'])assert.ok(game.scene.getMeshByName(name));
    assert.ok(camera.beta>1.45 && camera.radius<23);
    game.update(props,0.1);
    assert.equal(camera.upperBetaLimit,limit);
    assert.deepEqual(vehicle,before);
  } finally { game.dispose();engine.dispose(); }
});
