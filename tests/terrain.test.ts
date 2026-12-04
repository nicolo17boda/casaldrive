import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { terrainHeight, terrainPose, buildingFoundation, validTerrain } from '../src/geo/terrain';
import { terrainGeometry } from '../src/world/terrainGeometry';
import { roadsGeometry } from '../src/world/roadsGeometry';
import { buildingChunks } from '../src/world/geometry';
import { createVehicle, emptyControls, stepVehicle } from '../src/game/physics';
import { cameraTravelFraction } from '../src/game/cameraCollision';
import { MotionInterpolator } from '../src/game/interpolation';
import type { City, Terrain } from '../src/geo/types';

function slope(gx = 0.1, gz = -0.05): City {
  return { name: 'slope fixture', real: false, origin: [0,0], bounds: [-90,-90,90,90],
    spawn: { x: 0, z: 0, yaw: 0 }, buildings: [], areas: [], roads: [
      { id: 1, name: 'N/S', points: [[0,-80],[0,80]], drivable: true, width: 7 },
      { id: 2, name: 'E/W', points: [[-80,0],[80,0]], drivable: true, width: 7 },
    ], terrain: { origin: [0,0], x: -100, z: -100, columns: 3, rows: 3, step: 100,
      datum: 100, source: 'synthetic test only', heights: Array.from({length:9}, (_,i) =>
        (-100 + i%3*100)*gx + (-100 + Math.floor(i/3)*100)*gz) } };
}

test('height sampler matches rendered terrain triangles, including a nonplanar grid cell', () => {
  const city = slope(); city.terrain!.heights[4] = 15;
  const mesh = new Mesh(terrainGeometry(city), new MeshBasicMaterial());
  try {
    for (const [x,z] of [[-80,-50],[-20,-30],[20,30],[50,50],[0,0],[100,100]]) {
      const hits = new Raycaster(new Vector3(x,100,z), new Vector3(0,-1,0)).intersectObject(mesh);
      assert.ok(hits.length);
      assert.ok(Math.abs(hits[0].point.y - terrainHeight(city,x,z)) < 1e-5);
    }
    assert.equal(terrainHeight(city,200,200), terrainHeight(city,100,100));
    assert.equal(terrainHeight({},1,1),0);
  } finally { mesh.geometry.dispose(); (mesh.material as MeshBasicMaterial).dispose(); }
});

