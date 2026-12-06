import { createGraphicsEngine } from '../src/game/graphicsEngine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { pavingTexture } from '../src/world/paving';
import { loadCity } from '../src/geo/loaders';
import { createGameScene } from '../src/game/babylonScene';
import { createVehicle } from '../src/game/physics';
const out=document.querySelector('#result')!;
try {
  const backend=new URLSearchParams(location.search).get('renderer')==='webgl'?'webgl':'webgpu';
  const graphics=await createGraphicsEngine(document.querySelector('#host')!,backend),engine=graphics.engine;
  if(new URLSearchParams(location.search).has('city')) {
    const city=await loadCity();
    const props={city,vehicle:createVehicle(city.spawn,city),paused:true,cameraMode:0,cameraDistance:8,engineVolume:0};
    const game=createGameScene(engine,props);
    game.update(props,0);
    game.scene.lights.forEach(light=>light.setEnabled(false));
    new HemisphericLight('diagnostic-daylight',Vector3.Up(),game.scene).intensity=1;
    game.scene.clearColor.set(0.7,0.8,0.9,1);game.scene.fogEnabled=false;
    game.scene.shadowsEnabled=!new URLSearchParams(location.search).has('noshadows');
    const sun=game.scene.getLightByName('sun')!;sun.setEnabled(true);sun.intensity=1.8;
    (sun as import('@babylonjs/core/Lights/directionalLight').DirectionalLight).direction.set(-0.5,-1,-0.5);
    game.scene.fogEnabled=true;game.scene.fogColor.set(0.7,0.8,0.9);
    sun.diffuse.set(1,0.94,0.84);
    game.thawMaterials();
    await game.scene.whenReadyAsync(true);
    engine.runRenderLoop(()=>game.scene.render());
    out.textContent=backend+' city '+(game.scene.shadowsEnabled?'shadows':'no shadows');
  } else {
  const scene=new Scene(engine),camera=new FreeCamera('view',new Vector3(0,3,-8),scene);camera.setTarget(new Vector3(0,0,10));
  new HemisphericLight('light',Vector3.Up(),scene);
  const texture=pavingTexture(scene,'paving');
  const ground=CreateGround('surface',{width:20,height:100},scene),mat=new StandardMaterial('paving',scene);mat.diffuseTexture=texture;texture.uScale=5;texture.vScale=25;ground.material=mat;
  await scene.whenReadyAsync();
  let frames=0;
  engine.runRenderLoop(()=>{scene.render();if(++frames===5)void read().catch(error=>{out.textContent=String(error);engine.stopRenderLoop();});});
  async function read(){
    const levels=[];
    for(let i=0;i<9;i++) {
      const p=await texture.readPixels(0,i) as Uint8Array;
      let sum=0;for(let j=0;j<p.length;j+=4)sum+=p[j];
      levels.push({level:i,bytes:p.length,mean:sum/(p.length/4)});
    }
    out.textContent=JSON.stringify({backend,levels});engine.stopRenderLoop();
  }
  }
} catch(error){out.textContent=String(error);}
