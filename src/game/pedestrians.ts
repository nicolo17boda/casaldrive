import { inside, touchesVehicle, type MovingBody } from './collision';
import type { City, Point } from '../geo/types';
import type { StreetPlan, Strip } from '../world/streetPlan';
import { sidewalkOffset } from '../world/streetGeometry';
import { signalState } from '../world/signalState';
import type { Tree } from '../world/treePlan';
import type { Driver } from './traffic';

interface Walk {
  a:Point; b:Point; length:number; strip?:Strip; phase?:0|1;
  gates:MovingBody[];
}
export interface Walker extends MovingBody {
  path:Walk; distance:number; direction:number; wait:number; pace:number;
  stride:number; id:number; moving:boolean; lift:number;
}
type Car={x:number;z:number;yaw:number;speed:number};
const distance=([x,z]:Point,[u,v]:Point)=>Math.hypot(u-x,v-z);
const midpoint=(a:Point,b:Point):Point=>[(a[0]+b[0])/2,(a[1]+b[1])/2];

export function pedestrianPaths(city:City,layout:StreetPlan,trees:Tree[]) {
  const paths:Walk[]=[];
  const obstacles:Point[]=[...layout.props.map(p=>p.point),...trees.map(t=>[t.x,t.z] as Point)];
  const spawn:Point=[city.spawn.x,city.spawn.z];
  const ramps=new Map<Point,Strip[]>();
  const panels=layout.sidewalks.filter(s=>!s.bridge&&!s.kerbOnly&&s.corners?.length===4&&s.width>=1);
  for(const s of panels)for(const p of s.ramps??[]) {
    const parts=ramps.get(p)??[];
    parts.push(s);ramps.set(p,parts);
  }
  // Accept a zebra only when both waiting spots lie on actual sidewalk panels.
  for(const zebra of layout.crosswalks??[]) {
    const {point,tx,tz,width}=zebra;
    const at=(d:number):Point=>[point[0]-tz*d,point[1]+tx*d];
    const a=at(-width/2-0.58),b=at(width/2+0.58);
    if(![a,b].every(p=>ramps.get(point)?.some(s=>inside(...p,s.corners!))))continue;
    if(obstacles.some(p=>distance(a,p)<0.6||distance(b,p)<0.6))continue;
    const phase=layout.props.find(p=>p.id===zebra.id && p.kind==='signal' && Math.abs(tx*p.tx+tz*p.tz)>0.85)?.phase;
    if(zebra.signal && phase===undefined)continue;
    if(paths.some(p=>distance(p.a,a)<15||distance(p.b,a)<15))continue;
    const gates:MovingBody[]=[];
    for(let d=-width/2+0.5;d<width/2;d+=1.2) {
      const [x,z]=at(d);
      gates.push({x,z,yaw:Math.atan2(tx,tz),halfWidth:0.72,halfLength:1.35});
    }
    paths.push({a,b,length:distance(a,b),phase,gates});
  }
  const walks=panels.filter(s=>s.length>=14 && !s.ramps?.length)
    .sort((a,b)=>distance(a.point,spawn)-distance(b.point,spawn));
  for(const strip of walks) {
    const [p,q,r,s]=strip.corners!;
    const start=midpoint(p,s),end=midpoint(q,r),len=distance(start,end);
    if(len<14)continue;
    const dx=(end[0]-start[0])/len,dz=(end[1]-start[1])/len;
    const a:Point=[start[0]+dx*1.2,start[1]+dz*1.2],b:Point=[end[0]-dx*1.2,end[1]-dz*1.2];
    if(paths.some(t=>distance(midpoint(t.a,t.b),strip.point)<30))continue;
    if(obstacles.some(([x,z])=>Math.abs((x-start[0])*dz-(z-start[1])*dx)<0.56 &&
      Math.abs((x-strip.point[0])*dx+(z-strip.point[1])*dz)<len/2))continue;
    paths.push({a,b,length:len-2.4,strip,gates:[]});
    if(paths.length>=220)break;
  }
  return paths;
}

function position(w:Walker,d:number) {
  const {a,b,length}=w.path;
  w.x=a[0]+(b[0]-a[0])*d/length;
  w.z=a[1]+(b[1]-a[1])*d/length;
  w.yaw=Math.atan2((a[0]-b[0])*w.direction,(a[1]-b[1])*w.direction);
  w.lift=w.path.strip?sidewalkOffset(w.path.strip,w.x,w.z):0.08;
}

export function createPedestrians(paths:Walk[]) {
  const walkers=paths.map((path,id)=>{
    const d=path.strip?path.length*((id*37%97)/97):0;
    const w:Walker={path,id,x:0,z:0,lift:0,yaw:0,distance:d,direction:1,pace:1.1+id%6*0.085,
      stride:id,wait:path.strip?0:1+id*7%16,moving:false,halfWidth:0.29,halfLength:0.24};
    position(w,d);
    return w;
  });
  const gates:MovingBody[]=[],near:Walker[]=[];
  let refresh=0;
  function step(dt:number,seconds:number,player:Car,cars:Driver[]) {
    refresh-=dt;
    if(refresh<=0) {
      refresh=0.4;near.length=0;
      for(const w of walkers)if((w.x-player.x)**2+(w.z-player.z)**2<190**2)near.push(w);
    }
    gates.length=0;
    for(const w of near) {
      const {path}=w;
      w.moving=false;
      if(w.wait>0){w.wait-=dt;continue;}
      const start=w.distance===0||w.distance===path.length;
      if(!path.strip && start) {
        const {phase}=path;
        // Leave enough time to clear the whole road before the signal changes.
        if(phase!==undefined && (signalState(seconds,phase)!=='red' ||
          (seconds+phase*32)%64+path.length/w.pace+1>64)) {w.wait=0.35;continue;}
        const blocked=(car:Car)=>{
          const dx=car.x-(path.a[0]+path.b[0])/2,dz=car.z-(path.a[1]+path.b[1])/2;
          const along=dx*Math.sin(car.yaw)+dz*Math.cos(car.yaw);
          const speed=Math.abs(car.speed);
          return Math.abs(dx*Math.cos(car.yaw)-dz*Math.sin(car.yaw))<path.length/2+1.2 &&
            Math.abs(along)<4+(along*car.speed>0?speed*0.6+speed*speed/6:0);
        };
        if(blocked(player)||cars.some(blocked)){w.wait=0.4;continue;}
      }
      if(!path.strip)gates.push(...path.gates);
      const d=Math.min(path.length,Math.max(0,w.distance+dt*w.pace*w.direction));
      position(w,d);
      if(touchesVehicle(player.x,player.z,player.yaw,1.05,2.1,w) ||
        (!path.strip && cars.some(c=>touchesVehicle(c.x,c.z,c.yaw,c.halfWidth,c.halfLength,w)))) {
        position(w,w.distance);
        continue;
      }
      w.stride+=Math.abs(d-w.distance)*4.6;
      w.distance=d;w.moving=true;
      if(d===path.length||d===0) {
        w.direction*=-1;w.moving=false;
        w.wait=path.strip?2+w.id%5:14+w.id%12;
      }
    }
  }
  return {walkers,near,gates,step};
}
