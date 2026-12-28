import type { Point, Road } from '../geo/types';
import type { Strip } from './streetPlan';

/** Keep continuous runs on straight sections and trim only the blocked
 * part of the stripe. Locate the transition to within two centimetres. */
export function edgeLines(
  a:Point, b:Point, free:(p:Point)=>boolean, marks:Strip[],
  joint:(end:0|1, shift:number)=>Point, bridge?:Road,
) {
  const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz);
  if(length<0.02)return;
  const tx=dx/length,tz=dz/length;
  const at=(d:number):Point=>[a[0]+tx*d,a[1]+tz*d];
  const emit=(from:number,to:number)=>{
    if(to-from<0.1)return;
    // Both sides of the paint share mitred corners across bends. End cuts
    // inside a segment stay perpendicular to the painted line.
    const corner=(d:number,shift:number):Point=>{
      if(d===0)return joint(0,shift);
      if(d===length)return joint(1,shift);
      const [x,z]=at(d);
      return [x-tz*shift,z+tx*shift];
    };
    const corners=[corner(from,-0.06),corner(to,-0.06),corner(to,0.06),corner(from,0.06)];
    marks.push({point:at((from+to)/2),tx,tz,length:to-from,width:0.12,kind:'edge',corners,bridge});
  };
  const count=Math.ceil(length/0.75);
  let open=free(a), start=0;
  for(let i=1;i<=count;i++) {
    const end=length*i/count;
    const next=free(at(end));
    if(open===next)continue;
    let lo=length*(i-1)/count, hi=end;
    while(hi-lo>0.02) {
      const mid=(lo+hi)/2;
      if(free(at(mid))===open)lo=mid;
      else hi=mid;
    }
    if(open)emit(start,lo);
    else start=hi;
    open=next;
  }
  if(open)emit(start,length);
}
