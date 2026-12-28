import { BufferGeometry,Float32BufferAttribute } from 'three';
import type { City, Point } from '../geo/types';
import { terrainHeight } from '../geo/terrain';
import { conformToTerrain } from './terrainGeometry';
import { across,between,type Verge } from './ruralRoads';

type V=[number,number,number];
const white:V=[0.89,0.87,0.78],black:V=[0.035,0.04,0.045],steel:V=[0.42,0.45,0.46];
function batch() {
  const pos:number[]=[],colors:number[]=[];
  return {
    quad(c:V,a:V,b:V,d:V,e:V) {
      pos.push(...a,...b,...d,...a,...d,...e);
      for(let i=0;i<6;i++)colors.push(...c);
    },
    finish() {
      if(!pos.length)return;
      const g=new BufferGeometry();
      g.setAttribute('position',new Float32BufferAttribute(pos,3));
      g.setAttribute('color',new Float32BufferAttribute(colors,3));
      g.computeVertexNormals();
      return g;
    }
  };
}

export function vergeGeometry(city:City,verges:Verge[]) {
  const soil=batch(),gravel=batch(),reflectors=batch();
  function ground([x,z]:Point,h:number):V{return [x,terrainHeight(city,x,z)+h,z];}
  for(const verge of verges) {
    const {a,b,side,marker,road}=verge,half=road.width/2;
    let seed=verge.seed;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
    const edge=(s:typeof a,d:number,h:number)=>ground(across(s,side*(half+d)),h);
    const width=road.highway==='unclassified'?0.55:0.86;
    const ends=side>0?[a,b]:[b,a];
    const [l,r]=ends;
    gravel.quad(white,edge(l,-0.08,0.044),edge(l,width,0.044),edge(r,width,0.044),edge(r,-0.08,0.044));
    // Raised banks preserve the DEM and keep the bottom visible above field polygons.
    const profile:[number,number,V][]=[
      [width,0.042,[0.39,0.42,0.21]],[1.3,0.18,[0.29,0.34,0.14]],
      [1.94,0.05,[0.17,0.15,0.09]],[2.24,0.05,[0.32,0.38,0.16]],
      [2.83,0.29,[0.41,0.46,0.23]],[3.3,0.01,black]
    ];
    for(let i=1;i<profile.length;i++) {
      const [u,h,c]=profile[i-1],[v,k]=profile[i];
      soil.quad(c,edge(l,u,h),edge(l,v,k),edge(r,v,k),edge(r,u,h));
    }
    const length=Math.hypot(a.centre[0]-b.centre[0],a.centre[1]-b.centre[1]);
    for(let i=0;i<Math.floor(length*1.35);i++) {
      const s=between(a,b,random()),outer=random()>0.35;
      const [x,y,z]=edge(s,outer?2.75+0.22*random():1.21+0.13*random(),outer?0.17:0.11);
      const shade=random(),h=0.15+random()*0.38;
      for(let j=0;j<3;j++) {
        const angle=j*2.094+shade,dx=Math.cos(angle),dz=Math.sin(angle);
        const c:V=[0.32+shade*0.25,0.39+shade*0.17,0.12+shade*0.12];
        soil.quad(c,[x-dz*0.05,y,z+dx*0.05],[x+dz*0.05,y,z-dx*0.05],
          [x+dx*0.21,y+h,z+dz*0.21],[x+dx*0.16,y+h*0.86,z+dz*0.16]);
      }
    }
    if(!marker)continue;
    const [x,y,z]=edge(between(a,b,0.5),1.2,0.14);
    const tx=(b.centre[0]-a.centre[0])/length,tz=(b.centre[1]-a.centre[1])/length;
    const at=(u:number,h:number,f:number):V=>[x-tz*u+tx*f,y+h,z+tx*u+tz*f];
    function box(w:number,d:number,lo:number,hi:number,c:V) {
      for(const s of [-1,1]) {
        soil.quad(c,at(-w*s,lo,d*s),at(w*s,lo,d*s),at(w*s,hi,d*s),at(-w*s,hi,d*s));
        soil.quad(c,at(w*s,lo,d*s),at(w*s,lo,-d*s),at(w*s,hi,-d*s),at(w*s,hi,d*s));
      }
      soil.quad(c,at(-w,hi,-d),at(w,hi,-d),at(w,hi,d),at(-w,hi,d));
    }
    if(marker==='post') {
      box(0.06,0.045,-0.13,0.67,white);
      box(0.06,0.045,0.67,0.91,black);
      box(0.06,0.045,0.91,0.97,white);
      for(const f of [-1,1]) {
        const face=f*0.049;
        reflectors.quad(side*f<0?[1,0.045,0.015]:white,at(-0.043,0.71,face),at(0.043,0.71,face),
          at(0.043,0.87,face),at(-0.043,0.87,face));
      }
    } else {
      box(0.032,0.032,-0.14,1.22,steel);
      box(0.39,0.026,1.2,1.98,black);
      // Both faces point towards the inside of the bend.
      for(const f of [-0.032,0.032])for(const h of [-0.32,0.32])
        reflectors.quad(white,at(-side*0.28,1.59,f),at(-side*0.03,1.59,f),
          at(side*0.29,1.59+h,f),at(side*0.04,1.59+h,f));
    }
  }
  const shoulders=gravel.finish();
  return {soil:soil.finish(),reflectors:reflectors.finish(),
    gravel:shoulders?conformToTerrain(shoulders,city,0.044):undefined};
}
