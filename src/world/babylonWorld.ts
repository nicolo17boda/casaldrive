import { vineTexture, vineUV } from './vineyards';
import { arcadeGeometry, arcadePlan } from './viaRoma';
import { historicGeometry, isCastle, isDuomo } from './historicCentre';
import { brickPixels, civicTowerGeometry, isCivicTower } from './civicTower';
import { towerClock } from './towerClock';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { facadePixels, width as facadeWidth, height as facadeHeight } from './facades';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Material } from '@babylonjs/core/Materials/material';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import { Float32BufferAttribute, ShapeGeometry, type BufferGeometry } from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildingChunks, shape } from './geometry';
import { roadFootprints } from './roadFootprints';
import { roadsGeometry } from './roadsGeometry';
import { roadRelief } from '../geo/roadElevation';
import { tunnelShell, bumpGeometry, bridgeEdges, bridgeDeckGeometry } from './roadReliefGeometry';
import { surfaceMaterials } from './surfaceMaterials';
import { roadSurface, surfaceKind, type SurfaceKind } from '../geo/surfaces';
import type { City } from '../geo/types';
import { conformToTerrain, terrainGeometry } from './terrainGeometry';

export function material(scene: Scene, name: string, color: string) {
  const result = new StandardMaterial(name, scene);
  result.diffuseColor = Color3.FromHexString(color);
  result.specularColor.set(0.06, 0.06, 0.06);
  return result;
}

/** Keep the proven polygon triangulation, uploading its buffers to Babylon once. */
export function geometryMesh(scene: Scene, name: string, geometry: BufferGeometry, compact=true) {
  // Merge only vertices whose complete attributes match: roof/wall normals and
  // colors remain separate, so sharp edges and courtyard geometry are preserved.
  if(compact) {
    const merged=mergeVertices(geometry,1e-6);
    geometry.dispose();
    geometry=merged;
  }
  const mesh = new Mesh(name, scene);
  // Three's buffers have right-handed, counterclockwise triangles; Babylon's
  // procedural primitives use the opposite convention even in a RH scene.
  mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
  const vertices = new VertexData();
  const positions = geometry.getAttribute('position');
  vertices.positions = Float32Array.from(positions.array);
  vertices.normals = Float32Array.from(geometry.getAttribute('normal').array);
  const uv = geometry.getAttribute('uv');
  if (uv) vertices.uvs = Float32Array.from(uv.array);
  const IndexArray = positions.count <= 65536 ? Uint16Array : Uint32Array;
  if(geometry.index)vertices.indices=IndexArray.from(geometry.index.array);
  else {
    const indices=new IndexArray(positions.count);
    for(let i=0;i<indices.length;i++)indices[i]=i;
    vertices.indices=indices;
  }
  const colors = geometry.getAttribute('color');
  if (colors) {
    const rgba = new Float32Array(colors.count * 4);
    for (let i = 0; i < colors.count; i++) {
      rgba[i * 4] = colors.getX(i);
      rgba[i * 4 + 1] = colors.getY(i);
      rgba[i * 4 + 2] = colors.getZ(i);
      rgba[i * 4 + 3] = 1;
    }
    vertices.colors = rgba;
  }
  vertices.applyToMesh(mesh);
  geometry.dispose();
  mesh.isPickable = false;
  mesh.freezeWorldMatrix();
  mesh.doNotSyncBoundingInfo = true;
  mesh.receiveShadows = true;
  return mesh;
}

