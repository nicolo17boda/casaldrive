import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { daylight } from '../src/game/daylight';
import { extractStreetDetails, validStreetDetails } from '../src/geo/streetDetails';
import { streetPlan } from '../src/world/streetPlan';
import { createStreetFurniture } from '../src/world/streetFurniture';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { City } from '../src/geo/types';
const fixture=():City=>({name:'street',real:false,origin:[0,0],bounds:[-100,-100,100,100],spawn:{x:0,z:0,yaw:0},areas:[],buildings:[],
  roads:[{id:1,name:'Main',width:7,drivable:true,highway:'residential',points:[[-80,0],[80,0]]}],
  streetDetails:{origin:[0,0],roads:{1:{lanes:'2',sidewalk:'both',lit:'yes'}},nodes:[
    {id:1,point:[0,0],tags:{highway:'crossing',crossing:'uncontrolled'}},
    {id:2,point:[30,0],tags:{highway:'stop'}},
    {id:3,point:[-30,0],tags:{highway:'traffic_signals'}},
  ]}});

test('computer date controls seasonal daylight and solar direction at Casale',()=>{
  const summer=daylight(new Date('2026-06-21T12:00:00+02:00'),45.1372,8.4524);
  const winter=daylight(new Date('2026-12-21T12:00:00+01:00'),45.1372,8.4524);
  const midnight=daylight(new Date('2026-12-21T00:00:00+01:00'),45.1372,8.4524);
  assert.ok(summer.altitude>winter.altitude+35);
  assert.equal(summer.day,1);assert.equal(midnight.night,1);assert.equal(midnight.sun,0);
  assert.ok(daylight(new Date('2026-06-21T19:00:00+02:00'),45.1372,8.4524).altitude>0);
  assert.ok(daylight(new Date('2026-12-21T19:00:00+01:00'),45.1372,8.4524).altitude<0);
  assert.deepEqual(summer,daylight(new Date('2026-06-21T10:00:00Z'),45.1372,8.4524));
  const morning=daylight(new Date('2026-06-21T06:00:00Z'),45.1372,8.4524);
  assert.ok(morning.direction[0]<0,'sun rays arrive from the east');
  assert.ok(Math.abs(Math.hypot(...summer.direction)-1)<1e-10);
});
test('lane markings respect one-way/unmarked streets, sidewalks respect explicit sides',()=>{
  const city=fixture();let plan=streetPlan(city);
  assert.ok(plan.markings.some(m=>m.width===0.13));
  assert.ok(plan.sidewalks.some(m=>m.point[1]>0)&&plan.sidewalks.some(m=>m.point[1]<0));
  city.streetDetails!.roads[1]={oneway:'yes',sidewalk:'left',lit:'no'};
  plan=streetPlan(city);
  assert.ok(plan.markings.every(m=>m.width!==0.13));
  assert.ok(plan.sidewalks.length>0&&plan.sidewalks.every(m=>m.point[1]<0));
  assert.ok(!plan.props.some(p=>p.kind==='lamp'));
  city.streetDetails!.roads[1]={lane_markings:'no',sidewalk:'separate'};
  plan=streetPlan(city);assert.equal(plan.sidewalks.length,0);assert.ok(plan.markings.every(m=>m.width!==0.13));
});
test('street furniture and sidewalks avoid building interiors and crossing roads',()=>{
  const city=fixture();city.buildings=[{id:4,height:10,points:[[-70,3.5],[70,3.5],[70,10],[-70,10]]}];
  city.roads.push({id:2,name:'Cross',width:8,drivable:true,points:[[0,-80],[0,80]]});
  const plan=streetPlan(city);
  assert.ok(plan.sidewalks.every(m=>m.point[1]<0 || Math.abs(m.point[0])>70));
  assert.ok(plan.sidewalks.every(m=>Math.abs(m.point[0])>6));
  assert.ok(!plan.props.some(p=>p.kind==='stop'), 'omit a sign whose roadside position is inside a building');
});
test('OSM detail extraction preserves nodes, with independent validation',()=>{
  const city=fixture();const details=extractStreetDetails(city,[{type:'node',id:10,lat:0,lon:0,tags:{highway:'street_lamp'}},
    {type:'node',id:11,lat:NaN,lon:0,tags:{highway:'stop'}},{type:'way',id:1,tags:{sidewalk:'left'}}]);
  assert.equal(details.nodes.length,1);assert.equal(details.roads[1].sidewalk,'left');
  assert.ok(validStreetDetails(details,city));assert.ok(!validStreetDetails({...details,origin:[1,1]},city));
  assert.ok(!validStreetDetails({...details,nodes:[{id:1,point:[0,NaN],tags:{}}]},city));
  const real=JSON.parse(readFileSync('public/data/city.json','utf8'));
  const bundled=JSON.parse(readFileSync('public/data/street-details.json','utf8'));
  assert.ok(validStreetDetails(bundled,real));assert.ok(bundled.nodes.length>500);
});
test('batched street objects have finite geometry, night lighting and independent signal phases',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  try {
    const street=createStreetFurniture(scene,fixture());
    assert.ok(street.counts.props>0);
    for(const mesh of scene.meshes)assert.ok(Number.isFinite(mesh.getBoundingInfo().boundingSphere.radius));
    street.update(new Date(0),1,new Vector3(0,0,0));
    assert.ok(scene.lights.some(l=>l.intensity>0));
    const red=street.mutable.find(m=>m.name==='signal-red-0')!,green=street.mutable.find(m=>m.name==='signal-green-0')!;
    assert.ok(green.emissiveColor.g>red.emissiveColor.r);
    street.update(new Date(32000),0,new Vector3(0,0,0));
    assert.ok(red.emissiveColor.r>green.emissiveColor.g);
    assert.ok(scene.lights.every(l=>l.intensity===0));
  } finally {scene.dispose();engine.dispose();}
});
