import { BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Shape } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildingFoundation, terrainHeight } from '../geo/terrain';
import type { Building, City, Point } from '../geo/types';
import { conformToTerrain } from './terrainGeometry';

// Front edges of buildings over OSM footways 81073850 and 81073846.
// Indices run in local +X, with +Z looking out into Via Roma. The retained
// range omits intermediate vertices on the short sides of the arcade.
const fronts=new Map<number,number[]>([
  // vertex count, start, end, retained from, retained through, depth, expected start X/Z
  [307850815,[24,22,0,2,20,2.95,-139,2]],
  [307850811,[15,10,12,0,7,2.95,-142,31]],
  [307850813,[16,14,0,2,12,2.95,-145,52]],
  [305853376,[19,0,17,7,14,2.95,-148,71]],
  [303748811,[14,4,3,6,1,2.95,-151,98]],
  [303748814,[20,16,17,0,14,2.95,-156,129]],
  [-406111200,[20,18,0,2,16,3.55,-137,22]],
]);

export function arcadePlan(city:City) {
  const plans=new Map<Building,Front>();
  if(!city.real)return plans;
  const paths=new Set(city.roads.map(r=>r.id));
  for(const b of city.buildings) {
    const spec=fronts.get(b.id);
    if(!spec || !paths.has(b.id<0?81073846:81073850))continue;
    const [count,start,end,first,last,depth,x,z]=spec;
    const p=b.points;
    if(p.length!==count || Math.hypot(p[start][0]-x,p[start][1]-z)>1 || b.height<6)continue;
    const a=p[start],c=p[end],length=Math.hypot(c[0]-a[0],c[1]-a[1]);
    const tx=(c[0]-a[0])/length,tz=(c[1]-a[1])/length;
    const at=(u:number,v:number):Point=>[a[0]+tx*u-tz*v,a[1]+tz*u+tx*v];
    const left=at(0,-depth),right=at(length,-depth);
    const retained=first<=last?p.slice(first,last+1):[...p.slice(first,-1),...p.slice(0,last+1)];
    // Preserve the winding of the retained back wall, including the eastern courtyard.
    const startsSouth=b.id===305853376 || b.id===303748811;
    const ends=startsSouth?[right,left]:[left,right];
    const ground=[...retained,...ends,retained[0]];
    const {base}=buildingFoundation(city,b);
    plans.set(b,{ground,at,depth,length,yaw:Math.atan2(-tz,tx),ceiling:base+3.16});
  }
  return plans;
}
interface Front {
  ground:Point[];
  at:(u:number,v:number)=>Point;
  depth:number; length:number; yaw:number; ceiling:number;
}

type Tint=[number,number,number];
const stone:Tint=[0.78,0.68,0.53], cream:Tint=[0.94,0.85,0.69], bronze:Tint=[0.19,0.15,0.12];
const frames:Tint[]=[[0.13,0.25,0.22],[0.44,0.19,0.13],[0.19,0.24,0.32],[0.49,0.34,0.2]];

