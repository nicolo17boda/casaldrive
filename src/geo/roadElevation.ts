import type { City, Point, Road } from './types';
import { terrainHeight, terrainPose } from './terrain';
import { metres } from './roadWidths';

export function projectRoad(road:Road,x:number,z:number) {
  let nearest={distance:Infinity,index:0,fraction:0,along:0,x:0,z:0,tx:1,tz:0};let total=0;
  for(let i=1;i<road.points.length;i++) {
    const a=road.points[i-1],b=road.points[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(!length)continue;
    const tx=(b[0]-a[0])/length,tz=(b[1]-a[1])/length;
    const d=Math.max(0,Math.min(length,(x-a[0])*tx+(z-a[1])*tz));
    const px=a[0]+tx*d,pz=a[1]+tz*d,distance=Math.hypot(x-px,z-pz);
    if(distance<nearest.distance)nearest={distance,index:i-1,fraction:d/length,along:total+d,x:px,z:pz,tx,tz};
    total+=length;
  }
  return {...nearest,total};
}

/** Estimated deck joins the DEM at its abutments instead of following the riverbed.
 * layer is ordering, never a measured number of metres. */
export function bridgeHeight(city:Pick<City,'terrain'>,road:Road,x:number,z:number) {
  const p=projectRoad(road,x,z),a=road.points[0],b=road.points.at(-1)!;
  if(road.lift) {
    const {index:i,fraction:f}=p;
    return terrainHeight(city,x,z)+road.lift[i]*(1-f)+road.lift[i+1]*f;
  }
  const t=p.total?p.along/p.total:0;
  return terrainHeight(city,...a)*(1-t)+terrainHeight(city,...b)*t;
}
export const slabDepth=0.4;
export const tunnelCeiling=4.9;
const grids=new WeakMap<Road[],Map<number,Set<Road>>>();
const cell=(x:number)=>Math.floor(x/64);
export function nearbyStructures(roads:Road[],x:number,z:number) {
  let grid=grids.get(roads);
  if(!grid) {
    grid=new Map();
    for(const r of roads)if(r.bridge||r.tunnel)for(let i=1;i<r.points.length;i++) {
      const [a,b]=r.points[i-1],[c,d]=r.points[i],w=r.width/2+8;
      for(let u=cell(Math.min(a,c)-w);u<=cell(Math.max(a,c)+w);u++)
        for(let v=cell(Math.min(b,d)-w);v<=cell(Math.max(b,d)+w);v++) {
          const key=u*65536+v;
          if(!grid.has(key))grid.set(key,new Set());
          grid.get(key)!.add(r);
        }
    }
    grids.set(roads,grid);
  }
  return grid.get(cell(x)*65536+cell(z))??[];
}

export interface RoadBump {id:number;road:Road;point:Point;tx:number;tz:number;height:number;length:number;table:boolean;estimated:boolean}
const cache=new WeakMap<City,{bridges:Road[];bumps:RoadBump[]}>();
export function roadRelief(city:City) {
  const cached=cache.get(city);if(cached)return cached;
  const bumps:RoadBump[]=[];
  for(const node of city.streetDetails?.nodes??[]) {
    const kind=node.tags.traffic_calming;
    if(!['hump','bump','table'].includes(kind))continue;
    let candidate:{road:Road;p:ReturnType<typeof projectRoad>}|undefined;
    for(const road of city.roads) {
      if(!road.drivable||road.bridge)continue;
      const p=projectRoad(road,...node.point);
      if(p.distance<=road.width/2+1 && (!candidate||p.distance<candidate.p.distance))candidate={road,p};
    }
    if(!candidate)continue;
    const {road,p}=candidate,table=kind==='table';
    const measuredHeight=metres(node.tags['traffic_calming:height']),measuredLength=metres(node.tags['traffic_calming:length']);
    bumps.push({id:node.id,road,point:[p.x,p.z],tx:p.tx,tz:p.tz,table,
      height:Math.min(0.18,measuredHeight??0.1),length:Math.max(1,Math.min(12,measuredLength??(table?6:kind==='bump'?1:4))),
      estimated:!measuredHeight||!measuredLength});
  }
  const result={bridges:city.roads.filter(r=>r.bridge),bumps};cache.set(city,result);return result;
}
/** Piecewise linear profile, so the mesh and tyre samples agree exactly. */
export function bumpHeight(bump:RoadBump,x:number,z:number,shoulder=0) {
  const dx=x-bump.point[0],dz=z-bump.point[1];
  if(Math.abs(-dx*bump.tz+dz*bump.tx)>bump.road.width/2+shoulder)return 0;
  const t=Math.abs(dx*bump.tx+dz*bump.tz)/(bump.length/2);
  if(t>=1)return 0;
  if(bump.table)return bump.height*Math.min(1,(1-t)/0.4);
  const u=t*8,i=Math.floor(u),fraction=u-i;
  const h=(j:number)=>(1+Math.cos(Math.PI*j/8))/2;
  return bump.height*(h(i)*(1-fraction)+h(i+1)*fraction);
}
export function roadHeight(city:City,road:Road,x:number,z:number) {
  const base=road.bridge?bridgeHeight(city,road,x,z):terrainHeight(city,x,z);
  let raised=0;
  for(const b of roadRelief(city).bumps)if(b.road.id===road.id)raised=Math.max(raised,bumpHeight(b,x,z));
  return base+raised;
}

/** Select decks by proximity to the previous height: driving below a bridge must
 * not teleport the vehicle onto it. This is a surface follower, not suspension. */
export function drivingPose(city:Pick<City,'terrain'> & Partial<Pick<City,'roads'|'streetDetails'>>,x:number,z:number,yaw:number,previousY?:number) {
  if(!city.roads)return terrainPose(city,x,z,yaw);
  const full=city as City,{bumps}=roadRelief(full);
  const ground=terrainHeight(city,x,z),reference=previousY??ground;
  let selected:Road|undefined,difference=Math.abs(reference-ground-0.06);
  for(const road of nearbyStructures(city.roads,x,z)) {
    // Motorways and trunk roads are excluded from local traffic routing,
    // but their physical decks still support the player.
    if(!road.bridge||(!road.drivable&&!/^(motorway|trunk)(_link)?$/.test(road.highway??'')))continue;
    const p=projectRoad(road,x,z);
    if(p.distance>road.width/2||Math.abs((x-p.x)*p.tx+(z-p.z)*p.tz)>0.05)continue;
    const delta=Math.abs(bridgeHeight(city,road,x,z)+0.06-reference);
    const entering=road.lift&&delta<0.24&&Math.abs(Math.sin(yaw)*p.tx+Math.cos(yaw)*p.tz)>0.65;
    if(delta<=difference+0.001||(!selected&&entering)){selected=road;difference=delta;}
  }
  const sample=(px:number,pz:number)=>{
    if(selected)return bridgeHeight(city,selected,px,pz);
    let h=0;for(const b of bumps)h=Math.max(h,bumpHeight(b,px,pz));
    return terrainHeight(city,px,pz)+h;
  };
  const s=Math.sin(yaw),c=Math.cos(yaw),l=2.729/2,w=0.8;
  return {y:sample(x,z)+(city.terrain||selected||bumps.some(b=>bumpHeight(b,x,z)>0)?0.06:0),
    pitch:Math.atan2(sample(x-s*l,z-c*l)-sample(x+s*l,z+c*l),2*l),
    roll:Math.atan2(sample(x+c*w,z-s*w)-sample(x-c*w,z+s*w),2*w)};
}
