import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { City } from '../src/geo/types';
import { departurePoints,extendCity } from '../src/geo/region';
import { terrainHeight } from '../src/geo/terrain';
import { projectRoad } from '../src/geo/roadElevation';
import { vehicleCollides } from '../src/game/collision';
import { createStreetFurniture } from '../src/world/streetFurniture';
import { sectorStream } from '../src/world/sectorStream';

const read=(key:string)=>JSON.parse(readFileSync('public/data/'+key+'.json','utf8'));
const core:City={...read('city'),terrain:read('terrain'),streetDetails:read('street-details')};
const city=extendCity(core,read('region'),read('region-terrain'));

test('regional relief covers the expanded bounds without moving the centre or duplicating features',()=>{
  const [l,t,r,b]=city.bounds;
  assert.ok((r-l)*(b-t)>150e6);
  assert.ok(city.areas.filter(a=>a.field==='vineyard').length>300);
  for(const list of [city.roads,city.buildings,city.areas])assert.equal(new Set(list.map(e=>e.id)).size,list.length);
  for(let x=core.bounds[0];x<core.bounds[2];x+=71)for(let z=t;z<core.bounds[3];z+=83)
    assert.ok(Math.abs(terrainHeight(city,x,z)-terrainHeight(core,x,z))<1e-6);
  assert.throws(()=>extendCity(core,read('region'),core.terrain));
});

test('all departure roads connect to Piazza Castello at exact shared coordinates and fit the car',()=>{
  const graph=new Map<string,Set<string>>();
  const roots=departurePoints(city);
  assert.equal(roots.length,8);
  for(const r of city.roads.filter(r=>r.drivable))for(let i=1;i<r.points.length;i++) {
    const a=r.points[i-1].join(),b=r.points[i].join();
    if(!graph.has(a))graph.set(a,new Set());
    if(!graph.has(b))graph.set(b,new Set());
    graph.get(a)!.add(b);graph.get(b)!.add(a);
  }
  const nearest=({spawn:p}:typeof roots[number])=>city.roads.find(r=>r.drivable&&projectRoad(r,p.x,p.z).distance<2)!;
  const seen=new Set([nearest(roots[0]).points[0].join()]);
  for(const id of seen)for(const next of graph.get(id)!)seen.add(next);
  for(const root of roots) {
    const {x,z,yaw}=root.spawn;
    assert.ok(seen.has(nearest(root).points[0].join()),root.name);
    assert.ok(!vehicleCollides(x,z,yaw,city.buildings,city.bounds));
  }
});

test('sector eviction has hysteresis and rebuilds on return',()=>{
  let builds=0,frees=0;
  const stream=sectorStream([{x:0,z:0,radius:20,*build(){yield;builds++;},release(){frees++;}}]);
  stream.update(0,0);stream.update(730,0);stream.update(620,0);
  assert.equal(builds,1);assert.equal(frees,0);
  stream.update(1000,0);assert.equal(frees,1);
  stream.update(0,0);assert.equal(builds,2);
});

test('streamed light fixtures retain their light texture after a long move and back',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  const local={...city,spawn:{x:0,z:0,yaw:0},roads:[],buildings:[],areas:[]};
  const props=[290,2290].map((x,i)=>({kind:'lamp' as const,point:[x,0] as [number,number],id:i,estimated:false,tx:1,tz:0}));
  try {
    const street=createStreetFurniture(scene,local,{props,sidewalks:[],markings:[]});
    for(const x of [0,2000,0]) {
      street.update(new Date(0),1,new Vector3(x,0,0));
      const lamps=scene.meshes.filter(m=>m.name.startsWith('street-lamp:'));
      assert.equal(lamps.length,1);
      assert.ok(Math.abs(lamps[0].getBoundingInfo().boundingBox.centerWorld.x-x)<300);
      assert.ok(lamps[0].getVerticesData('uv2'));
      assert.equal((lamps[0].material as StandardMaterial).emissiveTexture!.level,1);
    }
  } finally {scene.dispose();engine.dispose();}
});
