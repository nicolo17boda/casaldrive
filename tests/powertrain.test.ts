import { test } from 'node:test';
import assert from 'node:assert/strict';
import { A45S, engineTorque, wheelRpm } from '../src/game/vehicleSpecs';
import { EngineModel } from '../src/game/engineModel';
import { createVehicle, emptyControls, stepVehicle } from '../src/game/physics';
import { testWorld } from '../src/geo/loaders';

const city = { ...testWorld(), buildings: [], bounds: [-1e6, -1e6, 1e6, 1e6] as [number, number, number, number] };
const gas = { ...emptyControls(), throttle: true };
const brake = { ...emptyControls(), brake: true };
const moving = (speed: number) => ({ ...createVehicle({ x: 0, z: 0, yaw: 0 }), speed, vz: -speed });

test('torque curve respects published peak torque, power and redline anchors', () => {
  assert.equal(engineTorque(5000), 500);
  assert.equal(engineTorque(5250), 500);
  assert.ok(Math.abs(engineTorque(6750) * 6750 * Math.PI / 30 - 310000) < 1e-6);
  for (let rpm = 850; rpm <= 7200; rpm += 10) {
    assert.ok(engineTorque(rpm) <= 500);
    assert.ok(engineTorque(rpm) * rpm * Math.PI / 30 <= 310000 + 1e-6);
  }
  assert.equal(engineTorque(7300), 0);
});

test('straight-line launch stays near the 3.9 s reference across simulation steps', () => {
  const times = [];
  for (const hz of [60, 120, 240]) {
    const s = moving(0);
    let time = 0;
    while (s.speed < 100 / 3.6 && time < 8) {
      stepVehicle(s, gas, 1 / hz, city);
      time += 1 / hz;
    }
    times.push(time);
    assert.ok(time >= 3.7 && time <= 4.2, `0–100: ${time}`);
    assert.equal(s.engine.gear, 2, '100 km/h is reached in third with the effective reductions');
  }
  assert.ok(Math.max(...times) - Math.min(...times) < 0.08);
});

test('cruise RPM follows tire circumference and effective ratio without a duplicate final drive', () => {
  const e = new EngineModel();
  for (let i = 0; i < 1200; i++) e.update(75, emptyControls(), 1 / 120);
  assert.equal(e.gear, 7);
  assert.ok(Math.abs(e.rpm - wheelRpm(75) * A45S.ratios[7]) < 0.1);
  assert.ok(e.rpm > 3900 && e.rpm < 4100);
  assert.equal(e.driveForce, 0);
  assert.ok(e.engineBrakeForce > 0);
});

test('upshift torque cut is applied to propulsion, not just the sound', () => {
  const e = new EngineModel();
  for (let i = 0; i < 240; i++) e.update(13, gas, 1 / 120);
  const before = e.driveForce;
  e.update(15, gas, 1 / 120);
  assert.equal(e.gear, 1);
  assert.ok(e.shiftRemaining > 0);
  assert.ok(e.driveForce < before * 0.4);
  for (let i = 0; i < 30; i++) e.update(15, gas, 1 / 120);
  assert.ok(e.driveForce > before * 0.45);
});

test('arcade braking preserves lateral grip and stops 100–0 without numerical reversal', () => {
  const coast = moving(20), braking = moving(20);
  coast.vx = braking.vx = 10;
  stepVehicle(coast, emptyControls(), 1 / 120, city);
  stepVehicle(braking, brake, 1 / 120, city);
  assert.ok(Math.abs(braking.lateralAcceleration) >= Math.abs(coast.lateralAcceleration) * 0.95);
  const s = moving(100 / 3.6);
  for (let i = 0; i < 1200 && s.speed > 0.3; i++) stepVehicle(s, brake, 1 / 120, city);
  assert.ok(s.distance > 33 && s.distance < 42, `braking distance ${s.distance}`);
  assert.ok(s.speed >= 0 && s.speed <= 0.3);
});

test('coasting corners cannot create kinetic energy, and resetting restores the powertrain', () => {
  const s = moving(35);
  for (let i = 0; i < 600; i++) {
    const energy = s.vx ** 2 + s.vz ** 2;
    stepVehicle(s, { ...emptyControls(), left: true }, 1 / 120, city);
    assert.ok(s.vx ** 2 + s.vz ** 2 <= energy + 1e-8);
  }
  Object.assign(s, createVehicle(city.spawn));
  assert.equal(s.engine.gear, 0);
  assert.equal(s.engine.rpm, 850);
  assert.equal(s.engine.driveForce, 0);
  assert.equal(s.yawRate, 0);
});
