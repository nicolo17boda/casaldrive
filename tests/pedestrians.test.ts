import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { readFileSync } from 'node:fs';
import { createPedestrians, pedestrianPaths } from '../src/game/pedestrians';
import { createWalkers } from '../src/world/walkers';
import { streetPlan } from '../src/world/streetPlan';
import { treePlan } from '../src/world/treePlan';
import { createTraffic } from '../src/game/traffic';
import { touchesVehicle } from '../src/game/collision';
import type { City } from '../src/geo/types';

const read=(key:string)=>JSON.parse(readFileSync('public/data/'+key+'.json','utf8'));
const city:City={...read('city'),terrain:read('terrain'),streetDetails:read('street-details')};
const player={x:50,z:-50,yaw:0,speed:0};
function crossing(phase?:0|1) {
  const crowd=createPedestrians([{a:[-4,0],b:[4,0],length:8,phase,
    gates:[{x:0,z:0,yaw:0,halfLength:1.35,halfWidth:0.72}]}]);
  crowd.walkers[0].wait=0;
  return crowd;
}

test('pedestrians wait for approaching vehicles and a long enough red phase',()=>{
  const crowd=crossing(0);
  const w=crowd.walkers[0];
  for(const time of [12,26,61]) {
    w.wait=0;crowd.step(1/30,time,player,[]);
    assert.equal(w.distance,0);
  }
  w.wait=0;crowd.step(1/30,35,{x:0,z:12,yaw:0,speed:9},[]);
  assert.equal(w.distance,0);
  w.wait=0;crowd.step(1/30,36,player,[]);
  assert.ok(w.distance>0 && crowd.gates.length===1);
  for(let i=0;i<240;i++)crowd.step(1/30,36+i/30,player,[]);
  assert.equal(w.distance,8);
  assert.equal(crowd.gates.length,0);
});

test('driver yields to the occupied crossing then moves off',()=>{
  const crowd=crossing();
  const route={step:1,length:110,roads:[],turns:[],controls:[],local:false,
    points:Array.from({length:110},(_,i)=>({x:0,z:55-i,yaw:0,speed:7}))};
  const traffic=createTraffic(city,[route],player);
  const car=traffic.cars[0],w=crowd.walkers[0];
  car.speed=5;
  let stopped=false;
  for(let i=0;i<450;i++) {
    crowd.step(1/30,i/30,player,traffic.cars);
    traffic.step(1/30,i/30,player,crowd.gates,crowd.near);
    if(w.moving && car.speed===0 && car.z>3)stopped=true;
    assert.ok(!touchesVehicle(car.x,car.z,car.yaw,car.halfWidth,car.halfLength,w));
  }
  assert.ok(stopped && car.z<0);
});

test('mapped walkers use a single animated mesh with distance and overview culling',()=>{
  const layout=streetPlan(city);
  const paths=pedestrianPaths(city,layout,treePlan(city,layout));
  assert.ok(paths.some(p=>p.strip) && paths.some(p=>p.gates.length>0));
  const crowd=createPedestrians(paths);
  const pose={...city.spawn,speed:0};
  const engine=new NullEngine(),scene=new Scene(engine);
  try {
    const {mesh,draw}=createWalkers(scene,city);
    crowd.step(1/30,0,pose,[]);
    draw(crowd.near,pose.x,pose.z,false);
    assert.ok(mesh.isEnabled() && mesh.thinInstanceCount>0 && mesh.thinInstanceCount<=48*16);
    const matrices=mesh.thinInstanceGetWorldMatrices();
    assert.ok(matrices.every(m=>m.asArray().every(Number.isFinite)));
    const old=matrices.map(m=>m.clone());
    crowd.step(1/30,1/30,pose,[]);
    draw(crowd.near,pose.x,pose.z,false);
    assert.ok(matrices.some((m,i)=>!m.equals(old[i])));
    draw(crowd.near,pose.x,pose.z,true);
    assert.equal(mesh.isEnabled(),false);
    draw(crowd.near,pose.x+500,pose.z,false);
    assert.equal(mesh.isEnabled(),false);
  } finally {scene.dispose();engine.dispose();}
});
