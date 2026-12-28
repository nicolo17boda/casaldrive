import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';

/** Periodic, deterministic aggregate grain. No downloads or canvas dependency. */
export function asphaltPixels(size = 512) {
  const diffuse = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);
  let seed = 173;
  for (let i = 0; i < height.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    height[i] = seed / 4294967296;
  }
  const at = (x: number, y: number) => height[((y + size) % size) * size + (x + size) % size];
  const coarse=(x:number,y:number,scale:number)=>{
    const gx=x/size*scale,gy=y/size*scale,ix=Math.floor(gx),iy=Math.floor(gy);
    const hash=(a:number,b:number)=>{const n=(Math.imul((a+scale)%scale+11,374761393)^Math.imul((b+scale)%scale+31,668265263))>>>0;return ((n^(n>>>13))>>>0)/4294967296;};
    const sx=(gx-ix)**2*(3-2*(gx-ix)),sy=(gy-iy)**2*(3-2*(gy-iy));
    return (hash(ix,iy)*(1-sx)+hash(ix+1,iy)*sx)*(1-sy)+(hash(ix,iy+1)*(1-sx)+hash(ix+1,iy+1)*sx)*sy;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const offset = (y * size + x) * 4;
    const grain = at(x, y);
    const mottling = (coarse(x,y,4)-0.5)*16+(coarse(x,y,16)-0.5)*9;
    // Separate darker binder pockets from exposed aggregate. All noise
    // octaves tile at exactly four metres even where two ways meet.
    const chips=coarse(x,y,96);
    const binder=coarse(x,y,32);
    const pits=grain<0.065 && binder<0.6 ? 32 : 0;
    const value = Math.round(145 + grain*46 + mottling + (chips-0.5)*35 + (binder-0.5)*14 - pits);
    diffuse.set([value, value + 1, value + 2, 255], offset);
    const nx = (at(x - 1, y) - at(x + 1, y)) * 0.16;
    const ny = (at(x, y - 1) - at(x, y + 1)) * 0.16;
    const length = Math.hypot(nx, ny, 1);
    normal.set([Math.round(127.5 + nx / length * 127.5),
      Math.round(127.5 + ny / length * 127.5), Math.round(127.5 + 127.5 / length), 255], offset);
  }
  return { diffuse, normal };
}

export function asphaltTextures(scene: Scene) {
  const size=512, pixels = asphaltPixels(size);
  const diffuse = RawTexture.CreateRGBATexture(pixels.diffuse, size, size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  const normal = RawTexture.CreateRGBATexture(pixels.normal, size, size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  diffuse.name = 'asphalt-grain';
  normal.name = 'asphalt-normal';
  normal.gammaSpace = false;
  for (const texture of [diffuse, normal]) {
    texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE;
    texture.anisotropicFilteringLevel = 4;
  }
  return { diffuse, normal };
}
