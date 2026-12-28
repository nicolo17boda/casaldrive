import { treePlan } from '../src/world/treePlan';
import { streetPlan } from '../src/world/streetPlan';
import { createTrees } from '../src/world/trees';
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
const city:City={name:'Verifica sintetica',real:false,origin:[0,0],bounds:[-150,-30,50,30],spawn:{x:0,z:0,yaw:0},buildings:[
    {id:11,buildingType:'apartments',height:9.3,points:[[-19,8],[-3,8],[-3,17],[-19,17]]},
    {id:12,buildingType:'house',height:8.2,points:[[0,8],[10,8],[10,20],[0,20]],
      roof:{shape:'gabled',height:2,heightSource:'roof:height',orientation:'along'}},
  ],
  areas:[{id:15,kind:'green',vegetation:'park',points:[[-45,-28],[10,-28],[10,-5.5],[-45,-5.5]]}],
  treeRows:[{id:16,points:[[-45,-7.2],[11,-7.2]]},{id:17,points:[[-45,7],[-20,7]]}],
  roads:[{id:1,name:'Pendenza',points:[[-45,0],[-15,0],[16,0],[25,0]],width:7,drivable:true,highway:'residential'},
    {id:2,name:'Incrocio',points:[[16,-28],[16,0],[16,28]],width:6,drivable:true,highway:'tertiary',surface:'paving_stones'},
    {id:3,name:'Rotonda',points:Array.from({length:25},(_,i)=>[34-9*Math.cos((i%24)*Math.PI/12),9*Math.sin((i%24)*Math.PI/12)]),
      width:5.5,drivable:true,highway:'secondary'},
    {id:4,name:'Uscita',points:[[34,9],[34,29]],width:5.5,drivable:true,highway:'residential'},
    {id:5,name:'Ponte',points:[[-145,0],[-105,-4],[-85,0],[-45,0]],width:7,drivable:true,bridge:true,highway:'primary'},
    {id:6,name:'Sottopasso',points:[[-95,-29],[-95,29]],width:6,drivable:true,highway:'secondary'}],
  terrain:{origin:[0,0],x:-150,z:-30,step:10,columns:21,rows:7,datum:0,source:'Synthetic',
    heights:Array.from({length:147},(_,i)=>{
      const x=-150+(i%21)*10;
      return (x+50)*0.015-Math.max(0,Math.min(7,(40-Math.abs(x+95))*0.3));
    })},
  streetDetails:{origin:[0,0],roads:{1:{sidewalk:'both',lanes:'2',lit:'yes'},2:{lit:'yes',sidewalk:'both'},
      3:{junction:'roundabout',lit:'yes'},4:{lit:'yes'},5:{lit:'yes',sidewalk:'right',lanes:'2'},6:{lit:'no'}},nodes:[
    {id:1,point:[0,0],tags:{highway:'crossing',crossing:'uncontrolled'}},
    {id:2,point:[-20,0],tags:{highway:'stop'}},
    {id:3,point:[34,15],tags:{highway:'give_way'}},
    {id:4,point:[16,0],tags:{highway:'traffic_signals'}},
  ]}};
createCityWorld(scene,city);
const layout=streetPlan(city);
const street=createStreetFurniture(scene,city,layout);
createTrees(scene,treePlan(city,layout));
const camera=new ArcRotateCamera('inspection',-Math.PI/2.5,Math.PI/3,35,new Vector3(0,0.7,0),scene);
camera.attachControl(canvas,true);camera.minZ=0.1;camera.lowerRadiusLimit=3;camera.upperRadiusLimit=150;
const sky=new HemisphericLight('sky',new Vector3(0,1,0),scene);sky.intensity=0.8;
const sun=new DirectionalLight('sun',new Vector3(-0.3,-1,0.5),scene);sun.intensity=1.2;
const view=(x:number,z:number,radius:number,alpha:number)=>{camera.target.set(x,1,z);camera.radius=radius;camera.alpha=alpha;camera.beta=1.1;};
document.querySelector('#overview')!.addEventListener('click',()=>view(0,0,45,-Math.PI/2.5));
document.querySelector('#crossing')!.addEventListener('click',()=>view(0,3.8,12,-2.5));
document.querySelector('#signs')!.addEventListener('click',()=>view(-21,3.8,7,-Math.PI));
document.querySelector('#signals')!.addEventListener('click',()=>view(15,1,18,-Math.PI+0.12));
document.querySelector('#ring')!.addEventListener('click',()=>view(34,0,31,-1.9));
const entryView=()=>{
  view(35.6,14,12,Math.PI/2);
  camera.target.y=2.4;
  camera.beta=1.42;
};
document.querySelector('#entry')!.addEventListener('click',entryView);
if(location.hash==='#entry')entryView();
const treesView=()=>{
  view(-18,-3,26,Math.PI-0.18);
  camera.target.y=3;
  camera.beta=1.48;
};
document.querySelector('#trees')!.addEventListener('click',treesView);
if(location.hash==='#trees')treesView();
const bridgeView=()=>view(-95,-2,36,Math.PI*0.68);
document.querySelector('#bridge')!.addEventListener('click',bridgeView);
if(location.hash==='#bridge')bridgeView();
let night=0;
document.querySelector('#night')!.addEventListener('click',()=>{
  night=1-night;
  sky.intensity=night?0.18:0.8;sun.intensity=night?0:1.2;
  scene.clearColor=night?new Color4(0.03,0.06,0.12,1):new Color4(0.7,0.78,0.83,1);
});
engine.runRenderLoop(()=>{street.update(new Date(),night,camera.target);scene.render();});window.addEventListener('resize',()=>engine.resize());