export function arcadeGeometry(city:City,plans:Map<Building,Front>) {
  const solid:BufferGeometry[]=[],lit:BufferGeometry[]=[],floors:BufferGeometry[]=[];
  // Adjacent houses can share a pier. Support both arches with a single
  // column reaching the higher spring line, without coincident stone faces.
  const piers=new Map<string,number>();
  const key=(p:Point)=>p.map(n=>n.toFixed(2)).join(',');
  for(const {at,length,ceiling} of plans.values())for(const u of [0,length]) {
    const id=key(at(u,0));
    piers.set(id,Math.max(piers.get(id)??-Infinity,ceiling));
  }
  for(const [b,{at,length,depth,yaw,ceiling}] of plans) {
    const bays=Math.round(length/3.75),span=length/bays;
    function add(source:BufferGeometry,tint:Tint,u:number,y:number,v:number,light=false) {
      const g=source.index?source.toNonIndexed():source;
      if(g!==source)source.dispose();
      const [x,z]=at(u,v);
      g.rotateY(yaw).translate(x,y,z);
      const colors=new Float32Array(g.getAttribute('position').count*3);
      for(let i=0;i<colors.length;i+=3)colors.set(tint,i);
      g.setAttribute('color',new Float32BufferAttribute(colors,3));
      (light?lit:solid).push(g);
    }
    function box(w:number,h:number,d:number,u:number,y:number,v:number,tint:Tint,light=false) {
      add(new BoxGeometry(w,h,d),tint,u,y,v,light);
    }
    const corners=[at(0,0),at(length,0),at(length,-depth),at(0,-depth)];
    const floor=new BufferGeometry();
    floor.setAttribute('position',new Float32BufferAttribute([0,1,2,0,2,3].flatMap(i=>[corners[i][0],0.085,corners[i][1]]),3));
    floor.setAttribute('uv',new Float32BufferAttribute([0,1,2,0,2,3].flatMap(i=>corners[i].map(m=>m/4)),2));
    floor.computeVertexNormals();
    floors.push(conformToTerrain(floor,city,0.085));
    box(length,0.19,0.34,length/2,ceiling+0.07,0,stone);
    box(length,0.08,0.42,length/2,ceiling+0.21,0,cream);
    for(let i=0;i<=bays;i++) {
      const u=i*span;
      const foot=terrainHeight(city,...at(u,0));
      const spring=ceiling-1.02;
      const id=key(at(u,0));
      if((i>0 && i<bays) || piers.get(id)===ceiling) {
        piers.delete(id);
        const shaft=spring-foot-0.47;
        add(new CylinderGeometry(0.18,0.225,shaft,12),stone,u,foot+0.34+shaft/2,-0.26);
        box(0.54,0.42,0.56,u,foot+0.15,-0.26,stone);
        box(0.58,0.18,0.59,u,spring-0.07,-0.26,cream);
      }
      if(i===bays)break;
      const mid=u+span/2;
      const arch=new Shape();
      arch.moveTo(-span/2,0);arch.lineTo(-span/2+0.18,0);
      arch.absellipse(0,0,span/2-0.18,0.86,Math.PI,0,true,0);
      arch.lineTo(span/2,0);arch.lineTo(span/2,1.04);arch.lineTo(-span/2,1.04);arch.closePath();
      add(new ExtrudeGeometry(arch,{depth:0.51,bevelEnabled:false,curveSegments:9}),cream,mid,spring,-0.51);
      box(0.23,0.32,0.56,mid,ceiling-0.1,-0.25,stone);
      // Recessed display, glazed door, brass handle and projecting fabric blind.
      const y=terrainHeight(city,...at(mid,-depth))+0.08;
      const style=(Math.abs(b.id)+Math.floor(i/2))%frames.length;
      const frame=frames[style],v=-depth;
      const width=span-0.34;
      box(width,2.75,0.13,mid,y+1.35,v+0.05,frame);
      box(width-1.21,1.84,0.06,mid-0.48,y+1.28,v+0.14,[0.34,0.46,0.49],true);
      box(0.76,1.98,0.06,mid+width/2-0.52,y+1.2,v+0.14,[0.21,0.32,0.34],true);
      box(0.042,0.54,0.12,mid+width/2-0.84,y+1,v+0.21,[0.85,0.62,0.27]);
      box(width-1.14,0.11,0.29,mid-0.48,y+0.32,v+0.14,stone);
      box(width-0.16,0.13,0.14,mid,y+2.35,v+0.16,bronze);
      if(style%2===0) {
        add(new BoxGeometry(width,0.065,0.79).rotateX(0.3),frame,mid,y+2.58,v+0.47);
        box(width,0.12,0.05,mid,y+2.42,v+0.84,frame);
      }
      add(new CylinderGeometry(0.21,0.17,0.11,12),cream,mid,ceiling-0.07,-depth/2,true);
    }
  }
  const merge=(parts:BufferGeometry[])=>{
    const mesh=mergeGeometries(parts)!;
    parts.forEach(g=>g.dispose());
    return mesh;
  };
  return {stone:merge(solid),glass:merge(lit),floor:merge(floors)};
}
