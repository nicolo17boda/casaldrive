import '@babylonjs/core/Meshes/thinInstanceMesh';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { geometryMesh, material } from './babylonWorld';
import type { Tree } from './treePlan';

/** A metre-radius crown on a ten-metre reference tree. The trunk and branches
 * scale with the crown. Vertex tint shades the canopy from below. */
function prototypeTree(wood:boolean) {
  const parts:BufferGeometry[]=[];
  function tint(g:BufferGeometry,foliage:boolean) {
    const p=g.getAttribute('position'),colors=new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const noise=Math.sin(23*x+11*z+5*y)*Math.cos(14*z-8*y);
      if(foliage) {
        const gain=0.52+0.052*y+0.12*noise;
        colors.set([0.37*gain,0.54*gain,0.245*gain],i*3);
      } else {
        const gain=0.86+noise*0.1;
        colors.set([0.34*gain,0.26*gain,0.19*gain],i*3);
      }
    }
    g.setAttribute('color',new Float32BufferAttribute(colors,3));
    parts.push(g);
  }
  tint(new CylinderGeometry(0.048,0.092,5.9,wood?5:8,1,true).toNonIndexed().translate(0,2.77,0),false);
  if(!wood)for(let i=0;i<4;i++) {
    const branch=new CylinderGeometry(0.019,0.045,2.65,5,1,true).toNonIndexed();
    branch.rotateZ(-0.175).translate(0.226,4.14+i*0.23,0).rotateY(i*2.4);
    tint(branch,false);
  }
  function crown(x:number,y:number,z:number,r:number,h:number,detail:number) {
    const g=new IcosahedronGeometry(1,detail),p=g.getAttribute('position');
    for(let i=0;i<p.count;i++) {
      const u=p.getX(i),v=p.getY(i),w=p.getZ(i);
      // The same displacement at repeated vertices keeps the lobes closed.
      const k=1+0.085*Math.sin(7*u+3*v)*Math.cos(6*w-5*v);
      p.setXYZ(i,x+u*k*r,y+v*k*h,z+w*k*r);
    }
    g.computeVertexNormals();
    tint(g,true);
  }
  crown(0,7.15,0,0.84,2.85,wood?0:1);
  const lobes=wood?2:5;
  for(let i=0;i<lobes;i++) {
    const a=2*Math.PI*i/lobes;
    crown(0.5*Math.cos(a),5.7+0.58*Math.sin(3.7*i),0.5*Math.sin(a),0.55,1.9,0);
  }
  const geometry=mergeGeometries(parts,false)!;
  parts.forEach(p=>p.dispose());
  return geometry;
}

export function createTrees(scene:Scene,trees:Tree[]) {
  if(!trees.length)return [];
  const barkAndLeaves=material(scene,'tree-bark-and-leaves','#ffffff');
  barkAndLeaves.specularColor.set(0.012,0.012,0.012);
  const groups=new Map<string,Tree[]>();
  for(const tree of trees) {
    const key=[tree.source==='wood'?'wood':'urban',Math.floor(tree.x/300),Math.floor(tree.z/300)].join('-');
    const group=groups.get(key)??[];
    group.push(tree);groups.set(key,group);
  }
  const urban=prototypeTree(false),wood=prototypeTree(true);
  const meshes=[];
  for(const [key,group] of groups) {
    const model=key.startsWith('wood')?wood:urban;
    const mesh=geometryMesh(scene,'trees-'+key,model.clone());
    mesh.material=barkAndLeaves;
    const matrices=new Float32Array(group.length*16),colors=new Float32Array(group.length*4);
    for(const [i,t] of group.entries()) {
      Matrix.Compose(new Vector3(t.radius,t.height/10,t.radius),
        Quaternion.RotationYawPitchRoll(t.rotation,0,0),new Vector3(t.x,t.y,t.z)).copyToArray(matrices,i*16);
      const warm=Math.sin(t.rotation),light=0.9+0.1*Math.cos(t.rotation*3);
      colors.set([(1+0.19*warm)*light,light,(1-0.18*warm)*light,1],i*4);
    }
    mesh.thinInstanceSetBuffer('matrix',matrices,16);
    mesh.thinInstanceSetBuffer('color',colors,4);
    // geometryMesh freezes local bounds. Expand them to the complete batch.
    mesh.thinInstanceRefreshBoundingInfo(true);
    meshes.push(mesh);
  }
  urban.dispose();wood.dispose();
  return meshes;
}
