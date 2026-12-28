import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { City, Point } from '../src/geo/types';
import { streetPlan } from '../src/world/streetPlan';
import { createStreetFurniture } from '../src/world/streetFurniture';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';

function fixture():City {
  const ring:Point[]=Array.from({length:25},(_,i)=>[12*Math.cos((i%24)*Math.PI/12),-12*Math.sin((i%24)*Math.PI/12)]);
  return {name:'Entry',real:false,origin:[0,0],bounds:[-100,-100,100,100],
    spawn:{x:50,z:0,yaw:0},areas:[],buildings:[],
    roads:[
      {id:1,name:'Ring',drivable:true,highway:'secondary',width:5.5,points:ring},
      {id:2,name:'Approach',drivable:true,highway:'residential',width:6,points:[[12,0],[13,0],[14,0],[60,0]]},
    ],
    streetDetails:{origin:[0,0],roads:{1:{junction:'roundabout'},2:{}},nodes:[]}};
}

test('incoming lane only, even when the approach was drawn starting at the ring',()=>{
  const city=fixture();
  for(let i=0;i<2;i++){
    const plan=streetPlan(city);
    const signs=plan.props.filter(p=>p.roundabout);
    assert.equal(signs.length,1);
    assert.ok(signs[0].estimated && signs[0].tx===-1 && signs[0].point[1]<-3);
    const row=plan.markings.filter(m=>m.kind==='yield');
    assert.ok(row.length>=3);
    assert.ok(row.every(m=>m.tx===-1 && m.point[1]<-0.25 && m.point[1]>-2.75 && m.point[0]>15));
    city.roads[1].points.reverse();
  }
});

test('one-way exits remain clear, reverse entries use full width and respect exclusions',()=>{
  const city=fixture(),tags=city.streetDetails!.roads[2];
  tags.oneway='yes';
  const exit=streetPlan(city);
  assert.ok(!exit.props.some(p=>p.roundabout) && !exit.markings.some(m=>m.roundabout));
  tags.oneway='-1';
  const marks=streetPlan(city).markings.filter(m=>m.roundabout);
  assert.ok(marks.some(m=>m.point[1]>0) && marks.some(m=>m.point[1]<0));
  tags.lane_markings='no';
  assert.ok(!streetPlan(city).markings.some(m=>m.roundabout));
  delete tags.lane_markings;
  city.roads[1].surface='gravel';
  assert.ok(!streetPlan(city).markings.some(m=>m.roundabout));
  tags.access='private';
  assert.ok(!streetPlan(city).props.some(p=>p.roundabout));
});

test('mapped control is never doubled, zebra stripes are kept clear and stop or signals win',()=>{
  const city=fixture();
  city.streetDetails!.nodes=[{id:20,point:[17,0],tags:{highway:'give_way'}},
    {id:21,point:[18,0],tags:{highway:'crossing'}}];
  const plan=streetPlan(city);
  const signs=plan.props.filter(p=>p.kind==='yield');
  assert.equal(signs.length,1);
  assert.ok(signs[0].id===20 && signs[0].tx===-1 && !signs[0].estimated);
  const marks=plan.markings.filter(m=>m.kind==='yield');
  assert.ok(marks.length && marks.every(m=>Math.abs(m.point[0]-18)>=2.1));
  for(const highway of ['stop','traffic_signals']){
    city.streetDetails!.nodes[0].tags.highway=highway;
    const updated=streetPlan(city);
    assert.ok(!updated.props.some(p=>p.roundabout) && !updated.markings.some(m=>m.roundabout));
  }
});

test('the direction plate and arrows render as finite batched sign geometry',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  try {
    createStreetFurniture(scene,fixture());
    for(const key of ['blue','white','red']) {
      const meshes=scene.meshes.filter(m=>m.name.startsWith('street-'+key+':'));
      assert.ok(meshes.length && meshes.every(m=>Number.isFinite(m.getBoundingInfo().boundingSphere.radius)));
    }
  } finally { scene.dispose();engine.dispose(); }
});

test('a yield node shared by the entry and ring is assigned once regardless of road order',()=>{
  const city=fixture();
  city.streetDetails!.nodes=[{id:30,point:[12,0],tags:{highway:'give_way'}}];
  for(let i=0;i<2;i++){
    const signs=streetPlan(city).props.filter(p=>p.kind==='yield');
    assert.equal(signs.length,1);
    assert.ok(signs[0].id===30 && signs[0].roundabout && signs[0].tx===-1);
    city.roads.reverse();
  }
});