export function createCityWorld(scene: Scene, city: City) {
  const ground = city.terrain ? geometryMesh(scene, 'ground', terrainGeometry(city))
    : CreateGround('ground', { width: 6000, height: 6000 }, scene);
  ground.material = material(scene, 'ground-material', '#c5c5ae');
  ground.isPickable = false;
  ground.freezeWorldMatrix();
  ground.doNotSyncBoundingInfo = true;
  ground.receiveShadows = true;
  const areaMaterials = {
    vineyard: material(scene,'vineyard','#ffffff'),
    green: material(scene, 'green', '#7f9569'),
    water: material(scene, 'water', '#83a6ad'),
  };
  const getSurface=surfaceMaterials(scene);
  if(city.areas.some(a=>a.field==='vineyard'))areaMaterials.vineyard.diffuseTexture=vineTexture(scene);
  if(city.areas.some(area=>area.kind==='green')) {
    areaMaterials.green.diffuseTexture=getSurface('grass').diffuseTexture;
    areaMaterials.green.diffuseColor.set(1,1,1);
    areaMaterials.green.specularColor.set(0.01,0.01,0.01);
  }
  const areaSpan=city.places?1200:400;
  const crops=[[1.18,1.02,0.65],[1.24,0.91,0.64],[1.05,1.11,0.72],[0.92,1.01,0.66],[1.13,0.97,0.85]];
  const areaBatches = new Map<string, { kind: 'green'|'water'|'vineyard'|SurfaceKind; parts: BufferGeometry[] }>();
  for (const area of city.areas) {
    let geometry: BufferGeometry = new ShapeGeometry(shape(area.points, area.holes));
    geometry.rotateX(-Math.PI / 2);
    const offset=area.field?0.012:0.025;
    geometry.translate(0, offset, 0);
    const positions=geometry.getAttribute('position'),uv=geometry.getAttribute('uv');
    for(let i=0;i<positions.count;i++)uv.setXY(i,positions.getX(i)/4,positions.getZ(i)/4);
    geometry = conformToTerrain(geometry, city, offset);
    if(area.field==='vineyard')vineUV(geometry,area.points);
    else if(area.kind==='green' && city.places) {
      const tint=area.field==='orchard'?[0.69,0.92,0.75]:
        area.field?crops[Math.abs(area.id)%crops.length]:[1,1,1];
      const count=geometry.getAttribute('position').count,colors=new Float32Array(count*3);
      for(let i=0;i<count;i++)colors.set(tint,i*3);
      geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
    }
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox!;
    // Coarser rural batches keep the regional overview affordable.
    const kind=area.field==='vineyard'?'vineyard':area.kind==='square'?surfaceKind(area.surface,area.parking?'asphalt':'paving'):area.kind;
    const key = `${kind}-${Math.floor((bounds.min.x + bounds.max.x) / areaSpan)},${Math.floor((bounds.min.z + bounds.max.z) / areaSpan)}`;
    const batch = areaBatches.get(key) ?? { kind, parts: [] };
    batch.parts.push(geometry);
    areaBatches.set(key, batch);
  }
  for (const [key, { kind, parts }] of areaBatches) {
    const merged = mergeGeometries(parts, false)!;
    parts.forEach(part => part.dispose());
    const mesh = geometryMesh(scene, `areas-${key}`, merged);
    mesh.material = kind === 'vineyard' ? areaMaterials.vineyard : kind === 'green' ? areaMaterials.green
      : kind === 'water' ? areaMaterials.water : getSurface(kind);
  }
  const tunnels=city.roads.filter(r=>r.tunnel).flatMap(r=>tunnelShell(city,r));
  if(tunnels.length) {
    const shell=mergeGeometries(tunnels,false)!;
    tunnels.forEach(g=>g.dispose());
    geometryMesh(scene,'tunnel-shells',shell).material=material(scene,'tunnel-concrete','#82847f');
  }
  const footprints=roadFootprints(city);
  const roadBatches=new Map<string,{kind:SurfaceKind;roads:City['roads']}>();
  for(const road of city.roads) {
    const kind=roadSurface(city,road),mid=road.points[Math.floor(road.points.length/2)];
    const key=city.places?`${kind}-${Math.floor(mid[0]/1000)},${Math.floor(mid[1]/1000)}`:kind;
    const batch=roadBatches.get(key)??{kind,roads:[]};
    batch.roads.push(road);roadBatches.set(key,batch);
  }
  for(const [key,{kind,roads}] of roadBatches) {
    // Rendering classification does not alter drivable flags or vehicle physics.
    const subset={...city,roads};
    geometryMesh(scene,`roads-${key}`,roadsGeometry(subset,undefined,footprints)).material=getSurface(kind);
  }
  for(const bump of roadRelief(city).bumps)
    geometryMesh(scene,`bump-${bump.id}`,bumpGeometry(city,bump)).material=getSurface(roadSurface(city,bump.road));
  const concrete=material(scene,'bridge-edges','#a4a6a2'),metal=material(scene,'bridge-railings','#81898a');
  const deckMaterial=material(scene,'bridge-concrete','#acb3b5');
  const sections=new Map<string,City['roads']>();
  for(const road of roadRelief(city).bridges) {
    const [x,z]=road.points[Math.floor(road.points.length/2)];
    const key=Math.floor(x/1000)+','+Math.floor(z/1000);
    if(!sections.has(key))sections.set(key,[]);
    sections.get(key)!.push(road);
  }
  for(const [key,roads] of sections) {
    const parts=roads.map(road=>bridgeEdges(city,road));
    const decks=roads.map(road=>bridgeDeckGeometry(city,road,true));
    for(const [name,geometries,surface] of [
      ['deck',decks,deckMaterial],['edge',parts.flatMap(p=>p.concrete),concrete],
      ['rail',parts.flatMap(p=>p.metal),metal]] as const) {
      if(!geometries.length)continue;
      const merged=mergeGeometries(geometries,false)!;geometries.forEach(g=>g.dispose());
      geometryMesh(scene,`bridge-${name}-${key}`,merged).material=surface;
    }
  }
  const buildings = material(scene, 'buildings-material', '#ffffff');
  const facade = RawTexture.CreateRGBATexture(facadePixels(), facadeWidth, facadeHeight, scene,
    true, false, Texture.TRILINEAR_SAMPLINGMODE);
  facade.name = 'residential-facades';
  facade.wrapU = Texture.WRAP_ADDRESSMODE;
  facade.wrapV = Texture.CLAMP_ADDRESSMODE;
  facade.anisotropicFilteringLevel = 4;
  buildings.diffuseTexture = facade;
  const landmarkMaterials:StandardMaterial[]=[];
  const tower=city.buildings.find(isCivicTower);
  const historic=city.buildings.filter(b=>isCastle(b)||isDuomo(b));
  if(tower || historic.length) {
    const brick=material(scene,'tower-brick','#ffffff');
    const texture=RawTexture.CreateRGBATexture(brickPixels(),256,256,scene,true,false,Texture.TRILINEAR_SAMPLINGMODE);
    texture.wrapU=texture.wrapV=Texture.WRAP_ADDRESSMODE;
    texture.anisotropicFilteringLevel=4;
    brick.diffuseTexture=texture;
    const stone=material(scene,'tower-stone','#ffffff');
    stone.linkEmissiveWithDiffuse=brick.linkEmissiveWithDiffuse=true;
    landmarkMaterials.push(brick,stone);
    for(const b of historic) {
      const {walls,details}=historicGeometry(city,b);
      const name=isCastle(b)?'castle':'duomo';
      geometryMesh(scene,'buildings-'+name+'-walls',walls).material=brick;
      geometryMesh(scene,'buildings-'+name+'-details',details).material=stone;
    }
    if(tower) {
      const {shaft,ornament,dials}=civicTowerGeometry(city,tower);
      const clock=material(scene,'tower-clock','#ffebbb');
      towerClock(scene,clock);
      geometryMesh(scene,'buildings-tower-shaft',shaft).material=brick;
      geometryMesh(scene,'buildings-tower-loggia',ornament).material=stone;
      geometryMesh(scene,'buildings-tower-clock',dials).material=clock;
    }
  }
  const arcades=arcadePlan(city);
  if(arcades.size) {
    const {stone,glass,floor}=arcadeGeometry(city,arcades);
    geometryMesh(scene,'buildings-arcade',stone).material=material(scene,'arcade-stone','#ffffff');
    geometryMesh(scene,'arcade-floor',floor).material=getSurface('paving');
    const windows=material(scene,'shop-glass','#ffffff');
    windows.specularColor.set(0.35,0.4,0.42);
    windows.linkEmissiveWithDiffuse=true;
    geometryMesh(scene,'shop-windows',glass).material=windows;
    landmarkMaterials.push(windows);
  }
  for (const { key, geometry } of buildingChunks(city.buildings.filter(b=>b!==tower && !historic.includes(b)), city, arcades)) {
    geometryMesh(scene, `buildings-${key}`, geometry).material = buildings;
  }
  return landmarkMaterials;
}
