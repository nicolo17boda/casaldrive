import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';
import type { BufferGeometry } from 'three';
import type { Point } from '../geo/types';

// Four rows in a ten-metre repeat. The longest parcel edge estimates the
// direction of planting. OSM provides the boundary and land use only.
export function vineUV(geometry:BufferGeometry,points:Point[]) {
  let tx=1,tz=0,longest=0;
  for(let i=1;i<points.length;i++) {
    const dx=points[i][0]-points[i-1][0],dz=points[i][1]-points[i-1][1],length=Math.hypot(dx,dz);
    if(length>longest){tx=dx/length;tz=dz/length;longest=length;}
  }
  const pos=geometry.getAttribute('position'),uv=geometry.getAttribute('uv');
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i)-points[0][0],z=pos.getZ(i)-points[0][1];
    uv.setXY(i,(x*tx+z*tz)/10,(z*tx-x*tz)/10);
  }
}

export function vineTexture(scene:Scene) {
  const size=256,pixels=new Uint8ClampedArray(size*size*4);
  let seed=547;
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>24)/255;
  for(let j=0;j<size;j++)for(let i=0;i<size;i++) {
    const y=(j%64)-32;
    const edge=10+2*Math.sin(i*Math.PI/16)+noise()*6;
    const shade=y>edge && y<edge+8?0.68:1;
    const tint=Math.abs(y)<edge?[73,100,41]:Math.abs(y)<20?[144,120,78]:[147,151,82];
    const gain=shade*(0.78+noise()*0.43);
    pixels.set([tint[0]*gain,tint[1]*gain,tint[2]*gain,255],4*(j*size+i));
  }
  const texture=RawTexture.CreateRGBATexture(new Uint8Array(pixels.buffer),size,size,scene,true,false,Texture.TRILINEAR_SAMPLINGMODE);
  texture.wrapU=texture.wrapV=Texture.WRAP_ADDRESSMODE;
  texture.anisotropicFilteringLevel=4;
  return texture;
}
