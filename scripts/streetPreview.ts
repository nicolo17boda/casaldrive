import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { createCityWorld } from '../src/world/babylonWorld';
import { createStreetFurniture } from '../src/world/streetFurniture';
import type { City } from '../src/geo/types';
const canvas=document.querySelector<HTMLCanvasElement>('#scene')!;
const engine=new Engine(canvas,true),scene=new Scene(engine);scene.useRightHandedSystem=true;
scene.clearColor=new Color4(0.7,0.78,0.83,1);
const city:City={name:'Verifica sintetica',real:false,origin:[0,0],bounds:[-50,-30,50,30],spawn:{x:0,z:0,yaw:0},buildings:[],areas:[],
  roads:[{id:1,name:'Pendenza',points:[[-45,0],[-15,0],[10,0],[45,5]],width:7,drivable:true,highway:'residential'}],
  terrain:{origin:[0,0],x:-50,z:-30,step:10,columns:11,rows:7,datum:0,source:'Synthetic',heights:Array.from({length:77},(_,i)=>(i%11)*0.15)},
  streetDetails:{origin:[0,0],roads:{1:{sidewalk:'both',lanes:'2',lit:'yes'}},nodes:[
    {id:1,point:[0,0],tags:{highway:'crossing',crossing:'uncontrolled'}},
    {id:2,point:[-20,0],tags:{highway:'stop'}},
    {id:3,point:[25,2.14],tags:{highway:'give_way'}},
  ]}};
createCityWorld(scene,city);createStreetFurniture(scene,city);
const camera=new ArcRotateCamera('inspection',-Math.PI/2.5,Math.PI/3,35,new Vector3(0,0.7,0),scene);
camera.attachControl(canvas,true);camera.minZ=0.1;camera.lowerRadiusLimit=3;camera.upperRadiusLimit=150;
new HemisphericLight('sky',new Vector3(0,1,0),scene).intensity=0.8;
new DirectionalLight('sun',new Vector3(-0.3,-1,0.5),scene).intensity=1.2;
const view=(x:number,z:number,radius:number,alpha:number)=>{camera.target.set(x,1,z);camera.radius=radius;camera.alpha=alpha;camera.beta=1.1;};
document.querySelector('#overview')!.addEventListener('click',()=>view(0,0,45,-Math.PI/2.5));
document.querySelector('#crossing')!.addEventListener('click',()=>view(0,3.8,12,-2.5));
document.querySelector('#signs')!.addEventListener('click',()=>view(-21,3.8,7,-Math.PI));
engine.runRenderLoop(()=>scene.render());window.addEventListener('resize',()=>engine.resize());