test('roads conform exactly across cell edges and junctions with continuous metric UVs', () => {
  const city = slope(); city.terrain!.heights[4] = 9;
  const geometry = roadsGeometry(city,true), p = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
  for (let i=0;i<p.count;i++) {
    assert.ok(Math.abs(p.getY(i) - terrainHeight(city,p.getX(i),p.getZ(i)) - 0.06) < 1e-5);
    assert.ok(Math.abs(uv.getX(i)-p.getX(i)/4) < 1e-5);
  }
  // Every triangle interior also lies on the DEM plane; vertices alone are insufficient.
  for (let i=0;i<p.count;i+=3) {
    const x=(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3, z=(p.getZ(i)+p.getZ(i+1)+p.getZ(i+2))/3;
    const y=(p.getY(i)+p.getY(i+1)+p.getY(i+2))/3;
    assert.ok(Math.abs(y-terrainHeight(city,x,z)-0.06)<1e-5);
  }
  const mesh = new Mesh(geometry,new MeshBasicMaterial());
  for (const [x,z] of [[0,0],[2,2],[0,40],[40,0]]) {
    const hits=new Raycaster(new Vector3(x,100,z),new Vector3(0,-1,0)).intersectObject(mesh);
    assert.ok(hits.length);
    assert.ok(hits.every(hit=>Math.abs(hit.point.y-terrainHeight(city,x,z)-0.06)<1e-5));
  }
  geometry.dispose(); (mesh.material as MeshBasicMaterial).dispose();
});

test('uphill coasting slows more than downhill; a parked vehicle rolls unless handbrake holds it', () => {
  const city=slope(0,-0.1), uphill=createVehicle(city.spawn,city), downhill=createVehicle({...city.spawn,yaw:Math.PI},city);
  uphill.speed=downhill.speed=10; uphill.vz=-10; downhill.vz=10;
  for(let i=0;i<120;i++) { stepVehicle(uphill,emptyControls(),1/120,city); stepVehicle(downhill,emptyControls(),1/120,city); }
  assert.ok(downhill.speed>uphill.speed+1.5);
  assert.ok(uphill.y>0.06 && uphill.pitch>0);
  const parked=createVehicle(city.spawn,city), free=createVehicle(city.spawn,city);
  for(let i=0;i<240;i++) {
    stepVehicle(parked,{...emptyControls(),handbrake:true},1/120,city);
    stepVehicle(free,emptyControls(),1/120,city);
  }
  assert.equal(parked.z,0); assert.ok(parked.speed === 0); // Signed zero is also stationary.
  assert.ok(free.speed<0 && free.z>0);
});

test('terrain attitude, interpolation, pause and reset include vertical pose', () => {
  const city=slope(), s=createVehicle(city.spawn,city);
  assert.ok(s.pitch>0 && s.roll>0);
  const reversed=terrainPose(city,0,0,Math.PI);
  assert.ok(reversed.pitch<0 && reversed.roll<0);
  const motion=new MotionInterpolator(s);
  motion.advance(s,1/120,false,()=>{ s.y+=1; s.pitch+=0.1; });
  motion.advance(s,1/240,false,()=>{});
  assert.ok(Math.abs(motion.pose.y-0.56)<1e-9);
  const before={...motion.pose}; motion.advance(s,1,true,()=>{throw Error('must pause');});
  assert.deepEqual(motion.pose,before);
  Object.assign(s,createVehicle({...city.spawn,x:30},city));
  motion.advance(s,0,true,()=>{});
  assert.equal(motion.pose.y,s.y); assert.equal(motion.pose.pitch,s.pitch);
});

test('foundations remain level, preserve roof height and camera retracts from elevated roofs and terrain', () => {
  const city=slope(); const building={id:1,height:12,points:[[20,20],[40,20],[40,40],[20,40]] as [number,number][]};
  city.buildings=[building];
  const {base,bottom}=buildingFoundation(city,building);
  const [{geometry}]=buildingChunks(city.buildings,city); geometry.computeBoundingBox();
  assert.ok(Math.abs(geometry.boundingBox!.max.y-base-12)<1e-5);
  assert.ok(Math.abs(geometry.boundingBox!.min.y-bottom)<1e-5); geometry.dispose();
  assert.ok(cameraTravelFraction({x:0,y:8,z:30},{x:50,y:8,z:30},city)<1);
  city.buildings=[];
  assert.ok(cameraTravelFraction({x:0,y:2,z:0},{x:80,y:2,z:0},city)<1);
  assert.equal(cameraTravelFraction({x:0,y:20,z:0},{x:80,y:20,z:0},city),1);
});

test('bundled relief is finite, covers the city, and rejects mismatched/malformed grids', () => {
  const city: City=JSON.parse(readFileSync('public/data/city.json','utf8'));
  const terrain: Terrain=JSON.parse(readFileSync('public/data/terrain.json','utf8'));
  assert.ok(validTerrain(terrain,city));
  assert.equal(validTerrain({...terrain,origin:[0,0]},city),false);
  assert.equal(validTerrain({...terrain,step:0},city),false);
  assert.equal(validTerrain({...terrain,heights:[NaN]},city),false);
  city.terrain=terrain;
  for(const road of city.roads) for(const [x,z] of road.points) assert.ok(Number.isFinite(terrainHeight(city,x,z)));
  assert.ok(Math.abs(terrainHeight(city,city.spawn.x,city.spawn.z))<2);
});

test('foundations detect a DEM peak inside a footprint and along long edges', () => {
  const city=slope(0,0); city.terrain!.heights[4]=20;
  const building={id:99,height:10,points:[[-80,-80],[80,-80],[80,80],[-80,80]] as [number,number][]};
  assert.equal(buildingFoundation(city,building).base,20);
  const edge={id:100,height:10,points:[[-80,0],[80,0],[80,80],[-80,80]] as [number,number][]};
  assert.equal(buildingFoundation(city,edge).base,20);
});
