import type { Building, City, Point } from '../geo/types';
import { terrainHeight, terrainPose } from '../geo/terrain';
import type { StreetPlan } from './streetPlan';
import type { Tree } from './treePlan';

export const models=[
  {length:3.72,width:1.69,height:1.47},
  {length:4.48,width:1.81,height:1.43},
  {length:4.31,width:1.84,height:1.68},
];
export interface ParkedCar {
  x:number; y:number; z:number; yaw:number; pitch:number; roll:number;
  model:number; paint:number; parallel:boolean; roadId:number;
  obstacle:Building;
}

export function parkedPlan(city:City,layout:StreetPlan,trees:Tree[]) {
  const cars:ParkedCar[]=[];
  if(!layout.parking?.length)return cars;
  const obstacles:Point[]=[...layout.props.map(p=>p.point),...trees.map(({x,z}):Point=>[x,z])];
  const crossings=city.streetDetails?.nodes.filter(n=>n.tags.highway==='crossing')??[];
  const paths=city.roads.filter(r=>!r.drivable && !r.bridge);
  for(const bay of layout.parking) {
    const [x,z]=bay.point;
    // Stable per bay, even when another neighbourhood is regenerated.
    let seed=Math.imul(Math.round(x*100),73856093)^Math.imul(Math.round(z*100),19349663);
    const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    if(random()>0.64 || Math.hypot(x-city.spawn.x,z-city.spawn.z)<10)continue;
    const model=Math.floor(random()*models.length);
    const {length,width,height}=models[model];
    const reverse=!bay.parallel && random()<0.35;
    const yaw=Math.atan2(-bay.tx,-bay.tz)+(reverse?Math.PI:0);
    const sin=Math.sin(yaw),cos=Math.cos(yaw);
    const point=(u:number,v:number):Point=>[x+cos*u+sin*v,z-sin*u+cos*v];
    const near=([a,b]:Point,margin:number)=>
      Math.abs((a-x)*cos-(b-z)*sin)<width/2+margin && Math.abs((a-x)*sin+(b-z)*cos)<length/2+margin;
    if(obstacles.some(p=>near(p,0.42)) || crossings.some(n=>near(n.point,4)))continue;
    // Test both rectangles on their four local axes, including a door gap.
    if(cars.some(c=>{
      const dx=c.x-x,dz=c.z-z;
      if(dx*dx+dz*dz>36)return false;
      const other=models[c.model];
      const a=Math.abs(Math.cos(yaw-c.yaw)),b=Math.abs(Math.sin(yaw-c.yaw));
      const overlaps=(angle:number,w:number,l:number)=>
        Math.abs(dx*Math.cos(angle)-dz*Math.sin(angle))<w/2+0.28 &&
        Math.abs(dx*Math.sin(angle)+dz*Math.cos(angle))<l/2+0.28;
      return overlaps(yaw,width+a*other.width+b*other.length,length+a*other.length+b*other.width) &&
        overlaps(c.yaw,other.width+a*width+b*length,other.length+a*length+b*width);
    }))continue;
    // Keep mapped pedestrian links clear even where they cross a parking polygon.
    if(paths.some(r=>r.points.some(([a,b],i)=>{
      if(!i)return false;
      const [u,v]=r.points[i-1],dx=a-u,dz=b-v;
      const t=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz||1)));
      return near([u+t*dx,v+t*dz],r.width/2+0.25);
    })))continue;
    const {pitch,roll}=terrainPose(city,x,z,yaw);
    const surface=bay.parallel?0.06:0.025;
    const y=terrainHeight(city,x,z)+surface;
    const w=width/2,l=length/2;
    const points=[point(-w,-l),point(w,-l),point(w,l),point(-w,l)];
    cars.push({x,y,z,yaw,pitch,roll,model,paint:Math.floor(random()*10),parallel:bay.parallel,roadId:bay.roadId,
      obstacle:{id:-10000000000-cars.length,points,height:surface+height,buildingType:'parked_car'}});
  }
  return cars;
}
