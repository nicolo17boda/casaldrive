import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { City } from '../src/geo/types';
import { bridgeHeight } from '../src/geo/roadElevation';
import { bridgeDeckGeometry,bridgeEdges } from '../src/world/roadReliefGeometry';
import { streetPlan } from '../src/world/streetPlan';
import { stripGeometry, kerbGeometry, PAINT_HEIGHT } from '../src/world/streetGeometry';

function valley():City {
  return {name:'Valley',real:false,bounds:[-90,-90,90,90],origin:[0,0],spawn:{x:0,z:0,yaw:0},
    areas:[],buildings:[],roads:[
      {id:1,name:'Overpass',points:[[-60,0],[0,0],[60,0]],width:7,drivable:true,bridge:true,highway:'primary'},
      {id:2,name:'Underpass',points:[[0,-60],[0,60]],width:6,drivable:true,highway:'secondary'},
      {id:3,name:'Approach',points:[[-85,0],[-60,0]],width:7,drivable:true,highway:'primary'},
    ],
    terrain:{origin:[0,0],x:-60,z:-60,step:60,columns:3,rows:3,datum:0,source:'fixture',
      heights:[7,0,9,7,0,9,7,0,9]},
    streetDetails:{origin:[0,0],roads:{1:{lit:'yes',sidewalk:'right','sidewalk:right:width':'2'},2:{lit:'no'},3:{lit:'no'}},nodes:[]}};
}

test('markings stay on the deck, meet its approach and leave the street below continuous',()=>{
  const city=valley(),plan=streetPlan(city);
  const stripes=plan.markings.filter(s=>s.bridge);
  assert.ok(stripes.some(s=>s.kind==='lane'));
  assert.equal(stripes.filter(s=>s.kind==='edge').length,4);
  for(const s of stripes) {
    const mesh=stripGeometry(s,city),p=mesh.getAttribute('position');
    for(let i=0;i<p.count;i++) {
      const expected=bridgeHeight(city,city.roads[0],p.getX(i),p.getZ(i))+PAINT_HEIGHT;
      assert.ok(Math.abs(p.getY(i)-expected)<1e-5);
    }
    mesh.dispose();
  }
  const ground=plan.markings.filter(s=>!s.bridge && s.kind==='edge');
  assert.equal(ground.filter(s=>s.tx===0 && s.length===120).length,2);
  assert.equal(ground.filter(s=>s.tx===1 && s.length===25).length,2);
});

test('deck widens only for the mapped sidewalk, with raised kerbs, railings and lights',()=>{
  const city=valley(),road=city.roads[0],plan=streetPlan(city);
  const deck=bridgeDeckGeometry(city,road,true);
  deck.computeBoundingBox();
  assert.equal(deck.boundingBox!.min.z,-4);
  assert.equal(deck.boundingBox!.max.z,6);
  assert.ok(plan.sidewalks.some(s=>s.bridge===road));
  for(const s of plan.sidewalks.filter(s=>s.bridge)) {
    assert.equal(s.width,2);
    assert.ok(s.point[1]>0);
    const top=stripGeometry(s,city,true),kerb=kerbGeometry(s,city,top);
    const p=kerb.getAttribute('position');
    for(let i=0;i<p.count;i++) {
      const h=p.getY(i)-bridgeHeight(city,road,p.getX(i),p.getZ(i));
      assert.ok(Math.abs(h-0.06)<1e-5 || Math.abs(h-0.2)<1e-5);
    }
    top.dispose();kerb.dispose();
  }
  const edges=bridgeEdges(city,road);
  assert.ok(edges.metal.some(g=>{g.computeBoundingBox();return g.boundingBox!.min.z>5.55;}));
  assert.ok(plan.props.some(p=>p.kind==='lamp' && p.bridge===road && p.point[1]===5.75));
  for(const g of [...edges.metal,...edges.concrete,deck])g.dispose();
  city.streetDetails!.roads[1]={lit:'no',sidewalk:'separate',lane_markings:'no'};
  const excluded=streetPlan(city);
  assert.ok(![...excluded.props,...excluded.sidewalks,...excluded.markings].some(s=>s.bridge));
});

test('curved bridge segments share both deck corners exactly',()=>{
  const city=valley(),road=city.roads[0];
  road.points[1]=[0,12];
  const deck=bridgeDeckGeometry(city,road);
  const p=deck.getAttribute('position');
  for(const [a,b] of [[1,6],[2,11]]) {
    for(const axis of ['getX','getY','getZ'] as const)assert.equal(p[axis](a),p[axis](b));
  }
  deck.dispose();
});
