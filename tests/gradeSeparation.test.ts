import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { extendCity } from '../src/geo/region';
import { prepareGrades, restoreTunnels, crossings } from '../src/geo/gradeSeparation';
import { bridgeHeight, drivingPose, projectRoad, slabDepth, tunnelCeiling } from '../src/geo/roadElevation';
import { terrainHeight } from '../src/geo/terrain';
import { cameraTravelFraction } from '../src/game/cameraCollision';
import { moveVehicle, vehicleCollides } from '../src/game/collision';
import type { City, Road, Point } from '../src/geo/types';

const read=(key:string)=>JSON.parse(readFileSync('public/data/'+key+'.json','utf8'));
const core:City={...read('city'),streetDetails:read('street-details')},region=read('region');
const city=extendCity(core,region,read('region-terrain'));
const raw=restoreTunnels({...city,roads:core.roads.concat(region.roads)});
const hits=crossings(raw.roads);

test('all mapped grade crossings clear the lower carriageway and keep the vehicle on its level',()=>{
  assert.equal(hits.length,61);
  const at=(road:Road,p:Point)=>city.roads.find(r=>(r.sourceId??r.id)===road.id&&projectRoad(r,...p).distance<0.001)!;
  for(const {upper,lower,point:p} of hits) {
    const top=at(upper,p),bottom=at(lower,p);
    const y=bridgeHeight(city,top,...p),ground=terrainHeight(city,...p);
    assert.ok(top.bridge&&!bottom.bridge);
    assert.ok(y-ground-slabDepth-0.015>5, String(upper.id));
    assert.ok(Math.abs(drivingPose(city,...p,0,ground+0.06).y-ground-0.06)<0.001);
    if(top.drivable)assert.ok(Math.abs(drivingPose(city,...p,0,y+0.06).y-y-0.06)<0.001);
  }
});

test('deck profiles stay above the DEM and match every shared road vertex',()=>{
  const heights=new Map<string,number>();
  assert.equal(city.roads.filter(r=>r.bridge&&!r.approach).length,147);
  for(const road of city.roads)for(const [i,p] of road.points.entries()) {
    const rise=road.lift?.[i]??0,key=p.join();
    assert.ok(Math.abs((heights.get(key)??rise)-rise)<1e-6);
    heights.set(key,rise);
    if(!road.bridge||!i)continue;
    const a=road.points[i-1];
    const length=Math.hypot(a[0]-p[0],a[1]-p[1]);
    assert.ok(Math.abs(rise-road.lift![i-1])<=length*0.06+1e-6);
    for(let j=0;j<=4;j++) {
      const x=a[0]+(p[0]-a[0])*j/4,z=a[1]+(p[1]-a[1])*j/4;
      assert.ok(bridgeHeight(city,road,x,z)>=terrainHeight(city,x,z)-1e-6);
    }
  }
});

test('car climbs and descends in either direction and the camera stops below the slab',()=>{
  const road=(id:number,points:Point[],bridge=false)=>({id,points,bridge,width:7,drivable:true,name:'test'});
  const flat=prepareGrades({...core,buildings:[],streetDetails:undefined,terrain:undefined,roads:[
    road(1,[[-150,0],[-10,0]]),road(2,[[-10,0],[10,0]],true),
    road(3,[[10,0],[150,0]]),road(4,[[0,-100],[0,100]])]});
  for(const sign of [-1,1]) {
    let y=0;
    for(let d=-140;d<=140;d++) {
      const next=drivingPose(flat,sign*d,0,sign*Math.PI/2,y).y;
      assert.ok(Math.abs(next-y)<0.13);
      if(!d)assert.ok(next>5.5);
      y=next;
    }
    assert.equal(y,0);
  }
  const camera=(y:number)=>cameraTravelFraction({x:0,y,z:0},{x:0,y:y+5,z:0},flat);
  assert.ok(camera(2)<1);
  assert.equal(camera(7),1);
});

test('restored tunnels and covered drives clear the car, with solid sides and camera ceilings',()=>{
  const tunnels=city.roads.filter(r=>r.tunnel);
  assert.equal(tunnels.length,10);
  for(const r of tunnels) {
    const [x,z]=r.points[0],[u,v]=r.points.at(-1)!,yaw=Math.atan2(x-u,z-v);
    for(let i=0;i<=10;i++) {
      const a=x+(u-x)*i/10,b=z+(v-z)*i/10;
      assert.ok(!vehicleCollides(a,b,yaw,city.buildings),String(r.id));
    }
    const a=(x+u)/2,b=(z+v)/2,y=terrainHeight(city,a,b)+2;
    assert.ok(cameraTravelFraction({x:a,y,z:b},{x:a,y:y+tunnelCeiling,z:b},city)<1);
    assert.ok(!moveVehicle({x,z,yaw},u-x,v-z,0,city).collision,String(r.id));
    assert.ok(moveVehicle({x:a,z:b,yaw},Math.cos(yaw)*6,-Math.sin(yaw)*6,0,city).collision);
  }
});

test('bridge rails stop the car on top, leave the underpass open and separate traffic by height',()=>{
  const road=(id:number,points:Point[],bridge=false)=>({id,points,bridge,width:7,drivable:true,name:'test'});
  const flat=prepareGrades({...core,buildings:[],streetDetails:undefined,terrain:undefined,roads:[
    road(1,[[-150,0],[-10,0]]),road(2,[[-10,0],[10,0]],true),
    road(3,[[10,0],[150,0]]),road(4,[[0,-100],[0,100]])]});
  const car={x:0,z:0,y:5.66,yaw:Math.PI/2};
  for(const sign of [-1,1]) {
    const hit=moveVehicle(car,0,sign*8,0,flat);
    assert.ok(hit.collision&&Math.abs(hit.z)<3&&Math.abs(hit.z)>2);
    assert.ok(!moveVehicle({...car,y:0,z:-sign*8,yaw:0},0,sign*16,0,flat).collision);
    assert.ok(moveVehicle({...car,x:40,y:3.86},0,sign*8,0,flat).collision);
    assert.ok(moveVehicle({...car,x:40,y:0,z:sign*8},0,-sign*8,0,flat).collision);
  }
  const obstacle={...car,halfLength:2,halfWidth:1};
  assert.ok(!moveVehicle({...car,x:-6},12,0,0,flat,[{...obstacle,y:0}]).collision);
  assert.ok(moveVehicle({...car,x:-6},12,0,0,flat,[obstacle]).collision);
  assert.ok(cameraTravelFraction({x:40,y:1,z:9},{x:40,y:1,z:0},flat)<1);
});

test('both levels of mapped road crossings remain clear of new walls and guardrails',()=>{
  const local={...city,buildings:[]};
  let checked=0;
  for(const {upper,lower,point:p} of hits)for(const r of [upper,lower]) {
    if(!r.drivable&&!/^(motorway|trunk)/.test(r.highway??''))continue;
    const {tx,tz}=projectRoad(r,...p);
    const y=terrainHeight(city,...p)+(r===upper?5.66:0.06);
    const pose={x:p[0]-tx*6,z:p[1]-tz*6,y,yaw:Math.atan2(tx,tz)};
    assert.ok(!moveVehicle(pose,tx*12,tz*12,0,local).collision,String(r.id));
    checked++;
  }
  assert.ok(checked>80);
});
