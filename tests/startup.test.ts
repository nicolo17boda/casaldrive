import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { testWorld } from '../src/geo/loaders';
import { createVehicle } from '../src/game/physics';
import { prepareGame, stages, type StartupStage } from '../src/game/startup';
import LoadingScreen from '../src/components/LoadingScreen';
import App from '../src/App';

test('initial page and loading phases never expose the play button',()=>{
  const html=renderToStaticMarkup(createElement(App));
  assert.match(html,/Caricamento della mappa/);
  assert.doesNotMatch(html,/<button/);
  for(const status of Object.keys(stages) as StartupStage[]) {
    const screen=renderToStaticMarkup(createElement(LoadingScreen,{status, city:testWorld()}));
    assert.ok(screen.includes(stages[status]));
    assert.match(screen,/role="progressbar"/);
    assert.doesNotMatch(screen,/<button/);
  }
  const failure=renderToStaticMarkup(createElement(LoadingScreen,{status:'failed'}));
  assert.match(failure,/Riprova/);
  assert.doesNotMatch(failure,/Gioca/);
});

function fixture() {
  const engine=new NullEngine(),city=testWorld();
  const graphics={engine,canvas:{} as HTMLCanvasElement,dispose:()=>engine.dispose()};
  const props={city,vehicle:createVehicle(city.spawn,city),cameraMode:3,cameraDistance:11,
    paused:true,dayNightEnabled:false,engineVolume:0};
  return {graphics,props};
}

test('driving and overview frames both wait for readiness before startup completes',async t=>{
  const {graphics,props}=fixture();
  const events:string[]=[];
  // NullEngine has no GPU to compile shaders. Record the readiness barrier
  // separately from the real scene updates and headless rendering.
  t.mock.method(Scene.prototype,'whenReadyAsync',async function(this:Scene,check:boolean){
    assert.equal(check,true);
    events.push('ready '+this.activeCamera!.name);
  });
  graphics.engine.onEndFrameObservable.add(()=>events.push('frame'));
  try {
    const game=await prepareGame(graphics,props,new AbortController().signal,
      stage=>events.push(stage),async()=>{});
    assert.deepEqual(events,['city','streets','vehicle','drive','ready driving-camera','frame',
      'overview','ready city-overview','frame']);
    assert.equal(props.vehicle.speed,0);
    game.dispose();
  } finally { graphics.dispose(); }
});

test('cancellation stops staged preparation before scene creation',async()=>{
  const {graphics,props}=fixture(),controller=new AbortController();
  try {
    await assert.rejects(prepareGame(graphics,props,controller.signal,
      ()=>controller.abort(),async()=>{}),{name:'AbortError'});
    assert.equal(graphics.engine.scenes.length,0);
  } finally { graphics.dispose(); }
});
