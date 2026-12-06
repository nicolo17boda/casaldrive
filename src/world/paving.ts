import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';

/** Seamless local materials: four-metre paving/paint tiles, one-metre kerb. */
export function pavingPixels(kind: 'paving'|'kerb'|'paint', size=256) {
  const pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
    const hash=(Math.imul(x+17,374761393)^Math.imul(y+71,668265263))>>>0;
    const noise=((hash^(hash>>>13))>>>0)%23;
    const unit=size/8;
    const row=Math.floor(y/unit),column=Math.floor((x+(row%2)*unit/2)/unit);
    const joint=kind==='paving' && ((x+(row%2)*unit/2)%unit<1.2 || y%unit<1.2);
    const kerbJoint=kind==='kerb' && x%(size/2)<2;
    const tileVariation=((row*13+column*7)%7)*2;
    const value=kind==='paint'?224+noise:joint?122:kerbJoint?110:kind==='kerb'?183+noise:174+noise+tileVariation;
    const offset=(y*size+x)*4;
    pixels.set([value,Math.min(255,value+(kind==='paint'?0:1)),Math.max(0,value-3),255],offset);
  }
  return pixels;
}
export function pavingTexture(scene:Scene,kind:'paving'|'kerb'|'paint') {
  const texture=RawTexture.CreateRGBATexture(pavingPixels(kind),256,256,scene,true,false,Texture.TRILINEAR_SAMPLINGMODE);
  texture.name=`street-${kind}`;texture.wrapU=texture.wrapV=Texture.WRAP_ADDRESSMODE;texture.anisotropicFilteringLevel=4;
  return texture;
}
