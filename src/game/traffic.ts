import type { TrafficRoute } from '../world/trafficRoutes';
import { models } from '../world/parkedPlan';
import { signalState } from '../world/signalState';
import { CAR_HALF_LENGTH, CAR_HALF_WIDTH, touchesVehicle, type MovingBody } from './collision';
import type { City } from '../geo/types';
import { terrainHeight } from '../geo/terrain';
import { drivingPose } from '../geo/roadElevation';

export interface Driver extends MovingBody {
  route:TrafficRoute; distance:number; speed:number; target:number;
  model:number; paint:number; pitch:number; roll:number; y:number;
  stopped:number; cleared:number; braking:boolean;
}
// Keep signalling through the apex. Negative distance wraps to the previous
// turn so the flash does not cut out where the route starts a new lap.
export function turnSignal(c:Pick<Driver,'distance'|'speed'|'route'>):0|1|-1 {
  const {length,turns}=c.route;
  let next=Math.min(24,Math.max(14,c.speed*2.7)),side:0|1|-1=0;
  for(const turn of turns) {
    const d=(turn.at-c.distance+length+5)%length-5;
    if(d<next){next=d;side=turn.side;}
  }
  return side;
}
type Player={y?:number;x:number;z:number;yaw:number};
export function sampleRoute(r:TrafficRoute,distance:number) {
  const u=(distance%r.length)/r.step,i=Math.min(Math.floor(u),r.points.length-1),t=u-i;
  const a=r.points[i],b=r.points[(i+1)%r.points.length];
  const delta=b.yaw-a.yaw;
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,
    yaw:a.yaw+Math.atan2(Math.sin(delta),Math.cos(delta))*t};
}

function desiredSpeed(c:Driver,others:MovingBody[],seconds:number,elapsed:number) {
  const r=c.route;
  let speed=12;
  // Brake in advance of tight curves. Sampling along the lane also catches
  // a queue around a bend without braking for parallel oncoming vehicles.
  const nearby=others.filter(o=>o!==c && (c.x-o.x)**2+(c.z-o.z)**2<32*32);
  for(let i=0;i<20;i++) {
    const d=i*r.step,p=r.points[Math.floor((c.distance+d)/r.step)%r.points.length];
    speed=Math.min(speed,Math.sqrt(p.speed*p.speed+5*d));
    if(i>0 && nearby.some(o=>touchesVehicle(p.x,p.z,p.yaw,c.halfWidth+0.12,c.halfLength+0.5,o))) {
      speed=Math.min(speed,Math.sqrt(5*Math.max(0,d-2.6)));
      break;
    }
  }
  for(const [index,{at,prop}] of r.controls.entries()) {
    const d=(at-c.distance+r.length)%r.length;
    if(d>35) {
      if(c.cleared===index)c.cleared=-1;
      continue;
    }
    if(c.cleared===index)continue;
    if(prop.kind==='signal') {
      const state=signalState(seconds,prop.phase??0);
      if(state==='green')continue;
      if(state==='amber' && d<c.speed*c.speed/7.5){c.cleared=index;continue;}
    } else if(prop.kind==='stop') {
      if(d<1 && c.speed<0.15)c.stopped+=elapsed;
      if(c.stopped>=1.2){c.stopped=0;c.cleared=index;continue;}
    } else {
      speed=Math.min(speed,Math.sqrt(9+4*d));
      const conflict=nearby.some(o=>{
        if(Math.abs(Math.cos(c.yaw-o.yaw))>0.92)return false;
        const ahead=sampleRoute(r,at+5);
        const dx=o.x-ahead.x,dz=o.z-ahead.z;
        return dx*dx+dz*dz<14*14 && dx*Math.sin(o.yaw)+dz*Math.cos(o.yaw)>0;
      });
      if(!conflict)continue;
    }
    speed=Math.min(speed,Math.sqrt(5*Math.max(0,d-0.45)));
  }
  return speed;
}

