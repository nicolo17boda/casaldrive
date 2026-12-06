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
  assert.ok(plan.sidewalks.every(m=>m.corners!.every(p=>Math.abs(p[0])>4)), 'the complete panel stays outside the crossing carriageway');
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

test('dash phase survives short OSM segments and supports mapped one-way multilane roads',()=>{
  const city=fixture();city.streetDetails!.nodes=[];city.streetDetails!.roads[1]={lanes:'2',oneway:'yes'};
  city.roads[0].points=[[-80,0],[-76,0],[-72,0],[-68,0],[-64,0],[-60,0]];
  const split=streetPlan(city).markings;
  assert.ok(split.length>0,'short segments must not lose all markings');
  city.roads[0].points=[[-80,0],[-60,0]];
  const whole=streetPlan(city).markings;
  const coverage=(marks:typeof split,x:number)=>marks.some(m=>Math.abs(m.point[0]-x)<=m.length/2+1e-8);
  for(let x=-80;x<=-60;x+=0.1)assert.equal(coverage(split,x),coverage(whole,x));
  city.streetDetails!.roads[1].lane_markings='no';assert.equal(streetPlan(city).markings.length,0);
});
test('sidewalk joins share corners, honour width and kerb tags, and reach short-segment endpoints',()=>{
  const city=fixture();city.streetDetails!.nodes=[];
  city.streetDetails!.roads[1]={sidewalk:'right','sidewalk:right:width':'2.2','kerb:height':'0.10'};
  city.roads[0].points=[[-20,0],[0,0],[12,8]];
  const panels=streetPlan(city).sidewalks;
  assert.ok(panels.length>0);
  assert.ok(panels.every(p=>p.width===2.2&&p.kerbHeight===0.1));
  for(let i=1;i<panels.length;i++) {
    assert.ok(Math.hypot(...panels[i-1].corners![1].map((n,j)=>n-panels[i].corners![0][j]))<1e-8);
    assert.ok(Math.hypot(...panels[i-1].corners![2].map((n,j)=>n-panels[i].corners![3][j]))<1e-8);
  }
});
test('mapped stop and give-way produce approach-side markings, with reverse one-way support',()=>{
  const city=fixture();city.streetDetails!.nodes=[{id:12,point:[0,0],tags:{highway:'stop',direction:'backward'}}];
  let stop=streetPlan(city).markings.find(m=>m.kind==='stop')!;
  assert.ok(stop.point[0]>0&&stop.point[1]<0);
  assert.ok(stop.length<city.roads[0].width/2);
  city.streetDetails!.roads[1]={oneway:'-1'};
  stop=streetPlan(city).markings.find(m=>m.kind==='stop')!;
  assert.equal(stop.point[1],0);assert.ok(stop.length>6);
  city.streetDetails!.nodes[0].tags.highway='give_way';
  const yields=streetPlan(city).markings.filter(m=>m.kind==='yield');
  assert.ok(yields.length>5&&yields.every(m=>m.tx===-1));
});
test('crosswalks suppress nearby lane dashes and produce estimated roadside signs',()=>{
  const city=fixture();const plan=streetPlan(city);
  assert.ok(plan.markings.filter(m=>m.kind==='lane').every(m=>Math.abs(m.point[0])>6.5));
  assert.equal(plan.props.filter(p=>p.kind==='crossing'&&p.estimated).length,2);
});
