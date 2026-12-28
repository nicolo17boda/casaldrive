import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { treePlan } from '../src/world/treePlan';
import { createTrees } from '../src/world/trees';
import { streetPlan } from '../src/world/streetPlan';
import { terrainHeight } from '../src/geo/terrain';
import { project } from '../src/geo/coordinates';
import type { City, Point } from '../src/geo/types';

function fixture():City {
  return {name:'park',real:false,bounds:[-100,-100,100,100],origin:[0,0],spawn:{x:0,z:0,yaw:0},
    treeRows:[{id:3,points:[[-80,10],[-78,10],[80,10]]}],
    roads:[{id:1,name:'Main',width:7,drivable:true,highway:'primary',points:[[-90,0],[90,0]]}],
    buildings:[],areas:[],streetDetails:{origin:[0,0],nodes:[],roads:{1:{sidewalk:'both'}}},
    terrain:{origin:[0,0],x:-100,z:-100,step:200,columns:2,rows:2,datum:0,source:'test',heights:[0,2,3,5]}};
}
test('row spacing follows the entire line, remains deterministic and respects the terrain',()=>{
  const city=fixture(),layout=streetPlan(city);
  const trees=treePlan(city,layout);
  assert.equal(trees.length,20);
  assert.ok(trees.every(t=>t.z===10 && t.y===terrainHeight(city,t.x,t.z)));
  city.treeRows![0].points=[[-80,10],[80,10]];
  assert.deepEqual(trees,treePlan(city,layout));
});

test('street clearances, buildings, water and reserved signs exclude trunks',()=>{
  const city=fixture();
  city.treeRows!.push({id:4,points:[[-80,0],[80,0]]},{id:5,points:[[-80,-4.9],[80,-4.9]]});
  city.buildings=[{id:6,height:8,points:[[-65,5],[-30,5],[-30,20],[-65,20]]}];
  city.areas=[{id:7,kind:'water',points:[[10,6],[50,6],[50,20],[10,20]]}];
  const layout=streetPlan(city);
  layout.props.push({id:9,kind:'signal',point:[68,10],tx:1,tz:0,estimated:false});
  const trees=treePlan(city,layout);
  assert.ok(trees.length>0 && trees.length<20);
  assert.ok(trees.every(t=>t.id===3 && (t.x< -65 || t.x> -30) && (t.x<10 || t.x>50) && Math.abs(t.x-68)>=5));
});

test('only tagged parks or woods receive scatter, keeping holes clear',()=>{
  const city=fixture();city.treeRows=[];
  city.areas=[{id:5,kind:'green',points:[[-90,-90],[90,-90],[90,90],[-90,90]],
    holes:[[[-45,-45],[45,-45],[45,45],[-45,45]]]}];
  const layout=streetPlan(city);
  assert.equal(treePlan(city,layout).length,0);
  city.areas[0].vegetation='wood';
  const trees=treePlan(city,layout);
  assert.ok(trees.length>30 && trees.every(t=>Math.abs(t.x)>45 || Math.abs(t.z)>45));
});

test('thin instance bounds enclose displaced crowns rather than the prototype at the origin',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  try {
    const city=fixture(),trees=treePlan(city,streetPlan(city));
    for(const tree of trees){tree.x+=1000;tree.z-=800;}
    const meshes=createTrees(scene,trees);
    assert.ok(meshes.length<trees.length);
    assert.equal(meshes.reduce((sum,m)=>sum+m.thinInstanceCount,0),trees.length);
    for(const t of trees)assert.ok(meshes.some(m=>m.getBoundingInfo().boundingBox.intersectsPoint(new Vector3(t.x,t.y+t.height*0.7,t.z))));
    assert.ok(meshes.every(m=>!m.getBoundingInfo().boundingBox.intersectsPoint(Vector3.Zero())));
  } finally { scene.dispose();engine.dispose(); }
});

test('bundled row axes preserve every source point, including closed lines',()=>{
  const city:City=JSON.parse(readFileSync('public/data/city.json','utf8'));
  const {features}=JSON.parse(readFileSync('public/data/source.geojson','utf8'));
  const rows=features.filter((f:{properties:{natural?:string}})=>f.properties.natural==='tree_row');
  assert.equal(city.treeRows!.length,rows.length);
  for(const f of rows) {
    const line=f.geometry.type==='Polygon'?f.geometry.coordinates[0]:f.geometry.coordinates;
    assert.deepEqual(city.treeRows!.find(r=>'way/'+r.id===f.id)!.points,
      line.map(([lon,lat]:Point)=>project(lon,lat,city.origin)));
  }
});
