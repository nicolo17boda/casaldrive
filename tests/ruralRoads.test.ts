import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { City,Road } from '../src/geo/types';
import { ruralVergePlan } from '../src/world/ruralRoads';
import { vergeGeometry } from '../src/world/ruralGeometry';
import { createStreetFurniture } from '../src/world/streetFurniture';

const road:Road={id:1,name:'Provinciale',highway:'secondary',width:7,drivable:true,
  points:[[-200,0],[0,0],[40,30],[160,120]]};
const city:City={real:true,name:'Collina',origin:[0,0],bounds:[-300,-300,300,300],
  spawn:{x:0,z:0,yaw:0},roads:[road],areas:[],buildings:[],places:[{name:'Collina',point:[0,0]}],
  streetDetails:{origin:[0,0],roads:{},nodes:[]}};
const plan={props:[],sidewalks:[],markings:[]};

test('rural furniture respects entrances, buildings and structural exclusions',()=>{
  const access:Road={...road,id:2,highway:'service',points:[[-100,0],[-100,60]]};
  const verges=ruralVergePlan({...city,roads:[road,access],buildings:[{id:3,height:6,
    points:[[-170,4],[-159,4],[-159,11],[-170,11]]}]},plan);
  assert.ok(verges.length>30);
  assert.ok(!verges.some(v=>Math.abs(v.point[0]+100)<6&&v.side>0));
  assert.ok(!verges.some(v=>Math.abs(v.point[0]+165)<12));
  for(const r of [{...road,bridge:true},{...road,tunnel:true},{...road,surface:'gravel'}])
    assert.equal(ruralVergePlan({...city,roads:[r]},plan).length,0);
  for(const tags of [{lit:'yes'},{junction:'roundabout'},{sidewalk:'right'},{shoulder:'no'}] as Record<string,string>[])
    assert.equal(ruralVergePlan({...city,streetDetails:{...city.streetDetails!,roads:{1:tags}}},plan).length,0);
});

test('chevrons face the bend from its outside and foliage regenerates identically',()=>{
  const edges=ruralVergePlan(city,plan);
  assert.ok(edges.some(v=>v.marker==='chevron'));
  assert.ok(edges.filter(v=>v.marker==='chevron').every(v=>v.side===-1));
  assert.ok(edges.some(v=>v.marker==='post'));
  const a=vergeGeometry(city,edges),b=vergeGeometry(city,edges);
  for(const key of ['soil','gravel','reflectors'] as const) {
    const pos=a[key]!.getAttribute('position').array;
    assert.ok(pos.length&&pos.every(Number.isFinite));
    assert.deepEqual(pos,b[key]!.getAttribute('position').array);
    a[key]!.dispose();b[key]!.dispose();
  }
});

test('roadside sectors release on departure and rebuild with night reflectors',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  try {
    const street=createStreetFurniture(scene,city,plan);
    const count=()=>scene.meshes.filter(m=>m.name.startsWith('rural-')).length;
    const start=count();
    assert.ok(start>0);
    street.update(new Date(0),0,new Vector3(2000,0,0));
    assert.equal(count(),0);
    street.update(new Date(0),1,Vector3.Zero());
    assert.equal(count(),start);
    assert.ok(street.mutable.find(m=>m.name==='rural-reflectors')!.emissiveColor.r>0.7);
  } finally {scene.dispose();engine.dispose();}
});
