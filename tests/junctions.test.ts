import { readFileSync } from 'node:fs';
import { roundabouts } from '../src/world/roundabouts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roadWidth } from '../src/geo/roadWidths';
import type { City, Point } from '../src/geo/types';
import { roadFootprints } from '../src/world/roadFootprints';
import { streetPlan } from '../src/world/streetPlan';

function junction(): City {
  return {name:'junction',real:false,origin:[0,0],bounds:[-80,-80,80,80],
    buildings:[],areas:[],spawn:{x:0,z:0,yaw:0},
    roads:[
      {id:1,name:'Main',width:7,drivable:true,highway:'primary',points:[[-60,0],[0,0],[60,0]]},
      {id:2,name:'Side',width:6,drivable:true,highway:'residential',surface:'paving_stones',points:[[0,-60],[0,0],[0,60]]},
    ],
    streetDetails:{origin:[0,0],roads:{1:{lit:'yes'},2:{lit:'yes'}},nodes:[
      {id:10,point:[0,0],tags:{highway:'traffic_signals'}},
    ]}};
}

test('mixed-surface intersection has one owner and no gaps in either input order',()=>{
  const city=junction(),[main,side]=city.roads;
  for(let i=0;i<2;i++) {
    const m=roadFootprints(city);
    const contains=(polys:Point[][],x:number,z:number)=>polys.some(poly=>poly.every(([a,b],j)=>{
      const [c,d]=poly[(j+1)%poly.length];
      return (x-a)*(d-b)-(z-b)*(c-a)>=-1e-8;
    }));
    for(let x=-2.9;x<3;x+=0.43)for(let z=-7.015;z<7;z+=0.13) {
      assert.equal(contains(m.get(main)!,x,z),Math.abs(z)<3.5);
      assert.equal(contains(m.get(side)!,x,z),Math.abs(z)>3.5);
    }
    city.roads.reverse();
  }
});

test('junction has paired incoming phases, setback poles, stop bars and clear margins',()=>{
  const city=junction(),plan=streetPlan(city);
  const heads=plan.props.filter(p=>p.kind==='signal');
  assert.equal(heads.length,4);
  assert.ok(heads.every(p=>Math.abs(p.point[0])>3 && Math.abs(p.point[1])>3.5));
  assert.ok(heads.every(p=>p.phase===(p.tx===0?1:0)));
  assert.equal(plan.markings.filter(m=>m.kind==='stop').length,4);
  assert.ok(plan.markings.some(m=>m.kind==='edge'));
  assert.ok(plan.sidewalks.every(s=>s.corners!.every(([x,z])=>Math.abs(x)>3 && Math.abs(z)>3.5)));
  city.roads.pop();
  city.streetDetails!.nodes[0].tags['traffic_signals:direction']='backward';
  assert.deepEqual(streetPlan(city).props.filter(p=>p.kind==='signal').map(p=>p.tx),[-1]);
});

test('lighting density survives short segments and explicit exclusions',()=>{
  const city=junction();city.roads.pop();city.streetDetails!.nodes=[];
  city.roads[0].points=Array.from({length:31},(_,i)=>[-60+i*4,0]);
  const lamps=streetPlan(city).props.filter(p=>p.kind==='lamp');
  assert.equal(lamps.length,4);
  assert.ok(lamps.every(p=>Math.abs(p.point[1])>3.5));
  city.streetDetails!.roads[1]={lit:'no',sidewalk:'no',lane_markings:'no'};
  assert.deepEqual(streetPlan(city),{props:[],sidewalks:[],markings:[]});
});

test('roundabout kerbs close on both sides and width estimates yield to measurements',()=>{
  const city=junction();city.roads.pop();city.streetDetails!.nodes=[];
  const tags={highway:'primary',junction:'roundabout',lanes:'1'};
  city.streetDetails!.roads[1]=tags;
  city.roads[0].width=roadWidth(tags).width;
  assert.equal(city.roads[0].width,5.5);
  assert.equal(roadWidth({...tags,width:'4.8'}).width,4.8);
  assert.equal(roadWidth({highway:'residential','parking:lane:right':'parallel'}).width,7.5);
  city.roads[0].points=Array.from({length:25},(_,i)=>[10*Math.cos((i%24)*Math.PI/12),-10*Math.sin((i%24)*Math.PI/12)]);
  const plan=streetPlan(city);
  assert.equal(plan.sidewalks.filter(s=>s.kerbOnly).length,48);
  for(const [x,z] of plan.sidewalks.flatMap(s=>s.corners!)) {
    assert.equal(plan.sidewalks.filter(s=>s.corners!.some(([u,v])=>Math.hypot(x-u,z-v)<1e-6)).length,2);
  }
  assert.ok(plan.markings.every(m=>m.kind==='edge'));
});

