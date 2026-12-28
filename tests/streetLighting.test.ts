import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { LampField } from '../src/world/streetLighting';
import { createCityWorld } from '../src/world/babylonWorld';
import { createStreetFurniture } from '../src/world/streetFurniture';
import type { City } from '../src/geo/types';

test('full light at 300 m, no three-lamp limit, stable projection and immediate relocation',()=>{
  const lamps=[0,50,100,150,200,250,300,311,700].map(x=>new Vector3(x,6.45,0));
  const field=new LampField(lamps);
  assert.ok(field.move({x:0,z:0}));
  assert.equal(field.nearby.length,8);
  const red=(x:number)=>field.pixels[4*(256*512+256+Math.floor((x-field.x)/1.5))];
  for(const x of [0,50,100,150,200,250,300])assert.ok(red(x)>235);
  assert.equal(field.move({x:11,z:0}),false);
  assert.ok(red(311)>235);
  const before=red(150);
  assert.ok(field.move({x:12,z:0}));
  assert.equal(red(150),before);
  assert.ok(field.move({x:700,z:0}));
  assert.deepEqual(field.nearby,[lamps.at(-1)]);
  assert.ok(red(700)>235);
  assert.equal(field.pixels[0],0);
  assert.equal(field.pixels.at(-4),0);
});

test('street lamps, asphalt and sidewalks share the moving field without altering surface UVs',()=>{
  const city:City={name:'night',real:false,bounds:[-900,-100,900,100],origin:[0,0],
    spawn:{x:0,z:0,yaw:0},areas:[],buildings:[],
    roads:[{id:1,name:'Main',width:7,highway:'primary',drivable:true,points:[[-800,0],[800,0]]}],
    streetDetails:{origin:[0,0],roads:{1:{lit:'yes',sidewalk:'both'}},nodes:[]}};
  const engine=new NullEngine(),scene=new Scene(engine);
  try {
    createCityWorld(scene,city);
    const street=createStreetFurniture(scene,city);
    const road=scene.getMeshByName('roads-asphalt')!;
    const material=road.material as StandardMaterial;
    const field=material.emissiveTexture!;
    assert.ok(street.mutable.includes(material));
    assert.equal(field.coordinatesIndex,1);
    assert.equal(road.getVerticesData('uv2')![0],road.getVerticesData('uv')![0]*4);
    for(const name of ['lamp-glass','sidewalk','road-paint','kerb']) {
      assert.equal((scene.getMaterialByName(name) as StandardMaterial).emissiveTexture,field);
    }
    const now=new Date(0);
    street.update(now,1,Vector3.Zero());
    assert.equal(field.level,1);
    const first=field.getTextureMatrix().clone();
    street.update(now,1,new Vector3(700,0,0));
    assert.ok(!first.equals(field.getTextureMatrix()));
    street.update(now,0,Vector3.Zero());
    assert.equal(field.level,0);
    assert.ok(scene.lights.every(l=>l.intensity===0));
  } finally {scene.dispose();engine.dispose();}
});
