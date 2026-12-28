import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import type { Scene } from '@babylonjs/core/scene';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { dialAngles } from './civicTower';

/** Share a single face and redraw only on minute changes, also after tab sleep. */
export function towerClock(scene:Scene,material:StandardMaterial) {
  if(typeof document==='undefined')return;
  const face=new DynamicTexture('civic-clock',512,scene,true);
  const ctx=face.getContext() as CanvasRenderingContext2D;
  material.diffuseTexture=face;
  material.emissiveTexture=face;
  face.level=1;
  material.linkEmissiveWithDiffuse=true;
  material.diffuseColor.set(0.82,0.76,0.63);
  const labels=['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'];
  let last=-1;
  function refresh() {
    const now=new Date(),minute=Math.floor(now.getTime()/60000);
    if(last===minute)return;
    last=minute;
    const angles=dialAngles(now);
    ctx.save();
    ctx.fillStyle='#be995e';ctx.fillRect(0,0,512,512);
    ctx.translate(256,256);
    const disk=(r:number,color:string)=>{
      ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
    };
    disk(253,'#3b3126');disk(246,'#ecd9ad');disk(159,'#6a4928');disk(154,'#f3e5c4');
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 43px Georgia, serif';
    ctx.fillStyle='#241f1c';
    for(let i=0;i<60;i++) {
      if(i%5===0)ctx.fillText(labels[i/5],0,-193);
      ctx.fillRect(-2,-241,4,i%5===0?19:9);
      ctx.rotate(Math.PI/30);
    }
    function hand(angle:number,length:number,width:number) {
      ctx.save();ctx.rotate(angle);
      ctx.beginPath();ctx.moveTo(0,-length);ctx.lineTo(width,-length*0.68);
      ctx.lineTo(width*0.4,32);ctx.lineTo(-width*0.4,32);ctx.lineTo(-width,-length*0.68);
      ctx.closePath();ctx.fill();ctx.restore();
    }
    hand(angles.hour,144,14);hand(angles.minute,223,8);
    disk(16,'#30241c');disk(9,'#bb8d41');
    ctx.restore();face.update(true);
  }
  refresh();
  scene.onBeforeRenderObservable.add(refresh);
}
