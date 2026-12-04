import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EngineModel } from '../src/game/engineModel';
import { emptyControls } from '../src/game/physics';
import { A45S } from '../src/game/vehicleSpecs';

test('idle is stable; throttle increases launch revs and load', () => {
  const engine = new EngineModel();
  const controls = emptyControls();
  for (let i = 0; i < 120; i++) engine.update(0, controls, 1 / 60);
  assert.equal(engine.rpm, 850);
  assert.equal(engine.load, 0);
  controls.throttle = true;
  for (let i = 0; i < 120; i++) engine.update(0, controls, 1 / 60);
  assert.ok(engine.rpm > A45S.launchRpm - 10 && engine.rpm <= A45S.launchRpm);
  assert.ok(engine.load > 0.99);
});

test('acceleration shifts up with a rev drop and no gear hunting at steady speed', () => {
  const engine = new EngineModel();
  const controls = { ...emptyControls(), throttle: true };
  let shifts = 0;
  for (let i = 0; i < 1200; i++) {
    const gear = engine.gear;
    const rpm = engine.rpm;
    engine.update(i / 1200 * 39, controls, 1 / 60);
    if (engine.gear > gear) {
      shifts++;
      assert.ok(engine.shiftRemaining > 0);
      assert.ok(engine.rpm < rpm);
    }
    assert.ok(engine.rpm >= 850 && engine.rpm <= 7200);
  }
  assert.ok(shifts >= 3);
  const gear = engine.gear;
  for (let i = 0; i < 600; i++) {
    engine.update(39, controls, 1 / 60);
    assert.equal(engine.gear, gear);
  }
});

test('braking unloads engine, reverse uses S, and stopping resets transmission', () => {
  const engine = new EngineModel();
  for (let i = 0; i < 300; i++) engine.update(30, { ...emptyControls(), throttle: true }, 1 / 60);
  assert.ok(engine.gear > 0);
  for (let i = 0; i < 120; i++) engine.update(20, { ...emptyControls(), brake: true }, 1 / 60);
  assert.ok(engine.load < 0.01);
  for (let i = 0; i < 120; i++) engine.update(-8, { ...emptyControls(), brake: true }, 1 / 60);
  assert.equal(engine.gear, 0);
  assert.ok(engine.load > 0.99);
  assert.ok(engine.rpm > 3000 && engine.rpm < 3300);
  for (let i = 0; i < 120; i++) engine.update(0, emptyControls(), 1 / 60);
  assert.ok(engine.rpm < 851);
  assert.equal(engine.shiftRemaining, 0);
});

test('engine response is consistent across frame rates and bounded after stalls', () => {
  const a = new EngineModel(), b = new EngineModel();
  const controls = { ...emptyControls(), throttle: true };
  for (let i = 0; i < 30; i++) a.update(5, controls, 1 / 30);
  for (let i = 0; i < 144; i++) b.update(5, controls, 1 / 144);
  assert.ok(Math.abs(a.rpm - b.rpm) < 0.001);
  a.update(1000, controls, 100);
  assert.ok(Number.isFinite(a.rpm) && a.rpm <= 7200);
});


test('turbo spools under load and vents once on throttle release', () => {
  const engine = new EngineModel();
  const throttle = { ...emptyControls(), throttle: true };
  for (let i = 0; i < 240; i++) engine.update(24, throttle, 1 / 60);
  assert.ok(engine.boost > 0.8);
  engine.update(24, emptyControls(), 1 / 60);
  assert.ok(engine.blowoff > 0.8);
  for (let i = 0; i < 120; i++) engine.update(24, emptyControls(), 1 / 60);
  assert.ok(engine.boost < 0.01);
  assert.ok(engine.blowoff < 0.01);
});

