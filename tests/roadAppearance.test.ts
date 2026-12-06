import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { roadsGeometry } from '../src/world/roadsGeometry';
import { geometryMesh } from '../src/world/babylonWorld';
import type { City } from '../src/geo/types';

test('asphalt UVs keep the same metre scale across turns, joins and negative coordinates after compaction', () => {
  const city: City = { name: 'junction', real: false, origin: [0,0], bounds: [-30,-30,30,30],
    spawn: { x: 0, z: 0, yaw: 0 }, buildings: [], areas: [], roads: [
      { id: 1, name: 'bend', width: 6, drivable: true, points: [[-20,-10],[0,0],[20,0]] },
      { id: 2, name: 'crossing', width: 4, drivable: true, points: [[0,-20],[0,20]] },
    ] };
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const mesh = geometryMesh(scene, 'roads', roadsGeometry(city, true));
    const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!;
    const uv = mesh.getVerticesData(VertexBuffer.UVKind)!;
    assert.equal(uv.length, mesh.getTotalVertices() * 2);
    for (let i = 0; i < mesh.getTotalVertices(); i++) {
      assert.ok(Math.abs(uv[i * 2] - positions[i * 3] / 4) < 1e-6);
      assert.ok(Math.abs(uv[i * 2 + 1] - positions[i * 3 + 2] / 4) < 1e-6);
    }
  } finally { scene.dispose(); engine.dispose(); }
});

import { stripGeometry, kerbGeometry, sidewalkOffset, ROAD_HEIGHT, PAINT_HEIGHT } from '../src/world/streetGeometry';
import type { Strip } from '../src/world/streetPlan';
import { terrainHeight } from '../src/geo/terrain';
import { asphaltPixels } from '../src/world/asphalt';
import { pavingPixels } from '../src/world/paving';

test('dropped sidewalk and kerb edges meet the DEM with consistent metre UVs',()=>{
  const city:City={name:'slope',real:false,origin:[0,0],bounds:[0,0,20,20],spawn:{x:1,z:1,yaw:0},buildings:[],areas:[],roads:[],
    terrain:{origin:[0,0],x:0,z:0,step:5,columns:5,rows:5,datum:0,source:'fixture',heights:Array.from({length:25},(_,i)=>(i%5)*0.4+Math.floor(i/5)*0.2)}};
  const s:Strip={point:[5,5],tx:1,tz:0,length:8,width:2,kerbHeight:0.14,ramps:[[5,0]]};
  assert.equal(sidewalkOffset(s,5,5),0.08);
  assert.ok(Math.abs(sidewalkOffset(s,10,5)-0.2)<1e-8);
  const top=stripGeometry(s,city,true),kerb=kerbGeometry(s,city,top);
  const p=top.getAttribute('position'),uv=top.getAttribute('uv');
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),z=p.getZ(i);
    assert.ok(Math.abs(p.getY(i)-terrainHeight(city,x,z)-sidewalkOffset(s,x,z))<1e-6);
    assert.ok(Math.abs(uv.getX(i)-x/4)<1e-6);
  }
  const k=kerb.getAttribute('position');assert.ok(k.count>0);
  for(let i=0;i<k.count;i++) {
    const x=k.getX(i),z=k.getZ(i),h=k.getY(i)-terrainHeight(city,x,z);
    assert.ok(Math.abs(h-ROAD_HEIGHT)<1e-6||Math.abs(h-sidewalkOffset(s,x,z))<1e-6);
  }
  const paint=stripGeometry({...s,kind:'yield'},city),q=paint.getAttribute('position');
  for(let i=0;i<q.count;i++)assert.ok(Math.abs(q.getY(i)-terrainHeight(city,q.getX(i),q.getZ(i))-PAINT_HEIGHT)<1e-6);
  for(const g of [top,paint]){const n=g.getAttribute('normal');for(let i=0;i<n.count;i++)assert.ok(n.getY(i)>0);}
  top.dispose();kerb.dispose();paint.dispose();
});
test('procedural road materials are deterministic, opaque and visually distinct',()=>{
  const asphalt=asphaltPixels(32);
  assert.deepEqual(asphalt,asphaltPixels(32));
  for(const kind of ['paving','kerb','paint'] as const) {
    const pixels=pavingPixels(kind,32);assert.deepEqual(pixels,pavingPixels(kind,32));
    assert.notDeepEqual(pixels,asphalt.diffuse);
    for(let i=3;i<pixels.length;i+=4)assert.equal(pixels[i],255);
  }
});
