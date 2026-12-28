import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FrameMonitor } from '../src/game/frameMonitor';

test('single stutters are counted without reducing resolution, pause time is excluded',()=>{
  const monitor=new FrameMonitor();
  monitor.sample(0);
  monitor.sample(400);
  let sample;
  for(let i=1;i<=100;i++)sample=monitor.sample(400+16*i);
  assert.equal(sample?.slow,1);
  assert.equal(sample?.worst,400);
  assert.equal(sample?.p95,16);
  assert.equal(sample?.scale,1);
  monitor.reset();
  assert.equal(monitor.sample(90000),undefined);
  for(let i=1;i<=125;i++)sample=monitor.sample(90000+i*16);
  assert.equal(sample?.slow,0);
  assert.equal(sample?.fps,62.5);
});

test('sustained slow frames lower scale in bounded steps, recovery is slower',()=>{
  const monitor=new FrameMonitor();
  let time=0;
  monitor.sample(time);
  function windowAt(dt:number) {
    for(let i=0;i<2000/dt;i++)monitor.sample(time+=dt);
    return monitor.scale;
  }
  assert.equal(windowAt(40),1);
  assert.equal(windowAt(40),0.9);
  for(let i=0;i<10;i++)windowAt(40);
  assert.equal(monitor.scale,0.7);
  for(let i=0;i<4;i++)assert.equal(windowAt(16),0.7);
  assert.equal(windowAt(16),0.8);
  for(let i=0;i<14;i++)windowAt(16);
  assert.equal(monitor.scale,1);
});