test('margin lines stop at the crossing road and resume promptly after it',()=>{
  const plan=streetPlan(junction());
  const edges=plan.markings.filter(m=>m.kind==='edge' && Math.abs(m.tx)>0.99);
  assert.equal(edges.length,4);
  for(const edge of edges) {
    const near=Math.abs(edge.point[0])-edge.length/2;
    assert.ok(near>=3.12-1e-8 && near<=3.14);
    assert.ok(edge.corners!.every(([x])=>Math.abs(x)>3));
  }
});

test('zebras interrupt only the marked portion of a long edge',()=>{
  const city=junction();city.roads.pop();
  city.streetDetails!.nodes=[{id:15,point:[18,0],tags:{highway:'crossing'}}];
  const edges=streetPlan(city).markings.filter(m=>m.kind==='edge' && m.point[1]>0);
  const covered=(x:number)=>edges.some(m=>Math.abs(m.point[0]-x)<m.length/2);
  assert.ok(covered(16.3) && covered(19.7));
  assert.ok(!covered(16.5) && !covered(19.5));
});

test('split roundabout keeps a continuous inner kerb and stripe across a wide entry',()=>{
  const city=junction();
  const circle:Point[]=Array.from({length:25},(_,i)=>[12*Math.cos((i%24)*Math.PI/12),-12*Math.sin((i%24)*Math.PI/12)]);
  const ring={name:'Ring',drivable:true,highway:'secondary',width:5.5};
  city.roads=[
    {...ring,id:2,points:circle.slice(12)},
    {id:3,name:'Entry',points:[[60,0],[12,0]],width:9,drivable:true,highway:'primary'},
    {...ring,id:1,points:circle.slice(0,13)},
  ];
  city.streetDetails={origin:[0,0],nodes:[],roads:{1:{junction:'roundabout'},2:{junction:'roundabout'}}};
  const plan=streetPlan(city);
  const inner=plan.sidewalks.filter(s=>s.kerbOnly && Math.hypot(...s.point)<12);
  assert.equal(inner.length,24);
  assert.ok(inner.every(s=>s.joinedStart && s.joinedEnd));
  const paint=plan.markings.filter(m=>m.kind==='edge' && Math.hypot(...m.point)<12);
  assert.equal(paint.length,24);
  for(const m of paint)for(const [x,z] of m.corners!) {
    assert.equal(paint.filter(other=>other.corners!.some(([u,v])=>Math.hypot(x-u,z-v)<1e-6)).length,2);
  }
  const outside=plan.sidewalks.filter(s=>s.kerbOnly && s.point[0]>12);
  assert.ok(outside.length && outside.every(s=>Math.abs(s.point[1])>4.5));
  const entry=roadFootprints(city).get(city.roads[1])!;
  assert.ok(entry.every(poly=>poly.every(([x])=>x>=12)));
});

test('each bundled roundabout has a closed kerb loop, including split ways',()=>{
  const city:City=JSON.parse(readFileSync('public/data/city.json','utf8'));
  city.streetDetails=JSON.parse(readFileSync('public/data/street-details.json','utf8'));
  const {rings}=roundabouts(city);
  const routes=new Set(rings.values());
  assert.equal(routes.size,49);
  assert.equal([...routes].filter(r=>r.starts.size>1).length,7);
  const links=new Map<string,string>();
  for(const s of streetPlan(city).sidewalks) {
    if(!s.kerbOnly)continue;
    const c=s.corners!;
    const middle=(a:number,b:number)=>[0,1].map(k=>Math.round((c[a][k]+c[b][k])*500)).join(',');
    links.set(middle(0,3),middle(1,2));
  }
  let loops=0;
  for(const start of links.keys()) {
    let point=start;
    while(links.has(point)) {
      const next=links.get(point)!;
      links.delete(point);
      point=next;
      if(point===start){loops++;break;}
    }
  }
  assert.equal(loops,routes.size);
});
