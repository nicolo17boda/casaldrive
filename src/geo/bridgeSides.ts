import type { City, Point, Road } from './types';
import { bridgeHeight, projectRoad } from './roadElevation';
import { terrainHeight } from './terrain';
import { bridgeWalk, offsetPoint } from '../world/roadOffsets';

export interface BridgeSide {
  a:Point; b:Point; ya:number; yb:number;
  wall:boolean; rail:boolean; side:number; index:number;
}

// Plan once for both the mesh and collision queries. Only approach walls
// extend to the terrain. Leave space for roads crossing below or joining.
export function planBridgeSides(city:City) {
  const cells=new Map<number,Set<Road>>();
  const cell=(n:number)=>Math.floor(n/32);
  for(const r of city.roads)for(let i=1;i<r.points.length;i++) {
    const [x,z]=r.points[i-1],[u,v]=r.points[i],w=r.width/2+5;
    for(let j=cell(Math.min(x,u)-w);j<=cell(Math.max(x,u)+w);j++)
      for(let k=cell(Math.min(z,v)-w);k<=cell(Math.max(z,v)+w);k++) {
        const key=j*65536+k;
        if(!cells.has(key))cells.set(key,new Set());
        cells.get(key)!.add(r);
      }
  }
  for(const r of city.roads)if(r.bridge&&r.lift) {
    const sides:BridgeSide[]=[];
    for(const side of [-1,1]) {
      const offset=side*(r.width/2+bridgeWalk(city,r,side)+0.25);
      const points=r.points.map((_,i)=>offsetPoint(r,i,offset));
      const heights=points.map(p=>bridgeHeight(city,r,...p));
      for(let i=1;i<points.length;i++) {
        const a=points[i-1],b=points[i],ya=heights[i-1],yb=heights[i];
        const rise=Math.max(r.lift[i-1],r.lift[i]);
        let wall=!!r.approach&&rise>0.34,rail=!r.approach||rise>0.65;
        if(!wall&&!rail)continue;
        const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
        if(length<0.01)continue;
        const n=Math.ceil(length/1.5);
        for(let j=0;j<=n&&(wall||rail);j++) {
          const t=j/n,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;
          for(const other of cells.get(cell(x)*65536+cell(z))??[]) {
            if(other===r)continue;
            const p=projectRoad(other,x,z);
            if(p.distance>other.width/2+1.15)continue;
            const height=other.bridge?bridgeHeight(city,other,x,z):terrainHeight(city,x,z);
            const gap=ya+(yb-ya)*t-height;
            if(gap> -1.8)wall=false;
            // Keep parallel continuations protected at a shared end.
            const parallel=Math.abs(p.tx*(b[0]-a[0])+p.tz*(b[1]-a[1]))>0.94*length;
            if(Math.abs(gap)<1.8&&(!parallel||p.distance<other.width/2-0.1))rail=false;
          }
        }
        if(wall||rail)sides.push({a,b,ya,yb,wall,rail,side,index:i});
      }
    }
    r.sides=sides;
  }
  return city;
}

const sideGrids=new WeakMap<Road[],Map<number,BridgeSide[]>>();
const empty:BridgeSide[]=[];
export function nearbySides(roads:Road[],x:number,z:number) {
  let grid=sideGrids.get(roads);
  const cell=(n:number)=>Math.floor(n/16);
  if(!grid) {
    grid=new Map();
    for(const r of roads)for(const e of r.sides??[]) {
      const [a,b]=e.a,[c,d]=e.b;
      for(let j=cell(Math.min(a,c)-5);j<=cell(Math.max(a,c)+5);j++)
        for(let k=cell(Math.min(b,d)-5);k<=cell(Math.max(b,d)+5);k++) {
          const key=j*65536+k;
          if(!grid.has(key))grid.set(key,[]);
          grid.get(key)!.push(e);
        }
    }
    sideGrids.set(roads,grid);
  }
  return grid.get(cell(x)*65536+cell(z))??empty;
}

export function sideContact(edge:BridgeSide,x:number,y:number,z:number,radius:number,height:number) {
  const {a,b,ya,yb,wall,rail}=edge,dx=b[0]-a[0],dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));
  if((x-a[0]-t*dx)**2+(z-a[1]-t*dz)**2>radius*radius)return false;
  const deck=ya+t*(yb-ya);
  return (wall&&y<deck-0.3)||(rail&&y<deck+1.1&&y+height>deck-0.35);
}