test('eight gears including cruising overdrives, then safe rev-matched braking downshifts', () => {
  const engine = new EngineModel();
  const throttle = { ...emptyControls(), throttle: true };
  const visited = new Set<number>();
  for (let i = 0; i < 3600; i++) {
    engine.update(i / 3600 * 75, throttle, 1 / 60);
    visited.add(engine.gear);
  }
  // Tall cruising gears are selected on lift, not forced at full throttle.
  for (let i = 0; i < 300; i++) {
    engine.update(75, emptyControls(), 1 / 60);
    visited.add(engine.gear);
  }
  assert.equal(engine.gear, 7);
  assert.equal(visited.size, 8);
  let downshifts = 0, blips = 0;
  for (let i = 0; i < 1800; i++) {
    const previousGear = engine.gear, previousRpm = engine.rpm;
    engine.update(75 * (1 - i / 1800), { ...emptyControls(), brake: true }, 1 / 60);
    if (engine.gear < previousGear && engine.shiftRemaining > 0) {
      downshifts++;
      assert.ok(engine.rpm > previousRpm);
    }
    if (engine.revMatch > 0.5) blips++;
    assert.ok(engine.rpm <= 7200);
  }
  assert.equal(downshifts, 7);
  assert.ok(blips > 7);
  assert.equal(engine.gear, 0);
  assert.equal(engine.revMatch, 0);
});

test('hard braking produces distinct blips even after pedal load has vanished', () => {
  for (const fps of [30, 60, 144]) {
    const engine = new EngineModel();
    const gas = { ...emptyControls(), throttle: true };
    for (let i = 0; i < fps * 30; i++) engine.update(40 * i / (fps * 30), gas, 1 / fps);
    const brake = { ...emptyControls(), brake: true };
    let shifts = 0, audibleFrames = 0, revRises = 0;
    for (let i = 0; i < fps * 2; i++) {
      const gear = engine.gear, rpm = engine.rpm;
      engine.update(Math.max(0, 40 - i / fps * 22), brake, 1 / fps);
      if (engine.gear < gear && engine.shiftRemaining > 0) {
        shifts++;
        assert.ok(engine.shiftPulse >= 0.79, 'braking pulse must not depend on throttle load');
      }
      if (engine.revMatch > 0.6) audibleFrames++;
      if (engine.revMatch > 0 && engine.rpm > rpm + 30) revRises++;
      assert.ok(engine.rpm <= 7200);
    }
    assert.ok(shifts >= 3);
    assert.ok(audibleFrames >= fps * 0.15);
    assert.ok(revRises >= 3);
    engine.update(0, brake, 1 / fps);
    assert.equal(engine.revMatch, 0);
  }
});

test('throttle after cruising selects a useful passing gear without hunting', () => {
  for (const hz of [60,120,240]) {
    const engine = new EngineModel();
    for(let i=0;i<hz*5;i++) engine.update(40,emptyControls(),1/hz);
    const cruiseGear=engine.gear;
    for(let i=0;i<hz*1.5;i++) engine.update(40,{...emptyControls(),throttle:true},1/hz);
    assert.ok(engine.gear < cruiseGear);
    assert.ok(engine.rpm>4000 && engine.rpm<6500);
    const passingGear=engine.gear;
    for(let i=0;i<hz*3;i++) {
      engine.update(40,{...emptyControls(),throttle:true},1/hz);
      assert.equal(engine.gear,passingGear);
      assert.ok(engine.driveForce>0);
    }
  }
});

test('rapid slowdown after an upshift recovers without waiting in an unusable gear', () => {
  const engine=new EngineModel(), gas={...emptyControls(),throttle:true};
  for(let i=0;i<600;i++) engine.update(40,emptyControls(),1/120);
  for(let i=0;i<240;i++) engine.update(2,gas,1/120);
  assert.equal(engine.gear,0);
  assert.ok(engine.driveForce>1000);
});

test('upshift torque returns progressively before clutch engagement completes', () => {
  const engine=new EngineModel(), gas={...emptyControls(),throttle:true};
  for(let i=0;i<240;i++) engine.update(13,gas,1/120);
  engine.update(15,gas,1/120);
  const cut=engine.driveForce;
  for(let i=0;i<10;i++) engine.update(15,gas,1/120);
  assert.ok(engine.shiftRemaining>0);
  assert.ok(engine.driveForce>cut*2);
  const before=engine.driveForce;
  for(let i=0;i<5;i++) engine.update(15,gas,1/120);
  assert.equal(engine.shiftRemaining,0);
  assert.ok(engine.driveForce<before*1.5);
});
