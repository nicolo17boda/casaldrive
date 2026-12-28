import { projectRoad, bridgeHeight, drivingPose } from '../src/geo/roadElevation';
import { extendCity } from '../src/geo/region';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { createGameScene } from '../src/game/babylonScene';
import { createVehicle } from '../src/game/physics';
import type { City } from '../src/geo/types';

const read=(key:string)=>JSON.parse(readFileSync('public/data/'+key+'.json','utf8'));
const core:City={...read('city'),terrain:read('terrain'),streetDetails:read('street-details')};
const city=process.argv.includes('--core')?core:extendCity(core,read('region'),read('region-terrain'));
const engine=new NullEngine();
const props={city,vehicle:createVehicle(city.spawn,city),paused:false,cameraMode:0,cameraDistance:10,engineVolume:0};
const onBridge=process.argv.includes('--bridge');
if(onBridge) {
  const bridge=city.roads.find(r=>r.id===52508633&&r.lift);
  if(!bridge)throw Error('Use --bridge with the regional map');
  const i=Math.floor(bridge.points.length/2),[x,z]=bridge.points[i],[u,v]=bridge.points[i+1];
  const yaw=Math.atan2(x-u,z-v);
  Object.assign(props.vehicle,{x,z,yaw},drivingPose(city,x,z,yaw,bridgeHeight(city,bridge,x,z)+0.06));
}
const rural=process.argv.includes('--rural');
if(rural) {
  const road=city.roads.find(r=>r.id===120396149);
  if(!road)throw Error('Use --rural with the regional map');
  const {x,z,tx,tz}=projectRoad(road,-2656,338);
  Object.assign(props.vehicle,createVehicle({x,z,yaw:Math.atan2(-tx,-tz)},city));
}
const game=createGameScene(engine,props);
try {
  const update:number[]=[],frames:number[]=[];
  for(let i=-120;i<600;i++){
    const start=performance.now();
    game.update(props,1/60);
    const mid=performance.now();
    game.scene.render();
    if(i>=0){update.push(mid-start);frames.push(performance.now()-start);}
  }
  const stats=(arr:number[])=>{
    arr.sort((a,b)=>a-b);
    const p=(n:number)=>+arr[Math.floor(arr.length*n)].toFixed(3);
    return {median:p(.5),p95:p(.95),p99:p(.99)};
  };
  console.log({updateMs:stats(update),nullEngineFrameMs:stats(frames),meshes:game.scene.meshes.length});
  console.log('CPU only.',rural?'Strada Pontestura.':onBridge?'Via Francesco Negri bridge.':'Piazza Castello.','No GPU or browser FPS measurement.');
} finally {game.dispose();engine.dispose();}
