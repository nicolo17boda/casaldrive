import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import type { SurfaceKind } from '../geo/surfaces';
import { asphaltTextures } from './asphalt';
import { pavingTexture } from './paving';

/** Four-metre periodic tiles; stone sizes and wear are illustrative, not surveyed. */
export function surfacePixels(kind: Exclude<SurfaceKind, 'asphalt'|'paving'>, size=256) {
  const pixels=new Uint8Array(size*size*4);
  const palettes={stone:[144,139,131],gravel:[164,153,132],earth:[133,115,89],
    grass:[108,126,76],concrete:[181,180,171],wood:[130,105,73]};
  const base=palettes[kind];
  const hash=(x:number,y:number)=>{const h=(Math.imul(x+41,374761393)^Math.imul(y+13,668265263))>>>0;return ((h^(h>>>13))>>>0)/4294967296;};
  for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
    const u=x/size,v=y/size,grain=hash(x,y);
    let shade=(grain-0.5)*(kind==='gravel'?52:kind==='grass'?42:17);
    const row=Math.floor(v*20),column=Math.floor(u*20+(row%2)/2);
    if(kind==='stone') {
      const a=(u*20+(row%2)/2)%1,b=(v*20)%1;
      shade+=hash(column,row)*24-12;
      if(a<0.10||b<0.10)shade-=48;
      else shade+=Math.min(a,1-a,b,1-b)*12;
    }
    if(kind==='concrete' && (u*2%1<0.012||v*2%1<0.012))shade-=37;
    if(kind==='wood')shade+=u*16%1<0.06?-44:Math.sin(v*Math.PI*64+Math.sin(u*Math.PI*16))*8;
    if(kind==='earth'||kind==='grass'||kind==='gravel')shade+=Math.sin(u*Math.PI*4)*Math.cos(v*Math.PI*6)*8;
    const i=(y*size+x)*4;
    for(let c=0;c<3;c++)pixels[i+c]=Math.max(0,Math.min(255,Math.round(base[c]+shade)));
    pixels[i+3]=255;
  }
  return pixels;
}

/** Scene-owned cache: each surface uploads once and is shared by road/area batches. */
export function surfaceMaterials(scene:Scene) {
  const cache=new Map<SurfaceKind,StandardMaterial>();
  return (kind:SurfaceKind) => {
    const existing=cache.get(kind);if(existing)return existing;
    const material=new StandardMaterial(`surface-${kind}`,scene);
    material.specularColor.set(0.025,0.025,0.025);
    material.specularPower=48;material.backFaceCulling=false;
    if(kind==='asphalt') {
      const textures=asphaltTextures(scene);
      material.diffuseColor=Color3.FromHexString('#494c50');
      material.diffuseTexture=textures.diffuse;material.bumpTexture=textures.normal;
    } else if(kind==='paving') material.diffuseTexture=pavingTexture(scene,'paving');
    else {
      const texture=RawTexture.CreateRGBATexture(surfacePixels(kind),256,256,scene,true,false,Texture.TRILINEAR_SAMPLINGMODE);
      texture.name=`surface-${kind}`;texture.wrapU=texture.wrapV=Texture.WRAP_ADDRESSMODE;texture.anisotropicFilteringLevel=4;
      material.diffuseTexture=texture;
    }
    cache.set(kind,material);return material;
  };
}
