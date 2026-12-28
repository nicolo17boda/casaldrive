import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';

export const LIT_RADIUS = 300;
const size = 512, metres = 1.5, span = size * metres;
const refresh = 12, spread = 15;
// Include the distance to the next refresh, grid rounding and lamp arm length.
const full = LIT_RADIUS + refresh + 4;
const end = full + 36;

type Position = Pick<Vector3, 'x'|'z'>;

/** A moving, world-aligned light field. Recentring by whole texels keeps
 * the projected pools stationary on the road even at high vehicle speeds. */
export class LampField {
  readonly pixels = new Uint8Array(size*size*4);
  x = Infinity;
  z = Infinity;
  nearby: Vector3[] = [];

  constructor(private readonly lamps: Vector3[]) {}

  move(focus: Position) {
    if ((focus.x-this.x)**2 + (focus.z-this.z)**2 < refresh**2) return false;
    this.x = Math.round(focus.x/metres)*metres;
    this.z = Math.round(focus.z/metres)*metres;
    this.pixels.fill(0);
    this.nearby.length = 0;
    for (const lamp of this.lamps) {
      const dx = lamp.x-this.x, dz = lamp.z-this.z;
      const d2 = dx*dx+dz*dz;
      if (d2 >= end*end) continue;
      this.nearby.push(lamp);
      const fade = Math.min(1,(end-Math.sqrt(d2))/(end-full));
      const cx = size/2 + dx/metres - 0.5, cz = size/2 + dz/metres - 0.5;
      const radius = spread/metres;
      for (let j=Math.ceil(cz-radius);j<=cz+radius;j++) {
        for (let i=Math.ceil(cx-radius);i<=cx+radius;i++) {
          const r2 = ((i-cx)**2+(j-cz)**2)/(radius*radius);
          if (r2>=1) continue;
          const strength = fade*(1-r2)**2/(1+3*r2);
          const k = (j*size+i)*4;
          this.pixels[k] = Math.min(255,this.pixels[k]+Math.round(255*strength));
          this.pixels[k+1] = Math.min(255,this.pixels[k+1]+Math.round(205*strength));
          this.pixels[k+2] = Math.min(255,this.pixels[k+2]+Math.round(137*strength));
          this.pixels[k+3] = 255;
        }
      }
    }
    return true;
  }
}

export function streetLighting(scene: Scene, lamps: Vector3[]) {
  const field = new LampField(lamps);
  const texture = RawTexture.CreateRGBATexture(field.pixels,size,size,scene,false,false,Texture.BILINEAR_SAMPLINGMODE);
  texture.name = 'street-light-field';
  texture.coordinatesIndex = 1;
  texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  texture.uScale = texture.vScale = 1/span;
  texture.level = 0;
  const materials = new Set<StandardMaterial>();
  function attach(mesh:Scene['meshes'][number]) {
    // All these static meshes store positions in city coordinates. Preserve
    // UV1 for asphalt grain, paint, paving joints and normal maps.
    if (!/^(ground$|roads-|areas-|bump-|bridge-decks|street-(paint|kerb|sidewalk|lamp):)/.test(mesh.name)) return;
    const material = mesh.material;
    const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
    if (!(material instanceof StandardMaterial) || !positions) return;
    const uv = new Float32Array(positions.length/3*2);
    for(let i=0,j=0;i<positions.length;i+=3) {
      uv[j++] = positions[i];
      uv[j++] = positions[i+2];
    }
    mesh.setVerticesData(VertexBuffer.UV2Kind,uv);
    if (!materials.has(material)) {
      material.emissiveTexture = texture;
      material.linkEmissiveWithDiffuse = true;
      materials.add(material);
    }
  }
  scene.meshes.forEach(attach);
  function update(focus: Position, night: number) {
    texture.level = night;
    if (night>0 && field.move(focus)) {
      texture.uOffset = 0.5-field.x/span;
      texture.vOffset = 0.5-field.z/span;
      texture.update(field.pixels);
    }
    return field.nearby;
  }
  return {update,materials,attach};
}
