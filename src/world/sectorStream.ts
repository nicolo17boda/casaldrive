import type { Point } from '../geo/types';

export interface Sector {
  x:number; z:number; radius:number;
  build:()=>Generator<void,void>;
  release:()=>void;
}

/** Build the immediate neighbourhood on spawn/teleport, then prefetch in
 * nearest-first order. A wider eviction ring prevents boundary churn. */
export function sectorStream(sectors:Sector[]) {
  const active=new Map<Sector,Generator<void,void>|null>();
  let queue:Sector[]=[],last:Point|undefined;
  function advance(s:Sector) {
    const job=active.get(s)??s.build();
    const done=job.next().done;
    active.set(s,done?null:job);
    return done;
  }
  function update(x:number,z:number) {
    if(!last||Math.hypot(last[0]-x,last[1]-z)>=25) {
      last=[x,z];
      const distance=(s:Sector)=>Math.hypot(s.x-x,s.z-z)-s.radius;
      for(const [s,job] of active)if(distance(s)>850) {
        job?.return();s.release();active.delete(s);
      }
      queue=sectors.filter(s=>active.get(s)!==null && distance(s)<650)
        .sort((a,b)=>distance(b)-distance(a));
      while(queue.length && distance(queue.at(-1)!)<=335) {
        const s=queue.pop()!;
        while(!advance(s)){ /* Never defer lamp geometry inside 300 m. */ }
      }
    }
    const until=performance.now()+2;
    while(queue.length && performance.now()<until) {
      if(advance(queue.at(-1)!))queue.pop();
    }
  }
  return {update,active};
}
