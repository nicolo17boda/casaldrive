import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { City, Road } from '../src/geo/types';
import { trafficRoutes, laneGraph } from '../src/world/trafficRoutes';
import { createTraffic } from '../src/game/traffic';
import { streetPlan } from '../src/world/streetPlan';
import { parkedPlan } from '../src/world/parkedPlan';
import { treePlan } from '../src/world/treePlan';
import { signalState } from '../src/world/signalState';
import { moveVehicle, touchesVehicle, vehicleCollides } from '../src/game/collision';
import { buildingIndex } from '../src/game/spatialIndex';

const read=(key:string)=>JSON.parse(readFileSync('public/data/'+key+'.json','utf8'));
const city:City={...read('city'),terrain:read('terrain'),streetDetails:read('street-details')};

test('lane graph respects reverse one-way, parking offsets, pedestrian areas and roundabouts',()=>{
  const road:Road={id:1,points:[[0,0],[40,0]],highway:'residential',name:'test',width:7.5,drivable:true};
  const graph=(tags:Record<string,string>)=>[...laneGraph({...city,roads:[road],
    streetDetails:{...city.streetDetails!,roads:{1:tags}}}).values()].flat();
  assert.equal(graph({}).length,2);
  assert.equal(graph({oneway:'-1'})[0].a.x,40);
  assert.equal(graph({oneway:'yes','parking:lane:right':'parallel'})[0].a.y,-1);
  assert.equal(graph({junction:'roundabout'}).length,1);
  assert.equal(graph({access:'private'}).length,0);
  road.drivable=false;
  assert.equal(graph({}).length,0);
});

test('both signal heads share their amber and all-red intervals with AI',()=>{
  assert.equal(signalState(25,0),'green');
  assert.equal(signalState(26,0),'amber');
  assert.equal(signalState(30,0),'red');
  assert.equal(signalState(30,1),'red');
  assert.equal(signalState(32,1),'green');
  for(let i=0;i<128;i++)assert.ok(signalState(i,0)==='red'||signalState(i,1)==='red');
});

test('six minutes of real-city traffic clear queues without overlapping cars or crossing red signals',()=>{
  const layout=streetPlan(city);
  const parked=parkedPlan(city,layout,treePlan(city,layout));
  const map={...city,buildings:[...city.buildings,...parked.map(c=>c.obstacle)]};
  const routes=trafficRoutes(map,layout),index=buildingIndex(map.buildings);
  assert.ok(routes.length>=6);
  assert.ok(routes.some(r=>r.controls.some(c=>c.prop.kind==='signal')));
  const sim=createTraffic(map,routes,city.spawn),travel=sim.cars.map(()=>0);
  assert.ok(sim.cars.length>=20);
  let stopped=false;
  for(let i=0;i<360*60;i++) {
    const before=sim.cars.map(c=>c.distance);
    sim.step(1/60,i/60,city.spawn);
    for(const [j,c] of sim.cars.entries()) {
      travel[j]+=c.speed/60;
      for(const ctrl of c.route.controls) {
        if(ctrl.prop.kind!=='signal'||signalState(i/60,ctrl.prop.phase??0)!=='red')continue;
        if(Math.abs(ctrl.at-c.distance)<1 && c.speed===0)stopped=true;
        assert.ok(!(before[j]<ctrl.at && c.distance>=ctrl.at));
      }
      if(i%10)continue;
      const {x,z,yaw}=c;
      assert.ok(!vehicleCollides(x,z,yaw,index.query([x-3,z-3,x+3,z+3])));
      assert.ok(!sim.cars.some(q=>q!==c && touchesVehicle(x,z,yaw,c.halfWidth,c.halfLength,q)));
    }
  }
  assert.ok(stopped);
  assert.ok(travel.every(m=>m>1000));
});

test('player cannot drive through a moving body, even in a long step',()=>{
  const world={...city,buildings:[]};
  const c={x:0,z:0,yaw:0,halfWidth:0.9,halfLength:2};
  const moved=moveVehicle({x:0,z:-10,yaw:0},0,20,0,world,[c]);
  assert.ok(moved.collision && moved.z<=-4.1);
});
