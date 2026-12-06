import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { roadSurface, surfaceKind, paintableSurface } from '../src/geo/surfaces';
import { createCityWorld } from '../src/world/babylonWorld';
import { surfacePixels } from '../src/world/surfaceMaterials';
import { streetPlan } from '../src/world/streetPlan';
import type { City } from '../src/geo/types';

test('bundled surfaces retain the original OSM tag and parking identity',()=>{
  const city:City=JSON.parse(readFileSync('public/data/city.json','utf8'));
  const source=JSON.parse(readFileSync('public/data/source.geojson','utf8'));
  const tags=new Map<string,Record<string,string>>(source.features.map((f:{id:string;properties:Record<string,string>})=>[f.id,f.properties]));
  let count=0;
  for(const feature of [...city.roads,...city.areas]) {
    const t=tags.get(`way/${feature.id}`)??tags.get(`relation/${Math.floor(-feature.id/100)}`)!;
    assert.equal(feature.surface,t.surface);
    if('kind' in feature)assert.equal(!!feature.parking,t.amenity==='parking');
    if(feature.surface)count++;
  }
  assert.ok(count>1700);
});

test('gravel roads get no inferred lane paint; missing surfaces use documented fallbacks',()=>{
  const city:City={name:'surfaces',real:false,origin:[0,0],bounds:[-100,-100,100,100],spawn:{x:0,z:0,yaw:0},buildings:[],areas:[],
    roads:[{id:1,name:'road',points:[[0,-70],[0,70]],width:7,drivable:true,highway:'residential',surface:'gravel'}],
    streetDetails:{origin:[0,0],nodes:[],roads:{1:{lanes:'2'}}}};
  assert.equal(roadSurface(city,city.roads[0]),'gravel');
  assert.equal(streetPlan(city).markings.length,0);
  delete city.roads[0].surface;
  assert.ok(streetPlan(city).markings.length>0);
  assert.equal(surfaceKind('unknown','asphalt'),'asphalt');
  for(const kind of ['earth','gravel','grass','wood'] as const)assert.equal(paintableSurface(kind),false);
});

test('surface batches share materials across areas and roads without altering access',()=>{
  const city:City={name:'surfaces',real:false,origin:[0,0],bounds:[-100,-100,100,100],spawn:{x:0,z:0,yaw:0},buildings:[],
    areas:[{id:3,kind:'square',parking:true,points:[[20,0],[40,0],[40,20],[20,20]]}],
    roads:[{id:1,name:'asphalt',points:[[0,-70],[0,70]],width:7,drivable:true,surface:'asphalt'},
      {id:2,name:'gravel',points:[[10,-70],[10,70]],width:2,drivable:false,surface:'gravel'}]};
  const original=JSON.stringify(city),engine=new NullEngine(),scene=new Scene(engine);
  try {
    createCityWorld(scene,city);
    const road=scene.getMeshByName('roads-asphalt')!,parking=scene.meshes.find(m=>m.name.startsWith('areas-asphalt'))!;
    assert.equal(road.material,parking.material);
    assert.notEqual(scene.getMeshByName('roads-gravel')!.material,road.material);
    assert.equal(JSON.stringify(city),original);
    const uv=parking.getVerticesData('uv')!,p=parking.getVerticesData('position')!;
    for(let i=0;i<uv.length/2;i++)assert.equal(uv[i*2],p[i*3]/4);
  } finally {scene.dispose();engine.dispose();}
});

test('local surface textures are reproducible, opaque and distinct',()=>{
  const samples=new Set<string>();
  for(const kind of ['stone','gravel','earth','grass','concrete','wood'] as const) {
    const pixels=surfacePixels(kind,32);assert.deepEqual(pixels,surfacePixels(kind,32));
    for(let i=3;i<pixels.length;i+=4)assert.equal(pixels[i],255);
    samples.add(Buffer.from(pixels).toString('base64'));
  }
  assert.equal(samples.size,6);
});