export function createTraffic(city:City,routes:TrafficRoute[],initial:Player) {
  const cars:Driver[]=[];
  for(const [k,route] of routes.entries()) {
    const count=Math.max(1,Math.floor(route.length/(route.local?90:118)));
    for(let i=0;i<count;i++) {
      const distance=(i+(route.local?0.21:0.33))*route.length/count,p=sampleRoute(route,distance);
      if(Math.hypot(p.x-initial.x,p.z-initial.z)<16 || Math.hypot(p.x-city.spawn.x,p.z-city.spawn.z)<16 ||
         cars.some(c=>Math.hypot(p.x-c.x,p.z-c.z)<10))continue;
      const model=(k+i)%models.length,{length,width}=models[model];
      cars.push({...p,...drivingPose(city,p.x,p.z,p.yaw),route,distance,model,paint:(k*7+3*i)%10,
        halfWidth:width/2,halfLength:length/2,speed:0,target:0,cleared:-1,stopped:0,braking:false});
    }
  }
  const player:MovingBody={...initial,halfLength:CAR_HALF_LENGTH,halfWidth:CAR_HALF_WIDTH};
  // AI circuits are ground-only. Simulation steps may run several times
  // before render alignment refreshes car.y, so never compare stale heights.
  const bodies:MovingBody[]=[...cars,player];
  // A reset can put the player directly into a moving car. Reposition only
  // the affected driver on an empty part of its own lane, outside the view
  // immediately around the reset point.
  function clearReset(pose:Player) {
    for(const c of cars) {
      if(!touchesVehicle(pose.x,pose.z,pose.yaw,CAR_HALF_WIDTH,CAR_HALF_LENGTH,c))continue;
      for(let d=60;d<c.route.length;d+=8) {
        const distance=(c.distance+d)%c.route.length,p=sampleRoute(c.route,distance);
        if(Math.hypot(pose.x-p.x,pose.z-p.z)<36 ||
           cars.some(other=>other!==c && Math.hypot(other.x-p.x,other.z-p.z)<14))continue;
        Object.assign(c,p,drivingPose(city,p.x,p.z,p.yaw),{distance,speed:0,target:0,stopped:0,cleared:-1,braking:true});
        break;
      }
    }
  }
  let think=0;
  function step(dt:number,seconds:number,pose:Player,gates:MovingBody[]=[],walkers:MovingBody[]=[]) {
    const aboveTraffic=pose.y!==undefined&&pose.y-terrainHeight(city,pose.x,pose.z)>2.1;
    const active:MovingBody[]=aboveTraffic?cars:bodies;
    const atSpawn=pose.x===city.spawn.x && pose.z===city.spawn.z;
    if((atSpawn && (player.x!==pose.x || player.z!==pose.z)) || Math.hypot(player.x-pose.x,player.z-pose.z)>5) {
      if(!aboveTraffic)clearReset(pose);
      think=0;
    }
    player.y=pose.y;player.x=pose.x;player.z=pose.z;player.yaw=pose.yaw;
    think-=dt;
    if(think<=0) {
      const ahead=gates.length?active.concat(gates):active;
      for(const c of cars)c.target=desiredSpeed(c,ahead,seconds,0.1);
      think+=0.1;
    }
    for(const c of cars) {
      c.braking=c.target<c.speed-0.2 || c.target<0.1;
      c.speed+=Math.max(-4.5*dt,Math.min(2*dt,c.target-c.speed));
      if(c.speed<=0)continue;
      const distance=(c.distance+c.speed*dt)%c.route.length;
      const p=sampleRoute(c.route,distance);
      if(active.some(o=>o!==c && touchesVehicle(p.x,p.z,p.yaw,c.halfWidth,c.halfLength,o)) ||
         walkers.some(w=>touchesVehicle(p.x,p.z,p.yaw,c.halfWidth,c.halfLength,w))) {
        c.speed=0;c.braking=true;continue;
      }
      Object.assign(c,p,{distance});
    }
  }
  function align() {
    for(const c of cars)Object.assign(c,drivingPose(city,c.x,c.z,c.yaw,c.y));
  }
  return {cars,step,align};
}
