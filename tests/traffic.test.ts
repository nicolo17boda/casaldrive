import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { City, Road } from '../src/geo/types';
import { trafficRoutes, laneGraph } from '../src/world/trafficRoutes';
import { createTraffic, turnSignal } from '../src/game/traffic';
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
  const locals=sim.cars.filter(c=>c.route.local);
  assert.ok(locals.length>=2);
  assert.ok(locals.every(c=>c.route.roads.every(id=>city.roads.find(r=>r.id===id)?.name==='Piazza Castello')));
  const offRoad={x:city.bounds[0]-10,z:city.bounds[1]-10,yaw:0};
  let stopped=false;
  for(let i=0;i<360*60;i++) {
    const before=sim.cars.map(c=>c.distance);
    // Give the arriving drivers forty seconds to queue before freeing the lane.
    sim.step(1/60,i/60,i<40*60?city.spawn:offRoad);
    if(i===40*60-1) {
      assert.ok(locals.filter(c=>c.speed===0).length>=2);
    }
    if(i<40*60)assert.ok(!locals.some(c=>touchesVehicle(city.spawn.x,city.spawn.z,city.spawn.yaw,1.05,2.1,c)));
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

test('reset clears the player footprint while preserving other drivers',()=>{
  const local=trafficRoutes(city,{props:[],sidewalks:[],markings:[]}).find(r=>r.local)!;
  const away={x:city.spawn.x+100,z:city.spawn.z,yaw:0};
  const sim=createTraffic(city,[local],away);
  const c=sim.cars[0],other=sim.cars[1];
  for(let i=0;i<1200;i++) {
    sim.step(1/60,i/60,away);
    if(touchesVehicle(city.spawn.x,city.spawn.z,city.spawn.yaw,1.05,2.1,c))break;
  }
  assert.ok(touchesVehicle(city.spawn.x,city.spawn.z,city.spawn.yaw,1.05,2.1,c));
  const before=other.distance;
  sim.step(1/60,21,city.spawn);
  assert.ok(!sim.cars.some(q=>touchesVehicle(city.spawn.x,city.spawn.z,city.spawn.yaw,1.05,2.1,q)));
  assert.ok(Math.abs(other.distance-before)<0.2);
});

test('direction indicators anticipate turns, cross the lap seam and cancel after the apex',()=>{
  const route={points:[],controls:[],turns:[{at:4,side:1 as const},{at:100,side:-1 as const}],
    local:false,length:300,step:1,roads:[]};
  const signal=(distance:number,speed=5)=>turnSignal({distance,speed,route});
  assert.equal(signal(293),1);
  assert.equal(signal(7),1);
  assert.equal(signal(10),0);
  assert.equal(signal(80),0);
  assert.equal(signal(80,10),-1);
  assert.equal(signal(98,0),-1);
  assert.equal(signal(106),0);
});

test('ground traffic keeps moving below a stationary player on a deck',()=>{
  const local=trafficRoutes(city,{props:[],sidewalks:[],markings:[]}).find(r=>r.local)!;
  const away={x:city.spawn.x+100,z:city.spawn.z,yaw:0};
  const sim=createTraffic(city,[local],away);
  const c=sim.cars[0],player={x:c.x,z:c.z,y:c.y+5.6,yaw:c.yaw};
  const before=c.distance;
  for(let i=0;i<120;i++)sim.step(1/60,i/60,player);
  assert.ok(c.distance>before+1&&c.distance<before+6);
});
