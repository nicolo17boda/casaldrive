import type { Scene } from '@babylonjs/core/scene';

/** Cull resident terrain features behind the driving fog. Use complete batch
 * bounds, since a long road or an orchard can extend well outside its cell. */
export function regionalVisibility(scene:Scene) {
  const batches=scene.meshes.filter(m=>/^(buildings-|trees-|areas-|roads-|bump-|bridge-)/.test(m.name))
    .map(mesh=>({mesh,box:mesh.getBoundingInfo().boundingBox,shown:true}));
  let lastX=Infinity,lastZ=Infinity,previous=true;
  return (x:number,z:number,overview:boolean)=>{
    if(previous===overview && (overview || Math.hypot(x-lastX,z-lastZ)<70))return;
    previous=overview;lastX=x;lastZ=z;
    for(const entry of batches) {
      const {minimumWorld:lo,maximumWorld:hi}=entry.box;
      const dx=Math.max(0,lo.x-x,x-hi.x),dz=Math.max(0,lo.z-z,z-hi.z);
      const visible=overview || dx*dx+dz*dz<1500*1500;
      if(visible!==entry.shown) {
        entry.mesh.setEnabled(visible);
        entry.shown=visible;
      }
    }
  };
}
